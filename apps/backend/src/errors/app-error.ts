import type { ApiErrorCode, ApiErrorDetail } from '@platform/shared-types';

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: ApiErrorCode;
  public readonly details?: ApiErrorDetail[];
  public readonly isOperational: boolean;

  constructor(params: {
    statusCode: number;
    code: ApiErrorCode;
    message: string;
    details?: ApiErrorDetail[];
    isOperational?: boolean;
  }) {
    super(params.message);
    this.name = 'AppError';
    this.statusCode = params.statusCode;
    this.code = params.code;
    this.details = params.details;
    this.isOperational = params.isOperational ?? true;
  }

  static badRequest(message: string, details?: ApiErrorDetail[]) {
    return new AppError({ statusCode: 400, code: 'VALIDATION_ERROR', message, details });
  }

  static unauthenticated(message = 'Authentication required') {
    return new AppError({ statusCode: 401, code: 'UNAUTHENTICATED', message });
  }

  static forbidden(message = 'You do not have permission to perform this action', code: ApiErrorCode = 'UNAUTHORIZED') {
    return new AppError({ statusCode: 403, code, message });
  }

  static notFound(message = 'Resource not found') {
    return new AppError({ statusCode: 404, code: 'NOT_FOUND', message });
  }

  static conflict(message: string) {
    return new AppError({ statusCode: 409, code: 'CONFLICT', message });
  }
}
