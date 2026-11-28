/**
 * Learner mission (design handoff D2): the ONE next thing, assembled from
 * server evidence.
 *
 *   GET /api/learning/learners/:learnerId/mission -> { mission: MissionDTO }
 *
 * Why its own route file rather than an addition to lesson-shell.ts: this is
 * a learner-home READ over four independent evidence sources (the shell
 * runtime's own sessions, teacher assignments, synced classwork, and the
 * adaptive decision ledger), none of which belong to the lesson runtime. It
 * sits beside adaptive.ts, the other learner-scoped read surface, and shares
 * its conventions: `requireLearnerAccess`, tenant-scoped queries, and a
 * schema with a stable operationId declared in routes/schemas.ts.
 *
 * THE RULE THIS FILE EXISTS TO KEEP: every field is either real server
 * evidence or null. There is no per-step minute constant, no assumed due
 * date, no invented progress. The home renders nothing where the server
 * knows nothing, which is why `deriveMission` below is pure and directly
 * tested. The honesty is a property of a function, not of a code review.
 */
import { FastifyInstance } from "fastify";
import { and, desc, eq, gt, inArray, isNull, sql } from "drizzle-orm";
import {
  adaptiveNextActionDecisions,
  externalClassworkItems,
  externalLearnerAssignments,
  lessonReserveItems,
  lessonSessions,
  teacherLessonAssignments,
  withTenantContext,
} from "@aivo/db";
import type { LearnerBreakMode } from "@aivo/aivo-intelligence-contracts";
import { isResumable, type Lesson, type LessonShellState } from "@aivo/lesson-shell";
import { TUTOR_SKU_TO_KEY, isTutorSku } from "@aivo/billing-entitlements";
import { requireLearnerAccess } from "../lib/tenant.js";
import { resolveLearnerBreakMode } from "../services/break-mode.js";
import { learnerMayNameClassGoal } from "../services/holiday-target.js";
import { AUTHORITATIVE_CURRICULUM_SOURCES } from "../services/instructional-target.js";
import { getLearnerMissionSchema } from "./schemas.js";
import { learningRouteLog } from "../lib/route-log.js";
import { resolveLearningDiscoveryReadiness } from "../services/discovery-today-readiness.js";
import { discoveryHoldFor } from "../services/discovery-release.js";

/** Mission rungs (D2). Closed set; the client renders one card per rung. */
export const MISSION_KINDS = ["continue", "homeworkFirst", "start", "chooseTutor"] as const;
export type MissionKind = (typeof MISSION_KINDS)[number];

/** What the learner is expected to do next. Closed set. */
export const MISSION_NEXT_ACTIONS = [
  "resume_step",
  "start_lesson",
  "open_homework",
  "choose_tutor",
] as const;
export type MissionNextAction = (typeof MISSION_NEXT_ACTIONS)[number];

/**
 * Which system the due date came from. Closed set: a due date with no named
 * source is a due date nobody can check, so there is no "other".
 */
export const MISSION_DUE_SOURCES = ["teacher_assignment", "external_classwork"] as const;
export type MissionDueSource = (typeof MISSION_DUE_SOURCES)[number];

/**
 * What the SERVER knows about offline readiness.
 *
 * "cached" is deliberately unreachable today: the server cannot see a
 * client's cache, and claiming a lesson is available offline when it may not
 * be is exactly the fabrication this contract forbids. A resumable lesson is
 * "unknown" (its script is durable server-side and was already delivered
 * once, but only the client knows whether it kept it); anything that needs a
 * fresh prepare or an external provider link is "requires_network".
 */
export const MISSION_OFFLINE_AVAILABILITY = ["cached", "requires_network", "unknown"] as const;
export type MissionOfflineAvailability = (typeof MISSION_OFFLINE_AVAILABILITY)[number];

/**
 * Closed recommendation-reason vocabulary. Mapped from the persisted
 * adaptive_next_action_decisions row; an unrecognized combination maps to
 * null rather than to a nearest-looking code.
 */
export const MISSION_RECOMMENDATION_REASON_CODES = [
  "class_goal_focus",
  "next_in_sequence",
  "variety_rotation",
  "nearest_band_match",
  "review_practice",
  "no_eligible_skill",
  "adult_choice",
  "learner_choice",
] as const;
export type MissionRecommendationReasonCode =
  (typeof MISSION_RECOMMENDATION_REASON_CODES)[number];

