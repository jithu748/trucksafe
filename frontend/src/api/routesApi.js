import { request } from './client.js';
import { ApiError } from './errors.js';

const API_BASE_URL = (import.meta.env?.VITE_API_BASE_URL || '').replace(/\/$/, '');
const ROUTES_TIMEOUT_MS = 45_000;

function invalidRouteResponse(cause) {
  console.error('Unexpected successful /api/routes/ response shape.');
  return new ApiError({
    kind: 'parse', status: 200, code: null,
    message: 'The routing service returned an unreadable response.',
    fieldErrors: {}, raw: null, cause,
  });
}

function validGeometry(geometry) {
  return Boolean(
    geometry && geometry.type === 'LineString' && Array.isArray(geometry.coordinates) &&
    geometry.coordinates.length >= 2 && geometry.coordinates.every((position) =>
      Array.isArray(position) && position.length >= 2 &&
      Number.isFinite(position[0]) && position[0] >= -180 && position[0] <= 180 &&
      Number.isFinite(position[1]) && position[1] >= -90 && position[1] <= 90),
  );
}

/** @param {unknown} payload */
export function parseRoutesResponse(payload) {
  if (!payload || typeof payload !== 'object' || !Array.isArray(payload.routes) || payload.routes.length < 1 || payload.routes.length > 3) {
    throw invalidRouteResponse(new TypeError('Expected between one and three routes.'));
  }
  const ids = new Set();
  for (const route of payload.routes) {
    if (
      !route || typeof route.route_id !== 'string' || !route.route_id || ids.has(route.route_id) ||
      !Number.isFinite(route.distance) || route.distance < 0 ||
      !Number.isFinite(route.duration) || route.duration < 0 || !validGeometry(route.geometry)
    ) {
      throw invalidRouteResponse(new TypeError('Route item did not match the API contract.'));
    }
    ids.add(route.route_id);
  }
  return payload;
}

/**
 * @param {{origin: number[], destination: number[]}} body
 * @param {{signal?: AbortSignal, fetchImpl?: typeof fetch}} [options]
 */
export async function fetchRoutes(body, options = {}) {
  const payload = await request('POST', '/api/routes/', {
    body,
    baseUrl: API_BASE_URL,
    signal: options.signal,
    timeoutMs: ROUTES_TIMEOUT_MS,
    fetchImpl: options.fetchImpl,
  });
  return parseRoutesResponse(payload);
}
