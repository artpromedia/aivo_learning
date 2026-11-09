/** Studios plot each named profile against the same distance and height axes. */
export type ElevationRoute = { name: string; profile: { distanceKm: number; metres: number }[] };

export function highestRoute(routes: readonly ElevationRoute[]): string {
  if (routes.length < 2 || new Set(routes.map(r => r.name)).size !== routes.length) throw new Error("Need distinct routes");
  if (routes.some(r => !r.name || r.profile.length < 2 || r.profile.some((p, i) => !Number.isFinite(p.metres) || !Number.isFinite(p.distanceKm) || p.distanceKm < 0 || i > 0 && p.distanceKm <= r.profile[i - 1]!.distanceKm))) throw new Error("Invalid route profiles");
  const peaks = routes.map(r => Math.max(...r.profile.map(p => p.metres))), max = Math.max(...peaks);
  if (peaks.filter(p => p === max).length !== 1) throw new Error("Highest route is ambiguous");
  return routes[peaks.indexOf(max)]!.name;
}
