/** @typedef {'idle'|'routing'|'analyzing'|'ready'|'error'} TripPhase */

export function createInitialTripState() {
  return {
    phase: 'idle',
    submitted: null,
    routes: null,
    analysisByOffset: {},
    offsetHours: 0,
    offsetStatus: 'idle',
    selectedRouteId: null,
    selectedCheckpointIndex: null,
    error: null,
    requestId: 0,
  };
}

/**
 * @param {ReturnType<typeof createInitialTripState>} state
 * @param {Record<string, any>} action
 */
export function tripReducer(state, action) {
  if (action.type === 'RESET') return { ...createInitialTripState(), requestId: action.requestId ?? state.requestId + 1 };

  if (action.type === 'SUBMIT') {
    return {
      ...createInitialTripState(),
      phase: 'routing',
      submitted: action.trip,
      requestId: action.requestId,
    };
  }

  if (action.type === 'ANALYSIS_START' && action.requestId < state.requestId) return state;
  if (
    ['ROUTES_OK', 'ROUTES_FAIL', 'ANALYSIS_OK', 'ANALYSIS_FAIL'].includes(action.type) &&
    action.requestId !== state.requestId
  ) return state;

  switch (action.type) {
    case 'ROUTES_OK':
      return {
        ...state,
        phase: 'analyzing',
        routes: action.routes,
        submitted: { ...state.submitted, intervalMiles: action.intervalMiles },
        selectedRouteId: action.routes[0]?.route_id ?? null,
        error: null,
      };
    case 'ROUTES_FAIL':
      return { ...state, phase: 'error', routes: null, error: { stage: 'routes', error: action.error } };
    case 'ANALYSIS_START':
      return { ...state, phase: 'analyzing', offsetHours: action.offsetHours ?? state.offsetHours, offsetStatus: 'loading', requestId: action.requestId, error: null };
    case 'OFFSET_CHANGE':
      return { ...state, previousOffsetHours: state.offsetHours, offsetHours: action.offsetHours, offsetStatus: action.cached ? 'idle' : 'loading', phase: action.cached ? 'ready' : state.phase, selectedCheckpointIndex: null, requestId: action.requestId, error: null };
    case 'ANALYSIS_CACHE': {
      const recommendedId = action.analysis.recommendation.route_id;
      return { ...state, phase: 'ready', offsetHours: action.offsetHours, offsetStatus: 'idle', analysisByOffset: { ...state.analysisByOffset, [action.offsetHours]: action.analysis }, selectedRouteId: recommendedId ?? state.selectedRouteId, selectedCheckpointIndex: null, error: null };
    }
    case 'ANALYSIS_OK': {
      const recommendedId = action.analysis.recommendation.route_id;
      const fallbackId = action.analysis.routes[0]?.route_id ?? state.routes?.[0]?.route_id ?? null;
      return {
        ...state,
        phase: 'ready',
        analysisByOffset: { ...state.analysisByOffset, [action.offsetHours ?? 0]: action.analysis },
        offsetHours: action.offsetHours ?? 0,
        offsetStatus: 'idle',
        selectedRouteId: recommendedId ?? fallbackId,
        selectedCheckpointIndex: null,
        error: null,
      };
    }
    case 'ANALYSIS_FAIL':
      return {
        ...state,
        phase: 'error',
        offsetStatus: 'error',
        error: { stage: 'analysis', error: action.error },
      };
    case 'SELECT_ROUTE':
      return { ...state, selectedRouteId: action.routeId, selectedCheckpointIndex: null };
    case 'SELECT_CHECKPOINT':
      return { ...state, selectedCheckpointIndex: action.index };
    default:
      return state;
  }
}
