import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import RouteResults from './RouteResults.jsx';
import { ApiError } from '../../api/errors.js';

const geometry = { type: 'LineString', coordinates: [[-97, 32], [-96, 33]] };
const routes = [
  { route_id: 'route-1', distance: 80_000, duration: 1_800, geometry },
  { route_id: 'route-2', distance: 300_000, duration: 2_000, geometry },
];

describe('RouteResults', () => {
  it('shows the departure offset slider in one-hour steps from 0 through 48', () => {
    render(<RouteResults state={{ phase: 'ready', routes: [routes[0]], selectedRouteId: 'route-1', selectedCheckpointIndex: null, submitted: { departureIso: '2026-12-22T08:30:00.000Z', loadLb: 35_000 }, analysisByOffset: {}, offsetHours: 0, error: null }} onSetOffsetHours={vi.fn()} />);
    const slider = screen.getByRole('slider', { name: 'Departure offset' });
    expect(slider.min).toBe('0');
    expect(slider.max).toBe('48');
    expect(slider.step).toBe('1');
    expect(screen.getByText('+0 hours')).toBeTruthy();
  });
  it('shows the idle prompt, loading skeletons and an empty backend result clearly', () => {
    const callbacks = {
      onRetryAnalysis: () => {},
      onRetryRoutes: () => {},
      onSelectRoute: () => {},
      onSelectCheckpoint: () => {},
    };
    const baseState = {
      routes: null,
      analysisByOffset: {},
      offsetHours: 0,
      selectedRouteId: null,
      selectedCheckpointIndex: null,
      submitted: null,
      error: null,
    };

    const { rerender } = render(<RouteResults state={{ ...baseState, phase: 'idle' }} {...callbacks} />);
    expect(screen.getByText('Plan a trip to see route options and weather risk.')).toBeTruthy();

    rerender(<RouteResults state={{ ...baseState, phase: 'routing' }} {...callbacks} />);
    expect(screen.getByText('Finding routes…')).toBeTruthy();
    expect(screen.getByLabelText('Loading route results')).toBeTruthy();

    rerender(<RouteResults state={{ ...baseState, phase: 'ready', routes: [] }} {...callbacks} />);
    expect(screen.getByText('The routing service returned no routes for this trip.')).toBeTruthy();
  });

  it('displays the backend recommendation and all returned routes without re-ranking', () => {
    const state = {
      phase: 'ready', routes, error: null, offsetHours: 0, selectedRouteId: 'route-2', submitted: { departureIso: '2026-12-22T08:30:00Z', loadLb: 35_000 }, selectedCheckpointIndex: null,
      analysisByOffset: { 0: {
        recommendation: { status: 'recommended', route_id: 'route-2', message: 'Backend recommendation message.' },
        routes: [
          { route_id: 'route-1', summary: { status: 'eligible' } },
          { route_id: 'route-2', summary: { status: 'eligible' } },
        ],
      } },
    };
    render(<RouteResults state={state} onRetryAnalysis={() => {}} onRetryRoutes={() => {}} onSelectRoute={() => {}} onSelectCheckpoint={() => {}} />);
    expect(screen.getByText('Recommended: Route 2')).toBeTruthy();
    expect(screen.getByText('Backend recommendation message.')).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Route 1' })).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Route 2, recommended by backend' })).toBeTruthy();
  });

  it('keeps route results visible and offers analysis-only retry after weather failure', () => {
    const onRetry = vi.fn();
    const state = {
      phase: 'error', routes, analysisByOffset: {}, offsetHours: 0, selectedRouteId: 'route-1', submitted: { loadLb: 35_000 }, selectedCheckpointIndex: null,
      error: { stage: 'analysis', error: new ApiError({ kind: 'http', status: 504, code: 'weather_unavailable', message: 'provider detail', fieldErrors: {}, raw: null }) },
    };
    render(<RouteResults state={state} onRetryAnalysis={onRetry} onRetryRoutes={() => {}} onSelectRoute={() => {}} onSelectCheckpoint={() => {}} />);
    expect(screen.getAllByText('Weather not analysed')).toHaveLength(2);
    expect(screen.getByText(/Routes are shown without risk/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Retry weather analysis' }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it('renders the backend all-unsafe recommendation directly', () => {
    const state = {
      phase: 'ready', routes: [routes[0]], error: null, offsetHours: 0, selectedRouteId: 'route-1', submitted: { departureIso: '2026-12-22T08:30:00Z', loadLb: 35_000 }, selectedCheckpointIndex: null,
      analysisByOffset: { 0: {
        recommendation: { status: 'all_routes_unsafe', route_id: null, message: 'All routes contain a no-travel segment.' },
        routes: [{ route_id: 'route-1', summary: { status: 'unsafe' } }],
      } },
    };
    render(<RouteResults state={state} onRetryAnalysis={() => {}} onRetryRoutes={() => {}} onSelectRoute={() => {}} onSelectCheckpoint={() => {}} />);
    expect(screen.getByText('Do not dispatch')).toBeTruthy();
    expect(screen.getByText('All routes contain a no-travel segment.')).toBeTruthy();
  });
});
