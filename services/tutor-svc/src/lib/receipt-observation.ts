/**
 * Scoring-receipt resolution — the ONLY way a client-reported answer turns
 * into a verdict this service acts on.
 *
 * Two consumers share the machinery:
 *   - the durable-outcome route (routes/learningPlan.ts POST /outcome) resolves
 *     `surface_submit` receipts and lesson-shell step receipts into
 *     `SegmentObservationInput`s for the outcome record;
 *   - the live tutor-agent turn (routes/agentSession.ts POST /turn) resolves a
 *     lesson-shell step receipt into the verdict-derived signals the agent
 *     reasons over (correctness, attempts, hints, scaffolds, miss streak).
 *
 * In both, every verdict field comes from a server row — the lesson-shell
 * event log or the scoring-receipt ledger — and never from the request body.
 * A body that carries its own score is refused outright (A06 / C04).
 */
import { and, desc, eq, inArray } from "drizzle-orm";
import { lessonSessions, lessonShellEvents, tutorScoringReceipts } from "@aivo/db";
import type { TutorLearningPlanV2 } from "@aivo/aivo-intelligence-contracts";
import type { SegmentObservationInput } from "../agent/outcome-updater.js";

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Keys whose presence marks a client-scored payload — refused outright,
 *  mirroring learning-svc's CLIENT_MASTERY_REJECTED posture. */
export const CLIENT_SCORE_KEYS = ["isCorrect", "correct", "score", "hintsUsed", "scaffoldsUsed"] as const;

/** The lesson-shell step receipt: names the verdict row, carries no verdict. */
export interface LessonShellStepReceipt {
  kind: "lesson_shell_step";
  lessonSessionId: string;
  stepId: string;
  clientEventId: string;
  /** C04: the canonical receipt id the answer response returned — the
   *  verdict row's own id (lesson_shell_events.id). Resolved by exact id
   *  first (still scoped to tenant, learner and the session's run), the
   *  (stepId, clientEventId) pair remains the fallback for clients and
   *  runtimes without it. */
  receiptId?: string;
}

export interface ObservationReceiptRef {
  segmentId: string;
  responseMethod?: string;
  receipt: { kind: "surface_submit"; receiptId: string } | LessonShellStepReceipt;
}

export type ParsedObservationRefs =
  | { ok: true; refs: ObservationReceiptRef[] }
  | {
      ok: false;
      code:
        | "client_scored_observation_rejected"
        | "unverified_observation"
        | "duplicate_receipt_reference";
      error: string;
    };

