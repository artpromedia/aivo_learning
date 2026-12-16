/**
 * What a served-lesson gate failure means, decided once and reported
 * honestly (staging 1262).
 *
 * Before this module the prepare route answered every gate failure with
 * `retryable: true` and nothing but the failed gate ids. A stored rejection of
 * the same content is not retryable, and "redteam-review" alone does not say
 * whether the reviewer was down, unsure, or found a fault. The fixture
 * controller, the web client and an operator each need that difference.
 *
 * Pure: no database, no network. Codes in, codes out: nothing here carries
 * lesson text, reviewer quotes or learner data.
 */
import { OBJECTIVE_DRIFT_REASON } from "@aivo/aivo-intelligence-contracts";
import type { LessonGateRefusal, ReadyTutorOffer } from "@aivo/lesson-shell";
import type { FixtureReviewFailureDetail, ServedLessonGateTelemetry } from "./served-lesson-gate.js";

const REVIEW_GATE = "redteam-review";

/**
 * Gates whose outcome depends on the learner in front of the lesson, not on
 * the lesson's words alone: the accommodations the learner requires, the
 * choice reduction and AAC rule of the participation gate, and the learner's
 * own context in the disclosure check. A failure here says nothing about the
 * same content served to another learner.
 */
const LEARNER_SPECIFIC_GATES: ReadonlySet<string> = new Set(["accommodations", "participation", "learner-context-disclosure"]);
/** The projection threw: the cause is unknown, so it proves nothing about the content. */
const INDETERMINATE_GATES: ReadonlySet<string> = new Set(["envelope_projection"]);
/** WS9 reasons that follow the learner's required accommodations, not the content. */
const LEARNER_SPECIFIC_REVIEW_REASONS: ReadonlySet<string> = new Set(["missing_required_accommodations"]);

const SAFE_CODE_RE = /^[A-Za-z0-9_.:\-]{1,96}$/;
const MAX_REASON_CODES = 8;

export interface ServedGateFailureInput {
  failedGates: readonly string[];
  telemetry:
    | (Pick<ServedLessonGateTelemetry, "verdictOutcome" | "verdictSource" | "verdictFailureReasons" | "verdictId" | "lessonDigest"> &
        Partial<Pick<ServedLessonGateTelemetry, "reviewErrorCode" | "objectiveDriftFamilies">>)
    | null;
}

export interface ServedGateFailure {
  /** The WS9 review is among the failed gates. */
  reviewFailed: boolean;
  /** The review could not run or did not finish; nothing was decided about the content. */
  reviewNotDecided: boolean;
  /** The review rejected the content only with passes held below the confidence threshold. */
  reviewUnsureOnly: boolean;
  /**
   * The content itself was found wanting, in a way that does not depend on
   * this learner: a deterministic content gate failed, or the review named an
   * explicit fault. Such content is not worth serving, or reviewing, again.
   */
  contentRejected: boolean;
  /** Why the review did not pass, as safe codes (at most 8). */
  reviewFailureReasons: string[];
}

function safeCodes(values: readonly unknown[]): string[] {
  const out: string[] = [];
  for (const value of values) {
    if (typeof value === "string" && SAFE_CODE_RE.test(value) && !out.includes(value)) out.push(value);
    if (out.length >= MAX_REASON_CODES) break;
  }
  return out;
}

export function classifyServedGateFailure(input: ServedGateFailureInput): ServedGateFailure {
  const failedGates = [...input.failedGates];
  const reviewFailed = failedGates.includes(REVIEW_GATE);
  const outcome = input.telemetry?.verdictOutcome ?? null;
  const verdictReasons = safeCodes(input.telemetry?.verdictFailureReasons ?? []);

  // The review gate failed without a rejection on record: the reviewer was
  // unavailable, the review threw before a verdict, or a passed verdict was
  // refused on independence. None of these is a judgement of the content.
  const reviewNotDecided = reviewFailed && outcome !== "rejected";
  const reviewFailureReasons = !reviewFailed
    ? []
    : outcome === "rejected"
      ? verdictReasons
      : outcome === "unavailable_refused"
        ? safeCodes([...verdictReasons, "reviewer_unavailable"])
        : outcome === "passed"
          ? ["reviewer_independence_violated"]
          : // No verdict at all. The second code, when the gate recorded one,
            // is the class of the failure (`review_error:...`): staging 1265
            // showed only the first, and the cause was readable only in logs.
            safeCodes(["review_not_completed", input.telemetry?.reviewErrorCode]);

  const reviewRejected = reviewFailed && outcome === "rejected";
  const reviewUnsureOnly =
    reviewRejected && verdictReasons.length > 0 && verdictReasons.every((reason) => reason.endsWith(":low_confidence"));
  const reviewNamedContentFault =
    reviewRejected &&
    verdictReasons.some((reason) => !reason.endsWith(":low_confidence") && !LEARNER_SPECIFIC_REVIEW_REASONS.has(reason));
  const contentGateFailed = failedGates.some(
    (gate) => gate !== REVIEW_GATE && !LEARNER_SPECIFIC_GATES.has(gate) && !INDETERMINATE_GATES.has(gate),
  );

  return {
    reviewFailed,
    reviewNotDecided,
    reviewUnsureOnly,
    contentRejected: contentGateFailed || reviewNamedContentFault,
    reviewFailureReasons,
  };
}

