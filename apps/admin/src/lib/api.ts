import { createApiClient } from '@platform/api-client';
import { adminEnv } from './env.js';

let inMemoryCsrfToken: string | undefined;

export function setCsrfToken(token: string | undefined): void {
  inMemoryCsrfToken = token;
}

export function readCsrfCookie(cookieName = 'platform_csrf'): string | undefined {
  if (typeof document === 'undefined') return undefined;
  const parts = document.cookie.split(';').map((part) => part.trim());
  for (const part of parts) {
    if (part.startsWith(`${cookieName}=`)) {
      return decodeURIComponent(part.slice(cookieName.length + 1));
    }
  }
  return undefined;
}

export function getCsrfToken(): string | undefined {
  return inMemoryCsrfToken ?? readCsrfCookie();
}

let unauthCallback: (() => void) | undefined;

export function registerOnUnauthenticated(cb: (() => void) | undefined): void {
  unauthCallback = cb;
}

export const apiClient = createApiClient({
  baseUrl: adminEnv.apiBaseUrl,
  getCsrfToken,
  onUnauthenticated: () => {
    inMemoryCsrfToken = undefined;
    unauthCallback?.();
  },
});
