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
import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { eq, and, desc, inArray, sql } from "drizzle-orm";
import {
  createDb,
  tenants,
  users,
  learners,
  learnerPlanAssignments,
  learnerTeachers,
  learnerTherapists,
  therapySessions,
  teacherQuizzes,
  quizQuestions,
  quizSubmissions,
  quizResponses,
  schools,
  classrooms,
  classroomEnrollments,
  e2eFixtureLeases,
  withTenantContext,
} from "@aivo/db";
import { PLAN_CATALOG_VERSION } from "@aivo/billing-entitlements";
import { emitFamilyAudit } from "../lib/audit.js";
import { familyRouteLog } from "../lib/route-log.js";
import { quizAvailableToLearner } from "./teacher-quizzes.js";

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

export function pgErrorFields(err: unknown): {
  pgCode?: string;
  schema?: string;
  table?: string;
  column?: string;
  constraint?: string;
  pgDetail?: string;
} {
  const asRecord = (value: unknown): Record<string, unknown> | undefined =>
    typeof value === "object" && value !== null ? (value as Record<string, unknown>) : undefined;
  const error = asRecord(err);
  const cause = asRecord(error?.cause);
  const stringField = (...keys: string[]): string | undefined => {
    for (const key of keys) {
      for (const source of [error, cause]) {
        if (typeof source?.[key] === "string") return source[key];
      }
    }
    return undefined;
  };
  const pgCode = stringField("code");
  const schema = stringField("schema_name", "schema");
  const table = stringField("table_name", "table");
  const column = stringField("column_name", "column");
  const constraint = stringField("constraint_name", "constraint");
  const pgDetail = stringField("detail");
  return {
    ...(pgCode !== undefined ? { pgCode } : {}),
    ...(schema !== undefined ? { schema } : {}),
    ...(table !== undefined ? { table } : {}),
    ...(column !== undefined ? { column } : {}),
    ...(constraint !== undefined ? { constraint } : {}),
    ...(pgDetail !== undefined ? { pgDetail } : {}),
  };
}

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

type SqlRunner = { execute(query: ReturnType<typeof sql>): Promise<unknown> };
type FkEdge = {
  childSchema: string;
  childTable: string;
  childColumn: string;
  parentSchema: string;
  parentTable: string;
  parentColumn: string;
};

/** Single-column foreign keys whose ON DELETE would block (or cascade from) a parent delete. */
async function loadFkEdges(tx: SqlRunner): Promise<FkEdge[]> {
  const rows = (await tx.execute(sql`
    select cn.nspname as "childSchema", cc.relname as "childTable", ca.attname as "childColumn",
           pn.nspname as "parentSchema", pc.relname as "parentTable", pa.attname as "parentColumn"
      from pg_constraint c
      join pg_class cc on cc.oid = c.conrelid
      join pg_namespace cn on cn.oid = cc.relnamespace
      join pg_class pc on pc.oid = c.confrelid
      join pg_namespace pn on pn.oid = pc.relnamespace
      join pg_attribute ca on ca.attrelid = c.conrelid and ca.attnum = c.conkey[1]
      join pg_attribute pa on pa.attrelid = c.confrelid and pa.attnum = c.confkey[1]
     where c.contype = 'f' and cardinality(c.conkey) = 1 and c.confdeltype in ('a', 'r', 'c')`)) as FkEdge[];
  return [...rows];
}

const inList = (keys: unknown[]) => sql.join(keys.map((k) => sql`${k}`), sql`, `);
// A row here is another principal, never a dependent: it blocks the removal instead.
const NEVER_SWEPT = new Set(["learners", "users", "tenants"]);

/**
 * Delete every row that references `schema.table.column IN keys`, children
 * before parents, and return the per-table counts. Cycles and depth are
 * bounded; a row this cannot reach still fails the caller's final delete.
 */
