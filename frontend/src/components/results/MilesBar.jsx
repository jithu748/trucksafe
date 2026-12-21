import { RISK_LEVELS } from '../../config/risk.js';
import { formatNumber } from '../../lib/format.js';

/** @param {{milesByLevel: Record<string, number|null>, totalMiles: number|null}} props */
export default function MilesBar({ milesByLevel, totalMiles }) {
  const values = milesByLevel && typeof milesByLevel === 'object' ? milesByLevel : {};
  const denominator = Number.isFinite(totalMiles) && totalMiles > 0 ? totalMiles : null;

  return (
    <div className="space-y-2" aria-label="Miles by risk level">
      <div className="flex h-3 overflow-hidden rounded-full bg-slate-100" aria-hidden="true">
        {RISK_LEVELS.map((level) => {
          const value = values[level.name];
          if (!denominator || !Number.isFinite(value) || value <= 0) return null;
          return <span key={level.name} style={{ width: `${Math.min(100, Math.max(0, value / denominator * 100))}%`, backgroundColor: level.color }} />;
        })}
      </div>
      <ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-600" aria-label="Miles by risk level values">
        {RISK_LEVELS.map((level) => (
          <li key={level.name}>
            <span className="font-medium text-slate-800">{level.name}:</span> {formatNumber(values[level.name])} mi
          </li>
        ))}
      </ul>
    </div>
  );
}
