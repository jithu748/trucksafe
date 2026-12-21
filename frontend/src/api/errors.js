/**
 * @typedef {'network'|'timeout'|'aborted'|'http'|'parse'} ApiErrorKind
 * @typedef {{kind: ApiErrorKind, status: number|null, code: string|null,
 * message: string, fieldErrors: Record<string, string>, raw: unknown}} ApiErrorShape
 */

export class ApiError extends Error {
  /** @param {ApiErrorShape & {cause?: unknown}} options */
  constructor(options) {
    super(options.message, options.cause ? { cause: options.cause } : undefined);
    this.name = 'ApiError';
    this.kind = options.kind;
    this.status = options.status;
    this.code = options.code;
    this.fieldErrors = options.fieldErrors ?? {};
    this.raw = options.raw ?? null;
  }
}

/** @param {unknown} value */
function textValue(value) {
  if (typeof value === 'string' && value.trim()) return value.trim();
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return '';
}

/**
 * Flatten nested backend validation details to keys such as `routes[0].geometry`.
 * @param {unknown} value
 * @returns {Record<string, string>}
 */
export function flattenFieldErrors(value) {
  const result = {};

  function visit(item, path) {
    const primitive = textValue(item);
    if (primitive) {
      if (path) result[path] = result[path] ? `${result[path]} ${primitive}` : primitive;
      return;
    }
    if (Array.isArray(item)) {
      if (item.every((entry) => typeof entry === 'string')) {
        const joined = item.map((entry) => entry.trim()).filter(Boolean).join(' ');
        if (path && joined) result[path] = joined;
      } else {
        item.forEach((entry, index) => visit(entry, `${path}[${index}]`));
      }
      return;
    }
    if (item && typeof item === 'object') {
      for (const [key, child] of Object.entries(item)) {
        visit(child, path ? `${path}.${key}` : key);
      }
    }
  }

  visit(value, '');
  return result;
}

/**
 * Map a parsed non-2xx response into the common API error contract.
 * @param {number} status
 * @param {unknown} payload
 * @returns {ApiError}
 */
export function apiErrorFromResponse(status, payload) {
  const envelope = payload && typeof payload === 'object' ? /** @type {any} */ (payload) : {};
  const error = envelope.error && typeof envelope.error === 'object' ? envelope.error : {};
  const details = error.details;
  const fieldErrors = details && typeof details === 'object' ? flattenFieldErrors(details) : {};
  const detailMessage = typeof details === 'string' ? details : '';
  const message = textValue(error.message) || detailMessage || textValue(envelope.detail) || 'The request could not be completed.';

  return new ApiError({
    kind: 'http',
    status,
    code: textValue(error.code) || null,
    message,
    fieldErrors,
    raw: payload,
  });
}

/** Generic safe copy used by error banners; never includes raw response bodies. */
export function getApiErrorMessage(error, fallback = 'The request could not be completed. Please try again.') {
  if (!(error instanceof ApiError)) return fallback;
  if (error.kind === 'aborted') return '';
  if (error.kind === 'network' || error.kind === 'timeout' || error.kind === 'parse') return fallback;
  return error.message || fallback;
}
