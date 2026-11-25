/**
 * The generated-lesson reserve for the aivo.lesson.v1 studio
 * (LESSON_STUDIO_V1). The rules are the lesson shell's (lesson-reserve.ts);
 * what differs is the studio's binding.
 *
 * A studio generation is bound by the runtime to ONE authorized assignment
 * occurrence (its scope: learner key, assignment, occurrence, profile pin,
 * objective and rubric pins) and is reopened only under that scope. So a
 * studio reserve lesson is generated AHEAD for an authorized occurrence that
 * has no generation yet — the next school days' occurrences — with the same
 * runtime, invoke and review ports as a fresh serve, and captured instead of
 * published. When that occurrence's fresh generation fails or runs past
 * LESSON_FRESH_DEADLINE_MS, prepare claims the row (objective, grade target,
 * rubric version, profile revision and scope must still match) and publishes
 * it exactly as a fresh publication would: insert-if-absent on the unique
 * scope, the assignment binding and the lesson session, in one transaction.
 * The assignment then names that generation, so every resume
 * (`expectedGenerationId`) reopens exactly it.
 */
import { and, asc, eq, isNull, sql } from "drizzle-orm";
import { learnerPlanTaskOccurrences, lessonReserveItems, lessonStudioAssignments } from "@aivo/db";
import { getSubjectsForTutor, type TutorKey } from "@aivo/billing-entitlements";
import { resolveSessionAccess } from "@aivo/entitlement-runtime";
import { LessonGenerationError, type StoredGeneratedLesson } from "./generated-studio-v1/index.js";
import {
  LESSON_STUDIO_SYSTEM_PROMPT_SHA256,
  createLessonStudioReserveGenerator,
  publishStudioReserve,
  studioServingRefusal,
} from "./lesson-studio-generation.js";
import { studioScopeOf, type ResolvedStudioPlan, type StudioAssignmentRow, type StudioObjective, type StudioRubric } from "./lesson-studio-plan.js";
import { lessonServingDecision, type LessonServingDecision } from "./lesson-script-mode.js";
import { MODEL_POLICY_VERSION } from "./lesson-script-versions.js";
import { readDiscoveryRelease } from "./discovery-release.js";
import {
  RESERVE_EXPIRY_DAYS,
  RESERVE_TARGET_DAYS,
  claimReserveItem,
  bindReserveSession,
  releaseReserveClaim,
  reserveSafetyPolicyVersion,
  upcomingSchoolDays,
  type FillResult,
  type ReserveFillTrigger,
  type ReserveItem,
  type ReserveMatch,
} from "./lesson-reserve.js";
import { plusDaysIso } from "@aivo/db";
import { learningRouteLog } from "../lib/route-log.js";
import { recordReserveFill } from "../lib/metrics.js";

export const STUDIO_RESERVE_PROMPT_VERSION = `aivo.lesson.v1:${LESSON_STUDIO_SYSTEM_PROMPT_SHA256.slice(0, 16)}`;

/** The coordinates a studio reserve row is pinned to: the assignment occurrence's plan, as resolved now. */
export function studioReserveMatch(assignment: StudioAssignmentRow, resolved: ResolvedStudioPlan): ReserveMatch {
  const objective = assignment.objective as StudioObjective;
  const rubric = assignment.rubric as StudioRubric;
  return {
    tenantId: assignment.tenantId,
    learnerId: assignment.learnerId,
    tutorSlug: assignment.tutorSlug,
    format: "lesson_studio_v1",
    objectiveId: `${objective.id}@${objective.version}`,
    gradeTarget: resolved.server.targetGrade,
    rubricVersion: `${rubric.id}@${rubric.version}`,
    profileRevision: resolved.plan.request.profileRevision,
    promptVersion: STUDIO_RESERVE_PROMPT_VERSION,
    modelPolicyVersion: MODEL_POLICY_VERSION,
    safetyPolicyVersion: reserveSafetyPolicyVersion(),
    groundingKey: studioScopeOf(resolved.plan.request),
  };
}

/** Runtime failures a reserve lesson stands in for: the provider, the review, two rejected candidates, the deadline. */
export function isFreshStudioFailure(err: unknown): boolean {
  return err instanceof LessonGenerationError && ["provider_unavailable", "review_unavailable", "generation_rejected", "cancelled"].includes(err.code);
}

type Resolve = (db: any, assignment: StudioAssignmentRow) => Promise<ResolvedStudioPlan | { code: string; reason?: string }>;

