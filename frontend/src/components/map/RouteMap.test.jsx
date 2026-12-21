import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import RouteMap from './RouteMap.jsx';

const { mapMock } = vi.hoisted(() => ({
  mapMock: {
    fitBounds: vi.fn(),
    getContainer: vi.fn(() => ({})),
    invalidateSize: vi.fn(),
    panTo: vi.fn(),
  },
}));

vi.mock('leaflet', () => ({
  default: {
    divIcon: vi.fn((options) => options),
    latLngBounds: vi.fn((points) => ({ points })),
  },
}));

vi.mock('react-leaflet', async () => {
  const React = await import('react');
  const MapContainer = ({ children, className }) => <div data-testid="map" className={className}>{children}</div>;
  const TileLayer = (props) => <div data-testid="tile-layer" data-url={props.url} data-attribution={props.attribution} />;
  const Pane = ({ children }) => <>{children}</>;
  const Polyline = ({ positions, eventHandlers, pathOptions }) => (
    <button
      type="button"
      aria-label={`Route line starting ${positions[0].join(',')}`}
      data-color={pathOptions.color}
      data-positions={JSON.stringify(positions)}
      data-smooth-factor={pathOptions.smoothFactor}
      onClick={eventHandlers.click}
    />
  );
  const Circle = ({ center, radius, pathOptions }) => (
    <div
      data-testid="corridor-circle"
      data-center={JSON.stringify(center)}
      data-radius={radius}
      data-fill={pathOptions.fillColor}
      data-opacity={pathOptions.fillOpacity}
    />
  );
  const CircleMarker = ({ center, children, eventHandlers, pathOptions }) => {
    const tooltip = React.Children.toArray(children).find((child) => child.type?.name === 'Tooltip');
    const label = tooltip?.props.children ?? 'checkpoint';
    return (
      <button
        type="button"
        aria-label={`Checkpoint ${label}`}
        data-testid="checkpoint-marker"
        data-center={JSON.stringify(center)}
        data-dash={pathOptions.dashArray}
        onClick={eventHandlers.click}
      />
    );
  };
  const Marker = ({ position, children }) => (
    <div data-testid="endpoint-marker" data-position={JSON.stringify(position)}>{children}</div>
  );
  const Tooltip = ({ children }) => <span>{children}</span>;

  return {
    Circle,
    CircleMarker,
    MapContainer,
    Marker,
    Pane,
    Polyline,
    TileLayer,
    Tooltip,
    useMap: () => mapMock,
  };
});

const routes = [
  { route_id: 'route-1', geometry: { type: 'LineString', coordinates: [[-97, 32], [-96, 33]] } },
  { route_id: 'route-2', geometry: { type: 'LineString', coordinates: [[-97, 32], [-95, 31]] } },
];
const tripState = {
  phase: 'ready',
  routes,
  submitted: { origin: [-97.1, 32.1], destination: [-95.1, 31.1] },
  offsetHours: 0,
  selectedRouteId: 'route-2',
  selectedCheckpointIndex: null,
  error: null,
  analysisByOffset: {
    0: {
      recommendation: { status: 'recommended', route_id: 'route-2', message: null },
      routes: [{
        route_id: 'route-2',
        checkpoints: [{
          index: 1,
          mile: 10,
          affected_miles: 10,
          coordinates: [-96, 31.5],
          eta: '2026-12-22T08:30:00Z',
          risk_level: 'High',
        }, {
          index: 2,
          mile: 20,
          affected_miles: 50,
          coordinates: [-95.5, 31.2],
          eta: '2026-12-22T09:30:00Z',
          risk_level: 'Unknown',
        }],
      }],
    },
  },
};

function renderMap(state = tripState, handlers = {}) {
  const defaults = {
    onSelectRoute: vi.fn(),
    onSelectCheckpoint: vi.fn(),
    onRetryRoutes: vi.fn(),
    onRetryAnalysis: vi.fn(),
  };
  return render(<RouteMap state={state} {...defaults} {...handlers} />);
}

