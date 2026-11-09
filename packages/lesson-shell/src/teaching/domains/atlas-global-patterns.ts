type Coordinate = { lat: number; lon: number };
export type AtlasBoundaryZone = { south: number; north: number; west: number; east: number };
export function coordinateRoute(points: readonly (Coordinate & { name: string })[], stops: readonly Coordinate[]): string {
  if (stops.length < 4) throw new Error("A coordinate route needs four stops");
  return stops.map(s => { const matches = points.filter(p => Math.abs(p.lat - s.lat) < 1e-6 && Math.abs(p.lon - s.lon) < 1e-6); if (matches.length !== 1) throw new Error("Each stop needs one matching marker"); return matches[0]!.name; }).join(" → ");
}
export function outsideBoundaryZones(points: readonly (Coordinate & { name: string })[], zones: readonly AtlasBoundaryZone[]): string {
  if (!zones.length || zones.some(z => z.south > z.north)) throw new Error("Valid boundary zones required");
  const outside = points.filter(p => !zones.some(z => p.lat >= z.south && p.lat <= z.north && (z.west <= z.east ? p.lon >= z.west && p.lon <= z.east : p.lon >= z.west || p.lon <= z.east)));
  if (outside.length !== 1) throw new Error("Exactly one event must lie outside the supplied zones");
  return outside[0]!.name;
}
