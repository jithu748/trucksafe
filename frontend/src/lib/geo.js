import { CORRIDOR } from '../config/constants.js';

/** @typedef {{label: string, lng: number, lat: number}} ResolvedPlace */

/**
 * Parse the fallback input format `latitude, longitude`.
 * API and GeoJSON coordinates remain in `[longitude, latitude]` order.
 *
 * @param {string} text
 * @returns {ResolvedPlace|null}
 */
export function parseCoordinatePair(text) {
  if (typeof text !== 'string') return null;
  const parts = text.split(',').map((part) => part.trim());
  if (parts.length !== 2 || parts.some((part) => part === '')) return null;

  const [lat, lng] = parts.map(Number);
  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    lat < -90 || lat > 90 ||
    lng < -180 || lng > 180
  ) {
    return null;
  }

  return { label: 'Custom point', lng, lat };
}

/**
 * Convert one GeoJSON/API coordinate to Leaflet order at the map boundary.
 * @param {number[]} coordinates [longitude, latitude, optional elevation]
 * @returns {[number, number]} [latitude, longitude]
 */
export function toLatLng(coordinates) {
  return [coordinates[1], coordinates[0]];
}

/**
 * Convert a GeoJSON LineString to Leaflet positions without changing API data.
 * @param {{type: string, coordinates: number[][]}} geometry
 * @returns {[number, number][]}
 */
export function lineToLatLngs(geometry) {
  return geometry.coordinates.map(toLatLng);
}

/** @param {number|null|undefined} affectedMiles */
export function corridorRadiusMeters(affectedMiles) {
  if (!Number.isFinite(affectedMiles) || affectedMiles < 0) return null;
  return Math.min(
    CORRIDOR.maximumRadiusMetres,
    Math.max(CORRIDOR.minimumRadiusMetres, affectedMiles * CORRIDOR.metresPerAffectedMile),
  );
}
