import { z } from "zod";
import { chronoDisplaySchema, chronoTaskPresentationSchema } from "./chrono-display-schema.js";

const text = z.string().trim().min(1).max(1200);
export const chronoSourceSchema = z.object({
  id: z.string().min(1).max(50), title: text, author: text, date: text, audience: text,
  original: text, supportedReading: text.optional(),
  provenance: z.enum(["composed", "public-domain"]), citation: text,
}).strict().superRefine((source, ctx) => {
  if (source.provenance === "composed" && !/made-up|composed/i.test(source.citation)) ctx.addIssue({ code: "custom", message: "Composed sources must be labelled" });
});
export const chronoSourceStateSchema = z.object({
  display: chronoDisplaySchema.optional(),
  interestBridge: z.string().trim().min(1).max(1200).optional(),
  title: text, question: text, sources: z.array(chronoSourceSchema).min(1).max(6),
  detail: z.object({ sourceId: z.string().min(1), quote: text }).strict(),
  interpretation: text, unknown: text,
  view: z.enum(["source", "evidence", "interpretation", "limits"]),
}).strict().superRefine((state, ctx) => {
  if (new Set(state.sources.map((source) => source.id)).size !== state.sources.length) ctx.addIssue({ code: "custom", message: "Source IDs must be unique" });
  const source = state.sources.find((source) => source.id === state.detail.sourceId);
  if (!source || !source.original.includes(state.detail.quote)) ctx.addIssue({ code: "custom", message: "Evidence must be an exact excerpt from the original" });
  if (new Set([state.detail.quote, state.interpretation, state.unknown]).size !== 3) ctx.addIssue({ code: "custom", message: "Evidence, interpretation and unknown must differ" });
});
export type ChronoSourceState = z.infer<typeof chronoSourceStateSchema>;
export type ChronoSourceClass = "observation" | "interpretation" | "unknown";

export function chronoSourceFacts(input: ChronoSourceState) {
  const state = chronoSourceStateSchema.parse(input);
  const source = state.sources.find((candidate) => candidate.id === state.detail.sourceId)!;
  return {
    title: state.title, question: state.question,
    sources: state.sources.map((entry) => ({
      ...entry,
      provenanceLabel: entry.provenance === "composed" ? "Made-up source for practice" : "Historical source, quoted without changes",
      byline: `${entry.author} · ${entry.date} · For: ${entry.audience}`,
    })),
    evidence: { label: "What the source says", text: state.detail.quote, source: source.title },
    interpretation: { label: "An interpretation, not a quotation", text: state.interpretation },
    unknown: { label: "What this source cannot tell us", text: state.unknown },
    visiblePanel: state.view,
  };
}

export function chronoClassifySourceStatement(input: ChronoSourceState, statement: string): ChronoSourceClass | null {
  const state = chronoSourceStateSchema.parse(input);
  if (statement === state.detail.quote) return "observation";
  if (statement === state.interpretation) return "interpretation";
  if (statement === state.unknown) return "unknown";
  return null;
}

const categories = {
  observation: "Words we can point to in the source",
  interpretation: "An idea we draw from the source",
  unknown: "Something this source does not tell us",
} as const;

export function chronoSourceFeedback(state: ChronoSourceState, statement: string, category: string) {
  const actual = chronoClassifySourceStatement(state, statement);
  if (!actual || !Object.hasOwn(categories, category)) return { accepted: false, explanation: "Choose a statement and one of the three groups." };
  return {
    accepted: actual === category,
    explanation: actual === "observation"
      ? `These exact words appear in the source: “${state.detail.quote}”. We can point to them, rather than guess.`
      : actual === "interpretation"
        ? `“${state.interpretation}” is an interpretation. The source gives us “${state.detail.quote}”, but does not state that conclusion in those words.`
        : `“${state.unknown}” remains unknown here. The source says “${state.detail.quote}”; we would need another source to answer the new question.`,
  };
}

