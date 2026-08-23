/**
 * Test-only seed helpers for family-svc.
 *
 * Registered ONLY when `FAMILY_TEST_MODE=1` and NODE_ENV !== "production" — the
 * handlers never exist in a deploy. Used by the e2e harness to materialize a
 * UUID-keyed parent + learner + plan assignment so a Playwright spec can drive
 * the authenticated care-team journey through web → BFF → family-svc.
 *
 * In e2e, family-svc connects as the RLS-enforced `app_runtime` role, which
 * cannot freely INSERT tenant-scoped rows. When `SEED_DATABASE_URL` is set
 * (point it at the owner role), seeding uses that connection so it bypasses RLS
 * (owner is not FORCE'd); otherwise it falls back to the service db (fine for a
 * local superuser test DB).
 *
 * Also hosts POST /api/__test__/quiz-fixture — a quiz-assignment converge with
 * a destructive "unsubmit" step, so it carries an extra gate on top of the
 * FAMILY_TEST_MODE one: FIXTURE_AUTH_TOKEN must be set and presented on every
 * request via the x-fixture-auth header (else an anonymous 404).
 */
import { createHash, timingSafeEqual } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { eq, and, desc, inArray } from "drizzle-orm";
import {
  createDb,
  tenants,
  users,
  learners,
  learnerPlanAssignments,
  learnerTeachers,
  teacherQuizzes,
  quizQuestions,
  quizSubmissions,
  quizResponses,
} from "@aivo/db";
import { PLAN_CATALOG_VERSION } from "@aivo/billing-entitlements";
import { emitFamilyAudit } from "../lib/audit.js";

