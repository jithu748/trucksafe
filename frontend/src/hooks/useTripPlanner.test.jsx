import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../api/errors.js';
import { useTripPlanner } from './useTripPlanner.js';

const geometry = { type: 'LineString', coordinates: [[-97.04, 32.89], [-96.8, 32.78]] };
const route1 = { route_id: 'route-1', distance: 80_000, duration: 1_800, geometry };
const route2 = { route_id: 'route-2', distance: 300_000, duration: 2_000, geometry };
const trip = {
  origin: [-97.04, 32.89], destination: [-96.8, 32.78],
  departureIso: '2026-12-22T08:30:00.000Z', loadLb: 35_000,
  originLabel: 'DFW', destinationLabel: 'Dallas',
};

function analysisFor(routeId = 'route-1') {
  return {
    recommendation: { status: 'recommended', route_id: routeId, message: null },
    routes: [route1, route2].map((route) => ({
      route_id: route.route_id,
      duration_seconds: route.duration,
      geometry: route.geometry,
      summary: { status: 'eligible', total_miles: route.distance / 1609.344 },
      checkpoints: [],
    })),
  };
}

function weatherError() {
  return new ApiError({
    kind: 'http', status: 504, code: 'weather_unavailable',
    message: 'provider detail', fieldErrors: {}, raw: null,
  });
}

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

