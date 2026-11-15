/**
 * BX04 item 3 — the learner's per-tutor LEVEL is their per-subject progress
 * toward grade, derived live from learning-svc's progress-to-grade-level
 * (which BX01 keyed on skill-graph evidence), never a separate number that
 * can drift from what lessons actually recorded.
 *
 * GET /api/engagement/learners/:learnerId/levels →
 *   { learnerId, levels: [{ tutorSlug, subjectKey, deliveryBand, gradeBand,
 *                           skillsMastered, skillsToGrade, caughtUp }] }
 *
 * The caller's own Authorization header is forwarded to learning-svc, so its
 * learner-access rules decide visibility — this service adds no reach. A
 * short per-(caller, learner) cache keeps hub renders cheap without ever
 * serving one caller a payload fetched under another caller's credentials.
 */
import { FastifyInstance } from "fastify";
import { TUTOR_SUBJECTS } from "@aivo/aivo-intelligence-contracts";
import { canonicalSubjectKey } from "@aivo/scoring";
import { authenticateRequest } from "../auth.js";
import { requireLearnerAccess } from "../lib/learner-access.js";
import { engagementRouteLog } from "../lib/route-log.js";

const IS_PROD = process.env.NODE_ENV === "production";
const LEARNING_SVC_URL =
  process.env.LEARNING_SVC_URL ?? (IS_PROD ? "" : "http://localhost:3004");

export interface TutorLevel {
  tutorSlug: string;
  subjectKey: string;
  deliveryBand: string | null;
  gradeBand: string | null;
  skillsMastered: number;
  skillsToGrade: number | null;
  caughtUp: boolean;
}

/** Canonical subject key → tutor slug (via the shared tutor vocabulary). */
export function tutorForSubjectKey(subjectKey: string): string | null {
  const wanted = canonicalSubjectKey(subjectKey) ?? subjectKey;
  for (const [slug, subjects] of Object.entries(TUTOR_SUBJECTS)) {
    for (const s of subjects as readonly string[]) {
      const key = canonicalSubjectKey(s) ?? s;
      if (key === wanted) return slug;
    }
  }
  return null;
}

interface ProgressSubject {
  subjectKey: string;
  gradeBand: string | null;
  deliveryLevel: string | null;
  caughtUp?: boolean;
  skillsToGrade?: number | null;
  counts?: { masteredIndependent?: number };
}

/** Map one progress-to-grade-level payload onto the levels contract. Pure. */
export function levelsFromProgress(progress: {
  subjects: Record<string, ProgressSubject>;
}): TutorLevel[] {
  const levels: TutorLevel[] = [];
  for (const subject of Object.values(progress.subjects ?? {})) {
    const tutorSlug = tutorForSubjectKey(subject.subjectKey);
    if (!tutorSlug) continue;
    levels.push({
      tutorSlug,
      subjectKey: subject.subjectKey,
      deliveryBand: subject.deliveryLevel ?? null,
      gradeBand: subject.gradeBand ?? null,
      skillsMastered: subject.counts?.masteredIndependent ?? 0,
      skillsToGrade: subject.skillsToGrade ?? null,
      caughtUp: subject.caughtUp === true,
    });
  }
  return levels.sort((a, b) => a.tutorSlug.localeCompare(b.tutorSlug));
}

/**
 * C1 (mobile getLearnerLevels): why a levels list is empty.
 *  - `not_placed`: learning-svc holds no evidence, plan or placement for any
 *    subject of this learner yet — nothing to level.
 *  - `not_configured`: the learner has subject progress, but none of those
 *    subjects maps to a tutor in the shared tutor vocabulary.
 * null when `levels` is non-empty.
 */
export type LevelsEmptyReason = "not_placed" | "not_configured";

export function levelsState(
  progress: { subjects: Record<string, ProgressSubject> },
  levels: TutorLevel[],
): { state: "ok" | "empty"; reason: LevelsEmptyReason | null } {
  if (levels.length > 0) return { state: "ok", reason: null };
  const subjectCount = Object.keys(progress?.subjects ?? {}).length;
  return { state: "empty", reason: subjectCount === 0 ? "not_placed" : "not_configured" };
}

