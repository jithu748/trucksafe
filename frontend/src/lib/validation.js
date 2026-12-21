import { TRIP_LIMITS } from '../config/constants.js';

const MESSAGES = Object.freeze({
  origin: 'Search and select a start location.',
  destination: 'Search and select a destination.',
  samePlace: 'Destination must differ from the start.',
  departure: 'Choose a departure time between now and 10 days ahead.',
  load: 'Enter a load between 0 and 200,000 lb.',
});

/** @param {unknown} value */
function isResolvedPlace(value) {
  return Boolean(
    value &&
    typeof value === 'object' &&
    Number.isFinite(value.lng) &&
    Number.isFinite(value.lat) &&
    value.lng >= -180 && value.lng <= 180 &&
    value.lat >= -90 && value.lat <= 90,
  );
}

/**
 * @typedef {{originText: string, origin: import('./geo.js').ResolvedPlace|null,
 * destinationText: string, destination: import('./geo.js').ResolvedPlace|null,
 * departureLocal: string, loadLb: string|number}} TripFormValues
 * @typedef {{errors: Record<string, string>, ok: boolean}} TripValidation
 */

/**
 * @param {TripFormValues} values
 * @param {Date} [now]
 * @returns {TripValidation}
 */
export function validateTrip(values, now = new Date()) {
  const errors = {};
  const originResolved = isResolvedPlace(values.origin);
  const destinationResolved = isResolvedPlace(values.destination);

  if (!originResolved) errors.origin = MESSAGES.origin;
  if (!destinationResolved) errors.destination = MESSAGES.destination;

  if (originResolved && destinationResolved) {
    const sameLatitude = Math.abs(values.origin.lat - values.destination.lat) <= TRIP_LIMITS.identicalCoordinateTolerance;
    const sameLongitude = Math.abs(values.origin.lng - values.destination.lng) <= TRIP_LIMITS.identicalCoordinateTolerance;
    if (sameLatitude && sameLongitude) errors.destination = MESSAGES.samePlace;
  }

  const departureMs = values.departureLocal ? new Date(values.departureLocal).getTime() : NaN;
  const departureLeadMs = departureMs - now.getTime();
  if (
    !Number.isFinite(departureMs) ||
    departureLeadMs < TRIP_LIMITS.minimumDepartureLeadMs ||
    departureLeadMs > TRIP_LIMITS.maximumDepartureLeadMs
  ) {
    errors.departure_time = MESSAGES.departure;
  }

  const loadText = String(values.loadLb ?? '').trim();
  const load = loadText === '' ? NaN : Number(loadText);
  if (!Number.isInteger(load) || load < 0 || load > TRIP_LIMITS.maximumLoadLb) {
    errors.load_lb = MESSAGES.load;
  }

  return { errors, ok: Object.keys(errors).length === 0 };
}

export { MESSAGES as TRIP_VALIDATION_MESSAGES };
