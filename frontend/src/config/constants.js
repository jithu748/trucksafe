export const TRIP_LIMITS = Object.freeze({
  minimumDepartureLeadMs: -5 * 60 * 1000,
  maximumDepartureLeadMs: 10 * 24 * 60 * 60 * 1000,
  maximumLoadLb: 200_000,
  identicalCoordinateTolerance: 0.001,
  minimumSearchLength: 3,
  geocodeRequestIntervalMs: 1_000,
  geocodeTimeoutMs: 10_000,
});

export const CORRIDOR = Object.freeze({
  metresPerAffectedMile: 804.67,
  minimumRadiusMetres: 4_000,
  maximumRadiusMetres: 25_000,
  fillOpacity: 0.35,
  unknownFillOpacity: 0.2,
});
