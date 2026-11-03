import { z } from "zod";
import { allocatorPayloadSchema, WHOLE_LEARNER_PAYLOAD_SCHEMAS as payloads, WHOLE_LEARNER_VALUE_SCHEMAS as values, type WholeLearnerSchema } from "./schemas.js";

export interface WholeLearnerResult {
  status: "accepted" | "not_yet" | "unscored";
  detail: string;
  pathValid?: boolean;
  stopped?: boolean;
  nextAction?: "rest_and_tell_trusted_adult" | "unavailable";
}
const result = (accepted: boolean): WholeLearnerResult => ({ status: accepted ? "accepted" : "not_yet", detail: accepted ? "constraints_met" : "keep_work_offer_hint" });
const unscored = (): WholeLearnerResult => ({ status: "unscored", detail: "participation_private_by_default" });
const same = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((v, i) => v === b[i]);
const complete = (ids: string[], expected: string[]) => new Set(ids).size === ids.length && ids.length === expected.length && ids.every(id => expected.includes(id));

export function wholeLearnerPathValid(payload: z.infer<typeof payloads["HAR-SCEN@v1"]>, path: string[]): boolean {
  return path.length > 0 && path[0] === payload.start && path.every((id, i) => {
    const node = payload.nodes.find(n => n.id === id);
    return !!node && (i === path.length - 1 || node.choices.some(c => c.next === path[i + 1]));
  });
}
export function wholeLearnerAllocationValid(payload: z.infer<typeof allocatorPayloadSchema>, ids: string[]): boolean {
  const items = payload.items.filter(item => ids.includes(item.id));
  const total = items.reduce((sum, item) => sum + item.cost, 0);
  return Number.isSafeInteger(total) && new Set(ids).size === ids.length && items.length === ids.length &&
    payload.items.every(item => !item.required || ids.includes(item.id)) && total <= payload.limit && total >= (payload.minTotal ?? 0) &&
    (payload.requireCategories ?? []).every(category => items.some(item => item.category === category));
}
export function isWholeLearnerLiteracyAvailable(payload: Pick<z.infer<typeof payloads["VIG-LIT@v1"]>, "sensitivity" | "districtApproved">): boolean {
  return payload.sensitivity === "general" || payload.districtApproved === true;
}
export function formatWholeLearnerMoney(minorUnits: number, currency: string, locale: string): string {
  if (!Number.isSafeInteger(minorUnits)) throw new RangeError("Expected integer minor units");
  const formatter = new Intl.NumberFormat(locale, { style: "currency", currency });
  const digits = formatter.resolvedOptions().maximumFractionDigits ?? 2;
  return formatter.format(minorUnits / 10 ** digits);
}
export function advanceWholeLearnerMovement(
  previous: z.infer<typeof values["VIG-MOVE@v1"]>,
  action: "rep" | "pain",
): z.infer<typeof values["VIG-MOVE@v1"]> {
  if (previous.stoppedForPain) return { ...previous };
  return { ...previous, reps: previous.reps + (action === "rep" ? 1 : 0), stoppedForPain: action === "pain" };
}

function rule<S extends WholeLearnerSchema>(schema: S, evaluate: (payload: z.infer<(typeof payloads)[S]>, value: z.infer<(typeof values)[S]>) => WholeLearnerResult) {
  return (payload: unknown, value: unknown): WholeLearnerResult => {
    const p = payloads[schema].safeParse(payload);
    const v = values[schema].safeParse(value);
    if (!p.success || !v.success) {
      if (schema.startsWith("HAR-") || schema.startsWith("MUSE-")) return { ...unscored(), detail: "response_incomplete" };
      return { status: "not_yet", detail: "response_incomplete_keep_work" };
    }
    return evaluate(p.data, v.data);
  };
}
const sortRule = (p: z.infer<typeof payloads["COMP-SORT@v1"]>, v: z.infer<typeof values["COMP-SORT@v1"]>) => result(
  complete(Object.keys(v.assignments), p.items.map(i => i.id)) && Object.values(v.assignments).every(bin => p.bins.some(b => b.id === bin)) &&
  p.acceptedMaps.some(map => Object.keys(map).length === p.items.length && p.items.every(item => map[item.id] === v.assignments[item.id])),
);

