/**
 * Test-only fixture routes for tutor-svc.
 *
 * Registered ONLY when ALL THREE hold (mirrors the identity-svc /
 * family-svc `/api/__test__/*` convention):
 *   - `TUTOR_TEST_MODE=1`
 *   - `NODE_ENV !== "production"`
 *   - `FIXTURE_AUTH_TOKEN` is set (non-empty)
 *
 * These helpers MUST NEVER exist in a deploy: they insert homework
 * assignments directly, deliberately bypassing the OCR / ai-svc pipeline,
 * so the E2E health gate can observe a deterministic "READY" assignment
 * without live AI infrastructure.
 *
 * Unlike the sibling services' helpers (which rely on registration-time
 * gating alone), every request here must additionally present the
 * `x-fixture-auth` header equal to FIXTURE_AUTH_TOKEN — compared in
 * constant time via sha256 digests — otherwise the route answers 404 as
 * if it did not exist. The startup logger surfaces a loud warning when
 * this module registers, and the handlers re-check the env gate on every
 * request as defense-in-depth (flipping the flag at runtime instantly
 * disables them). The token value itself is never logged.
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import crypto from "node:crypto";
import { and, eq, like } from "drizzle-orm";
import { homeworkAssignments, learners } from "@aivo/db";
import { tutorRouteLog } from "../lib/route-log.js";

const FIXTURE_AUTH_HEADER = "x-fixture-auth";

/** Provenance marker: every extractedText this module writes starts with it. */
export const FIXTURE_MARKER = "E2E-FIXTURE:";

/** Deterministic default problem set (problemCount = 3 through the list read). */
const DEFAULT_PROBLEMS = ["12 + 7 = ?", "9 - 4 = ?", "6 x 3 = ?"];

/**
 * Full gate for the fixture helpers. Also consumed by the global auth hook
 * (lib/tenant.ts) so `/api/__test__/*` requests can reach the x-fixture-auth
 * check instead of being 401'd for lacking a JWT — the exemption only exists
 * while this gate holds, i.e. exactly when the routes themselves exist.
 */
export function testHelpersEnabled(): boolean {
  return (
    process.env.TUTOR_TEST_MODE === "1" &&
    process.env.NODE_ENV !== "production" &&
    Boolean(process.env.FIXTURE_AUTH_TOKEN)
  );
}

/**
 * Constant-time check of the presented `x-fixture-auth` header against
 * FIXTURE_AUTH_TOKEN. Comparing sha256 digests keeps timingSafeEqual's
 * equal-length requirement satisfied without leaking length information.
 */
function fixtureAuthOk(header: string | string[] | undefined): boolean {
  const token = process.env.FIXTURE_AUTH_TOKEN;
  if (!token || typeof header !== "string" || header.length === 0) return false;
  const presented = crypto.createHash("sha256").update(header).digest();
  const expected = crypto.createHash("sha256").update(token).digest();
  return crypto.timingSafeEqual(presented, expected);
}

/**
 * Per-request guard: env gate (defense-in-depth) + fixture-auth header.
 * On failure the route answers 404 exactly as if it were never registered.
 */
function fixtureRequestAllowed(req: FastifyRequest, reply: FastifyReply): boolean {
  if (!testHelpersEnabled() || !fixtureAuthOk(req.headers[FIXTURE_AUTH_HEADER])) {
    reply.status(404).send({ error: "Not found" });
    return false;
  }
  return true;
}

