/**
 * Deterministic explainer-storyboard composer (design §6/§7; ADR 0017
 * Decision 2).
 *
 * Every scene compiles from ALREADY-VALIDATED lesson fields — title,
 * objective, already[], byEnd, teach chunks/visuals, the guided step's
 * choices as the worked example, hints[0] as the misconception seed —
 * plus the learner-safe ExplainerProfile and the served lesson cell's
 * optional narration level. NO NEW FACTS may enter at
 * composition time: the input type below is the complete list of fields
 * the composer can even see, and every scene records which fields it
 * used in `lessonFactRefs`.
 *
 * The composer FAILS CLOSED (typed ExplainerComposeError): schema
 * violations, forbidden vocabulary, missing accessibility descriptions or
 * an out-of-policy duration mean NO explainer — never a degraded one.
 * Prepare treats that as "descriptor absent"; the lesson always starts.
 */
import type { OverviewLevelInput } from "@aivo/aivo-intelligence-contracts";
import {
  EXPLAINER_COMPOSER_VERSION,
  EXPLAINER_SCHEMA_VERSION,
  type ExplainerFailureReason,
  type ExplainerProfile,
  type ExplainerVisualShape,
  type TranscriptBlock,
} from "./types.js";
import {
  EXPLAINER_MAX_DURATION_MS,
  EXPLAINER_MIN_DURATION_MS,
  EXPLAINER_TARGET_DURATION_MS,
  MIN_CUE_DURATION_MS,
  explainerScriptSchema,
  type ExplainerScene,
  type ExplainerScript,
} from "./schema.js";
import { explainerNarrationFor } from "./profile.js";
import { assertLearnerSafeStrings, ExplainerSafetyError } from "./safety.js";

// ---------------------------------------------------------------------------
// Input boundary — the ONLY lesson fields the composer may read
// ---------------------------------------------------------------------------

export interface ExplainerLessonStepSource {
  id: string;
  stage: string;
  kind: string;
  prompt: string;
  simplePrompt?: string;
  title?: string;
  chunks?: string[];
  vocab?: string[];
  choices?: Array<{ t: string; correct?: boolean }>;
  hints?: string[];
  feedbackRight?: string;
  runLine?: string;
  visual?:
    | {
        type: "bars";
        bars: Array<{ den: number; fill: number; label: string; color?: string }>;
        numberline?: {
          fromLabel: string;
          toLabel: string;
          points: Array<{ at: number; label: string; color?: string }>;
        };
      }
    | { type: "sentence"; words: string[]; hot?: number[]; clue?: number[] }
    | {
        type: "passage";
        sentences: string[];
        narrated?: number[];
        terms?: Array<{ term: string; gloss: string }>;
      }
    | { type: "scene"; emoji: string; caption: string };
}

export interface ExplainerLessonSource {
  title: string;
  objective: string;
  why: string;
  already: string[];
  byEnd: string;
  skillCode: string;
  nextUp: string;
  steps: ExplainerLessonStepSource[];
}

export interface ExplainerTutorSource {
  slug: string;
  name: string;
  emoji: string;
}

export interface ComposeExplainerInput {
  lesson: ExplainerLessonSource;
  profile: ExplainerProfile;
  overviewLevel?: OverviewLevelInput | null;
  tutor: ExplainerTutorSource;
  lessonTemplateId: string;
  lessonVersion: number;
  /** sha256:<hex> of the served lesson content (provenance binding). */
  lessonContentHash: string;
}

export class ExplainerComposeError extends Error {
  constructor(
    public readonly reason: ExplainerFailureReason,
    message: string,
  ) {
    super(message);
    this.name = "ExplainerComposeError";
  }
}

// ---------------------------------------------------------------------------
// Timing model (design §6 + §21)
// ---------------------------------------------------------------------------

/** Stillness before each scene ends (design §21 scene-settle). */
const BASE_SETTLE_MS = 900;

function settleMs(profile: ExplainerProfile): number {
  // Slow pacing and extra-wait-time both lengthen scene-end pauses (+40%).
  const boosted = profile.pacing === "slow" || profile.extraWaitTime;
  return Math.round(BASE_SETTLE_MS * (boosted ? 1.4 : 1));
}

