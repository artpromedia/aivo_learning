/**
 * Expanded, sectioned explanation (Profile Visibility & Recap pack, Oct 2026
 * — B7, Prompt 1 §7). Schema `lesson-explainer-expanded/1`.
 *
 * The v1 quick explainer (`lesson-explainer/1`, ~90 s, 75–110 s policy) is
 * unchanged. This is a SEPARATE, optional, versioned rendition: a 3–5 minute
 * narrated explanation with learner-controlled sections and a pace based on
 * the served lesson cell. It composes from already-validated lesson fields. No new
 * facts enter here; every scene records the lesson fields it compiled from.
 *
 * Purposes imply different content (never two compulsory explanations
 * before practice — both rendition kinds are optional and on demand):
 *
 *   preview  — before practice: goal → what you know → the load-bearing
 *              ideas → worked examples from the GUIDED stage only → a
 *              misconception contrast → a transition into practice;
 *   recap    — review after work: goal → ideas → key ideas, and a worked
 *              example ONLY from items the learner already worked or was
 *              already shown (no new answer is exposed by a recap);
 *   reteach  — targeted after a failed check: the idea, the misconception
 *              behind the focus item, and a worked example on a DIFFERENT
 *              item, so the re-check stays a separate check.
 *
 * Duration windows are about the intended content rendition, never actual
 * playback (pauses, replay and slower speed are not failures). A lesson
 * with too little reviewed content for the window is honestly
 * `not_applicable` — the composer never stretches a simple concept with
 * padding or stillness to hit a time quota, and never cuts a required
 * described cue to meet a cap.
 *
 * Exposure: every keyed step a worked-example scene narrates is listed in
 * `narratedStepIds`. Serving the script moves those items into the
 * session's durable exposure ledger (guided practice from then on); the
 * practice/show/check stages are never narrated, so an independent check
 * remains available after the example.
 */
import type { OverviewLevelInput } from "@aivo/aivo-intelligence-contracts";
import { z } from "zod";
import {
  EXPLAINER_COMPOSER_VERSION,
  type ExplainerProfile,
  type ExplainerVisualShape,
  type TranscriptBlock,
} from "./types.js";
import {
  explainerSceneSchema,
  transcriptBlockSchema,
  MIN_CUE_DURATION_MS,
  type ExplainerScene,
} from "./schema.js";
import { explainerNarrationFor } from "./profile.js";
import { assertLearnerSafeStrings, ExplainerSafetyError } from "./safety.js";
import {
  ExplainerComposeError,
  type ExplainerLessonSource,
  type ExplainerLessonStepSource,
  type ExplainerTutorSource,
} from "./compose.js";

export const EXPANDED_EXPLAINER_SCHEMA_VERSION = "lesson-explainer-expanded/1" as const;
export const EXPANDED_EXPLAINER_COMPOSER_VERSION = "explainer-expanded-composer/1" as const;

export const EXPLANATION_PURPOSES = ["preview", "recap", "reteach"] as const;
export type ExplanationPurpose = (typeof EXPLANATION_PURPOSES)[number];

/** Intended-rendition duration windows per purpose (ms). */
export const EXPANDED_DURATION_POLICY: Readonly<Record<ExplanationPurpose, { minMs: number; maxMs: number }>> = {
  preview: { minMs: 180_000, maxMs: 300_000 },
  recap: { minMs: 180_000, maxMs: 300_000 },
  // A targeted reteach is short by nature; it is never padded to 3 minutes.
  reteach: { minMs: 45_000, maxMs: 300_000 },
};

export const EXPANDED_SECTION_KINDS = [
  "goal",
  "prior_knowledge",
  "idea",
  "worked_example",
  "misconception",
  "key_ideas",
  "practice_transition",
] as const;
export type ExpandedSectionKind = (typeof EXPANDED_SECTION_KINDS)[number];

const SETTLE_MS = 900;
const MAX_CUES_PER_SCENE = 6;
const MAX_SCENE_MS = 40_000;

