import { routeLabel } from './routeLabels.js';

function tenths(value) {
  return Math.round(value * 10) / 10;
}

/**
 * Explain the backend's recommendation against the fastest returned route.
 * This is explanation only: it never changes the backend-selected route.
 * @param {{recommendation: object, routes: Array<object>}} analysis
 * @returns {string[]}
 */
export function explainRecommendation(analysis) {
  const recommendation = analysis?.recommendation;
  if (!recommendation || recommendation.status !== 'recommended' || !recommendation.route_id) return [];

  const recommended = analysis.routes?.find((route) => route.route_id === recommendation.route_id);
  const fastest = analysis.routes?.reduce((best, route) =>
    !best || route.duration_seconds < best.duration_seconds ? route : best, null);
  if (!recommended || !fastest) return [`The backend recommended ${routeLabel(recommendation.route_id)}.`];
  if (recommended.route_id === fastest.route_id) return ['Safest and fastest.'];

  const recommendedMiles = recommended.summary?.miles_by_level;
  const fastestMiles = fastest.summary?.miles_by_level;
  for (const [level, description] of [['Severe', 'Severe'], ['High', 'High']]) {
    const chosen = recommendedMiles?.[level];
    const quick = fastestMiles?.[level];
    if (!Number.isFinite(chosen) || !Number.isFinite(quick)) continue;
    const difference = tenths(chosen) - tenths(quick);
    if (difference < 0) return [`${Math.abs(difference).toFixed(1)} fewer ${description} miles than the fastest route.`];
    if (difference > 0) return [`${difference.toFixed(1)} more ${description} miles than the fastest route.`];
  }

  const chosenAverage = recommended.summary?.average_risk;
  const quickAverage = fastest.summary?.average_risk;
  if (Number.isFinite(chosenAverage) && Number.isFinite(quickAverage) && chosenAverage !== quickAverage) {
    const difference = Math.abs(chosenAverage - quickAverage).toFixed(2);
    return [`${difference} ${chosenAverage < quickAverage ? 'lower' : 'higher'} average risk than the fastest route.`];
  }

  const chosenDuration = recommended.duration_seconds;
  const quickDuration = fastest.duration_seconds;
  if (Number.isFinite(chosenDuration) && Number.isFinite(quickDuration) && chosenDuration !== quickDuration) {
    const minutes = Math.max(1, Math.round(Math.abs(chosenDuration - quickDuration) / 60));
    return [`${minutes} min ${chosenDuration > quickDuration ? 'longer' : 'shorter'} than the fastest route.`];
  }

  return ['Shortest travel time among equally safe routes.'];
}
