/**
 * The generated-lesson reserve's drivers: the nightly pass (every entitled
 * subject of every active learner), the internal fill request (enrollment,
 * the first fill after discovery release), the hub's lazy first fill and the
 * refill after each completed lesson.
 *
 * A lesson-shell reserve lesson is planned by the PREPARE ROUTE itself, so it
 * passes exactly the gates and the planner a fresh start passes: the filler
 * drives `POST /api/learning/lesson-shell/prepare` in-process under its own
 * internal service identity with `reserveFill: true` (the same pattern as the
 * unclaimed-completion sweeper). The route stops at the generation step,
 * fills, and creates nothing else. Each drive fills the objective the planner
 * picks now and the next one in the learner's plan (3 + 2 of the five). When
 * the class's unit ends within the learner's next three school days, it also
 * fills the next unit's first objective ahead, resolved on that unit's first
 * school day (CC9, reserve-next-unit.ts). A studio reserve lesson is filled from the learner's authorized occurrences
 * (lesson-studio-reserve.ts).
 */
import type { FastifyInstance } from "fastify";
import { ALL_TUTOR_KEYS, getSubjectsForTutor, type TutorKey } from "@aivo/billing-entitlements";
import { resolveSessionAccess } from "@aivo/entitlement-runtime";
import { expectedInternalServiceToken } from "../lib/tenant.js";
import { learningRouteLog } from "../lib/route-log.js";
import {
  RESERVE_FILL_SERVICE_NAME,
  activeReservePairs,
  enqueueReserveWork,
  invalidateLearnerTutor,
  invalidateOffPlanObjectives,
  reserveCurriculumPinOf,
  type ReserveCurriculumPin,
  type ReserveFillTrigger,
} from "./lesson-reserve.js";
import { nextUnitLookahead } from "./reserve-next-unit.js";
import { effectiveLessonScriptModeForTenant, servesGeneratedLessonsOnly } from "./lesson-script-mode.js";
import { fillStudioReserve } from "./lesson-studio-reserve.js";
import { resolveForAssignment } from "../routes/lesson-studio.js";

export interface DriveFillResult {
  /** The CURRENT objective's fill (the first prepare call). */
  statusCode: number;
  status: string | null;
  /** Lessons stored by this drive: the current objective's plus the next objective's. */
  filled: number;
  skipped: string | null;
  /** The objective (skill code) the planner picks now, when the fill reached a cell. */
  objectiveId: string | null;
  /** The next objective in the plan (the pick once the current one is mastered), when there is one. */
  nextObjectiveId: string | null;
  /** Lessons stored for the next objective (included in `filled`). */
  nextFilled: number;
  /** Ready rows withdrawn because their objective is neither the current nor the next one. */
  offPlanInvalidated: number;
  /** CC9: the next unit's first school day, when this drive filled ahead for it. */
  nextUnitOn: string | null;
  /** CC9: the objective filled ahead for the next unit. */
  nextUnitObjectiveId: string | null;
  /** CC9: lessons stored ahead for the next unit (included in `filled`). */
  nextUnitFilled: number;
}

interface PrepareFillAnswer {
  statusCode: number;
  status: string | null;
  filled: number;
  skipped: string | null;
  /** With `skipped: "busy"`: the request was kept and runs once the running fill ends. */
  queued: boolean;
  objectiveId: string | null;
  /** CC9: the class unit the cell was planned for, when prepare recorded one. */
  curriculumPin: ReserveCurriculumPin | null;
}

/** One in-process prepare call under the filler's identity, `reserveFill: true`. */
async function prepareFill(
  app: FastifyInstance,
  input: { tenantId: string; learnerId: string; tutorSlug: string; trigger: ReserveFillTrigger },
  plan: { reserveShare: "current" | "next"; reserveAssumeMastered?: string[]; reserveOn?: string },
): Promise<PrepareFillAnswer> {
  const token = expectedInternalServiceToken();
  const res = await app.inject({
    method: "POST",
    url: "/api/learning/lesson-shell/prepare",
    headers: {
      "x-internal-service": RESERVE_FILL_SERVICE_NAME,
      ...(token ? { "x-service-token": token } : {}),
      "x-tenant-id": input.tenantId,
      "content-type": "application/json",
    },
    payload: {
      learnerId: input.learnerId,
      tutorSlug: input.tutorSlug,
      mode: "lesson",
      reserveFill: true,
      reserveFillTrigger: input.trigger,
      reserveShare: plan.reserveShare,
      ...(plan.reserveAssumeMastered ? { reserveAssumeMastered: plan.reserveAssumeMastered } : {}),
      ...(plan.reserveOn ? { reserveOn: plan.reserveOn } : {}),
    },
  });
  let body: Record<string, unknown> = {};
  try {
    body = res.json() as Record<string, unknown>;
  } catch {
    body = {};
  }
  return {
    statusCode: res.statusCode,
    status: typeof body.status === "string" ? body.status : typeof body.code === "string" ? body.code : null,
    filled: typeof body.filled === "number" ? body.filled : 0,
    skipped: typeof body.skipped === "string" ? body.skipped : null,
    queued: body.queued === true,
    objectiveId: typeof body.objectiveId === "string" && body.objectiveId ? body.objectiveId : null,
    curriculumPin: reserveCurriculumPinOf({ reserveCurriculumPin: body.curriculumPin }),
  };
}

