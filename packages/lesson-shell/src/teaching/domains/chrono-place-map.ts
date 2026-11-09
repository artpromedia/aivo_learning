import { z } from "zod";
import { chronoDisplaySchema, chronoTaskPresentationSchema } from "./chrono-display-schema.js";

const text = z.string().trim().min(1).max(1200);
export const chronoMapQuestionSchema = z.object({
  kind: z.enum(["read-symbol", "direction", "change", "flow", "region", "pattern", "compare-values"]),
  prompt: text, symbol: z.enum(["settlement", "water", "land", "service"]).optional(), region: text.optional(),
}).strict();
export const chronoMapStateSchema = z.object({
  display: chronoDisplaySchema.optional(),
  title: text, context: text, scaleKm: z.number().positive().max(10000),
  places: z.array(z.object({ id: z.string().min(1), label: text, x: z.number().min(0).max(100), y: z.number().min(0).max(100), symbol: z.enum(["settlement", "water", "land", "service"]), layer: text, value: z.number().finite().optional(), earlierValue: z.number().finite().optional(), region: text.optional(), earlierRegion: text.optional() }).strict()).min(3).max(20),
  routes: z.array(z.object({ from: z.string().min(1), to: z.string().min(1), mode: text, evidence: text }).strict()).max(12),
  view: z.enum(["map", "direction", "route"]),
  reference: z.string().min(1), target: z.string().min(1),
  question: chronoMapQuestionSchema.optional(), dates: z.tuple([text, text]).optional(),
  measure: z.object({ label: text, unit: text, source: text, rule: z.enum(["largest", "smallest", "greatest-increase"]), limit: text }).strict().optional(),
}).strict().superRefine((state, ctx) => {
  const ids = new Set(state.places.map((place) => place.id));
  if (ids.size !== state.places.length) ctx.addIssue({ code: "custom", message: "Place IDs must be unique" });
  if (!ids.has(state.reference) || !ids.has(state.target) || state.reference === state.target) ctx.addIssue({ code: "custom", message: "Reference and target must be different places on this map" });
  for (const route of state.routes) if (!ids.has(route.from) || !ids.has(route.to) || route.from === route.to) ctx.addIssue({ code: "custom", message: "Route ends must be different existing places" });
  if (state.measure && state.places.some((place) => place.value === undefined || (state.measure!.rule === "greatest-increase" && place.earlierValue === undefined))) ctx.addIssue({ code: "custom", message: "A thematic comparison needs comparable values at every place" });
  const question = state.question;
  if (question?.kind === "read-symbol" && (!question.symbol || !state.places.some((place) => place.symbol === question.symbol))) ctx.addIssue({ code: "custom", message: "A key question needs a symbol represented on this map" });
  if (question?.kind === "flow" && !state.routes.length) ctx.addIssue({ code: "custom", message: "A flow question needs a directed route" });
  if (question?.kind === "region" && (!question.region || !state.places.some((place) => place.region === question.region))) ctx.addIssue({ code: "custom", message: "Region membership needs a named region and members" });
  if (question?.kind === "change" && !state.dates) ctx.addIssue({ code: "custom", message: "A change comparison needs two dated layers" });
  if (question?.kind === "change" && state.places.some((place) => place.earlierValue === undefined && (!place.region || !place.earlierRegion))) ctx.addIssue({ code: "custom", message: "Change questions need comparable earlier and later data" });
});
export type ChronoMapState = z.infer<typeof chronoMapStateSchema>;
export function chronoMapDirection(input: ChronoMapState): string {
  const state = chronoMapStateSchema.parse(input);
  const from = state.places.find((place) => place.id === state.reference)!;
  const to = state.places.find((place) => place.id === state.target)!;
  const vertical = to.y > from.y ? "north" : to.y < from.y ? "south" : "";
  const horizontal = to.x > from.x ? "east" : to.x < from.x ? "west" : "";
  return vertical + horizontal || "at the same map position";
}
export function chronoMapFacts(input: ChronoMapState) {
  const state = chronoMapStateSchema.parse(input);
  const from = state.places.find((place) => place.id === state.reference)!;
  const to = state.places.find((place) => place.id === state.target)!;
  const key = { settlement: "Buildings", water: "Water", land: "Land", service: "Public facility" };
  const direction = chronoMapDirection(state);
  return {
    title: state.title, context: state.context, northLabel: "North is up", scaleLabel: `One grid unit represents ${state.scaleKm} km`,
    key: Object.entries(key).map(([symbol, label]) => ({ symbol, label })),
    places: state.places.map((place) => ({ ...place, screenY: 100 - place.y })),
    ...(state.dates ? { dates: state.dates } : {}),
    routes: state.routes.map((route) => ({ ...route, fromLabel: state.places.find((place) => place.id === route.from)!.label, toLabel: state.places.find((place) => place.id === route.to)!.label })),
    ...(state.measure ? { measure: state.measure, valueLabels: state.places.map((place) => ({ id: place.id, label: `${place.label}: ${place.value} ${state.measure!.unit}${place.earlierValue === undefined ? "" : `; earlier: ${place.earlierValue} ${state.measure!.unit}`}` })) } : {}),
    ...(state.view === "direction" ? {
      direction, explanation: `“${to.label}” is ${direction} of “${from.label}”. Compare their map positions with the north arrow.`,
      straightLineKm: Math.hypot(to.x - from.x, to.y - from.y) * state.scaleKm,
    } : {}),
  };
}
export const CHRONO_MAP_DIRECTIONS = ["north", "northeast", "east", "southeast", "south", "southwest", "west", "northwest", "at the same map position"] as const;
export function chronoMapChoices(input: ChronoMapState): { id: string; label: string }[] {
  const state = chronoMapStateSchema.parse(input);
  const kind = state.question?.kind;
  if (kind === "pattern") return [{ id: "established", label: "The map establishes the cause" }, { id: "not-established", label: "More evidence is needed about the cause" }];
  if (kind === "direction" || (!kind && !state.measure)) return CHRONO_MAP_DIRECTIONS.map((label) => ({ id: label, label }));
  return state.places.map(({ id, label }) => ({ id, label }));
}

