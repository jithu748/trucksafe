import { useMemo } from 'react';
import { plannerErrorMessage } from '../../config/errorMessages.js';
import CheckpointList from './CheckpointList.jsx';
import RecommendationBanner from './RecommendationBanner.jsx';
import RouteCard from './RouteCard.jsx';

function fastestRouteId(routes) {
  if (!routes?.length) return null;
  return routes.reduce((fastest, route) => route.duration < fastest.duration ? route : fastest).route_id;
}

function RouteSkeletons() {
  return (
    <div className="space-y-3" aria-label="Loading route results">
      {[0, 1, 2].map((item) => <div key={item} className="h-24 animate-pulse rounded-xl border border-slate-200 bg-white" />)}
    </div>
  );
}

/** @param {{state: object, onRetryRoutes: () => void, onRetryAnalysis: () => void, onSelectRoute: (id:string)=>void, onSelectCheckpoint: (index:number)=>void}} props */
export default function RouteResults({ state, onRetryRoutes, onRetryAnalysis, onSelectRoute, onSelectCheckpoint, onSetOffsetHours }) {
  const analysis = state.analysisByOffset[state.offsetHours] ?? state.analysisByOffset[state.previousOffsetHours] ?? null;
  const displayedAnalysisOffset = state.analysisByOffset[state.offsetHours] ? state.offsetHours : (state.previousOffsetHours ?? state.offsetHours);
  const analyzedById = useMemo(() => new Map((analysis?.routes ?? []).map((route) => [route.route_id, route])), [analysis]);
  const selectedRoute = state.routes?.find((route) => route.route_id === state.selectedRouteId) ?? state.routes?.[0] ?? null;
  const selectedAnalyzedRoute = selectedRoute ? analyzedById.get(selectedRoute.route_id) ?? null : null;
  const quickestId = fastestRouteId(state.routes);
  const error = state.error;

  if (state.phase === 'idle' && !state.routes) {
    return <p className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">Plan a trip to see route options and weather risk.</p>;
  }

  return (
    <section className="space-y-5" aria-label="Route results">
      {state.phase === 'routing' && (
        <div role="status" aria-live="polite">
          <p className="mb-3 text-sm text-slate-600">Finding routes…</p>
          <RouteSkeletons />
        </div>
      )}
      {state.phase === 'analyzing' && state.routes && (
        <p className="rounded-lg bg-blue-50 px-3 py-2 text-sm text-blue-900" role="status" aria-live="polite">
          Checking weather along {state.routes.length} route{state.routes.length === 1 ? '' : 's'}…
        </p>
      )}

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-950" role="alert">
          <p>{plannerErrorMessage(error.error, error.stage)}</p>
          {error.stage === 'routes' && (
            <button type="button" onClick={onRetryRoutes} className="mt-3 min-h-11 rounded-lg border border-red-300 bg-white px-3 font-semibold hover:bg-red-100 focus:outline-none focus:ring-2 focus:ring-red-500">
              Retry routes
            </button>
          )}
          {error.stage === 'analysis' && state.routes && (
            <button type="button" onClick={onRetryAnalysis} className="mt-3 min-h-11 rounded-lg border border-red-300 bg-white px-3 font-semibold hover:bg-red-100 focus:outline-none focus:ring-2 focus:ring-red-500">
              Retry weather analysis
            </button>
          )}
        </div>
      )}

      {state.routes?.length > 0 && (
        <section className="rounded-lg border border-slate-200 bg-slate-50 p-3" aria-label="Forecast departure offset">
          <div className="flex items-center justify-between gap-3">
            <label htmlFor="departure-offset" className="font-semibold text-slate-900">Departure offset</label>
            <output htmlFor="departure-offset" className="font-semibold tabular-nums">+{state.offsetHours} hours</output>
          </div>
          <input id="departure-offset" type="range" min="0" max="48" step="1" value={state.offsetHours} onChange={(event) => onSetOffsetHours(Number(event.target.value))} aria-describedby="departure-offset-help" className="mt-3 min-h-11 w-full accent-blue-700" />
          <div className="flex justify-between text-xs text-slate-600"><span>Depart now</span><span>+48 hours</span></div>
          <p id="departure-offset-help" className="mt-1 text-xs text-slate-600">Shifts the trip departure time. Weather is analyzed for the resulting route ETAs.</p>
          {state.offsetStatus === 'loading' && <p role="status" className="mt-2 text-sm text-blue-800">Updating forecast and recommendation…</p>}
          {state.offsetStatus === 'error' && <p className="mt-2 text-sm text-red-800">Forecast update failed. Retry the analysis to try this departure time again.</p>}
        </section>
      )}

      {analysis && <RecommendationBanner analysis={analysis} departureIso={state.submitted?.departureIso ? new Date(new Date(state.submitted.departureIso).getTime() + displayedAnalysisOffset * 3_600_000).toISOString() : null} />}

      {state.routes?.length === 0 && state.phase !== 'routing' && (
        <p className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950" role="status">
          The routing service returned no routes for this trip.
        </p>
      )}

      {state.routes?.length > 0 && (
        <section className="space-y-3" aria-labelledby="route-list-heading">
          <div className="flex items-center justify-between gap-3">
            <h2 id="route-list-heading" className="text-base font-semibold text-slate-900">Routes from the backend</h2>
            <span className="text-sm text-slate-500">{state.routes.length} option{state.routes.length === 1 ? '' : 's'}</span>
          </div>
          <div
            role="radiogroup"
            aria-label="Route options"
            onKeyDown={(event) => {
              if (!['ArrowDown', 'ArrowRight', 'ArrowUp', 'ArrowLeft'].includes(event.key)) return;
              const radios = [...event.currentTarget.querySelectorAll('[role="radio"]')];
              const currentIndex = radios.indexOf(event.target);
              if (currentIndex < 0 || radios.length < 2) return;
              event.preventDefault();
              const backwards = event.key === 'ArrowUp' || event.key === 'ArrowLeft';
              const nextIndex = (currentIndex + (backwards ? radios.length - 1 : 1)) % radios.length;
              radios[nextIndex].focus();
              radios[nextIndex].click();
            }}
            className="space-y-3"
          >
            {state.routes.map((route, index) => {
              const analyzedRoute = analyzedById.get(route.route_id) ?? null;
              return (
                <RouteCard
                  key={route.route_id}
                  route={route}
                  analyzedRoute={analyzedRoute}
                  index={index}
                  recommended={analysis?.recommendation.status === 'recommended' && analysis.recommendation.route_id === route.route_id}
                  fastest={quickestId === route.route_id}
                  selected={selectedRoute?.route_id === route.route_id}
                  weatherPending={state.phase === 'analyzing'}
                  weatherFailed={error?.stage === 'analysis'}
                  onSelect={() => onSelectRoute(route.route_id)}
                />
              );
            })}
          </div>
          {state.routes.length === 1 && (
            <p className="rounded-lg border border-blue-100 bg-blue-50 px-3 py-2 text-sm text-blue-900">
              {state.routes[0].distance > 100_000
                ? 'Alternative routes are only available for trips up to 100 km.'
                : 'Only one route was available.'}
            </p>
          )}
        </section>
      )}

      {selectedRoute && analysis && (
        <section aria-labelledby="checkpoints-heading" className="border-t border-slate-200 pt-5">
          <h2 id="checkpoints-heading" className="mb-3 text-base font-semibold text-slate-900">Checkpoints · {selectedRoute.route_id}</h2>
          <CheckpointList
            route={selectedAnalyzedRoute}
            selectedIndex={state.selectedCheckpointIndex}
            onSelect={onSelectCheckpoint}
            loadLb={state.submitted?.loadLb ?? 0}
          />
        </section>
      )}
    </section>
  );
}