export const chronoSourceTaskSchema = z.object({
  presentation: chronoTaskPresentationSchema.optional(),
  id: z.string().min(1), prompt: text, state: chronoSourceStateSchema,
  action: z.enum(["classify-statement", "choose-support", "identify-limit", "choose-follow-up", "read-provenance"]), statement: text,
  hints: z.tuple([text, text]),
}).strict().superRefine((task, ctx) => {
  if (task.state.view !== "source") ctx.addIssue({ code: "custom", message: "Guided state must not reveal classification panels" });
  if (!chronoClassifySourceStatement(task.state, task.statement)) ctx.addIssue({ code: "custom", message: "Statement must belong to this source investigation" });
});
export type ChronoSourceTask = z.infer<typeof chronoSourceTaskSchema>;
export type ChronoSourceAction = ChronoSourceTask["action"];

export function chronoSourceTaskChoices(task: ChronoSourceTask): { id: string; label: string }[] {
  if (task.action === "classify-statement") return CHRONO_SOURCE_CATEGORIES.map((entry) => ({ ...entry }));
  if (task.action === "read-provenance") return [
    { id: "maker", label: task.state.sources[0]!.author },
    { id: "other-maker", label: task.state.sources[1]?.author ?? "The source does not identify its maker" },
    { id: "no-maker", label: "The source does not identify its maker" },
  ];
  return [{ id: "detail", label: task.state.detail.quote }, { id: "interpretation", label: task.state.interpretation }, { id: "gap", label: task.state.unknown }];
}

export function chronoSourceTaskFeedback(task: ChronoSourceTask, choice: string) {
  if (task.action === "classify-statement") return chronoSourceFeedback(task.state, task.statement, choice);
  if (!chronoSourceTaskChoices(task).some((entry) => entry.id === choice)) return { accepted: false, explanation: "Choose one of the details provided for this account." };
  if (task.action === "read-provenance") return { accepted: choice === "maker", explanation: `The byline on “${task.state.sources[0]!.title}” identifies ${task.state.sources[0]!.author}, dated ${task.state.sources[0]!.date}, for ${task.state.sources[0]!.audience}. An account's maker is not automatically every person it describes.` };
  const expected = task.action === "choose-support" ? "detail" : "gap";
  return { accepted: choice === expected, explanation: task.action === "choose-support"
    ? `The directly recorded detail is “${task.state.detail.quote}”. It can support a bounded claim; “${task.state.interpretation}” is an interpretation to test rather than a second quotation.`
    : `The account leaves this gap: “${task.state.unknown}”. Its recorded detail, “${task.state.detail.quote}”, does not fill that gap. ${task.action === "choose-follow-up" ? "The next inquiry should seek a record that addresses the missing information." : "Keep the conclusion within what this source can show."}` };
}
const beat = z.object({ id: z.string().min(1), caption: text, why: text.optional(), state: chronoSourceStateSchema }).strict();
export const chronoSourceModelSchema = z.object({
  kind: z.literal("chrono-source-inquiry"), construct: text,
  beats: z.array(beat).min(2).max(8), guided: chronoSourceTaskSchema,
  misconception: z.object({ name: z.literal("interpretation-as-quotation"), claim: text, explanation: text, reteach: z.array(beat).min(1).max(4) }).strict(),
  fresh: chronoSourceTaskSchema,
}).strict().superRefine((model, ctx) => {
  if (!model.beats.some((entry) => entry.why)) ctx.addIssue({ code: "custom", message: "A key beat needs a reason" });
  const originals = new Set(model.beats.flatMap((entry) => entry.state.sources.map((source) => source.original)));
  if (model.fresh.state.sources.some((source) => originals.has(source.original))) ctx.addIssue({ code: "custom", message: "Fresh task must use new source content" });
});
export type ChronoSourceModel = z.infer<typeof chronoSourceModelSchema>;
export const CHRONO_SOURCE_CATEGORIES = Object.entries(categories).map(([id, label]) => ({ id, label }));

