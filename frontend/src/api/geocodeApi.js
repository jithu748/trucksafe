import { TRIP_LIMITS } from '../config/constants.js';
import { ApiError } from './errors.js';
import { request } from './client.js';

const GEOCODER_BASE_URL = (import.meta.env?.VITE_GEOCODER_URL || 'https://nominatim.openstreetmap.org').replace(/\/$/, '');

/**
 * @typedef {{label: string, lng: number, lat: number}} PlaceResult
 * @typedef {{fetchImpl?: typeof fetch, now?: () => number, sleep?: (ms: number, signal?: AbortSignal) => Promise<void>,
 * minIntervalMs?: number, timeoutMs?: number, geocoderBaseUrl?: string}} GeocodeClientOptions
 */

function abortError() {
  return new ApiError({ kind: 'aborted', status: null, code: null, message: 'The search was cancelled.', fieldErrors: {}, raw: null });
}

/** @param {number} ms @param {AbortSignal|undefined} signal */
function abortableSleep(ms, signal) {
  if (signal?.aborted) return Promise.reject(abortError());
  return new Promise((resolve, reject) => {
    const timer = setTimeout(done, ms);
    function done() {
      signal?.removeEventListener('abort', cancelled);
      resolve();
    }
    function cancelled() {
      clearTimeout(timer);
      signal?.removeEventListener('abort', cancelled);
      reject(abortError());
    }
    signal?.addEventListener('abort', cancelled, { once: true });
  });
}

/** @param {unknown} rows @returns {PlaceResult[]} */
function normalizeResults(rows) {
  if (!Array.isArray(rows)) throw new TypeError('Expected a JSON array of places.');
  return rows.map((row) => {
    if (!row || typeof row !== 'object') throw new TypeError('Place result must be an object.');
    const { lat, lon, display_name: displayName } = /** @type {Record<string, unknown>} */ (row);
    if (typeof lat !== 'string' || typeof lon !== 'string' || typeof displayName !== 'string' || !displayName.trim()) {
      throw new TypeError('Place result is missing lat, lon, or display_name.');
    }
    const parsedLat = Number(lat);
    const parsedLng = Number(lon);
    if (
      !Number.isFinite(parsedLat) || parsedLat < -90 || parsedLat > 90 ||
      !Number.isFinite(parsedLng) || parsedLng < -180 || parsedLng > 180
    ) {
      throw new TypeError('Place result has invalid coordinates.');
    }
    return { label: displayName, lng: parsedLng, lat: parsedLat };
  });
}

/**
 * Creates an explicit-search-only Nominatim client with an in-memory query cache
 * and a one-request-per-second start guard.
 * @param {GeocodeClientOptions} [options]
 */
export function createGeocodeClient(options = {}) {
  const fetchImpl = options.fetchImpl ?? fetch;
  const now = options.now ?? Date.now;
  const sleep = options.sleep ?? abortableSleep;
  const minIntervalMs = options.minIntervalMs ?? TRIP_LIMITS.geocodeRequestIntervalMs;
  const timeoutMs = options.timeoutMs ?? TRIP_LIMITS.geocodeTimeoutMs;
  const geocoderBaseUrl = (options.geocoderBaseUrl ?? GEOCODER_BASE_URL).replace(/\/$/, '');
  const cache = new Map();
  let nextRequestAt = -Infinity;

  async function searchPlaces(query, { signal } = {}) {
    const normalizedQuery = typeof query === 'string' ? query.trim().replace(/\s+/g, ' ') : '';
    if (normalizedQuery.length < TRIP_LIMITS.minimumSearchLength) {
      throw new ApiError({ kind: 'http', status: null, code: 'query_too_short', message: 'Enter at least 3 characters.', fieldErrors: {}, raw: null });
    }
    const cacheKey = normalizedQuery.toLocaleLowerCase();
    if (cache.has(cacheKey)) return cache.get(cacheKey).map((place) => ({ ...place }));

    // Reserve a start slot before awaiting so concurrent field searches cannot
    // both wake and start together after the same delay.
    const scheduledStartAt = Math.max(now(), nextRequestAt);
    nextRequestAt = scheduledStartAt + minIntervalMs;
    const delayMs = scheduledStartAt - now();
    if (delayMs > 0) await sleep(delayMs, signal);
    if (signal?.aborted) throw abortError();

    const searchUrl = new URL(`${geocoderBaseUrl}/search`);
    searchUrl.search = new URLSearchParams({ format: 'jsonv2', limit: '5', q: normalizedQuery }).toString();
    const rows = await request('GET', `${searchUrl.pathname}${searchUrl.search}`, {
      baseUrl: searchUrl.origin,
      signal,
      timeoutMs,
      fetchImpl,
    });

    try {
      const results = normalizeResults(rows);
      cache.set(cacheKey, results);
      return results.map((place) => ({ ...place }));
    } catch (cause) {
      // Keep diagnostics about the schema only; never log returned place data.
      console.error('Unexpected successful Nominatim response shape.');
      throw new ApiError({
        kind: 'parse', status: 200, code: null,
        message: 'The place search returned an unreadable response.',
        fieldErrors: {}, raw: null, cause,
      });
    }
  }

  return {
    searchPlaces,
    clearCache() { cache.clear(); },
  };
}

const defaultGeocodeClient = createGeocodeClient();

/** @param {string} query @param {{signal?: AbortSignal}} [options] */
export function searchPlaces(query, options) {
  return defaultGeocodeClient.searchPlaces(query, options);
}
