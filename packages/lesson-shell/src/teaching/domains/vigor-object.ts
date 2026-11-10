import { z } from "zod";
import { sameVigorCell, vigorLineCells } from "./vigor-grid.js";
import { vigorEqual, vigorModelSchemaForKind, type VigorSpec } from "./vigor-schema.js";
import { buildVigorStoryboard } from "./vigor-storyboard.js";

export const OBJECT_FOCUSES = ["landing", "target_change", "technique_cue"] as const;
export const OBJECT_SCENARIOS = ["feedback-cards", "kick-zone", "force-cards", "opposition-throw", "conditions", "correction-record", "transfer-games", "new-activity", "peer-cue", "receive-zone", "bounce-control", "travel-bounce", "overhand-target", "paddle-taps", "obstacle-control", "moving-receiver", "long-strike", "catch-height", "skill-link", "serve-line", "short-deep", "rally-zone", "open-zone", "intercept", "beanbag-target", "body-trap"] as const;
const force = z.enum(["soft", "medium", "strong"]), direction = z.enum(["left", "straight", "right"]);
const cell = z.object({ x: z.number().int().min(-2).max(10), y: z.number().int().min(0).max(10) }).strict();
const outcome = z.enum(["target", "short", "over", "left", "right", "obstacle"]);
const change = z.object({ id: z.string(), label: z.string().min(1).max(80), force, direction, clearObstacle: z.boolean() }).strict();
const facts = z.object({ path: z.array(cell), landing: cell, landingZone: z.string(), outcome, bounceCount: z.number().int().min(0), cue: z.string(), changes: z.array(z.object({ id: z.string(), outcome }).strict()), targetChange: z.string() }).strict();
const rawState = z.object({ title: z.string().min(1).max(80), diagram: z.enum(["side", "top"]), object: z.enum(["ball", "beanbag", "shuttle", "disc"]), sendType: z.enum(["roll", "toss", "throw", "kick", "strike", "bounce", "serve"]), aimPoint: cell, target: z.object({ label: z.string().min(1).max(50), center: cell }).strict(), releaseHeight: z.enum(["low", "middle", "high"]), force, direction, surface: z.enum(["smooth", "rough"]), obstacle: z.object({ cell, label: z.string().min(1).max(50) }).strict().optional(), changes: z.array(change).length(3), derived: facts }).strict();
export type ObjectState = z.infer<typeof rawState>;
const zoneLabels = { target: "Inside the target zone", short: "Short of the target", over: "Beyond the target", left: "Left of the target", right: "Right of the target", obstacle: "At the obstacle" } as const;
function objectFlight(s: Omit<ObjectState, "derived" | "changes">) {
  const height = ["roll", "kick", "bounce"].includes(s.sendType) ? 0 : { low: 0, middle: 1, high: 2 }[s.releaseHeight];
  const drag = ["roll", "kick"].includes(s.sendType) && s.surface === "rough" ? 1 : 0;
  const end = { x: s.aimPoint.x + { left: -2, straight: 0, right: 2 }[s.direction], y: { soft: 2, medium: 4, strong: 6 }[s.force] + height - drag };
  const path = vigorLineCells({ x: 4, y: 0 }, end), hit = s.obstacle ? path.findIndex(c => sameVigorCell(c, s.obstacle!.cell)) : -1;
  const landing = hit >= 0 ? path[hit]! : end;
  const result: z.infer<typeof outcome> = hit >= 0 ? "obstacle" : landing.x < s.target.center.x ? "left" : landing.x > s.target.center.x ? "right" : landing.y < s.target.center.y ? "short" : landing.y > s.target.center.y ? "over" : "target";
  return { path: hit >= 0 ? path.slice(0, hit + 1) : path, landing, outcome: result, landingZone: zoneLabels[result], bounceCount: s.sendType === "bounce" ? Math.floor(landing.y / 2) : 0 };
}
export function deriveObject(s: Omit<ObjectState, "derived">): ObjectState["derived"] {
  const flight = objectFlight(s);
  const changes = s.changes.map(c => ({ id: c.id, outcome: objectFlight({ ...s, force: c.force, direction: c.direction, obstacle: c.clearObstacle ? undefined : s.obstacle }).outcome }));
  const reaching = changes.filter(c => c.outcome === "target");
  if (reaching.length !== 1) throw new Error("A unique target-reaching change is required");
  const cue = flight.outcome === "left" || flight.outcome === "right" ? "Step and face toward the target" : flight.outcome === "short" ? "Follow through toward the target" : flight.outcome === "obstacle" ? "Check that the target lane is clear" : flight.outcome === "over" ? "Keep eyes on the target and choose less force" : "Keep the aim and follow-through toward the target";
  return { ...flight, cue, changes, targetChange: reaching[0]!.id };
}
export const objectStateSchema = rawState.superRefine((s, ctx) => {
  const issue = (message: string) => ctx.addIssue({ code: "custom", message });
  if (new Set(s.changes.map(c => c.id)).size !== 3 || new Set(s.changes.map(c => c.label)).size !== 3) issue("Changes must be distinct");
  try { if (!vigorEqual(s.derived, deriveObject(s))) issue("Trajectory facts must match engine"); } catch { issue("Invalid trajectory changes"); }
});
export function objectAnswer(s: ObjectState, focus: string): string {
  const d = deriveObject(s);
  if (focus === "landing") return d.landingZone;
  if (focus === "target_change") return s.changes.find(c => c.id === d.targetChange)!.label;
  if (focus === "technique_cue") return d.cue;
  throw new Error("Unknown trajectory question");
}
export const objectClaim = (s: ObjectState, c: { type: string; params: Record<string, string | number> }): boolean => {
  if (Object.keys(c.params).join() !== "answer") throw new Error("Invalid claim parameters");
  return objectAnswer(s, c.type) === c.params.answer;
};
export const objectModelSchema = vigorModelSchemaForKind("object_trajectory", { state: objectStateSchema, asks: [...OBJECT_FOCUSES], focuses: [...OBJECT_FOCUSES], claims: [...OBJECT_FOCUSES], derive: deriveObject, answer: objectAnswer, claim: objectClaim, applyValid: () => true });
export function objectScene(scenario: string, variant: number): ObjectState {
  if (!OBJECT_SCENARIOS.includes(scenario as typeof OBJECT_SCENARIOS[number])) throw new Error("Unknown trajectory scenario");
  const titles: Record<string, string> = { "feedback-cards": "Changing a send after a cue", "kick-zone": "Still-ball kick diagram", "force-cards": "Soft and firm sends", "opposition-throw": "Step-and-throw picture", conditions: "Rough-surface adjustment", "correction-record": "Two-practice correction cards", "transfer-games": "A send cue in two games", "new-activity": "Learning a new send pattern", "peer-cue": "A peer's three cue cards", "receive-zone": "Receiving a soft pass", "bounce-control": "Near-spot bounce control", "travel-bounce": "Moving bounce corridor", "overhand-target": "Overhand follow-through", "paddle-taps": "Upward paddle placement", "obstacle-control": "Object-control obstacle lane", "moving-receiver": "A receiver's next meeting zone", "long-strike": "Long-paddle target zone", "catch-height": "Pass height and meeting zone", "skill-link": "Dribble-to-pass picture sequence", "serve-line": "A serve into a court zone", "short-deep": "Short and deep placement", "rally-zone": "A playable rally target", "open-zone": "An open shot zone", intercept: "Predicting a meeting point", "beanbag-target": "Beanbag target picture", "body-trap": "Ball-to-tray meeting zone" };
  const i = ((variant % 3) + 3) % 3;
  const sendType: ObjectState["sendType"] = scenario.includes("bounce") || scenario === "skill-link" ? "bounce" : scenario === "kick-zone" ? "kick" : scenario === "body-trap" || scenario === "conditions" ? "roll" : scenario === "serve-line" ? "serve" : ["paddle-taps", "long-strike", "short-deep", "rally-zone", "open-zone"].includes(scenario) ? "strike" : scenario === "beanbag-target" || scenario === "receive-zone" ? "toss" : "throw";
  const releaseHeight = ["roll", "kick", "bounce"].includes(sendType) ? "low" as const : (["low", "middle", "high"] as const)[i]!;
  const height = ["roll", "kick", "bounce"].includes(sendType) ? 0 : i;
  const surface = scenario === "conditions" ? "rough" as const : "smooth" as const;
  const target = { label: ["Near meeting zone", "Center meeting zone", "Far meeting zone"][i]!, center: { x: 4, y: 4 + height - (["roll", "kick"].includes(sendType) && surface === "rough" ? 1 : 0) } };
  const currentForce = (["soft", "medium", "strong"] as const)[i]!, currentDirection = i === 1 ? "left" as const : "straight" as const;
  const obstacle = scenario === "obstacle-control" ? { cell: { x: 4, y: 3 }, label: "Cone in the lane" } : undefined;
  const changes = [{ id: "match_target", label: i === 1 ? "Plan a clear lane with a straight aim" : `Plan medium force instead of ${currentForce} force in a clear lane`, force: "medium" as const, direction: "straight" as const, clearObstacle: true }, { id: "harder_is_better", label: "Use strong force without checking the lane", force: "strong" as const, direction: currentDirection, clearObstacle: false }, { id: "face_away", label: "Aim across the body and send farther left", force: currentForce, direction: "left" as const, clearObstacle: false }];
  const raw = { title: titles[scenario]!, diagram: "top" as const, object: scenario === "beanbag-target" ? "beanbag" as const : scenario === "serve-line" ? "shuttle" as const : scenario === "open-zone" ? "disc" as const : "ball" as const, sendType, aimPoint: target.center, target, releaseHeight, force: currentForce, direction: currentDirection, surface, obstacle, changes };
  return { ...raw, derived: deriveObject(raw) };
}
export function objectChoices(s: ObjectState, focus: string) {
  const d = deriveObject(s), answer = objectAnswer(s, focus);
  const wrong = focus === "target_change" ? s.changes.filter(c => c.id !== d.targetChange).map(c => ({ label: c.label, misconception: c.id, feedback: `${s.title}: ${c.id === "harder_is_better" ? "More force does not fix a sideways aim or a blocked lane, and can carry the object past the zone." : "Facing and aiming away sends the object off the target line; extra effort cannot correct that direction."} This change ends ${zoneLabels[d.changes.find(x => x.id === c.id)!.outcome].toLowerCase()}.` })) : focus === "technique_cue" ? [{ label: "Use the strongest send every time", misconception: "harder_is_better", feedback: `${s.title}: Stronger is not always closer. The mark is ${d.landingZone.toLowerCase()}, so use the cue for that miss: ${d.cue.toLowerCase()}.` }, { label: "Ignore where the follow-through points", misconception: "follow_through_irrelevant", feedback: `${s.title}: Follow-through helps describe where the send is directed. Ignoring it leaves the ${s.direction} direction unchecked; the mark is ${d.landingZone.toLowerCase()}.` }] : [{ label: d.outcome === "target" ? "Left of the target" : "Inside the target zone", misconception: "aim_guarantees_landing", feedback: `${s.title}: An aim mark alone does not guarantee arrival. The ${s.force} force and ${s.direction} direction put the mark ${d.landingZone.toLowerCase()}.` }, { label: d.outcome === "short" ? "Beyond the target" : "Short of the target", misconception: "force_without_direction", feedback: `${s.title}: Read both range and sideways position. The landing is at column ${d.landing.x + 1}, row ${d.landing.y + 1}, compared with the zone at column ${s.target.center.x + 1}, row ${s.target.center.y + 1}.` }];
  return [{ label: answer }, ...wrong];
}
export function generateObjectModel(spec: VigorSpec, segment: string, variant = 0) {
  if (!OBJECT_FOCUSES.includes(spec.focus as typeof OBJECT_FOCUSES[number])) throw new Error("Unknown trajectory focus");
  return objectModelSchema.parse(buildVigorStoryboard(spec, segment, variant, {
    kind: "object_trajectory", family: "pe_object_control", construct: "Read a simplified object-path diagram. Real sends depend on more factors; this model is not a technique or safety certification.", scene: objectScene, answer: objectAnswer, choices: objectChoices,
    prompt: (s, f) => f === "landing" ? `Where does the ${s.object}'s mark end compared with the target in this simplified diagram?` : f === "target_change" ? "Which pictured change gets the object to the target in this simplified model?" : "Which cue addresses the miss shown by the landing mark?",
    hints: (s, f) => [`On ${s.title}, find the start, aim mark, and ${s.target.label.toLowerCase()}.`, `Trace the ${s.direction} arrow and compare its end with the target's row and column.`, f === "target_change" ? `Change one pictured plan at a time. Check both the ${s.force} force and the direction, not just how hard the send is.` : f === "technique_cue" ? "Decide whether the miss is about range, sideways aim, or a blocked lane before choosing a cue." : `Follow the pictured ${s.force} send and check whether a cone stops the path before it reaches its end.`],
    explain: s => `${s.title}: the simplified path ends ${deriveObject(s).landingZone.toLowerCase()}. ${spec.focus === "target_change" ? `The target-reaching edit is: ${objectAnswer(s, spec.focus)}.` : spec.focus === "technique_cue" ? `Match this miss with the cue: ${deriveObject(s).cue}.` : s.sendType === "bounce" ? `This path shows ${deriveObject(s).bounceCount} bounces.` : `The ${s.force} force and ${s.direction} direction explain the mark, not an actual send guarantee.`}`,
    why: s => `The target is at column ${s.target.center.x + 1}, row ${s.target.center.y + 1}. Compare that spot with the path's end before changing force or aim; harder is not always better.`,
    apply: "Plan a send on paper or watch a worked diagram. You can describe a seated or wheeled version using a marker; no throwing, catching, striking, or handling equipment is required.", knowledge: "These questions check simplified landing predictions, target-reaching changes, and cues matched to a pictured miss.", safety: "Use diagrams or soft markers instead of real sends. Any optional physical practice needs clear space, suitable soft equipment, and responsible adult guidance; stop if uncomfortable.",
  }));
}
