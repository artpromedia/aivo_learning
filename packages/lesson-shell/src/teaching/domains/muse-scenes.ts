import type { MuseGradeBand } from "./muse-schema.js";

export const MUSE_SCENES = ["garden", "harbor", "market", "park", "street", "festival"] as const;
const scenes = [
  ["Cat by the shed", "Cat", "Shed", "Sun"],
  ["Boat by the lighthouse", "Boat", "Lighthouse", "Moon"],
  ["Apples at the market", "Apple", "Stall", "Basket"],
  ["Kite in the park", "Kite", "Tree", "Cloud"],
  ["Umbrella on the street", "Umbrella", "Building", "Window"],
  ["Lanterns at the festival", "Lantern", "Tent", "Balloon"],
] as const;
export function museScene(scenario: string, band: MuseGradeBand) {
  const row = scenes[MUSE_SCENES.indexOf(scenario as typeof MUSE_SCENES[number])] ?? scenes[0]!;
  return { title: band === "912" ? `${row[0]}: poster study` : band === "68" ? `${row[0]}: sketchbook study` : row[0], subject: row[1], setting: row[2], accent: row[3] };
}