export function parseObservationRefs(raw: unknown): ParsedObservationRefs {
  if (!Array.isArray(raw)) return { ok: true, refs: [] };
  const refs: ObservationReceiptRef[] = [];
  // One receipt backs AT MOST one observation per request: without this, a
  // single genuine correct verdict could be replayed across many segments
  // to inflate independentSuccesses / representations / transfer counts.
  // (Cross-request reuse is structurally closed: a receipt resolves only
  // for its own session, and migration 0280 allows exactly one persisted
  // outcome record per session — a consumed receipt's session replays as
  // created:false before any resolution runs.)
  const seenReceipts = new Set<string>();
  for (const entry of raw.slice(0, 100)) {
    if (entry === null || typeof entry !== "object") {
      return {
        ok: false,
        code: "unverified_observation",
        error: "each observation must be an object with segmentId and receipt",
      };
    }
    const o = entry as Record<string, unknown>;
    for (const key of CLIENT_SCORE_KEYS) {
      if (key in o) {
        return {
          ok: false,
          code: "client_scored_observation_rejected",
          error: `observation carries client-scored field "${key}" — send a scoring receipt reference instead`,
        };
      }
    }
    const receipt = o.receipt as Record<string, unknown> | undefined;
    if (typeof o.segmentId !== "string" || !receipt || typeof receipt !== "object") {
      return {
        ok: false,
        code: "unverified_observation",
        error: "each observation must be an object with segmentId and receipt",
      };
    }
    if (receipt.kind === "surface_submit" && typeof receipt.receiptId === "string") {
      const key = `surface_submit:${receipt.receiptId.toLowerCase()}`;
      if (seenReceipts.has(key)) {
        return {
          ok: false,
          code: "duplicate_receipt_reference",
          error: "each scoring receipt may back at most one observation per request",
        };
      }
      seenReceipts.add(key);
      refs.push({
        segmentId: o.segmentId,
        responseMethod: typeof o.responseMethod === "string" ? o.responseMethod : undefined,
        receipt: { kind: "surface_submit", receiptId: receipt.receiptId },
      });
    } else if (
      receipt.kind === "lesson_shell_step" &&
      typeof receipt.lessonSessionId === "string" &&
      typeof receipt.stepId === "string" &&
      typeof receipt.clientEventId === "string"
    ) {
      const key = `lesson_shell_step:${receipt.lessonSessionId.toLowerCase()}:${receipt.stepId}:${receipt.clientEventId}`;
      if (seenReceipts.has(key)) {
        return {
          ok: false,
          code: "duplicate_receipt_reference",
          error: "each scoring receipt may back at most one observation per request",
        };
      }
      seenReceipts.add(key);
      refs.push({
        segmentId: o.segmentId,
        responseMethod: typeof o.responseMethod === "string" ? o.responseMethod : undefined,
        receipt: {
          kind: "lesson_shell_step",
          lessonSessionId: receipt.lessonSessionId,
          stepId: receipt.stepId,
          clientEventId: receipt.clientEventId,
          ...(typeof receipt.receiptId === "string" && UUID_RE.test(receipt.receiptId)
            ? { receiptId: receipt.receiptId }
            : {}),
        },
      });
    } else {
      return {
        ok: false,
        code: "unverified_observation",
        error: "receipt must be { kind: \"surface_submit\", receiptId } or { kind: \"lesson_shell_step\", lessonSessionId, stepId, clientEventId }",
      };
    }
  }
  return { ok: true, refs };
}

/**
 * PF04: why a receipt reference could not be bound to the nominated plan
 * segment. Each is actionable: the caller nominated the wrong segment, the
 * evidence belongs to another lesson run / content version, or the receipt
 * does not exist for this learner. Raw evidence is never altered.
 */
export type ReceiptBindingErrorCode =
  | "receipt_not_found"
  | "receipt_segment_unknown"
  | "receipt_lesson_run_mismatch"
  | "receipt_predates_session"
  | "receipt_segment_mismatch"
  | "receipt_activity_not_in_segment"
  | "receipt_content_version_mismatch"
  | "receipt_step_unknown"
  | "receipt_stage_mismatch"
  | "receipt_bridge_for_target"
  | "receipt_needs_confirmation";

export type ReceiptResolution =
  | { ok: true; observation: SegmentObservationInput }
  | { ok: false; code: ReceiptBindingErrorCode; detail: string };

/** The agent session as the resolver needs it (all server-held). */
export interface ReceiptSessionScope {
  id: string;
  tenantId: string;
  learnerId: string;
  startedAt?: Date | string | null;
  agentState?: unknown;
}

const fail = (code: ReceiptBindingErrorCode, detail: string): ReceiptResolution => ({ ok: false, code, detail });
const isoOf = (v: unknown): string =>
  v instanceof Date ? v.toISOString() : new Date(String(v)).toISOString();

/**
 * Resolve one receipt reference to a server-derived observation BOUND to
 * its real origin. Every verdict field (isCorrect, score, digest,
 * observedAt) comes from the server row — never the request body — and
 * the nominated segment must be compatible with what the server knows:
 *
 *   surface_submit — the receipt's session, recorded segment, the served
 *     ACTIVITY (must be one of the segment's activityRefs) and the exact
 *     content pack version (must be the plan's pinned version);
 *   lesson_shell_step — the lesson run the agent session was opened for
 *     (agentState.lessonRunId), an event no older than the agent session,
 *     the step's stage (must equal the segment's stage) and its objective
 *     role (a bridge step is never target evidence).
 *
 * Incompatible associations are refused with a typed code. Links the
 * server cannot establish (a legacy receipt with no segment/activity, a
 * lesson-shell skill code with no reviewed mapping onto the plan's skill
 * graph) resolve as UNVERIFIED: the evidence is recorded, but no
 * skill-specific criterion counts it.
 */
