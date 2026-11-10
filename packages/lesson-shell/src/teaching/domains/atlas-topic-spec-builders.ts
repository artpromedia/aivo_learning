import type { AtlasFamilyId, AtlasModelKind, AtlasStates } from "./atlas-engines.js";
import { atlasExample } from "./atlas-examples.js";
import type { AtlasTopicSpec } from "./atlas-generators.js";
import type { AtlasPlaceSortState } from "./atlas-place-sort.js";
import { ATLAS_WORLD_FEATURES } from "./atlas-public-geography.js";

export function atlasTopic<K extends AtlasModelKind>(kind: K, focus: AtlasStates[K]["focus"], family: AtlasFamilyId, title: string, context: string): AtlasTopicSpec {
  return { kind, focus, family, title, context } as AtlasTopicSpec;
}
export const sortTopic = (focus: AtlasPlaceSortState["focus"], family: AtlasFamilyId, title: string, context: string) => atlasTopic("atlas_place_sort", focus, family, title, context);

type Value = string | number | boolean;
export type AtlasCardCopy = Pick<AtlasPlaceSortState["cards"][number], "intro" | "conclusion" | "belief">;
type FactCard = [name: string, description: string, value: Value, copy?: AtlasCardCopy];
export function atlasSequence(focus: AtlasPlaceSortState["focus"], family: AtlasFamilyId, title: string, rule: string, why: string, question: string, sets: [string, string][][], source?: string): AtlasTopicSpec {
  if (sets.length !== 3) throw new Error("Sequence authoring needs three examples");
  const states = sets.map((cards): AtlasStates["atlas_place_sort"] => ({ focus, setting: title.slice(0, 60), question, why, target: "card1", rule: { mode: "sequence", explanation: rule, orderKey: "order" }, cards: cards.map(([label, description], i) => ({ id: `card${i + 1}`, label, description, attributes: { order: i + 1 } })), ...(source ? { source } : {}) })) as [AtlasStates["atlas_place_sort"], AtlasStates["atlas_place_sort"], AtlasStates["atlas_place_sort"]];
  return { kind: "atlas_place_sort", focus, family, title, context: rule, states };
}
export function atlasFactSort(focus: AtlasPlaceSortState["focus"], family: AtlasFamilyId, title: string, context: string, why: string, attribute: string, groups: [string, Value][], cards: FactCard[], source?: string, question?: string): AtlasTopicSpec {
  const state: AtlasStates["atlas_place_sort"] = {
    focus, setting: title.slice(0, 60), why, ...(question ? { question } : {}),
    rule: { mode: "classify", explanation: context, categories: groups.map(([label, equals]) => ({ label, attribute, equals })) },
    cards: cards.map(([label, description, value, copy], i) => ({ id: `card${i + 1}`, label, description, ...copy, attributes: { [attribute]: value }, colour: (["blue", "green", "red"] as const)[i % 3]!, size: (["large", "small", "medium"] as const)[i % 3]! })),
    target: "card1", ...(source ? { source } : {}),
  };
  const targets = [0];
  const firstValue = cards[0]![2], guided = cards.findIndex(c => c[2] !== firstValue);
  targets.push(guided);
  targets.push(cards.findIndex((c, i) => i !== 0 && i !== guided && c[2] !== cards[guided]![2] && (groups.length === 2 || c[2] !== firstValue)));
  if (targets.some(i => i < 0)) throw new Error(`Authored sort needs three transferable targets: ${title}`);
  const states = targets.map(i => ({ ...structuredClone(state), target: state.cards[i]!.id })) as [typeof state, typeof state, typeof state];
  return { kind: "atlas_place_sort", focus, family, title, context, states };
}

export function atlasWorldTopic(title: string, context: string): AtlasTopicSpec {
  const states = [0, 2, 7].map((target, i) => ({ ...atlasExample("atlas_lat_long", "named_place"), points: ATLAS_WORLD_FEATURES.map(p => ({ ...p })), from: ATLAS_WORLD_FEATURES[(target + 1) % ATLAS_WORLD_FEATURES.length]!.id, to: ATLAS_WORLD_FEATURES[target]!.id, coordinateMode: "continuous" as const, baseMap: "world" as const, source: "Seven-continent/five-ocean convention. Markers are representative locations, not complete extents." })) as [AtlasStates["atlas_lat_long"], AtlasStates["atlas_lat_long"], AtlasStates["atlas_lat_long"]];
  return { kind: "atlas_lat_long", focus: "named_place", family: "ATL-01", title, context, states };
}

export function atlasContinentHemispheres(): AtlasTopicSpec {
  const points = [
    { id: "africa", name: "Africa", lat: 0, lon: 30, extent: { south: -35, north: 38, west: -18, east: 52 } },
    { id: "europe", name: "Europe", lat: 60, lon: 30, extent: { south: 35, north: 72, west: -25, east: 60 } },
    { id: "australia", name: "Australia", lat: -30, lon: 135, extent: { south: -44, north: -10, west: 112, east: 154 } },
  ];
  const states = [0, 1, 2].map(i => ({ ...atlasExample("atlas_lat_long", "hemisphere"), points: structuredClone(points), to: points[i]!.id, from: points[(i + 1) % 3]!.id, baseMap: "world" as const, source: "Simplified bounding ranges for these classroom outlines. Use the whole outline, not the interior marker." })) as [AtlasStates["atlas_lat_long"], AtlasStates["atlas_lat_long"], AtlasStates["atlas_lat_long"]];
  return { kind: "atlas_lat_long", focus: "hemisphere", family: "ATL-01", title: "Find all hemispheres a continent occupies", context: "Use the equator and prime-meridian/antimeridian split. Africa crosses both 0° lines; a continent need not fit one half.", states };
}