/**
 * Closed "why this" key vocabulary. The SERVER picks the key, the CLIENT owns
 * the words: same discipline as assembleWhyLessonDescriptor, one step
 * further, because a home card must be translatable and a learner must never
 * be shown server prose they cannot verify. Params are short substitution
 * values only, never sentences.
 */
export const MISSION_WHY_KEYS = [
  "resumeSaved",
  "dueSoon",
  "classGoal",
  "nextSkill",
  "pickTutor",
] as const;
export type MissionWhyKey = (typeof MISSION_WHY_KEYS)[number];

export interface MissionDTO {
  kind: MissionKind;
  lessonId: string | null;
  tutorSlug: string | null;
  title: string | null;
  currentStepIndex: number | null;
  totalSteps: number | null;
  estimatedMinutesRemaining: number | null;
  lastActivityAt: string | null;
  resumeSessionId: string | null;
  nextExpectedAction: MissionNextAction;
  offlineAvailability: MissionOfflineAvailability;
  dueAt: string | null;
  dueSource: MissionDueSource | null;
  recommendationReasonCode: MissionRecommendationReasonCode | null;
  whyKey: MissionWhyKey | null;
  whyParams: Record<string, string> | null;
}

/** A resumable lesson-shell run, already validated by `isResumable`. */
export interface MissionResumeEvidence {
  sessionId: string;
  tutorSlug: string | null;
  templateId: string | null;
  title: string | null;
  currentStepIndex: number;
  totalSteps: number;
  lastActivityAt: string | null;
  /** Minutes the lesson itself declares are left. Null when it declares none. */
  estimatedMinutesRemaining: number | null;
}

export interface MissionDueEvidence {
  dueAt: string;
  source: MissionDueSource;
}

export interface MissionDecisionEvidence {
  actionKind: string | null;
  selectionMethod: string | null;
  selectionReasonCodes: string[];
  selectedSkillId: string | null;
  usedNearestBandFallback: boolean;
  /**
   * The copy rule, read from the decision's OWN lesson session: true only
   * when that session's class-plan provenance carries a binding that binds
   * or bridges the class objective with classClaimAllowed
   * (`learnerMayNameClassGoal`). The sequencer emits canonical-target-focus
   * for ANY focus set — a break-day preview, the BX10 state standard, a
   * holiday item borrowing class codes — so the code alone never says
   * "your class". Absent = false.
   */
  classGoalClaimed?: boolean;
}

/**
 * Whether a decision's lesson session may tell the child its lesson is the
 * class's goal: a class-plan source (teacher / school / district) and the
 * copy rule over its persisted provenance.
 */
export function sessionClaimsClassGoal(
  session: { curriculumSource?: unknown; curriculumProvenance?: unknown } | null | undefined,
): boolean {
  if (!session || typeof session.curriculumSource !== "string") return false;
  if (!AUTHORITATIVE_CURRICULUM_SOURCES.has(session.curriculumSource)) return false;
  const prov = session.curriculumProvenance;
  return !!prov && typeof prov === "object" && learnerMayNameClassGoal(prov as Record<string, unknown>);
}

export interface MissionEvidence {
  resume: MissionResumeEvidence | null;
  due: MissionDueEvidence | null;
  decision: MissionDecisionEvidence | null;
  /** The tutor of the learner's most recent run, when there is one. */
  lastTutorSlug: string | null;
  /**
   * FX08 / LS-A (§20): break state in the learner's effective calendar.
   * When explicitly null (calendar unreadable) or `onBreak === true`, the
   * mission withholds any `class_goal_focus` / `whyKey: "classGoal"` claim.
   */
  breakMode?: LearnerBreakMode | null;
  /** S8: tutors with a ready, unexpired, verified reserve lesson held for this learner. */
  reservedTutorSlugs?: readonly string[];
}

/** A due item is "imminent" inside this window (D2). */
export const DUE_IMMINENT_HOURS = 48;

/**
 * Map a persisted decision row onto the closed reason vocabulary.
 * Returns null when there is nothing to map, which is the honest answer for a
 * learner whose next lesson has never been decided by the planner.
 */