export async function resolveReceiptObservation(
  db: any,
  session: ReceiptSessionScope,
  ref: ObservationReceiptRef,
  plan: TutorLearningPlanV2,
): Promise<ReceiptResolution> {
  const segment = plan.segments.find((s) => s.segmentId === ref.segmentId);
  if (!segment) {
    return fail("receipt_segment_unknown", `segment "${ref.segmentId}" is not in plan ${plan.planId} v${plan.planVersion}`);
  }
  const pinned = plan.provenance.contentPackRefs[0];

  if (ref.receipt.kind === "surface_submit") {
    if (!UUID_RE.test(ref.receipt.receiptId)) return fail("receipt_not_found", "malformed receipt id");
    const [receipt] = await db
      .select()
      .from(tutorScoringReceipts)
      .where(
        and(
          eq(tutorScoringReceipts.id, ref.receipt.receiptId),
          eq(tutorScoringReceipts.sessionId, session.id),
          eq(tutorScoringReceipts.learnerId, session.learnerId),
          eq(tutorScoringReceipts.tenantId, session.tenantId),
        ),
      )
      .limit(1);
    if (
      !receipt ||
      String(receipt.id).toLowerCase() !== ref.receipt.receiptId.toLowerCase() ||
      receipt.sessionId !== session.id ||
      receipt.learnerId !== session.learnerId ||
      receipt.tenantId !== session.tenantId
    ) {
      return fail("receipt_not_found", "no scoring receipt with that id for this learner/session");
    }
    // Segment binding: a receipt that RECORDS which plan segment it scored
    // can only back an observation for that exact segment.
    if (typeof receipt.segmentId === "string" && receipt.segmentId.length > 0 && receipt.segmentId !== ref.segmentId) {
      return fail("receipt_segment_mismatch", `receipt was scored for segment "${receipt.segmentId}"`);
    }
    // The served activity is server-held truth: it must be content this
    // segment actually serves (a guided item cannot be re-labelled transfer).
    const activityId = typeof receipt.activityId === "string" && receipt.activityId ? receipt.activityId : null;
    if (activityId && !segment.activityRefs.includes(activityId)) {
      return fail("receipt_activity_not_in_segment", `activity "${activityId}" is not served by segment "${ref.segmentId}"`);
    }
    const packId = typeof receipt.contentPackId === "string" && receipt.contentPackId ? receipt.contentPackId : null;
    const packVersion =
      typeof receipt.contentPackVersion === "string" && receipt.contentPackVersion ? receipt.contentPackVersion : null;
    if (packId && pinned && (packId !== pinned.packId || packVersion !== pinned.version)) {
      return fail(
        "receipt_content_version_mismatch",
        `receipt scored ${packId}@${packVersion ?? "?"}; the plan pinned ${pinned.packId}@${pinned.version}`,
      );
    }
    // B05 (BR06): a needs_confirmation receipt is not an assessment verdict
    // in either direction — uncertain perception can neither certify a
    // correct answer nor record a miss. It backs no observation until an
    // authorized confirmation re-scores the artifact.
    if (receipt.verdict === "needs_confirmation") {
      return fail(
        "receipt_needs_confirmation",
        "recognition was uncertain; the receipt awaits confirmation and is not evidence",
      );
    }
    const unverifiedReasons: string[] = [];
    // D02 decisions, item 3: an adult-confirmed interpretation is recorded
    // evidence but never satisfies a skill-specific criterion — confirming
    // recognition cannot promote to mastery.
    if (receipt.confirmsReceiptId) unverifiedReasons.push("adult_confirmed_interpretation");
    if (!receipt.segmentId) unverifiedReasons.push("legacy_receipt_without_segment");
    if (!activityId) unverifiedReasons.push("receipt_without_activity");
    if (!packId) unverifiedReasons.push("receipt_without_content_version");
    return {
      ok: true,
      observation: {
        segmentId: ref.segmentId,
        origin: "deterministic_scorer",
        receiptId: String(receipt.id),
        isCorrect: receipt.correct === true,
        score:
          typeof receipt.score === "number" && receipt.score >= 0 && receipt.score <= 1
            ? receipt.score
            : undefined,
        responseMethod: ref.responseMethod,
        observationDigest: String(receipt.responseDigest ?? "").slice(0, 64) || "unreported",
        observedAt: isoOf(receipt.createdAt),
        linkage: {
          linkStatus: unverifiedReasons.length === 0 ? "verified" : "unverified",
          unverifiedReasons,
          ...(activityId ? { activityRef: activityId } : {}),
          ...(packId && packVersion ? { contentPackRef: { packId, version: packVersion } } : {}),
          // The surface flow records no per-submission support telemetry;
          // absence of telemetry is NOT proof of independent work.
          supportRecord: "unrecorded",
          answerExposed: false,
          receiptKey: `surface_submit:${String(receipt.id).toLowerCase()}`,
        },
      },
    };
  }

  // lesson_shell_step: the append-only lesson-shell event log is the
  // receipt (same shared Postgres — the established cross-domain pattern).
  // It must come from the lesson run THIS agent session was opened for.
  const agentState = (session.agentState ?? null) as { lessonRunId?: unknown } | null;
  const lessonRunId = typeof agentState?.lessonRunId === "string" ? agentState.lessonRunId : null;
  if (!UUID_RE.test(ref.receipt.lessonSessionId)) return fail("receipt_not_found", "malformed lesson session id");
  if (!lessonRunId || lessonRunId.toLowerCase() !== ref.receipt.lessonSessionId.toLowerCase()) {
    return fail(
      "receipt_lesson_run_mismatch",
      "the lesson event belongs to a lesson run this agent session was not opened for",
    );
  }
  const [event] = await db
    .select()
    .from(lessonShellEvents)
    .where(
      and(
        eq(lessonShellEvents.lessonSessionId, ref.receipt.lessonSessionId),
        eq(lessonShellEvents.stepId, ref.receipt.stepId),
        eq(lessonShellEvents.clientEventId, ref.receipt.clientEventId),
        eq(lessonShellEvents.learnerId, session.learnerId),
        eq(lessonShellEvents.tenantId, session.tenantId),
        inArray(lessonShellEvents.eventType, ["answer_correct", "answer_incorrect"]),
      ),
    )
    .limit(1);
  if (
    !event ||
    event.learnerId !== session.learnerId ||
    event.tenantId !== session.tenantId ||
    (event.eventType !== "answer_correct" && event.eventType !== "answer_incorrect") ||
    (ref.receipt.receiptId && String(event.id).toLowerCase() !== ref.receipt.receiptId.toLowerCase())
  ) {
    return fail("receipt_not_found", "no lesson-shell verdict with that step/event for this learner");
  }
  if (session.startedAt) {
    const startedMs = new Date(session.startedAt as string).getTime();
    const eventMs = new Date(event.createdAt as string).getTime();
    if (Number.isFinite(startedMs) && Number.isFinite(eventMs) && eventMs < startedMs) {
      return fail("receipt_predates_session", "the lesson event was recorded before this agent session began");
    }
  }

  // The step as the shell served it: its stage must match the segment's,
  // and a bridge step can never be target evidence.
  const unverifiedReasons: string[] = [];
  const [lessonRow] = (await db
    .select()
    .from(lessonSessions)
    .where(and(eq(lessonSessions.id, ref.receipt.lessonSessionId), eq(lessonSessions.learnerId, session.learnerId)))
    .limit(1)) as Array<{ sessionData?: unknown; learnerId?: unknown }>;
  const lesson = (lessonRow?.sessionData as { lessonShell?: { lesson?: { skillCode?: unknown; steps?: unknown } } } | undefined)
    ?.lessonShell?.lesson;
  const steps = Array.isArray(lesson?.steps)
    ? (lesson!.steps as Array<{ id?: unknown; stage?: unknown; objectiveRole?: unknown; constructId?: unknown }>)
    : null;
  if (!steps) {
    unverifiedReasons.push("lesson_step_unavailable");
  } else {
    const stepId = ref.receipt.stepId;
    const step = steps.find((st) => st.id === stepId);
    if (!step) return fail("receipt_step_unknown", `step "${stepId}" is not in the served lesson`);
    if (typeof step.stage === "string" && step.stage !== segment.stage) {
      return fail(
        "receipt_stage_mismatch",
        `step is a "${step.stage}" step; segment "${ref.segmentId}" is "${segment.stage}"`,
      );
    }
    const isBridge = step.objectiveRole === "bridge";
    if (isBridge && segment.objectiveRole !== "prerequisite_bridge") {
      return fail("receipt_bridge_for_target", "a prerequisite-bridge step cannot back target-skill evidence");
    }
    const stepSkill = isBridge && typeof step.constructId === "string" ? step.constructId : lesson?.skillCode;
    if (stepSkill !== segment.skillId) unverifiedReasons.push("no_reviewed_scoring_mapping");
  }

  // Support consumption comes from server-written sibling rows, not the
  // body: learner hint requests, scaffolds, and answer exposure (a guided
  // pass recorded on the verdict row itself).
  const supportRows = (await db
    .select()
    .from(lessonShellEvents)
    .where(
      and(
        eq(lessonShellEvents.lessonSessionId, ref.receipt.lessonSessionId),
        eq(lessonShellEvents.stepId, ref.receipt.stepId),
        eq(lessonShellEvents.learnerId, session.learnerId),
        inArray(lessonShellEvents.eventType, ["scaffold_applied", "hint_requested"]),
      ),
    )) as Array<Record<string, unknown>>;
  const scaffolds = supportRows.filter((r) => r.eventType === "scaffold_applied").length;
  const hints = supportRows.filter((r) => r.eventType === "hint_requested").length;
  const verdict = (event.payload as { verdict?: { practice?: unknown } } | null)?.verdict;
  return {
    ok: true,
    observation: {
      segmentId: ref.segmentId,
      origin: "deterministic_scorer",
      receiptId: String(event.id),
      isCorrect: event.eventType === "answer_correct",
      scaffoldsUsed: scaffolds > 0 ? scaffolds : undefined,
      hintsUsed: hints > 0 ? hints : undefined,
      responseMethod: ref.responseMethod,
      observationDigest: String(event.id).slice(0, 64),
      observedAt: isoOf(event.createdAt),
      linkage: {
        linkStatus: unverifiedReasons.length === 0 ? "verified" : "unverified",
        unverifiedReasons,
        supportRecord: "server_recorded",
        answerExposed: verdict?.practice === "guided",
        receiptKey: `lesson_shell_step:${String(event.id).toLowerCase()}`,
      },
    },
  };
}

