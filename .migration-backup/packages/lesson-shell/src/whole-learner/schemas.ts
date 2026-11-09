import { z } from "zod";

const id = z.string().min(1);
const text = z.string();
const count = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const option = z.object({ id, label: id, glyph: text.optional() }).strict();
const check = z.object({ scale: z.enum(["weather", "faces", "words", "intensity"]), options: z.array(option).min(1), allowIntensity: z.boolean().optional(), allowNote: z.boolean().optional() }).strict();
const checkValue = z.object({ optionId: id, intensity: count.optional(), note: text.optional(), shareWithAdult: z.boolean().default(false) }).strict();
const scenario = z.object({ start: id, nodes: z.array(z.object({ id, text: id, perspective: text.optional(), choices: z.array(z.object({ id, label: id, next: id }).strict()) }).strict()).min(1), endNodes: z.array(id).min(1) }).strict();
const path = z.object({ path: z.array(id), reflection: text.optional() }).strict();
const sort = z.object({ items: z.array(option.extend({ description: id })).min(1), bins: z.array(option).min(1), acceptedMaps: z.array(z.record(id)).min(1) }).strict();
const assignments = z.object({ assignments: z.record(id) }).strict();
export const allocatorPayloadSchema = z.object({ unit: z.enum(["money", "blocks"]), currency: z.string().length(3).optional(), limit: count, items: z.array(z.object({ id, label: id, cost: count, required: z.boolean().optional(), category: id.optional() }).strict()).min(1), requireCategories: z.array(id).optional(), minTotal: count.optional() }).strict();
const selected = z.object({ selectedIds: z.array(id) }).strict();

/**
 * The district-policy topic a SENSITIVE health-literacy card (VIG-LIT@v1)
 * belongs to — the six sensitive topics of the whole-learner district policy
 * (docs/redesign/whole-learner-district-policy.md §3; the server vocabulary
 * is @aivo/db's WHOLE_LEARNER_SENSITIVE_TOPICS). `payload.topic` stays the
 * free display label; the server resolves district approval and parent
 * consent from `policyTopic`, and withholds a sensitive card that names none
 * (fail closed). General cards (`sensitivity: "general"`) need no topic.
 */
export const WHOLE_LEARNER_POLICY_TOPICS = [
  "feelings_checkin",
  "mental_health_literacy",
  "human_growth_puberty",
  "relationships_sexual_health",
  "substance_use",
  "personal_safety_abuse_prevention",
] as const;
export type WholeLearnerPolicyTopic = (typeof WHOLE_LEARNER_POLICY_TOPICS)[number];

export const WHOLE_LEARNER_PAYLOAD_SCHEMAS = {
  "HAR-CHECK@v1": check,
  "HAR-CALM@v1": z.object({ tools: z.array(z.object({ id, label: id, steps: z.array(id).min(1) }).strict()).min(1) }).strict(),
  "HAR-SCEN@v1": scenario,
  "HAR-GOAL@v1": z.object({ prompt: id }).strict(),
  "COMP-ROUT@v1": z.object({ mode: z.enum(["sequence", "firstThen", "checklist", "chunk"]), steps: z.array(option).min(1), mustPrecede: z.array(z.tuple([id, id])).optional(), acceptedOrders: z.array(z.array(id)).optional() }).strict(),
  "COMP-TIME@v1": z.object({ available: count, blocks: z.array(option).min(1) }).strict(),
  "COMP-PLAN@v1": allocatorPayloadSchema,
  "COMP-CHANGE@v1": z.object({ currency: z.string().length(3), price: count, paid: count, denominations: z.array(count.refine(n => n > 0)).min(1) }).strict().refine(p => p.paid >= p.price),
  "COMP-SAFE@v1": scenario.extend({ acceptedEnds: z.array(id).min(1) }),
  "COMP-SORT@v1": sort,
  "VIG-MOVE@v1": z.object({ movements: z.array(z.object({ id, label: id, seatedAlternative: id }).strict()).min(1) }).strict(),
  "VIG-BODY@v1": z.object({ regions: z.array(option).min(1), acceptedRegionIds: z.array(id).min(1) }).strict(),
  "VIG-SORT@v1": sort,
  "VIG-PLAN@v1": z.discriminatedUnion("mode", [allocatorPayloadSchema.extend({ mode: z.literal("plate") }), z.object({ mode: z.literal("training"), days: count.refine(n => n > 0), activityTypes: z.array(id).min(1), minRestDays: count, minActivityTypes: count }).strict()]),
  "VIG-FEEL@v1": check,
  "VIG-LIT@v1": z.object({ topic: id, sensitivity: z.enum(["general", "sensitive"]), policyTopic: z.enum(WHOLE_LEARNER_POLICY_TOPICS).optional(), districtApproved: z.boolean().optional(), info: id, options: z.array(option).min(1), acceptedAnswers: z.array(id).min(1) }).strict(),
  "CAD-SORT@v1": sort,
  "CAD-STAFF@v1": z.object({ meter: z.tuple([count.refine(n => n > 0), z.union([z.literal(1), z.literal(2), z.literal(4), z.literal(8), z.literal(16)])]), measures: count.refine(n => n > 0), pitches: z.array(id).min(1), mode: z.enum(["notate", "compose"]), constraints: z.object({ tonic: id.optional(), startOnTonic: z.boolean().optional(), endOnTonic: z.boolean().optional(), range: z.tuple([count, count]).optional() }).strict().optional() }).strict(),
  "CAD-CHORD@v1": z.object({ bars: count.refine(n => n > 0), chords: z.array(id).min(1), endsOn: id.optional(), cadence: z.tuple([id, id]).optional() }).strict(),
  "CAD-LISTEN@v1": z.object({ segments: z.array(z.object({ id, visualAlternative: id, transcript: id, hapticAlternative: id }).strict()).min(1), acceptedForms: z.array(z.array(id)).min(1) }).strict(),
  "MUSE-STUDIO@v1": z.object({ prompt: id }).strict(),
  "MUSE-COLOR@v1": z.object({ swatches: z.array(z.object({ id, name: id, pattern: id }).strict()).min(1) }).strict(),
  "MUSE-CRIT@v1": z.object({ works: z.array(z.object({ id, description: id, provenance: z.array(id) }).strict()).length(2), prompts: z.array(id).min(1) }).strict(),
} as const;

