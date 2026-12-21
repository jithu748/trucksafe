import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CheckpointDetail from './CheckpointDetail.jsx';

describe('CheckpointDetail timezone labels', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('labels browser-local ETA and shows one explicitly labeled America/Chicago equivalent', () => {
    vi.stubEnv('TZ', 'Asia/Calcutta');
    render(
      <CheckpointDetail
        loadLb={35_000}
        checkpoint={{
          index: 1,
          mile: 0,
          affected_miles: 5,
          coordinates: [-96.8, 32.78],
          eta: '2026-12-22T02:01:00Z',
          risk_level: 'Low',
          weather: {},
          reasons: [],
        }}
      />,
    );

    expect(screen.getByText(/ETA \(browser local, Asia\/Calcutta\)/)).toBeTruthy();
    expect(screen.getByText(/America\/Chicago equivalent/)).toBeTruthy();
    const instant = new Date('2026-12-22T02:01:00Z');
    const format = (timeZone) => new Intl.DateTimeFormat(undefined, {
      dateStyle: 'medium', timeStyle: 'short', timeZone,
    }).format(instant);
    expect(screen.getByText(format('Asia/Calcutta'))).toBeTruthy();
    expect(screen.getByText(format('America/Chicago'))).toBeTruthy();
  });
});
