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

const CACHE_TTL_MS = 60_000;
// Keyed by (caller, learner) — NOT by learner alone. The proxy fetch below
// runs under the CALLER's own Authorization header, so learning-svc's access
// rules decide per caller; a per-learner cache would hand caller B the
// payload fetched under caller A's credentials and learning-svc's rules
// would never run for B (BX04 adversarial review). A hit only ever replays
// a decision learning-svc already made for that same caller.
const cache = new Map<string, { at: number; payload: unknown }>();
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

    const cacheKey = `${claims.sub}:${learnerId}`;
    const cached = cache.get(cacheKey);
    if (cached && Date.now() - cached.at < CACHE_TTL_MS) return cached.payload;

    if (!LEARNING_SVC_URL) {
      return reply.status(503).send({ error: "LEARNING_SVC_URL is not configured" });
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
        return reply
          .status(502)
          .send({ error: "progress_read_failed", upstreamStatus: res.status });
      }
      progress = (await res.json()) as { subjects: Record<string, ProgressSubject> };
    } catch (err) {
      request.log.warn({ event: "levels.progress_unreachable", err: String(err) }, "learning-svc progress read failed");
      return reply.status(502).send({ error: "progress_read_failed" });
    }

    const payload = { learnerId: rawLearnerId, levels: levelsFromProgress(progress) };
    const now = Date.now();
    pruneCache(now);
    cache.set(cacheKey, { at: now, payload });
    return payload;
  });
}
