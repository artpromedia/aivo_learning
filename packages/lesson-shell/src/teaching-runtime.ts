/**
 * teaching-runtime/v1: the SERVER side of the teaching-first frontend's
 * backend contract (docs/teaching-first-frontend.md, requests 1–4).
 *
 *   1. Interest picture: which picture variant a teaching segment starts in
 *      (`teachingVariant` on prepare/resume), and the learner's own
 *      "Change picture" / "Use plain" choice, saved per session
 *      (`teaching_variant_chosen`).
 *   2. Durable teaching cursor: `teaching_cursor` events
 *      `{ stepId, segmentId, stage, beat, variant }`, kept on the session and
 *      returned on resume, so another device continues the demonstration
 *      where the learner left it instead of starting it again.
 *   3. Assistance ledger: `teaching_beat_viewed`, `teaching_guided_attempt`,
 *      `teaching_misconception_answered`, `teaching_reteach_viewed`,
 *      `teaching_skipped`, `speak_model_revealed`. All UNSCORED: they are
 *      recorded as help history (durable events + per-step counts on the
 *      session) and never move mastery.
 *   4. Speak model exposure: `speak_model_revealed` puts the speak step on
 *      the session's exposure ledger, so a later answer to it is credited as
 *      modelled practice (the ¼ "shown" tier, guided,
 *      `answer_exposed_by_support`), never as independent evidence.
 *
 * Pure: validation and state transitions only. learning-svc applies them
 * under the session lock; nothing here reads a store or a clock.
 */
import type { LessonShellState } from "./types.js";

export const TEACHING_RUNTIME_VERSION = "teaching-runtime/v1" as const;

/** Picture variants of the teaching segment's fraction-area model. Geometry is identical in every one. */
export const TEACHING_VARIANT_IDS = ["plain", "train_cargo", "orange", "apple"] as const;
export type TeachingVariantId = (typeof TEACHING_VARIANT_IDS)[number];

/** Why the session shows the variant it shows. */
export const TEACHING_VARIANT_SOURCES = ["profile_interest", "learner_choice", "plain"] as const;
export type TeachingVariantSource = (typeof TEACHING_VARIANT_SOURCES)[number];

export interface TeachingVariantSelection {
  variantId: TeachingVariantId;
  source: TeachingVariantSource;
  /** When the learner chose it (ISO); null for the server's initial pick. */
  chosenAt: string | null;
}

export interface TeachingCursor {
  stepId: string;
  segmentId: string | null;
  /** Segment stage the learner is in (e.g. `model`, `guided`, `misconception`, `reteach`, `fresh`). */
  stage: string;
  /** Beat index within the stage (0-based). */
  beat: number;
  variant: TeachingVariantId | null;
  /** Server receive time (ISO). */
  at: string;
}

/** Help history for one step (counts only; nothing here is scored). */
export interface TeachingStepAssistance {
  beatsViewed: number;
  guidedAttempts: number;
  guidedCorrect: number;
  /** Highest hint index used on a guided attempt; null = none. */
  maxGuidedHintIndex: number | null;
  misconceptionAnswered: number;
  reteachViewed: number;
  skipped: boolean;
  speakModelRevealed: boolean;
}

export interface TeachingShellLedger {
  variant: TeachingVariantSelection | null;
  cursor: TeachingCursor | null;
  assistance: Record<string, TeachingStepAssistance>;
}

/** The event types this module owns (all client-postable, all unscored). */
export const TEACHING_SHELL_EVENT_TYPES = [
  "teaching_cursor",
  "teaching_variant_chosen",
  "teaching_beat_viewed",
  "teaching_guided_attempt",
  "teaching_misconception_answered",
  "teaching_reteach_viewed",
  "teaching_skipped",
  "speak_model_revealed",
] as const;
export type TeachingShellEventType = (typeof TEACHING_SHELL_EVENT_TYPES)[number];

export interface TeachingBeatViewedPayload {
  segmentId: string;
  beat: number;
  beatId?: string;
  stage?: string;
}

export interface TeachingGuidedAttemptPayload {
  segmentId: string;
  taskId?: string;
  pickedCount: number;
  correct: boolean;
  hintIndex?: number;
}

export interface TeachingMisconceptionAnsweredPayload {
  segmentId: string;
  claimId?: string;
  correct?: boolean;
}

export interface TeachingReteachViewedPayload {
  segmentId: string;
  taskId?: string;
}

export interface TeachingSkippedPayload {
  segmentId: string;
  stage?: string;
}

export interface TeachingCursorPayload {
  segmentId: string;
  stage: string;
  beat: number;
  variant?: TeachingVariantId;
}

export interface TeachingEventPayloadMap {
  teaching_beat_viewed: TeachingBeatViewedPayload;
  teaching_guided_attempt: TeachingGuidedAttemptPayload;
  teaching_misconception_answered: TeachingMisconceptionAnsweredPayload;
  teaching_reteach_viewed: TeachingReteachViewedPayload;
  teaching_skipped: TeachingSkippedPayload;
  teaching_cursor: TeachingCursorPayload;
}

export type TeachingTelemetryEventType = keyof TeachingEventPayloadMap;

