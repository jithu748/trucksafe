import { describe, expect, it } from 'vitest';
import { corridorRadiusMeters, lineToLatLngs, parseCoordinatePair, toLatLng } from './geo.js';

describe('parseCoordinatePair', () => {
  it('parses human latitude, longitude as API longitude, latitude', () => {
    expect(parseCoordinatePair('32.78, -96.80')).toEqual({ label: 'Custom point', lng: -96.8, lat: 32.78 });
  });

  describe('Leaflet coordinate conversion', () => {
    it('converts longitude/latitude to latitude/longitude and drops elevation', () => {
      expect(toLatLng([-96.8, 32.78])).toEqual([32.78, -96.8]);
      expect(toLatLng([-96.8, 32.78, 123])).toEqual([32.78, -96.8]);
    });

    it('converts each GeoJSON LineString point without mutating backend coordinates', () => {
      const coordinates = [[-97, 32, 10], [-96, 33, 20]];
      const geometry = { type: 'LineString', coordinates };

      expect(lineToLatLngs(geometry)).toEqual([[32, -97], [33, -96]]);
      expect(geometry.coordinates).toEqual(coordinates);
    });

    it('clamps corridor radii and rejects missing or invalid coverage', () => {
      expect(corridorRadiusMeters(0)).toBe(4_000);
      expect(corridorRadiusMeters(10)).toBe(8_046.7);
      expect(corridorRadiusMeters(100)).toBe(25_000);
      expect(corridorRadiusMeters(null)).toBeNull();
      expect(corridorRadiusMeters(-1)).toBeNull();
    });
  });

  it('accepts coordinate boundaries and whitespace', () => {
    expect(parseCoordinatePair(' -90 , 180 ')).toEqual({ label: 'Custom point', lng: 180, lat: -90 });
  });

  it.each(['', '32.7', '32.7, -96.8, 1', '91, 0', '0, -181', 'north, west'])('rejects malformed input %s', (value) => {
    expect(parseCoordinatePair(value)).toBeNull();
  });
});