describe('RouteMap', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders attributed OSM tiles, all route geometries and correctly converted endpoints', () => {
    renderMap();

    expect(screen.getByTestId('tile-layer').getAttribute('data-url')).toBe('https://tile.openstreetmap.org/{z}/{x}/{y}.png');
    expect(screen.getByTestId('tile-layer').getAttribute('data-attribution')).toContain('OpenStreetMap');
    expect(screen.getAllByRole('button', { name: /Route line starting/ })).toHaveLength(4);
    expect(screen.getAllByRole('button', { name: /Route line starting 32,-97/ }).map((line) => line.getAttribute('data-color'))).toEqual([
      '#ffffff', '#2563eb', '#10b981', '#7c3aed',
    ]);
    expect(screen.getAllByTestId('endpoint-marker').map((marker) => marker.getAttribute('data-position'))).toEqual([
      '[32,-97]',
      '[33,-96]',
    ]);
    expect(mapMock.fitBounds).toHaveBeenCalledOnce();
    expect(mapMock.fitBounds.mock.calls[0][0].points).toEqual([
      [32, -97], [33, -96], [32, -97], [31, -95],
    ]);
  });

  it('passes every point from all three GeoJSON routes to both full-detail Leaflet lines', () => {
    const geometries = [
      [[-97.04, 32.9], [-96.98, 32.86], [-96.88, 32.82], [-96.8, 32.78]],
      [[-97.04, 32.9], [-96.95, 32.88], [-96.86, 32.84], [-96.8, 32.78]],
      [[-97.04, 32.9], [-96.99, 32.83], [-96.9, 32.8], [-96.8, 32.78]],
    ];
    const state = {
      ...tripState,
      routes: geometries.map((coordinates, index) => ({
        route_id: `route-${index + 1}`,
        geometry: { type: 'LineString', coordinates },
      })),
      selectedRouteId: 'route-1',
      analysisByOffset: {},
    };
    const expected = geometries.map((coordinates) => coordinates.map(([lng, lat]) => [lat, lng]));

    renderMap(state);

    const lines = screen.getAllByRole('button', { name: /Route line starting/ });
    expect(lines).toHaveLength(6);
    lines.forEach((line, index) => {
      expect(JSON.parse(line.getAttribute('data-positions'))).toEqual(expected[Math.floor(index / 2)]);
      expect(line.getAttribute('data-smooth-factor')).toBe('0');
    });
    expect(mapMock.fitBounds.mock.calls[0][0].points).toEqual(expected.flat());
  });

  it('marks the backend recommendation, draws risk corridors and syncs map selections', () => {
    const onSelectRoute = vi.fn();
    const onSelectCheckpoint = vi.fn();
    const { rerender } = renderMap(tripState, { onSelectRoute, onSelectCheckpoint });

    expect(screen.getByText('Corridor shading: risk at the selected departure time')).toBeTruthy();
    expect(screen.getByText(/visual interpolation between them/)).toBeTruthy();
    expect(screen.getAllByTestId('corridor-circle')).toHaveLength(2);
    const corridorCircles = screen.getAllByTestId('corridor-circle');
    expect(corridorCircles.find((circle) => circle.getAttribute('data-opacity') === '0.35')?.getAttribute('data-radius')).toBe('8046.7');
    expect(corridorCircles.some((circle) => circle.getAttribute('data-opacity') === '0.2')).toBe(true);

    fireEvent.click(screen.getAllByRole('button', { name: 'Route line starting 32,-97' })[0]);
    expect(onSelectRoute).toHaveBeenCalledWith('route-1');
    fireEvent.click(screen.getAllByTestId('checkpoint-marker')[0]);
    expect(onSelectCheckpoint).toHaveBeenCalledWith(1);
    rerender(
      <RouteMap
        state={{ ...tripState, selectedCheckpointIndex: 1 }}
        onSelectRoute={onSelectRoute}
        onSelectCheckpoint={onSelectCheckpoint}
        onRetryRoutes={() => {}}
        onRetryAnalysis={() => {}}
      />,
    );
    expect(mapMock.panTo).toHaveBeenCalledWith([31.5, -96]);
  });

  it('shows loading and empty/error guidance without inventing route shapes', () => {
    const { rerender } = renderMap({ ...tripState, phase: 'idle', routes: null, analysisByOffset: {} });
    expect(screen.getByText('Plan a trip to see routes and weather checkpoints.')).toBeTruthy();

    rerender(<RouteMap state={{ ...tripState, phase: 'routing', routes: null, analysisByOffset: {} }} onSelectRoute={() => {}} onSelectCheckpoint={() => {}} onRetryRoutes={() => {}} onRetryAnalysis={() => {}} />);
    expect(screen.getByText('Finding routes…')).toBeTruthy();

    rerender(<RouteMap state={{ ...tripState, phase: 'ready', routes: [], analysisByOffset: {} }} onSelectRoute={() => {}} onSelectCheckpoint={() => {}} onRetryRoutes={() => {}} onRetryAnalysis={() => {}} />);
    expect(screen.getByText('The routing service returned no routes for this trip.')).toBeTruthy();
  });
});
