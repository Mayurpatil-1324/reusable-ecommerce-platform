import crypto from 'node:crypto';
import type { RequestHandler } from 'express';

const SAFE_REQUEST_ID = /^[a-zA-Z0-9._-]{8,64}$/;

export const requestIdMiddleware: RequestHandler = (req, res, next) => {
  const incoming = req.header('x-request-id');
  const id = incoming && SAFE_REQUEST_ID.test(incoming) ? incoming : crypto.randomUUID();
  req.requestId = id;
  res.setHeader('X-Request-Id', id);
  next();
};
