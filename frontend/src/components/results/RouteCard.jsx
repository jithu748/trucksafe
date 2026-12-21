import { routeColor } from '../../config/risk.js';
import { formatDuration, formatLocalTime, formatMiles, formatNumber } from '../../lib/format.js';
import { routeLabel } from '../../lib/routeLabels.js';
import RiskBadge from '../common/RiskBadge.jsx';
import RiskSummary from './RiskSummary.jsx';

const STATUS_LABELS = Object.freeze({ eligible: 'Eligible', unsafe: 'Unsafe', incomplete: 'Incomplete' });
const STATUS_CLASSES = Object.freeze({
  eligible: 'bg-emerald-100 text-emerald-900',
  unsafe: 'bg-red-100 text-red-900',
  incomplete: 'bg-amber-100 text-amber-950',
});

/** @param {{route: object, analyzedRoute: object|null, index: number, recommended: boolean, fastest: boolean, selected: boolean, weatherPending: boolean, weatherFailed: boolean, onSelect: () => void}} props */
export default function RouteCard({ route, analyzedRoute, index, recommended, fastest, selected, weatherPending, weatherFailed, onSelect }) {
  const summary = analyzedRoute?.summary;
  const distance = Number.isFinite(summary?.total_miles)
    ? `${formatNumber(summary.total_miles)} mi`
    : formatMiles(route.distance);
  const duration = formatDuration(analyzedRoute?.duration_seconds ?? route.duration);
  const arrival = analyzedRoute?.checkpoints?.at(-1)?.eta ?? null;
  const routeStatus = summary?.status;
  const title = routeLabel(route.route_id);
  const statusLabel = STATUS_LABELS[routeStatus];
  const statusClass = STATUS_CLASSES[routeStatus];

  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      aria-label={`${title}${recommended ? ', recommended by backend' : ''}`}
      onClick={onSelect}
      className={`w-full rounded-xl border p-4 text-left shadow-sm transition focus:outline-none focus:ring-2 focus:ring-blue-600 ${recommended ? 'border-emerald-500 bg-emerald-50/40 ring-2 ring-emerald-100' : selected ? 'border-blue-500 bg-white ring-1 ring-blue-500' : 'border-slate-200 bg-white hover:border-slate-300'}`}
    >
      <span className="flex flex-wrap items-start justify-between gap-3">
        <span className="flex min-w-0 items-center gap-2">
          <span aria-hidden="true" className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: routeColor(index) }} />
          <span className="font-semibold text-slate-950">{title}</span>
        </span>
        <span className="flex flex-wrap gap-1.5">
          {recommended && <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-900">Recommended</span>}
          {fastest && <span className="rounded-full bg-blue-100 px-2.5 py-1 text-xs font-semibold text-blue-900">Fastest</span>}
          {statusLabel && <span aria-label={`Route status: ${statusLabel}`} className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusClass}`}>{statusLabel}</span>}
        </span>
      </span>

      <span className="mt-3 grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
        <span><span className="block text-xs font-medium uppercase tracking-wide text-slate-500">Distance</span><span className="font-semibold text-slate-900">{distance}</span></span>
        <span><span className="block text-xs font-medium uppercase tracking-wide text-slate-500">Duration</span><span className="font-semibold text-slate-900">{duration}</span></span>
        <span><span className="block text-xs font-medium uppercase tracking-wide text-slate-500">Arrival ETA (browser local)</span><span className="font-semibold text-slate-900">{formatLocalTime(arrival)}</span></span>
      </span>

      {summary ? (
        <div><RiskSummary summary={summary} /></div>
      ) : weatherFailed ? (
        <p className="mt-4 border-t border-slate-100 pt-3 text-sm text-slate-600">Weather not analysed</p>
      ) : weatherPending ? (
        <div className="mt-4 border-t border-slate-100 pt-3" aria-label="Weather risk analysis loading">
          <span className="sr-only">Weather risk analysis loading</span>
          <span className="block h-3 w-40 animate-pulse rounded bg-slate-200" />
          <span className="mt-2 block h-3 w-full animate-pulse rounded bg-slate-100" />
        </div>
      ) : (
        <p className="mt-4 border-t border-slate-100 pt-3 text-sm text-slate-600">Risk summary unavailable</p>
      )}
    </button>
  );
}