let reserveGenerator: ReturnType<typeof createLessonStudioReserveGenerator> | null = null;

/**
 * Fill a learner's studio reserve: authorized ACTIVE occurrences with no
 * generation yet, for the next school days (an occurrence's Today civil day
 * when it has one), at most RESERVE_TARGET_DAYS per tutor and per call.
 * Never under the discovery hold, never while the studio's serving gate
 * refuses (paused, authored_only, uncertified), never for an unentitled tutor.
 */
export async function fillStudioReserve(
  db: any,
  input: { tenantId: string; learnerId: string; trigger: ReserveFillTrigger; now?: Date },
  deps: { resolve: Resolve; decision?: LessonServingDecision },
): Promise<FillResult> {
  const decision = deps.decision ?? lessonServingDecision();
  if (studioServingRefusal(decision)) return { filled: 0, refused: 0, depth: 0, skipped: "not_llm_required" };
  try {
    const release = await readDiscoveryRelease(db, input.tenantId, input.learnerId);
    if (release.managed && !release.active_revision_id) return { filled: 0, refused: 0, depth: 0, skipped: "discovery_hold" };
  } catch {
    return { filled: 0, refused: 0, depth: 0, skipped: "discovery_hold" };
  }
  const days = await upcomingSchoolDays(db, input.learnerId, RESERVE_TARGET_DAYS, input.now);
  if (days.length === 0) return { filled: 0, refused: 0, depth: 0, skipped: "no_school_days" };
  const lastDay = days[days.length - 1]!;
  const rows = (await db
    .select({ assignment: lessonStudioAssignments, civilDay: learnerPlanTaskOccurrences.civilDay })
    .from(lessonStudioAssignments)
    .leftJoin(learnerPlanTaskOccurrences, eq(learnerPlanTaskOccurrences.id, lessonStudioAssignments.taskOccurrenceId))
    .where(
      and(
        eq(lessonStudioAssignments.tenantId, input.tenantId),
        eq(lessonStudioAssignments.learnerId, input.learnerId),
        eq(lessonStudioAssignments.status, "active"),
        isNull(lessonStudioAssignments.authorizedGenerationId),
      ),
    )
    .orderBy(asc(lessonStudioAssignments.createdAt))
    .limit(12)) as Array<{ assignment: StudioAssignmentRow; civilDay: string | null }>;
  const perTutor = new Map<string, number>();
  let filled = 0;
  let refused = 0;
  reserveGenerator ??= createLessonStudioReserveGenerator();
  for (const { assignment, civilDay } of rows) {
    const planDay = civilDay ? String(civilDay).slice(0, 10) : days[0]!;
    if (planDay > lastDay) continue;
    if ((perTutor.get(assignment.tutorSlug) ?? 0) >= RESERVE_TARGET_DAYS) continue;
    const resolved = await deps.resolve(db, assignment);
    if (!("ok" in resolved) || !resolved.ok) continue;
    const match = studioReserveMatch(assignment, resolved as ResolvedStudioPlan);
    const [existing] = await db
      .select({ id: lessonReserveItems.id })
      .from(lessonReserveItems)
      .where(and(eq(lessonReserveItems.groundingKey, match.groundingKey), eq(lessonReserveItems.state, "ready")))
      .limit(1);
    if (existing) {
      perTutor.set(assignment.tutorSlug, (perTutor.get(assignment.tutorSlug) ?? 0) + 1);
      continue;
    }
    const subjectId = getSubjectsForTutor(assignment.tutorSlug as TutorKey)[0] ?? null;
    if (subjectId && String(process.env.AIVO_ALLOW_UNGATED_TUTORS ?? "").toLowerCase() !== "true") {
      const { access } = await resolveSessionAccess(db, { learnerId: input.learnerId, tenantId: input.tenantId, tutorKey: assignment.tutorSlug as TutorKey, subjectId, requestedAt: new Date() });
      if (!access.allowed && access.denialReason !== "quota_exhausted") continue;
    }
    let captured: Awaited<ReturnType<typeof reserveGenerator>> = null;
    try {
      captured = await reserveGenerator({ db, assignment, resolved: resolved as ResolvedStudioPlan, decision, signal: AbortSignal.timeout(120_000) });
    } catch (err) {
      captured = null;
      learningRouteLog.logger.info(
        { event: "lesson_reserve.fill_refused", format: "LESSON_STUDIO_V1", trigger: input.trigger, code: err instanceof LessonGenerationError ? err.code : "error" },
        "studio reserve generation refused; nothing stored",
      );
    }
    if (!captured || captured.stored.scope !== match.groundingKey) {
      refused += 1;
      recordReserveFill({ outcome: "gate_refused", trigger: input.trigger, format: "lesson_studio_v1" });
      continue;
    }
    const stored = captured.stored;
    await db.insert(lessonReserveItems).values({
      tenantId: input.tenantId,
      learnerId: input.learnerId,
      tutorSlug: assignment.tutorSlug,
      subject: (assignment.plan as { subject?: string }).subject?.slice(0, 160) ?? assignment.tutorSlug,
      format: "lesson_studio_v1",
      skillCode: (assignment.objective as StudioObjective).graphSkillId ?? (assignment.objective as StudioObjective).id,
      objectiveId: match.objectiveId,
      gradeTarget: match.gradeTarget,
      rubricVersion: match.rubricVersion,
      profileRevision: match.profileRevision,
      planDay,
      generationId: stored.generationId,
      contentHash: `sha256:${stored.contentSha256}`,
      promptVersion: match.promptVersion,
      modelPolicyVersion: match.modelPolicyVersion,
      safetyPolicyVersion: match.safetyPolicyVersion,
      groundingKey: match.groundingKey,
      qualityGateResult: { provenance: captured.provenance },
      safetyGateResult: null,
      groundingReceipt: null,
      activityPlan: null,
      script: stored,
      model: stored.modelVersion,
      metering: { attribution: "platform", trigger: input.trigger, assignmentRowId: assignment.id },
      expiresAt: new Date(`${plusDaysIso(planDay, RESERVE_EXPIRY_DAYS)}T23:59:59Z`),
    });
    filled += 1;
    perTutor.set(assignment.tutorSlug, (perTutor.get(assignment.tutorSlug) ?? 0) + 1);
    recordReserveFill({ outcome: "stored", trigger: input.trigger, format: "lesson_studio_v1" });
  }
  const depth = [...perTutor.values()].reduce((a, b) => a + b, 0);
  learningRouteLog.logger.info({ event: "lesson_reserve.filled", format: "LESSON_STUDIO_V1", trigger: input.trigger, filled, refused, depth }, "studio reserve lessons filled");
  return { filled, refused, depth };
}

