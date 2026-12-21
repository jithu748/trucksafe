import { formatWeatherValue } from '../../lib/format.js';

function Value({ label, value, unit, digits = 1 }) {
  const formatted = formatWeatherValue(value, unit, digits);
  return (
    <span title={formatted.unavailable ? 'forecast unavailable' : undefined}>
      <span className="font-medium text-slate-700">{label}:</span> {formatted.text}
    </span>
  );
}

/** @param {{weather: object|null, compact?: boolean}} props */
export default function WeatherFacts({ weather, compact = false }) {
  const facts = [
    <Value key="wind" label="Wind" value={weather?.wind_mph} unit="mph" />,
    <Value key="rain" label="Rain" value={weather?.rain_in_hr} unit="in/hr" digits={2} />,
    <Value key="snow" label="Snow" value={weather?.snow_in_hr} unit="in/hr" digits={2} />,
  ];
  return (
    <div className={compact ? 'flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-600' : 'grid gap-2 text-sm text-slate-700'} aria-label="Checkpoint weather">
      {facts}
    </div>
  );
}
