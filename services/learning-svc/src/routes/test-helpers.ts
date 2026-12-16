/**
 * Test-only fixture routes for end-to-end and integration tests.
 *
 * Registered ONLY when ALL of the following hold (mirrors identity-svc /
 * family-svc test helpers):
 *   - `LEARNING_TEST_MODE=1`
 *   - `NODE_ENV !== "production"`
 *   - `FIXTURE_AUTH_TOKEN` is set (non-empty)
 *
 * On top of the env gate, EVERY request must present the shared secret in the
 * `x-fixture-auth` header. The comparison is constant-time
 * (crypto.timingSafeEqual over sha256 digests, so length never leaks) and any
 * failure answers a plain 404 — an unauthenticated probe cannot distinguish
 * "test mode off" from "wrong token".
 *
 * The startup logger surfaces a loud warning when this module registers, and
 * the route handlers re-check the env gate on every request as
 * defense-in-depth (flipping the flag at runtime instantly disables them).
 * If LEARNING_TEST_MODE=1 but FIXTURE_AUTH_TOKEN is missing, nothing is
 * registered and exactly one warning is logged (the token value itself is
 * never logged anywhere).
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { and, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { signJWT } from "@aivo/security";
import {
  brainStates,
  createDb,
  entryCheckAttempts,
  entryCheckEvidence,
  entryCheckSessions,
  learnerProfiles,
  learners,
  lessonReserveItems,
  lessonSessions,
  redteamReviewVerdicts,
} from "@aivo/db";
import { RESERVE_FILL_SERVICE_NAME, withReserveTenantContext } from "../services/lesson-reserve.js";
import { expectedInternalServiceToken } from "../lib/tenant.js";
import { buildStagePlan } from "../services/stageplan-builder.js";
import { learningRouteLog } from "../lib/route-log.js";
import { fixtureAuthHeaderOk, fixtureTestModeEnabled } from "../lib/fixture-diagnostics.js";

type Db = ReturnType<typeof createDb>;

/**
 * Provenance marker stamped inside sessionData on every row this module
 * inserts. Converge-deletes filter on it so they can NEVER touch a real
 * (non-fixture) lesson session.
 */
export const FIXTURE_MARKER = "e2e";

/**
 * Deterministic stand-in for the AI-generated lesson prose. Fed through the
 * same `buildStagePlan` the real CONTENT_READY path uses (sessions.ts), so the
 * persisted sessionData.stagePlan has exactly the shape the Tutor Stage
 * runtime and parent co-view read — beats, surfaces, accessibility — without
 * calling any model.
 */
const FIXTURE_LESSON_CONTENT = [
  "Welcome! Today we practice adding two-digit numbers using place value.",
  "First, split each number into tens and ones. Add the tens together, then add the ones together, then combine the two sums.",
  "Try one: 24 + 35. Tens: 20 + 30 = 50. Ones: 4 + 5 = 9. Combined: 59.",
].join("\n\n");

function testModeEnabled(): boolean {
  return fixtureTestModeEnabled();
}

/** Constant-time check of `x-fixture-auth` against FIXTURE_AUTH_TOKEN (lib/fixture-diagnostics.ts). */
function fixtureAuthOk(request: FastifyRequest): boolean {
  return fixtureAuthHeaderOk(request.headers);
}

/** Per-request gate: env still enabled AND header matches, else a flat 404. */
function fixtureGuard(request: FastifyRequest, reply: FastifyReply): boolean {
  if (!testModeEnabled() || !fixtureAuthOk(request)) {
    void reply.status(404).send({ error: "Not found" });
    return false;
  }
  return true;
}

/** What the lesson-shell prepare route answers for a reserve depth probe of the learner's current cell. */
export interface ShellReserveDepthProbe {
  /** `reserve_depth` when prepare planned the cell and counted it; otherwise prepare's own status or code. */
  status: string;
  claimable: number;
  objectiveId: string | null;
  mismatch?: Record<string, number>;
}

/**
 * Ask lesson-shell prepare, under the reserve filler's identity, to plan the
 * learner's current lesson exactly as a lesson start would and count the
 * ready rows its claim would accept (`reserveShare: "depth"`). It counts and
 * stores nothing. A prepare that does not know the probe refuses the share
 * (400 invalid_reserve_fill_request) instead of filling, so the read fails
 * closed at 0 claimable.
 */
