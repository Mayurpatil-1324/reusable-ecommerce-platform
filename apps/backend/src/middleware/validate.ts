import type { RequestHandler } from 'express';
import type { ZodType } from 'zod';

export interface ValidationTargets {
  body?: ZodType;
  query?: ZodType;
  params?: ZodType;
}

/**
 * Validates request body/query/params using Zod.
 * Express 5 exposes req.query as a read-only getter, so parsed query/params
 * are stored on req.validated instead of mutating req.query directly.
 */
export function validateRequest(targets: ValidationTargets): RequestHandler {
  return (req, _res, next) => {
    try {
      const validated = req.validated ?? {};
      if (targets.body) {
        const parsedBody = targets.body.parse(req.body);
        req.body = parsedBody;
        validated.body = parsedBody;
      }
      if (targets.query) {
        validated.query = targets.query.parse(req.query);
      }
      if (targets.params) {
        validated.params = targets.params.parse(req.params);
      }
      req.validated = validated;
      next();
    } catch (err) {
      next(err);
    }
  };
}
