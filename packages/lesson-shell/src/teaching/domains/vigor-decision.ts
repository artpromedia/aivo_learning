import { z } from "zod";
import { vigorModelSchemaForKind, type VigorSpec, type VigorModel, type VigorTask } from "./vigor-schema.js";
import { vigorChoicePosition } from "./vigor-copy.js";
import { decisionScene, decisionScenario, DECISION_SCENARIOS } from "./vigor-decision-scenes.js";

export const DECISION_FOCUSES = ["best_option", "key_cue", "missing_cue"] as const;
export { DECISION_SCENARIOS };
const cue = z.object({ id: z.string().min(1), text: z.string().min(1).max(160), type: z.enum(["hazard", "needs_adult", "feeling", "body_signal", "source_evidence", "source_selling", "condition", "ok"]), critical: z.boolean() }).strict();
const option = z.object({ id: z.string().min(1), label: z.string().min(1).max(80), handles: z.array(z.string()), involvesTrustedAdult: z.boolean(), addsRisk: z.boolean() }).strict();
const facts = z.object({ options: z.array(z.object({ id: z.string(), unmetCritical: z.array(z.string()), addsRisk: z.boolean() }).strict()), best: z.string(), criticalCount: z.number().int(), flaggedCueTexts: z.array(z.string()) }).strict();
const rawState = z.object({ title: z.string().min(1).max(80), setting: z.string().min(1).max(240), cues: z.array(cue).min(2).max(8), options: z.array(option).length(3), derived: facts }).strict();
export type DecisionState = z.infer<typeof rawState>;
export function deriveDecision(s: Omit<DecisionState, "derived">): DecisionState["derived"] {
  const critical = s.cues.filter(c => c.critical);
  const options = s.options.map(o => ({ id: o.id, unmetCritical: critical.filter(c => !o.handles.includes(c.id)).map(c => c.id), addsRisk: o.addsRisk }));
  const candidates = s.options.filter((o, i) => !options[i]!.unmetCritical.length && !o.addsRisk && (!critical.some(c => c.type === "needs_adult") || o.involvesTrustedAdult));
  if (candidates.length !== 1) throw new Error("A scene must have exactly one best option");
  return { options, best: candidates[0]!.id, criticalCount: critical.length, flaggedCueTexts: critical.map(c => c.text) };
}
export const decisionStateSchema = rawState.superRefine((s, ctx) => {
  const issue = (message: string) => ctx.addIssue({ code: "custom", message });
  if (new Set(s.cues.map(c => c.id)).size !== s.cues.length || new Set(s.options.map(o => o.id)).size !== s.options.length) issue("Ids must be unique");
  if (!s.cues.some(c => c.critical)) issue("A critical cue is required");
  if (s.options.some(o => new Set(o.handles).size !== o.handles.length || o.handles.some(id => !s.cues.some(c => c.id === id)))) issue("Handled cues must exist and be unique");
  try { deriveDecision(s); } catch { issue("A scene must have exactly one best option"); }
});
export function decisionAnswer(s: DecisionState, ask: string): string {
  const d = deriveDecision(s);
  if (ask === "best_option") return s.options.find(o => o.id === d.best)!.label;
  const type = s.cues.find(c => c.critical)!.type;
  const cues = ask === "key_cue" ? s.cues.filter(c => c.critical && c.type === type) : ask === "missing_cue" ? s.cues.filter(c => c.critical && !s.options[1]!.handles.includes(c.id)) : [];
  if (cues.length !== 1) throw new Error("The question must identify one cue");
  return cues[0]!.text;
}
export function decisionClaim(s: DecisionState, c: { type: string; params: Record<string, string | number> }): boolean {
  if (c.type === "option_is_best") {
    if (Object.keys(c.params).join() !== "option" || !s.options.some(o => o.id === c.params.option)) throw new Error("Unknown option");
    return deriveDecision(s).best === c.params.option;
  }
  if (Object.keys(c.params).length) throw new Error("Unexpected claim parameters");
  if (c.type === "no_adult_needed" && s.cues.some(cue => cue.type === "needs_adult")) return !s.cues.some(cue => cue.critical && cue.type === "needs_adult");
  if (c.type === "popularity_is_reliable" && s.cues.some(cue => cue.type === "source_selling")) return false;
  if (c.type === "feeling_is_wrong" && s.cues.some(cue => cue.type === "feeling")) return false;
  throw new Error("Claim does not fit scene");
}
export const decisionModelSchema = vigorModelSchemaForKind("decision_scene", { state: decisionStateSchema, asks: [...DECISION_FOCUSES], focuses: [...DECISION_FOCUSES], claims: ["option_is_best", "no_adult_needed", "popularity_is_reliable", "feeling_is_wrong"], derive: deriveDecision, answer: decisionAnswer, claim: decisionClaim, applyValid: () => true });
export function decisionFeedback(s: DecisionState, id: string): string {
  const o = s.options.find(o => o.id === id)!;
  const d = deriveDecision(s), missed = d.options.find(x => x.id === id)!.unmetCritical;
  const cueText = s.cues.find(c => missed.includes(c.id))?.text ?? d.flaggedCueTexts[0]!;
  return `${s.title}: “${cueText}” ${missed.length ? `We still need to ${decisionAnswer(s, "best_option").toLowerCase()}.` : o.addsRisk ? "This choice adds a risk instead of protecting that need." : "This needs a trusted adult, not a child handling it alone."}`;
}
export function generateDecisionModel(spec: VigorSpec, segment: string, variant = 0): VigorModel<DecisionState> {
  const record = decisionScenario(spec.scenario);
  if (!record || !DECISION_FOCUSES.includes(spec.focus as typeof DECISION_FOCUSES[number])) throw new Error("Unsupported decision spec");
  const a = decisionScene(spec.scenario, spec.gradeBand, variant), b = decisionScene(spec.scenario, spec.gradeBand, variant + 1), start = decisionScene(spec.scenario, spec.gradeBand, variant + 2);
  const key = (s: DecisionState) => s.cues.find(c => c.critical)!;
  const why = (s: DecisionState) => record.id === "kitchen" ? `“${key(s).text}” Hands and utensils can carry germs to food, so the hygiene routine matters even when food looks clean.` : `“${key(s).text}” So we need to ${decisionAnswer(s, "best_option").toLowerCase()}.`;
  const explain = (s: DecisionState) => `Notice this clue: “${key(s).text}” We can respond by choosing to ${decisionAnswer(s, "best_option").toLowerCase()}.`;
  const task = (s: DecisionState, id: string): VigorTask<DecisionState> => {
    const answer = decisionAnswer(s, spec.focus), correct = vigorChoicePosition(segment, id);
    const labels = spec.focus === "best_option" ? s.options.map(o => o.label) : s.cues.map(c => c.text);
    const choices = labels.filter(label => label !== answer).map((label, i) => ({
      label, misconception: spec.focus === "best_option" ? s.options.find(o => o.label === label)!.id : i ? "ignore_key_cue" : "notice_only_comfort",
      feedback: spec.focus === "best_option" ? decisionFeedback(s, s.options.find(o => o.label === label)!.id) : `${s.title}: the plan needs to respond to “${key(s).text}” instead of relying on a reassuring detail.`,
    }));
    choices.splice(correct, 0, { label: answer } as typeof choices[number]);
    const type = key(s).type;
    const prompt = spec.focus === "best_option" ? "Which plan responds to the important clue without adding a new risk?" : spec.focus === "missing_cue" ? `Consider “${s.options[1]!.label}”. What important clue does this plan leave out?` : type === "needs_adult" ? "Which clue tells us that a trusted adult needs to help?" : type === "source_selling" ? "Which clue gives us a reason to doubt the source?" : type === "feeling" ? "Which clue tells us how the character feels?" : type === "body_signal" ? "Which body clue needs attention before the plan continues?" : "Which clue matters most when deciding whether this plan can go ahead?";
    return { id, prompt, state: s, ask: spec.focus, choices, correct, hints: ["Read the scene and compare what each plan notices or leaves out."], right: explain(s) };
  };
  const type = key(a).type;
  const claim: { type: string; params: Record<string, string | number> } = type === "source_selling" ? { type: "popularity_is_reliable", params: {} } : type === "feeling" ? { type: "feeling_is_wrong", params: {} } : type === "needs_adult" ? { type: "no_adult_needed", params: {} } : { type: "option_is_best", params: { option: a.options[1]!.id } };
  const claimPrompt = type === "source_selling" ? "Mia says many likes make a health claim reliable, even without evidence. Is she right?" : type === "feeling" ? "Mia says a strong feeling means the character did something wrong. Is she right?" : type === "needs_adult" ? "Mia says the group can handle this without a trusted adult. Is she right?" : `Mia says, “${a.options[1]!.label}.” Would that plan take care of what matters here?`;
  const claimFeedback = type === "source_selling" ? `${a.title}: “${key(a).text}” Likes and selling stories do not check a claim; look for independent evidence.` : type === "feeling" ? `${a.title}: “${key(a).text}” A feeling is a cue for care or communication, not proof of wrongdoing. Offer support without blame.` : decisionFeedback(a, a.options[1]!.id);
  const model: VigorModel<DecisionState> = {
    kind: "decision_scene", family: record.family, focus: spec.focus, construct: record.construct,
    beats: [{ id: "notice", state: start, caption: explain(start) }, { id: "reason", state: a, caption: explain(a), why: why(a) }],
    guided: task(a, "guided"),
    misconception: { id: "claim", state: a, prompt: claimPrompt, claim, claimHolds: decisionClaim(a, claim), feedbackYes: claimFeedback, feedbackNo: claimFeedback, reteach: [{ id: "look", state: start, caption: explain(start) }, { id: "connect", state: a, caption: explain(a), why: why(a) }], fresh: task(b, "fresh") },
    apply: { prompt: "Choose how to plan for a fictional character. You can describe a next step or watch a worked plan; you never need to share a private experience.", options: [{ id: "describe", label: "Describe the character’s next step", mode: "describe", state: a }, { id: "watch", label: "Watch how a plan uses the clues", mode: "watch", state: b }], reflectionStems: ["The character’s plan should notice…", "A person who could help this character is…"] },
    access: { alternatives: ["Point, describe, use AAC, or watch a worked fictional scene."], stopNote: "You may pause or skip a sensitive scene and ask a trusted adult for support." },
    safety: ["These fictional choices teach awareness, not practical safety certification.", "Water, road, and height activities need responsible adult supervision. First aid practice needs qualified instruction; get an adult or emergency help in a real emergency."],
    evidence: { knowledge: "These questions check how a plan responds to safety, wellbeing, routine, or source clues.", performance: "Physical practice is optional and is not recorded as a skill check." },
    themes: [{ variant: "plain", label: "Fictional scenes", nouns: {} }],
  };
  return decisionModelSchema.parse(model);
}
