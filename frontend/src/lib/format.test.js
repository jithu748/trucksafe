import { describe, expect, it } from 'vitest';
import { formatCoordinates, formatDuration, formatLocalTime, formatMiles, formatNumber, formatWeatherValue } from './format.js';

describe('format helpers', () => {
  it('converts backend metres to miles', () => {
    expect(formatMiles(1609.344)).toBe('1.0 mi');
    expect(formatMiles(null)).toBe('—');
  });

  it('formats durations as hours and minutes', () => {
    expect(formatDuration(3661)).toBe('1h 1m');
    expect(formatDuration(59)).toBe('1m');
    expect(formatDuration(null)).toBe('—');
  });

  it('formats times locally and returns a dash for missing/invalid values', () => {
    expect(formatLocalTime('bad')).toBe('—');
    expect(formatLocalTime(null)).toBe('—');
    expect(formatLocalTime('2026-12-22T08:30:00Z')).not.toBe('—');
  });

  it('formats null weather values as an unavailable dash', () => {
    expect(formatWeatherValue(null, 'mph')).toEqual({ text: '—', unavailable: true });
    expect(formatWeatherValue(undefined, 'mph')).toEqual({ text: '—', unavailable: true });
    expect(formatWeatherValue(Number.NaN, 'mph')).toEqual({ text: '—', unavailable: true });
    expect(formatWeatherValue(40, 'mph')).toEqual({ text: '40.0 mph', unavailable: false });
    expect(formatNumber(null)).toBe('—');
  });

  it('displays API coordinates in human latitude, longitude order', () => {
    expect(formatCoordinates([-96.797, 32.7767])).toBe('32.7767, -96.7970');
    expect(formatCoordinates(null)).toBe('—');
  });
});
