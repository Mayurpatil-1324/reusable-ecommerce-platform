import type { ApiResponse } from '@platform/shared-types';
import { ApiClientError } from './errors.js';

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export interface ApiClientConfig {
  baseUrl: string;
  defaultTimeoutMs?: number;
  fetchImpl?: typeof fetch;
  /** Supplies a CSRF token for state-changing requests (never an API secret). */
  getCsrfToken?: () => string | undefined | Promise<string | undefined>;
  /** Called on 401 responses (e.g., to redirect to login or refresh session). */
  onUnauthenticated?: () => void;
}

export interface RequestOptions {
  query?: Record<string, string | number | boolean | undefined>;
  headers?: Record<string, string>;
  idempotencyKey?: string;
  timeoutMs?: number;
  signal?: AbortSignal;
}

export interface ApiClient {
  request<T>(method: HttpMethod, path: string, body?: unknown, options?: RequestOptions): Promise<T>;
  get<T>(path: string, options?: RequestOptions): Promise<T>;
  post<T>(path: string, body?: unknown, options?: RequestOptions): Promise<T>;
  put<T>(path: string, body?: unknown, options?: RequestOptions): Promise<T>;
  patch<T>(path: string, body?: unknown, options?: RequestOptions): Promise<T>;
  delete<T>(path: string, options?: RequestOptions): Promise<T>;
}

const MUTATING_METHODS = new Set<HttpMethod>(['POST', 'PUT', 'PATCH', 'DELETE']);

function buildUrl(baseUrl: string, path: string, query?: RequestOptions['query']): string {
  const normalizedBase = baseUrl.replace(/\/+$/, '');
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const url = new URL(`${normalizedBase}${normalizedPath}`);

  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined) {
        url.searchParams.set(key, String(value));
      }
    }
  }
  return url.toString();
}

export function createApiClient(config: ApiClientConfig): ApiClient {
  const fetchFn = config.fetchImpl ?? globalThis.fetch;
  const defaultTimeoutMs = config.defaultTimeoutMs ?? 15_000;

  async function request<T>(
    method: HttpMethod,
    path: string,
    body?: unknown,
    options: RequestOptions = {},
  ): Promise<T> {
    const url = buildUrl(config.baseUrl, path, options.query);
    const headers: Record<string, string> = {
      Accept: 'application/json',
      ...options.headers,
    };

    if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }

    if (MUTATING_METHODS.has(method) && config.getCsrfToken) {
      const csrf = await config.getCsrfToken();
      if (csrf) {
        headers['X-CSRF-Token'] = csrf;
      }
    }

    if (options.idempotencyKey) {
      headers['Idempotency-Key'] = options.idempotencyKey;
    }

    const controller = new AbortController();
    const timeoutMs = options.timeoutMs ?? defaultTimeoutMs;
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

    const onExternalAbort = () => controller.abort();
    options.signal?.addEventListener('abort', onExternalAbort, { once: true });

    try {
      const response = await fetchFn(url, {
        method,
        headers,
        credentials: 'include',
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal: controller.signal,
      });

      if (response.status === 204) {
        return undefined as T;
      }

      let payload: ApiResponse<T> | undefined;
      try {
        payload = (await response.json()) as ApiResponse<T>;
      } catch {
        payload = undefined;
      }

      if (!response.ok || !payload || payload.success === false) {
        if (response.status === 401 && config.onUnauthenticated) {
          config.onUnauthenticated();
        }

        if (payload && payload.success === false) {
          throw new ApiClientError({
            code: payload.error.code,
            message: payload.error.message,
            status: response.status,
            requestId: payload.meta?.requestId,
            details: payload.error.details,
          });
        }

        throw new ApiClientError({
          code: response.status === 401 ? 'UNAUTHENTICATED' : 'INTERNAL_ERROR',
          message: `Request failed with HTTP ${response.status}`,
          status: response.status,
        });
      }

      return payload.data;
    } catch (error) {
      if (error instanceof ApiClientError) {
        throw error;
      }
      if (error instanceof Error && error.name === 'AbortError') {
        throw new ApiClientError({
          code: 'TIMEOUT',
          message: `Request timed out after ${timeoutMs}ms`,
          status: 0,
        });
      }
      throw new ApiClientError({
        code: 'NETWORK_ERROR',
        message: error instanceof Error ? error.message : 'Network error',
        status: 0,
      });
    } finally {
      clearTimeout(timeoutId);
      options.signal?.removeEventListener('abort', onExternalAbort);
    }
  }

  return {
    request,
    get: (path, options) => request('GET', path, undefined, options),
    post: (path, body, options) => request('POST', path, body, options),
    put: (path, body, options) => request('PUT', path, body, options),
    patch: (path, body, options) => request('PATCH', path, body, options),
    delete: (path, options) => request('DELETE', path, undefined, options),
  };
}