export const WHOLE_LEARNER_VALUE_SCHEMAS = {
  "HAR-CHECK@v1": checkValue,
  "HAR-CALM@v1": z.object({ toolId: id, stepsCompleted: count }).strict(),
  "HAR-SCEN@v1": path,
  "HAR-GOAL@v1": z.object({ goal: text, steps: z.array(text), obstacle: text, ifThenPlan: text, checkBack: text, shareWithAdult: z.boolean().default(false) }).strict(),
  "COMP-ROUT@v1": z.object({ order: z.array(id) }).strict(),
  "COMP-TIME@v1": z.object({ planned: z.record(count) }).strict(),
  "COMP-PLAN@v1": selected,
  "COMP-CHANGE@v1": z.object({ selected: z.array(count) }).strict(),
  "COMP-SAFE@v1": path,
  "COMP-SORT@v1": assignments,
  "VIG-MOVE@v1": z.object({ movementId: id, variant: z.enum(["standing", "seated"]), reps: count, stoppedForPain: z.boolean() }).strict(),
  "VIG-BODY@v1": z.object({ regionId: id }).strict(),
  "VIG-SORT@v1": assignments,
  "VIG-PLAN@v1": z.union([selected, z.object({ days: z.array(z.object({ activityType: id.optional(), intensity: z.enum(["rest", "easy", "hard"]) }).strict()) }).strict()]),
  "VIG-FEEL@v1": checkValue,
  "VIG-LIT@v1": z.object({ answerId: id }).strict(),
  "CAD-SORT@v1": assignments,
  "CAD-STAFF@v1": z.object({ measures: z.array(z.object({ description: id, notes: z.array(z.object({ pitch: id, duration: z.number().positive().finite() }).strict()) }).strict()) }).strict(),
  "CAD-CHORD@v1": z.object({ chords: z.array(id) }).strict(),
  "CAD-LISTEN@v1": z.object({ form: z.array(id) }).strict(),
  "MUSE-STUDIO@v1": z.object({ elements: z.array(z.object({ kind: z.enum(["shape", "line", "collage"]), x: count, y: count, description: id }).strict()), description: text.optional() }).strict(),
  "MUSE-COLOR@v1": z.object({ groups: z.record(z.array(id)), reflection: text.optional() }).strict(),
  "MUSE-CRIT@v1": z.object({ describe: text, analyze: text, interpret: text, judge: text, provenance: z.array(id), shareWithAdult: z.boolean().default(false) }).strict(),
} as const;
export type WholeLearnerSchema = keyof typeof WHOLE_LEARNER_PAYLOAD_SCHEMAS;
export const WHOLE_LEARNER_SCHEMAS = Object.keys(WHOLE_LEARNER_PAYLOAD_SCHEMAS) as WholeLearnerSchema[];
export const WHOLE_LEARNER_UNSCORED = ["HAR-CHECK@v1", "HAR-CALM@v1", "HAR-SCEN@v1", "HAR-GOAL@v1", "VIG-MOVE@v1", "VIG-FEEL@v1", "MUSE-STUDIO@v1", "MUSE-COLOR@v1", "MUSE-CRIT@v1"] as const;
