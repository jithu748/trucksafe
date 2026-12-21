export const DEMO_PRESETS = Object.freeze([
  {
    id: 'dfw-dallas',
    label: 'DFW → Downtown Dallas',
    category: 'Short trip',
    origin: { label: 'Dallas Fort Worth International Airport', lng: -97.0403, lat: 32.8998 },
    destination: { label: 'Downtown Dallas', lng: -96.797, lat: 32.7767 },
  },
  {
    id: 'dallas-fort-worth',
    label: 'Dallas → Fort Worth',
    category: 'Mid-length trip',
    origin: { label: 'Downtown Dallas', lng: -96.797, lat: 32.7767 },
    destination: { label: 'Downtown Fort Worth', lng: -97.3308, lat: 32.7555 },
  },
  {
    id: 'dallas-houston',
    label: 'Dallas → Houston',
    category: 'Long-haul trip',
    origin: { label: 'Downtown Dallas', lng: -96.797, lat: 32.7767 },
    destination: { label: 'Downtown Houston', lng: -95.3698, lat: 29.7604 },
  },
]);

function localDateTimeAfter(hours) {
  const date = new Date(Date.now() + hours * 60 * 60 * 1000);
  const pad = (value) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** @param {{onSelect: (preset: object) => void, disabled?: boolean}} props */
export default function DemoPresets({ onSelect, disabled = false }) {
  return (
    <fieldset className="space-y-2" disabled={disabled}>
      <legend className="text-sm font-medium text-slate-800">Demo trips</legend>
      <p className="text-xs text-slate-600">Preset coordinates are filled directly; route options come from the backend.</p>
      <div className="grid gap-2 sm:grid-cols-3">
        {DEMO_PRESETS.map((preset) => (
          <button
            key={preset.id}
            type="button"
            onClick={() => onSelect({ ...preset, loadLb: '35000', departureLocal: localDateTimeAfter(1) })}
            className="min-h-11 rounded-lg border border-slate-300 bg-white px-3 py-2 text-left text-sm hover:border-blue-400 hover:bg-blue-50 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-60"
          >
            <span className="block font-semibold text-slate-800">{preset.label}</span>
            <span className="mt-0.5 block text-xs text-slate-500">{preset.category}</span>
          </button>
        ))}
      </div>
    </fieldset>
  );
}