export interface ChronoSourceExample {
  construct: string;
  teachingPoint: string;
  demo: ChronoSourceState;
  guided: ChronoSourceState;
  fresh: ChronoSourceState;
  guidedStatement: ChronoSourceClass;
  freshStatement: ChronoSourceClass;
  guidedAction?: ChronoSourceAction;
  freshAction?: ChronoSourceAction;
  languageStyle?: "early" | "standard";
}

export function generateChronoSourceModel(example: ChronoSourceExample): ChronoSourceModel {
  const state = chronoSourceStateSchema.parse(example.demo);
  const facts = chronoSourceFacts(state);
  const task = (id: string, input: ChronoSourceState, target: ChronoSourceClass, action: ChronoSourceAction = "classify-statement") => ({
    id, prompt: example.languageStyle === "early" ? `Read “${input.sources[0]!.title}”. ${input.question} ${action === "choose-support" ? "Which detail is actually in this story?" : action === "identify-limit" ? "Which thing does this story not tell us?" : action === "choose-follow-up" ? "What could we ask next to learn a missing detail?" : action === "read-provenance" ? "Who made this story? Check the name beside it." : "Is the sentence something the story says, an idea about it, or something it does not tell us?"}`
      : action === "choose-support" ? `Transfer the evidence check from “${example.demo.question}” to “${input.sources[0]!.title}”. Which exact source detail could support a claim, rather than merely repeat an interpretation?`
      : action === "identify-limit" ? `Apply the claim-limit check from “${example.demo.question}” to “${input.sources[0]!.title}”. Which missing information prevents a wider conclusion?`
      : action === "choose-follow-up" ? `Use the inquiry move from “${example.demo.question}” with “${input.sources[0]!.title}”. Which gap should a follow-up question and further source address?`
      : action === "read-provenance" ? `For the source-identification work in “${example.demo.question}”, inspect “${input.sources[0]!.title}”. Who made this practice account, rather than merely appearing in its story?`
      : `${example.demo.question} Try the same evidence-versus-interpretation check with “${input.sources[0]!.title}”: where does this statement belong?`,
    action, state: { ...input, view: "source" as const },
    statement: target === "observation" ? input.detail.quote : target === "interpretation" ? input.interpretation : input.unknown,
    hints: example.languageStyle === "early" ? ["Look at the words that are really there.", "If the story does not tell us, we can say we do not know yet."] as [string, string] : ["Look for the exact words in the original source.", "An idea can be reasonable without being a quotation. A missing detail stays unknown."] as [string, string],
  });
  return chronoSourceModelSchema.parse({
    kind: "chrono-source-inquiry", construct: example.construct,
    beats: [
      { id: "read", caption: `${facts.sources[0]!.provenanceLabel}. ${state.question}`, state: { ...state, view: "source" } },
      { id: "observe", caption: `The source says: “${facts.evidence.text}”`, why: "Start with the original words. Keep any supported reading beside them; it is not the original source.", state: { ...state, view: "evidence" } },
      { id: "interpret", caption: facts.interpretation.text, why: example.teachingPoint, state: { ...state, view: "interpretation" } },
      { id: "limit", caption: facts.unknown.text, why: "A source answers some questions, not every question. Name the gap instead of filling it with a guess.", state: { ...state, view: "limits" } },
    ],
    guided: task("guided", example.guided, example.guidedStatement, example.guidedAction),
    misconception: {
      name: "interpretation-as-quotation", claim: `Someone says: “The source itself says, ‘${state.interpretation}’” Is that right?`,
      explanation: `Those are our interpreting words. The exact source words are “${state.detail.quote}”. Keep the quotation and the interpretation separate.`,
      reteach: [{ id: "return-to-source", caption: `Find these unchanged words: “${state.detail.quote}”.`, why: `“${state.interpretation}” goes beside the source as an interpretation, never inside its quotation.`, state: { ...state, view: "evidence" } }],
    },
    fresh: task("fresh", example.fresh, example.freshStatement, example.freshAction),
  });
}