function cueDurationFor(text: string, msPerWord: number): number {
  const words = text.split(/\s+/).filter(Boolean).length;
  return Math.max(MIN_CUE_DURATION_MS, Math.round(words * msPerWord));
}

const MAX_NARRATION_CUE_CHARS = 220;
const MAX_SCENE_CUES = 6;

function packCueUnits(units: string[]): string[] {
  const cues: string[] = [];
  let current = "";
  for (const unit of units) {
    if (!current) {
      current = unit;
    } else if (current.length + 1 + unit.length <= MAX_NARRATION_CUE_CHARS) {
      current += ` ${unit}`;
    } else {
      cues.push(current);
      current = unit;
    }
  }
  if (current) cues.push(current);
  return cues;
}

function splitLongSentence(sentence: string): string[] {
  const cues: string[] = [];
  let current = "";
  for (const clause of sentence.split(/(?<=[,;])\s+/)) {
    const units = clause.length > MAX_NARRATION_CUE_CHARS ? packCueUnits(clause.split(" ")) : [clause];
    for (const unit of units) {
      if (!current) {
        current = unit;
      } else if (current.length + 1 + unit.length <= MAX_NARRATION_CUE_CHARS) {
        current += ` ${unit}`;
      } else {
        cues.push(current);
        current = unit;
      }
    }
  }
  if (current) cues.push(current);
  return cues;
}

function narrationCues(text: string): string[] {
  if (text.length <= MAX_NARRATION_CUE_CHARS) return [text];
  const trimmed = text.trim();
  if (trimmed.length <= MAX_NARRATION_CUE_CHARS) return [trimmed];

  const normalized = trimmed.replace(/\s+/g, " ");
  const units = normalized.split(/(?<=[.!?])\s+/).flatMap((sentence) =>
    sentence.length > MAX_NARRATION_CUE_CHARS ? splitLongSentence(sentence) : [sentence],
  );
  return packCueUnits(units);
}

function fitDescription(text: string, max: number): string {
  if (text.length <= max) return text;
  const normalized = text.trim().replace(/\s+/g, " ");
  if (normalized.length <= max) return normalized;

  let fitted = "";
  for (const sentence of normalized.split(/(?<=[.!?])\s+/)) {
    const candidate = fitted ? `${fitted} ${sentence}` : sentence;
    if (candidate.length > max) break;
    fitted = candidate;
  }
  if (fitted) return fitted;

  const firstSentence = normalized.split(/(?<=[.!?])\s+/)[0] ?? normalized;
  let prefix = "";
  for (const word of firstSentence.split(" ")) {
    const candidate = prefix ? `${prefix} ${word}` : word;
    if (candidate.length > max - 1) break;
    prefix = candidate;
  }
  return prefix ? `${prefix}…` : "…";
}

interface SceneDraft {
  id: string;
  kind: ExplainerScene["kind"];
  label: string;
  texts: string[];
  onScreenText: string[];
  visual?: ExplainerVisualShape;
  motionLevel: ExplainerScene["motionLevel"];
  accessibilityDescription: string;
  lessonFactRefs: string[];
  /** Cues droppable under the >110s flex rule, from the end (design §6). */
  optionalCueIndexes?: number[];
  /** worked_example: the keyed step this scene narrates (C03). */
  narratedStepId?: string;
}

function finalizeScene(draft: SceneDraft, msPerWord: number, settle: number): ExplainerScene[] {
  const cueTexts = draft.texts.flatMap(narrationCues);
  const parts: string[][] = [];
  for (let i = 0; i < cueTexts.length; i += MAX_SCENE_CUES) {
    parts.push(cueTexts.slice(i, i + MAX_SCENE_CUES));
  }

  return parts.map((texts, partIndex) => {
    let at = 0;
    const cues = texts.map((text) => {
      const durationMs = cueDurationFor(text, msPerWord);
      const cue = { atMs: at, durationMs, text };
      at += durationMs;
      return cue;
    });
    return {
      id: partIndex === 0 ? draft.id : `${draft.id}-${partIndex + 1}`,
      kind: draft.kind,
      label: draft.label,
      durationMs: at + settle,
      cues,
      onScreenText: draft.onScreenText,
      ...(draft.visual ? { visual: draft.visual } : {}),
      motionLevel: draft.motionLevel,
      accessibilityDescription: draft.accessibilityDescription,
      lessonFactRefs: draft.lessonFactRefs,
      ...(partIndex === 0 && draft.narratedStepId ? { narratedStepId: draft.narratedStepId } : {}),
    };
  });
}

