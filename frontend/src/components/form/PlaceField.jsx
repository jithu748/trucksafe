import { useState } from 'react';
import { parseCoordinatePair } from '../../lib/geo.js';
import { usePlaceSearch } from '../../hooks/usePlaceSearch.js';

/**
 * @param {{id: string, label: string, value: string, place: import('../../lib/geo.js').ResolvedPlace|null,
 * onChange: (value: string) => void, onResolve: (place: import('../../lib/geo.js').ResolvedPlace) => void,
 * onBlur: () => void, error?: string, disabled?: boolean, inputRef?: import('react').RefObject<HTMLInputElement|null>}} props
 */
export default function PlaceField({ id, label, value, place, onChange, onResolve, onBlur, error, disabled = false, inputRef, searchPlaces }) {
  const [coordinateError, setCoordinateError] = useState('');
  const { status, results, message, search, clear } = usePlaceSearch({ searchPlaces });

  function updateValue(nextValue) {
    onChange(nextValue);
    setCoordinateError('');
    clear();
  }

  function resolveCoordinates() {
    const parsed = parseCoordinatePair(value);
    if (!parsed) {
      setCoordinateError('Enter coordinates as latitude, longitude (for example, 32.78, -96.80).');
      return;
    }
    clear();
    setCoordinateError('');
    onResolve(parsed);
  }

  function handleSubmitSearch(event) {
    event.preventDefault();
    setCoordinateError('');
    void search(value);
  }

  function selectPlace(result) {
    clear();
    setCoordinateError('');
    onChange(result.label);
    onResolve(result);
  }

  const errorId = `${id}-error`;
  const statusId = `${id}-search-status`;

  return (
    <div className="space-y-2">
      <label htmlFor={id} className="block text-sm font-medium text-slate-800">{label}</label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          ref={inputRef}
          id={id}
          type="text"
          value={value}
          onChange={(event) => updateValue(event.target.value)}
          onBlur={onBlur}
          autoComplete="off"
          spellCheck="false"
          placeholder="Search a place or paste lat, lon"
          aria-invalid={Boolean(error || coordinateError)}
          aria-describedby={[error ? errorId : null, coordinateError ? `${id}-coordinate-error` : null, status ? statusId : null].filter(Boolean).join(' ') || undefined}
          className="min-h-11 min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 text-base text-slate-900 shadow-sm outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-200 disabled:bg-slate-100"
          disabled={disabled}
        />
        <button
          type="button"
          onClick={handleSubmitSearch}
          disabled={disabled || status === 'searching'}
          className="min-h-11 rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:cursor-wait disabled:opacity-60"
        >
          {status === 'searching' ? 'Searching…' : 'Search'}
        </button>
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <button
          type="button"
          onClick={resolveCoordinates}
          disabled={disabled}
          className="min-h-11 rounded-md px-2 text-sm font-medium text-blue-700 underline decoration-blue-300 underline-offset-2 hover:text-blue-900 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-60"
        >
          Use coordinates
        </button>
        <span className="text-xs text-slate-500">Coordinates use latitude, longitude order.</span>
      </div>
      {place && (
        <p className="text-sm text-emerald-800" role="status">
          Selected: {place.label} ({place.lat.toFixed(4)}, {place.lng.toFixed(4)})
        </p>
      )}
      {error && <p id={errorId} className="text-sm font-medium text-red-700">{error}</p>}
      {coordinateError && <p id={`${id}-coordinate-error`} className="text-sm text-red-700">{coordinateError}</p>}
      {message && <p id={statusId} className="text-sm text-slate-600" aria-live="polite">{message}</p>}
      {status === 'searching' && <p id={statusId} className="text-sm text-slate-600" aria-live="polite">Searching places…</p>}
      {results.length > 0 && (
        <ul aria-label={`${label} search results`} className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
          {results.map((result, index) => (
            <li key={`${result.lng},${result.lat},${index}`}>
              <button
                type="button"
                onClick={() => selectPlace(result)}
                className="min-h-11 w-full px-3 py-2 text-left text-sm text-slate-800 hover:bg-blue-50 focus:bg-blue-50 focus:outline-none"
              >
                {result.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
