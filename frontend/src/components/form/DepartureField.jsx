import { browserTimeZone } from '../../lib/format.js';

/**
 * @param {{value: string, onChange: (value: string) => void, onBlur: () => void,
 * error?: string, disabled?: boolean}} props
 */
export default function DepartureField({ value, onChange, onBlur, error, disabled = false, inputRef }) {
  const timezone = browserTimeZone();
  return (
    <div className="space-y-2">
      <label htmlFor="departure-local" className="block text-sm font-medium text-slate-800">
        Departure <span className="font-normal text-slate-500">(browser local{timezone ? ` · ${timezone}` : ''})</span>
      </label>
      <input
        ref={inputRef}
        id="departure-local"
        type="datetime-local"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onBlur={onBlur}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? 'departure-local-error' : undefined}
        disabled={disabled}
        className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base text-slate-900 shadow-sm outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-200 disabled:bg-slate-100"
      />
      {error && <p id="departure-local-error" className="text-sm font-medium text-red-700">{error}</p>}
    </div>
  );
}
