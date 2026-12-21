import { describe, expect, it, vi } from 'vitest';
import { ApiError, apiErrorFromResponse, flattenFieldErrors } from './errors.js';
import { request } from './client.js';

function response({ ok = true, status = 200, json = async () => ({ status: 'ok' }) } = {}) {
  return { ok, status, json };
}

describe('API errors', () => {
  it('flattens nested field errors into stable field paths', () => {
    expect(flattenFieldErrors({ routes: [{ geometry: ['invalid coordinates'] }], load_lb: ['too high', 'must be numeric'] })).toEqual({
      'routes[0].geometry': 'invalid coordinates',
      load_lb: 'too high must be numeric',
    });
  });

  it('preserves structured route errors and field details', () => {
    const error = apiErrorFromResponse(400, { error: { code: 'invalid_request', details: { origin: ['bad coordinates'] } } });
    expect(error).toBeInstanceOf(ApiError);
    expect(error.code).toBe('invalid_request');
    expect(error.fieldErrors.origin).toBe('bad coordinates');
  });

  it('uses string details as the message and accepts DRF detail errors', () => {
    expect(apiErrorFromResponse(503, { error: { code: 'weather_unavailable', details: 'forecast failed' } }).message).toBe('forecast failed');
    expect(apiErrorFromResponse(400, { detail: 'invalid input' }).message).toBe('invalid input');
  });
});

describe('request', () => {
  it('parses successful JSON and posts JSON without exposing it in errors', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(response());
    await expect(request('POST', '/api/routes/', { body: { origin: [1, 2] }, fetchImpl })).resolves.toEqual({ status: 'ok' });
    expect(fetchImpl.mock.calls[0][1].headers['Content-Type']).toBe('application/json');
    expect(fetchImpl.mock.calls[0][1].body).toBe('{"origin":[1,2]}');
  });

  it('normalizes non-JSON HTML errors as parse errors', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(response({ ok: false, status: 500, json: async () => { throw new SyntaxError('html'); } }));
    await expect(request('GET', '/api/health/', { fetchImpl })).rejects.toMatchObject({ kind: 'parse', status: 500 });
  });

  it('normalizes structured HTTP validation errors from the response', async () => {
    const payload = { error: { code: 'invalid_request', details: { origin: ['bad coordinates'] } } };
    const fetchImpl = vi.fn().mockResolvedValue(response({ ok: false, status: 400, json: async () => payload }));
    await expect(request('POST', '/api/routes/', { body: {}, fetchImpl })).rejects.toMatchObject({
      kind: 'http', status: 400, code: 'invalid_request', fieldErrors: { origin: 'bad coordinates' },
    });
  });

  it('normalizes network, timeout, and caller cancellation', async () => {
    await expect(request('GET', '/', { fetchImpl: vi.fn().mockRejectedValue(new TypeError('offline')) })).rejects.toMatchObject({ kind: 'network' });

    const timeoutFetch = vi.fn((_url, { signal }) => new Promise((_resolve, reject) => {
      signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')), { once: true });
    }));
    await expect(request('GET', '/', { fetchImpl: timeoutFetch, timeoutMs: 1 })).rejects.toMatchObject({ kind: 'timeout' });

    const controller = new AbortController();
    controller.abort();
    const abortFetch = vi.fn((_url, { signal }) => new Promise((_resolve, reject) => {
      signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')), { once: true });
      if (signal.aborted) reject(new DOMException('aborted', 'AbortError'));
    }));
    await expect(request('GET', '/', { fetchImpl: abortFetch, signal: controller.signal })).rejects.toMatchObject({ kind: 'aborted' });
  });
});