export function chronoMapFeedback(input: ChronoMapState, choice: string) {
  const state = chronoMapStateSchema.parse(input);
  const question = state.question;
  if (question && question.kind !== "compare-values" && question.kind !== "direction") {
    if (!chronoMapChoices(state).some((entry) => entry.id === choice)) return { accepted: false, explanation: "Choose one of the options for this map question." };
    const selected = state.places.find((place) => place.id === choice);
    if (question.kind === "read-symbol") {
      const matches = state.places.filter((place) => place.symbol === question.symbol);
      return { accepted: selected?.symbol === question.symbol, explanation: `The key's ${question.symbol === "water" ? "water" : question.symbol === "service" ? "public-facility" : question.symbol === "land" ? "land" : "building"} symbol marks ${matches.map((place) => `“${place.label}”`).join(" and ")}. Use the symbol, not the picture's size.` };
    }
    if (question.kind === "flow") {
      const route = state.routes[0]!;
      const from = state.places.find((place) => place.id === route.from)!;
      const to = state.places.find((place) => place.id === route.to)!;
      return { accepted: choice === route.from, explanation: `The arrow runs from “${from.label}” to “${to.label}”. ${route.mode}. ${route.evidence}${state.measure ? ` Limit: ${state.measure.limit}` : ""}` };
    }
    if (question.kind === "region") return { accepted: selected?.region === question.region, explanation: `${state.places.filter((place) => place.region === question.region).map((place) => `“${place.label}”`).join(" and ")} belong to ${question.region} in this layer. Membership comes from the labelled boundary, not how large a label looks.` };
    if (question.kind === "change") {
      const changes = state.places.filter((place) => place.earlierRegion ? place.earlierRegion !== place.region : place.earlierValue !== place.value);
      return { accepted: changes.some((place) => place.id === choice), explanation: `Between ${state.dates![0]} and ${state.dates![1]}: ${state.places.map((place) => place.earlierRegion ? `${place.label}: ${place.earlierRegion} → ${place.region}` : `${place.label}: ${place.earlierValue} → ${place.value} ${state.measure?.unit ?? ""}`).join("; ")}. Compare the same place in both layers; the comparison alone does not establish why it changed.` };
    }
    return { accepted: choice === "not-established", explanation: `The layer records ${state.measure?.label ?? state.title}, not an isolated causal test. ${state.measure?.limit ?? state.context} ${state.routes[0]?.evidence ?? ""}` };
  }
  if (state.measure) {
    const candidates = chronoMapFindingIds(state);
    const place = state.places.find((entry) => entry.id === choice);
    if (!place) return { accepted: false, explanation: "Choose one of the labelled places." };
    const ruleLabel = state.measure.rule === "largest" ? "largest value" : state.measure.rule === "smallest" ? "smallest value" : "greatest increase";
    const winners = state.places.filter((entry) => candidates.includes(entry.id));
    return { accepted: candidates.includes(choice), explanation: `For ${state.measure.label}, the ${ruleLabel} is at ${winners.map((entry) => `“${entry.label}” (${entry.value}${entry.earlierValue === undefined ? "" : `, earlier ${entry.earlierValue}`} ${state.measure!.unit})`).join(" and ")}. Source: ${state.measure.source}. Limit: ${state.measure.limit}` };
  }
  const direction = chronoMapDirection(state);
  if (!CHRONO_MAP_DIRECTIONS.includes(choice as typeof CHRONO_MAP_DIRECTIONS[number])) return { accepted: false, explanation: "Choose one of the direction labels." };
  return {
    accepted: choice === direction,
    explanation: `${chronoMapFacts({ ...state, view: "direction" }).explanation} Up means north on this map; it does not mean higher ground.`,
  };
}
export function chronoMapFindingIds(input: ChronoMapState): string[] {
  const state = chronoMapStateSchema.parse(input);
  if (!state.measure) return [];
  const values = state.places.map((place) => state.measure!.rule === "greatest-increase" ? place.value! - place.earlierValue! : place.value!);
  const target = state.measure.rule === "smallest" ? Math.min(...values) : Math.max(...values);
  return state.places.filter((_, index) => values[index] === target).map((place) => place.id);
}
const beat = z.object({ id: z.string().min(1), caption: text, why: text.optional(), state: chronoMapStateSchema }).strict();
const task = z.object({ presentation: chronoTaskPresentationSchema.optional(), id: z.string().min(1), action: z.enum(["choose-direction", "choose-map-finding", "read-symbol", "direction", "change", "flow", "region", "pattern", "compare-values"]), prompt: text, state: chronoMapStateSchema, hints: z.tuple([text, text]) }).strict().superRefine((entry, ctx) => {
  if (entry.state.view !== "map") ctx.addIssue({ code: "custom", message: "Choice states must not show the derived direction" });
  if (entry.state.question ? entry.action !== entry.state.question.kind : (entry.action === "choose-map-finding") !== !!entry.state.measure) ctx.addIssue({ code: "custom", message: "The action must match the map question" });
});
export const chronoMapModelSchema = z.object({
  kind: z.literal("chrono-place-map"), construct: text, beats: z.array(beat).min(2).max(8), guided: task,
  misconception: z.object({ name: z.enum(["map-up-is-height", "mapped-pattern-proves-cause", "boundary-means-residents-moved", "symbol-size-is-real-size", "connection-means-equal-benefit", "label-size-is-membership"]), claim: text, explanation: text, reteach: z.array(beat).min(1).max(4) }).strict(), fresh: task,
}).strict().superRefine((model, ctx) => {
  if (!model.beats.some((entry) => entry.why)) ctx.addIssue({ code: "custom", message: "A key beat needs a reason" });
  const demoLabels = new Set(model.beats.flatMap((entry) => entry.state.places.map((place) => place.label)));
  if (model.fresh.state.places.some((place) => demoLabels.has(place.label))) ctx.addIssue({ code: "custom", message: "Fresh map must show different places" });
});
export type ChronoMapModel = z.infer<typeof chronoMapModelSchema>;
export interface ChronoMapExample { construct: string; teachingPoint: string; demo: ChronoMapState; guided: ChronoMapState; fresh: ChronoMapState }
export function generateChronoMapModel(example: ChronoMapExample): ChronoMapModel {
  const demo = chronoMapStateSchema.parse(example.demo);
  const facts = chronoMapFacts({ ...demo, view: "direction" });
  const taskFor = (id: string, state: ChronoMapState) => ({
    id, action: state.question?.kind ?? (state.measure ? "choose-map-finding" : "choose-direction"), state: { ...state, view: "map" },
    prompt: state.question?.prompt ?? (state.measure ? `For ${state.measure.label}, which place has the ${state.measure.rule === "largest" ? "largest value" : state.measure.rule === "smallest" ? "smallest value" : "greatest increase"}?` : `In which direction is “${state.places.find((place) => place.id === state.target)!.label}” from “${state.places.find((place) => place.id === state.reference)!.label}”?`),
    hints: state.question?.kind === "read-symbol" ? ["Find the requested symbol in the key.", "Match that symbol to a labelled place; picture size is not the clue."]
      : state.question?.kind === "flow" ? ["Find the arrowhead at the named destination.", "Trace back to the arrow's starting point. Read the route note before predicting a disruption."]
      : state.question?.kind === "region" ? ["Find the requested region or membership group.", "Check the membership shown beside each place, rather than its symbol size."]
      : state.question?.kind === "change" ? ["Check both dates and find the same place in both layers.", "Compare its earlier and later entry. A changed boundary is different from people moving."]
      : state.question?.kind === "pattern" ? ["Separate what was measured from a proposed reason.", "Read the stated limit. Ask what comparison would test the competing explanation."]
      : state.measure ? ["Compare the same measure in the same units at every place.", "For an increase, subtract the earlier value from the later value."]
      : ["Find both places using the map key.", "Start at the named reference place and use the north arrow."],
  });
  const mode = demo.question?.kind;
  const boundary = mode === "change" && demo.places.some((place) => place.earlierRegion);
  const name = boundary ? "boundary-means-residents-moved" : mode === "read-symbol" ? "symbol-size-is-real-size" : mode === "flow" ? "connection-means-equal-benefit" : mode === "region" ? "label-size-is-membership" : demo.measure ? "mapped-pattern-proves-cause" : "map-up-is-height";
  const claim = boundary ? "A changed boundary proves every resident moved to a different home."
    : mode === "read-symbol" ? "The biggest printed symbol must be the largest real place."
    : mode === "flow" ? "A connection between two places proves everyone on both sides benefits equally."
    : mode === "region" ? "A large printed place name tells us which region it belongs to."
    : demo.measure ? `This map of ${demo.measure.label} proves why the places differ.` : "A place near the top of this map must be on higher ground.";
  const contrast = boundary ? chronoMapFeedback(demo, demo.places.find((place) => place.earlierRegion !== place.region)!.id).explanation + " These entries show governing regions, not residential addresses or evidence of migration."
    : mode === "read-symbol" ? `In “${demo.title}”, the key explains what the marks stand for. The drawing has no measurements of building size; its ${demo.places.map((place) => place.label).join(", ")} labels identify places, not their real dimensions.`
    : mode === "flow" ? `The marked route connects ${demo.places.find((place) => place.id === demo.routes[0]!.from)!.label} with ${demo.places.find((place) => place.id === demo.routes[0]!.to)!.label}. ${demo.routes[0]!.evidence} ${demo.measure?.limit ?? "A route alone does not describe each traveller's reasons or choices."}`
    : mode === "region" ? `The membership entry, not printed size, places “${demo.places[0]!.label}” in ${demo.places[0]!.region}. Check the same kind of entry for each other place.`
    : demo.measure ? `This layer measures ${demo.measure.label}, in ${demo.measure.unit}. A spatial pattern does not by itself prove its cause. ${demo.measure.limit}` : `“${demo.title}” shows map position, not elevation. Its north arrow supplies direction, but its key contains no height measurements.`;
  return chronoMapModelSchema.parse({
    kind: "chrono-place-map", construct: example.construct,
    beats: [
      { id: "orient", caption: `${demo.context} ${facts.northLabel}. ${facts.scaleLabel}.`, state: { ...demo, view: "map" } },
      { id: "locate", caption: chronoMapFeedback(demo, chronoMapChoices(demo).find((choice) => chronoMapFeedback(demo, choice.id).accepted)!.id).explanation, why: example.teachingPoint, state: { ...demo, view: "direction" } },
      { id: "read-key", caption: demo.routes[0]?.evidence ?? "Use the key to distinguish water, land, communities and services.", why: "A map is a selected view of a place. Its key and evidence tell us what it shows; blank space does not mean nothing is there.", state: { ...demo, view: "route" } },
    ],
    guided: taskFor("guided", example.guided),
    misconception: { name, claim: `Someone says: “${claim}” Is that right?`, explanation: contrast, reteach: [{ id: "check-map-limits", caption: contrast, why: "Check what this particular key, route or dated layer actually records before accepting the claim.", state: { ...demo, view: "map" } }] },
    fresh: taskFor("fresh", example.fresh),
  });
}