const TEACHING_EVENT_SET: ReadonlySet<string> = new Set(TEACHING_SHELL_EVENT_TYPES);
export function isTeachingShellEventType(t: unknown): t is TeachingShellEventType {
  return typeof t === "string" && TEACHING_EVENT_SET.has(t);
}

/** Events that must name the step they are about (the body's `stepId`). */
const STEP_REQUIRED: ReadonlySet<TeachingShellEventType> = new Set([
  "teaching_cursor",
  "teaching_beat_viewed",
  "teaching_guided_attempt",
  "teaching_misconception_answered",
  "teaching_reteach_viewed",
  "teaching_skipped",
  "speak_model_revealed",
]);

// ---------------------------------------------------------------------------
// Interest → picture variant
// ---------------------------------------------------------------------------

/**
 * Interest slugs the server asks the constraint engine to choose among for a
 * picture variant. The engine applies stop/pause/avoid and fatigue rules; the
 * server never picks a picture from raw profile text.
 */
export const TEACHING_VARIANT_INTEREST_SLUGS = ["apple", "apples", "fruit", "orange", "oranges", "train", "trains", "vehicles"] as const;

/** The picture for an interest slug the engine chose (anything else → plain). */
export function teachingVariantForInterest(slug: string | null | undefined): TeachingVariantId {
  switch (slug) {
    case "train":
    case "trains":
    case "vehicles":
      return "train_cargo";
    case "orange":
    case "oranges":
    case "fruit":
      return "orange";
    case "apple":
    case "apples":
      return "apple";
    default:
      return "plain";
  }
}

/** The picture for a server-realized teaching program's context id (`trains.cargo-panel` → `train_cargo`). */
export function teachingVariantForRealizationContext(contextId: string | null | undefined): TeachingVariantId {
  const head = (contextId ?? "").split(".")[0];
  return head === "trains" ? "train_cargo" : head === "oranges" ? "orange" : head === "apples" ? "apple" : "plain";
}

/**
 * The interest slug a teaching-segment studio understands for a server
 * picture (`variantForInterest` maps it back), or null for plain. Lets a
 * client feed the server's choice into studios that take an interest slug.
 */
export function interestSlugForTeachingVariant(variantId: TeachingVariantId | null | undefined): string | null {
  return variantId === "train_cargo" ? "trains" : variantId === "orange" ? "oranges" : variantId === "apple" ? "apples" : null;
}

export function initialTeachingVariant(variantId: TeachingVariantId): TeachingVariantSelection {
  return { variantId, source: variantId === "plain" ? "plain" : "profile_interest", chosenAt: null };
}

// ---------------------------------------------------------------------------
// Payload validation (the stored payload is the sanitized one)
// ---------------------------------------------------------------------------

export type TeachingPayloadResult =
  | { ok: true; payload: Record<string, unknown> }
  | { ok: false; issues: string[] };

