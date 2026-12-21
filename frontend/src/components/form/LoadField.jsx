const LOAD_PRESETS = [
  { label: 'Empty', value: 0 },
  { label: '30,000', value: 30_000 },
  { label: '40,000', value: 40_000 },
  { label: '80,000', value: 80_000 },
];

/** @param {{value: string, onChange: (value: string) => void, onBlur: () => void, error?: string, disabled?: boolean}} props */
export default function LoadField({ value, onChange, onBlur, error, disabled = false, inputRef }) {
  return (
    <div className="space-y-2">
      <label htmlFor="load-lb" className="block text-sm font-medium text-slate-800">Load (lb)</label>
      <input
        ref={inputRef}
        id="load-lb"
        type="number"
        inputMode="numeric"
        min="0"
        max="200000"
        step="1"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onBlur={onBlur}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? 'load-lb-error load-lb-help' : 'load-lb-help'}
        disabled={disabled}
        className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 text-base text-slate-900 shadow-sm outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-200 disabled:bg-slate-100"
      />
      {error && <p id="load-lb-error" className="text-sm font-medium text-red-700">{error}</p>}
      <p id="load-lb-help" className="text-xs leading-5 text-slate-600">
        Wind rules change above 30,000 lb (45–54 mph) and 40,000 lb (35–44 mph).
      </p>
      <div className="flex flex-wrap gap-2" aria-label="Common load values">
        {LOAD_PRESETS.map((preset) => (
          <button
            key={preset.value}
            type="button"
            onClick={() => onChange(String(preset.value))}
            disabled={disabled}
            className="min-h-11 rounded-full border border-slate-300 bg-white px-3 text-sm text-slate-700 hover:border-blue-400 hover:text-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-60"
          >
            {preset.label}
          </button>
        ))}
      </div>
    </div>
  );
}