/** Trim to a whole clause that fits, or return null (never mid-word cuts). */
function asKeyIdea(text: string | undefined): string | null {
  if (!text) return null;
  const clause = text.split(/(?<=[.!?])\s+/)[0]?.trim() ?? "";
  if (!clause || clause.length > 120) return null;
  return clause;
}

function pick(profile: ExplainerProfile, standard: string, simple?: string): string {
  return profile.simplifiedCopy && simple ? simple : standard;
}

/**
 * The on-screen vocabulary glossary shows short TERMS, not their definitions.
 * A lesson's `teach.vocab` may carry either a bare term or a
 * `term — definition` gloss (the full gloss belongs on `onScreenText`,
 * which allows more room); the glossary chip takes the term before the first
 * dash separator. This is the real vocabulary word, never a truncated or
 * degraded caption. A bare term with no separator is returned unchanged, so a
 * genuinely malformed >40-char term still fails the schema closed rather than
 * being silently mangled.
 */
function glossaryTerm(entry: string): string {
  const term = entry.split(/\s+[—–-]\s+/)[0]?.trim();
  return term && term.length > 0 ? term : entry.trim();
}

// ---------------------------------------------------------------------------
// Composition
// ---------------------------------------------------------------------------

export function composeExplainerScript(input: ComposeExplainerInput): ExplainerScript {
  const { lesson, tutor } = input;
  const { profile, earlyReader, msPerWord } = explainerNarrationFor(input.profile, input.overviewLevel);
  const settle = settleMs(profile);

  const teach = lesson.steps.find((s) => s.kind === "teach");
  const worked =
    lesson.steps.find((s) => s.kind === "guided" && (s.choices ?? []).some((c) => c.correct)) ??
    lesson.steps.find((s) => s.kind === "mcq" && (s.choices ?? []).some((c) => c.correct));
  const codeStep = lesson.steps.find((s) => s.kind === "order" && s.runLine && s.visual === undefined);
  const demonstration = lesson.steps.find((s) => s.kind === "demonstration");

  const drafts: SceneDraft[] = [];

  // 1 · Welcome (design anchor: "Hi, it's Nova! Today is about …")
  drafts.push({
    id: "sc-welcome",
    kind: "tutor_intro",
    label: "Welcome",
    texts: [
      pick(profile, `Hi, it's ${tutor.name}!`, `Hi! I'm ${tutor.name}.`),
      profile.confidenceGoal
        ? "You've got this — one step at a time."
        : pick(profile, `Today is about ${lesson.title}.`, `Today: ${lesson.title}.`),
      ...(profile.confidenceGoal ? [pick(profile, `Today is about ${lesson.title}.`, `Today: ${lesson.title}.`)] : []),
    ],
    onScreenText: lesson.title.length <= 60 ? [lesson.title] : [],
    visual: { type: "tutor", emoji: tutor.emoji },
    motionLevel: "gentle",
    accessibilityDescription: fitDescription(
      `${tutor.name} the tutor waves hello. The lesson title reads: ${lesson.title}.`,
      400,
    ),
    lessonFactRefs: ["title"],
  });

  // 2 · Goal — mirrors WelcomeCard's byEnd verbatim.
  drafts.push({
    id: "sc-goal",
    kind: "objective",
    label: "Goal",
    texts: [lesson.byEnd, "That's our goal today."],
    onScreenText: [],
    visual: { type: "goalCard", text: lesson.byEnd },
    motionLevel: "gentle",
    accessibilityDescription: fitDescription(`A goal card with a check mark. It reads: ${lesson.byEnd}`, 400),
    lessonFactRefs: ["byEnd"],
    optionalCueIndexes: [1],
  });

  // 3 · You already know — chips from lesson.already (droppable for fast).
  if (lesson.already.length > 0) {
    const items = lesson.already.slice(0, 3);
    drafts.push({
      id: "sc-know",
      kind: "prior_knowledge",
      label: "You already know",
      texts: [
        "Let's start with what you already know.",
        ...items.slice(0, 2).map((item) => sentenceize(item)),
      ],
      onScreenText: [],
      visual: { type: "chips", items },
      motionLevel: "gentle",
      accessibilityDescription: fitDescription(
        `Things you already know, shown as check marks: ${items.join(", ")}.`,
        400,
      ),
      lessonFactRefs: items.map((_, i) => `already[${i}]`),
      optionalCueIndexes: [2],
    });
  }

  // 4 · The big idea — from the teach step (chunking may split it in two).
  if (!teach) {
    throw new ExplainerComposeError("compose_failed", "lesson has no teach step to build the concept scene from");
  }
  const teachRef = `steps[${lesson.steps.indexOf(teach)}]`;
  const conceptIntro = pick(profile, teach.prompt, teach.simplePrompt);
  const chunks = (teach.chunks ?? []).slice(0, 4);
  const conceptVisual = visualOf(teach);
  const conceptDescription = fitDescription(
    describeVisual(conceptVisual) ?? `${teach.title ?? "The big idea"}: ${conceptIntro}`,
    400,
  );
  const conceptTexts = [conceptIntro, ...chunks];
  const conceptVocab = (teach.vocab ?? []).slice(0, 3);

  if (profile.chunking && conceptTexts.length > 2) {
    const mid = Math.ceil(conceptTexts.length / 2);
    drafts.push({
      id: "sc-concept-a",
      kind: "concept",
      label: "The big idea",
      texts: conceptTexts.slice(0, mid),
      onScreenText: conceptVocab,
      visual: conceptVisual,
      motionLevel: "standard",
      accessibilityDescription: conceptDescription,
      lessonFactRefs: [teachRef],
    });
    drafts.push({
      id: "sc-concept-b",
      kind: "concept",
      label: "One more idea",
      texts: conceptTexts.slice(mid),
      onScreenText: [],
      visual: conceptVisual,
      motionLevel: "standard",
      accessibilityDescription: conceptDescription,
      lessonFactRefs: [teachRef],
    });
  } else {
    drafts.push({
      id: "sc-concept",
      kind: "concept",
      label: "The big idea",
      texts: conceptTexts,
      onScreenText: conceptVocab,
      visual: conceptVisual,
      motionLevel: "standard",
      accessibilityDescription: conceptDescription,
      lessonFactRefs: [teachRef],
    });
  }

  // 5 · Worked example — the guided step, presented (never quizzed).
  if (worked) {
    const workedRef = `steps[${lesson.steps.indexOf(worked)}]`;
    const answer = (worked.choices ?? []).find((c) => c.correct);
    const workedVisual = visualOf(worked) ?? compareVisual(worked);
    drafts.push({
      id: "sc-worked",
      kind: "worked_example",
      label: "Worked example",
      texts: [
        pick(profile, worked.prompt, worked.simplePrompt),
        "Let's think it through together.",
        ...(answer ? [`The answer: ${answer.t}.`] : []),
        ...(worked.feedbackRight ? [worked.feedbackRight] : []),
      ],
      onScreenText: [],
      visual: workedVisual,
      motionLevel: "standard",
      accessibilityDescription: fitDescription(
        describeVisual(workedVisual) ?? `A worked example, solved step by step: ${worked.prompt}`,
        400,
      ),
      lessonFactRefs: [workedRef],
      optionalCueIndexes: worked.feedbackRight ? [3] : [],
      // C03: the narrated key. This step's later attempt is guided practice
      // (see `classifyPracticeEvidence` in @aivo/lesson-shell), never a fresh
      // independent assessment of the very answer the learner was just told.
      ...(answer ? { narratedStepId: worked.id } : {}),
    });
  } else if (codeStep) {
    const ref = `steps[${lesson.steps.indexOf(codeStep)}]`;
    const blocks = (codeStep.choices ?? []).map((c) => c.t).slice(0, 8);
    drafts.push({
      id: "sc-worked",
      kind: "worked_example",
      label: "Worked example",
      texts: [
        pick(profile, codeStep.prompt, codeStep.simplePrompt),
        "Watch the blocks run in order.",
        ...(codeStep.runLine ? [`The computer shows: ${codeStep.runLine}`] : []),
      ],
      onScreenText: [],
      visual: blocks.length > 0 ? { type: "codeTrace", blocks, runLine: codeStep.runLine } : undefined,
      motionLevel: "standard",
      accessibilityDescription: `Code blocks light up one at a time, in the order they run.`,
      lessonFactRefs: [ref],
    });
  } else if (demonstration) {
    // Studio demonstrations are already-served material without an attached task or key.
    drafts.push({
      id: "sc-worked",
      kind: "worked_example",
      label: "Look at an example",
      texts: [demonstration.prompt, ...(demonstration.chunks ?? [])],
      onScreenText: [],
      motionLevel: "gentle",
      accessibilityDescription: "The tutor reads an example from the lesson material.",
      lessonFactRefs: [`steps[${lesson.steps.indexOf(demonstration)}]`],
    });
  } else {
    throw new ExplainerComposeError(
      "compose_failed",
      "lesson has no guided/mcq step with a correct choice to build the worked example from",
    );
  }

  // 6 · Watch out — hints[0] of the worked step as the misconception seed;
  //     gentle encouragement when the lesson carries no hint.
  const hintSeed = worked?.hints?.[0] ?? teach.hints?.[0];
  if (hintSeed) {
    drafts.push({
      id: "sc-watchout",
      kind: "misconception",
      label: "Watch out",
      texts: ["Careful — here's a common mix-up.", hintSeed],
      onScreenText: [],
      motionLevel: "gentle",
      accessibilityDescription: fitDescription(`A watch-out card. It reads: ${hintSeed}`, 400),
      lessonFactRefs: [worked?.hints?.[0] ? `steps[${lesson.steps.indexOf(worked!)}].hints[0]` : `${teachRef}.hints[0]`],
    });
  } else {
    drafts.push({
      id: "sc-encourage",
      kind: "encouragement",
      label: "You can do this",
      texts: ["Tricky at first is normal.", "We go at your speed."],
      onScreenText: [],
      motionLevel: "gentle",
      accessibilityDescription: "An encouragement card with a calm heart shape.",
      lessonFactRefs: ["title"],
    });
  }

  // 7 · Remember — ≤3 key ideas, the same list the completion state shows.
  const keyIdeas = [asKeyIdea(chunks[0]), asKeyIdea(chunks[1]), asKeyIdea(hintSeed ?? lesson.byEnd)]
    .filter((v): v is string => v != null)
    .filter((v, i, arr) => arr.indexOf(v) === i)
    .slice(0, 3);
  if (keyIdeas.length > 0) {
    drafts.push({
      id: "sc-recap",
      kind: "recap",
      label: "Remember",
      texts: ["Remember:", ...keyIdeas.slice(0, 2)],
      onScreenText: [],
      visual: { type: "keyIdeas", items: keyIdeas },
      motionLevel: "gentle",
      accessibilityDescription: fitDescription(`Key ideas to remember: ${keyIdeas.join(" · ")}`, 400),
      lessonFactRefs: [teachRef],
      optionalCueIndexes: [2],
    });
  }

  // 8 · Let's go — always ends on the transition line; never a quiz,
  //     grade, countdown or confetti (design §6 ending contract).
  drafts.push({
    id: "sc-go",
    kind: "lesson_transition",
    label: "Let's go",
    texts: ["You're ready. Let's try it together!"],
    onScreenText: [],
    visual: { type: "tutor", emoji: tutor.emoji },
    motionLevel: "gentle",
    accessibilityDescription: fitDescription(`${tutor.name} points forward toward the first lesson stage.`, 400),
    lessonFactRefs: ["nextUp"],
  });

  // ---- Described-narration variant (design §19) ---------------------------
  // audioDescriptionPreferred weaves each scene's visual description INTO
  // the narration as a leading cue — one voice, no channel switching —
  // wherever the visual carries information the narration doesn't already
  // speak. When no scene needs describing, the variant is identical to the
  // standard render (served without duplication: same fingerprint inputs
  // would still differ, but the content converges by construction).
  const woven = profile.audioDescriptionPreferred
    ? drafts.map((d) => {
        const description = describedNarrationCue(d);
        if (!description) return d;
        return {
          ...d,
          texts: [description, ...d.texts],
          optionalCueIndexes: d.optionalCueIndexes?.map((i) => i + 1),
        };
      })
    : drafts;

  // ---- Timeline assembly + duration policy (clamp 75–110s) ----------------
  let scenes = woven.flatMap((d) => finalizeScene(d, msPerWord, settle));
  let total = scenes.reduce((a, s) => a + s.durationMs, 0);

  if (total > EXPLAINER_MAX_DURATION_MS) {
    // Flex rule 1: drop optional cues from the end (never from the spine's
    // core narration, never a described-narration cue — access isn't
    // optional).
    const trimmed = woven.map((d) => ({
      ...d,
      texts: d.texts.filter((_, i) => !(d.optionalCueIndexes ?? []).includes(i)),
    }));
    scenes = trimmed.flatMap((d) => finalizeScene(d, msPerWord, settle));
    total = scenes.reduce((a, s) => a + s.durationMs, 0);
  }
  if (total > EXPLAINER_MAX_DURATION_MS) {
    // Flex rule 2: tighten settles down to 60% before giving up.
    const tightSettle = Math.round(settle * 0.6);
    scenes = woven.flatMap((d) => finalizeScene(d, msPerWord, tightSettle));
    total = scenes.reduce((a, s) => a + s.durationMs, 0);
  }
  if (total < EXPLAINER_MIN_DURATION_MS) {
    // Short lessons breathe: distribute the shortfall as extra stillness
    // (never stretched narration, never a mandatory wait). Exact spread —
    // the remainder lands on the final settled frame.
    const deficit = EXPLAINER_MIN_DURATION_MS - total;
    const perScene = Math.floor(deficit / scenes.length);
    const remainder = deficit - perScene * scenes.length;
    scenes = scenes.map((s, i) => ({
      ...s,
      durationMs: s.durationMs + perScene + (i === scenes.length - 1 ? remainder : 0),
    }));
    total = scenes.reduce((a, s) => a + s.durationMs, 0);
  }
  if (total > EXPLAINER_MAX_DURATION_MS) {
    throw new ExplainerComposeError(
      "duration_out_of_policy",
      `composed timeline ${total}ms exceeds the ${EXPLAINER_MAX_DURATION_MS}ms policy ceiling`,
    );
  }

  const transcript: TranscriptBlock[] = [];
  let startMs = 0;
  for (const scene of scenes) {
    transcript.push({
      sceneId: scene.id,
      label: scene.label,
      startMs,
      text: scene.cues.map((c) => c.text).join(" "),
      description: scene.accessibilityDescription,
    });
    startMs += scene.durationMs;
  }

  const script: ExplainerScript = {
    schemaVersion: EXPLAINER_SCHEMA_VERSION,
    composerVersion: EXPLAINER_COMPOSER_VERSION,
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
    targetDurationMs: EXPLAINER_TARGET_DURATION_MS,
    totalDurationMs: total,
    scenes,
    keyIdeas,
    vocabulary: conceptVocab.map(glossaryTerm),
    transcript,
  };

  // ---- Gates: schema (strict), then the learner-safety audit --------------
  const parsed = explainerScriptSchema.safeParse(script);
  if (!parsed.success) {
    const issuePath = parsed.error.issues[0]?.path.join(".") ?? "unknown";
    throw new ExplainerComposeError(
      "schema_invalid",
      `composed script failed schema validation at ${issuePath}`,
    );
  }
  try {
    assertLearnerSafeStrings({
      scenes: script.scenes.map((s) => ({
        label: s.label,
        cues: s.cues.map((c) => c.text),
        onScreenText: s.onScreenText,
        accessibilityDescription: s.accessibilityDescription,
      })),
      keyIdeas: script.keyIdeas,
      vocabulary: script.vocabulary,
      transcript: script.transcript,
      lessonTitle: script.lessonTitle,
      objective: script.objective,
    });
  } catch (err) {
    if (err instanceof ExplainerSafetyError) {
      throw new ExplainerComposeError("forbidden_vocabulary", err.message);
    }
    throw err;
  }

  return parsed.data;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Visual kinds whose content the narration does not already speak. */
const DESCRIBABLE_VISUALS: ReadonlySet<string> = new Set(["bars", "sentence", "scene", "compare", "codeTrace"]);

/**
 * The leading described-narration cue for a scene, or null when the scene
 * needs no describing (no visual, decorative visual, narration already
 * carries it) or cannot fit one (cue length/count limits — the transcript
 * still carries the description either way).
 */
function describedNarrationCue(draft: SceneDraft): string | null {
  if (!draft.visual || !DESCRIBABLE_VISUALS.has(draft.visual.type)) return null;
  const description = describeVisual(draft.visual);
  if (!description || description.length > 220) return null;
  if (draft.texts.length >= 6) return null;
  return description;
}

function sentenceize(item: string): string {
  const trimmed = item.trim().replace(/[.!?]+$/, "");
  if (/^you /i.test(trimmed)) return `${trimmed}.`;
  const lowered = trimmed.charAt(0).toLowerCase() + trimmed.slice(1);
  return `You already know about ${lowered}.`;
}

function visualOf(step: ExplainerLessonStepSource): ExplainerVisualShape | undefined {
  const v = step.visual;
  if (!v) return undefined;
  if (v.type === "bars") return { type: "bars", bars: v.bars.map((b) => ({ den: b.den, fill: b.fill, label: b.label })) };
  if (v.type === "sentence") return { type: "sentence", words: v.words, ...(v.hot ? { hot: v.hot } : {}) };
  if (v.type === "passage") {
    // Preview the passage as its authored opening sentence — real lesson text,
    // never a summary the composer invented. Longer passages stay in the
    // lesson itself; the explainer is a look-ahead, not the reading.
    const opening = v.sentences[v.narrated?.[0] ?? 0] ?? v.sentences[0];
    return opening ? { type: "sentence", words: opening.split(/\s+/).filter(Boolean) } : undefined;
  }
  return { type: "scene", emoji: v.emoji, caption: v.caption };
}

function compareVisual(step: ExplainerLessonStepSource): ExplainerVisualShape | undefined {
  const choices = step.choices ?? [];
  const answer = choices.find((c) => c.correct);
  const other = choices.find((c) => !c.correct);
  if (!answer || !other) return undefined;
  return { type: "compare", left: other.t, right: answer.t, verdict: `The answer: ${answer.t}` };
}

function describeVisual(visual: ExplainerVisualShape | undefined): string | null {
  if (!visual) return null;
  switch (visual.type) {
    case "bars":
      return `Bars shown side by side: ${visual.bars
        .map((b) => `${b.label} with ${b.fill} of ${b.den} pieces shaded`)
        .join(", ")}.`;
    case "sentence":
      return `A sentence to read: ${visual.words.join(" ")}`;
    case "scene":
      return visual.caption;
    case "compare":
      return `Two choices side by side: ${visual.left} and ${visual.right}. ${visual.verdict}.`;
    case "codeTrace":
      return `Code blocks in order: ${visual.blocks.join(", ")}.${visual.runLine ? ` The output line reads: ${visual.runLine}` : ""}`;
    case "goalCard":
      return `A goal card. It reads: ${visual.text}`;
    case "chips":
      return `Check-mark chips: ${visual.items.join(", ")}.`;
    case "keyIdeas":
      return `Key idea cards: ${visual.items.join(" · ")}`;
    case "tutor":
      return "The tutor mascot.";
    default:
      return null;
  }
}