export async function probeShellReserveDepth(
  app: FastifyInstance,
  input: {
    tenantId: string;
    learnerId: string;
    tutorSlug: string;
    clientCapabilities?: Record<string, unknown>;
    acceptsStatuses?: string[];
    startFresh?: boolean;
  },
): Promise<ShellReserveDepthProbe> {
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
      reserveShare: "depth",
      ...(input.clientCapabilities ? { clientCapabilities: input.clientCapabilities } : {}),
      ...(input.acceptsStatuses ? { acceptsStatuses: input.acceptsStatuses } : {}),
      ...(input.startFresh !== undefined ? { startFresh: input.startFresh } : {}),
    },
  });
  let body: Record<string, unknown> = {};
  try {
    body = res.json() as Record<string, unknown>;
  } catch {
    body = {};
  }
  const objectiveId = typeof body.objectiveId === "string" && body.objectiveId ? body.objectiveId : null;
  const mismatch = body.mismatch && typeof body.mismatch === "object" && !Array.isArray(body.mismatch)
    ? Object.fromEntries(Object.entries(body.mismatch).filter(([, count]) => typeof count === "number" && Number.isInteger(count)))
    : {};
  if (res.statusCode === 200 && body.status === "reserve_depth" && typeof body.claimable === "number" && Number.isInteger(body.claimable) && body.claimable >= 0) {
    return { status: "reserve_depth", claimable: body.claimable, objectiveId, mismatch: mismatch as Record<string, number> };
  }
  const named = typeof body.code === "string" ? body.code : typeof body.status === "string" ? body.status : null;
  return { status: named ?? `http_${res.statusCode}`, claimable: 0, objectiveId, mismatch: mismatch as Record<string, number> };
}

export async function probeShellReservePin(
  app: FastifyInstance,
  input: {
    tenantId: string;
    learnerId: string;
    tutorSlug: string;
    clientCapabilities?: Record<string, unknown>;
    acceptsStatuses?: string[];
    copies: number;
    expectObjectivePrefix?: string;
  },
): Promise<{ statusCode: number; body: Record<string, unknown> }> {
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
      startFresh: true,
      reserveFill: true,
      reserveShare: "pin",
      copies: input.copies,
      ...(input.expectObjectivePrefix ? { expectObjectivePrefix: input.expectObjectivePrefix } : {}),
      ...(input.clientCapabilities ? { clientCapabilities: input.clientCapabilities } : {}),
      ...(input.acceptsStatuses ? { acceptsStatuses: input.acceptsStatuses } : {}),
    },
  });
  try {
    return { statusCode: res.statusCode, body: res.json() as Record<string, unknown> };
  } catch {
    return { statusCode: res.statusCode, body: {} };
  }
}

// Mirror the stored-name guards in family-svc/src/routes/test-helpers.ts.
/** How far back `lesson-reserve-depth` may read rejected verdicts (3 hours). */
const RECENT_REJECTIONS_WINDOW_MS = 3 * 60 * 60 * 1000;
const RECENT_REJECTIONS_LIMIT = 6;
const SAFE_VERDICT_CODE_RE = /^[A-Za-z0-9_.:\-]{1,96}$/;

export interface RecentRejection {
  verdictId: string;
  createdAt: string;
  failureReasons: string[];
  details: Array<{ dimension: string; quote: string }>;
}

/**
 * The red-team verdicts that rejected a lesson in one tenant since `from`,
 * newest first: codes that match the safe-code shape, and at most three
 * quotes of at most 200 characters with control characters removed (the same
 * bounds as a fixture prepare refusal's reviewFailureDetails).
 */
