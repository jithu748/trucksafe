import { request } from './client.js';
import { ApiError } from './errors.js';

const API_BASE_URL = (import.meta.env?.VITE_API_BASE_URL || '').replace(/\/$/, '');
const ANALYZE_TIMEOUT_MS = 60_000;
const RECOMMENDATION_STATUSES = new Set(['recommended', 'all_routes_unsafe', 'insufficient_data']);
const ROUTE_STATUSES = new Set(['eligible', 'unsafe', 'incomplete']);

function invalidAnalysisResponse(cause) {
  console.error('Unexpected successful /api/risk/analyze/ response shape.');
  return new ApiError({
    kind: 'parse', status: 200, code: null,
    message: 'The weather analysis service returned an unreadable response.',
    fieldErrors: {}, raw: null, cause,
  });
}

function validGeometry(geometry) {
  return Boolean(geometry && geometry.type === 'LineString' && Array.isArray(geometry.coordinates) && geometry.coordinates.length >= 2);
}

/** @param {unknown} payload */
export function parseAnalyzeResponse(payload) {
  if (
    !payload || typeof payload !== 'object' || !payload.recommendation ||
    !RECOMMENDATION_STATUSES.has(payload.recommendation.status) ||
    !(payload.recommendation.route_id === null || typeof payload.recommendation.route_id === 'string') ||
    !(payload.recommendation.message === null || typeof payload.recommendation.message === 'string') ||
    !Array.isArray(payload.routes) || payload.routes.length < 1 || payload.routes.length > 3
  ) {
    throw invalidAnalysisResponse(new TypeError('Expected recommendation and one to three analyzed routes.'));
  }

  const ids = new Set();
  for (const route of payload.routes) {
    if (
      !route || typeof route.route_id !== 'string' || !route.route_id || ids.has(route.route_id) ||
      !Number.isFinite(route.duration_seconds) || !validGeometry(route.geometry) ||
      !route.summary || !ROUTE_STATUSES.has(route.summary.status) ||
      !Array.isArray(route.checkpoints)
    ) {
      throw invalidAnalysisResponse(new TypeError('Analyzed route did not match the API contract.'));
    }
    ids.add(route.route_id);
  }

  const recommendedId = payload.recommendation.route_id;
  if (recommendedId !== null && !ids.has(recommendedId)) {
    throw invalidAnalysisResponse(new TypeError('Recommendation route_id was not returned in routes.'));
  }
  return payload;
}

/** @param {object} body @param {{signal?: AbortSignal, fetchImpl?: typeof fetch}} [options] */
export async function analyzeRoutes(body, options = {}) {
  const payload = await request('POST', '/api/risk/analyze/', {
    body,
    baseUrl: API_BASE_URL,
    signal: options.signal,
    timeoutMs: ANALYZE_TIMEOUT_MS,
    fetchImpl: options.fetchImpl,
  });
  return parseAnalyzeResponse(payload);
}