/**
 * A current-objective answer after which nothing is planned ahead (no
 * generated reserve here, or another fill holds the pair and this request was
 * not kept). A busy answer that was kept (`queued`) still plans ahead: the
 * running fill is for whatever cell it was asked for, often the objective the
 * plan has just left, and the next objective's request is kept the same way.
 */
const NO_LOOKAHEAD_AFTER = new Set(["not_llm_required", "certified_serves", "paused", "discovery_hold", "busy", "no_generated_path"]);

/**
 * One lesson-shell fill for one learner and tutor, through the prepare route,
 * across the learner's plan:
 *
 *   1. the CURRENT objective (the planner's pick now), up to
 *      RESERVE_CURRENT_OBJECTIVE_LESSONS (3);
 *   2. the NEXT objective: prepare plans again as if the current objective
 *      were mastered (`reserveAssumeMastered`, honoured only for this
 *      identity), up to RESERVE_NEXT_OBJECTIVE_LESSONS (2). Skipped when the
 *      planner has nothing after the current objective;
 *   3. ready rows of any other objective are withdrawn (`plan_changed`): the
 *      plan has left them. Only once both answers are known.
 *
 * A tutor the learner is no longer entitled to (`subscription_needed`) has
 * its ready rows invalidated (`subject_withdrawn`).
 */
export async function driveShellReserveFill(
  app: FastifyInstance,
  db: any,
  input: { tenantId: string; learnerId: string; tutorSlug: string; trigger: ReserveFillTrigger },
): Promise<DriveFillResult> {
  const current = await prepareFill(app, input, { reserveShare: "current" });
  if (current.status === "subscription_needed") {
    await invalidateLearnerTutor(db, { tenantId: input.tenantId, learnerId: input.learnerId, tutorSlug: input.tutorSlug, reason: "subject_withdrawn" });
  }
  if (current.statusCode === 401 || current.statusCode === 403) {
    learningRouteLog.logger.error(
      { event: "lesson_reserve.filler_unauthorized", statusCode: current.statusCode },
      "the reserve filler's service identity was refused; no reserve lesson can be filled until it is fixed",
    );
  }
  const result: DriveFillResult = {
    statusCode: current.statusCode,
    status: current.status,
    filled: current.filled,
    skipped: current.skipped,
    objectiveId: current.objectiveId,
    nextObjectiveId: null,
    nextFilled: 0,
    offPlanInvalidated: 0,
    nextUnitOn: null,
    nextUnitObjectiveId: null,
    nextUnitFilled: 0,
  };
  const s0 = current.objectiveId;
  const stops = current.skipped !== null && NO_LOOKAHEAD_AFTER.has(current.skipped) && !(current.skipped === "busy" && current.queued);
  if (current.statusCode !== 200 || current.status !== "reserve_fill" || !s0 || stops) {
    return result;
  }
  await fillNextObjective(app, db, input, s0, result);
  await fillNextUnitAhead(app, db, input, current.curriculumPin, result);
  return result;
}

/** Step 2 and 3 of `driveShellReserveFill`: the next objective, then withdraw rows the plan has left. */
async function fillNextObjective(
  app: FastifyInstance,
  db: any,
  input: { tenantId: string; learnerId: string; tutorSlug: string; trigger: ReserveFillTrigger },
  s0: string,
  result: DriveFillResult,
): Promise<void> {
  const next = await prepareFill(app, input, { reserveShare: "next", reserveAssumeMastered: [s0] });
  if (next.statusCode !== 200 || next.status !== "reserve_fill") return;
  const s1 = next.objectiveId && next.objectiveId !== s0 ? next.objectiveId : null;
  // The next objective is known (a cell) or known to be none; any other answer leaves the store as it is.
  if (!s1 && next.skipped !== "no_next_objective") return;
  result.nextObjectiveId = s1;
  result.nextFilled = s1 ? next.filled : 0;
  result.filled += result.nextFilled;
  try {
    // Rows filled ahead for the next unit are not judged here (their day has not come).
    result.offPlanInvalidated = await invalidateOffPlanObjectives(db, {
      tenantId: input.tenantId,
      learnerId: input.learnerId,
      tutorSlug: input.tutorSlug,
      keepObjectiveIds: s1 ? [s0, s1] : [s0],
    });
  } catch (err) {
    learningRouteLog.logger.warn({ event: "lesson_reserve.off_plan_invalidate_failed", err }, "rows of objectives the plan has left could not be withdrawn; they expire");
  }
}

