import { z } from "zod";
import { chronoDisplaySchema, chronoTaskPresentationSchema } from "./chrono-display-schema.js";

const text = z.string().trim().min(1).max(1600);
const tactics = z.enum(["urgency", "popularity", "guaranteed-return", "credential-request", "checkable-detail"]);
export const chronoClaimStateSchema = z.object({
  display: chronoDisplaySchema.optional(),
  title: text, context: text,
  records: z.array(z.object({ id: z.string().min(1), sender: text, date: text, original: text, citation: text,
    role: z.enum(["campaign", "advocacy", "reporting", "seller", "unverified"]), tactics: z.array(tactics).min(1),
  }).strict()).min(1).max(5),
  target: z.string().min(1), action: z.enum(["identify-tactic", "identify-role", "choose-verification"]),
  view: z.enum(["messages", "analysis"]),
}).strict().superRefine((state, ctx) => {
  if (new Set(state.records.map((record) => record.id)).size !== state.records.length) ctx.addIssue({ code: "custom", message: "Message IDs must be unique" });
  if (!state.records.some((record) => record.id === state.target)) ctx.addIssue({ code: "custom", message: "The target message must exist" });
  if (state.records.some((record) => !/made-up|composed/i.test(record.citation))) ctx.addIssue({ code: "custom", message: "Practice messages must be labelled as composed" });
});
export type ChronoClaimState = z.infer<typeof chronoClaimStateSchema>;
const tacticLabels = { urgency: "Pressure to act quickly", popularity: "A claim that everyone has one", "guaranteed-return": "A promise of returns without risk", "credential-request": "A request for private account details", "checkable-detail": "A factual detail that can be checked" };
const roleLabels = { campaign: "A candidate's campaign message", advocacy: "An organisation arguing for a position", reporting: "A report describing events", seller: "A seller's advertisement", unverified: "A sender whose identity has not been verified" };
export function chronoClaimFacts(input: ChronoClaimState) {
  const state = chronoClaimStateSchema.parse(input);
  return { title: state.title, context: state.context, records: state.records.map((record) => ({
    id: record.id, sender: record.sender, date: record.date, original: record.original, citation: record.citation,
    ...(state.view === "analysis" ? { roleLabel: roleLabels[record.role], tacticLabels: record.tactics.map((tactic) => tacticLabels[tactic]) } : {}),
  })) };
}
export function chronoClaimChoices(state: ChronoClaimState): { id: string; label: string }[] {
  if (state.action === "identify-tactic") return Object.entries(tacticLabels).map(([id, label]) => ({ id, label }));
  if (state.action === "identify-role") return Object.entries(roleLabels).map(([id, label]) => ({ id, label }));
  return [
    { id: "independent-channel", label: "Pause and verify through a known official channel, not the message's link" },
    { id: "reply", label: "Reply with the requested private details so the sender can confirm them" },
    { id: "forward", label: "Forward the message as true because it sounds urgent" },
  ];
}
export function chronoClaimFeedback(input: ChronoClaimState, choice: string) {
  const state = chronoClaimStateSchema.parse(input);
  if (!chronoClaimChoices(state).some((entry) => entry.id === choice)) return { accepted: false, explanation: "Choose one of the message-checking options." };
  const record = state.records.find((entry) => entry.id === state.target)!;
  const accepted = state.action === "identify-role" ? choice === record.role : state.action === "identify-tactic" ? record.tactics.some((entry) => entry === choice) : choice === "independent-channel";
  return { accepted, explanation: state.action === "identify-role"
    ? `“${record.sender}” is identified in this composed record as ${roleLabels[record.role].toLowerCase()}. Its message says “${record.original}” Source position helps explain its purpose, but does not by itself establish whether a claim is true.`
    : state.action === "identify-tactic"
      ? `The words “${record.original}” include ${record.tactics.map((tactic) => tacticLabels[tactic].toLowerCase()).join(" and ")}. ${record.role === "unverified" ? "Urgency and a request for private details do not verify this sender's identity; pause and use an independent official contact route." : "Separate those features: pressure or popularity is not evidence that an advertised claim is accurate."}`
      : `“${record.original}” is not proof of the sender's identity. Stop before sending money or private details. Use a known official website or contact route independently; do not use the supplied link or assume a familiar logo verifies it.` };
}
const beat = z.object({ id: z.string().min(1), caption: text, why: text.optional(), state: chronoClaimStateSchema }).strict();
const task = z.object({ presentation: chronoTaskPresentationSchema.optional(), id: z.string().min(1), action: z.enum(["identify-tactic", "identify-role", "choose-verification"]), prompt: text, state: chronoClaimStateSchema, hints: z.tuple([text, text]) }).strict().superRefine((entry, ctx) => {
  if (entry.state.view !== "messages" || entry.action !== entry.state.action) ctx.addIssue({ code: "custom", message: "A task must hide the analysis and match its question" });
});
export const chronoClaimModelSchema = z.object({
  kind: z.literal("chrono-claim-check"), construct: text, beats: z.array(beat).min(2).max(6), guided: task, fresh: task,
  misconception: z.object({ name: z.literal("appearance-is-verification"), claim: text, explanation: text, reteach: z.array(beat).min(1).max(3) }).strict(),
}).strict().superRefine((model, ctx) => {
  if (!model.beats.some((entry) => entry.why)) ctx.addIssue({ code: "custom", message: "A model beat needs an explanation" });
  const originals = new Set(model.beats.flatMap((entry) => entry.state.records.map((record) => record.original)));
  if (model.fresh.state.records.some((record) => originals.has(record.original))) ctx.addIssue({ code: "custom", message: "Fresh messages must use different content" });
});
export type ChronoClaimModel = z.infer<typeof chronoClaimModelSchema>;
export interface ChronoClaimExample { construct: string; point: string; demo: ChronoClaimState; guided: ChronoClaimState; fresh: ChronoClaimState }
export function generateChronoClaimModel(example: ChronoClaimExample): ChronoClaimModel {
  const demo = chronoClaimStateSchema.parse(example.demo);
  const record = demo.records.find((entry) => entry.id === demo.target)!;
  const option = chronoClaimChoices(demo).find((entry) => chronoClaimFeedback(demo, entry.id).accepted)!;
  const explanation = chronoClaimFeedback(demo, option.id).explanation;
  const taskFor = (id: string, state: ChronoClaimState) => ({
    id, action: state.action, state: { ...state, view: "messages" },
    prompt: state.action === "identify-role" ? `For “${state.title}”, which kind of sender made the targeted message? Use the named sender and its connection to the issue, not whether you agree.`
      : state.action === "identify-tactic" ? `In “${state.title}”, which persuasion feature can you point to in the actual words? Separate a checkable product detail from a reason to hurry or fit in.`
      : `For “${state.title}”, what is the safe next step before trusting the sender or sharing private information?`,
    hints: ["Read the original message and who sent it.", "A familiar appearance, popularity claim or deadline is not independent verification."] as [string, string],
  });
  return chronoClaimModelSchema.parse({
    kind: "chrono-claim-check", construct: example.construct,
    beats: [{ id: "inspect", caption: `${demo.context} Inspect the unchanged message from ${record.sender}.`, state: { ...demo, view: "messages" } },
      { id: "check", caption: explanation, why: example.point, state: { ...demo, view: "analysis" } }],
    guided: taskFor("guided", example.guided), fresh: taskFor("fresh", example.fresh),
    misconception: { name: "appearance-is-verification", claim: `Someone says: “Because the message from ${record.sender} sounds confident, its claims are already verified.” Is that right?`,
      explanation, reteach: [{ id: "check-evidence", caption: explanation, why: "Identify the claim, the source's role and the independent evidence needed before forwarding or acting.", state: { ...demo, view: "analysis" } }] },
  });
}