/* ------------------- live turn: lesson-shell step verdict ------------------- */

/**
 * The server verdict behind one lesson-shell answer, plus the signals the
 * live agent used to take from the client. Every number is a count over
 * `lesson_shell_events` rows the shell runtime wrote for this session.
 */
export interface LessonShellVerdict {
  /** The verdict row's id — the receipt the turn consumes (replay key). */
  eventId: string;
  isCorrect: boolean;
  /** Solve-together verdict: the support ladder took over (never correct). */
  supported: boolean;
  observedAt: string;
  /** `response_submitted` rows for the step (at least 1: the verdict proves one). */
  attemptsOnBeat: number;
  /** `hint_requested` rows for the step — hints the LEARNER asked for. */
  hintsUsed: number;
  /** `scaffold_applied` rows for the step — the ladder's auto hint and the
   *  solve-together takeover both count; neither is double-counted as a hint. */
  scaffoldsUsed: number;
  /** Consecutive most-recent session verdicts that are not `answer_correct`,
   *  up to and including this one. */
  recentMissStreak: number;
}

/** Event types the shell writes as the `:verdict` row of an answer. */
const VERDICT_EVENT_TYPES = new Set(["answer_correct", "answer_incorrect", "scaffold_applied"]);

/** Newest rows kept when a session's log is scanned (a lesson is ~10² rows). */
const SESSION_EVENT_SCAN_LIMIT = 2_000;