export const expandedSectionSchema = z
  .object({
    id: z.string().min(1),
    kind: z.enum(EXPANDED_SECTION_KINDS),
    /** Learner-facing chapter title ("The big idea", "Worked example 1"). */
    title: z.string().min(1).max(48),
    startMs: z.number().int().min(0),
    durationMs: z.number().int().min(MIN_CUE_DURATION_MS),
    sceneIds: z.array(z.string().min(1)).min(1),
  })
  .strict();

export const expandedExplainerScriptSchema = z
  .object({
    schemaVersion: z.literal(EXPANDED_EXPLAINER_SCHEMA_VERSION),
    composerVersion: z.string().min(1),
    purpose: z.enum(EXPLANATION_PURPOSES),
    lessonTemplateId: z.string().min(1),
    lessonVersion: z.number().int().min(0),
    lessonContentHash: z.string().min(1),
    lessonTitle: z.string().min(1),
    objective: z.string().min(1),
    skillCode: z.string().min(1),
    tutorSlug: z.string().min(1),
    tutorName: z.string().min(1),
    tutorEmoji: z.string().min(1),
    /** The language the narration, captions and transcript are actually in. */
    locale: z.string().min(2).max(10),
    narrationPace: z.literal("early_reader").optional(),
    durationPolicy: z.object({ minMs: z.number().int(), maxMs: z.number().int() }).strict(),
    totalDurationMs: z.number().int().min(1),
    sections: z.array(expandedSectionSchema).min(3).max(16),
    scenes: z.array(explainerSceneSchema).min(4).max(40),
    keyIdeas: z.array(z.string().min(1).max(160)).max(4),
    vocabulary: z.array(z.string().min(1).max(120)).max(6),
    transcript: z.array(transcriptBlockSchema).min(1),
    /** Keyed steps whose answer a worked example narrates (exposure accounting). */
    narratedStepIds: z.array(z.string().min(1)),
    /** Keyed practice/show steps left un-narrated: independent checks remain. */
    reservedCheckStepIds: z.array(z.string().min(1)),
  })
  .strict()
  .superRefine((script, ctx) => {
    const sum = script.scenes.reduce((a, s) => a + s.durationMs, 0);
    if (sum !== script.totalDurationMs) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: `totalDurationMs (${script.totalDurationMs}) must equal the scene sum (${sum})` });
    }
    if (script.totalDurationMs < script.durationPolicy.minMs || script.totalDurationMs > script.durationPolicy.maxMs) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: `duration ${script.totalDurationMs}ms outside the ${script.purpose} window` });
    }
    const sceneIds = new Set(script.scenes.map((s) => s.id));
    const covered = script.sections.flatMap((s) => s.sceneIds);
    if (covered.length !== script.scenes.length || covered.some((id) => !sceneIds.has(id))) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "sections must cover every scene exactly once" });
    }
    if (script.transcript.length !== script.scenes.length) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "transcript must carry exactly one block per scene" });
    }
    if (script.scenes[script.scenes.length - 1]?.kind !== "lesson_transition") {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "an expanded explanation ends on the transition into practice" });
    }
    const overlap = script.narratedStepIds.filter((id) => script.reservedCheckStepIds.includes(id));
    if (overlap.length > 0) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: `reserved check steps may not be narrated: ${overlap.join(", ")}` });
    }
  });

export type ExpandedExplainerScript = z.infer<typeof expandedExplainerScriptSchema>;
export type ExpandedSection = z.infer<typeof expandedSectionSchema>;

/** Lesson input for the expanded composer: the v1 boundary plus `anotherWay`. */
export interface ExpandedLessonStepSource extends ExplainerLessonStepSource {
  /** The authored alternate representation (validated lesson field). */
  anotherWay?: string;
}
export interface ExpandedLessonSource extends Omit<ExplainerLessonSource, "steps"> {
  steps: ExpandedLessonStepSource[];
}