export const WHOLE_LEARNER_RULES = {
  "HAR-CHECK@v1": rule("HAR-CHECK@v1", unscored),
  "HAR-CALM@v1": rule("HAR-CALM@v1", unscored),
  "HAR-SCEN@v1": rule("HAR-SCEN@v1", (p, v) => ({ ...unscored(), pathValid: wholeLearnerPathValid(p, v.path) })),
  "HAR-GOAL@v1": rule("HAR-GOAL@v1", unscored),
  "COMP-ROUT@v1": rule("COMP-ROUT@v1", (p, v) => {
    if (p.mode === "checklist" || p.mode === "chunk") return unscored();
    const constraints = p.mustPrecede;
    return result(complete(v.order, p.steps.map(s => s.id)) &&
      ((!!constraints?.length && constraints.every(([a, b]) => v.order.includes(a) && v.order.includes(b) && v.order.indexOf(a) < v.order.indexOf(b))) ||
        (p.acceptedOrders ?? []).some(order => same(order, v.order)) || (!constraints?.length && !p.acceptedOrders?.length)));
  }),
  "COMP-TIME@v1": rule("COMP-TIME@v1", (p, v) => result(Object.keys(v.planned).every(id => p.blocks.some(b => b.id === id)) && Object.values(v.planned).reduce((a, b) => a + b, 0) <= p.available)),
  "COMP-PLAN@v1": rule("COMP-PLAN@v1", (p, v) => result(wholeLearnerAllocationValid(p, v.selectedIds))),
  "COMP-CHANGE@v1": rule("COMP-CHANGE@v1", (p, v) => result(v.selected.every(coin => p.denominations.includes(coin)) && v.selected.reduce((a, b) => a + b, 0) === p.paid - p.price)),
  "COMP-SAFE@v1": rule("COMP-SAFE@v1", (p, v) => result(wholeLearnerPathValid(p, v.path) && p.endNodes.includes(v.path[v.path.length - 1]) && p.acceptedEnds.includes(v.path[v.path.length - 1]))),
  "COMP-SORT@v1": rule("COMP-SORT@v1", sortRule),
  "VIG-MOVE@v1": rule("VIG-MOVE@v1", (_p, v) => v.stoppedForPain ? { status: "unscored", detail: "stop_now", stopped: true, nextAction: "rest_and_tell_trusted_adult" } : unscored()),
  "VIG-BODY@v1": rule("VIG-BODY@v1", (p, v) => result(p.regions.some(r => r.id === v.regionId) && p.acceptedRegionIds.includes(v.regionId))),
  "VIG-SORT@v1": rule("VIG-SORT@v1", sortRule),
  "VIG-PLAN@v1": rule("VIG-PLAN@v1", (p, v) => {
    if (p.mode === "plate") return result("selectedIds" in v && wholeLearnerAllocationValid(p, v.selectedIds));
    if (!("days" in v)) return result(false);
    const types = new Set(v.days.filter(d => d.intensity !== "rest").map(d => d.activityType));
    return result(v.days.length === p.days && v.days.filter(d => d.intensity === "rest").length >= p.minRestDays &&
      v.days.every((day, i) => (day.intensity === "rest" || (!!day.activityType && p.activityTypes.includes(day.activityType))) && !(day.intensity === "hard" && v.days[i - 1]?.intensity === "hard")) && types.size >= p.minActivityTypes);
  }),
  "VIG-FEEL@v1": rule("VIG-FEEL@v1", unscored),
  "VIG-LIT@v1": rule("VIG-LIT@v1", (p, v) => isWholeLearnerLiteracyAvailable(p) ? result(p.options.some(o => o.id === v.answerId) && p.acceptedAnswers.includes(v.answerId)) : { status: "unscored", detail: "district_approval_required", nextAction: "unavailable" }),
  "CAD-SORT@v1": rule("CAD-SORT@v1", sortRule),
  "CAD-STAFF@v1": rule("CAD-STAFF@v1", (p, v) => {
    const notes = v.measures.flatMap(m => m.notes);
    const valid = v.measures.length === p.measures && notes.every(n => p.pitches.includes(n.pitch)) &&
      v.measures.every(m => Math.abs(m.notes.reduce((sum, n) => sum + n.duration, 0) - p.meter[0] * 4 / p.meter[1]) < 1e-9);
    if (p.mode === "compose" && !p.constraints) return unscored();
    const c = p.constraints;
    return result(valid && (!c?.startOnTonic || notes[0]?.pitch === c.tonic) && (!c?.endOnTonic || notes[notes.length - 1]?.pitch === c.tonic) &&
      (!c?.range || notes.every(n => p.pitches.indexOf(n.pitch) >= c.range![0] && p.pitches.indexOf(n.pitch) <= c.range![1])));
  }),
  "CAD-CHORD@v1": rule("CAD-CHORD@v1", (p, v) => result(v.chords.length === p.bars && v.chords.every(c => p.chords.includes(c)) && (!p.endsOn || v.chords[v.chords.length - 1] === p.endsOn) && (!p.cadence || v.chords.some((c, i) => c === p.cadence![0] && v.chords[i + 1] === p.cadence![1])))),
  "CAD-LISTEN@v1": rule("CAD-LISTEN@v1", (p, v) => result(v.form.length === p.segments.length && p.acceptedForms.some(form => same(form, v.form)))),
  "MUSE-STUDIO@v1": rule("MUSE-STUDIO@v1", unscored),
  "MUSE-COLOR@v1": rule("MUSE-COLOR@v1", unscored),
  "MUSE-CRIT@v1": rule("MUSE-CRIT@v1", unscored),
} satisfies Record<WholeLearnerSchema, (payload: unknown, value: unknown) => WholeLearnerResult>;

export function evaluateWholeLearnerAnswer(schema: WholeLearnerSchema, payload: unknown, value: unknown): WholeLearnerResult {
  return WHOLE_LEARNER_RULES[schema](payload, value);
}