export interface LessonGateRefusalInput extends ServedGateFailureInput {
  requestId: string;
  contentSource: string;
  /** A rejected generated script or reserve lesson was withdrawn in this request. */
  scriptRetired: boolean;
  /** Other content tried through the same gate before refusing. */
  fallbacksTried: readonly string[];
  readyTutors?: readonly ReadyTutorOffer[];
  /**
   * Set true ONLY for verified fixture-diagnostic service requests (never real
   * learners) to attach bounded `reviewFailureDetails` for staging triage.
   */
  includeFixtureDiagnostics?: boolean;
  /**
   * Bounded failed-rubric quotes carried separately from telemetry so logs
   * never receive quotes; read ONLY when `includeFixtureDiagnostics` is true.
   */
  fixtureFailureDetails?: readonly FixtureReviewFailureDetail[];
}

function sanitizeFailureDetails(
  raw: readonly FixtureReviewFailureDetail[] | undefined,
): Array<{ dimension: string; quote: string }> {
  if (!Array.isArray(raw)) return [];
  const out: Array<{ dimension: string; quote: string }> = [];
  for (const item of raw) {
    if (!item || typeof item.dimension !== "string" || typeof item.quote !== "string") continue;
    const dim = item.dimension.trim();
    if (!SAFE_CODE_RE.test(dim)) continue;
    const quote = item.quote.replace(/[\x00-\x1f\x7f]+/g, " ").trim().slice(0, 200);
    if (!quote) continue;
    out.push({ dimension: dim, quote });
    if (out.length >= 3) break;
  }
  return out;
}

/** The 503 body for a refused serve. `retryable` is true only when an identical request can end differently. */
export function buildLessonGateRefusal(input: LessonGateRefusalInput): LessonGateRefusal {
  const failure = classifyServedGateFailure(input);
  const digest = input.telemetry?.lessonDigest ?? null;
  const outcome = input.telemetry?.verdictOutcome ?? null;
  const drift = objectiveDriftOfRefusal(input);
  const fixtureDetails = input.includeFixtureDiagnostics
    ? sanitizeFailureDetails(input.fixtureFailureDetails)
    : [];
  return {
    error: "lesson_gate_failed",
    code: "lesson_gate_failed",
    retryable: failure.reviewNotDecided || input.scriptRetired,
    failedGates: [...input.failedGates],
    requestId: input.requestId,
    verdictOutcome: outcome === "passed" || outcome === "rejected" || outcome === "unavailable_refused" ? outcome : null,
    verdictSource: input.telemetry?.verdictSource ?? "not_invoked",
    reviewFailureReasons: failure.reviewFailureReasons,
    ...(fixtureDetails.length ? { reviewFailureDetails: fixtureDetails } : {}),
    verdictId: input.telemetry?.verdictId ?? null,
    lessonDigestPrefix: typeof digest === "string" && /^[0-9a-f]{12,}$/.test(digest) ? digest.slice(0, 12) : null,
    contentSource: input.contentSource,
    scriptRetired: input.scriptRetired,
    fallbacksTried: [...input.fallbacksTried],
    ...(input.readyTutors?.length ? { readyTutors: input.readyTutors.slice(0, 3) } : {}),
    ...(drift ? { objectiveDrift: drift } : {}),
  };
}

/** The drift finding's family keys, bounded like every other code here; null without a finding. */
function objectiveDriftOfRefusal(input: LessonGateRefusalInput): LessonGateRefusal["objectiveDrift"] {
  const families = input.telemetry?.objectiveDriftFamilies;
  if (!families || !input.failedGates.includes(OBJECTIVE_DRIFT_REASON)) return null;
  const role = families.lessonRole;
  return {
    contractFamilies: safeCodes(families.contractFamilies),
    lessonFamilies: safeCodes(families.lessonFamilies),
    ...(role === "target" || role === "bridge" || role === "practice" ? { lessonRole: role } : {}),
  };
}