/**
 * Reviewed explanation extension: extra explanatory material written FOR a
 * lesson (more on its ideas, worked examples that are NOT lesson items, the
 * misconceptions to contrast). Authored content with its own digest-bound
 * human review (content kind `explanation_extension`); its effective review
 * status is decided by the server from the review record, never by this
 * package. Extension worked examples narrate no lesson item, so they expose
 * no check answer.
 */
export interface ExplanationExtensionSource {
  extensionId: string;
  /** sha256 hex of the reviewable extension content (review binding). */
  digest: string;
  ideas: Array<{ title: string; chunks: string[] }>;
  workedExamples: Array<{ id: string; prompt: string; steps: string[]; answer: string; check?: string }>;
  misconceptions: Array<{ mistake: string; correction: string }>;
  connections?: string[];
}

export interface ComposeExpandedExplainerInput {
  purpose: ExplanationPurpose;
  lesson: ExpandedLessonSource;
  profile: ExplainerProfile;
  overviewLevel?: OverviewLevelInput | null;
  tutor: ExplainerTutorSource;
  lessonTemplateId: string;
  lessonVersion: number;
  lessonContentHash: string;
  /**
   * recap: keyed steps the learner already worked or was already shown — the
   * ONLY items a recap may narrate. reteach: ignored.
   */
  alreadyExposedStepIds?: readonly string[];
  /** reteach: the failed check this explanation targets (never narrated). */
  focusStepId?: string | null;
  /** Reviewed (or policy-allowed draft) extension content for this lesson. */
  extension?: ExplanationExtensionSource | null;
}

/** The typed "not applicable" outcome — honest, never padded. */
export class ExpandedNotApplicable extends Error {
  constructor(
    public readonly reason: "insufficient_reviewed_content" | "no_worked_example_available" | "focus_step_unknown",
    message: string,
  ) {
    super(message);
    this.name = "ExpandedNotApplicable";
  }
}

interface Draft {
  section: ExpandedSectionKind;
  sectionTitle: string;
  kind: ExplainerScene["kind"];
  label: string;
  texts: string[];
  onScreenText: string[];
  visual?: ExplainerVisualShape;
  description: string;
  refs: string[];
  narratedStepId?: string;
  /** Droppable when over the window maximum (never a description cue). */
  optional?: boolean;
}

function words(text: string): number {
  return text.split(/\s+/).filter(Boolean).length;
}

function cueMs(text: string, msPerWord: number): number {
  return Math.max(MIN_CUE_DURATION_MS, Math.round(words(text) * msPerWord));
}

function settle(profile: ExplainerProfile): number {
  return Math.round(SETTLE_MS * (profile.pacing === "slow" || profile.extraWaitTime ? 1.4 : 1));
}

function pick(profile: ExplainerProfile, standard: string, simple?: string): string {
  return profile.simplifiedCopy && simple ? simple : standard;
}

/** Long caption cues split on clause boundaries (cue text ≤ 220 chars). */
function clauses(text: string): string[] {
  const t = text.trim();
  if (t.length <= 200) return t ? [t] : [];
  const parts = t.split(/(?<=[.!?;])\s+/).filter(Boolean);
  const out: string[] = [];
  for (const p of parts) {
    if (p.length <= 200) out.push(p);
    else out.push(...p.split(/(?<=,)\s+/).reduce<string[]>((acc, piece) => {
      const last = acc[acc.length - 1];
      if (last && last.length + piece.length + 1 <= 200) acc[acc.length - 1] = `${last} ${piece}`;
      else acc.push(piece.slice(0, 200));
      return acc;
    }, []));
  }
  return out;
}

function stepRef(lesson: ExpandedLessonSource, step: ExpandedLessonStepSource): string {
  return `steps[${lesson.steps.indexOf(step)}]`;
}

function isKeyed(step: ExpandedLessonStepSource): boolean {
  return (step.choices ?? []).some((c) => c.correct);
}

