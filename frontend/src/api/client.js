import { ApiError, apiErrorFromResponse } from './errors.js';

/**
 * @typedef {{body?: unknown, signal?: AbortSignal, timeoutMs?: number,
 * baseUrl?: string, fetchImpl?: typeof fetch}} RequestOptions
 */

/**
 * @param {'GET'|'POST'} method
 * @param {string} path
 * @param {RequestOptions} [options]
 * @returns {Promise<unknown>}
 */
export async function request(method, path, options = {}) {
  const {
    body,
    signal,
    timeoutMs = 10_000,
    baseUrl = '',
    fetchImpl = fetch,
  } = options;
  const controller = new AbortController();
  let timedOut = false;
  let callerAborted = Boolean(signal?.aborted);
  const onCallerAbort = () => {
    callerAborted = true;
    controller.abort(signal?.reason);
  };
  signal?.addEventListener('abort', onCallerAbort, { once: true });
  if (callerAborted) controller.abort(signal?.reason);

  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort(new DOMException('Request timed out', 'TimeoutError'));
  }, timeoutMs);

  const url = `${baseUrl.replace(/\/$/, '')}${path}`;
  const headers = body === undefined ? {} : { 'Content-Type': 'application/json' };

  try {
    const response = await fetchImpl(url, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    });

    if (!response.ok) {
      let payload;
      try {
        payload = await response.json();
      } catch (cause) {
        throw new ApiError({
          kind: 'parse', status: response.status, code: null,
          message: 'The server returned an unreadable error response.',
          fieldErrors: {}, raw: null, cause,
        });
      }
      throw apiErrorFromResponse(response.status, payload);
    }

    try {
      return await response.json();
    } catch (cause) {
      throw new ApiError({
        kind: 'parse', status: response.status, code: null,
        message: 'The server returned an unreadable response.',
        fieldErrors: {}, raw: null, cause,
      });
    }
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (timedOut) {
      throw new ApiError({ kind: 'timeout', status: null, code: null, message: 'The request timed out.', fieldErrors: {}, raw: null, cause: error });
    }
    if (callerAborted) {
      throw new ApiError({ kind: 'aborted', status: null, code: null, message: 'The request was cancelled.', fieldErrors: {}, raw: null, cause: error });
    }
    throw new ApiError({ kind: 'network', status: null, code: null, message: 'Could not reach the service.', fieldErrors: {}, raw: null, cause: error });
  } finally {
    clearTimeout(timeoutId);
    signal?.removeEventListener('abort', onCallerAbort);
  }
}
