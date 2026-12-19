import type { ErrorRequestHandler, RequestHandler } from 'express';
import { ZodError } from '@platform/validation';
import type { ApiErrorResponse } from '@platform/shared-types';
import type { Logger } from '../logging/logger.js';
import { AppError } from './app-error.js';

export const notFoundHandler: RequestHandler = (req, _res, next) => {
  next(AppError.notFound(`Route not found: ${req.method} ${req.path}`));
};

export function createErrorHandler(logger: Logger, exposeInternalDetails = false): ErrorRequestHandler {
  return (err, req, res, _next) => {
    const requestId = req.requestId;

    if (err instanceof AppError) {
      const body: ApiErrorResponse = {
        success: false,
        error: {
          code: err.code,
          message: err.message,
          ...(err.details ? { details: err.details } : {}),
        },
        meta: { requestId, timestamp: new Date().toISOString() },
      };
      if (err.statusCode >= 500) {
        logger.error({ err, requestId, path: req.path, method: req.method }, err.message);
      } else {
        logger.warn({ requestId, code: err.code, path: req.path, method: req.method }, err.message);
      }
      res.status(err.statusCode).json(body);
      return;
    }

    if (err instanceof ZodError) {
      const body: ApiErrorResponse = {
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Request validation failed',
          details: err.issues.map((issue) => ({
            field: issue.path.join('.'),
            code: issue.code,
            message: issue.message,
          })),
        },
        meta: { requestId, timestamp: new Date().toISOString() },
      };
      res.status(400).json(body);
      return;
    }

    // Handle malformed JSON bodies from express.json()
    if (err instanceof SyntaxError && 'status' in err && (err as { status?: number }).status === 400) {
      const body: ApiErrorResponse = {
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Malformed JSON request body',
        },
        meta: { requestId, timestamp: new Date().toISOString() },
      };
      res.status(400).json(body);
      return;
    }

    // Handle CORS rejection
    if (err instanceof Error && err.message === 'CORS_ORIGIN_DENIED') {
      const body: ApiErrorResponse = {
        success: false,
        error: {
          code: 'UNAUTHORIZED',
          message: 'Origin is not allowed by CORS policy',
        },
        meta: { requestId, timestamp: new Date().toISOString() },
      };
      res.status(403).json(body);
      return;
    }

    logger.error({ err, requestId, path: req.path, method: req.method }, 'Unhandled internal error');

    const body: ApiErrorResponse = {
      success: false,
      error: {
        code: 'INTERNAL_ERROR',
        message:
          exposeInternalDetails && err instanceof Error
            ? err.message
            : 'An unexpected error occurred',
      },
      meta: { requestId, timestamp: new Date().toISOString() },
    };
    res.status(500).json(body);
  };
}
