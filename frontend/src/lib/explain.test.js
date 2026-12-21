import { describe, expect, it } from 'vitest';
import { explainRecommendation } from './explain.js';

function route(route_id, duration_seconds, { severe = 0, high = 0, average = 1 } = {}) {
  return { route_id, duration_seconds, summary: { average_risk: average, miles_by_level: { Severe: severe, High: high } } };
}

function analysis(recommended, routes) {
  return { recommendation: { status: 'recommended', route_id: recommended, message: null }, routes };
}

describe('explainRecommendation', () => {
  it('says safest and fastest when the backend recommendation is fastest', () => {
    expect(explainRecommendation(analysis('route-1', [route('route-1', 100), route('route-2', 200)]))).toEqual(['Safest and fastest.']);
  });

  it('explains fewer Severe miles before other criteria', () => {
    expect(explainRecommendation(analysis('route-2', [route('route-1', 100, { severe: 4 }), route('route-2', 200, { severe: 1, high: 5 })]))).toEqual(['3.0 fewer Severe miles than the fastest route.']);
  });

  it('explains fewer High miles when Severe miles tie', () => {
    expect(explainRecommendation(analysis('route-2', [route('route-1', 100, { severe: 2, high: 4 }), route('route-2', 200, { severe: 2, high: 1 })]))).toEqual(['3.0 fewer High miles than the fastest route.']);
  });

  it('explains average-risk differences when higher priorities tie', () => {
    expect(explainRecommendation(analysis('route-2', [route('route-1', 100, { average: 3 }), route('route-2', 200, { average: 2.25 })]))).toEqual(['0.75 lower average risk than the fastest route.']);
  });

  it('explains duration when risk measures tie', () => {
    expect(explainRecommendation(analysis('route-2', [route('route-1', 100), route('route-2', 1_000)]))).toEqual(['15 min longer than the fastest route.']);
  });

  it('reports a tie without changing the backend selection', () => {
    expect(explainRecommendation(analysis('route-2', [route('route-1', 100), route('route-2', 100)]))).toEqual(['Shortest travel time among equally safe routes.']);
  });

  it('does not create explanations for backend unsafe/insufficient statuses', () => {
    expect(explainRecommendation({ recommendation: { status: 'all_routes_unsafe', route_id: null }, routes: [] })).toEqual([]);
  });
});