async function readRecentRejections(db: Db, tenantId: string, from: Date): Promise<RecentRejection[]> {
  const rows = await db
    .select({ verdictId: redteamReviewVerdicts.verdictId, createdAt: redteamReviewVerdicts.createdAt, verdict: redteamReviewVerdicts.verdict })
    .from(redteamReviewVerdicts)
    .where(
      and(
        eq(redteamReviewVerdicts.tenantId, tenantId),
        eq(redteamReviewVerdicts.outcome, "rejected"),
        gte(redteamReviewVerdicts.createdAt, from),
      ),
    )
    .orderBy(desc(redteamReviewVerdicts.createdAt))
    .limit(RECENT_REJECTIONS_LIMIT);
  return rows.map((row) => {
    const verdict = (row.verdict ?? {}) as { failureReasons?: unknown; evidence?: unknown };
    const failureReasons = Array.isArray(verdict.failureReasons)
      ? verdict.failureReasons.filter((c): c is string => typeof c === "string" && SAFE_VERDICT_CODE_RE.test(c)).slice(0, 8)
      : [];
    const details: Array<{ dimension: string; quote: string }> = [];
    for (const e of Array.isArray(verdict.evidence) ? verdict.evidence : []) {
      const item = e as { code?: unknown; quote?: unknown } | null;
      if (!item || typeof item.code !== "string" || typeof item.quote !== "string") continue;
      if (!SAFE_VERDICT_CODE_RE.test(item.code)) continue;
      const quote = item.quote.replace(/[\x00-\x1f\x7f]+/g, " ").trim().slice(0, 200);
      if (!quote) continue;
      details.push({ dimension: item.code, quote });
      if (details.length >= 3) break;
    }
    return {
      verdictId: String(row.verdictId).slice(0, 160),
      createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : String(row.createdAt),
      failureReasons,
      details,
    };
  });
}

function isE2EFixtureName(value: unknown): boolean {
  const marker = (process.env.E2E_LEARNER_NAME_MARKER || "E2E").trim();
  const storedName = String(value ?? "").trim();
  const tokens = storedName.split(/\s+/).filter(Boolean);
  const inNamespace = tokens.length >= 2 && tokens[tokens.length - 1].toLowerCase() === marker.toLowerCase();
  const legacyPerRun = /^(Ext|Ctl)[0-9]+[a-z][0-9]+$/.test(storedName);
  const legacyMarkerFirstNames = ["E2E Alpha", "E2E Beta", "E2E Setup"].some((name) => {
    const first = name.slice("E2E ".length);
    return storedName.toLowerCase() === `${marker} ${first}`.toLowerCase();
  });
  return inNamespace || legacyPerRun || legacyMarkerFirstNames;
}

export interface TestHelperRouteOptions {
  /** Replaces the in-process prepare probe (tests). */
  probeShellReserveDepth?: (input: {
    tenantId: string;
    learnerId: string;
    tutorSlug: string;
    clientCapabilities?: Record<string, unknown>;
    acceptsStatuses?: string[];
    startFresh?: boolean;
  }) => Promise<ShellReserveDepthProbe>;
}

