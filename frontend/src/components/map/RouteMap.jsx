import { Fragment, useEffect, useMemo } from 'react';
import L from 'leaflet';
import {
  Circle,
  CircleMarker,
  MapContainer,
  Marker,
  Pane,
  Polyline,
  TileLayer,
  Tooltip,
  useMap,
} from 'react-leaflet';
import { CORRIDOR } from '../../config/constants.js';
import { plannerErrorMessage } from '../../config/errorMessages.js';
import { RISK_LEVELS, riskLevel, routeColor } from '../../config/risk.js';
import { formatLocalTime, formatNumber } from '../../lib/format.js';
import { corridorRadiusMeters, lineToLatLngs, toLatLng } from '../../lib/geo.js';
import { routeLabel } from '../../lib/routeLabels.js';

const DEFAULT_CENTER = [39, -98];
const DEFAULT_ZOOM = 4;
const TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const TILE_ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

const ORIGIN_ICON = L.divIcon({
  className: 'trucksafe-endpoint-icon',
  html: '<span>A</span>',
  iconSize: [32, 32],
  iconAnchor: [16, 16],
});
const DESTINATION_ICON = L.divIcon({
  className: 'trucksafe-endpoint-icon',
  html: '<span>B</span>',
  iconSize: [32, 32],
  iconAnchor: [16, 16],
});

function FitRouteBounds({ positions }) {
  const map = useMap();

  useEffect(() => {
    const points = positions.flat();
    if (!points.length) return;
    const padding = window.innerWidth < 1024 ? 16 : 32;
    map.fitBounds(L.latLngBounds(points), { padding: [padding, padding] });
  }, [map, positions]);

  return null;
}

function ResizeMap() {
  const map = useMap();

  useEffect(() => {
    const container = map.getContainer();
    const invalidate = () => map.invalidateSize({ pan: false });
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', invalidate);
      invalidate();
      return () => window.removeEventListener('resize', invalidate);
    }

    const observer = new ResizeObserver(invalidate);
    observer.observe(container);
    return () => observer.disconnect();
  }, [map]);

  return null;
}

function PanToSelectedCheckpoint({ checkpoint }) {
  const map = useMap();

  useEffect(() => {
    if (checkpoint?.coordinates) map.panTo(toLatLng(checkpoint.coordinates));
  }, [checkpoint, map]);

  return null;
}

function RouteLines({ routePositions, selectedRouteId, recommendedRouteId, onSelectRoute }) {
  return routePositions.map(({ route, positions }, index) => {
    const selected = route.route_id === selectedRouteId;
    const recommended = route.route_id === recommendedRouteId;
    const routeName = routeLabel(route.route_id);

    return (
      <Fragment key={route.route_id}>
        <Polyline
          positions={positions}
          pathOptions={{
            color: recommended ? '#10b981' : '#ffffff',
            weight: selected ? 10 : recommended ? 8 : 7,
            opacity: selected || recommended ? 1 : 0.9,
            smoothFactor: 0,
          }}
          eventHandlers={{ click: () => onSelectRoute(route.route_id) }}
        >
          <Tooltip sticky>{routeName}{recommended ? ' · Recommended' : ''}</Tooltip>
        </Polyline>
        <Polyline
          positions={positions}
          pathOptions={{
            color: routeColor(index),
            weight: selected ? 7 : 4,
            opacity: selected ? 1 : 0.55,
            smoothFactor: 0,
          }}
          eventHandlers={{ click: () => onSelectRoute(route.route_id) }}
        >
          <Tooltip sticky>{routeName}{recommended ? ' · Recommended by backend' : ''}</Tooltip>
        </Polyline>
      </Fragment>
    );
  });
}

