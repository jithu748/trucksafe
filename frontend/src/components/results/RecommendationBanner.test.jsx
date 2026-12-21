import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import RecommendationBanner from './RecommendationBanner.jsx';

const recommendedRoute = {
  route_id: 'route-1',
  duration_seconds: 1_800,
  summary: { average_risk: 1, miles_by_level: { Severe: 0, High: 0 } },
};

describe('RecommendationBanner', () => {
  it('explains the backend-selected route and displays its message', () => {
    render(
      <RecommendationBanner
        analysis={{
          recommendation: { status: 'recommended', route_id: 'route-1', message: 'Forecast coverage is complete.' },
          routes: [recommendedRoute],
        }}
        departureIso={null}
      />,
    );

    expect(screen.getByText('Recommended: Route 1')).toBeTruthy();
    expect(screen.getByText('Forecast coverage is complete.')).toBeTruthy();
    expect(screen.getByText('Safest and fastest.')).toBeTruthy();
  });

  it.each([
    [
      'all_routes_unsafe',
      'Do not dispatch',
      'The backend marked every returned route unsafe. Review the checkpoints before making a dispatch decision.',
    ],
    [
      'insufficient_data',
      'Not enough forecast data to recommend a route',
      'The backend could not recommend a route with the available forecast data.',
    ],
  ])('presents the %s status and fallback explanation', (status, heading, explanation) => {
    render(
      <RecommendationBanner
        analysis={{
          recommendation: { status, route_id: null, message: null },
          routes: [],
        }}
        departureIso={null}
      />,
    );

    expect(screen.getByText(heading)).toBeTruthy();
    expect(screen.getByText(explanation)).toBeTruthy();
  });
});