export function recommendationReasonCodeFrom(
  decision: MissionDecisionEvidence | null,
): MissionRecommendationReasonCode | null {
  if (!decision) return null;
  if (decision.selectionMethod === "adult-override") return "adult_choice";
  if (decision.selectionMethod === "learner-choice") return "learner_choice";
  if (decision.actionKind === "review") return "review_practice";

  const codes = new Set(decision.selectionReasonCodes);
  // "This is what your class is working on." only on the copy rule's
  // verdict — a focus walk alone is not the class's goal.
  if (codes.has("canonical-target-focus") && decision.classGoalClaimed === true) return "class_goal_focus";
  if (codes.has("nearest-band-fallback") || decision.usedNearestBandFallback) {
    return "nearest_band_match";
  }
  if (codes.has("recency-rotated")) return "variety_rotation";
  if (codes.has("topological-order-first-eligible")) return "next_in_sequence";
  if (
    codes.has("no-eligible-skill") ||
    codes.has("no-graphs-for-subject") ||
    codes.has("window-unresolvable")
  ) {
    return "no_eligible_skill";
  }
  // An unclaimed focus walk still chose the next skill in its sequence.
  if (codes.has("canonical-target-focus")) return "next_in_sequence";
  return null;
}

/**
 * Parse a stored due value into an ISO instant, or null.
 *
 * Defensive on purpose: `teacher_lesson_assignments.due_date` is a
 * varchar(32) that has accepted whatever a client sent it. An unparseable
 * value is NOT a due date, and a mission with no due date is more useful than
 * one with a guessed one.
 */
export function parseDueValue(raw: unknown): string | null {
  if (raw instanceof Date) {
    return Number.isNaN(raw.getTime()) ? null : raw.toISOString();
  }
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (trimmed === "") return null;
  const ms = Date.parse(trimmed);
  if (Number.isNaN(ms)) return null;
  return new Date(ms).toISOString();
}

/**
 * The earliest UPCOMING due item.
 *
 * Past-due items are deliberately excluded. AIVO holds no completion state
 * for a teacher assignment, and a synced classwork item only carries a
 * submission when the school granted submission read, so "this was due
 * yesterday" cannot be distinguished from "this was due yesterday and you
 * finished it". Telling a learner they are late when the server cannot know
 * is the shaming failure mode the design rules out.
 */
export function earliestUpcomingDue(
  candidates: readonly MissionDueEvidence[],
  now: Date,
): MissionDueEvidence | null {
  const nowMs = now.getTime();
  let best: MissionDueEvidence | null = null;
  let bestMs = Number.POSITIVE_INFINITY;
  for (const candidate of candidates) {
    const ms = Date.parse(candidate.dueAt);
    if (Number.isNaN(ms) || ms < nowMs) continue;
    if (ms < bestMs) {
      best = candidate;
      bestMs = ms;
    }
  }
  return best;
}

/**
 * The lesson contract (@aivo/lesson-shell) carries NO timing: no per-step
 * duration, no lesson length, nothing to divide. A remaining-minutes estimate
 * could therefore only be `remainingSteps * a number somebody made up`, which
 * is the fabricated estimate the design forbids, so this returns null, and
 * the home renders "saved at step N" instead.
 *
 * When steps gain a real duration this is the ONE place that changes.
 */
export function estimatedMinutesRemainingFor(_lesson: Lesson, _stepIndex: number): number | null {
  return null;
}

export type MissionSourceState = "ok" | "unavailable";
export interface MissionSourceStates {
  resume: MissionSourceState;
  teacherAssignments: MissionSourceState;
  classwork: MissionSourceState;
  decision: MissionSourceState;
}

/**
 * C8 LearnerHome: the step and minute facts of the next action, each with an
 * explicit state, so a client never renders "0 min" or "step 0".
 *  - `step` is set only for a resumable run: 1-based `number`, `total`, and
 *    `remaining` (steps after the current one, current included).
 *  - `minutes.state` is "declared" with a value only when the lesson carries
 *    timing; today no lesson does (see estimatedMinutesRemainingFor), so it
 *    is "not_declared" with that reason — never an estimate made up here.
 */
