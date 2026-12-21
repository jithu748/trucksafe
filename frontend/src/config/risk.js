export const RISK_LEVELS = Object.freeze([
  { name: 'Low', color: '#16a34a', textColor: '#ffffff', glyph: '✓', order: 1 },
  { name: 'Moderate', color: '#eab308', textColor: '#111827', glyph: '△', order: 2 },
  { name: 'High', color: '#f97316', textColor: '#111827', glyph: '▲', order: 3 },
  { name: 'Severe', color: '#dc2626', textColor: '#ffffff', glyph: 'octagon', order: 4 },
  { name: 'No Travel', color: '#111827', textColor: '#ffffff', glyph: '⊘', order: 5 },
  { name: 'Unknown', color: '#9ca3af', textColor: '#111827', glyph: '?', order: 6 },
]);

export const RISK_BY_NAME = Object.freeze(Object.fromEntries(RISK_LEVELS.map((level) => [level.name, level])));

export const ROUTE_COLORS = Object.freeze(['#2563eb', '#7c3aed', '#0d9488']);

export function riskLevel(level) {
  return RISK_BY_NAME[level] ?? RISK_BY_NAME.Unknown;
}

export function routeColor(index) {
  return ROUTE_COLORS[index] ?? '#475569';
}
