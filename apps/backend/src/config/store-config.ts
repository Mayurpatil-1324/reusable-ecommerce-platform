import fs from 'node:fs';
import path from 'node:path';
import type { StoreConfig } from '@platform/shared-types';
import { validateStoreConfig } from '@platform/validation';

export function loadStoreConfig(configPath: string, expectedClientId?: string): StoreConfig {
  const resolvedPath = path.resolve(process.cwd(), configPath);
  if (!fs.existsSync(resolvedPath)) {
    throw new Error(`Store configuration file not found: ${resolvedPath}`);
  }

  let raw: unknown;
  try {
    raw = JSON.parse(fs.readFileSync(resolvedPath, 'utf8'));
  } catch (err) {
    throw new Error(
      `Failed to parse store config JSON at ${resolvedPath}: ${err instanceof Error ? err.message : String(err)}`,
    );
  }

  const parsed = validateStoreConfig(raw);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid store configuration at ${resolvedPath}: ${details}`);
  }

  if (expectedClientId && !parsed.data.storeId.startsWith(expectedClientId)) {
    throw new Error(
      `Store config storeId "${parsed.data.storeId}" does not match CLIENT_ID "${expectedClientId}"`,
    );
  }

  return parsed.data as StoreConfig;
}