function visualOf(step: ExpandedLessonStepSource): ExplainerVisualShape | undefined {
  const v = step.visual;
  if (!v) return undefined;
  if (v.type === "bars") return { type: "bars", bars: v.bars.map((b) => ({ den: b.den, fill: b.fill, label: b.label })) };
  if (v.type === "sentence") return { type: "sentence", words: v.words, ...(v.hot ? { hot: v.hot } : {}) };
  if (v.type === "passage") {
    const opening = v.sentences[v.narrated?.[0] ?? 0] ?? v.sentences[0];
    return opening ? { type: "sentence", words: opening.split(/\s+/).filter(Boolean) } : undefined;
  }
  return { type: "scene", emoji: v.emoji, caption: v.caption };
}

function describe(visual: ExplainerVisualShape | undefined): string | null {
  if (!visual) return null;
  switch (visual.type) {
    case "bars":
      return `Bars side by side: ${visual.bars.map((b) => `${b.label} with ${b.fill} of ${b.den} pieces shaded`).join(", ")}.`;
    case "sentence":
      return `A sentence to read: ${visual.words.join(" ")}`;
    case "scene":
      return visual.caption;
    case "compare":
      return `Two choices side by side: ${visual.left} and ${visual.right}. ${visual.verdict}.`;
    case "codeTrace":
      return `Code blocks in order: ${visual.blocks.join(", ")}.`;
    case "chips":
      return `Check-mark chips: ${visual.items.join(", ")}.`;
    case "goalCard":
      return `A goal card. It reads: ${visual.text}`;
    case "keyIdeas":
      return `Key idea cards: ${visual.items.join(" · ")}`;
    case "tutor":
      return "The tutor mascot.";
    default:
      return null;
  }
}

function glossLine(entry: string): string {
  const [term, ...rest] = entry.split(/\s+[—–-]\s+/);
  const definition = rest.join(" - ").trim();
  return definition ? `${term!.trim()} means ${definition}.` : `${term!.trim()}.`;
}

function keyIdeaOf(text: string | undefined): string | null {
  if (!text) return null;
  const clause = text.split(/(?<=[.!?])\s+/)[0]?.trim() ?? "";
  return clause && clause.length <= 160 ? clause : null;
}

/** Split a long draft into continuation scenes that respect cue/scene limits. */
function toScenes(d: Draft, idBase: string, profile: ExplainerProfile, msPerWord: number): ExplainerScene[] {
  const scenes: ExplainerScene[] = [];
  const texts = d.description && profile.audioDescriptionPreferred && d.visual && d.visual.type !== "tutor"
    ? [d.description.slice(0, 220), ...d.texts]
    : d.texts;
  let chunk: string[] = [];
  let chunkMs = 0;
  const flush = () => {
    if (chunk.length === 0) return;
    let at = 0;
    const cues = chunk.map((text) => {
      const durationMs = cueMs(text, msPerWord);
      const cue = { atMs: at, durationMs, text };
      at += durationMs;
      return cue;
    });
    const n = scenes.length;
    scenes.push({
      id: n === 0 ? idBase : `${idBase}-${n + 1}`,
      kind: d.kind,
      label: n === 0 ? d.label : `${d.label} (more)`.slice(0, 40),
      durationMs: at + settle(profile),
      cues,
      onScreenText: n === 0 ? d.onScreenText : [],
      ...(d.visual ? { visual: d.visual } : {}),
      motionLevel: "gentle",
      accessibilityDescription: d.description.slice(0, 400),
      lessonFactRefs: d.refs,
      ...(d.narratedStepId && d.kind === "worked_example" ? { narratedStepId: d.narratedStepId } : {}),
    });
    chunk = [];
    chunkMs = 0;
  };
  for (const text of texts) {
    const ms = cueMs(text, msPerWord);
    if (chunk.length >= MAX_CUES_PER_SCENE || chunkMs + ms + settle(profile) > MAX_SCENE_MS) flush();
    chunk.push(text);
    chunkMs += ms;
  }
  flush();
  return scenes;
}

/**
 * Compose the expanded explanation, or throw `ExpandedNotApplicable` when the
 * reviewed lesson cannot honestly fill the purpose's window, or
 * `ExplainerComposeError` on a schema/safety/duration failure (fail closed).
 */