interface ShellEventRow {
  id: unknown;
  tenantId: unknown;
  learnerId: unknown;
  lessonSessionId: unknown;
  stepId: unknown;
  clientEventId: unknown;
  eventType: unknown;
  createdAt: unknown;
}

const asIso = (v: unknown): string =>
  v instanceof Date ? v.toISOString() : new Date(String(v)).toISOString();
const asMs = (v: unknown): number => (v instanceof Date ? v.getTime() : new Date(String(v)).getTime());

/** A `:verdict` row: the answer's outcome. The `:scaffold` auto-hint row that
 *  follows a miss shares the `scaffold_applied` type and is NOT a verdict. */
function isVerdictRow(row: ShellEventRow): boolean {
  return (
    VERDICT_EVENT_TYPES.has(String(row.eventType)) &&
    typeof row.clientEventId === "string" &&
    row.clientEventId.endsWith(":verdict")
  );
}

/**
 * Resolve a lesson-shell step receipt to the server verdict for the live
 * turn. One session-scoped read (tenant + learner + lesson session in the
 * WHERE, every row re-verified in code); the verdict row is matched by exact
 * stepId + clientEventId and the counts are derived from the same rows, so
 * nothing the client asserted can reach the agent. Null when the receipt
 * names no verdict row for this learner — a foreign, unknown, or
 * non-verdict (`:scaffold`) event resolves to nothing.
 */
