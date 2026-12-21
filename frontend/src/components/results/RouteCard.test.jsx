import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import RouteCard from './RouteCard.jsx';

const route = { route_id: 'route-1', distance: 80_000, duration: 1_800 };
const analyzedRoute = {
  duration_seconds: 4_200,
  checkpoints: [{ eta: '2026-12-22T08:30:00Z' }],
  summary: {
    status: 'eligible',
    total_miles: 62.4,
    average_risk: 2.25,
    max_level: 'High',
    miles_by_level: {
      Low: 10,
      Moderate: 20,
      High: 30,
      Severe: 1,
      'No Travel': 0,
      Unknown: 1.4,
    },
  },
};

function renderCard(summaryStatus = 'eligible', recommended = false) {
  const analysis = {
    ...analyzedRoute,
    summary: { ...analyzedRoute.summary, status: summaryStatus },
  };
  return render(
    <RouteCard
      route={route}
      analyzedRoute={analysis}
      index={0}
      recommended={recommended}
      fastest={false}
      selected={false}
      weatherPending={false}
      weatherFailed={false}
      onSelect={() => {}}
    />,
  );
}

describe('RouteCard', () => {
  it.each([
    ['eligible', 'Eligible'],
    ['unsafe', 'Unsafe'],
    ['incomplete', 'Incomplete'],
  ])('shows the backend %s route status', (status, label) => {
    renderCard(status);

    expect(screen.getByLabelText(`Route status: ${label}`)).toBeTruthy();
  });

  it('renders backend distance, duration and risk breakdown', () => {
    renderCard();

    expect(screen.getByText('62.4 mi')).toBeTruthy();
    expect(screen.getByText('1h 10m')).toBeTruthy();
    expect(screen.getByText('Arrival ETA (browser local)')).toBeTruthy();
    expect(screen.getByText('2.3 / 5')).toBeTruthy();
    expect(screen.getByText('High', { selector: 'span' })).toBeTruthy();
    expect(screen.getByText(/Unknown:/)).toBeTruthy();
    expect(screen.getByText(/1\.4 mi/)).toBeTruthy();
  });

  it('visually distinguishes the route recommended by the backend', () => {
    renderCard('eligible', true);

    const card = screen.getByRole('radio', { name: 'Route 1, recommended by backend' });
    expect(card.className).toContain('border-emerald-500');
    expect(screen.getByText('Recommended')).toBeTruthy();
  });

  it('uses the routes response while analysis is loading and labels a completed missing summary', () => {
    const props = {
      route,
      analyzedRoute: null,
      index: 0,
      recommended: false,
      fastest: false,
      selected: false,
      weatherPending: true,
      weatherFailed: false,
      onSelect: () => {},
    };
    const { rerender } = render(<RouteCard {...props} />);
    expect(screen.getByText('49.7 mi')).toBeTruthy();
    expect(screen.getByLabelText('Weather risk analysis loading')).toBeTruthy();

    rerender(<RouteCard {...props} weatherPending={false} />);
    expect(screen.getByText('Risk summary unavailable')).toBeTruthy();
  });
});