// Stable fixture ids (must match e2e/utils/session.ts TEAM_FIXTURE).
const DEFAULTS = {
  tenantId: "a0000000-0000-4000-8000-000000000001",
  parentId: "a0000000-0000-4000-8000-000000000002",
  learnerUserId: "a0000000-0000-4000-8000-000000000003",
  learnerId: "a0000000-0000-4000-8000-000000000004",
  parentEmail: "e2e-team-parent@test.local",
  learnerName: "E2E Journey Learner",
  planId: "premium",
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Constant-time fixture-auth check: both sides are hashed to fixed-length
 * sha256 digests first so `timingSafeEqual` never throws on length mismatch
 * and the comparison leaks nothing about the token. The token value itself is
 * never logged.
 */
function fixtureAuthOk(presented: unknown, token: string): boolean {
  if (typeof presented !== "string" || presented.length === 0) return false;
  const a = createHash("sha256").update(presented).digest();
  const b = createHash("sha256").update(token).digest();
  return timingSafeEqual(a, b);
}

export function registerTestHelperRoutes(app: FastifyInstance): void {
  if (process.env.FAMILY_TEST_MODE !== "1" || process.env.NODE_ENV === "production") {
    return;
  }

  const serviceDb = (app as unknown as { db: ReturnType<typeof createDb> }).db;
  const ownerUrl = process.env.SEED_DATABASE_URL;
  const db = ownerUrl ? createDb(ownerUrl) : serviceDb;

  app.post("/api/__test__/seed-team-fixture", async (request, reply) => {
    const body = (request.body ?? {}) as Partial<typeof DEFAULTS>;
    const f = { ...DEFAULTS, ...body };

    try {
      // tenant
      const [t] = await db.select().from(tenants).where(eq(tenants.id, f.tenantId)).limit(1);
      if (!t) {
        await db
          .insert(tenants)
          .values({ id: f.tenantId, name: `e2e-team-${f.tenantId.slice(0, 8)}`, type: "B2C_FAMILY" } as any)
          .onConflictDoNothing();
      }
      // parent + learner users
      const ensureUser = async (id: string, role: string, email: string, name: string) => {
        const [u] = await db.select().from(users).where(eq(users.id, id)).limit(1);
        if (!u) {
          await db
            .insert(users)
            .values({ id, tenantId: f.tenantId, name, role, email, emailVerified: true } as any)
            .onConflictDoNothing();
        }
      };
      await ensureUser(f.parentId, "PARENT", f.parentEmail, "E2E Team Parent");
      await ensureUser(f.learnerUserId, "LEARNER", `e2e-team-learner@test.local`, f.learnerName);
      // learner
      const [l] = await db.select().from(learners).where(eq(learners.id, f.learnerId)).limit(1);
      if (!l) {
        await db
          .insert(learners)
          .values({
            id: f.learnerId,
            tenantId: f.tenantId,
            userId: f.learnerUserId,
            parentId: f.parentId,
            name: f.learnerName,
          } as any)
          .onConflictDoNothing();
      }
      // plan assignment (idempotent: only if no active row exists)
      const [pa] = await db
        .select()
        .from(learnerPlanAssignments)
        .where(
          and(
            eq(learnerPlanAssignments.learnerId, f.learnerId),
            eq(learnerPlanAssignments.status, "active"),
          ),
        )
        .limit(1);
      if (!pa) {
        await db
          .insert(learnerPlanAssignments)
          .values({
            learnerId: f.learnerId,
            tenantId: f.tenantId,
            accountOwnerId: f.parentId,
            planId: f.planId,
            planVersion: PLAN_CATALOG_VERSION,
            status: "active",
            sponsorshipType: f.planId === "enterprise" ? "enterprise" : "consumer",
          } as any);
      } else if (pa.planId !== f.planId) {
        await db
          .update(learnerPlanAssignments)
          .set({ planId: f.planId } as any)
          .where(eq(learnerPlanAssignments.id, pa.id));
      }

      return reply.code(200).send({
        seeded: true,
        tenantId: f.tenantId,
        parentId: f.parentId,
        learnerId: f.learnerId,
        planId: f.planId,
      });
    } catch (err: any) {
      app.log.error({ err: err?.message }, "seed-team-fixture failed");
      return reply.code(500).send({ error: err?.message ?? "seed failed" });
    }
  });

  // Fixture-route diagnostics (mobile E2E delta, gap G): registered whenever
  // FAMILY_TEST_MODE is on — even with FIXTURE_AUTH_TOKEN unset — so CI can
  // tell "test mode off" (404: route absent) from "token mismatch or
  // unconfigured" (401 here) from "available" (200 + build SHA). Narrow,
  // deliberate exception to the 404-indistinguishability rule: staging-only
  // by the TEST_MODE + non-production gate, reveals only test-mode presence
  // plus the build commit, and unlocks NO mutating route — quiz-fixture
  // below keeps the strict 404-on-mismatch guard.
  app.get("/api/__test__/status", async (request, reply) => {
    if (process.env.FAMILY_TEST_MODE !== "1" || process.env.NODE_ENV === "production") {
      return reply.code(404).send({ error: "Not found" });
    }
    const statusToken = process.env.FIXTURE_AUTH_TOKEN;
    if (!statusToken || !fixtureAuthOk(request.headers["x-fixture-auth"], statusToken)) {
      return reply.code(401).send({ error: "fixture-auth" });
    }
    return {
      ok: true,
      service: "family-svc",
      testMode: true,
      fixtureAuth: "ok",
      sha: process.env.GIT_SHA || process.env.AGENT_BUILD_SHA || null,
    };
  });

  // ── Quiz fixture converge (extra guard: FIXTURE_AUTH_TOKEN) ─────────────
  // Unlike seed-team-fixture, this route also performs a destructive
  // "unsubmit" (deletes quiz submissions), so it carries a second gate: it is
  // only registered when FIXTURE_AUTH_TOKEN is set, and every request must
  // present the token via the x-fixture-auth header.
  const fixtureToken = process.env.FIXTURE_AUTH_TOKEN;
  if (!fixtureToken) {
    app.log.warn(
      "FAMILY_TEST_MODE=1 but FIXTURE_AUTH_TOKEN is unset — /api/__test__/quiz-fixture not registered",
    );
    return;
  }

  /**
   * Idempotently converge to: "this learner sees this quiz as assigned and
   * unsubmitted" — the state the learner list read (teacher-quizzes.ts
   * GET /api/family/learner/quizzes) surfaces as one unsubmitted row:
   *   1. teacher resolved by email,
   *   2. ACCEPTED learner_teachers link (learnerId, teacherUserId),
   *   3. a published quiz authored by that teacher with >= 2 questions,
   *   4. NO quiz_submissions rows for (quizId, learnerId) — the deliberate
   *      "unsubmit inverse" that exists only behind this test gate.
   */
  app.post("/api/__test__/quiz-fixture", async (request, reply) => {
    if (!fixtureAuthOk(request.headers["x-fixture-auth"], fixtureToken)) {
      return reply.code(404).send({ error: "Not found" });
    }

    const body = (request.body ?? {}) as {
      teacherEmail?: string;
      learnerId?: string;
      title?: string;
    };
    const teacherEmail = (body.teacherEmail ?? "").trim().toLowerCase();
    const learnerId = (body.learnerId ?? "").trim();
    const title = body.title?.trim() || "E2E Fixture Quiz";
    if (!teacherEmail) {
      return reply.code(422).send({ error: "unprocessable_fixture", detail: "teacher_email_required" });
    }
    if (!UUID_RE.test(learnerId)) {
      return reply.code(422).send({ error: "unprocessable_fixture", detail: "learner_id_must_be_uuid" });
    }

    try {
      // 1. Resolve the teacher by email.
      const [teacher] = await db.select().from(users).where(eq(users.email, teacherEmail)).limit(1);
      if (!teacher) {
        return reply.code(422).send({ error: "unprocessable_fixture", detail: "teacher_not_found" });
      }
      if (!teacher.tenantId) {
        return reply.code(422).send({ error: "unprocessable_fixture", detail: "teacher_has_no_tenant" });
      }
      const [learner] = await db.select().from(learners).where(eq(learners.id, learnerId)).limit(1);
      if (!learner) {
        return reply.code(422).send({ error: "unprocessable_fixture", detail: "learner_not_found" });
      }

      // 2. Ensure an ACCEPTED learner_teachers link — the relationship the
      //    learner quiz list resolves visibility through.
      const [link] = await db
        .select()
        .from(learnerTeachers)
        .where(
          and(eq(learnerTeachers.learnerId, learnerId), eq(learnerTeachers.teacherUserId, teacher.id)),
        )
        .limit(1);
      if (!link) {
        await db.insert(learnerTeachers).values({
          tenantId: learner.tenantId,
          learnerId,
          teacherEmail: teacher.email ?? teacherEmail,
          teacherUserId: teacher.id,
          invitedBy: teacher.id,
          status: "ACCEPTED",
          acceptedAt: new Date(),
        } as any);
      } else if (link.status !== "ACCEPTED") {
        await db
          .update(learnerTeachers)
          .set({ status: "ACCEPTED", acceptedAt: new Date() } as any)
          .where(eq(learnerTeachers.id, link.id));
      }

      // 3. Ensure a published quiz by this teacher with this title, carrying
      //    at least 2 questions (deterministic ones are created if missing).
      let [quiz] = await db
        .select()
        .from(teacherQuizzes)
        .where(and(eq(teacherQuizzes.teacherUserId, teacher.id), eq(teacherQuizzes.title, title)))
        .limit(1);
      if (!quiz) {
        [quiz] = await db
          .insert(teacherQuizzes)
          .values({
            tenantId: teacher.tenantId,
            teacherUserId: teacher.id,
            title,
            status: "published",
          } as any)
          .returning();
      } else if (quiz.status !== "published") {
        [quiz] = await db
          .update(teacherQuizzes)
          .set({ status: "published", updatedAt: new Date() } as any)
          .where(eq(teacherQuizzes.id, quiz.id))
          .returning();
      }

      const existing = await db
        .select({ prompt: quizQuestions.prompt })
        .from(quizQuestions)
        .where(eq(quizQuestions.quizId, quiz.id));
      const prompts = new Set(existing.map((q) => q.prompt));
      // Shapes mirror the question validation in teacher-quizzes.ts: a valid
      // type, a prompt, a correctAnswer, options only for multiple_choice.
      const fixtureQuestions = [
        {
          type: "multiple_choice",
          prompt: "Fixture: what is 2 + 2?",
          options: ["3", "4", "5"],
          correctAnswer: "4",
          sortOrder: 0,
        },
        {
          type: "true_false",
          prompt: "Fixture: 10 is greater than 5.",
          options: [] as string[],
          correctAnswer: "true",
          sortOrder: 1,
        },
      ];
      let questionCount = existing.length;
      for (const q of fixtureQuestions) {
        if (prompts.has(q.prompt)) continue;
        await db
          .insert(quizQuestions)
          .values({ tenantId: quiz.tenantId, quizId: quiz.id, points: 1, ...q } as any);
        questionCount += 1;
      }

      // 4. Unsubmit inverse: clear this learner's submissions (and their
      //    graded responses) for the quiz so it lists as unsubmitted.
      const subs = await db
        .select({ id: quizSubmissions.id })
        .from(quizSubmissions)
        .where(and(eq(quizSubmissions.quizId, quiz.id), eq(quizSubmissions.learnerId, learnerId)));
      if (subs.length) {
        await db.delete(quizResponses).where(inArray(quizResponses.submissionId, subs.map((s) => s.id)));
        await db
          .delete(quizSubmissions)
          .where(and(eq(quizSubmissions.quizId, quiz.id), eq(quizSubmissions.learnerId, learnerId)));
      }

      return reply.code(200).send({
        quizId: quiz.id,
        title: quiz.title,
        linked: true,
        published: true,
        questionCount,
        submissionsCleared: subs.length,
      });
    } catch (err: any) {
      app.log.error({ err: err?.message }, "quiz-fixture failed");
      return reply.code(500).send({ error: err?.message ?? "quiz fixture failed" });
    }
  });

  // ── Canonical Pro entitlement converge (mobile E2E final delta, gap C) ───
  // Idempotently ensures the learner's CANONICAL `learner_plan_assignments`
  // row is live on the requested consumer plan — the record billing-svc's
  // subjects routes (loadLearnerEffectivePlan) and the collaboration seat
  // policy (resolveLearnerPlanContext) both read. NON-CHARGEABLE by
  // construction: no subscription, no gateway reference, sponsorship
  // "consumer" — the exact shape seed-team-fixture already writes. The
  // web-local twin lives in apps/web POST /api/__test__/pro-entitlement;
  // the fixture controller converges both stores. Same strict gate as
  // quiz-fixture: FIXTURE_AUTH_TOKEN registered + x-fixture-auth per request.
  const LIVE_ASSIGNMENT_STATUSES = ["active", "trialing", "grace", "past_due"];
  app.post("/api/__test__/pro-entitlement", async (request, reply) => {
    if (!fixtureAuthOk(request.headers["x-fixture-auth"], fixtureToken)) {
      return reply.code(404).send({ error: "Not found" });
    }
    const body = (request.body ?? {}) as { learnerId?: string; planId?: string };
    const learnerId = (body.learnerId ?? "").trim();
    // Consumer self-serve tiers only — never an enterprise/contract plan.
    const planId = body.planId === "premium" ? "premium" : "pro";
    if (!UUID_RE.test(learnerId)) {
      return reply.code(422).send({ error: "unprocessable_fixture", detail: "learner_id_must_be_uuid" });
    }
    try {
      const [learner] = await db.select().from(learners).where(eq(learners.id, learnerId)).limit(1);
      if (!learner) {
        return reply.code(422).send({ error: "unprocessable_fixture", detail: "learner_not_found" });
      }
      const [latest] = await db
        .select()
        .from(learnerPlanAssignments)
        .where(eq(learnerPlanAssignments.learnerId, learnerId))
        .orderBy(desc(learnerPlanAssignments.createdAt))
        .limit(1);
      let created = false;
      let repaired = false;
      if (latest && LIVE_ASSIGNMENT_STATUSES.includes(latest.status)) {
        if (latest.planId !== planId) {
          await db
            .update(learnerPlanAssignments)
            .set({ planId, planVersion: PLAN_CATALOG_VERSION, status: "active", updatedAt: new Date() } as any)
            .where(eq(learnerPlanAssignments.id, latest.id));
          repaired = true;
        }
      } else {
        await db.insert(learnerPlanAssignments).values({
          learnerId,
          tenantId: learner.tenantId,
          accountOwnerId: learner.parentId,
          planId,
          planVersion: PLAN_CATALOG_VERSION,
          status: "active",
          sponsorshipType: "consumer",
        } as any);
        created = true;
      }
      // Audited like every other family mutation (hash-chained audit_events).
      await emitFamilyAudit({
        db,
        request,
        eventType: "E2E_FIXTURE_PRO_ENTITLEMENT",
        tenantId: learner.tenantId,
        learnerId,
        resourceId: learnerId,
        actor: { userId: learner.parentId ?? null, role: "system" },
        details: { planId, created, repaired, store: "canonical" },
      });
      // Re-read and report the live assignment — derived, never asserted.
      const [after] = await db
        .select()
        .from(learnerPlanAssignments)
        .where(eq(learnerPlanAssignments.learnerId, learnerId))
        .orderBy(desc(learnerPlanAssignments.createdAt))
        .limit(1);
      return reply.code(200).send({
        learnerId,
        planId: after?.planId ?? null,
        status: after?.status ?? null,
        created,
        repaired,
      });
    } catch (err: any) {
      app.log.error({ err: err?.message }, "pro-entitlement fixture failed");
      return reply.code(500).send({ error: err?.message ?? "pro entitlement fixture failed" });
    }
  });
}
