/**
 * StagePlan builder — turns the AI-generated lesson *content* (prose/markdown
 * from ai-svc) into the structured `stagePlan.beats` the Tutor Stage runtime
 * renders. Without this, `generatedContent.raw` is stored as a string the stage
 * runner cannot render, so every lesson failed closed with EMPTY_STAGE_PLAN.
 *
 * The builder is deterministic and pure (no IO) so it is unit-testable and
 * produces a plan that passes `validateStagePlan`: a `title` + `objective`, a
 * sequence of "teach" beats carrying the real generated narration, and
 * dignity-first "check" beats (voice + non-punitive choice) that capture a
 * learning signal without grading. Surfaces use the supported renderer types
 * (`voice_response`, `choice_grid`) and always declare `accessibility.altText`.
 *
 * Functioning-level guards: low/non-verbal/pre-symbolic learners get shorter
 * narration and fewer beats, and the plan records the applied accommodations so
 * the validator's profile-adaptation check passes.
 *
 * Grading contract (F05): when the generated content yields verifiable recall
 * items, the plan carries SERVER-HELD answer keys (`choices[].correct` +
 * `surface.gradingKey`) on dedicated `recall-*` beats, so the completion
 * validator (mastery-observation-contract.ts `gradeAgainstServedItem`) can
 * re-grade responses against what this service served. Keys never reach a
 * client: every wire read must pass the stored plan through
 * `redactStagePlanForClient`. The closing dignity-first self-rating stays
 * ungraded by design, and a plan whose content yields no verifiable item
 * stays honestly ungradable (`grading.gradableBeatIds` empty) — the stage
 * then completes with servedGradableItems=0 and mastery does not move.
 */

import type { LearnerSupportProfile } from "@aivo/pedagogy";
import { lessonSupportFor } from "./learner-support-profile.js";

export interface StagePlanBeatSurface {
  id: string;
  type: "voice_response" | "choice_grid" | "scratchpad";
  prompt: string;
  accessibility: { altText: string; keyboardAlternative: boolean; reduceMotionSafe: boolean };
  /** `correct` is the SERVER-HELD answer key — stripped by redactStagePlanForClient. */
  choices?: Array<{ id: string; label: string; correct?: boolean }>;
  /** Present on server-gradable beats only; names the rubric the key grades under. */
  gradingKey?: { kind: "recall_cloze"; rubricVersion: string };
  /** Scratchpad surfaces: ink capture is mandatory (validator contract). */
  scratchpad?: { enabled: boolean };
  capture?: { inkStrokes: boolean; captureInk: boolean; scratchPadMode?: string; scratchPadTemplate?: string };
}

export interface StagePlanBeat {
  id: string;
  type: "teach" | "interaction";
  narration: string;
  surface: StagePlanBeatSurface;
}

export interface BuiltStagePlan {
  title: string;
  objective: string;
  beats: StagePlanBeat[];
  accommodationsApplied: string[];
  generatedFrom: "lesson_content";
  /**
   * Server-held grading contract: which beats the completion validator can
   * grade, and under which rubric version. rubricVersion null ⇔ no beat
   * carries a key ⇔ the stage is honestly ungradable.
   */
  grading: { rubricVersion: string | null; gradableBeatIds: string[] };
}

/** Rubric version stamped on server-keyed recall items (exact-recall of served content). */
export const RECALL_RUBRIC_VERSION = "recall-cloze/1";

const MAX_RECALL_CHECKS = 2;

/** Function words never blanked and never offered as distractors. */
const STOPWORDS = new Set([
  "about", "above", "after", "again", "along", "also", "always", "another",
  "answer", "around", "because", "been", "before", "being", "below", "between",
  "both", "called", "cannot", "check", "could", "does", "doing", "down", "each",
  "even", "every", "explore", "first", "from", "gets", "goes", "going", "have",
  "having", "here", "into", "just", "keep", "know", "learn", "lesson", "lets",
  "like", "look", "made", "make", "makes", "many", "means", "more", "most",
  "much", "must", "need", "next", "only", "other", "over", "part", "parts",
  "ready", "really", "same", "says", "should", "show", "shows", "some", "such",
  "sure", "take", "than", "that", "their", "them", "then", "there", "these",
  "they", "thing", "things", "think", "this", "those", "through", "time",
  "today", "together", "under", "until", "used", "uses", "using", "very",
  "want", "well", "were", "what", "when", "where", "which", "while", "will",
  "with", "word", "words", "work", "would", "your",
]);

