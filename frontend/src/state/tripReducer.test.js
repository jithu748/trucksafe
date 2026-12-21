import { describe, expect, it } from 'vitest';
import { createInitialTripState, tripReducer } from './tripReducer.js';
import { ApiError } from '../api/errors.js';

const route = { route_id: 'route-1', distance: 20_000, duration: 1_000, geometry: { type: 'LineString', coordinates: [[-97, 32], [-96, 33]] } };
const analysis = {
  recommendation: { status: 'recommended', route_id: 'route-1', message: null },
  routes: [{ route_id: 'route-1', duration_seconds: 1_000, geometry: route.geometry, summary: { status: 'eligible' }, checkpoints: [] }],
};
const trip = { origin: [-97, 32], destination: [-96, 33], departureIso: '2026-12-22T08:30:00.000Z', loadLb: 35_000 };

describe('tripReducer', () => {
  it('moves through routing, analyzing, and ready, selecting the backend recommendation', () => {
    let state = tripReducer(createInitialTripState(), { type: 'SUBMIT', trip, requestId: 1 });
    expect(state.phase).toBe('routing');
    state = tripReducer(state, { type: 'ROUTES_OK', routes: [route], intervalMiles: 10, requestId: 1 });
    expect(state.phase).toBe('analyzing');
    expect(state.submitted.intervalMiles).toBe(10);
    state = tripReducer(state, { type: 'ANALYSIS_OK', analysis, requestId: 1 });
    expect(state.phase).toBe('ready');
    expect(state.selectedRouteId).toBe('route-1');
    expect(state.analysisByOffset[0]).toBe(analysis);
  });

  it('preserves actual routes when analysis fails', () => {
    let state = tripReducer(createInitialTripState(), { type: 'SUBMIT', trip, requestId: 3 });
    state = tripReducer(state, { type: 'ROUTES_OK', routes: [route], intervalMiles: 10, requestId: 3 });
    const error = new ApiError({ kind: 'http', status: 504, code: 'weather_unavailable', message: 'forecast unavailable', fieldErrors: {}, raw: null });
    state = tripReducer(state, { type: 'ANALYSIS_FAIL', error, requestId: 3 });
    expect(state.phase).toBe('error');
    expect(state.routes).toEqual([route]);
    expect(state.error.stage).toBe('analysis');
  });

  it('drops stale request actions and resets state without changing external form values', () => {
    let state = tripReducer(createInitialTripState(), { type: 'SUBMIT', trip, requestId: 8 });
    const before = state;
    state = tripReducer(state, { type: 'ROUTES_FAIL', error: new Error('stale'), requestId: 7 });
    expect(state).toBe(before);
    state = tripReducer(state, { type: 'RESET', requestId: 9 });
    expect(state).toMatchObject({ phase: 'idle', submitted: null, routes: null, requestId: 9 });
  });
});
