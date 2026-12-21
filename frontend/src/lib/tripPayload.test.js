import { describe, expect, it } from 'vitest';
import { buildAnalyzeRequest, buildRoutesRequest, pickInterval } from './tripPayload.js';

const route = (distance, route_id = 'route-1') => ({
  route_id,
  distance,
  duration: 3600,
  geometry: { type: 'LineString', coordinates: [[-97, 32], [-96, 33]] },
});

describe('trip payload helpers', () => {
  it('builds the routes request with only coordinate arrays', () => {
    expect(buildRoutesRequest({ origin: [-97, 32], destination: [-96, 33], loadLb: 35_000 })).toEqual({
      origin: [-97, 32], destination: [-96, 33],
    });
  });

  it.each([
    [0, 10],
    [150 * 1609.344, 10],
    [150.01 * 1609.344, 25],
    [600 * 1609.344, 25],
    [600.01 * 1609.344, 50],
  ])('selects interval %s metres => %s miles', (distance, interval) => {
    expect(pickInterval([route(distance)])).toBe(interval);
  });

  it('uses the longest returned route when selecting the interval', () => {
    expect(pickInterval([route(100_000), route(700_000, 'route-2')])).toBe(25);
  });

  it('builds the analyze request with actual route IDs, seconds and GeoJSON only', () => {
    const inputRoute = { ...route(10_000), extra: 'discard', geometry: { type: 'LineString', coordinates: [[1, 2], [3, 4]] } };
    expect(buildAnalyzeRequest({
      routes: [inputRoute], departureIso: '2026-12-22T08:30:00.000Z', loadLb: 35_000, intervalMiles: 10,
    })).toEqual({
      departure_time: '2026-12-22T08:30:00.000Z',
      load_lb: 35_000,
      interval_miles: 10,
      routes: [{ route_id: 'route-1', duration: 3600, geometry: inputRoute.geometry }],
    });
  });
});
