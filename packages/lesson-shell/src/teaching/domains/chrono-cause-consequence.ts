import { z } from "zod";
import { chronoDisplaySchema, chronoTaskPresentationSchema } from "./chrono-display-schema.js";
import { presentChronoModel } from "./chrono-presentation.js";

const text = z.string().trim().min(1).max(1200);
export const chronoCauseStateSchema = z.object({
  display: chronoDisplaySchema.optional(),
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
    events: state.events.map((event) => ({ ...event, ...(state.view !== "events" ? { roleLabel: roles[event.role] } : {}) })),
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
  presentation: chronoTaskPresentationSchema.optional(),
  id: z.string().min(1), action: z.enum(["classify-connection", "choose-cause", "trace-effect", "choose-condition"]), prompt: text, state: chronoCauseStateSchema,
  linkIndex: z.number().int().min(0), hints: z.tuple([text, text]),
}).strict().superRefine((entry, ctx) => {
  if (entry.state.view !== "events" || entry.state.focusLink !== undefined) ctx.addIssue({ code: "custom", message: "Choice states must not show link conclusions or focus" });
  if (!entry.state.links[entry.linkIndex]) ctx.addIssue({ code: "custom", message: "Task link must exist" });
});
export type ChronoCauseTask = z.infer<typeof task>;
export function chronoCauseTaskChoices(task: ChronoCauseTask): { id: string; label: string }[] {
  return task.action === "classify-connection"
    ? [{ id: "contributes", label: "An explained contribution" }, { id: "sequence-only", label: "Time order only; contribution not established" }]
    : task.state.events.map(({ id, label }) => ({ id, label }));
}
export function chronoCauseTaskFeedback(task: ChronoCauseTask, choice: string) {
  if (task.action === "classify-connection") {
    if (choice !== "contributes" && choice !== "sequence-only") return { accepted: false, explanation: "Choose one of the two connection descriptions." };
    return chronoCauseFeedback(task.state, task.linkIndex, choice);
  }
  const link = task.state.links[task.linkIndex]!;
  const event = task.state.events.find((entry) => entry.id === choice);
  if (!event) return { accepted: false, explanation: "Choose one of the events in this account." };
  if (task.action === "choose-condition") {
    const conditions = task.state.events.filter((entry) => entry.role === "condition");
    return { accepted: event.role === "condition", explanation: `The account treats ${conditions.map((entry) => `“${entry.label}” (${entry.date})`).join(" and ")} as earlier conditions. A condition shapes choices; it is different from an immediate trigger or the outcome being explained. ${link.evidence}` };
  }
  const matches = task.state.links.filter((entry) => entry.relation === "contributes" && (task.action === "choose-cause" ? entry.to === link.to : entry.from === link.from));
  const ids = matches.map((entry) => task.action === "choose-cause" ? entry.from : entry.to);
  return { accepted: ids.includes(choice), explanation: matches.map((entry) => chronoCauseFeedback(task.state, task.state.links.indexOf(entry), "contributes").explanation).join(" ") };
}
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
export interface ChronoCauseExample { construct: string; demo: ChronoCauseState; guided: ChronoCauseState; fresh: ChronoCauseState; guidedLink: number; freshLink: number; guidedAction?: ChronoCauseTask["action"]; freshAction?: ChronoCauseTask["action"]; languageStyle?: "early" | "standard" }

export function generateChronoCauseModel(example: ChronoCauseExample): ChronoCauseModel {
  const demo = chronoCauseStateSchema.parse(example.demo);
  const causalIndex = demo.links.findIndex((link) => link.relation === "contributes");
  const sequenceIndex = demo.links.findIndex((link) => link.relation === "sequence-only");
  if (causalIndex < 0 || sequenceIndex < 0) throw new Error("Cause models need both a causal link and a sequence-only contrast");
  const taskFor = (id: string, state: ChronoCauseState, linkIndex: number, action: ChronoCauseTask["action"] = "classify-connection") => ({
    id, action, prompt: example.languageStyle === "early" ? `In “${example.construct}”, ${action === "trace-effect" ? `what happened because of “${state.events.find((event) => event.id === state.links[linkIndex]!.from)!.label}”?` : `what helped “${state.events.find((event) => event.id === state.links[linkIndex]!.to)!.label}” happen?`} Look for the story's reason, not just what came first.`
      : action === "choose-cause" ? `In “${example.construct}”, which event has an explained contribution to “${state.events.find((event) => event.id === state.links[linkIndex]!.to)!.label}”? Use a reason in the account, not just an earlier date.`
      : action === "trace-effect" ? `Continue the chain for “${example.construct}”: what change does “${state.events.find((event) => event.id === state.links[linkIndex]!.from)!.label}” help bring about? Check the explanatory link.`
      : action === "choose-condition" ? `For “${example.construct}”, which earlier condition shaped the choices around “${state.events.find((event) => event.id === state.links[linkIndex]!.to)!.label}”, rather than being just the immediate trigger or the outcome?`
      : `For “${example.construct}”, examine “${state.events.find((event) => event.id === state.links[linkIndex]!.from)!.label}” and “${state.events.find((event) => event.id === state.links[linkIndex]!.to)!.label}”. Does the account explain a contribution, or only their time order?`,
    state: { ...state, view: "events", focusLink: undefined }, linkIndex,
    hints: ["Read what changed between the two events.", "What did the first event change that helped the next event happen?"] as [string, string],
  });
  const causal = chronoCauseFeedback(demo, causalIndex, "contributes").explanation;
  const contrast = chronoCauseFeedback(demo, sequenceIndex, "sequence-only").explanation;
  const sequence = demo.links[sequenceIndex]!;
  const from = demo.events.find((event) => event.id === sequence.from)!.label;
  const to = demo.events.find((event) => event.id === sequence.to)!.label;
  return presentChronoModel(chronoCauseModelSchema.parse({
    kind: "chrono-cause-consequence", construct: example.construct,
    beats: [
      { id: "context", caption: demo.context, state: { ...demo, view: "events" } },
      { id: "mechanism", caption: causal, why: "A reason needs a clue showing how a situation or decision changed what happened. A date only tells when.", state: { ...demo, view: "connections", focusLink: causalIndex } },
      { id: "limit", caption: contrast, why: "Several causes can interact. A contributing cause is not a claim that one event made the outcome inevitable.", state: { ...demo, view: "limits", focusLink: sequenceIndex } },
    ],
    guided: taskFor("guided", example.guided, example.guidedLink, example.guidedAction),
    misconception: {
      name: "before-means-because", claim: `Someone says: “‘${from}’ came first, so it must have caused ‘${to}’.” Is that right?`,
      explanation: contrast,
      reteach: [{ id: "test-mechanism", caption: contrast, why: "Keep the order of events, but leave the causal connection unproved until evidence shows a mechanism.", state: { ...demo, view: "limits", focusLink: sequenceIndex } }],
    },
    fresh: taskFor("fresh", example.fresh, example.freshLink, example.freshAction),
  }));
}