/** Fail-closed body: the read could not be made, so it is not an empty list. */
function unavailable(extra: Record<string, unknown> = {}) {
  return { error: "temporarily_unavailable", code: "temporarily_unavailable", retryable: true, ...extra };
}

const CACHE_TTL_MS = 60_000;
// Keyed by (caller, learner) — NOT by learner alone. The proxy fetch below
// runs under the CALLER's own Authorization header, so learning-svc's access
// rules decide per caller; a per-learner cache would hand caller B the
// payload fetched under caller A's credentials and learning-svc's rules
// would never run for B (BX04 adversarial review). A hit only ever replays
// a decision learning-svc already made for that same caller.
interface LevelsPayloadV2 {
  learnerId: string;
  levels: TutorLevel[];
  state: "ok" | "empty";
  reason: LevelsEmptyReason | null;
  readAt: string;
}
const cache = new Map<string, { at: number; payload: LevelsPayloadV2 }>();

/**
 * The `{ learnerId, levels }` envelope is frozen by IX01
 * (FIXTURE_ENGAGEMENT_LEVELS), so the C1 fields are opt-in: `?contract=v2`
 * adds `state`, `reason` and `readAt`; the default answer is unchanged.
 */
function shapeFor(payload: LevelsPayloadV2, v2: boolean) {
  return v2 ? payload : { learnerId: payload.learnerId, levels: payload.levels };
}
/** Bounded so a long-lived process cannot grow one entry per caller forever. */
const CACHE_MAX_ENTRIES = 1000;

function pruneCache(now: number): void {
  if (cache.size < CACHE_MAX_ENTRIES) return;
  for (const [key, entry] of cache) {
    if (now - entry.at >= CACHE_TTL_MS) cache.delete(key);
  }
  // Still full of live entries: drop the oldest (Map keeps insertion order).
  while (cache.size >= CACHE_MAX_ENTRIES) {
    const oldest = cache.keys().next().value;
    if (oldest === undefined) break;
    cache.delete(oldest);
  }
}

export function registerLevelRoutes(app: FastifyInstance, db: ReturnType<typeof import("@aivo/db").createDb>) {
  app.get("/api/engagement/learners/:learnerId/levels", async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    const { learnerId: rawLearnerId } = request.params as { learnerId: string };
    const ownership = await requireLearnerAccess(db, reply, claims, rawLearnerId, {
      action: "read",
    });
    if (!ownership) return;
    const learnerId = ownership.learnerId;
    const v2 = (request.query as { contract?: string } | undefined)?.contract === "v2";

    const cacheKey = `${claims.sub}:${learnerId}`;
    const cached = cache.get(cacheKey);
    if (cached && Date.now() - cached.at < CACHE_TTL_MS) return shapeFor(cached.payload, v2);

    if (!LEARNING_SVC_URL) {
      return reply.status(503).send(unavailable({ reason: "learning_service_not_configured" }));
    }
    let progress: { subjects: Record<string, ProgressSubject> };
    try {
      const res = await fetch(
        `${LEARNING_SVC_URL}/api/learning/learners/${encodeURIComponent(learnerId)}/progress-to-grade-level`,
        {
          headers: { Authorization: request.headers.authorization ?? "" },
          // Bounded: a stalled upstream must not hold the hub render open.
          signal: AbortSignal.timeout(5_000),
        },
      );
      if (!res.ok) {
        // Fail closed with the typed 503 (was an untyped 502).
        return reply.status(503).send(unavailable({ reason: "progress_read_failed", upstreamStatus: res.status }));
      }
      progress = (await res.json()) as { subjects: Record<string, ProgressSubject> };
    } catch (err) {
      engagementRouteLog.logger.warn({ event: "levels.progress_unreachable", err }, "learning-svc progress read failed");
      return reply.status(503).send(unavailable({ reason: "progress_read_failed" }));
    }

    const levels = levelsFromProgress(progress);
    // `readAt` is the time learning-svc was read — a cached replay keeps it,
    // so it never claims a fresher read than it made.
    const payload: LevelsPayloadV2 = { learnerId: rawLearnerId, levels, ...levelsState(progress, levels), readAt: new Date().toISOString() };
    const now = Date.now();
    pruneCache(now);
    cache.set(cacheKey, { at: now, payload });
    return shapeFor(payload, v2);
  });
}