export function missionNextActionDetail(mission: MissionDTO): {
  action: MissionNextAction;
  step: { number: number; total: number; remaining: number } | null;
  minutes:
    | { state: "declared"; remaining: number }
    | { state: "not_declared"; reason: "lesson_declares_no_timing" | "no_lesson_in_progress" };
} {
  const hasStep =
    mission.currentStepIndex !== null &&
    mission.totalSteps !== null &&
    mission.totalSteps > 0 &&
    mission.currentStepIndex >= 0 &&
    mission.currentStepIndex < mission.totalSteps;
  const step = hasStep
    ? {
        number: mission.currentStepIndex! + 1,
        total: mission.totalSteps!,
        remaining: mission.totalSteps! - mission.currentStepIndex!,
      }
    : null;
  const minutes =
    typeof mission.estimatedMinutesRemaining === "number"
      ? { state: "declared" as const, remaining: mission.estimatedMinutesRemaining }
      : {
          state: "not_declared" as const,
          reason: mission.kind === "continue" ? ("lesson_declares_no_timing" as const) : ("no_lesson_in_progress" as const),
        };
  return { action: mission.nextExpectedAction, step, minutes };
}

/** A generated lesson's id names its cell: `gen-<tutor>-<skill>-g<gradeTarget>-d<deliveryLevel>` (lesson-script-generator.ts). */
const GENERATED_CELL_ID = /^gen-.+-g[^-]+-d[^-]+$/;

/**
 * The lesson id the learner home may carry (IX03): an authored template's
 * own id, never a generated lesson's — that id IS the child's grade target
 * and delivery level. Null then, as with no template at all.
 */
export function learnerLessonId(templateId: string | null): string | null {
  return templateId && !GENERATED_CELL_ID.test(templateId) ? templateId : null;
}

/** Assemble the mission from evidence. Pure: every branch is directly testable. */
export function deriveMission(evidence: MissionEvidence, now: Date): MissionDTO {
  const due = evidence.due;
  // Imminent means "inside the window and still ahead". A due date already
  // behind us is not a nudge the server can justify: see earliestUpcomingDue.
  const dueMs = due ? Date.parse(due.dueAt) : Number.NaN;
  const dueImminent =
    !Number.isNaN(dueMs) &&
    dueMs >= now.getTime() &&
    dueMs - now.getTime() <= DUE_IMMINENT_HOURS * 60 * 60 * 1000;
  // FX08 / LS-A (§20): When breakMode is null (calendar unreadable) or
  // onBreak is true, never emit recommendationReasonCode "class_goal_focus"
  // or whyKey "classGoal" — even if the latest pre-break decision bound a
  // class objective. Fall through to the next reason code / whyKey "nextSkill".
  const suppressClassClaim =
    evidence.breakMode !== undefined &&
    (evidence.breakMode === null || evidence.breakMode.onBreak === true);
  const effectiveDecision =
    suppressClassClaim && evidence.decision?.classGoalClaimed
      ? { ...evidence.decision, classGoalClaimed: false }
      : evidence.decision;
  const recommendationReasonCode = recommendationReasonCodeFrom(effectiveDecision);

  const base = {
    lessonId: null,
    tutorSlug: null,
    title: null,
    currentStepIndex: null,
    totalSteps: null,
    estimatedMinutesRemaining: null,
    lastActivityAt: null,
    resumeSessionId: null,
    dueAt: due?.dueAt ?? null,
    dueSource: due?.source ?? null,
    recommendationReasonCode,
    whyParams: null,
  } satisfies Omit<MissionDTO, "kind" | "nextExpectedAction" | "offlineAvailability" | "whyKey">;

  // A lesson mid-flight outranks everything: the learner already started it,
  // and a homework nudge that abandons their own work is not help.
  if (evidence.resume) {
    const r = evidence.resume;
    const whyParams =
      r.totalSteps > 0
        ? { step: String(r.currentStepIndex + 1), total: String(r.totalSteps) }
        : null;
    return {
      ...base,
      kind: "continue",
      lessonId: learnerLessonId(r.templateId),
      tutorSlug: r.tutorSlug,
      title: r.title,
      currentStepIndex: r.currentStepIndex,
      totalSteps: r.totalSteps,
      estimatedMinutesRemaining: r.estimatedMinutesRemaining,
      lastActivityAt: r.lastActivityAt,
      resumeSessionId: r.sessionId,
      nextExpectedAction: "resume_step",
      // The script is durable server-side and was delivered once, but only
      // the client knows whether it kept it.
      offlineAvailability: "unknown",
      whyKey: "resumeSaved",
      whyParams,
    };
  }

  // Nothing mid-flight and something real is due soon.
  if (dueImminent) {
    return {
      ...base,
      kind: "homeworkFirst",
      nextExpectedAction: "open_homework",
      offlineAvailability: "requires_network",
      whyKey: "dueSoon",
    };
  }

  // A tutor we have actually seen this learner work with can be started.
  if (evidence.lastTutorSlug) {
    return {
      ...base,
      kind: "start",
      tutorSlug: evidence.lastTutorSlug,
      nextExpectedAction: "start_lesson",
      // S8: a reserve lesson is already held for this tutor, so the start works offline.
      offlineAvailability: evidence.reservedTutorSlugs?.includes(evidence.lastTutorSlug) ? "cached" : "requires_network",
      whyKey:
        recommendationReasonCode === "class_goal_focus"
          ? "classGoal"
          : evidence.decision
            ? "nextSkill"
            : null,
    };
  }

  // No history at all: the honest ask is "pick someone to learn with".
  return {
    ...base,
    kind: "chooseTutor",
    nextExpectedAction: "choose_tutor",
    offlineAvailability: "requires_network",
    whyKey: "pickTutor",
  };
}