export function composeExpandedExplainerScript(input: ComposeExpandedExplainerInput): ExpandedExplainerScript {
  const { lesson, tutor, purpose } = input;
  const { profile, earlyReader, msPerWord } = explainerNarrationFor(input.profile, input.overviewLevel);
  const policy = EXPANDED_DURATION_POLICY[purpose];
  const teachSteps = lesson.steps.filter((s) => s.kind === "teach");
  if (teachSteps.length === 0) {
    throw new ExplainerComposeError("compose_failed", "lesson has no teach step to build the ideas from");
  }
  // Independent checks are never narrated: practice/show/reflect stages stay reserved.
  // A recap may review items the learner already worked: they are no longer
  // fresh checks, so only the UNWORKED checks stay reserved.
  const alreadyWorked = new Set(purpose === "recap" ? input.alreadyExposedStepIds ?? [] : []);
  const reserved = lesson.steps.filter(
    (s) => isKeyed(s) && (s.stage === "practice" || s.stage === "show" || s.stage === "reflect") && !alreadyWorked.has(s.id),
  );
  const reservedIds = new Set(reserved.map((s) => s.id));
  const guidedKeyed = lesson.steps.filter((s) => isKeyed(s) && (s.stage === "guided" || s.stage === "learn"));
  const warmupKeyed = lesson.steps.filter((s) => isKeyed(s) && s.stage === "ready");

  let exampleSteps: ExpandedLessonStepSource[];
  let focus: ExpandedLessonStepSource | null = null;
  if (purpose === "recap") {
    const allowed = new Set(input.alreadyExposedStepIds ?? []);
    exampleSteps = lesson.steps.filter((s) => isKeyed(s) && allowed.has(s.id)).slice(0, 2);
  } else if (purpose === "reteach") {
    focus = lesson.steps.find((s) => s.id === input.focusStepId) ?? null;
    if (!focus) throw new ExpandedNotApplicable("focus_step_unknown", `reteach focus step ${String(input.focusStepId)} is not in the lesson`);
    exampleSteps = [...guidedKeyed, ...warmupKeyed].filter((s) => s.id !== focus!.id && !reservedIds.has(s.id)).slice(0, 1);
  } else {
    exampleSteps = (guidedKeyed.length > 0 ? guidedKeyed : warmupKeyed).slice(0, 2);
  }
  const ext = input.extension ?? null;
  const extRef = (path: string) => `extension:${ext!.extensionId}#${path}`;
  if (purpose !== "recap" && exampleSteps.length === 0 && !(ext && ext.workedExamples.length > 0)) {
    throw new ExpandedNotApplicable("no_worked_example_available", "no reviewed guided example exists that would not expose an independent check");
  }

  const drafts: Draft[] = [];
  // ---- Goal + prior knowledge ------------------------------------------
  drafts.push({
    section: "goal",
    sectionTitle: "Our goal",
    kind: "objective",
    label: "Our goal",
    texts: [
      pick(profile, `Hi, it's ${tutor.name}. This is a longer look at ${lesson.title}.`, `Hi! I'm ${tutor.name}. Today: ${lesson.title}.`),
      ...clauses(lesson.objective),
      ...(purpose === "preview" ? clauses(lesson.why) : []),
      ...(purpose !== "reteach" && ext?.connections?.length ? ext.connections.slice(0, 2).flatMap(clauses) : []),
      ...clauses(lesson.byEnd),
    ],
    onScreenText: lesson.title.length <= 60 ? [lesson.title] : [],
    visual: { type: "goalCard", text: lesson.byEnd },
    description: `A goal card. It reads: ${lesson.byEnd}`,
    refs: [
      "title",
      "objective",
      ...(purpose === "preview" ? ["why"] : []),
      ...(purpose !== "reteach" && ext?.connections?.length ? [extRef("connections")] : []),
      "byEnd",
    ],
  });
  if (lesson.already.length > 0 && purpose !== "reteach") {
    const items = lesson.already.slice(0, 4);
    drafts.push({
      section: "prior_knowledge",
      sectionTitle: "What you already know",
      kind: "prior_knowledge",
      label: "You already know",
      texts: ["Let's connect to what you already know.", ...items.map((i) => `You already know about ${i.trim().replace(/[.!?]+$/, "").replace(/^./, (c) => c.toLowerCase())}.`)],
      onScreenText: [],
      visual: { type: "chips", items: items.slice(0, 4) },
      description: `Things you already know: ${items.join(", ")}.`,
      refs: items.map((_, i) => `already[${i}]`),
    });
  }

  // ---- Load-bearing ideas (each teach step; reteach: the focus idea) ------
  const ideaSteps = purpose === "reteach" ? teachSteps.slice(0, 1) : teachSteps.slice(0, 3);
  ideaSteps.forEach((teach, i) => {
    const visual = visualOf(teach);
    const vocab = (teach.vocab ?? []).slice(0, 3);
    drafts.push({
      section: "idea",
      sectionTitle: teach.title ? teach.title.slice(0, 48) : `Idea ${i + 1}`,
      kind: "concept",
      label: (teach.title ?? "The big idea").slice(0, 40),
      texts: [
        ...clauses(pick(profile, teach.prompt, teach.simplePrompt)),
        ...(teach.chunks ?? []).flatMap(clauses),
        ...vocab.map(glossLine),
      ].filter(Boolean),
      onScreenText: vocab.map((v) => v.split(/\s+[—–-]\s+/)[0]!.trim()).filter((t) => t.length <= 60).slice(0, 4),
      ...(visual ? { visual } : {}),
      description: describe(visual) ?? `${teach.title ?? "The big idea"}: ${teach.prompt}`,
      refs: [stepRef(lesson, teach)],
    });
  });

  // Extension ideas deepen the lesson's own (never replace them).
  if (ext && purpose !== "reteach") {
    ext.ideas.slice(0, 2).forEach((idea, i) => {
      drafts.push({
        section: "idea",
        sectionTitle: idea.title.slice(0, 48),
        kind: "concept",
        label: idea.title.slice(0, 40),
        texts: idea.chunks.flatMap(clauses),
        onScreenText: [],
        description: `${idea.title}: ${idea.chunks[0] ?? ""}`.slice(0, 400),
        refs: [extRef(`ideas[${i}]`)],
        optional: i > 0,
      });
    });
  }

  // ---- Worked examples -------------------------------------------------
  const extExamples = ext ? ext.workedExamples.slice(0, purpose === "reteach" ? 1 : 2) : [];
  const exampleCount = exampleSteps.length + extExamples.length;
  exampleSteps.forEach((step, i) => {
    const answer = (step.choices ?? []).find((c) => c.correct)!;
    const visual = visualOf(step);
    drafts.push({
      section: "worked_example",
      sectionTitle: exampleCount > 1 ? `Worked example ${i + 1}` : "Worked example",
      kind: "worked_example",
      label: exampleCount > 1 ? `Worked example ${i + 1}` : "Worked example",
      texts: [
        ...clauses(pick(profile, step.prompt, step.simplePrompt)),
        "Let's think it through, one step at a time.",
        ...(step.hints ?? []).flatMap(clauses),
        `The answer: ${answer.t}.`,
        ...(step.feedbackRight ? clauses(step.feedbackRight) : []),
        ...(step.anotherWay ? [`Another way to see it: ${step.anotherWay}`].flatMap(clauses) : []),
      ],
      onScreenText: [],
      ...(visual ? { visual } : {}),
      description: describe(visual) ?? `A worked example, solved step by step: ${step.prompt}`,
      refs: [stepRef(lesson, step)],
      narratedStepId: step.id,
      optional: i > 0,
    });
  });

  extExamples.forEach((ex, i) => {
    const n = exampleSteps.length + i + 1;
    drafts.push({
      section: "worked_example",
      sectionTitle: exampleCount > 1 ? `Worked example ${n}` : "Worked example",
      kind: "worked_example",
      label: exampleCount > 1 ? `Worked example ${n}` : "Worked example",
      texts: [
        ...clauses(ex.prompt),
        "Let's think it through, one step at a time.",
        ...ex.steps.flatMap(clauses),
        `The answer: ${ex.answer}.`,
        ...(ex.check ? clauses(ex.check) : []),
      ],
      onScreenText: [],
      description: `A worked example, solved step by step: ${ex.prompt}`.slice(0, 400),
      refs: [extRef(`workedExamples[${i}]`)],
      // Not a lesson item: nothing is exposed (no narratedStepId).
      optional: exampleSteps.length + i > 0,
    });
  });

  // ---- Misconception contrast (preview/reteach) ---------------------------
  const contrastSource = purpose === "reteach" ? focus : exampleSteps[0] ?? null;
  const wrong = contrastSource ? (contrastSource.choices ?? []).find((c) => !c.correct) : undefined;
  const contrastHint = contrastSource?.hints?.[0];
  if (contrastSource && wrong && contrastHint && purpose !== "recap") {
    drafts.push({
      section: "misconception",
      sectionTitle: "A common mix-up",
      kind: "misconception",
      label: "Watch out",
      texts: [
        `A common mix-up is picking "${wrong.t}".`,
        ...clauses(contrastHint),
        ...(purpose === "reteach" && contrastSource.anotherWay ? clauses(contrastSource.anotherWay) : []),
      ],
      onScreenText: [],
      description: `A watch-out card. It contrasts the choice "${wrong.t}" with this tip: ${contrastHint}`,
      refs: [`${stepRef(lesson, contrastSource)}.choices`, `${stepRef(lesson, contrastSource)}.hints[0]`],
    });
  }

  if (ext && purpose !== "recap") {
    ext.misconceptions.slice(0, purpose === "reteach" ? 1 : 2).forEach((m, i) => {
      drafts.push({
        section: "misconception",
        sectionTitle: "A common mix-up",
        kind: "misconception",
        label: "Watch out",
        texts: [...clauses(m.mistake), ...clauses(m.correction)],
        onScreenText: [],
        description: `A watch-out card: ${m.mistake} ${m.correction}`.slice(0, 400),
        refs: [extRef(`misconceptions[${i}]`)],
        optional: i > 0,
      });
    });
  }

  // ---- Key ideas ----------------------------------------------------------
  const keyIdeas = ideaSteps
    .flatMap((t) => [keyIdeaOf(t.chunks?.[0]), keyIdeaOf(t.chunks?.[t.chunks.length - 1])])
    .filter((v): v is string => v != null)
    .filter((v, i, arr) => arr.indexOf(v) === i)
    .slice(0, 4);
  if (keyIdeas.length > 0) {
    drafts.push({
      section: "key_ideas",
      sectionTitle: "Remember",
      kind: "recap",
      label: "Remember",
      texts: ["Here is what to remember.", ...keyIdeas],
      onScreenText: [],
      visual: { type: "keyIdeas", items: keyIdeas.slice(0, 3) },
      description: `Key ideas to remember: ${keyIdeas.join(" · ")}`,
      refs: ideaSteps.map((t) => stepRef(lesson, t)),
    });
  }

  // ---- Transition into practice (always last) ------------------------------
  drafts.push({
    section: "practice_transition",
    sectionTitle: purpose === "recap" ? "What's next" : "Your turn",
    kind: "lesson_transition",
    label: purpose === "recap" ? "What's next" : "Your turn",
    texts:
      purpose === "recap"
        ? ["That's the review.", ...clauses(lesson.nextUp)]
        : ["Now it's your turn.", "The practice questions are new ones, so you can show what you know.", "You can come back to any part of this explanation whenever you like."],
    onScreenText: [],
    visual: { type: "tutor", emoji: tutor.emoji },
    description: `${tutor.name} points forward toward practice.`,
    refs: purpose === "recap" ? ["nextUp"] : ["title"],
  });

  // ---- Timeline + duration policy (drop optional examples; never pad) ------
  const assemble = (ds: Draft[]) => {
    const scenes: ExplainerScene[] = [];
    const sections: ExpandedSection[] = [];
    const counters = new Map<string, number>();
    let at = 0;
    for (const d of ds) {
      const n = (counters.get(d.section) ?? 0) + 1;
      counters.set(d.section, n);
      const idBase = `ex-${d.section.replace(/_/g, "-")}-${n}`;
      const sc = toScenes(d, idBase, profile, msPerWord);
      const dur = sc.reduce((a, s) => a + s.durationMs, 0);
      sections.push({ id: `sec-${idBase}`, kind: d.section, title: d.sectionTitle, startMs: at, durationMs: dur, sceneIds: sc.map((s) => s.id) });
      scenes.push(...sc);
      at += dur;
    }
    return { scenes, sections, total: at };
  };
  let kept = drafts;
  let built = assemble(kept);
  while (built.total > policy.maxMs && kept.some((d) => d.optional)) {
    const idx = kept.map((d) => Boolean(d.optional)).lastIndexOf(true);
    kept = kept.filter((_, i) => i !== idx);
    built = assemble(kept);
  }
  if (built.total > policy.maxMs) {
    throw new ExplainerComposeError("duration_out_of_policy", `expanded ${purpose} timeline ${built.total}ms exceeds ${policy.maxMs}ms`);
  }
  if (built.total < policy.minMs) {
    throw new ExpandedNotApplicable(
      "insufficient_reviewed_content",
      `the reviewed lesson supports ${Math.round(built.total / 1000)}s of ${purpose} explanation; the window starts at ${policy.minMs / 1000}s and is never padded`,
    );
  }

  const transcript: TranscriptBlock[] = [];
  let start = 0;
  for (const scene of built.scenes) {
    transcript.push({ sceneId: scene.id, label: scene.label, startMs: start, text: scene.cues.map((c) => c.text).join(" "), description: scene.accessibilityDescription });
    start += scene.durationMs;
  }
  const narratedStepIds = kept.filter((d) => d.narratedStepId).map((d) => d.narratedStepId!);
  const vocabulary = ideaSteps.flatMap((t) => t.vocab ?? []).slice(0, 6).map((v) => v.slice(0, 120));

  const script: ExpandedExplainerScript = {
    schemaVersion: EXPANDED_EXPLAINER_SCHEMA_VERSION,
    composerVersion: `${EXPANDED_EXPLAINER_COMPOSER_VERSION}+${EXPLAINER_COMPOSER_VERSION}`,
    purpose,
    lessonTemplateId: input.lessonTemplateId,
    lessonVersion: input.lessonVersion,
    lessonContentHash: input.lessonContentHash,
    lessonTitle: lesson.title,
    objective: lesson.objective,
    skillCode: lesson.skillCode,
    tutorSlug: tutor.slug,
    tutorName: tutor.name,
    tutorEmoji: tutor.emoji,
    locale: profile.locale,
    ...(earlyReader ? { narrationPace: "early_reader" as const } : {}),
    durationPolicy: { ...policy },
    totalDurationMs: built.total,
    sections: built.sections,
    scenes: built.scenes,
    keyIdeas,
    vocabulary,
    transcript,
    narratedStepIds,
    reservedCheckStepIds: [...reservedIds],
  };

  const parsed = expandedExplainerScriptSchema.safeParse(script);
  if (!parsed.success) {
    throw new ExplainerComposeError("schema_invalid", `expanded script failed schema validation: ${parsed.error.issues[0]?.message ?? "invalid"}`);
  }
  try {
    assertLearnerSafeStrings({
      scenes: script.scenes.map((s) => ({ label: s.label, cues: s.cues.map((c) => c.text), onScreenText: s.onScreenText, accessibilityDescription: s.accessibilityDescription })),
      keyIdeas: script.keyIdeas,
      vocabulary: script.vocabulary,
      transcript: script.transcript,
      lessonTitle: script.lessonTitle,
      objective: script.objective,
    });
  } catch (err) {
    if (err instanceof ExplainerSafetyError) throw new ExplainerComposeError("forbidden_vocabulary", err.message);
    throw err;
  }
  return parsed.data;
}
