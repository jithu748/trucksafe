/** @param {string} routeId */
export function routeLabel(routeId) {
  const match = /^route-(\d+)$/.exec(routeId);
  return match ? `Route ${match[1]}` : routeId;
}
