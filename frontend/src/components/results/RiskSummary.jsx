import { formatNumber } from '../../lib/format.js';
import RiskBadge from '../common/RiskBadge.jsx';
import MilesBar from './MilesBar.jsx';

/** @param {{summary: object}} props */
export default function RiskSummary({ summary }) {
  const average = summary?.average_risk;
  const knownAverage = Number.isFinite(average);
  const filledSegments = knownAverage ? Math.round(average) : 0;

  return (
    <section className="mt-4 space-y-3 border-t border-slate-100 pt-3" aria-label="Route risk summary">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Average risk</p>
          <p className="font-semibold text-slate-900">{knownAverage ? `${formatNumber(average)} / 5` : 'n/a'}</p>
          <div className="mt-1 flex gap-1" aria-hidden="true">
            {[1, 2, 3, 4, 5].map((segment) => (
              <span key={segment} className={`h-1.5 w-5 rounded-full ${segment <= filledSegments ? 'bg-blue-600' : 'bg-slate-200'}`} />
            ))}
          </div>
        </div>
        <div className="flex flex-col items-start gap-1">
          <span className="text-xs font-medium uppercase tracking-wide text-slate-500">Maximum risk</span>
          <RiskBadge level={summary?.max_level ?? 'Unknown'} size="sm" />
        </div>
      </div>
      <p className="text-xs font-medium uppercase tracking-wide text-slate-500">Distance by risk level</p>
      <MilesBar milesByLevel={summary?.miles_by_level ?? {}} totalMiles={summary?.total_miles ?? null} />
    </section>
  );
}