export async function sweepDependents(
  tx: SqlRunner,
  schema: string,
  table: string,
  column: string,
  keys: unknown[],
  edges?: FkEdge[],
  path: ReadonlySet<string> = new Set(),
  counts: Record<string, number> = {},
): Promise<Record<string, number>> {
  const all = edges ?? (await loadFkEdges(tx));
  const here = `${schema}.${table}`;
  if (keys.length === 0 || path.has(here) || path.size >= 8) return counts;
  const nextPath = new Set(path).add(here);
  for (const e of all.filter(
    (x) => x.parentSchema === schema && x.parentTable === table && x.parentColumn === column && !NEVER_SWEPT.has(x.childTable),
  )) {
    const child = sql`${sql.identifier(e.childSchema)}.${sql.identifier(e.childTable)}`;
    const refCol = sql.identifier(e.childColumn);
    for (let i = 0; i < keys.length; i += 500) {
      const chunk = keys.slice(i, i + 500);
      const referencedCols = [
        ...new Set(all.filter((x) => x.parentSchema === e.childSchema && x.parentTable === e.childTable).map((x) => x.parentColumn)),
      ];
      for (const col of referencedCols) {
        const rows = (await tx.execute(
          sql`select distinct ${sql.identifier(col)} as k from ${child} where ${refCol} in (${inList(chunk)}) and ${sql.identifier(col)} is not null`,
        )) as Array<{ k: unknown }>;
        await sweepDependents(tx, e.childSchema, e.childTable, col, rows.map((r) => r.k), all, nextPath, counts);
      }
      // Delete only where a row exists. Postgres checks the DELETE privilege
      // even when no row matches, and some tables reference learners but are
      // never deleted by the runtime role (0499 learner_intervener_assignments
      // grants SELECT, INSERT and a column UPDATE only). A blind DELETE on such
      // a table refused every E2E learner removal with 42501 although the
      // learner had no row there. A table that does hold a row for the learner
      // is still deleted from, and a refusal there is reported as before.
      const present = (await tx.execute(
        sql`select 1 as present from ${child} where ${refCol} in (${inList(chunk)}) limit 1`,
      )) as Array<{ present: unknown }>;
      if (present.length === 0) continue;
      const res = (await tx.execute(sql`delete from ${child} where ${refCol} in (${inList(chunk)})`)) as { count?: number };
      if (res.count) counts[e.childTable] = (counts[e.childTable] ?? 0) + res.count;
    }
  }
  return counts;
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
      familyRouteLog.logger.error({ err: err?.message }, "seed-team-fixture failed");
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
    familyRouteLog.logger.warn(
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
   *
   * The rows are written the way the product writes them: the link in the
   * LEARNER's tenant, the quiz in the TEACHER's (the quiz builder stamps the
   * author's tenant). The two tenants differ on staging, where the fixture
   * teacher registered themself; the accepted link is what assigns the quiz
   * to the learner, whatever the teacher's tenant (owner decision
   * 2026-11-15).
   *
   * The route does not assume its converge worked: `availableToLearner` is
   * the product's own answer (quizAvailableToLearner: the learner list's and
   * the take's reads) for this learner and this quiz, read back after the
   * writes, with `unavailableReason` "not_available_to_learner" when it is
   * false. The staging fixture controller fails the alias on false.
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

      // 5. Report whether this learner can actually be shown and open the
      //    quiz, by the reads the learner list and the take share.
      const availableToLearner = await quizAvailableToLearner(db, { id: learner.id, tenantId: learner.tenantId }, quiz.id);

      return reply.code(200).send({
        quizId: quiz.id,
        title: quiz.title,
        linked: true,
        published: true,
        questionCount,
        submissionsCleared: subs.length,
        availableToLearner,
        ...(availableToLearner ? {} : { unavailableReason: "not_available_to_learner" }),
      });
    } catch (err: any) {
      familyRouteLog.logger.error({ err: err?.message }, "quiz-fixture failed");
      return reply.code(500).send({ error: err?.message ?? "quiz fixture failed" });
    }
  });

  const teacherClassroomFixture = async (request: any, reply: any) => {
    if (!fixtureAuthOk(request.headers["x-fixture-auth"], fixtureToken)) {
      return reply.code(404).send({ error: "Not found" });
    }
    const body = (request.body ?? {}) as { teacherEmail?: string; learnerId?: string; schoolLearnerName?: string };
    const teacherEmail = (body.teacherEmail ?? "").trim().toLowerCase();
    const learnerId = (body.learnerId ?? "").trim();
    const schoolLearnerName = (body.schoolLearnerName ?? "").trim();
    if (!teacherEmail) {
      return reply.code(422).send({ error: "unprocessable_fixture", detail: "teacher_email_required" });
    }
    if (learnerId && schoolLearnerName) {
      return reply.code(422).send({ error: "unprocessable_fixture", detail: "learner_id_and_school_learner_name_are_exclusive" });
    }
    if (schoolLearnerName.length > 120) {
      return reply.code(422).send({ error: "unprocessable_fixture", detail: "school_learner_name_too_long" });
    }
    if (learnerId && !UUID_RE.test(learnerId)) {
      return reply.code(422).send({ error: "unprocessable_fixture", detail: "learner_id_must_be_uuid" });
    }
    try {
      const [teacher] = await db.select().from(users).where(eq(users.email, teacherEmail)).limit(1);
      if (!teacher) return reply.code(422).send({ error: "unprocessable_fixture", detail: "teacher_not_found" });
      if (!teacher.tenantId) return reply.code(422).send({ error: "unprocessable_fixture", detail: "teacher_has_no_tenant" });
      let learner = null;
      let enrollmentSkipped: string | null = null;
      if (learnerId) {
        [learner] = await db.select().from(learners).where(eq(learners.id, learnerId)).limit(1);
        if (!learner) return reply.code(422).send({ error: "unprocessable_fixture", detail: "learner_not_found" });
        // A classroom roster never crosses tenants: the seeded parent and
        // teacher are not co-tenant on staging, so the classroom (the
        // context the class-sync card needs) still converges without it.
        if (String(learner.tenantId) !== String(teacher.tenantId)) {
          learner = null;
          enrollmentSkipped = "cross_tenant";
        }
      }
      let [school] = await db
        .select()
        .from(schools)
        .where(and(eq(schools.tenantId, teacher.tenantId), eq(schools.name, "E2E Fixture School")))
        .limit(1);
      if (!school) {
        [school] = await db.insert(schools).values({ tenantId: teacher.tenantId, name: "E2E Fixture School" }).returning();
      }
      let [classroom] = await db
        .select()
        .from(classrooms)
        .where(and(eq(classrooms.teacherId, teacher.id), eq(classrooms.schoolId, school.id), eq(classrooms.name, "E2E Fixture Classroom")))
        .limit(1);
      const reused = Boolean(classroom);
      if (!classroom) {
        [classroom] = await db
          .insert(classrooms)
          .values({
            tenantId: school.tenantId,
            teacherId: teacher.id,
            schoolId: school.id,
            name: "E2E Fixture Classroom",
          })
          .returning();
      }
      // A SCHOOL-rostered learner in the teacher's own tenant, with
      // learners.schoolId set (canonical IEP's case-manager assignment
      // requires both). Created like a roster import: a placeholder PARENT
      // and LEARNER user, never profile data. Reused by (tenant, school, name).
      let schoolLearnerCreated = false;
      if (schoolLearnerName) {
        [learner] = await db
          .select()
          .from(learners)
          .where(
            and(
              eq(learners.tenantId, teacher.tenantId),
              eq(learners.schoolId, school.id),
              eq(learners.name, schoolLearnerName),
            ),
          )
          .orderBy(learners.createdAt)
          .limit(1);
        if (!learner) {
          learner = await db.transaction(async (tx: any) => {
            const [parent] = await tx
              .insert(users)
              .values({ tenantId: teacher.tenantId, name: `${schoolLearnerName} Family`, role: "PARENT", schoolId: school.id } as any)
              .returning();
            const [learnerUser] = await tx
              .insert(users)
              .values({ tenantId: teacher.tenantId, name: schoolLearnerName, role: "LEARNER", schoolId: school.id } as any)
              .returning();
            const [created] = await tx
              .insert(learners)
              .values({
                tenantId: teacher.tenantId,
                userId: learnerUser.id,
                parentId: parent.id,
                name: schoolLearnerName,
                schoolId: school.id,
              } as any)
              .returning();
            return created;
          });
          schoolLearnerCreated = true;
        }
      }
      let enrolled = false;
      if (learner) {
        const [existing] = await db
          .select()
          .from(classroomEnrollments)
          .where(and(eq(classroomEnrollments.classroomId, classroom.id), eq(classroomEnrollments.learnerId, learner.id)))
          .limit(1);
        if (!existing) {
          await db.insert(classroomEnrollments).values({ classroomId: classroom.id, learnerId: learner.id });
          enrolled = true;
        } else if (existing.removedAt) {
          await db
            .update(classroomEnrollments)
            .set({ removedAt: null })
            .where(eq(classroomEnrollments.id, existing.id));
          enrolled = true;
        }
      }
      return reply.code(200).send({
        classroomId: classroom.id,
        schoolId: school.id,
        reused,
        enrolled,
        enrollmentSkipped,
        ...(schoolLearnerName ? { learnerId: learner!.id, learnerName: learner!.name, learnerCreated: schoolLearnerCreated } : {}),
      });
    } catch (err: unknown) {
      const error = typeof err === "object" && err !== null ? (err as Record<string, unknown>) : undefined;
      const errorMessage = typeof error?.message === "string" ? error.message : undefined;
      const pgFields = pgErrorFields(err);
      familyRouteLog.logger.error({ err: errorMessage, ...pgFields }, "teacher-classroom fixture failed");
      return reply.code(500).send({
        error: errorMessage ?? "teacher classroom fixture failed",
        ...pgFields,
      });
    }
  };
  app.post("/api/__test__/teacher-classroom", teacherClassroomFixture);
  app.post("/api/fixtures/teacher-classroom", teacherClassroomFixture);

  // ── Therapy-session converge (mobile E2E: therapist-journey) ─────────────
  // A therapist SESSION NOTE belongs to a therapy_sessions row (TherapistNotes
  // renders the composer only when the selected learner has one — otherwise
  // the honest "A note belongs to a session" empty state, which is where
  // therapist-journey died on every nightly: the caseload link was
  // provisioned but no session ever was). This idempotently ensures ONE
  // recent therapy_sessions row for (learner, therapist), so the note write
  // path the journey proves has a session to write against. The therapistId
  // is the learner_therapists LINK id (what therapy_sessions.therapistId
  // holds), resolved from the ACCEPTED caseload link the controller already
  // established. Same strict gate as quiz-fixture: FIXTURE_AUTH_TOKEN +
  // x-fixture-auth per request.
  app.post("/api/__test__/therapy-session", async (request, reply) => {
    if (!fixtureAuthOk(request.headers["x-fixture-auth"], fixtureToken)) {
      return reply.code(404).send({ error: "Not found" });
    }
    const body = (request.body ?? {}) as {
      therapistEmail?: string;
      learnerId?: string;
      discipline?: string;
    };
    const therapistEmail = (body.therapistEmail ?? "").trim().toLowerCase();
    const learnerId = (body.learnerId ?? "").trim();
    const discipline = body.discipline?.trim() || "SLP";
    if (!therapistEmail) {
      return reply.code(422).send({ error: "unprocessable_fixture", detail: "therapist_email_required" });
    }
    if (!UUID_RE.test(learnerId)) {
      return reply.code(422).send({ error: "unprocessable_fixture", detail: "learner_id_must_be_uuid" });
    }
    try {
      const [therapist] = await db.select().from(users).where(eq(users.email, therapistEmail)).limit(1);
      if (!therapist) {
        return reply.code(422).send({ error: "unprocessable_fixture", detail: "therapist_not_found" });
      }
      const [learner] = await db.select().from(learners).where(eq(learners.id, learnerId)).limit(1);
      if (!learner) {
        return reply.code(422).send({ error: "unprocessable_fixture", detail: "learner_not_found" });
      }
      // The ACCEPTED caseload link the therapist reads through — its id is
      // what therapy_sessions.therapistId references. The controller runs
      // this only after confirming the caseload lists the learner, so the
      // link exists; refuse rather than seed an orphan session if it does not.
      const [link] = await db
        .select()
        .from(learnerTherapists)
        .where(
          and(
            eq(learnerTherapists.learnerId, learnerId),
            eq(learnerTherapists.therapistUserId, therapist.id),
            eq(learnerTherapists.status, "ACCEPTED"),
          ),
        )
        .limit(1);
      if (!link) {
        return reply
          .code(422)
          .send({ error: "unprocessable_fixture", detail: "accepted_caseload_link_not_found" });
      }
      // Idempotent: keep at most one E2E session for this (learner, link).
      // A session dated TODAY (server time) satisfies the sessions read's
      // range and carries an outstanding note obligation (notes null) so the
      // composer's file-note path is exercised end to end.
      const [existing] = await db
        .select({ id: therapySessions.id })
        .from(therapySessions)
        .where(
          and(
            eq(therapySessions.learnerId, learnerId),
            eq(therapySessions.therapistId, link.id),
          ),
        )
        .orderBy(desc(therapySessions.sessionDate))
        .limit(1);
      let sessionId: string;
      if (existing) {
        await db
          .update(therapySessions)
          .set({ sessionDate: new Date(), notes: null } as any)
          .where(eq(therapySessions.id, existing.id));
        sessionId = existing.id;
      } else {
        const [created] = await db
          .insert(therapySessions)
          .values({
            tenantId: learner.tenantId,
            learnerId,
            therapistId: link.id,
            sessionDate: new Date(),
            duration: "30 min",
          } as any)
          .returning({ id: therapySessions.id });
        sessionId = created.id;
      }
      return reply.code(200).send({ sessionId, learnerId, discipline, reused: !!existing });
    } catch (err: any) {
      familyRouteLog.logger.error({ err: err?.message }, "therapy-session fixture failed");
      return reply.code(500).send({ error: err?.message ?? "therapy session fixture failed" });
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
      familyRouteLog.logger.error({ err: err?.message }, "pro-entitlement fixture failed");
      return reply.code(500).send({ error: err?.message ?? "pro entitlement fixture failed" });
    }
  });

  // ── E2E-NAMESPACE ROSTER REPAIR (extra guard: FIXTURE_AUTH_TOKEN) ────────
  // The one route that can REMOVE a learner, and it exists solely to make the
  // E2E roster EXACT: unexpected E2E-managed learners (the orphans a buggy
  // converge minted) and duplicates of a canonical alias.
  //
  // The caller is NEVER trusted. This route re-derives the learner's stored
  // name from the database and refuses anything whose LAST name token is not
  // the E2E marker — so a bug, a typo, or a mistaken id in the controller can
  // only ever reach a learner the E2E contract owns. A real family's learner
  // sharing the fixture parent is outside the namespace and is refused with
  // 409 `not_in_e2e_namespace`.
  //
  // Removal is ONE tenant-scoped transaction: every row that references the
  // learner (found from the foreign-key catalog, children before parents, so
  // tables later migrations add are covered), then the learner row. Only a
  // learner the stored-name guard below admits is ever swept, and any refusal
  // (composite key, trigger) rolls the whole removal back and is reported with
  // its constraint and table.
  // The namespace marker is pinned SERVER-SIDE. Taking it from the request body
  // alone would have made this guard only as good as the caller that trips it:
  // a caller passing "Smith" would make every "John Smith" under the fixture
  // parent deletable, and this route would comply. The caller must now AGREE
  // with the deployment's marker, which is the whole point of a second guard.
  const E2E_NAME_MARKER = (process.env.E2E_LEARNER_NAME_MARKER || "E2E").trim();
  const E2E_LEGACY_PER_RUN_RE = /^(Ext|Ctl)[0-9]+[a-z][0-9]+$/;
  const E2E_LEGACY_MARKER_FIRST_NAMES = ["E2E Alpha", "E2E Beta", "E2E Setup"];
  app.post("/api/__test__/e2e-learner-remove", async (request, reply) => {
    if (!fixtureAuthOk(request.headers["x-fixture-auth"], fixtureToken)) {
      return reply.code(404).send({ error: "Not found" });
    }
    const body = (request.body ?? {}) as { learnerId?: string; expectedName?: string; nameMarker?: string };
    const learnerId = (body.learnerId ?? "").trim();
    const marker = (body.nameMarker ?? "").trim();
    if (!UUID_RE.test(learnerId)) {
      return reply.code(422).send({ error: "unprocessable_fixture", detail: "learner_id_must_be_uuid" });
    }
    if (!marker || /\s/.test(marker)) {
      return reply
        .code(422)
        .send({ error: "unprocessable_fixture", detail: "name_marker_required_single_token" });
    }
    if (marker.toLowerCase() !== E2E_NAME_MARKER.toLowerCase()) {
      // The caller believes a different namespace is E2E-managed than this
      // deployment does. Refuse rather than delete under either belief.
      return reply.code(409).send({
        removed: false,
        reason: "marker_mismatch",
        detail:
          "refusing to remove: the caller's E2E namespace marker does not match this deployment's " +
          "(E2E_LEARNER_NAME_MARKER) — the guard is server-side and the caller does not get to widen it",
      });
    }
    try {
      const [learner] = await db.select().from(learners).where(eq(learners.id, learnerId)).limit(1);
      if (!learner) {
        // Already gone is the state the caller wanted — idempotent by design.
        return reply.code(200).send({ removed: true, reason: "already_absent", detail: "learner does not exist" });
      }

      // THE GUARD: the stored name decides, not the caller's claim.
      const storedName = String(learner.name ?? "").trim();
      const tokens = storedName.split(/\s+/).filter(Boolean);
      const inNamespace =
        tokens.length >= 2 && tokens[tokens.length - 1].toLowerCase() === E2E_NAME_MARKER.toLowerCase();
      // Keep this pinned to required-state.yaml legacyDebris.markerFirstNames
      // and substitute the deployment marker for the declared E2E prefix.
      const isLegacyDebris =
        E2E_LEGACY_PER_RUN_RE.test(storedName) ||
        E2E_LEGACY_MARKER_FIRST_NAMES.some((name) => {
          const first = name.slice("E2E ".length);
          return storedName.toLowerCase() === `${E2E_NAME_MARKER} ${first}`.toLowerCase();
        });
      if (!inNamespace && !isLegacyDebris) {
        return reply.code(409).send({
          removed: false,
          reason: "not_in_e2e_namespace",
          detail:
            `refusing to remove learner ${learnerId}: its stored name is neither in the E2E namespace nor declared legacy debris — ` +
            "this route only ever touches E2E-managed records and explicitly declared legacy cleanup names",
        });
      }
      // Second guard: the caller's expectation must match what is stored, so a
      // stale roster read can never remove a learner that has since been renamed.
      const expected = (body.expectedName ?? "").trim();
      if (expected && expected.toLowerCase() !== storedName.toLowerCase()) {
        return reply.code(409).send({
          removed: false,
          reason: "name_mismatch",
          detail: `refusing to remove learner ${learnerId}: caller expected a different stored name (stale roster read)`,
        });
      }

      const swept = await withTenantContext(db, learner.tenantId, async (tx) => {
        const counts = await sweepDependents(tx, "public", "learners", "id", [learnerId]);
        await tx.delete(learners).where(eq(learners.id, learnerId));
        return counts;
      });

      await emitFamilyAudit({
        db,
        request,
        eventType: "E2E_FIXTURE_LEARNER_REMOVED",
        tenantId: learner.tenantId,
        learnerId,
        resourceId: learnerId,
        actor: { userId: learner.parentId ?? null, role: "system" },
        details: {
          storedName,
          marker,
          reason: isLegacyDebris ? "e2e_legacy_debris_cleanup" : "e2e_namespace_convergence",
          swept,
        },
      });
      const sweptNote = Object.keys(swept).length
        ? ` with ${Object.entries(swept).map(([t, n]) => `${n} ${t}`).join(", ")}`
        : "";
      return reply.code(200).send({
        removed: true,
        reason: "removed",
        detail: `E2E-managed learner "${storedName}" removed from the canonical roster${sweptNote}`,
        swept,
      });
    } catch (err: any) {
      // A foreign key still pointing at this learner is a legitimate outcome:
      // report it verbatim so the preflight fails with the real cause instead
      // of this route cascading into rows it does not own.
      // drizzle wraps the driver error; its message is only "Failed query: <sql>".
      const pg = err?.cause ?? err;
      const blocker = [
        pg?.code,
        pg?.constraint_name && `constraint ${pg.constraint_name}`,
        pg?.table_name ? `on ${pg.table_name}` : pg?.message,
      ]
        .filter(Boolean)
        .join(" ");
      familyRouteLog.logger.error({ err: err?.message, code: pg?.code, constraint: pg?.constraint_name, table: pg?.table_name }, "e2e-learner-remove failed");
      return reply.code(200).send({
        removed: false,
        reason: "delete_failed",
        detail: `learner ${learnerId} could not be removed: ${blocker || pg?.message || "unknown error"}`,
      });
    }
  });

  // ── EXCLUSIVE MUTABLE-FIXTURE LEASES (extra guard: FIXTURE_AUTH_TOKEN) ────
  // The single shared authority the E2E lanes arbitrate through. Every write is
  // ONE statement whose WHERE clause carries the version the caller read, so two
  // lanes racing for the same resource cannot both win: the loser affects zero
  // rows and is told it lost. See packages/db/drizzle/0244_e2e_fixture_leases.sql.
  //
  // The route stores and returns records verbatim; expiry, stale takeover,
  // re-entrancy and tenant refusal are decided by the caller
  // (scripts/ops/fixture-lease.mts), which is unit-tested against these exact
  // semantics. The route's own job is the atomicity, and only that.
  const LEASE_RESOURCE_RE = /^[A-Za-z0-9:._-]{1,128}$/;
  app.post("/api/__test__/fixture-lease", async (request, reply) => {
    if (!fixtureAuthOk(request.headers["x-fixture-auth"], fixtureToken)) {
      return reply.code(404).send({ error: "Not found" });
    }
    const body = (request.body ?? {}) as {
      op?: string;
      resource?: string;
      resources?: unknown;
      expectedVersion?: string | null;
      record?: {
        resource?: string;
        owner?: string;
        leaseId?: string;
        tenantId?: string;
        acquiredAt?: string;
        expiresAt?: string;
      } | null;
    };
    const toSnapshot = (row: typeof e2eFixtureLeases.$inferSelect | undefined) => {
      if (!row) return { record: null, version: null };
      return {
        record: {
          resource: row.resource,
          owner: row.owner,
          leaseId: row.leaseId,
          tenantId: row.tenantId,
          acquiredAt: new Date(row.acquiredAt).toISOString(),
          expiresAt: new Date(row.expiresAt).toISOString(),
        },
        version: String(row.version),
      };
    };

    // BATCH READ: the records of up to 64 resources, in the order asked, from
    // ONE statement (so one consistent instant — at least as strong as the
    // same reads sent one by one). A writer's reader-slot scan used to read
    // its 12 slot records one request at a time: 96 of the ~140 family-svc
    // requests one converge sent, inside the same rate-limit window as every
    // product read (Mobile E2E #588/#595). Read-only: every write is still one
    // version-guarded compare-and-set per record.
    if (body.op === "read-many") {
      const resources = Array.isArray(body.resources) ? body.resources.map((r) => String(r ?? "").trim()) : [];
      if (resources.length === 0 || resources.length > 64 || !resources.every((r) => LEASE_RESOURCE_RE.test(r))) {
        return reply.code(422).send({ error: "unprocessable_fixture", detail: "resources_must_be_1_to_64_short_logical_names" });
      }
      try {
        const rows = await db.select().from(e2eFixtureLeases).where(inArray(e2eFixtureLeases.resource, resources));
        const byResource = new Map(rows.map((row) => [row.resource, row]));
        return reply.code(200).send({ snapshots: resources.map((r) => ({ resource: r, ...toSnapshot(byResource.get(r)) })) });
      } catch (err: any) {
        familyRouteLog.logger.error({ err: err?.message }, "fixture-lease read-many failed");
        return reply.code(500).send({ error: err?.message ?? "fixture lease read failed" });
      }
    }

    const resource = (body.resource ?? "").trim();
    if (!LEASE_RESOURCE_RE.test(resource)) {
      return reply.code(422).send({ error: "unprocessable_fixture", detail: "resource_must_be_a_short_logical_name" });
    }

    const readRow = async () => {
      const [row] = await db.select().from(e2eFixtureLeases).where(eq(e2eFixtureLeases.resource, resource)).limit(1);
      return toSnapshot(row);
    };

    try {
      if (body.op === "read") {
        return reply.code(200).send(await readRow());
      }
      if (body.op !== "cas") {
        return reply.code(422).send({ error: "unprocessable_fixture", detail: "op_must_be_read_read-many_or_cas" });
      }

      const expectedVersion = body.expectedVersion ?? null;

      // RELEASE: delete only while the row is still at the caller's version.
      if (body.record === null || body.record === undefined) {
        if (expectedVersion === null) {
          // "Remove the record, expecting the slot to be EMPTY." That only
          // holds if it really is empty — a row present means the caller's
          // expected version has moved and it lost, exactly as every other
          // store implementation reports it.
          const [row] = await db
            .select({ resource: e2eFixtureLeases.resource })
            .from(e2eFixtureLeases)
            .where(eq(e2eFixtureLeases.resource, resource))
            .limit(1);
          return reply.code(200).send({ ok: !row });
        }
        const deleted = await db
          .delete(e2eFixtureLeases)
          .where(and(eq(e2eFixtureLeases.resource, resource), eq(e2eFixtureLeases.version, Number(expectedVersion))))
          .returning({ resource: e2eFixtureLeases.resource });
        return reply.code(200).send({ ok: deleted.length === 1 });
      }

      const rec = body.record;
      if (!rec.owner || !rec.expiresAt || !UUID_RE.test(rec.tenantId ?? "")) {
        return reply.code(422).send({ error: "unprocessable_fixture", detail: "record_requires_owner_tenantId_expiresAt" });
      }
      const values = {
        resource,
        owner: String(rec.owner).slice(0, 256),
        leaseId: UUID_RE.test(rec.leaseId ?? "") ? rec.leaseId! : randomUUID(),
        tenantId: rec.tenantId!,
        acquiredAt: new Date(rec.acquiredAt ?? Date.now()),
        expiresAt: new Date(rec.expiresAt),
      };

      if (expectedVersion === null) {
        // CLAIM A FREE SLOT: exactly one concurrent inserter can win.
        const inserted = await db
          .insert(e2eFixtureLeases)
          .values({ ...values, version: 1 })
          .onConflictDoNothing({ target: e2eFixtureLeases.resource })
          .returning({ resource: e2eFixtureLeases.resource });
        return reply.code(200).send({ ok: inserted.length === 1 });
      }

      // REPLACE (renewal or stale takeover): one statement, guarded by version.
      const updated = await db
        .update(e2eFixtureLeases)
        .set({ ...values, version: sql`${e2eFixtureLeases.version} + 1` })
        .where(and(eq(e2eFixtureLeases.resource, resource), eq(e2eFixtureLeases.version, Number(expectedVersion))))
        .returning({ resource: e2eFixtureLeases.resource });
      return reply.code(200).send({ ok: updated.length === 1 });
    } catch (err: any) {
      familyRouteLog.logger.error({ err: err?.message }, "fixture-lease failed");
      return reply.code(500).send({ error: err?.message ?? "fixture lease failed" });
    }
  });
}
