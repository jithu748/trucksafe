import { useMemo, useRef, useState } from 'react';
import DemoPresets from './DemoPresets.jsx';
import DepartureField from './DepartureField.jsx';
import LoadField from './LoadField.jsx';
import PlaceField from './PlaceField.jsx';
import { validateTrip } from '../../lib/validation.js';

const EMPTY_VALUES = Object.freeze({
  originText: '', origin: null,
  destinationText: '', destination: null,
  departureLocal: '', loadLb: '35000',
});

const SERVER_FIELD_MAP = Object.freeze({
  origin: 'origin',
  destination: 'destination',
  load_lb: 'load_lb',
  departure_time: 'departure_time',
});

/**
 * @param {{onSubmit?: (trip: object) => void, onCancel?: () => void,
 * busy?: boolean, serverErrors?: Record<string, string>}} props
 */
export default function TripForm({ onSubmit = () => {}, onCancel = () => {}, busy = false, serverErrors = {} }) {
  const [values, setValues] = useState(() => ({ ...EMPTY_VALUES }));
  const [touched, setTouched] = useState({});
  const [submitted, setSubmitted] = useState(false);
  const [formError, setFormError] = useState('');
  const originRef = useRef(null);
  const destinationRef = useRef(null);
  const departureRef = useRef(null);
  const loadRef = useRef(null);

  const validation = useMemo(() => validateTrip(values), [values]);
  const visibleErrors = {};
  for (const field of ['origin', 'destination', 'departure_time', 'load_lb']) {
    if (touched[field] || submitted) visibleErrors[field] = validation.errors[field] || '';
  }

  let unmatchedServerError = '';
  const mappedServerErrors = {};
  for (const [key, message] of Object.entries(serverErrors ?? {})) {
    const field = SERVER_FIELD_MAP[key];
    if (field) mappedServerErrors[field] = message;
    else unmatchedServerError ||= message;
  }

  function change(field, nextValue) {
    setValues((current) => ({ ...current, [field]: nextValue }));
    setFormError('');
  }

  function blur(field) {
    setTouched((current) => ({ ...current, [field]: true }));
  }

  function applyPreset(preset) {
    setValues({
      originText: preset.origin.label,
      origin: preset.origin,
      destinationText: preset.destination.label,
      destination: preset.destination,
      departureLocal: preset.departureLocal,
      loadLb: preset.loadLb,
    });
    setTouched({});
    setSubmitted(false);
    setFormError('');
  }

  function swapPlaces() {
    setValues((current) => ({
      ...current,
      originText: current.destinationText,
      origin: current.destination,
      destinationText: current.originText,
      destination: current.origin,
    }));
    setTouched({});
  }

  function handleSubmit(event) {
    event.preventDefault();
    setSubmitted(true);
    const result = validateTrip(values);
    if (!result.ok) {
      const firstInvalid = ['origin', 'destination', 'departure_time', 'load_lb'].find((field) => result.errors[field]);
      const refs = { origin: originRef, destination: destinationRef, departure_time: departureRef, load_lb: loadRef };
      refs[firstInvalid]?.current?.focus();
      return;
    }

    setFormError('');
    onSubmit({
      origin: [values.origin.lng, values.origin.lat],
      destination: [values.destination.lng, values.destination.lat],
      departureIso: new Date(values.departureLocal).toISOString(),
      loadLb: Number(values.loadLb),
      originLabel: values.origin.label,
      destinationLabel: values.destination.label,
    });
  }

  const fieldError = (field) => mappedServerErrors[field] || visibleErrors[field] || '';

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5" aria-label="Trip planner">
      <DemoPresets onSelect={applyPreset} disabled={busy} />
      <div className="space-y-4">
        <PlaceField
          id="origin"
          label="Origin"
          value={values.originText}
          place={values.origin}
          inputRef={originRef}
          disabled={busy}
          error={fieldError('origin')}
          onChange={(text) => setValues((current) => ({ ...current, originText: text, origin: null }))}
          onResolve={(place) => setValues((current) => ({ ...current, originText: place.label, origin: place }))}
          onBlur={() => blur('origin')}
        />
        <div className="flex justify-center">
          <button
            type="button"
            onClick={swapPlaces}
            disabled={busy}
            aria-label="Swap origin and destination"
            className="min-h-11 rounded-full border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-60"
          >
            ↕ Swap locations
          </button>
        </div>
        <PlaceField
          id="destination"
          label="Destination"
          value={values.destinationText}
          place={values.destination}
          inputRef={destinationRef}
          disabled={busy}
          error={fieldError('destination')}
          onChange={(text) => setValues((current) => ({ ...current, destinationText: text, destination: null }))}
          onResolve={(place) => setValues((current) => ({ ...current, destinationText: place.label, destination: place }))}
          onBlur={() => blur('destination')}
        />
      </div>

      <DepartureField
        inputRef={departureRef}
        value={values.departureLocal}
        onChange={(value) => change('departureLocal', value)}
        onBlur={() => blur('departure_time')}
        error={fieldError('departure_time')}
        disabled={busy}
      />
      <LoadField
        inputRef={loadRef}
        value={values.loadLb}
        onChange={(value) => change('loadLb', value)}
        onBlur={() => blur('load_lb')}
        error={fieldError('load_lb')}
        disabled={busy}
      />

      {(formError || unmatchedServerError) && (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          {formError || unmatchedServerError}
        </p>
      )}
      <div className="flex items-center gap-3">
        {busy ? (
          <button type="button" onClick={onCancel} className="min-h-11 rounded-lg border border-slate-300 px-4 text-sm font-semibold text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500">
            Cancel
          </button>
        ) : (
          <button type="submit" className="min-h-11 rounded-lg bg-blue-700 px-5 text-sm font-semibold text-white hover:bg-blue-800 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2">
            Plan routes
          </button>
        )}
        <span className="sr-only" aria-live="polite">{submitted && !validation.ok ? 'Trip form has validation errors.' : ''}</span>
      </div>
    </form>
  );
}