/**
 * CC9: when the class unit the current cell was planned for ends within the
 * learner's next three school days, fill the next unit's first objective
 * ahead: prepare resolves the target on that unit's first school day and the
 * rows wait for it. A cell with no class unit, a lookup that fails, or a
 * prepare that refuses leaves the store as it is.
 */
async function fillNextUnitAhead(
  app: FastifyInstance,
  db: any,
  input: { tenantId: string; learnerId: string; tutorSlug: string; trigger: ReserveFillTrigger },
  pin: ReserveCurriculumPin | null,
  result: DriveFillResult,
): Promise<void> {
  if (!pin?.unitId || pin.effectiveOn) return;
  let lookahead: Awaited<ReturnType<typeof nextUnitLookahead>> = null;
  try {
    lookahead = await nextUnitLookahead(db, { learnerId: input.learnerId, curriculumVersionId: pin.curriculumVersionId, unitId: pin.unitId });
  } catch (err) {
    learningRouteLog.logger.warn({ event: "lesson_reserve.next_unit_lookup_failed", err }, "the next unit could not be read; nothing is filled ahead");
    return;
  }
  if (!lookahead) return;
  const ahead = await prepareFill(app, input, { reserveShare: "next", reserveOn: lookahead.on });
  if (ahead.statusCode !== 200 || ahead.status !== "reserve_fill" || !ahead.objectiveId) return;
  result.nextUnitOn = lookahead.on;
  result.nextUnitObjectiveId = ahead.objectiveId;
  result.nextUnitFilled = ahead.filled;
  result.filled += ahead.filled;
}

const recentlyRequested = new Map<string, number>();
const REQUEST_DEDUPE_MS = 30 * 60 * 1000;

/**
 * Every tutor (subject) the learner may start: entitled now, or entitled with
 * its usage window spent (quota is a usage window, still entitled). An
 * unreadable entitlement is skipped; the next nightly pass retries it.
 */
export async function entitledReserveTutors(
  db: any,
  input: { tenantId: string; learnerId: string; now?: Date },
): Promise<string[]> {
  const entitled: string[] = [];
  for (const slug of ALL_TUTOR_KEYS) {
    const subjectId = getSubjectsForTutor(slug as TutorKey)[0] ?? null;
    if (!subjectId) continue;
    try {
      const { access } = await resolveSessionAccess(db, {
        learnerId: input.learnerId,
        tenantId: input.tenantId,
        tutorKey: slug as TutorKey,
        subjectId,
        requestedAt: input.now ?? new Date(),
      });
      if (access.allowed || access.denialReason === "quota_exhausted") entitled.push(slug);
    } catch {
      /* unreadable entitlement: not filled now; the nightly pass retries */
    }
  }
  return entitled;
}

/**
 * Queue fills for a learner (all named tutors, then the studio), deduplicated
 * in-process for 30 minutes per learner and tutor. `dedupeKey` replaces that
 * key, so a caller can ask once per event instead (a completed session).
 * Never blocks.
 */
export function requestReserveFill(
  app: FastifyInstance,
  db: any,
  input: { tenantId: string; learnerId: string; tutorSlugs: string[]; trigger: ReserveFillTrigger; studio?: boolean; dedupeKey?: string },
): number {
  const now = Date.now();
  let queued = 0;
  for (const tutorSlug of input.tutorSlugs.slice(0, 14)) {
    const key = input.dedupeKey ? `${input.dedupeKey}:${tutorSlug}` : `${input.tenantId}:${input.learnerId}:${tutorSlug}`;
    if (now - (recentlyRequested.get(key) ?? 0) < REQUEST_DEDUPE_MS) continue;
    recentlyRequested.set(key, now);
    if (enqueueReserveWork(() => driveShellReserveFill(app, db, { tenantId: input.tenantId, learnerId: input.learnerId, tutorSlug, trigger: input.trigger }))) queued += 1;
  }
  if (input.studio !== false) {
    const key = `${input.tenantId}:${input.learnerId}:studio`;
    if (now - (recentlyRequested.get(key) ?? 0) >= REQUEST_DEDUPE_MS) {
      recentlyRequested.set(key, now);
      if (enqueueReserveWork(() => fillStudioReserve(db, { tenantId: input.tenantId, learnerId: input.learnerId, trigger: input.trigger }, { resolve: resolveForAssignment }))) queued += 1;
    }
  }
  if (recentlyRequested.size > 5000) recentlyRequested.clear();
  return queued;
}

