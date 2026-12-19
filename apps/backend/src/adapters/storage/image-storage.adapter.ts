import type {
  ImageStorageAdapter,
  ImageStorageDeleteResult,
  ImageUploadRules,
  StoredImageMetadata,
} from '@platform/shared-types';
import {
  ALLOWED_IMAGE_MIME_TYPES,
  DEFAULT_MAX_IMAGE_SIZE_BYTES,
  imageMetadataValidationSchema,
} from '@platform/validation';

export const DEFAULT_IMAGE_UPLOAD_RULES: ImageUploadRules = {
  allowedMimeTypes: ALLOWED_IMAGE_MIME_TYPES,
  maxFileSizeBytes: DEFAULT_MAX_IMAGE_SIZE_BYTES,
  maxWidthPx: 4096,
  maxHeightPx: 4096,
};

export function validateImageMetadata(
  metadata: Omit<StoredImageMetadata, 'provider'>,
  rules: ImageUploadRules = DEFAULT_IMAGE_UPLOAD_RULES,
): { valid: boolean; reason?: string } {
  const parsed = imageMetadataValidationSchema.safeParse(metadata);
  if (!parsed.success) {
    return {
      valid: false,
      reason: parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '),
    };
  }
  if (!rules.allowedMimeTypes.includes(metadata.mimeType)) {
    return { valid: false, reason: `Unsupported MIME type "${metadata.mimeType}"` };
  }
  if (metadata.sizeBytes > rules.maxFileSizeBytes) {
    return {
      valid: false,
      reason: `Image size ${metadata.sizeBytes} exceeds max ${rules.maxFileSizeBytes} bytes`,
    };
  }
  if (rules.maxWidthPx && metadata.width && metadata.width > rules.maxWidthPx) {
    return { valid: false, reason: `Image width exceeds max ${rules.maxWidthPx}px` };
  }
  if (rules.maxHeightPx && metadata.height && metadata.height > rules.maxHeightPx) {
    return { valid: false, reason: `Image height exceeds max ${rules.maxHeightPx}px` };
  }
  return { valid: true };
}

/**
 * Default Phase 4 adapter before Cloudinary (or another provider) is wired.
 * Never fakes uploads or claims placeholder assets were uploaded.
 */
export function createUnconfiguredImageStorageAdapter(
  rules: ImageUploadRules = DEFAULT_IMAGE_UPLOAD_RULES,
): ImageStorageAdapter {
  return {
    provider: 'unconfigured',
    validateMetadata(metadata) {
      return validateImageMetadata(metadata, rules);
    },
    getPublicUrl(publicId) {
      throw new Error(
        `Image storage provider is not configured; cannot resolve asset "${publicId}"`,
      );
    },
    async deleteAsset(publicId): Promise<ImageStorageDeleteResult> {
      throw new Error(
        `Image storage provider is not configured; cannot delete asset "${publicId}"`,
      );
    },
  };
}