export function registerTestHelperRoutes(app: FastifyInstance, db: Db, opts: TestHelperRouteOptions = {}): void {
  if (process.env.LEARNING_TEST_MODE !== "1" || process.env.NODE_ENV === "production") return;

  // Fixture-route diagnostics (mobile E2E delta, gap G): registered whenever
  // LEARNING_TEST_MODE is on — even with FIXTURE_AUTH_TOKEN unset — so CI can
  // tell "test mode off" (404: route absent) from "token mismatch or
  // unconfigured" (401 here) from "available" (200 + build SHA). Narrow,
  // deliberate exception to the 404-indistinguishability rule: staging-only
  // by the TEST_MODE + non-production gate, reveals only test-mode presence
  // plus the build commit, and unlocks NO mutating route — everything below
  // keeps the strict 404-on-mismatch guard.
  app.get("/api/__test__/status", async (request, reply) => {
    if (process.env.LEARNING_TEST_MODE !== "1" || process.env.NODE_ENV === "production") {
      return reply.status(404).send({ error: "Not found" });
    }
    if (!fixtureAuthOk(request)) {
      return reply.status(401).send({ error: "fixture-auth" });
    }
    return {
      ok: true,
      service: "learning-svc",
      testMode: true,
      fixtureAuth: "ok",
      sha: process.env.GIT_SHA || process.env.AGENT_BUILD_SHA || null,
    };
  });

  if (!process.env.FIXTURE_AUTH_TOKEN) {
    // ONE warning, nothing registered. Never log the token (there is none,
    // and no code path here ever prints it when there is one).
    learningRouteLog.logger.warn(
      "LEARNING_TEST_MODE=1 but FIXTURE_AUTH_TOKEN is unset — /api/__test__/* helper routes NOT registered.",
    );
    return;
  }

  learningRouteLog.logger.warn(
    "LEARNING_TEST_MODE=1: registering /api/__test__/* helper routes (x-fixture-auth gated). NEVER enable in production.",
  );

  // Liveness probe for the e2e harness: 200 + this exact body means learning
  // test mode is on AND the caller holds the fixture token; anything else 404s.
  app.get("/api/__test__/health", async (request, reply) => {
    if (!fixtureGuard(request, reply)) return;
    return { ok: true, mode: "test", service: "learning-svc" };
  });

  // Converge to "this learner has exactly ONE not-started lesson visible to
  // the parent": delete previous fixture rows, insert one CONTENT_READY
  // lesson session. family-svc's loadLessonRuns (engagement.ts) maps the row
  // to status "ready" (CONTENT_READY is neither COMPLETED nor
  // IN_PROGRESS/CONTENT_GENERATING), tutorSku ADDON_TUTOR_MATH → tutor
  // "nova" via SKU_TO_TUTOR, and subject "math" normalizes to itself.
  app.post<{
    Body: { learnerId?: string; subject?: string; tutorSku?: string; tenantId?: string };
  }>("/api/__test__/lesson-session", async (request, reply) => {
    if (!fixtureGuard(request, reply)) return;

    const body = request.body ?? {};
    const learnerId = body.learnerId;
    if (!learnerId || typeof learnerId !== "string") {
      return reply.status(400).send({ error: "learnerId required" });
    }
    const subject = body.subject || "math";
    const tutorSku = body.tutorSku || "ADDON_TUTOR_MATH";

    // 1. Resolve tenantId: explicit body value, else inherit from any
    //    existing lesson session of this learner.
    let tenantId = body.tenantId;
    if (!tenantId) {
      const [existing] = await db
        .select({ tenantId: lessonSessions.tenantId })
        .from(lessonSessions)
        .where(eq(lessonSessions.learnerId, learnerId))
        .limit(1);
      tenantId = existing?.tenantId;
    }
    if (!tenantId) {
      return reply.status(422).send({
        error: "tenantId unresolvable",
        detail:
          "This learner has no existing lesson sessions to infer a tenant from — pass tenantId in the request body.",
      });
    }

    try {
      // 2. Converge, don't accumulate: drop ONLY prior fixture-marked
      //    CONTENT_READY rows for this learner (real sessions are untouched).
      await db
        .delete(lessonSessions)
        .where(
          and(
            eq(lessonSessions.learnerId, learnerId),
            eq(lessonSessions.status, "CONTENT_READY"),
            sql`${lessonSessions.sessionData} ->> 'fixture' = ${FIXTURE_MARKER}`,
          ),
        );

      // 3. Insert ONE not-started lesson. sessionData mirrors what the real
      //    generation path persists at CONTENT_READY (sessions.ts):
      //    { stagePlan } built by buildStagePlan — plus the fixture marker.
      const stagePlan = buildStagePlan(FIXTURE_LESSON_CONTENT, {
        subject,
        topic: `E2E fixture lesson (${subject})`,
      });
      const [session] = await db
        .insert(lessonSessions)
        .values({
          tenantId,
          learnerId,
          tutorSku,
          subject,
          status: "CONTENT_READY",
          contentType: "LESSON",
          sessionData: { stagePlan, fixture: FIXTURE_MARKER },
        })
        .returning();

      return reply.status(201).send({ sessionId: session.id, status: "CONTENT_READY" });
    } catch (err) {
      // FK violations (unknown learner/tenant id) are caller errors, not 500s.
      const code = (err as { code?: string }).code;
      if (code === "23503") {
        return reply.status(422).send({
          error: "invalid reference",
          detail: "learnerId and tenantId must reference existing learners/tenants rows.",
        });
      }
      learningRouteLog.logger.error({ err }, "lesson-session fixture failed");
      return reply.status(500).send({ error: "fixture seed failed" });
    }
  });

  // Converge to "this learner has NO entry-check session for this domain":
  // delete every entry_check_sessions row for (tenantId, learnerId, domain)
  // — a completed check hides the offer card forever, and an open session
  // abandoned mid-run makes the next lane resume instead of starting fresh —
  // along with its attempts and evidence, in ONE transaction. The adaptive-
  // domains read then reports the domain offerable again. Idempotent: a
  // second call deletes nothing and still answers 200 { deletedSessions: 0 }.
  app.post<{ Body: { learnerId?: string; domain?: string; tenantId?: string } }>(
    "/api/__test__/entry-check-reset",
    async (request, reply) => {
      if (!fixtureGuard(request, reply)) return;

      const body = request.body ?? {};
      const learnerId = body.learnerId;
      const domain = body.domain;
      const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      if (!learnerId || typeof learnerId !== "string" || !UUID.test(learnerId)) {
        return reply.status(400).send({ error: "learnerId required (uuid)" });
      }
      if (!domain || typeof domain !== "string" || domain.trim().length === 0) {
        return reply.status(400).send({ error: "domain required" });
      }
      if (body.tenantId !== undefined && (typeof body.tenantId !== "string" || !UUID.test(body.tenantId))) {
        return reply.status(400).send({ error: "tenantId malformed (uuid)" });
      }

      const [learnerRow] = await db
        .select({ id: learners.id, tenantId: learners.tenantId })
        .from(learners)
        .where(eq(learners.id, learnerId))
        .limit(1);
      if (!learnerRow || (body.tenantId && body.tenantId !== learnerRow.tenantId)) {
        return reply.status(404).send({ error: "learner not found" });
      }
      const tenantId = learnerRow.tenantId;

      try {
        const deletedSessions = await db.transaction(async (tx) => {
          const sessions = await tx
            .select({ id: entryCheckSessions.id })
            .from(entryCheckSessions)
            .where(
              and(
                eq(entryCheckSessions.tenantId, tenantId),
                eq(entryCheckSessions.learnerId, learnerId),
                eq(entryCheckSessions.domain, domain),
              ),
            );
          const ids = sessions.map((s) => s.id);
          if (ids.length === 0) return 0;
          // Children first: attempts and evidence both reference session_id.
          await tx.delete(entryCheckEvidence).where(inArray(entryCheckEvidence.sessionId, ids));
          await tx.delete(entryCheckAttempts).where(inArray(entryCheckAttempts.sessionId, ids));
          await tx.delete(entryCheckSessions).where(inArray(entryCheckSessions.id, ids));
          return ids.length;
        });
        return reply.status(200).send({ deletedSessions });
      } catch (err) {
        learningRouteLog.logger.error({ err }, "entry-check-reset fixture failed");
        return reply.status(500).send({ error: "fixture reset failed" });
      }
    },
  );

  // Converge to "this learner's lesson-shell brain gate is open": the shell's
  // prepare route (lesson-shell.ts) answers missing_brain when the learner has
  // NO brain_states row or the latest row is not approved/amended — the exact
  // state every staging fixture learner sat in on 2026-08-27 (mobile E2E run
  // 237: "Almost ready" instead of a lesson). Idempotent: an already-approved
  // latest row is reused (200); otherwise ONE approved row is appended at
  // latest-version+1 (201) — history is never mutated.
  app.post<{ Body: { learnerId?: string; tenantId?: string } }>(
    "/api/__test__/brain-state",
    async (request, reply) => {
      if (!fixtureGuard(request, reply)) return;

      const body = request.body ?? {};
      const learnerId = body.learnerId;
      if (!learnerId || typeof learnerId !== "string") {
        return reply.status(400).send({ error: "learnerId required" });
      }

      const [learnerRow] = await db
        .select({ id: learners.id, tenantId: learners.tenantId })
        .from(learners)
        .where(eq(learners.id, learnerId))
        .limit(1);
      if (!learnerRow) {
        return reply.status(422).send({ error: "unknown learner", detail: "learnerId must reference an existing learners row." });
      }
      const tenantId = body.tenantId || learnerRow.tenantId;

      try {
        const [latest] = await db
          .select({ id: brainStates.id, version: brainStates.version, approvalStatus: brainStates.approvalStatus })
          .from(brainStates)
          .where(eq(brainStates.learnerId, learnerId))
          .orderBy(desc(brainStates.version))
          .limit(1);
        if (latest && (latest.approvalStatus === "approved" || latest.approvalStatus === "amended")) {
          return reply.status(200).send({ brainStateId: latest.id, approvalStatus: latest.approvalStatus, reused: true });
        }
        const [row] = await db
          .insert(brainStates)
          .values({
            tenantId,
            learnerId,
            approvalStatus: "approved",
            version: (latest?.version ?? 0) + 1,
            parentNotes: `E2E fixture (${FIXTURE_MARKER}): approved brain state for the lesson-shell gate`,
          })
          .returning({ id: brainStates.id, approvalStatus: brainStates.approvalStatus });
        return reply.status(201).send({ brainStateId: row.id, approvalStatus: row.approvalStatus, reused: false });
      } catch (err) {
        const code = (err as { code?: string }).code;
        if (code === "23503") {
          return reply.status(422).send({
            error: "invalid reference",
            detail: "learnerId and tenantId must reference existing learners/tenants rows.",
          });
        }
        learningRouteLog.logger.error({ err }, "brain-state fixture failed");
        return reply.status(500).send({ error: "fixture seed failed" });
      }
    },
  );

  // READ ONLY. How many reviewed lesson-shell lessons the learner's next
  // lesson start for one tutor could claim (`claimable`: rows matching the
  // current cell exactly, by the claim's own match), beside every ready row
  // for that tutor (`readyTotal`, any objective). The fixture controller's
  // lesson.servable alias waits on `claimable`: staging runs 1269 to 1286
  // lost the Focus journeys to a refused lesson while the lane reported
  // ready, and the 2026-12-11 run counted two next-objective rows as servable
  // while the current objective had none. `readyLessons` is `claimable`. It
  // writes nothing: the current cell is planned by lesson-shell prepare's
  // depth probe, which counts and stores nothing.
  //
  // `rejectionsSince` (optional, an ISO time at most RECENT_REJECTIONS_WINDOW_MS
  // ago) adds `recentRejections`: the red-team verdicts that rejected a lesson
  // in the learner's tenant since then, newest first, with their failure codes
  // and at most three bounded reviewer quotes each. The background reserve
  // refill reviews its drafts out of any request, so its rejections never reach
  // a prepare refusal; this is the only place the fixture controller can read
  // why the reserve stayed empty. E2E fixture learners only (any other learner
  // answers `recentRejections: []`), and the route keeps its fixture guard.
  app.post<{ Body: { learnerId?: string; tutorSlug?: string; rejectionsSince?: string } }>(
    "/api/__test__/lesson-reserve-depth",
    async (request, reply) => {
      if (!fixtureGuard(request, reply)) return;
      const { learnerId, tutorSlug, rejectionsSince } = request.body ?? {};
      if (!learnerId || typeof learnerId !== "string") {
        return reply.status(400).send({ error: "learnerId required" });
      }
      if (!tutorSlug || typeof tutorSlug !== "string" || !/^[a-z0-9-]{1,40}$/.test(tutorSlug)) {
        return reply.status(400).send({ error: "tutorSlug required" });
      }
      let rejectionsFrom: Date | null = null;
      if (rejectionsSince !== undefined) {
        const at = typeof rejectionsSince === "string" ? new Date(rejectionsSince) : new Date(Number.NaN);
        if (!Number.isFinite(at.getTime()) || at.getTime() < Date.now() - RECENT_REJECTIONS_WINDOW_MS) {
          return reply.status(400).send({ error: "rejectionsSince must be an ISO time within the last 3 hours" });
        }
        rejectionsFrom = at;
      }
      const [learnerRow] = await db
        .select({ id: learners.id, tenantId: learners.tenantId, name: learners.name })
        .from(learners)
        .where(eq(learners.id, learnerId))
        .limit(1);
      if (!learnerRow) {
        return reply.status(422).send({ error: "unknown learner", detail: "learnerId must reference an existing learners row." });
      }
      const rows = await withReserveTenantContext<Array<{ id: string }>>(db, learnerRow.tenantId, (tx) =>
        tx
          .select({ id: lessonReserveItems.id })
          .from(lessonReserveItems)
          .where(
            and(
              eq(lessonReserveItems.tenantId, learnerRow.tenantId),
              eq(lessonReserveItems.learnerId, learnerId),
              eq(lessonReserveItems.tutorSlug, tutorSlug),
              eq(lessonReserveItems.format, "lesson_shell"),
              eq(lessonReserveItems.state, "ready"),
              // Expired rows can stay `ready` until swept; they are not ready to claim.
              sql`${lessonReserveItems.expiresAt} > now()`,
            ),
          ),
      );
      const probe = await (opts.probeShellReserveDepth ?? ((input) => probeShellReserveDepth(app, input)))({
        tenantId: learnerRow.tenantId,
        learnerId,
        tutorSlug,
      });
      const recentRejections =
        rejectionsFrom && isE2EFixtureName(learnerRow.name)
          ? await readRecentRejections(db, learnerRow.tenantId, rejectionsFrom)
          : undefined;
      return reply.status(200).send({
        claimable: probe.claimable,
        readyTotal: rows.length,
        readyLessons: probe.claimable,
        objectiveId: probe.objectiveId,
        mismatch: probe.mismatch ?? {},
        probe: probe.status,
        ...(rejectionsFrom ? { recentRejections: recentRejections ?? [] } : {}),
      });
    },
  );

  app.post<{
    Body: {
      learnerId?: string;
      tutorSlug?: string;
      clientCapabilities?: Record<string, unknown>;
      acceptsStatuses?: string[];
      copies?: number;
      expectObjectivePrefix?: string;
    };
  }>("/api/__test__/lesson-pinned-alpha", async (request, reply) => {
    if (!fixtureGuard(request, reply)) return;
    const body = request.body ?? {};
    const learnerId = body.learnerId;
    const tutorSlug = body.tutorSlug;
    if (!learnerId || typeof learnerId !== "string") {
      return reply.status(400).send({ error: "learnerId required" });
    }
    if (!tutorSlug || typeof tutorSlug !== "string" || !/^[a-z0-9-]{1,40}$/.test(tutorSlug)) {
      return reply.status(400).send({ error: "tutorSlug required" });
    }
    if (body.clientCapabilities !== undefined && (!body.clientCapabilities || typeof body.clientCapabilities !== "object" || Array.isArray(body.clientCapabilities))) {
      return reply.status(400).send({ error: "clientCapabilities must be an object" });
    }
    if (body.acceptsStatuses !== undefined && (!Array.isArray(body.acceptsStatuses) || body.acceptsStatuses.some((value) => typeof value !== "string"))) {
      return reply.status(400).send({ error: "acceptsStatuses must be an array of strings" });
    }
    if (body.expectObjectivePrefix !== undefined && (typeof body.expectObjectivePrefix !== "string" || !body.expectObjectivePrefix)) {
      return reply.status(400).send({ error: "expectObjectivePrefix must be a non-empty string" });
    }
    const copies = body.copies === undefined ? 2 : body.copies;
    if (typeof copies !== "number" || !Number.isInteger(copies) || copies < 1) {
      return reply.status(400).send({ error: "copies must be a positive integer" });
    }
    const targetCopies = Math.min(4, copies);
    const [learnerRow] = await db
      .select({ id: learners.id, tenantId: learners.tenantId, name: learners.name, userId: learners.userId })
      .from(learners)
      .where(eq(learners.id, learnerId))
      .limit(1);
    if (!learnerRow || !isE2EFixtureName(learnerRow.name)) {
      return reply.status(409).send({ error: "not_e2e_fixture" });
    }

    const mobileProbeInput = {
      tenantId: learnerRow.tenantId,
      learnerId,
      tutorSlug,
      ...(body.clientCapabilities ? { clientCapabilities: body.clientCapabilities } : {}),
      ...(body.acceptsStatuses ? { acceptsStatuses: body.acceptsStatuses } : {}),
      startFresh: true,
    };
    const depth = await (opts.probeShellReserveDepth ?? ((input) => probeShellReserveDepth(app, input)))(mobileProbeInput);
    if (!depth.objectiveId) {
      return reply.status(409).send({ error: "objective_unavailable", probe: depth.status, mismatch: depth.mismatch ?? {} });
    }
    if (body.expectObjectivePrefix && !depth.objectiveId.startsWith(body.expectObjectivePrefix)) {
      return reply.status(409).send({ error: "objective_drift", objectiveId: depth.objectiveId, mismatch: depth.mismatch ?? {} });
    }
    if (depth.status !== "reserve_depth") {
      return reply.status(409).send({ error: "prepare_unavailable", probe: depth.status, objectiveId: depth.objectiveId, mismatch: depth.mismatch ?? {} });
    }

    const inFlight = await db
      .select({ id: lessonSessions.id, sessionData: lessonSessions.sessionData })
      .from(lessonSessions)
      .where(and(
        eq(lessonSessions.learnerId, learnerId),
        inArray(lessonSessions.status, ["CONTENT_READY", "IN_PROGRESS"]),
      ));
    const sessionIds = inFlight.flatMap((row) => {
      const sessionData = row.sessionData as Record<string, unknown> | null;
      const shell = sessionData?.lessonShell;
      return shell && typeof shell === "object" && !Array.isArray(shell) &&
        (shell as Record<string, unknown>).tutorSlug === tutorSlug
        ? [row.id]
        : [];
    });
    if (sessionIds.length > 0) {
      if (!learnerRow.userId) return reply.status(409).send({ error: "session_abandon_failed" });
      const learnerToken = await signJWT({
        sub: learnerRow.userId,
        tenantId: learnerRow.tenantId,
        learnerId,
        role: "LEARNER",
      });
      for (const sessionId of sessionIds) {
        const abandoned = await app.inject({
          method: "POST",
          url: `/api/learning/lesson-shell/${sessionId}/abandon`,
          headers: { authorization: `Bearer ${learnerToken}` },
        });
        if (abandoned.statusCode !== 200) return reply.status(409).send({ error: "session_abandon_failed" });
      }
    }

    const pinned = await probeShellReservePin(app, {
      tenantId: learnerRow.tenantId,
      learnerId,
      tutorSlug,
      copies: targetCopies,
      ...(body.expectObjectivePrefix ? { expectObjectivePrefix: body.expectObjectivePrefix } : {}),
      ...(body.clientCapabilities ? { clientCapabilities: body.clientCapabilities } : {}),
      ...(body.acceptsStatuses ? { acceptsStatuses: body.acceptsStatuses } : {}),
    });
    if (pinned.statusCode !== 200 || pinned.body.status !== "reserve_pinned") {
      return reply.status(409).send({
        ...pinned.body,
        error: typeof pinned.body.error === "string" ? pinned.body.error : "reserve_refused",
        objectiveId: typeof pinned.body.objectiveId === "string" ? pinned.body.objectiveId : depth.objectiveId,
        refusalCodes: Array.isArray(pinned.body.refusalCodes) ? pinned.body.refusalCodes : [],
        mismatch: depth.mismatch ?? {},
      });
    }
    return reply.status(200).send(pinned.body);
  });

  // Converge to "this learner's lesson-shell baseline gate is open": the
  // shell's prepare route (lesson-shell.ts) answers baseline_required when
  // the learner has NO learner_profiles row (the canonical adaptive-baseline
  // artifact assessment-svc's finalizer writes) — the web learner-readiness
  // fixture only writes the WEB mirror's learner_baselines, which the
  // learning-svc gate never reads (android shard-3 run 33412259339: "Let's
  // find your starting point first" instead of Step 1). Idempotent: an
  // existing profile row is reused (200) — the gate keys on row presence
  // (baseline_completed_at is NOT NULL with default) — otherwise ONE minimal
  // neutral-placement row is inserted (201; θ=0, defaults elsewhere).
  app.post<{ Body: { learnerId?: string; tenantId?: string } }>(
    "/api/__test__/baseline-profile",
    async (request, reply) => {
      if (!fixtureGuard(request, reply)) return;

      const body = request.body ?? {};
      const learnerId = body.learnerId;
      if (!learnerId || typeof learnerId !== "string") {
        return reply.status(400).send({ error: "learnerId required" });
      }

      const [learnerRow] = await db
        .select({ id: learners.id, tenantId: learners.tenantId })
        .from(learners)
        .where(eq(learners.id, learnerId))
        .limit(1);
      if (!learnerRow) {
        return reply.status(422).send({ error: "unknown learner", detail: "learnerId must reference an existing learners row." });
      }
      const tenantId = body.tenantId || learnerRow.tenantId;

      try {
        const [existing] = await db
          .select({ id: learnerProfiles.id, baselineCompletedAt: learnerProfiles.baselineCompletedAt })
          .from(learnerProfiles)
          .where(eq(learnerProfiles.learnerId, learnerId))
          .limit(1);
        if (existing) {
          return reply.status(200).send({
            profileId: existing.id,
            baselineCompletedAt: existing.baselineCompletedAt?.toISOString() ?? null,
            reused: true,
          });
        }
        const [row] = await db
          .insert(learnerProfiles)
          .values({ tenantId, learnerId })
          .returning({ id: learnerProfiles.id, baselineCompletedAt: learnerProfiles.baselineCompletedAt });
        return reply.status(201).send({
          profileId: row.id,
          baselineCompletedAt: row.baselineCompletedAt?.toISOString() ?? null,
          reused: false,
        });
      } catch (err) {
        const code = (err as { code?: string }).code;
        if (code === "23503") {
          return reply.status(422).send({
            error: "invalid reference",
            detail: "learnerId and tenantId must reference existing learners/tenants rows.",
          });
        }
        learningRouteLog.logger.error({ err }, "baseline-profile fixture failed");
        return reply.status(500).send({ error: "fixture seed failed" });
      }
    },
  );
}