describe('useTripPlanner', () => {
  it('submits exact route coordinates, chooses the longest-route interval, and analyzes actual route data', async () => {
    const routesRequest = vi.fn().mockResolvedValue({ routes: [route1, route2] });
    const analyzeRequest = vi.fn().mockResolvedValue(analysisFor('route-2'));
    const { result } = renderHook(() => useTripPlanner({ routesRequest, analyzeRequest }));

    await act(async () => { await result.current.submit(trip); });

    expect(routesRequest).toHaveBeenCalledWith(
      { origin: trip.origin, destination: trip.destination },
      { signal: expect.any(AbortSignal) },
    );
    expect(analyzeRequest).toHaveBeenCalledWith({
      departure_time: trip.departureIso,
      load_lb: 35_000,
      interval_miles: 25,
      routes: [
        { route_id: 'route-1', duration: 1_800, geometry },
        { route_id: 'route-2', duration: 2_000, geometry },
      ],
    }, { signal: expect.any(AbortSignal) });
    expect(result.current.state.phase).toBe('ready');
    expect(result.current.state.selectedRouteId).toBe('route-2');
    expect(result.current.state.submitted.intervalMiles).toBe(25);
  });

  it('sets a route-stage error and exposes backend field errors', async () => {
    const routesRequest = vi.fn().mockRejectedValue(new ApiError({
      kind: 'http', status: 400, code: 'invalid_request', message: 'invalid',
      fieldErrors: { origin: 'invalid coordinate' }, raw: null,
    }));
    const analyzeRequest = vi.fn();
    const { result } = renderHook(() => useTripPlanner({ routesRequest, analyzeRequest }));

    await act(async () => { await result.current.submit(trip); });

    expect(result.current.state.phase).toBe('error');
    expect(result.current.state.error.stage).toBe('routes');
    expect(result.current.serverErrors).toEqual({ origin: 'invalid coordinate' });
    expect(analyzeRequest).not.toHaveBeenCalled();
  });

  it('keeps routes after analysis failure and retries analysis without requesting routes again', async () => {
    const routesRequest = vi.fn().mockResolvedValue({ routes: [route1, route2] });
    const analyzeRequest = vi.fn().mockRejectedValueOnce(weatherError()).mockResolvedValueOnce(analysisFor('route-1'));
    const { result } = renderHook(() => useTripPlanner({ routesRequest, analyzeRequest }));

    await act(async () => { await result.current.submit(trip); });
    expect(result.current.state.phase).toBe('error');
    expect(result.current.state.error.stage).toBe('analysis');
    expect(result.current.state.routes).toEqual([route1, route2]);
    expect(result.current.currentAnalysis).toBeNull();

    await act(async () => { await result.current.retryAnalysis(); });
    expect(routesRequest).toHaveBeenCalledOnce();
    expect(analyzeRequest).toHaveBeenCalledTimes(2);
    expect(result.current.state.phase).toBe('ready');
    expect(result.current.state.routes).toEqual([route1, route2]);
  });

  it('aborts a previous trip and ignores its late route response', async () => {
    const first = deferred();
    const routesRequest = vi.fn()
      .mockReturnValueOnce(first.promise)
      .mockResolvedValueOnce({ routes: [route2] });
    const analyzeRequest = vi.fn().mockResolvedValue({
      recommendation: { status: 'recommended', route_id: 'route-2', message: null },
      routes: [{ route_id: 'route-2', duration_seconds: 2_000, geometry, summary: { status: 'eligible' }, checkpoints: [] }],
    });
    const { result } = renderHook(() => useTripPlanner({ routesRequest, analyzeRequest }));
    let firstSubmit;
    act(() => { firstSubmit = result.current.submit({ ...trip, originLabel: 'Old trip' }); });
    const firstSignal = routesRequest.mock.calls[0][1].signal;

    await act(async () => { await result.current.submit({ ...trip, originLabel: 'New trip' }); });
    expect(firstSignal.aborted).toBe(true);
    expect(result.current.state.submitted.originLabel).toBe('New trip');

    await act(async () => {
      first.resolve({ routes: [route1] });
      await firstSubmit;
    });
    expect(result.current.state.routes).toEqual([route2]);
    expect(result.current.state.selectedRouteId).toBe('route-2');
  });

  it('cancels active work, returns planner state to idle, and ignores a late response', async () => {
    const pending = deferred();
    const routesRequest = vi.fn().mockReturnValue(pending.promise);
    const { result } = renderHook(() => useTripPlanner({ routesRequest, analyzeRequest: vi.fn() }));
    let submitted;
    act(() => { submitted = result.current.submit(trip); });
    const signal = routesRequest.mock.calls[0][1].signal;

    act(() => { result.current.cancel(); });
    expect(signal.aborted).toBe(true);
    expect(result.current.state.phase).toBe('idle');

    await act(async () => {
      pending.resolve({ routes: [route1] });
      await submitted;
    });
    expect(result.current.state.phase).toBe('idle');
    expect(result.current.state.routes).toBeNull();
  });

  it('debounces offsets and analyzes shifted UTC departure with existing routes only', async () => {
    vi.useFakeTimers();
    const routesRequest = vi.fn().mockResolvedValue({ routes: [route1, route2] });
    const analyzeRequest = vi.fn().mockResolvedValue(analysisFor('route-2'));
    const { result } = renderHook(() => useTripPlanner({ routesRequest, analyzeRequest, debounceMs: 250 }));
    await act(async () => { await result.current.submit(trip); });
    act(() => { result.current.setOffsetHours(1); result.current.setOffsetHours(2); });
    expect(analyzeRequest).toHaveBeenCalledOnce();
    await act(async () => { vi.advanceTimersByTime(250); await Promise.resolve(); });
    expect(analyzeRequest).toHaveBeenCalledTimes(2);
    expect(analyzeRequest.mock.calls[1][0].departure_time).toBe('2026-12-22T10:30:00.000Z');
    expect(routesRequest).toHaveBeenCalledOnce();
    expect(result.current.state.offsetHours).toBe(2);
    vi.useRealTimers();
  });

  it('adds seven hours to the UTC instant for an Asia/Calcutta local departure', async () => {
    vi.useFakeTimers();
    const routesRequest = vi.fn().mockResolvedValue({ routes: [route1, route2] });
    const analyzeRequest = vi.fn().mockResolvedValue(analysisFor('route-2'));
    const { result } = renderHook(() => useTripPlanner({ routesRequest, analyzeRequest, debounceMs: 10 }));
    const localDepartureTrip = { ...trip, departureIso: '2026-12-21T19:01:00.000Z' };

    await act(async () => { await result.current.submit(localDepartureTrip); });
    act(() => result.current.setOffsetHours(7));
    await act(async () => { vi.advanceTimersByTime(10); await Promise.resolve(); });

    expect(analyzeRequest.mock.calls[1][0].departure_time).toBe('2026-12-22T02:01:00.000Z');
    expect(new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Calcutta', dateStyle: 'short', timeStyle: 'short',
    }).format(new Date(analyzeRequest.mock.calls[1][0].departure_time))).toBe('22/12/2026, 07:31');
    vi.useRealTimers();
  });

  it('caches analyses by offset and uses cached results without another API call', async () => {
    vi.useFakeTimers();
    const routesRequest = vi.fn().mockResolvedValue({ routes: [route1, route2] });
    const analyzeRequest = vi.fn().mockResolvedValue(analysisFor('route-2'));
    const { result } = renderHook(() => useTripPlanner({ routesRequest, analyzeRequest, debounceMs: 10 }));
    await act(async () => { await result.current.submit(trip); });
    act(() => result.current.setOffsetHours(1));
    await act(async () => { vi.advanceTimersByTime(10); await Promise.resolve(); });
    expect(result.current.state.analysisByOffset[1]).toBeTruthy();
    act(() => result.current.setOffsetHours(0));
    expect(result.current.state.phase).toBe('ready');
    expect(analyzeRequest).toHaveBeenCalledTimes(2);
    expect(routesRequest).toHaveBeenCalledOnce();
    vi.useRealTimers();
  });

  it('aborts and ignores a stale offset response when a newer offset is selected', async () => {
    vi.useFakeTimers();
    const stale = deferred();
    const routesRequest = vi.fn().mockResolvedValue({ routes: [route1, route2] });
    const analyzeRequest = vi.fn().mockResolvedValueOnce(analysisFor()).mockReturnValueOnce(stale.promise).mockResolvedValue(analysisFor('route-2'));
    const { result } = renderHook(() => useTripPlanner({ routesRequest, analyzeRequest, debounceMs: 5 }));
    await act(async () => { await result.current.submit(trip); });
    act(() => result.current.setOffsetHours(1));
    await act(async () => { vi.advanceTimersByTime(5); await Promise.resolve(); });
    const staleSignal = analyzeRequest.mock.calls[1][1].signal;
    act(() => result.current.setOffsetHours(2));
    expect(staleSignal.aborted).toBe(true);
    await act(async () => { vi.advanceTimersByTime(5); await Promise.resolve(); });
    await act(async () => { stale.resolve(analysisFor()); await Promise.resolve(); });
    expect(result.current.state.offsetHours).toBe(2);
    expect(result.current.state.analysisByOffset[1]).toBeUndefined();
    expect(result.current.state.analysisByOffset[2]).toBeTruthy();
    expect(routesRequest).toHaveBeenCalledOnce();
    vi.useRealTimers();
  });
});
