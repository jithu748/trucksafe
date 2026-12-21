import { useCallback, useEffect, useMemo, useReducer, useRef } from 'react';
import { fetchRoutes } from '../api/routesApi.js';
import { analyzeRoutes } from '../api/riskApi.js';
import { ApiError } from '../api/errors.js';
import { buildAnalyzeRequest, buildRoutesRequest, pickInterval } from '../lib/tripPayload.js';
import { createInitialTripState, tripReducer } from '../state/tripReducer.js';

function asApiError(error) {
  if (error instanceof ApiError) return error;
  return new ApiError({
    kind: 'network', status: null, code: null,
    message: 'Could not reach the service.', fieldErrors: {}, raw: null, cause: error,
  });
}

/** Orchestrates route retrieval followed by risk analysis, retaining routes on analysis failure. */
export function useTripPlanner({ routesRequest = fetchRoutes, analyzeRequest = analyzeRoutes, debounceMs = 300 } = {}) {
  const [state, dispatch] = useReducer(tripReducer, undefined, createInitialTripState);
  const requestIdRef = useRef(0);
  const controllersRef = useRef(new Set());
  const timerRef = useRef(null);
  const stateRef = useRef(state);
  stateRef.current = state;

  const abortActive = useCallback(() => {
    for (const controller of controllersRef.current) controller.abort();
    controllersRef.current.clear();
  }, []);

  const isCurrent = useCallback((requestId, controller) =>
    requestId === requestIdRef.current && !controller.signal.aborted, []);

  const submit = useCallback(async (trip) => {
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = null;
    abortActive();
    const requestId = ++requestIdRef.current;
    const controller = new AbortController();
    controllersRef.current.add(controller);
    const submitted = {
      origin: [...trip.origin],
      destination: [...trip.destination],
      originLabel: trip.originLabel,
      destinationLabel: trip.destinationLabel,
      departureIso: new Date(trip.departureIso).toISOString(),
      loadLb: Number(trip.loadLb),
      intervalMiles: null,
    };
    dispatch({ type: 'SUBMIT', trip: submitted, requestId });
    let stage = 'routes';

    try {
      const routeResponse = await routesRequest(buildRoutesRequest(submitted), { signal: controller.signal });
      if (!isCurrent(requestId, controller)) return false;
      const intervalMiles = pickInterval(routeResponse.routes);
      dispatch({ type: 'ROUTES_OK', routes: routeResponse.routes, intervalMiles, requestId });
      stage = 'analysis';

      const analyzeBody = buildAnalyzeRequest({
        routes: routeResponse.routes,
        departureIso: submitted.departureIso,
        loadLb: submitted.loadLb,
        intervalMiles,
      });
      dispatch({ type: 'ANALYSIS_START', requestId, offsetHours: 0 });
      const analysis = await analyzeRequest(analyzeBody, { signal: controller.signal });
      if (!isCurrent(requestId, controller)) return false;
      dispatch({ type: 'ANALYSIS_OK', analysis, requestId, offsetHours: 0 });
      return true;
    } catch (error) {
      if (!isCurrent(requestId, controller)) return false;
      dispatch({
        type: stage === 'routes' ? 'ROUTES_FAIL' : 'ANALYSIS_FAIL',
        error: asApiError(error),
        requestId,
      });
      return false;
    } finally {
      controllersRef.current.delete(controller);
    }
  }, [abortActive, analyzeRequest, isCurrent, routesRequest]);

  const analyzeOffset = useCallback(async (offsetHours, requestId) => {
    const current = stateRef.current;
    if (!current.routes || !current.submitted || requestId !== requestIdRef.current) return false;
    const cached = current.analysisByOffset[offsetHours];
    if (cached) {
      dispatch({ type: 'ANALYSIS_CACHE', analysis: cached, offsetHours, requestId });
      return true;
    }
    const controller = new AbortController();
    controllersRef.current.add(controller);
    dispatch({ type: 'ANALYSIS_START', requestId, offsetHours });
    try {
      const shiftedDeparture = new Date(new Date(current.submitted.departureIso).getTime() + offsetHours * 3_600_000).toISOString();
      const body = buildAnalyzeRequest({ routes: current.routes, departureIso: shiftedDeparture, loadLb: current.submitted.loadLb, intervalMiles: current.submitted.intervalMiles });
      const analysis = await analyzeRequest(body, { signal: controller.signal });
      if (!isCurrent(requestId, controller)) return false;
      dispatch({ type: 'ANALYSIS_OK', analysis, requestId, offsetHours });
      return true;
    } catch (error) {
      if (!isCurrent(requestId, controller)) return false;
      dispatch({ type: 'ANALYSIS_FAIL', error: asApiError(error), requestId });
      return false;
    } finally {
      controllersRef.current.delete(controller);
    }
  }, [analyzeRequest, isCurrent]);

  const setOffsetHours = useCallback((offsetHours) => {
    const current = stateRef.current;
    if (!current.routes || !Number.isInteger(offsetHours) || offsetHours < 0 || offsetHours > 48) return;
    if (timerRef.current) clearTimeout(timerRef.current);
    abortActive();
    const requestId = ++requestIdRef.current;
    const cached = current.analysisByOffset[offsetHours];
    dispatch({ type: 'OFFSET_CHANGE', offsetHours, cached: Boolean(cached), requestId });
    if (cached) {
      dispatch({ type: 'ANALYSIS_CACHE', analysis: cached, offsetHours, requestId });
      return;
    }
    timerRef.current = setTimeout(() => { timerRef.current = null; analyzeOffset(offsetHours, requestId); }, debounceMs);
  }, [abortActive, analyzeOffset, debounceMs]);

  const retryAnalysis = useCallback(async () => {
    if (!state.routes || !state.submitted) return false;
    abortActive();
    const requestId = ++requestIdRef.current;
    const controller = new AbortController();
    controllersRef.current.add(controller);
    dispatch({ type: 'ANALYSIS_START', requestId });

    try {
      const offsetHours = state.offsetHours;
      const departureIso = new Date(new Date(state.submitted.departureIso).getTime() + offsetHours * 3_600_000).toISOString();
      const body = buildAnalyzeRequest({ routes: state.routes, departureIso, loadLb: state.submitted.loadLb, intervalMiles: state.submitted.intervalMiles });
      const analysis = await analyzeRequest(body, { signal: controller.signal });
      if (!isCurrent(requestId, controller)) return false;
      dispatch({ type: 'ANALYSIS_OK', analysis, requestId, offsetHours });
      return true;
    } catch (error) {
      if (!isCurrent(requestId, controller)) return false;
      dispatch({ type: 'ANALYSIS_FAIL', error: asApiError(error), requestId });
      return false;
    } finally {
      controllersRef.current.delete(controller);
    }
  }, [abortActive, analyzeRequest, isCurrent, state.routes, state.submitted]);

  const retryRoutes = useCallback(() => {
    if (!state.submitted) return Promise.resolve(false);
    return submit(state.submitted);
  }, [state.submitted, submit]);

  const cancel = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    abortActive();
    const requestId = ++requestIdRef.current;
    dispatch({ type: 'RESET', requestId });
  }, [abortActive]);

  useEffect(() => () => { if (timerRef.current) clearTimeout(timerRef.current); abortActive(); }, [abortActive]);

  const selectRoute = useCallback((routeId) => dispatch({ type: 'SELECT_ROUTE', routeId }), []);
  const selectCheckpoint = useCallback((index) => dispatch({ type: 'SELECT_CHECKPOINT', index }), []);
  const currentAnalysis = state.analysisByOffset[state.offsetHours] ?? null;

  return {
    state,
    currentAnalysis,
    busy: state.phase === 'routing' || state.phase === 'analyzing',
    serverErrors: state.error?.stage === 'routes' ? state.error.error.fieldErrors : {},
    submit,
    retryAnalysis,
    setOffsetHours,
    retryRoutes,
    cancel,
    selectRoute,
    selectCheckpoint,
  };
}
