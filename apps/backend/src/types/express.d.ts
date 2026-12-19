import type { PermissionKey, UserRole } from '@platform/shared-types';

export interface AuthenticatedContext {
  sessionId: string;
  userId: string;
  email: string;
  role: UserRole;
  permissions: PermissionKey[];
  csrfToken: string;
}

export interface ValidatedRequestData {
  body?: unknown;
  query?: unknown;
  params?: unknown;
}

declare global {
  namespace Express {
    interface Request {
      requestId: string;
      auth?: AuthenticatedContext;
      validated?: ValidatedRequestData;
      rawBody?: Buffer;
    }
  }
}

export {};