export async function resolveLessonShellVerdict(
  db: any,
  scope: { tenantId: string; learnerId: string; lessonSessionId: string },
  ref: { stepId: string; clientEventId: string; receiptId?: string },
): Promise<LessonShellVerdict | null> {
  if (!UUID_RE.test(scope.lessonSessionId)) return null;
  if (!ref.stepId || !ref.clientEventId) return null;
  const fetched = (await db
    .select()
    .from(lessonShellEvents)
    .where(
      and(
        eq(lessonShellEvents.lessonSessionId, scope.lessonSessionId),
        eq(lessonShellEvents.learnerId, scope.learnerId),
        eq(lessonShellEvents.tenantId, scope.tenantId),
      ),
    )
    .orderBy(desc(lessonShellEvents.createdAt))
    .limit(SESSION_EVENT_SCAN_LIMIT)) as ShellEventRow[];
  const rows = fetched
    .filter(
      (row) =>
        row.tenantId === scope.tenantId &&
        row.learnerId === scope.learnerId &&
        String(row.lessonSessionId).toLowerCase() === scope.lessonSessionId.toLowerCase(),
    )
    .sort((a, b) => asMs(a.createdAt) - asMs(b.createdAt));

  // C04 contract: an exact receipt id names the verdict row directly (the
  // rows are already scoped to tenant, learner and this run; the step must
  // still match so an id cannot be pointed at another step's verdict). The
  // (stepId, clientEventId) pair is the fallback — and the only path for
  // clients that predate the receipt id.
  const byReceiptId =
    typeof ref.receiptId === "string" && ref.receiptId
      ? rows.findIndex(
          (row) =>
            String(row.id) === ref.receiptId && row.stepId === ref.stepId && isVerdictRow(row),
        )
      : -1;
  const verdictIndex =
    byReceiptId >= 0
      ? byReceiptId
      : rows.findIndex(
          (row) =>
            row.stepId === ref.stepId && row.clientEventId === ref.clientEventId && isVerdictRow(row),
        );
  if (verdictIndex < 0) return null;
  const verdict = rows[verdictIndex];

  const stepRows = rows.filter((row) => row.stepId === ref.stepId);
  const attempts = stepRows.filter(
    (row) =>
      row.eventType === "response_submitted" &&
      // An unscored step's verdict row reuses this type with the `:verdict`
      // suffix; only the raw submission rows are attempts.
      !(typeof row.clientEventId === "string" && row.clientEventId.endsWith(":verdict")),
  ).length;
  const hintsUsed = stepRows.filter((row) => row.eventType === "hint_requested").length;
  const scaffoldsUsed = stepRows.filter((row) => row.eventType === "scaffold_applied").length;

  let recentMissStreak = 0;
  for (let i = verdictIndex; i >= 0; i -= 1) {
    const row = rows[i];
    if (!isVerdictRow(row)) continue;
    if (row.eventType === "answer_correct") break;
    recentMissStreak += 1;
  }

  return {
    eventId: String(verdict.id),
    isCorrect: verdict.eventType === "answer_correct",
    supported: verdict.eventType === "scaffold_applied",
    observedAt: asIso(verdict.createdAt),
    attemptsOnBeat: Math.max(1, attempts),
    hintsUsed,
    scaffoldsUsed,
    recentMissStreak,
  };
}
