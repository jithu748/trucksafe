import { describe, expect, it } from 'vitest';
import { validateTrip, TRIP_VALIDATION_MESSAGES } from './validation.js';

const now = new Date(2026, 5, 15, 12, 0, 0, 0);
const origin = { label: 'Origin', lng: -96.8, lat: 32.78 };
const destination = { label: 'Destination', lng: -95.37, lat: 29.76 };

function localValue(date) {
  const pad = (part) => String(part).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function validValues(overrides = {}) {
  return {
    originText: origin.label,
    origin,
    destinationText: destination.label,
    destination,
    departureLocal: localValue(new Date(now.getTime() + 60 * 60 * 1000)),
    loadLb: '35000',
    ...overrides,
  };
}

describe('validateTrip', () => {
  it('accepts a valid trip', () => {
    expect(validateTrip(validValues(), now)).toEqual({ errors: {}, ok: true });
  });

  it('requires resolved origin and destination selections', () => {
    const result = validateTrip(validValues({ origin: null, destination: null }), now);
    expect(result.errors.origin).toBe(TRIP_VALIDATION_MESSAGES.origin);
    expect(result.errors.destination).toBe(TRIP_VALIDATION_MESSAGES.destination);
  });

  it('rejects places within 0.001 degrees in both axes', () => {
    const result = validateTrip(validValues({ destination: { label: 'Near', lng: -96.7991, lat: 32.7809 } }), now);
    expect(result.errors.destination).toBe(TRIP_VALIDATION_MESSAGES.samePlace);
  });

  it('accepts places outside the equality tolerance', () => {
    const result = validateTrip(validValues({ destination: { label: 'Near', lng: -96.7989, lat: 32.7809 } }), now);
    expect(result.errors.destination).toBeUndefined();
  });

  it('accepts the inclusive departure limits and rejects dates beyond them', () => {
    const minusFive = localValue(new Date(now.getTime() - 5 * 60 * 1000));
    const plusTenDays = localValue(new Date(now.getTime() + 10 * 24 * 60 * 60 * 1000));
    expect(validateTrip(validValues({ departureLocal: minusFive }), now).errors.departure_time).toBeUndefined();
    expect(validateTrip(validValues({ departureLocal: plusTenDays }), now).errors.departure_time).toBeUndefined();
    expect(validateTrip(validValues({ departureLocal: localValue(new Date(now.getTime() - 6 * 60 * 1000)) }), now).errors.departure_time).toBe(TRIP_VALIDATION_MESSAGES.departure);
    expect(validateTrip(validValues({ departureLocal: localValue(new Date(now.getTime() + 10 * 24 * 60 * 60 * 1000 + 60_000)) }), now).errors.departure_time).toBe(TRIP_VALIDATION_MESSAGES.departure);
  });

  it.each(['', '-1', '200001', '1.5', 'not a number'])('rejects invalid load %s', (loadLb) => {
    expect(validateTrip(validValues({ loadLb }), now).errors.load_lb).toBe(TRIP_VALIDATION_MESSAGES.load);
  });

  it.each(['0', '1', '200000'])('accepts load boundary %s lb', (loadLb) => {
    expect(validateTrip(validValues({ loadLb }), now).errors.load_lb).toBeUndefined();
  });
});