function CorridorLayer({ checkpoints }) {
  const orderedCheckpoints = [...checkpoints].sort((left, right) => {
    const leftOrder = left.risk_level === 'Unknown' ? 0 : riskLevel(left.risk_level).order;
    const rightOrder = right.risk_level === 'Unknown' ? 0 : riskLevel(right.risk_level).order;
    return leftOrder - rightOrder || left.index - right.index;
  });

  return (
    <Pane name="corridor" style={{ zIndex: 380 }}>
      {orderedCheckpoints.map((checkpoint) => {
        const radius = corridorRadiusMeters(checkpoint.affected_miles);
        if (radius === null || !checkpoint.coordinates) return null;
        const metadata = riskLevel(checkpoint.risk_level);
        return (
          <Circle
            key={checkpoint.index}
            center={toLatLng(checkpoint.coordinates)}
            radius={radius}
            pathOptions={{
              color: metadata.color,
              fillColor: metadata.color,
              fillOpacity: checkpoint.risk_level === 'Unknown' ? CORRIDOR.unknownFillOpacity : CORRIDOR.fillOpacity,
              stroke: false,
            }}
          />
        );
      })}
    </Pane>
  );
}

function CheckpointMarkers({ checkpoints, selectedIndex, onSelectCheckpoint }) {
  return (
    <Pane name="checkpoints" style={{ zIndex: 450 }}>
      {checkpoints.map((checkpoint) => {
        if (!checkpoint.coordinates) return null;
        const metadata = riskLevel(checkpoint.risk_level);
        const selected = checkpoint.index === selectedIndex;
        const noTravel = checkpoint.risk_level === 'No Travel';
        return (
          <CircleMarker
            key={checkpoint.index}
            center={toLatLng(checkpoint.coordinates)}
            radius={selected ? 10 : 7}
            pathOptions={{
              color: noTravel ? '#111827' : '#ffffff',
              weight: noTravel ? 3 : selected ? 3 : 2,
              fillColor: metadata.color,
              fillOpacity: 1,
              dashArray: checkpoint.risk_level === 'Unknown' ? '3 3' : undefined,
            }}
            eventHandlers={{ click: () => onSelectCheckpoint(checkpoint.index) }}
          >
            <Tooltip>
              Mile {formatNumber(checkpoint.mile)} · {formatLocalTime(checkpoint.eta)} (browser local) · {metadata.name}
            </Tooltip>
          </CircleMarker>
        );
      })}
    </Pane>
  );
}

function Endpoints({ origin, destination }) {
  return (
    <>
      {origin && (
        <Marker position={toLatLng(origin)} icon={ORIGIN_ICON} title="Origin">
          <Tooltip permanent direction="top">Origin · A</Tooltip>
        </Marker>
      )}
      {destination && (
        <Marker position={toLatLng(destination)} icon={DESTINATION_ICON} title="Destination">
          <Tooltip permanent direction="top">Destination · B</Tooltip>
        </Marker>
      )}
    </>
  );
}

function MapStatus({ phase, routes, error, onRetryRoutes, onRetryAnalysis }) {
  let content = null;
  let role = 'status';

  if (error) {
    role = 'alert';
    content = (
      <>
        <p>{plannerErrorMessage(error.error, error.stage)}</p>
        {error.stage === 'routes' && (
          <button type="button" onClick={onRetryRoutes} className="mt-2 min-h-11 rounded-md border border-red-300 bg-white px-3 font-semibold">
            Retry routes
          </button>
        )}
        {error.stage === 'analysis' && routes?.length > 0 && (
          <button type="button" onClick={onRetryAnalysis} className="mt-2 min-h-11 rounded-md border border-red-300 bg-white px-3 font-semibold">
            Retry weather analysis
          </button>
        )}
      </>
    );
  } else if (phase === 'routing') {
    content = <p>Finding routes…</p>;
  } else if (phase === 'analyzing' && routes?.length) {
    content = <p>Checking weather along {routes.length} route{routes.length === 1 ? '' : 's'}…</p>;
  } else if (routes?.length === 0) {
    content = <p>The routing service returned no routes for this trip.</p>;
  } else if (!routes?.length) {
    content = <p>Plan a trip to see routes and weather checkpoints.</p>;
  }

  return content ? (
    <div role={role} aria-live={role === 'status' ? 'polite' : undefined} className={`absolute left-3 top-3 z-[1000] max-w-sm rounded-lg border px-3 py-2 text-sm shadow ${role === 'alert' ? 'border-red-300 bg-red-50 text-red-950' : 'border-slate-200 bg-white/95 text-slate-800'}`}>
      {content}
    </div>
  ) : null;
}