const WORD_RE = /[A-Za-z][A-Za-z'-]{3,}/g;

/** Significant (blankable) terms of a text, lowercased, first-appearance order. */
function significantTerms(text: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const match of text.match(WORD_RE) ?? []) {
    const term = match.toLowerCase();
    if (STOPWORDS.has(term) || seen.has(term)) continue;
    seen.add(term);
    out.push(term);
  }
  return out;
}

function sentencesOf(segment: string): string[] {
  return segment
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

/** Blank the first whole-word occurrence of `term` (case-insensitive). */
function blankTerm(sentence: string, term: string): string | null {
  const re = new RegExp(`\\b${term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
  if (!re.test(sentence)) return null;
  return sentence.replace(re, "____");
}

interface RecallCandidate {
  sentence: string;
  blanked: string;
  term: string;
  distractors: [string, string];
}

/**
 * Deterministic server-keyed recall items from the served narration. The
 * question is "which word did the lesson use here?", so the correct answer
 * is verifiable by construction (it is what the served sentence said);
 * distractors are lesson terms that do NOT appear in the blanked sentence,
 * so they can never also be "what the sentence said". Content that yields
 * fewer than two distractors yields NO item — never a fabricated one.
 */
function recallCandidates(teachSegments: string[], max: number): RecallCandidate[] {
  const allTerms = significantTerms(teachSegments.join(" "));
  const out: RecallCandidate[] = [];
  const usedTerms = new Set<string>();
  for (const segment of teachSegments) {
    if (out.length >= max) break;
    for (const sentence of sentencesOf(segment)) {
      if (sentence.length < 20 || sentence.length > 240) continue;
      const sentenceTerms = significantTerms(sentence).filter((t) => !usedTerms.has(t));
      if (sentenceTerms.length === 0) continue;
      // Longest term first: most content-bearing, deterministic tiebreak on order.
      const term = [...sentenceTerms].sort((a, b) => b.length - a.length || sentenceTerms.indexOf(a) - sentenceTerms.indexOf(b))[0]!;
      const inSentence = new Set(significantTerms(sentence));
      // No inflected twins of the key ("fraction"/"fractions") — a near-
      // homograph distractor would make exact recall needlessly ambiguous.
      const twin = (a: string, b: string) => a === `${b}s` || b === `${a}s` || a === `${b}es` || b === `${a}es`;
      const distractors = allTerms
        .filter((t) => t !== term && !inSentence.has(t) && !twin(t, term))
        .slice(0, 2);
      if (distractors.length < 2) continue;
      const blanked = blankTerm(sentence, term);
      if (!blanked) continue;
      usedTerms.add(term);
      out.push({ sentence, blanked, term, distractors: [distractors[0]!, distractors[1]!] });
      break; // one item per segment
    }
  }
  return out;
}

function recallBeat(candidate: RecallCandidate, index: number): StagePlanBeat {
  // Alphabetical option order: deterministic, and the key position varies
  // with content instead of always sitting first.
  const labels = [candidate.term, ...candidate.distractors].sort((a, b) => a.localeCompare(b));
  const choices = labels.map((label, i) => ({
    id: `opt-${i + 1}`,
    label,
    correct: label === candidate.term,
  }));
  const prompt = `Which word completes this sentence from the lesson? “${candidate.blanked}”`;
  return {
    id: `recall-${index + 1}`,
    type: "interaction",
    narration: "Quick check — which word did the lesson use?",
    surface: {
      id: `surface-recall-${index + 1}`,
      type: "choice_grid",
      prompt,
      accessibility: {
        altText: `Choose the word that completes the lesson sentence: ${candidate.blanked}`,
        keyboardAlternative: true,
        reduceMotionSafe: true,
      },
      choices,
      gradingKey: { kind: "recall_cloze", rubricVersion: RECALL_RUBRIC_VERSION },
    },
  };
}

/**
 * P2 (D02): one serve pin per gradable surface, in the shape
 * tutor_served_surfaces persists. Only a surface whose SERVER-HELD key names
 * exactly one correct choice is pin-eligible — anything else stays honestly
 * unpinned (and therefore unscored by the pinned-submission consumer).
 */
export interface ServedSurfaceSpec {
  surfaceId: string;
  /** The beat the surface belongs to — the submit's segment binding. */
  segmentId: string;
  scoring: { mode: "exact"; correctAnswer: string };
}

export function servedSurfaceSpecsFrom(beats: unknown[]): ServedSurfaceSpec[] {
  const out: ServedSurfaceSpec[] = [];
  for (const raw of beats) {
    const beat = raw as Partial<StagePlanBeat> | null;
    const surface = beat?.surface;
    if (!surface || typeof surface.id !== "string" || typeof beat?.id !== "string") continue;
    if (!surface.gradingKey || !Array.isArray(surface.choices)) continue;
    const correct = surface.choices.filter((c) => c && c.correct === true && typeof c.id === "string");
    if (correct.length !== 1) continue;
    out.push({
      surfaceId: surface.id,
      segmentId: beat.id,
      scoring: { mode: "exact", correctAnswer: correct[0]!.id },
    });
  }
  return out;
}

const KEY_FIELDS = new Set(["correct", "correctAnswer", "gradingKey"]);

function stripKeysDeep(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stripKeysDeep);
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (KEY_FIELDS.has(k)) continue;
      out[k] = stripKeysDeep(v);
    }
    return out;
  }
  return value;
}

/**
 * Wire-safe projection of a stored stage plan: strips every answer-key field
 * (`correct`, `correctAnswer`, `gradingKey` at any depth, plus the plan-level
 * `grading` contract) so keys stay server-side. Every route that returns a
 * stored plan to a client MUST pass it through here; contentVersion is still
 * computed over the STORED (keyed) beats, and the client echoes the issued
 * value, so redaction never breaks the completion contract.
 */
export function redactStagePlanForClient<T>(plan: T): T {
  if (!plan || typeof plan !== "object") return plan;
  const stripped = stripKeysDeep(plan) as Record<string, unknown>;
  delete stripped.grading;
  return stripped as T;
}

/** Strip markdown ornamentation and collapse whitespace to readable narration. */
function clean(block: string): string {
  return block
    .replace(/```[\s\S]*?```/g, " ") // code fences
    .replace(/^[#>\s]+/gm, "")        // header / quote markers
    .replace(/^[-*+]\s+/gm, "")       // bullet markers
    .replace(/[*_`]+/g, "")            // emphasis markers
    .replace(/\s+/g, " ")
    .trim();
}

