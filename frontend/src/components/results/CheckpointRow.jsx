import { useEffect, useRef } from 'react';
import { formatLocalTime, formatNumber } from '../../lib/format.js';
import RiskBadge from '../common/RiskBadge.jsx';
import WeatherFacts from './WeatherFacts.jsx';

/** @param {{checkpoint: object, selected: boolean, onSelect: () => void}} props */
export default function CheckpointRow({ checkpoint, selected, onSelect }) {
  const buttonRef = useRef(null);

  useEffect(() => {
    if (selected) buttonRef.current?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
  }, [selected]);

  return (
    <li>
      <button
        ref={buttonRef}
        type="button"
        aria-pressed={selected}
        onClick={onSelect}
        className={`w-full rounded-lg border p-3 text-left focus:outline-none focus:ring-2 focus:ring-blue-500 ${selected ? 'border-blue-500 bg-blue-50' : 'border-slate-200 bg-white hover:bg-slate-50'} ${checkpoint.risk_level === 'Unknown' ? 'border-dashed' : ''}`}
      >
        <span className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-semibold text-slate-900">Mile {formatNumber(checkpoint.mile)}</span>
          <RiskBadge level={checkpoint.risk_level} size="sm" />
        </span>
        <span className="mt-1 block text-xs text-slate-600">ETA (browser local): {formatLocalTime(checkpoint.eta)}</span>
        <div className="mt-2"><WeatherFacts weather={checkpoint.weather} compact /></div>
      </button>
    </li>
  );
}
