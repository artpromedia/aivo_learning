import { z } from "zod";

const text = z.string().trim().min(1).max(1200);
export const chronoCauseStateSchema = z.object({
  title: text, context: text,
  events: z.array(z.object({ id: z.string().min(1), label: text, date: text, role: z.enum(["condition", "trigger", "outcome", "consequence", "comparison"]) }).strict()).min(3).max(12),
  links: z.array(z.object({
    from: z.string().min(1), to: z.string().min(1),
    relation: z.enum(["contributes", "sequence-only"]), mechanism: text.optional(), evidence: text,
    horizon: z.enum(["immediate", "longer-term"]),
  }).strict()).min(2).max(16),
  view: z.enum(["events", "connections", "limits"]), focusLink: z.number().int().min(0).optional(),
}).strict().superRefine((state, ctx) => {
  const ids = new Set(state.events.map((event) => event.id));
  if (ids.size !== state.events.length) ctx.addIssue({ code: "custom", message: "Event IDs must be unique" });
  for (const link of state.links) {
    if (!ids.has(link.from) || !ids.has(link.to) || link.from === link.to) ctx.addIssue({ code: "custom", message: "Links must join two existing, different events" });
    if (link.relation === "contributes" && !link.mechanism) ctx.addIssue({ code: "custom", message: "Causal links need an explanatory mechanism" });
    if (link.relation === "sequence-only" && link.mechanism) ctx.addIssue({ code: "custom", message: "Sequence-only links must not invent a mechanism" });
  }
  if (state.focusLink !== undefined && !state.links[state.focusLink]) ctx.addIssue({ code: "custom", message: "Focus link must exist" });
});
export type ChronoCauseState = z.infer<typeof chronoCauseStateSchema>;

export function chronoCauseFacts(input: ChronoCauseState) {
  const state = chronoCauseStateSchema.parse(input);
  const roles = { condition: "Earlier situation", trigger: "What set it off", outcome: "What happened", consequence: "What followed", comparison: "Another event to compare" };
  return {
    title: state.title, context: state.context,
    events: state.events.map((event) => ({ ...event, roleLabel: roles[event.role] })),
    links: state.links.map((link, index) => ({
      from: state.events.find((event) => event.id === link.from)!.label,
      to: state.events.find((event) => event.id === link.to)!.label,
      evidence: link.evidence,
      ...(state.view !== "events" ? {
        relationLabel: link.relation === "contributes" ? "Helped bring about" : "Came earlier; cause not established",
        mechanism: link.mechanism ?? "No clue here shows how one event led to the other.",
        horizonLabel: link.horizon === "immediate" ? "Immediate effect" : "Longer-term effect",
      } : {}),
      focused: state.focusLink === index,
    })),
  };
}

export function chronoCauseFeedback(input: ChronoCauseState, linkIndex: number, claim: "contributes" | "sequence-only") {
  const state = chronoCauseStateSchema.parse(input);
  const link = state.links[linkIndex];
  if (!link) return { accepted: false, explanation: "Choose one of the connections shown." };
  const from = state.events.find((event) => event.id === link.from)!;
  const to = state.events.find((event) => event.id === link.to)!;
  return {
    accepted: link.relation === claim,
    explanation: link.relation === "contributes"
      ? `“${from.label}” helped bring about “${to.label}”: ${link.mechanism} Evidence: ${link.evidence}`
      : `The record puts “${from.label}” before “${to.label}”, but gives no clue showing how one led to the other. Earlier does not mean caused. Evidence: ${link.evidence}`,
  };
}

const task = z.object({
  id: z.string().min(1), action: z.literal("classify-connection"), prompt: text, state: chronoCauseStateSchema,
  linkIndex: z.number().int().min(0), hints: z.tuple([text, text]),
}).strict().superRefine((entry, ctx) => {
  if (entry.state.view !== "events" || entry.state.focusLink !== undefined) ctx.addIssue({ code: "custom", message: "Choice states must not show link conclusions or focus" });
  if (!entry.state.links[entry.linkIndex]) ctx.addIssue({ code: "custom", message: "Task link must exist" });
});
const beat = z.object({ id: z.string().min(1), caption: text, why: text.optional(), state: chronoCauseStateSchema }).strict();
export const chronoCauseModelSchema = z.object({
  kind: z.literal("chrono-cause-consequence"), construct: text,
  beats: z.array(beat).min(2).max(8), guided: task,
  misconception: z.object({ name: z.literal("before-means-because"), claim: text, explanation: text, reteach: z.array(beat).min(1).max(4) }).strict(),
  fresh: task,
}).strict().superRefine((model, ctx) => {
  if (!model.beats.some((entry) => entry.why)) ctx.addIssue({ code: "custom", message: "A key beat needs a reason" });
  const labels = new Set(model.beats.flatMap((entry) => entry.state.events.map((event) => event.label)));
  if (model.fresh.state.events.some((event) => labels.has(event.label))) ctx.addIssue({ code: "custom", message: "Fresh events must differ from model events" });
});
export type ChronoCauseModel = z.infer<typeof chronoCauseModelSchema>;
export interface ChronoCauseExample { construct: string; demo: ChronoCauseState; guided: ChronoCauseState; fresh: ChronoCauseState; guidedLink: number; freshLink: number }

export function generateChronoCauseModel(example: ChronoCauseExample): ChronoCauseModel {
  const demo = chronoCauseStateSchema.parse(example.demo);
  const causalIndex = demo.links.findIndex((link) => link.relation === "contributes");
  const sequenceIndex = demo.links.findIndex((link) => link.relation === "sequence-only");
  if (causalIndex < 0 || sequenceIndex < 0) throw new Error("Cause models need both a causal link and a sequence-only contrast");
  const taskFor = (id: string, state: ChronoCauseState, linkIndex: number) => ({
    id, action: "classify-connection", prompt: "Do the clues show how the first event helped bring about the second, or just that it happened earlier?",
    state: { ...state, view: "events", focusLink: undefined }, linkIndex,
    hints: ["Read what changed between the two events.", "What did the first event change that helped the next event happen?"] as [string, string],
  });
  const causal = chronoCauseFeedback(demo, causalIndex, "contributes").explanation;
  const contrast = chronoCauseFeedback(demo, sequenceIndex, "sequence-only").explanation;
  const sequence = demo.links[sequenceIndex]!;
  const from = demo.events.find((event) => event.id === sequence.from)!.label;
  const to = demo.events.find((event) => event.id === sequence.to)!.label;
  return chronoCauseModelSchema.parse({
    kind: "chrono-cause-consequence", construct: example.construct,
    beats: [
      { id: "context", caption: demo.context, state: { ...demo, view: "events" } },
      { id: "mechanism", caption: causal, why: "A reason needs a clue showing how a situation or decision changed what happened. A date only tells when.", state: { ...demo, view: "connections", focusLink: causalIndex } },
      { id: "limit", caption: contrast, why: "Several causes can interact. A contributing cause is not a claim that one event made the outcome inevitable.", state: { ...demo, view: "limits", focusLink: sequenceIndex } },
    ],
    guided: taskFor("guided", example.guided, example.guidedLink),
    misconception: {
      name: "before-means-because", claim: `“${from}” came first, so it must have caused “${to}”.`,
      explanation: contrast,
      reteach: [{ id: "test-mechanism", caption: contrast, why: "Keep the order of events, but leave the causal connection unproved until evidence shows a mechanism.", state: { ...demo, view: "limits", focusLink: sequenceIndex } }],
    },
    fresh: taskFor("fresh", example.fresh, example.freshLink),
  });
}
