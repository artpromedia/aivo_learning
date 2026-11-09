/** Approximate city centres, decimal degrees; these are not navigation fixes. */
export const ATLAS_PUBLIC_CITIES = [
  { id: "london", name: "London", lat: 51.5074, lon: -0.1278 },
  { id: "tokyo", name: "Tokyo", lat: 35.6762, lon: 139.6503 },
  { id: "sydney", name: "Sydney", lat: -33.8688, lon: 151.2093 },
] as const;

/** Representative interior points on a seven-continent/five-ocean classroom
 * world map, not centroids or definitions of whole geographic extents. */
export const ATLAS_WORLD_FEATURES = [
  { id: "africa", name: "Africa", lat: 0, lon: 20 },
  { id: "europe", name: "Europe", lat: 50, lon: 15 },
  { id: "asia", name: "Asia", lat: 30, lon: 105 },
  { id: "north-america", name: "North America", lat: 45, lon: -105 },
  { id: "south-america", name: "South America", lat: -15, lon: -60 },
  { id: "australia", name: "Australia", lat: -25, lon: 135 },
  { id: "antarctica", name: "Antarctica", lat: -85, lon: 0 },
  { id: "pacific", name: "Pacific Ocean", lat: 0, lon: -150 },
  { id: "atlantic", name: "Atlantic Ocean", lat: 0, lon: -30 },
  { id: "indian", name: "Indian Ocean", lat: -30, lon: 75 },
  { id: "arctic", name: "Arctic Ocean", lat: 90, lon: 0 },
  { id: "southern", name: "Southern Ocean", lat: -65, lon: -30 },
] as const;

export function extentHemispheres(extent: { south: number; north: number; west: number; east: number }): string {
  const lat = [extent.north > 0 ? "north" : "", extent.south < 0 ? "south" : ""].filter(Boolean).join(" and ") || "equator";
  const lon = [extent.east > 0 ? "east" : "", extent.west < 0 ? "west" : ""].filter(Boolean).join(" and ") || "prime meridian";
  return `${lat}; ${lon}`;
}
