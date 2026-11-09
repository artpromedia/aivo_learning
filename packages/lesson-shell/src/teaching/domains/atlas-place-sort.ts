import { z } from "zod";

const label = z.string().min(1).max(60);
const attribute = z.union([z.string(), z.number().finite(), z.boolean()]);
export const ATLAS_PLACE_SORT_FOCUSES = [
  "familiar_place", "goods_services", "weather_clothing", "season_match", "land_water_scene",
  "renewable_sort", "push_pull", "hazard_plan_steps", "then_now_order", "daily_places_order",
  "transport_mode_fit", "home_type_features", "city_farm_clues", "food_source", "water_uses",
  "reuse_sort", "garden_steps", "public_geography", "physical_human_features", "economic_sectors",
  "evidence_sort", "process_sequence", "inquiry_steps", "map_purpose",
  "landform_shapes", "resource_materials", "habitat_needs", "community_types", "climate_home_features", "earth_processes",
  "plate_boundaries", "adapt_mitigate", "spatial_patterns", "map_layers", "weather_records", "cultural_practices", "source_questions",
] as const;

/** Cards carry observable or sourced attributes. Rules operate on attributes,
 * never on presentation colour, card position or the learner's own location. */
export const atlasPlaceSortStateSchema = z.object({
  grade: label.optional(),
  focus: z.enum(ATLAS_PLACE_SORT_FOCUSES),
  setting: label,
  question: z.string().min(1).max(140).optional(),
  why: z.string().min(1).max(200),
  cards: z.array(z.object({
    id: label, label, description: z.string().min(1).max(180),
    intro: z.string().min(1).max(200).optional(),
    conclusion: z.string().min(1).max(200).optional(),
    belief: z.object({ label, reasoning: z.string().min(1).max(240) }).strict().optional(),
    attributes: z.record(attribute),
    colour: z.enum(["red", "blue", "green"]).optional(),
    size: z.enum(["small", "medium", "large"]).optional(),
  }).strict()).min(3).max(12),
  rule: z.discriminatedUnion("mode", [
    z.object({ mode: z.literal("classify"), explanation: z.string().min(1).max(200), categories: z.array(z.object({ label, attribute: label, equals: attribute }).strict()).min(2).max(6) }).strict(),
    z.object({ mode: z.literal("sequence"), explanation: z.string().min(1).max(200), orderKey: label }).strict(),
  ]),
  target: label,
  source: z.string().min(1).max(200).optional(),
}).strict();
export type AtlasPlaceSortState = z.infer<typeof atlasPlaceSortStateSchema>;
export type AtlasPlaceCard = AtlasPlaceSortState["cards"][number];

export function classifyAtlasCard(state: AtlasPlaceSortState, card: AtlasPlaceCard): string {
  if (state.rule.mode !== "classify") throw new Error("Classification requires category rules");
  const matches = state.rule.categories.filter(c => card.attributes[c.attribute] === c.equals);
  if (matches.length !== 1) throw new Error("Each card must match exactly one category");
  return matches[0]!.label;
}
export function orderAtlasCards(state: AtlasPlaceSortState): AtlasPlaceCard[] {
  if (state.rule.mode !== "sequence") throw new Error("Sequence requires an order key");
  const key = state.rule.orderKey;
  const values = state.cards.map(c => c.attributes[key]);
  if (values.some(v => typeof v !== "number") || new Set(values).size !== values.length) throw new Error("Order keys must be distinct numbers");
  return [...state.cards].sort((a, b) => Number(a.attributes[key]) - Number(b.attributes[key]));
}
export function placeSortAnswer(state: AtlasPlaceSortState): string {
  if (state.rule.mode === "sequence") return orderAtlasCards(state).map(c => c.label).join(" → ");
  const card = state.cards.find(c => c.id === state.target);
  if (!card) throw new Error("Unknown target card");
  return classifyAtlasCard(state, card);
}
export function placeSortErrors(state: AtlasPlaceSortState): string[] {
  const errors: string[] = [];
  if (new Set(state.cards.map(c => c.id)).size !== state.cards.length || new Set(state.cards.map(c => c.label)).size !== state.cards.length) errors.push("Card identifiers and labels must be unique");
  if (!state.cards.some(c => c.id === state.target)) errors.push("Unknown target card");
  if (state.rule.mode === "classify" && new Set(state.rule.categories.map(c => c.label)).size !== state.rule.categories.length) errors.push("Category labels must be unique");
  try {
    if (state.rule.mode === "classify") state.cards.forEach(c => classifyAtlasCard(state, c));
    else orderAtlasCards(state);
  } catch (e) { errors.push((e as Error).message); }
  return errors;
}