export interface ServedStudioReserve {
  item: ReserveItem;
  publication: Awaited<ReturnType<typeof publishStudioReserve>>;
}

/**
 * Claim and publish the reserve lesson made for THIS occurrence. Null when
 * none matches (or a fresh generation won the scope meanwhile: the row is
 * then invalidated and the caller reopens what the scope holds).
 */
export async function serveStudioReserve(
  db: any,
  input: { assignment: StudioAssignmentRow; resolved: ResolvedStudioPlan; decision: LessonServingDecision; requestKey?: string | null },
): Promise<ServedStudioReserve | null> {
  const match = studioReserveMatch(input.assignment, input.resolved);
  const claimed = await claimReserveItem(db, match, {
    requestKey: input.requestKey ?? null,
    accept: (item) => (item.script as StoredGeneratedLesson | null)?.scope === match.groundingKey,
  });
  if (!claimed) return null;
  const item = claimed.item;
  let publication: ServedStudioReserve["publication"];
  try {
    publication = await publishStudioReserve({
      db,
      assignment: input.assignment,
      resolved: input.resolved,
      decision: input.decision,
      stored: item.script as StoredGeneratedLesson,
      provenance: ((item.qualityGateResult as { provenance?: Record<string, unknown> } | null)?.provenance ?? {}) as Record<string, unknown>,
      reserve: { itemId: item.id, createdAt: item.createdAt, contentHash: item.contentHash },
    });
  } catch (err) {
    await releaseReserveClaim(db, item.id).catch(() => undefined);
    throw err;
  }
  if (publication.generationId !== item.generationId) {
    // A fresh generation (or an earlier claim) already holds this occurrence.
    await db.execute(sql`UPDATE lesson_reserve_items SET state = 'invalidated', invalidated_at = now(), invalidated_reason = 'plan_changed', claim_request_key = NULL WHERE id = ${item.id}::uuid AND claimed_session_id IS NULL`);
    return null;
  }
  if (publication.lessonSessionId && !claimed.joined) await bindReserveSession(db, item.id, publication.lessonSessionId);
  return { item, publication };
}
