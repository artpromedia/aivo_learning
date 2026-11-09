/**
 * Client view of the task-support@v1 contract (Claude's backend:
 * docs/learning-experience/task-support-handoff.md). Every shape comes from
 * @aivo/lesson-shell — this file only narrows a served step to a typed task
 * and fails closed (null → "content unavailable") on anything it can't
 * validate. It never holds or derives an answer key.
 */
import {
  isTaskSupportSchema,
  sentencePayloadSchema,
  tensePayloadSchema,
  wordProblemPayloadSchema,
  type ClientStep,
  type DomainTaskSupportBinding,
  type SentencePayload,
  type SupportDescriptor,
  type TaskBinding,
  type TaskUnderstanding,
  type TensePayload,
  type WordProblemPayload,
} from "@aivo/lesson-shell/client";

export { isTaskSupportSchema };
export type { SentencePayload, SupportDescriptor, TaskBinding, TensePayload, WordProblemPayload };

export const TS_SCHEMAS = {
  wordProblem: "NOVA-WP@v1",
  sentence: "LANG-SENT@v1",
  tense: "LANG-TENSE@v1",
} as const;

/** Canonical identity of one served task (the binding minus the plan version). */
export interface TaskRef {
  stepId: string;
  itemKey: string;
  itemVersion: number;
}

export interface TaskStep<P> {
  ref: TaskRef;
  payload: P;
  /** Server-set capability / entry stage / role; null when the server sent none. */
  binding: DomainTaskSupportBinding | null;
  understanding: TaskUnderstanding | null;
}

interface Parser<P> {
  safeParse(v: unknown): { success: true; data: P } | { success: false };
}

type StepWithTask = ClientStep & {
  domainTask?: { itemRef?: { itemKey: string; version: number }; taskSupport?: DomainTaskSupportBinding };
  taskUnderstanding?: TaskUnderstanding;
};

function taskStep<P>(step: ClientStep, schema: string, parser: Parser<P>): TaskStep<P> | null {
  const s = step as StepWithTask;
  const dt = s.domainTask;
  if (!dt || dt.schema !== schema || !dt.itemRef) return null;
  const parsed = parser.safeParse(dt.payload);
  if (!parsed.success) return null;
  return {
    ref: { stepId: step.id, itemKey: dt.itemRef.itemKey, itemVersion: dt.itemRef.version },
    payload: parsed.data,
    binding: dt.taskSupport ?? null,
    understanding: s.taskUnderstanding ?? null,
  };
}

export const parseWordProblemStep = (step: ClientStep) =>
  taskStep<WordProblemPayload>(step, TS_SCHEMAS.wordProblem, wordProblemPayloadSchema as unknown as Parser<WordProblemPayload>);
export const parseSentenceStep = (step: ClientStep) =>
  taskStep<SentencePayload>(step, TS_SCHEMAS.sentence, sentencePayloadSchema as unknown as Parser<SentencePayload>);
export const parseTenseStep = (step: ClientStep) =>
  taskStep<TensePayload>(step, TS_SCHEMAS.tense, tensePayloadSchema as unknown as Parser<TensePayload>);

/** The answer/support/draft binding. Null when the server sent no plan version (never invented). */
export function bindingOf(ref: TaskRef, planVersion: number | null): TaskBinding | null {
  return planVersion == null ? null : { itemKey: ref.itemKey, itemVersion: ref.itemVersion, planVersion };
}

/**
 * §16: `readAloud: "not_permitted"` means the construct IS reading — no
 * read-aloud anywhere for this step, including the shell's generic control.
 */
export function readAloudPermitted(step: ClientStep | null | undefined): boolean {
  const dt = step?.domainTask;
  if (!dt || !isTaskSupportSchema(dt.schema)) return true;
  return (dt.payload as { readAloud?: unknown } | undefined)?.readAloud !== "not_permitted";
}

export interface PromptPiece {
  text: string;
  /** The language demand the server anchored here, or null. */
  demand: string | null;
  /** Inside the sentence that asks the question. */
  question: boolean;
}

/**
 * Split the ORIGINAL prompt at the server's anchors. Concatenating the
 * pieces always yields the prompt unchanged; an anchor whose text no longer
 * matches its offsets is dropped (the prompt was not the one annotated).
 */
export function promptPieces(prompt: string, u: TaskUnderstanding | null): PromptPiece[] {
  if (!u || u.source !== "prompt" || prompt.length === 0) return [{ text: prompt, demand: null, question: false }];
  const ok = (s: number, e: number) => s >= 0 && e <= prompt.length && s < e;
  const anchors = u.anchors.filter((a) => ok(a.start, a.end) && prompt.slice(a.start, a.end) === a.text);
  const q = u.question && ok(u.question.start, u.question.end) ? u.question : null;
  const cuts = new Set<number>([0, prompt.length]);
  for (const a of anchors) {
    cuts.add(a.start);
    cuts.add(a.end);
  }
  if (q) {
    cuts.add(q.start);
    cuts.add(q.end);
  }
  const pts = [...cuts].sort((a, b) => a - b);
  const out: PromptPiece[] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const s = pts[i]!;
    const e = pts[i + 1]!;
    const a = anchors.find((x) => x.start <= s && x.end >= e);
    out.push({ text: prompt.slice(s, e), demand: a?.demand ?? null, question: !!q && q.start <= s && q.end >= e });
  }
  return out;
}

/** The question sentence's text, or null when the server found none. */
export function questionText(prompt: string, u: TaskUnderstanding | null): string | null {
  const q = u?.question;
  if (!q || q.start < 0 || q.end > prompt.length || q.start >= q.end) return null;
  return prompt.slice(q.start, q.end).trim() || null;
}
