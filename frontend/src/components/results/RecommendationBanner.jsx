import { browserTimeZone, formatLocalTime } from '../../lib/format.js';
import { explainRecommendation } from '../../lib/explain.js';
import { routeLabel } from '../../lib/routeLabels.js';

const COPY = Object.freeze({
  all_routes_unsafe: 'The backend marked every returned route unsafe. Review the checkpoints before making a dispatch decision.',
  insufficient_data: 'The backend could not recommend a route with the available forecast data.',
});

/** @param {{analysis: object, departureIso: string|null}} props */
export default function RecommendationBanner({ analysis, departureIso }) {
  if (!analysis?.recommendation) return null;
  const recommendation = analysis.recommendation;
  const heading = recommendation.status === 'recommended'
    ? `Recommended: ${routeLabel(recommendation.route_id)}`
    : recommendation.status === 'all_routes_unsafe'
      ? 'Do not dispatch'
      : 'Not enough forecast data to recommend a route';
  const style = recommendation.status === 'recommended'
    ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
    : recommendation.status === 'all_routes_unsafe'
      ? 'border-red-200 bg-red-50 text-red-950'
      : 'border-amber-200 bg-amber-50 text-amber-950';
  const explanations = explainRecommendation(analysis);
  const browserZone = browserTimeZone();

  return (
    <section aria-labelledby="recommendation-heading" className={`rounded-xl border px-4 py-4 ${style}`}>
      <p className="text-xs font-medium uppercase tracking-wide opacity-80">
        {departureIso ? `Departing ${formatLocalTime(departureIso)} (browser local${browserZone ? `, ${browserZone}` : ''})` : 'Current departure'}
      </p>
      <h2 id="recommendation-heading" className="mt-1 text-lg font-semibold">{heading}</h2>
      {recommendation.message ? (
        <p className="mt-2 text-sm">{recommendation.message}</p>
      ) : recommendation.status !== 'recommended' ? (
        <p className="mt-2 text-sm">{COPY[recommendation.status]}</p>
      ) : null}
      {explanations.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-2" aria-label="Recommendation explanation">
          {explanations.map((reason) => <li key={reason} className="rounded-full bg-white/80 px-3 py-1 text-sm font-medium">{reason}</li>)}
        </ul>
      )}
    </section>
  );
}
