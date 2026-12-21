import { describe, expect, it, vi } from 'vitest';
import { createGeocodeClient } from './geocodeApi.js';
import liveNominatim from '../test/fixtures/live-nominatim.json';

const rows = [liveNominatim];

function jsonResponse(body) {
  return { ok: true, status: 200, json: async () => body };
}

describe('Nominatim client', () => {
  it('requests JSONv2 explicitly and maps string lon/lat to numeric API-order coordinates', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse(rows));
    const client = createGeocodeClient({ fetchImpl, now: () => 10_000, geocoderBaseUrl: 'https://nominatim.test/' });
    const results = await client.searchPlaces(' Downtown   Dallas ');

    expect(fetchImpl).toHaveBeenCalledOnce();
    expect(fetchImpl.mock.calls[0][0]).toBe('https://nominatim.test/search?format=jsonv2&limit=5&q=Downtown+Dallas');
    expect(results).toEqual([{
      label: rows[0].display_name,
      lng: Number(rows[0].lon),
      lat: Number(rows[0].lat),
    }]);
  });

  it('caches normalized queries in memory', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse(rows));
    const client = createGeocodeClient({ fetchImpl, now: () => 10_000 });
    await client.searchPlaces('Dallas');
    const second = await client.searchPlaces(' dallas ');
    expect(second[0].label).toBe(rows[0].display_name);
    expect(fetchImpl).toHaveBeenCalledOnce();
  });

  it('keeps request starts at least one second apart', async () => {
    let currentTime = 10_000;
    const sleep = vi.fn(async (milliseconds) => { currentTime += milliseconds; });
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse([]));
    const client = createGeocodeClient({ fetchImpl, now: () => currentTime, sleep });
    await client.searchPlaces('Dallas');
    await client.searchPlaces('Houston');
    expect(sleep).toHaveBeenCalledWith(1_000, undefined);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('serializes simultaneous searches to retain the one-second start guard', async () => {
    let currentTime = 10_000;
    const sleep = vi.fn(async (milliseconds) => { currentTime += milliseconds; });
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse([]));
    const client = createGeocodeClient({ fetchImpl, now: () => currentTime, sleep });
    await Promise.all([client.searchPlaces('Dallas'), client.searchPlaces('Houston')]);
    expect(sleep).toHaveBeenCalledWith(1_000, undefined);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('rejects malformed successful responses as parse errors without logging data', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse([{ lat: 'not-lat', lon: '0', display_name: 'Bad row' }]));
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const client = createGeocodeClient({ fetchImpl, now: () => 10_000 });
    await expect(client.searchPlaces('Dallas')).rejects.toMatchObject({ kind: 'parse', status: 200 });
    expect(log).toHaveBeenCalledWith('Unexpected successful Nominatim response shape.');
    log.mockRestore();
  });
});
