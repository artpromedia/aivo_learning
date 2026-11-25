/**
 * The generated-lesson reserve's drivers: the nightly pass, the internal
 * fill request (enrollment, the first fill after discovery release) and the
 * hub's lazy first fill.
 *
 * A lesson-shell reserve lesson is planned by the PREPARE ROUTE itself, so it
 * passes exactly the gates and the planner a fresh start passes: the filler
 * drives `POST /api/learning/lesson-shell/prepare` in-process under its own
 * internal service identity with `reserveFill: true` (the same pattern as the
 * unclaimed-completion sweeper). The route stops at the generation step,
 * fills, and creates nothing else. A studio reserve lesson is filled from the
 * learner's authorized occurrences (lesson-studio-reserve.ts).
 */
import type { FastifyInstance } from "fastify";
import { expectedInternalServiceToken } from "../lib/tenant.js";
import { learningRouteLog } from "../lib/route-log.js";
import {
  RESERVE_FILL_SERVICE_NAME,
  activeReservePairs,
  enqueueReserveWork,
  invalidateLearnerTutor,
  type ReserveFillTrigger,
} from "./lesson-reserve.js";
import { fillStudioReserve } from "./lesson-studio-reserve.js";
import { resolveForAssignment } from "../routes/lesson-studio.js";

export interface DriveFillResult {
  statusCode: number;
  status: string | null;
  filled: number;
  skipped: string | null;
}

/**
 * One lesson-shell fill for one learner and tutor, through the prepare route.
 * A tutor the learner is no longer entitled to (`subscription_needed`) has
 * its ready rows invalidated (`subject_withdrawn`).
 */
export async function driveShellReserveFill(
  app: FastifyInstance,
  db: any,
  input: { tenantId: string; learnerId: string; tutorSlug: string; trigger: ReserveFillTrigger },
): Promise<DriveFillResult> {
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
    payload: { learnerId: input.learnerId, tutorSlug: input.tutorSlug, mode: "lesson", reserveFill: true, reserveFillTrigger: input.trigger },
  });
  let body: Record<string, unknown> = {};
  try {
    body = res.json() as Record<string, unknown>;
  } catch {
    body = {};
  }
  const status = typeof body.status === "string" ? body.status : typeof body.code === "string" ? body.code : null;
  if (status === "subscription_needed") {
    await invalidateLearnerTutor(db, { tenantId: input.tenantId, learnerId: input.learnerId, tutorSlug: input.tutorSlug, reason: "subject_withdrawn" });
  }
  if (res.statusCode === 401 || res.statusCode === 403) {
    learningRouteLog.logger.error(
      { event: "lesson_reserve.filler_unauthorized", statusCode: res.statusCode },
      "the reserve filler's service identity was refused; no reserve lesson can be filled until it is fixed",
    );
  }
  return {
    statusCode: res.statusCode,
    status,
    filled: typeof body.filled === "number" ? body.filled : 0,
    skipped: typeof body.skipped === "string" ? body.skipped : null,
  };
}

const recentlyRequested = new Map<string, number>();
const REQUEST_DEDUPE_MS = 30 * 60 * 1000;

/** Queue fills for a learner (all named tutors, then the studio), deduplicated in-process. Never blocks. */
export function requestReserveFill(
  app: FastifyInstance,
  db: any,
  input: { tenantId: string; learnerId: string; tutorSlugs: string[]; trigger: ReserveFillTrigger; studio?: boolean },
): number {
  const now = Date.now();
  let queued = 0;
  for (const tutorSlug of input.tutorSlugs.slice(0, 14)) {
    const key = `${input.tenantId}:${input.learnerId}:${tutorSlug}`;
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
  filled: number;
  refused: number;
  failed: number;
}

/**
 * The nightly pass: every active learner/tutor pair (a lesson in the last
 * 14 days or a reserve row), bounded per run, two at a time.
 */
export async function nightlyReserveFillOnce(app: FastifyInstance, db: any, opts: { limit?: number; tenantId?: string } = {}): Promise<NightlyStats> {
  const pairs = await activeReservePairs(db, opts);
  const stats: NightlyStats = { pairs: pairs.length, filled: 0, refused: 0, failed: 0 };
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
