/** @param {number} metres */
export function formatMiles(metres) {
  return Number.isFinite(metres) ? `${(metres / 1609.344).toFixed(1)} mi` : '—';
}

/** @param {number} seconds */
export function formatDuration(seconds) {
  if (!Number.isFinite(seconds)) return '—';
  const totalMinutes = Math.max(0, Math.round(seconds / 60));
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return hours ? `${hours}h ${minutes}m` : `${minutes}m`;
}

export function browserTimeZone() {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || null;
}

/** @param {string|null|undefined} value @param {string|null} timeZone */
export function formatTimeInZone(value, timeZone) {
  if (!value) return '—';
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return '—';
  const options = {
    dateStyle: 'medium',
    timeStyle: 'short',
  };
  if (timeZone) options.timeZone = timeZone;
  return new Intl.DateTimeFormat(undefined, options).format(date);
}

/** @param {string|null|undefined} value */
export function formatLocalTime(value) {
  return formatTimeInZone(value, browserTimeZone());
}

/** @param {number|null|undefined} value @param {number} [digits] */
export function formatNumber(value, digits = 1) {
  return Number.isFinite(value) ? Number(value).toFixed(digits) : '—';
}

/** @param {number|null|undefined} value @param {string} unit @param {number} [digits] */
export function formatWeatherValue(value, unit, digits = 1) {
  if (!Number.isFinite(value)) return { text: '—', unavailable: true };
  return { text: `${Number(value).toFixed(digits)} ${unit}`, unavailable: false };
}

/** GeoJSON [longitude, latitude] displayed as latitude, longitude. @param {number[]|null|undefined} coordinates */
export function formatCoordinates(coordinates) {
  if (!Array.isArray(coordinates) || coordinates.length < 2 || !Number.isFinite(coordinates[0]) || !Number.isFinite(coordinates[1])) return '—';
  return `${coordinates[1].toFixed(4)}, ${coordinates[0].toFixed(4)}`;
}
