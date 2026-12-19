import { describe, expect, it, vi } from 'vitest';
import { ApiClientError, createApiClient } from './index.js';

describe('@platform/api-client', () => {
  it('sends credentials, query params, CSRF token on mutations, and parses envelope', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ success: true, data: { id: 'ord-1' } }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const client = createApiClient({
      baseUrl: 'https://api.example.com/api/v1/',
      fetchImpl: fetchMock,
      getCsrfToken: () => 'csrf-abc',
    });

    const data = await client.post<{ id: string }>(
      '/orders',
      { cartId: 'c1' },
      { query: { dryRun: false }, idempotencyKey: 'idem-123' },
    );

    expect(data).toEqual({ id: 'ord-1' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('https://api.example.com/api/v1/orders?dryRun=false');
    expect(init?.credentials).toBe('include');
    expect(init?.headers).toMatchObject({
      'Content-Type': 'application/json',
      'X-CSRF-Token': 'csrf-abc',
      'Idempotency-Key': 'idem-123',
    });
  });

  it('does not attach CSRF header on GET requests and handles 204', async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 204 }));
    const client = createApiClient({
      baseUrl: 'https://api.example.com/api/v1',
      fetchImpl: fetchMock,
      getCsrfToken: () => 'csrf-abc',
    });

    await client.get('/health');
    const [, init] = fetchMock.mock.calls[0]!;
    expect((init?.headers as Record<string, string>)['X-CSRF-Token']).toBeUndefined();
  });

  it('throws typed ApiClientError and invokes onUnauthenticated on 401', async () => {
    const onUnauthenticated = vi.fn();
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          success: false,
          error: { code: 'UNAUTHENTICATED', message: 'Session expired' },
          meta: { requestId: 'req-9' },
        }),
        { status: 401, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const client = createApiClient({
      baseUrl: 'https://api.example.com/api/v1',
      fetchImpl: fetchMock,
      onUnauthenticated,
    });

    await expect(client.get('/me')).rejects.toMatchObject({
      name: 'ApiClientError',
      code: 'UNAUTHENTICATED',
      status: 401,
      requestId: 'req-9',
    });
    expect(onUnauthenticated).toHaveBeenCalledTimes(1);
  });

  it('maps aborted requests to TIMEOUT ApiClientError', async () => {
    const abortErr = new Error('aborted');
    abortErr.name = 'AbortError';
    const fetchMock = vi.fn<typeof fetch>().mockRejectedValue(abortErr);

    const client = createApiClient({
      baseUrl: 'https://api.example.com/api/v1',
      fetchImpl: fetchMock,
      defaultTimeoutMs: 50,
    });

    try {
      await client.get('/slow');
      expect.unreachable('should have thrown');
    } catch (err) {
      expect(err).toBeInstanceOf(ApiClientError);
      expect((err as ApiClientError).code).toBe('TIMEOUT');
    }
  });
});
