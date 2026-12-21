import { describe, expect, it, vi } from 'vitest';
import { fetchRoutes } from './routesApi.js';
import { analyzeRoutes } from './riskApi.js';

const geometry = { type: 'LineString', coordinates: [[-97, 32], [-96, 33]] };
const route = { route_id: 'route-1', distance: 12_000, duration: 900, geometry };
const analyzed = {
  recommendation: { status: 'recommended', route_id: 'route-1', message: null },
  routes: [{
    route_id: 'route-1', duration_seconds: 900, geometry,
    summary: { status: 'eligible', total_miles: 7.46, miles_by_level: { Low: 7.46 }, average_risk: 1, max_level: 'Low' },
    checkpoints: [],
  }],
};

function jsonResponse(body, status = 200) {
  return { ok: status >= 200 && status < 300, status, json: async () => body };
}

describe('routing API clients', () => {
  it('posts resolved origin/destination coordinates to the routes endpoint', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse({ routes: [route] }));
    await expect(fetchRoutes({ origin: [-97, 32], destination: [-96, 33] }, { fetchImpl })).resolves.toEqual({ routes: [route] });
    expect(fetchImpl).toHaveBeenCalledWith('/api/routes/', expect.objectContaining({
      method: 'POST',
      body: '{"origin":[-97,32],"destination":[-96,33]}',
      signal: expect.any(AbortSignal),
    }));
  });

  it('rejects route responses outside the verified response shape', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse({ routes: [] }));
    await expect(fetchRoutes({ origin: [0, 0], destination: [1, 1] }, { fetchImpl })).rejects.toMatchObject({ kind: 'parse', status: 200 });
    expect(log).toHaveBeenCalledWith('Unexpected successful /api/routes/ response shape.');
    log.mockRestore();
  });

  it('posts risk analysis with its API path and accepts the recommendation contract', async () => {
    const requestBody = {
      departure_time: '2026-12-22T08:30:00.000Z', load_lb: 35_000, interval_miles: 10,
      routes: [{ route_id: 'route-1', duration: 900, geometry }],
    };
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse(analyzed));
    await expect(analyzeRoutes(requestBody, { fetchImpl })).resolves.toEqual(analyzed);
    expect(fetchImpl).toHaveBeenCalledWith('/api/risk/analyze/', expect.objectContaining({
      method: 'POST', body: JSON.stringify(requestBody), signal: expect.any(AbortSignal),
    }));
  });

  it('rejects recommendations pointing to routes absent from the response', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const bad = { ...analyzed, recommendation: { ...analyzed.recommendation, route_id: 'route-9' } };
    await expect(analyzeRoutes({}, { fetchImpl: vi.fn().mockResolvedValue(jsonResponse(bad)) })).rejects.toMatchObject({ kind: 'parse' });
    expect(log).toHaveBeenCalledWith('Unexpected successful /api/risk/analyze/ response shape.');
    log.mockRestore();
  });
});
