/**
 * X35 — resolveLearnerRowId on the production-equivalent app_runtime role.
 *
 * pin-login mints a LEARNER token whose `sub` is the learner's users.id;
 * tokens that predate the signed `learnerId` claim carry no learnerId at
 * all. resolveLearnerRowId then looks the learner up in `learners`, which is
 * row-level-secured: on the non-bypassing app_runtime role an unscoped read
 * sees no rows, so such a token resolved to null and quiz submit refused the
 * learner (400 on an earlier build, `learner_identity_unresolved` 403 now).
 * The lookup now runs in the token's tenant context and is bounded to that
 * tenant.
 *
 * Pinned on both roles: a token without the claim resolves by users.id and
 * by a legacy learners.id `sub`; the claim still wins; a token of another
 * tenant, an unknown sub and a non-LEARNER role resolve to null. Over HTTP on
 * app_runtime, a learner whose token has no learnerId claim submits a quiz as
 * themself.
 *
 * Skipped without DATABASE_URL; FAILS instead of skipping under
 * AIVO_REQUIRE_DB_CERTIFICATION=1. The runtime-role case uses
 * AIVO_RLS_RUNTIME_DATABASE_URL (else DATABASE_URL as a passwordless
 * `app_runtime`, for local trust-auth clusters) and skips loudly when that
 * role is unavailable or not production-equivalent; under the certification
 * env that skip is a failure too.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { DB_CERTIFICATION_REQUIRED, dbSuiteSkip, prerequisiteSkipOrFail } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();

let db: any;
let F: Awaited<ReturnType<typeof seed>>;
const uniq = (p: string) => `${p}-${randomUUID().slice(0, 8)}`;

async function seed() {
  const { tenants, users, learners, learnerTeachers, teacherQuizzes, quizQuestions } = await import("@aivo/db");
  const mkTenant = async () => {
    const [t] = await db.insert(tenants).values({ name: uniq("x35"), type: "B2B_DISTRICT" } as any).returning();
    return t.id as string;
  };
  const mkUser = async (tenantId: string, role: string) => {
    const [u] = await db
      .insert(users)
      .values({ tenantId, name: uniq(role), role, email: `${uniq(role)}@x35.test`, emailVerified: true } as any)
      .returning();
    return u as { id: string; email: string };
  };
  const tenantId = await mkTenant();
  const otherTenantId = await mkTenant();
  const parent = await mkUser(tenantId, "PARENT");
  const teacher = await mkUser(tenantId, "TEACHER");
  const kidUser = await mkUser(tenantId, "LEARNER");
  const [kid] = await db.insert(learners).values({ tenantId, userId: kidUser.id, parentId: parent.id, name: "x35 kid" } as any).returning();
  await db.insert(learnerTeachers).values({
    tenantId, learnerId: kid.id, teacherEmail: teacher.email, teacherUserId: teacher.id, invitedBy: parent.id,
    status: "ACCEPTED", source: "parent_invited", acceptedAt: new Date(),
  } as any);
  const [quiz] = await db.insert(teacherQuizzes).values({ tenantId, teacherUserId: teacher.id, title: "x35 quiz", status: "published" } as any).returning();
  const [q] = await db
    .insert(quizQuestions)
    .values({ tenantId, quizId: quiz.id, sortOrder: 0, type: "true_false", prompt: "Is 2 even?", options: [], correctAnswer: "true", points: 1 } as any)
    .returning();
  return { tenantId, otherTenantId, kid: { id: kid.id as string, userId: kidUser.id }, quiz: { id: quiz.id as string, questionId: q.id as string } };
}

before(async () => {
  if (SKIP) return;
  const { createDb } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  db = createDb(process.env.DATABASE_URL!);
  F = await seed();
});
after(async () => {
  if (db) {
    const { closeDb } = await import("@aivo/db");
    await closeDb(db);
  }
});

async function cases(dbx: any, label: string) {
  const { resolveLearnerRowId } = await import("../src/auth.js");
  const claims = (over: Record<string, unknown>) => ({ role: "LEARNER", tenantId: F.tenantId, sub: F.kid.userId, ...over }) as any;
  assert.equal(await resolveLearnerRowId(dbx, claims({})), F.kid.id, `${label}: users.id sub, no learnerId claim`);
  assert.equal(await resolveLearnerRowId(dbx, claims({ sub: F.kid.id })), F.kid.id, `${label}: legacy learners.id sub`);
  const claimed = randomUUID();
  assert.equal(await resolveLearnerRowId(dbx, claims({ learnerId: claimed })), claimed, `${label}: the signed claim still wins`);
  assert.equal(await resolveLearnerRowId(dbx, claims({ tenantId: F.otherTenantId })), null, `${label}: another tenant's token`);
  assert.equal(await resolveLearnerRowId(dbx, claims({ sub: randomUUID() })), null, `${label}: unknown sub`);
  assert.equal(await resolveLearnerRowId(dbx, claims({ role: "PARENT" })), null, `${label}: not a LEARNER`);
}

test("owner role: a LEARNER token without the learnerId claim resolves inside its own tenant only", { skip: SKIP }, async () => {
  await cases(db, "owner");
});

function runtimeUrl(): string {
  if (process.env.AIVO_RLS_RUNTIME_DATABASE_URL) return process.env.AIVO_RLS_RUNTIME_DATABASE_URL;
  if (DB_CERTIFICATION_REQUIRED) {
    throw new Error(
      "AIVO_REQUIRE_DB_CERTIFICATION=1 requires an explicitly provisioned AIVO_RLS_RUNTIME_DATABASE_URL (a disposable app_runtime login); " +
        "the passwordless app_runtime fallback is for local trust-auth clusters only",
    );
  }
  const u = new URL(process.env.DATABASE_URL!);
  u.username = "app_runtime";
  u.password = "";
  return u.toString();
}

test("app_runtime role (learners under RLS): the same resolution holds, and a claim-less learner token submits a quiz as themself", { skip: SKIP }, async (t) => {
  const Fastify = (await import("fastify")).default;
  const { createDb, closeDb, quizSubmissions } = await import("@aivo/db");
  const { sql, eq } = await import("drizzle-orm");
  const { signJWT } = await import("@aivo/security");
  const { registerTeacherQuizRoutes } = await import("../src/routes/teacher-quizzes.js");

  let runtimeDb: any = null;
  let skipReason: string | null = null;
  try {
    runtimeDb = createDb(runtimeUrl());
    const rows = (await runtimeDb.execute(
      sql`select current_user as u, r.rolsuper as s, r.rolbypassrls as b,
                 (select tableowner from pg_tables where schemaname = 'public' and tablename = 'learners') as owner
            from pg_roles r where r.rolname = current_user`,
    )) as any;
    const row = (rows.rows ?? rows)[0] as { u: string; s: boolean; b: boolean; owner: string | null };
    if (row.s || row.b) skipReason = `runtime role ${row.u} is superuser/bypassrls — RLS would not be enforced`;
    else if (row.u !== "app_runtime") skipReason = `runtime role is ${row.u}, not the production-equivalent app_runtime role`;
    else if (row.owner === row.u) skipReason = `runtime role ${row.u} owns learners — RLS without FORCE does not bind the owner`;
  } catch (err) {
    skipReason = `cannot connect as the RLS runtime role: ${String((err as Error).message).split("\n")[0]}`;
  }
  if (skipReason) {
    if (runtimeDb) await closeDb(runtimeDb);
    prerequisiteSkipOrFail(skipReason);
    return t.skip(skipReason);
  }

  const app = Fastify({ logger: false });
  (app as any).db = runtimeDb;
  await registerTeacherQuizRoutes(app);
  await app.ready();
  try {
    const unscoped = (await runtimeDb.execute(sql`select count(*)::int as n from learners where id = ${F.kid.id}`)) as any;
    assert.equal(Number((unscoped.rows ?? unscoped)[0].n), 0, "RLS hides learners outside a tenant context");

    await cases(runtimeDb, "app_runtime");

    // pin-login shape with no learnerId claim.
    const token = await signJWT({ sub: F.kid.userId, role: "LEARNER", tenantId: F.tenantId } as any, "10m");
    const res = await app.inject({
      method: "POST",
      url: `/api/family/quizzes/${F.quiz.id}/submit`,
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      payload: { answers: [{ questionId: F.quiz.questionId, response: "true" }] },
    });
    assert.ok(res.statusCode >= 200 && res.statusCode < 300, `claim-less learner submit: ${res.statusCode} ${res.body}`);
    const rows = await db.select().from(quizSubmissions).where(eq(quizSubmissions.quizId, F.quiz.id));
    assert.deepEqual(rows.map((r: any) => r.learnerId), [F.kid.id], "recorded for the learner's learners.id");
  } finally {
    await app.close();
    await closeDb(runtimeDb);
  }
});