/** Ids as the teaching segments mint them (e.g. `nova.comparing-fractions.v1#n4/auto`). */
const ID_RE = /^[A-Za-z0-9][A-Za-z0-9._:~#/-]{0,127}$/;
const STAGE_RE = /^[a-z][a-z_]{0,31}$/;

function optId(p: Record<string, unknown>, key: string, out: Record<string, unknown>, issues: string[]) {
  const v = p[key];
  if (v === undefined || v === null) return;
  if (typeof v !== "string" || !ID_RE.test(v)) issues.push(`${key} must be an id string`);
  else out[key] = v;
}
function int(p: Record<string, unknown>, key: string, min: number, max: number, out: Record<string, unknown>, issues: string[], required: boolean) {
  const v = p[key];
  if (v === undefined || v === null) {
    if (required) issues.push(`${key} is required`);
    return;
  }
  if (typeof v !== "number" || !Number.isInteger(v) || v < min || v > max) issues.push(`${key} must be an integer ${min}–${max}`);
  else out[key] = v;
}
function bool(p: Record<string, unknown>, key: string, out: Record<string, unknown>, issues: string[], required: boolean) {
  const v = p[key];
  if (v === undefined || v === null) {
    if (required) issues.push(`${key} is required`);
    return;
  }
  if (typeof v !== "boolean") issues.push(`${key} must be a boolean`);
  else out[key] = v;
}
function variant(p: Record<string, unknown>, key: string, out: Record<string, unknown>, issues: string[], required: boolean) {
  const v = p[key];
  if (v === undefined || v === null) {
    if (required) issues.push(`${key} is required`);
    return;
  }
  if (!(TEACHING_VARIANT_IDS as readonly unknown[]).includes(v)) issues.push(`${key} must be one of ${TEACHING_VARIANT_IDS.join(", ")}`);
  else out[key] = v;
}
function stage(p: Record<string, unknown>, out: Record<string, unknown>, issues: string[], required: boolean) {
  const v = p.stage;
  if (v === undefined || v === null) {
    if (required) issues.push("stage is required");
    return;
  }
  if (typeof v !== "string" || !STAGE_RE.test(v)) issues.push("stage must be a lowercase stage name");
  else out.stage = v;
}

/**
 * Validate one teaching event. Unknown payload keys are dropped (never
 * stored); a wrong type is refused so the help history stays trustworthy.
 */
export function validateTeachingEvent(eventType: TeachingShellEventType, stepId: string | null | undefined, raw: Record<string, unknown>): TeachingPayloadResult {
  const issues: string[] = [];
  const out: Record<string, unknown> = {};
  if (STEP_REQUIRED.has(eventType) && !stepId) issues.push("stepId is required");
  switch (eventType) {
    case "teaching_cursor":
      optId(raw, "segmentId", out, issues);
      stage(raw, out, issues, true);
      int(raw, "beat", 0, 500, out, issues, true);
      variant(raw, "variant", out, issues, false);
      break;
    case "teaching_variant_chosen":
      variant(raw, "variantId", out, issues, true);
      optId(raw, "segmentId", out, issues);
      break;
    case "teaching_beat_viewed":
      optId(raw, "segmentId", out, issues);
      optId(raw, "beatId", out, issues);
      int(raw, "beat", 0, 500, out, issues, false);
      stage(raw, out, issues, false);
      break;
    case "teaching_guided_attempt":
      optId(raw, "segmentId", out, issues);
      optId(raw, "taskId", out, issues);
      int(raw, "pickedCount", 0, 100, out, issues, true);
      bool(raw, "correct", out, issues, true);
      int(raw, "hintIndex", 0, 20, out, issues, false);
      break;
    case "teaching_misconception_answered":
      optId(raw, "segmentId", out, issues);
      optId(raw, "claimId", out, issues);
      bool(raw, "correct", out, issues, false);
      break;
    case "teaching_reteach_viewed":
      optId(raw, "segmentId", out, issues);
      optId(raw, "taskId", out, issues);
      break;
    case "teaching_skipped":
      optId(raw, "segmentId", out, issues);
      stage(raw, out, issues, false);
      break;
    case "speak_model_revealed": {
      const via = raw.via;
      if (via !== undefined && via !== null) {
        if (via !== "hear_it" && via !== "show_example") issues.push("via must be hear_it or show_example");
        else out.via = via;
      }
      break;
    }
  }
  return issues.length ? { ok: false, issues } : { ok: true, payload: out };
}

// ---------------------------------------------------------------------------
// State transitions
// ---------------------------------------------------------------------------

const EMPTY_ASSISTANCE: TeachingStepAssistance = {
  beatsViewed: 0,
  guidedAttempts: 0,
  guidedCorrect: 0,
  maxGuidedHintIndex: null,
  misconceptionAnswered: 0,
  reteachViewed: 0,
  skipped: false,
  speakModelRevealed: false,
};

export function teachingLedgerOf(state: Pick<LessonShellState, "teaching">): TeachingShellLedger {
  return state.teaching ?? { variant: null, cursor: null, assistance: {} };
}

/** Apply a VALIDATED teaching event to the session's ledger. */
export function applyTeachingEvent(
  ledger: TeachingShellLedger,
  eventType: TeachingShellEventType,
  stepId: string | null,
  payload: Record<string, unknown>,
  at: string,
): TeachingShellLedger {
  if (eventType === "teaching_variant_chosen") {
    return { ...ledger, variant: { variantId: payload.variantId as TeachingVariantId, source: "learner_choice", chosenAt: at } };
  }
  if (!stepId) return ledger;
  if (eventType === "teaching_cursor") {
    return {
      ...ledger,
      cursor: {
        stepId,
        segmentId: (payload.segmentId as string | undefined) ?? null,
        stage: payload.stage as string,
        beat: payload.beat as number,
        variant: (payload.variant as TeachingVariantId | undefined) ?? null,
        at,
      },
    };
  }
  const a = { ...(ledger.assistance[stepId] ?? EMPTY_ASSISTANCE) };
  switch (eventType) {
    case "teaching_beat_viewed":
      a.beatsViewed += 1;
      break;
    case "teaching_guided_attempt": {
      a.guidedAttempts += 1;
      if (payload.correct === true) a.guidedCorrect += 1;
      const hint = payload.hintIndex as number | undefined;
      if (hint !== undefined) a.maxGuidedHintIndex = Math.max(a.maxGuidedHintIndex ?? 0, hint);
      break;
    }
    case "teaching_misconception_answered":
      a.misconceptionAnswered += 1;
      break;
    case "teaching_reteach_viewed":
      a.reteachViewed += 1;
      break;
    case "teaching_skipped":
      a.skipped = true;
      break;
    case "speak_model_revealed":
      a.speakModelRevealed = true;
      break;
  }
  return { ...ledger, assistance: { ...ledger.assistance, [stepId]: a } };
}

/** What a client gets back on prepare/resume (all fields always present). */
export interface TeachingWire {
  teachingVariant: TeachingVariantSelection | null;
  teachingCursor: TeachingCursor | null;
  teachingAssistance: Record<string, TeachingStepAssistance>;
}

export function teachingWireOf(state: Pick<LessonShellState, "teaching">): TeachingWire {
  const l = teachingLedgerOf(state);
  return { teachingVariant: l.variant, teachingCursor: l.cursor, teachingAssistance: l.assistance };
}