export function registerTestHelperRoutes(app: FastifyInstance, db: any): void {
  if (process.env.TUTOR_TEST_MODE !== "1" || process.env.NODE_ENV === "production") return;

  // Fixture-route diagnostics (mobile E2E delta, gap G): registered whenever
  // TUTOR_TEST_MODE is on — even with FIXTURE_AUTH_TOKEN unset — so CI can
  // tell "test mode off" (404: route absent) from "token mismatch or
  // unconfigured" (401 here) from "available" (200 + build SHA). Narrow,
  // deliberate exception to the 404-indistinguishability rule: staging-only
  // by the TEST_MODE + non-production gate, reveals only test-mode presence
  // plus the build commit, and unlocks NO mutating route — everything below
  // keeps the strict 404-on-mismatch guard.
  app.get("/api/__test__/status", async (req, reply) => {
    if (process.env.TUTOR_TEST_MODE !== "1" || process.env.NODE_ENV === "production") {
      return reply.status(404).send({ error: "Not found" });
    }
    if (!fixtureAuthOk(req.headers[FIXTURE_AUTH_HEADER])) {
      return reply.status(401).send({ error: "fixture-auth" });
    }
    return {
      ok: true,
      service: "tutor-svc",
      testMode: true,
      fixtureAuth: "ok",
      sha: process.env.GIT_SHA || process.env.AGENT_BUILD_SHA || null,
    };
  });

  if (!process.env.FIXTURE_AUTH_TOKEN) {
    // Misconfiguration: test mode requested but no shared secret to gate the
    // helpers behind. Register nothing. (Never log the token itself.)
    tutorRouteLog.logger.warn(
      "TUTOR_TEST_MODE=1 but FIXTURE_AUTH_TOKEN is unset — /api/__test__/* helper routes NOT registered.",
    );
    return;
  }

  tutorRouteLog.logger.warn(
    "TUTOR_TEST_MODE=1: registering /api/__test__/* helper routes (x-fixture-auth gated). NEVER enable in production.",
  );

  // Liveness probe for the e2e harness: 200 == "tutor-svc test mode is on
  // and the caller holds the fixture token"; anything else answers 404.
  app.get("/api/__test__/health", async (req, reply) => {
    if (!fixtureRequestAllowed(req, reply)) return reply;
    return { ok: true, mode: "test", service: "tutor-svc" };
  });

  // Deterministic homework fixture: inserts a homework_assignments row
  // DIRECTLY with status READY, bypassing the OCR/ai-svc pipeline, in the
  // exact column shape the live upload path writes (routes/homework.ts) so
  // downstream readers — especially GET /api/tutors/homework/learner/:learnerId,
  // which derives problemCount from extractedProblems.length — behave
  // identically to a real assignment. When replaceExisting (default true),
  // prior E2E-FIXTURE assignments for the learner are deleted first so
  // reruns converge on exactly one fixture row instead of accumulating.
  app.post<{
    Body: {
      learnerId: string;
      subject?: string;
      problems?: string[];
      replaceExisting?: boolean;
    };
  }>("/api/__test__/homework-assignment", async (req, reply) => {
    if (!fixtureRequestAllowed(req, reply)) return reply;

    const {
      learnerId,
      subject = "math",
      problems = DEFAULT_PROBLEMS,
      replaceExisting = true,
    } = req.body ?? ({} as any);

    if (!learnerId || typeof learnerId !== "string") {
      return reply.status(400).send({ error: "learnerId required" });
    }
    if (!Array.isArray(problems) || problems.length === 0) {
      return reply.status(400).send({ error: "problems must be a non-empty string array" });
    }

    // The learnerId FK is NOT NULL — surface a clean 400 instead of a 500
    // from the constraint violation when the fixture learner doesn't exist.
    const [learner] = await db
      .select({ id: learners.id })
      .from(learners)
      .where(eq(learners.id, learnerId))
      .limit(1);
    if (!learner) {
      return reply.status(400).send({ error: "learnerId not found" });
    }

    if (replaceExisting) {
      await db
        .delete(homeworkAssignments)
        .where(
          and(
            eq(homeworkAssignments.learnerId, learnerId),
            like(homeworkAssignments.extractedText, `${FIXTURE_MARKER}%`),
          ),
        );
    }

    // Mirror of the live insert (homework.ts upload handler). The ADAPTED
    // problems carry the adapter's OBJECT shape ({problem_number, original,
    // adapted}) — run 193's fixture stored bare strings, every client
    // problemText() read object fields, and the session rendered "0 of 0
    // done" against a "3 problems" header. Raw stays string-shaped (OCR
    // fallback shape) and homeworkMode is the no-brain-context default.
    const [assignment] = await db
      .insert(homeworkAssignments)
      .values({
        learnerId,
        subject: String(subject).toLowerCase(),
        originalFileType: "text/plain",
        extractedText: `${FIXTURE_MARKER} deterministic homework fixture\n${problems.join("\n")}`,
        extractedProblems: problems,
        adaptedProblems: problems.map((text: string, i: number) => ({
          problem_number: i + 1,
          original: text,
          adapted: text,
        })),
        homeworkMode: "STANDARD",
        status: "READY",
        detectedSubject: String(subject).toUpperCase(),
        subjectConfidence: "1",
      })
      .returning();

    return reply.status(201).send({
      assignmentId: assignment.id,
      status: assignment.status,
      problemCount: (assignment.extractedProblems as unknown[]).length,
    });
  });
}
