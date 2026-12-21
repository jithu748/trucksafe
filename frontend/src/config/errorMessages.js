import { ApiError } from '../api/errors.js';

const ROUTE_ERRORS = Object.freeze({
  route_service_not_configured: 'Routing is not configured on the server (missing API key).',
  route_provider_unavailable: 'Could not get routes. The routing service is unavailable, or no drivable route exists between these points. Try again or adjust the locations.',
  invalid_route_provider_response: 'The routing service returned an unusable response. Try again.',
  invalid_request: 'Check the highlighted trip fields and try again.',
});

const ANALYSIS_ERRORS = Object.freeze({
  invalid_request: 'These routes could not be analysed.',
  invalid_geometry: 'These routes could not be analysed.',
  weather_unavailable: 'Weather data is temporarily unavailable. Routes are shown without risk.',
});

/** Return user-safe route/risk failure copy without exposing raw responses. */
export function plannerErrorMessage(error, stage) {
  if (!(error instanceof ApiError)) return 'Network problem or server error. Check your connection and try again.';
  if (error.kind === 'aborted') return '';
  if (error.kind === 'network' || error.kind === 'timeout' || error.kind === 'parse') {
    return 'Network problem or server error. Check your connection and try again.';
  }
  const known = stage === 'routes' ? ROUTE_ERRORS[error.code] : ANALYSIS_ERRORS[error.code];
  return known || (stage === 'analysis'
    ? 'Weather analysis could not be completed. Routes are shown without risk.'
    : 'Could not get routes. Try again or adjust the locations.');
}