/** Break content into readable segments by blank lines / markdown headers. */
function segments(content: string): string[] {
  const blocks = content
    .split(/\n\s*\n|\n(?=#{1,6}\s)/g)
    .map(clean)
    .filter((b) => b.length > 0);
  return blocks;
}

/** Cap a segment to a sentence boundary under `max` characters. */
function cap(text: string, max: number): string {
  if (text.length <= max) return text;
  const slice = text.slice(0, max);
  const lastStop = Math.max(slice.lastIndexOf(". "), slice.lastIndexOf("! "), slice.lastIndexOf("? "));
  return (lastStop > max * 0.5 ? slice.slice(0, lastStop + 1) : slice.trimEnd()) + "…";
}

export interface BuildStagePlanOptions {
  subject: string;
  topic?: string;
  /** Legacy level; read only when there is no support profile (CC5, D1). */
  functioningLevel?: string;
  supportProfile?: LearnerSupportProfile | null;
  /** Accommodations an adult chose, as tokens (simplified_language, reduced_choices...). */
  adultAccommodations?: readonly string[];
}

export function buildStagePlan(content: string, opts: BuildStagePlanOptions): BuiltStagePlan {
  // CC5 (D1): text length and recall follow the support profile's reading
  // load and academic target. A communication mode or access method changes
  // neither; the legacy level shortens text and drops recall only for
  // PRE_SYMBOLIC, the observational placement.
  const support = lessonSupportFor({
    subject: opts.subject,
    supportProfile: opts.supportProfile ?? null,
    functioningLevel: opts.functioningLevel ?? null,
    adultAccommodations: opts.adultAccommodations,
  });
  const reduced = support.shortText;
  const maxTeach = reduced ? 3 : 5;
  const maxLen = reduced ? 200 : 360;
  const topic = (opts.topic && opts.topic.trim()) || `Introduction to ${opts.subject}`;

  const raw = segments(content || "");
  // Fall back to a single intro segment if the model returned nothing usable, so
  // the stage always has at least one teach beat to render.
  const teachSegments = (raw.length ? raw : [`Let's explore ${topic}.`]).slice(0, maxTeach);

  const beats: StagePlanBeat[] = teachSegments.map((seg, i) => {
    const narration = cap(seg, maxLen);
    const last = i === teachSegments.length - 1;
    return {
      id: `teach-${i + 1}`,
      type: "teach",
      narration,
      surface: {
        id: `surface-teach-${i + 1}`,
        type: "voice_response",
        prompt: last ? "Say or tap what stood out to you." : "Ready to keep going? Say “next” or tap continue.",
        accessibility: {
          altText: narration,
          keyboardAlternative: true,
          reduceMotionSafe: true,
        },
      },
    };
  });

  // Server-keyed recall checks (F05 grading contract): exact-recall items
  // over the narration just served, gradable only against the keys held
  // here. Skipped when the subject's target is early learning, which is
  // observed rather than tested on recall of text; those plans stay honestly
  // ungradable. A learner who uses AAC, eye gaze or a switch keeps them:
  // the items are choices, answered with whatever access the learner uses.
  const recallBeats = support.recallGradable
    ? recallCandidates(beats.map((b) => b.narration), MAX_RECALL_CHECKS).map(recallBeat)
    : [];
  beats.push(...recallBeats);

  // Show-your-work scratch pad beat: subjects whose topics require visible
  // work (the validator's subject-derived surface requirements — math
  // computation always, science diagrams, ELA sentence work) get a durable
  // scratch pad interaction before the closing check. Mode/template come
  // from the shared @aivo/scratch-pad registry so every tutor behaves the
  // same. Skipped for reduced profiles only when narration was already cut
  // to the minimum? No — motor access is independent of verbal level; the
  // pad ships with keyboard/AAC alternatives, so it is always safe to offer.
  const scratchPad = scratchPadBeatFor(opts.subject, opts.topic ?? "");
  if (scratchPad) beats.push(scratchPad);

  // Dignity-first closing check — captures a self-rating signal, never graded.
  beats.push({
    id: "check-1",
    type: "interaction",
    narration: `How did ${topic} feel?`,
    surface: {
      id: "surface-check-1",
      type: "choice_grid",
      prompt: "How did that feel?",
      accessibility: {
        altText: "Choose how the lesson felt: I've got it, a little tricky, or show me again.",
        keyboardAlternative: true,
        reduceMotionSafe: true,
      },
      choices: [
        { id: "got_it", label: "I’ve got it!" },
        { id: "a_little_tricky", label: "A little tricky" },
        { id: "show_again", label: "Show me again" },
      ],
    },
  });

  return {
    title: topic,
    objective: `Build understanding of ${topic} in ${opts.subject}.`,
    beats,
    accommodationsApplied: reduced
      ? ["shortened_narration", "reduced_beat_count", "voice_and_choice_parity"]
      : ["voice_and_choice_parity"],
    generatedFrom: "lesson_content",
    grading: {
      rubricVersion: recallBeats.length > 0 ? RECALL_RUBRIC_VERSION : null,
      gradableBeatIds: recallBeats.map((b) => b.id),
    },
  };
}

/** Subject/topic → scratch pad beat (mode + template from the shared registry). */
function scratchPadBeatFor(subject: string, topic: string): StagePlanBeat | null {
  const subj = subject.toLowerCase();
  const t = topic.toLowerCase();
  let mode: string | null = null;
  let template = "blank";
  let prompt = "Show your work here.";
  if (subj === "math") {
    mode = "math_grid";
    template = "math_grid";
    prompt = `Show your work for ${topic || "this problem"}.`;
    if (/geometry|shape|angle|polygon|circle/.test(t)) {
      mode = "geometry";
      template = "geometry_grid";
      prompt = `Draw the shapes for ${topic}.`;
    }
  } else if (subj === "science") {
    mode = "science_diagram";
    template = "science_diagram_blank";
    prompt = `Draw and label a diagram for ${topic || "what you observed"}.`;
  } else if (subj === "ela" && /writ|sentence|paragraph|letter|spell/.test(t)) {
    mode = "sentence_writing";
    template = "primary_lines";
    prompt = `Write your ideas about ${topic}.`;
  }
  if (!mode) return null;
  const narration = prompt;
  return {
    id: "scratch-pad-1",
    type: "interaction",
    narration,
    surface: {
      id: "surface-scratch-pad-1",
      type: "scratchpad",
      prompt,
      accessibility: {
        altText: `Scratch pad: ${prompt} A typed alternative is available.`,
        keyboardAlternative: true,
        reduceMotionSafe: true,
      },
      scratchpad: { enabled: true },
      capture: { inkStrokes: true, captureInk: true, scratchPadMode: mode, scratchPadTemplate: template },
    },
  };
}