function MapLegend() {
  return (
    <aside className="absolute bottom-3 left-3 z-[1000] max-w-xs rounded-lg border border-slate-200 bg-white/95 p-3 text-xs shadow" aria-label="Map legend">
      <p className="font-semibold text-slate-900">Corridor shading: risk at the selected departure time</p>
      <ul className="mt-2 flex flex-wrap gap-x-3 gap-y-1">
        {RISK_LEVELS.map((level) => (
          <li key={level.name} className="flex items-center gap-1">
            <span aria-hidden="true" className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: level.color }} />
            {level.name}
          </li>
        ))}
      </ul>
      <p className="mt-2 text-slate-600" title="Risk is evaluated at checkpoints; areas between checkpoints are interpolated visually.">
        Risk is evaluated at checkpoints; the shaded corridor is a visual interpolation between them.
      </p>
      <p className="mt-1 text-slate-600">Unknown-risk areas use lighter shading (20% opacity) because forecast risk is unavailable.</p>
    </aside>
  );
}

/** @param {{state: object, onSelectRoute: (id:string)=>void, onSelectCheckpoint: (index:number)=>void, onRetryRoutes: ()=>void, onRetryAnalysis: ()=>void}} props */
export default function RouteMap({ state, onSelectRoute, onSelectCheckpoint, onRetryRoutes, onRetryAnalysis }) {
  const routes = state.routes ?? [];
  const analysis = state.analysisByOffset?.[state.offsetHours] ?? null;
  const selectedRoute = routes.find((route) => route.route_id === state.selectedRouteId) ?? null;
  const analyzedRoute = analysis?.routes?.find((route) => route.route_id === selectedRoute?.route_id) ?? null;
  const checkpoints = analyzedRoute?.checkpoints ?? [];
  const selectedCheckpoint = checkpoints.find((checkpoint) => checkpoint.index === state.selectedCheckpointIndex) ?? null;
  const recommendedRouteId = analysis?.recommendation.status === 'recommended'
    ? analysis.recommendation.route_id
    : null;

  const routePositions = useMemo(() => routes.map((route) => ({
    route,
    positions: lineToLatLngs(route.geometry),
  })), [routes]);
  const boundsPositions = useMemo(() => routePositions.map(({ positions }) => positions), [routePositions]);
  const origin = routes[0]?.geometry.coordinates[0] ?? state.submitted?.origin ?? null;
  const destination = routes[0]?.geometry.coordinates.at(-1) ?? state.submitted?.destination ?? null;

  return (
    <div role="region" className="relative min-w-0 h-[45vh] min-h-72 overflow-hidden rounded-xl bg-slate-100 lg:h-[calc(100vh-8rem)] lg:min-h-[36rem]" aria-label="Interactive route map">
      <MapContainer
        center={DEFAULT_CENTER}
        zoom={DEFAULT_ZOOM}
        scrollWheelZoom
        className="h-full w-full"
        aria-label="TruckSafe route map"
      >
        <TileLayer url={TILE_URL} attribution={TILE_ATTRIBUTION} />
        <FitRouteBounds positions={boundsPositions} />
        <ResizeMap />
        <PanToSelectedCheckpoint checkpoint={selectedCheckpoint} />
        <RouteLines
          routePositions={routePositions}
          selectedRouteId={state.selectedRouteId}
          recommendedRouteId={recommendedRouteId}
          onSelectRoute={onSelectRoute}
        />
        {checkpoints.length > 0 && <CorridorLayer checkpoints={checkpoints} />}
        {checkpoints.length > 0 && (
          <CheckpointMarkers
            checkpoints={checkpoints}
            selectedIndex={state.selectedCheckpointIndex}
            onSelectCheckpoint={onSelectCheckpoint}
          />
        )}
        <Endpoints origin={origin} destination={destination} />
      </MapContainer>
      <MapStatus
        phase={state.phase}
        routes={state.routes}
        error={state.error}
        onRetryRoutes={onRetryRoutes}
        onRetryAnalysis={onRetryAnalysis}
      />
      <MapLegend />
    </div>
  );
}