interface ShellBlob {
  lesson: Lesson;
  state: LessonShellState;
  tutorSlug?: string;
  templateId?: string;
  mode?: string;
}

function shellOf(row: { sessionData: unknown }): ShellBlob | null {
  const data = row.sessionData as { lessonShell?: ShellBlob } | null;
  return data?.lessonShell ?? null;
}

/** tutor_sku column -> registry tutor key, or null when the sku is unknown. */
function tutorKeyForSku(sku: unknown): string | null {
  return typeof sku === "string" && isTutorSku(sku) ? TUTOR_SKU_TO_KEY[sku] : null;
}

export function registerMissionRoutes(app: FastifyInstance, db: any): void {
  app.get("/api/learning/learners/:learnerId/mission", { schema: getLearnerMissionSchema }, async (request, reply) => {
    const { learnerId } = request.params as { learnerId: string };
    const access = await requireLearnerAccess(request, reply, db, learnerId);
    if (!access) return;
    const tenantId = access.tenantId;
    const now = new Date();

    // ---- Resumable run -----------------------------------------------------
    // The SAME candidate query shape and the SAME isResumable predicate the
    // prepare route uses, minus the tutor filter (the home asks across every
    // tutor). One notion of "resumable", so the card can never offer a resume
    // that prepare would then decline.
    let resume: MissionResumeEvidence | null = null;
    let lastTutorSlug: string | null = null;
    // C8 (additive): which evidence sources were actually read. The mission
    // still resolves without a failed source (existing behaviour), but the
    // response now SAYS so instead of presenting a degraded answer as whole.
    const sources: MissionSourceStates = {
      resume: "ok",
      teacherAssignments: "ok",
      classwork: "ok",
      decision: "ok",
    };
    try {
      const candidates = await db
        .select()
        .from(lessonSessions)
        .where(and(
          eq(lessonSessions.learnerId, learnerId),
          eq(lessonSessions.tenantId, tenantId),
          inArray(lessonSessions.status, ["CONTENT_READY", "IN_PROGRESS"]),
        ))
        .orderBy(desc(lessonSessions.startedAt))
        .limit(5);

      for (const row of candidates as Array<Record<string, unknown>>) {
        const shell = shellOf(row as { sessionData: unknown });
        if (!shell || !isResumable(shell.state, shell.lesson, now)) continue;
        const state = shell.state;
        resume = {
          sessionId: String(row.id),
          tutorSlug: shell.tutorSlug ?? tutorKeyForSku(row.tutorSku),
          templateId: shell.templateId ?? null,
          title: shell.lesson.title ?? null,
          currentStepIndex: state.stepIndex,
          totalSteps: shell.lesson.steps.length,
          // Newest real activity mark, in the same precedence isResumable
          // anchors its 7-day window to.
          lastActivityAt: state.pausedAt ?? state.clockAt ?? state.startedAt ?? null,
          estimatedMinutesRemaining: estimatedMinutesRemainingFor(shell.lesson, state.stepIndex),
        };
        break;
      }

      // The most recent run of any status names a tutor the learner has
      // actually worked with. Absent = no history, and the mission says so by
      // asking them to choose rather than naming a tutor at random.
      const [latest] = await db
        .select({ tutorSku: lessonSessions.tutorSku, sessionData: lessonSessions.sessionData })
        .from(lessonSessions)
        .where(and(
          eq(lessonSessions.learnerId, learnerId),
          eq(lessonSessions.tenantId, tenantId),
        ))
        .orderBy(desc(lessonSessions.startedAt))
        .limit(1);
      if (latest) {
        lastTutorSlug =
          shellOf(latest)?.tutorSlug ?? tutorKeyForSku(latest.tutorSku);
      }
    } catch (err) {
      learningRouteLog.logger.warn(
        { event: "mission.session_read_failed", err },
        "lesson-session read failed; mission resolves without a resume rung",
      );
      sources.resume = "unavailable";
    }

    // ---- Due evidence ------------------------------------------------------
    const dueCandidates: MissionDueEvidence[] = [];

    // Teacher-authored assignments: due_date is a varchar, parsed defensively.
    try {
      const rows = await db
        .select({ dueDate: teacherLessonAssignments.dueDate })
        .from(teacherLessonAssignments)
        .where(and(
          eq(teacherLessonAssignments.tenantId, tenantId),
          eq(teacherLessonAssignments.status, "active"),
          // Containment in SQL rather than a tenant-wide scan filtered in
          // memory: a district's active assignment list is unbounded, and a
          // truncated scan would drop a learner's real due date on the floor.
          sql`${teacherLessonAssignments.learnerIds}::jsonb @> ${JSON.stringify([learnerId])}::jsonb`,
        ))
        .limit(50);
      for (const row of rows as Array<{ dueDate: unknown }>) {
        const dueAt = parseDueValue(row.dueDate);
        if (dueAt) dueCandidates.push({ dueAt, source: "teacher_assignment" });
      }
    } catch (err) {
      learningRouteLog.logger.warn(
        { event: "mission.teacher_assignment_read_failed", err },
        "teacher assignment read failed; mission resolves without that due source",
      );
      sources.teacherAssignments = "unavailable";
    }

    // Synced classwork: the learner's own due override wins over the item's.
    try {
      const rows = await db
        .select({
          assignmentDueAt: externalLearnerAssignments.dueAt,
          itemDueAt: externalClassworkItems.dueAt,
        })
        .from(externalLearnerAssignments)
        .innerJoin(
          externalClassworkItems,
          eq(externalLearnerAssignments.classworkItemId, externalClassworkItems.id),
        )
        .where(and(
          eq(externalLearnerAssignments.learnerId, learnerId),
          eq(externalLearnerAssignments.tenantId, tenantId),
          eq(externalLearnerAssignments.sourceState, "ASSIGNED"),
          isNull(externalLearnerAssignments.deletedAt),
          isNull(externalClassworkItems.deletedAt),
          eq(externalClassworkItems.sourceState, "PUBLISHED"),
        ))
        .limit(50);
      for (const row of rows as Array<{ assignmentDueAt: unknown; itemDueAt: unknown }>) {
        const dueAt = parseDueValue(row.assignmentDueAt) ?? parseDueValue(row.itemDueAt);
        if (dueAt) dueCandidates.push({ dueAt, source: "external_classwork" });
      }
    } catch (err) {
      learningRouteLog.logger.warn(
        { event: "mission.classwork_read_failed", err },
        "classwork read failed; mission resolves without that due source",
      );
      sources.classwork = "unavailable";
    }

    // ---- Latest adaptive decision -----------------------------------------
    let decision: MissionDecisionEvidence | null = null;
    try {
      const [row] = await db
        .select({
          lessonSessionId: adaptiveNextActionDecisions.lessonSessionId,
          actionKind: adaptiveNextActionDecisions.actionKind,
          selectionMethod: adaptiveNextActionDecisions.selectionMethod,
          selectionReasonCodes: adaptiveNextActionDecisions.selectionReasonCodes,
          selectedSkillId: adaptiveNextActionDecisions.selectedSkillId,
          usedNearestBandFallback: adaptiveNextActionDecisions.usedNearestBandFallback,
        })
        .from(adaptiveNextActionDecisions)
        .where(and(
          eq(adaptiveNextActionDecisions.learnerId, learnerId),
          eq(adaptiveNextActionDecisions.tenantId, tenantId),
        ))
        .orderBy(desc(adaptiveNextActionDecisions.decidedAt))
        .limit(1);
      if (row) {
        const selectionReasonCodes = Array.isArray(row.selectionReasonCodes)
          ? (row.selectionReasonCodes as unknown[]).filter(
              (c): c is string => typeof c === "string",
            )
          : [];
        // The class-goal claim is the decision's own session's verdict
        // (persisted provenance, tenant-scoped) — read only when it matters.
        let classGoalClaimed = false;
        if (selectionReasonCodes.includes("canonical-target-focus") && row.lessonSessionId) {
          const [session] = await db
            .select({
              curriculumSource: lessonSessions.curriculumSource,
              curriculumProvenance: lessonSessions.curriculumProvenance,
            })
            .from(lessonSessions)
            .where(and(eq(lessonSessions.id, row.lessonSessionId), eq(lessonSessions.tenantId, tenantId)))
            .limit(1);
          classGoalClaimed = sessionClaimsClassGoal(session);
        }
        decision = {
          actionKind: row.actionKind ?? null,
          selectionMethod: row.selectionMethod ?? null,
          selectionReasonCodes,
          selectedSkillId: row.selectedSkillId ?? null,
          usedNearestBandFallback: Boolean(row.usedNearestBandFallback),
          classGoalClaimed,
        };
      }
    } catch (err) {
      learningRouteLog.logger.warn(
        { event: "mission.decision_read_failed", err },
        "adaptive decision read failed; mission resolves without a reason code",
      );
      sources.decision = "unavailable";
    }

    const breakMode = await resolveLearnerBreakMode({
      db,
      learnerId,
      tenantId,
      tutorSlug: resume?.tutorSlug ?? lastTutorSlug,
      correlationId: String(request.id ?? ""),
      now,
    });

    const discovery = await resolveLearningDiscoveryReadiness(db, {
      tenantId,
      learnerId,
      now,
    });
    // Discovery release (owner decision: no learning before discovery is
    // complete). The mission is NOT refused: it is the one read that carries
    // the discovery projection the learner home uses to launch or resume
    // discovery itself. A held learner (or an unreadable gate: fail closed)
    // gets the same no-learning mission a not-yet-permitted learner gets —
    // no resume, no due work, no recommendation, no tutor to start — and
    // `discoveryHold` names why, with the body every held learning route
    // answers (409 discovery_review_required, or the 503
    // discovery_release_unavailable when the gate could not be read).
    const discoveryHold = await discoveryHoldFor(db, tenantId, learnerId);

    // S8: which tutors hold a ready, unexpired reserve lesson for this learner.
    let reservedTutorSlugs: string[] = [];
    try {
      const reserved = (await withTenantContext(db, tenantId, (tx: any) =>
        tx
          .selectDistinct({ tutorSlug: lessonReserveItems.tutorSlug })
          .from(lessonReserveItems)
          .where(and(
            eq(lessonReserveItems.tenantId, tenantId),
            eq(lessonReserveItems.learnerId, learnerId),
            eq(lessonReserveItems.state, "ready"),
            isNull(lessonReserveItems.invalidatedAt),
            gt(lessonReserveItems.expiresAt, now),
          )),
      )) as Array<{ tutorSlug: string }>;
      reservedTutorSlugs = reserved.map((row) => row.tutorSlug);
    } catch (err) {
      learningRouteLog.logger.warn({ event: "mission.reserve_read_failed", err }, "reserve read failed; offline availability stays requires_network");
    }

    const mission = deriveMission(
      discovery.activeLearningPermitted && !discoveryHold
        ? {
            resume,
            due: earliestUpcomingDue(dueCandidates, now),
            decision,
            lastTutorSlug,
            breakMode,
            reservedTutorSlugs,
          }
        : {
            resume: null,
            due: null,
            decision: null,
            lastTutorSlug: null,
            breakMode,
          },
      now,
    );
    const degraded = Object.values(sources).some((v) => v !== "ok");
    reply.header("Cache-Control", "private, no-store, max-age=0");
    return {
      mission,
      breakMode,
      discovery: discovery.projection,
      discoveryHold: discoveryHold ? discoveryHold.body : null,
      // Additive (C8 LearnerHome): explicit step and minutes descriptors.
      nextAction: missionNextActionDetail(mission),
      sources,
      degraded,
      readAt: now.toISOString(),
    };
  });
}
