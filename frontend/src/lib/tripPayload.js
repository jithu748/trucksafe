const METRES_PER_MILE = 1609.344;

/** @param {{origin: number[], destination: number[]}} trip */
export function buildRoutesRequest(trip) {
  return {
    origin: [...trip.origin],
    destination: [...trip.destination],
  };
}

/**
 * Pick the checkpoint interval from the longest returned road route.
 * @param {Array<{distance: number}>} routes
 * @returns {10|25|50}
 */
export function pickInterval(routes) {
  if (!Array.isArray(routes) || routes.length === 0) throw new TypeError('At least one route is required to select a checkpoint interval.');
  const longestDistance = Math.max(...routes.map((route) => Number(route.distance)));
  if (!Number.isFinite(longestDistance) || longestDistance < 0) throw new TypeError('Route distances must be finite non-negative metres.');
  const longestMiles = longestDistance / METRES_PER_MILE;
  if (longestMiles <= 150) return 10;
  if (longestMiles <= 600) return 25;
  return 50;
}

/**
 * Build the exact risk-analysis request shape from actual route results.
 * @param {{routes: Array<{route_id: string, duration: number, geometry: object}>,
 * departureIso: string, loadLb: number, intervalMiles: 10|25|50}} input
 */
export function buildAnalyzeRequest({ routes, departureIso, loadLb, intervalMiles }) {
  const departureDate = new Date(departureIso);
  if (!Number.isFinite(departureDate.getTime())) throw new TypeError('A valid departure instant is required.');
  return {
    departure_time: departureDate.toISOString(),
    load_lb: Number(loadLb),
    interval_miles: intervalMiles,
    routes: routes.map(({ route_id, duration, geometry }) => ({ route_id, duration, geometry })),
  };
}
