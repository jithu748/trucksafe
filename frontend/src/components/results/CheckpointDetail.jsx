import { browserTimeZone, formatCoordinates, formatLocalTime, formatNumber, formatTimeInZone } from '../../lib/format.js';
import RiskBadge from '../common/RiskBadge.jsx';
import WeatherFacts from './WeatherFacts.jsx';

const REASON_LABELS = Object.freeze({
  wind: 'Wind',
  rain: 'Rain',
  snow: 'Snow',
  forecast_unavailable: 'Forecast unavailable',
});

function reasonLabel(reason) {
  return REASON_LABELS[reason] ?? String(reason).replaceAll('_', ' ');
}

function loadRuleApplies(checkpoint, loadLb) {
  const wind = checkpoint.weather?.wind_mph;
  if (!checkpoint.reasons?.includes('wind') || !Number.isFinite(wind) || !Number.isFinite(loadLb)) return false;
  if (checkpoint.risk_level === 'Severe') return wind >= 35 && wind < 45 && loadLb > 40_000;
  if (checkpoint.risk_level === 'No Travel') return wind >= 45 && wind < 55 && loadLb > 30_000;
  return false;
}

function ForecastTime({ label, value }) {
  const formatted = formatLocalTime(value);
  return (
    <p>
      <span className="font-medium text-slate-700">{label}:</span>{' '}
      <span title={value ? undefined : 'forecast unavailable'}>{formatted}</span>
    </p>
  );
}

/** @param {{checkpoint: object, loadLb: number}} props */
export default function CheckpointDetail({ checkpoint, loadLb }) {
  const browserZone = browserTimeZone();
  const reasons = Array.isArray(checkpoint.reasons) && checkpoint.reasons.length
    ? checkpoint.reasons.map(reasonLabel)
    : checkpoint.risk_level === 'Low' ? ['No hazards'] : ['No specific reason reported'];
  const affectedMiles = checkpoint.affected_miles;

  return (
    <section className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-4" aria-labelledby="checkpoint-detail-title">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id="checkpoint-detail-title" className="font-semibold text-slate-900">Checkpoint {checkpoint.index}</h3>
        <RiskBadge level={checkpoint.risk_level} />
      </div>
      <dl className="mt-3 grid grid-cols-1 gap-2 text-sm sm:grid-cols-2">
        <div><dt className="inline font-medium text-slate-700">Route mile:</dt> <dd className="inline">{formatNumber(checkpoint.mile)} mi</dd></div>
        <div><dt className="inline font-medium text-slate-700">Covered distance:</dt> <dd className="inline">{formatNumber(affectedMiles)} mi</dd></div>
        <div><dt className="inline font-medium text-slate-700">Coordinates (lat, lon):</dt> <dd className="inline">{formatCoordinates(checkpoint.coordinates)}</dd></div>
        <div><dt className="inline font-medium text-slate-700">ETA (browser local{browserZone ? `, ${browserZone}` : ''}):</dt> <dd className="inline" title={checkpoint.eta ? undefined : 'forecast unavailable'}>{formatLocalTime(checkpoint.eta)}</dd></div>
        {checkpoint.eta && <div><dt className="inline font-medium text-slate-700">America/Chicago equivalent:</dt> <dd className="inline">{formatTimeInZone(checkpoint.eta, 'America/Chicago')}</dd></div>}
      </dl>

      <div className="mt-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Risk reasons</p>
        <ul className="mt-1 flex flex-wrap gap-2">
          {reasons.map((reason, index) => <li key={`${reason}-${index}`} className="rounded-full bg-white px-2.5 py-1 text-xs text-slate-700">{reason}</li>)}
        </ul>
      </div>

      <div className="mt-4 space-y-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Weather at checkpoint</p>
        <WeatherFacts weather={checkpoint.weather} />
        <div className="grid gap-1 text-sm text-slate-600 sm:grid-cols-2">
          <ForecastTime label="Wind forecast hour (browser local)" value={checkpoint.weather?.wind_forecast_time} />
          <ForecastTime label="Precipitation forecast hour (browser local)" value={checkpoint.weather?.precip_forecast_time} />
        </div>
      </div>

      {loadRuleApplies(checkpoint, loadLb) && (
        <p className="mt-4 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm font-medium text-amber-950">
          Load-based wind rule applies
        </p>
      )}
    </section>
  );
}