export interface NightlyStats {
  pairs: number;
  /**
   * True when the run reached its pair bound before every active learner's
   * entitled subjects were added: those wait for the next pass, or for the
   * claim, serve and completion triggers.
   */
  bounded: boolean;
  filled: number;
  refused: number;
  failed: number;
}

/**
 * The nightly pass, two pairs at a time and at most `limit` pairs per run:
 * first every active learner/tutor pair (a lesson in the last 14 days or a
 * reserve row), then every other subject each active learner is entitled to.
 * Owner direction 2026-12-03: every enrolled subject keeps its reserve,
 * including one the learner has not opened yet. Entitled subjects are added
 * only for tenants whose lessons are generated-only, since the prepare route
 * refuses a reserve fill anywhere else. A pair the learner is no longer
 * entitled to is still driven once so the prepare route answers
 * subscription_needed and its rows are invalidated.
 */
export async function nightlyReserveFillOnce(
  app: FastifyInstance,
  db: any,
  opts: { limit?: number; tenantId?: string; entitledTutors?: typeof entitledReserveTutors } = {},
): Promise<NightlyStats> {
  const limit = opts.limit ?? 200;
  const active = await activeReservePairs(db, { ...opts, limit });
  const entitledFor = opts.entitledTutors ?? entitledReserveTutors;
  const pairs: typeof active = [];
  const seen = new Set<string>();
  const addPair = (p: (typeof active)[number]) => {
    const key = `${p.tenantId}:${p.learnerId}:${p.tutorSlug ?? ""}`;
    if (seen.has(key)) return;
    seen.add(key);
    pairs.push(p);
  };
  const activeLearners = new Map<string, { tenantId: string; learnerId: string }>();
  for (const p of active) {
    addPair(p);
    activeLearners.set(`${p.tenantId}:${p.learnerId}`, { tenantId: p.tenantId, learnerId: p.learnerId });
  }
  let bounded = false;
  for (const learner of activeLearners.values()) {
    if (pairs.length >= limit) {
      bounded = true;
      break;
    }
    if (!servesGeneratedLessonsOnly(effectiveLessonScriptModeForTenant(learner.tenantId))) continue;
    for (const tutorSlug of await entitledFor(db, learner)) addPair({ ...learner, tutorSku: null, tutorSlug });
  }
  if (pairs.length > limit) {
    bounded = true;
    pairs.length = limit;
  }
  if (bounded) {
    learningRouteLog.logger.warn(
      { event: "lesson_reserve.nightly_bounded", limit, activeLearners: activeLearners.size },
      "nightly reserve fill reached its pair bound; the remaining subjects wait for the next pass",
    );
  }
  const stats: NightlyStats = { pairs: pairs.length, bounded, filled: 0, refused: 0, failed: 0 };
  const learners = new Map<string, { tenantId: string; learnerId: string }>();
  let cursor = 0;
  const worker = async () => {
    while (cursor < pairs.length) {
      const pair = pairs[cursor++]!;
      learners.set(`${pair.tenantId}:${pair.learnerId}`, { tenantId: pair.tenantId, learnerId: pair.learnerId });
      if (!pair.tutorSlug) continue;
      try {
        const r = await driveShellReserveFill(app, db, { tenantId: pair.tenantId, learnerId: pair.learnerId, tutorSlug: pair.tutorSlug, trigger: "nightly" });
        stats.filled += r.filled;
        if (r.statusCode >= 500 && r.status !== "lesson_generation_paused") stats.failed += 1;
      } catch (err) {
        stats.failed += 1;
        learningRouteLog.logger.warn({ event: "lesson_reserve.nightly_pair_failed", err }, "nightly reserve fill failed for one pair");
      }
    }
  };
  await Promise.all([worker(), worker()]);
  for (const learner of learners.values()) {
    try {
      const r = await fillStudioReserve(db, { ...learner, trigger: "nightly" }, { resolve: resolveForAssignment });
      stats.filled += r.filled;
      stats.refused += r.refused;
    } catch (err) {
      stats.failed += 1;
      learningRouteLog.logger.warn({ event: "lesson_reserve.nightly_studio_failed", err }, "nightly studio reserve fill failed for one learner");
    }
  }
  return stats;
}
