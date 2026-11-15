/**
 * The learner quiz list (GET /api/family/learner/quizzes) and the take
 * (GET /api/family/quizzes/:id) answer for the SAME quizzes. Real Postgres.
 *
 * Mobile E2E run 43769604940 (staging, release 21dc22a5e) stopped at its seed
 * preflight: for one learner PIN session the list showed the fixture quiz as
 * assigned and unsubmitted, and the take answered 404 for that quiz id. On
 * staging the fixture teacher registered themself (identity-svc gives a
 * self-registered TEACHER their own tenant) and the learner belongs to the
 * parent's family tenant. The link carries the learner's tenant, the quiz
 * carries the teacher's (the quiz builder stamps the author's tenant), and
 * the take read the quiz in the caller's tenant only. The list had no
 * tenant condition, so it showed a quiz the take treated as non-existent.
 *
 * Pinned here, on the owner role and on the non-bypassing app_runtime role
 * family-svc deploys on, for both learner token shapes (identity-svc
 * pin-login: sub = users.id plus the signed learnerId claim; a web PIN
 * session: sub = learners.id), with the link and quiz written by the staging
 * fixture route itself (POST /api/__test__/quiz-fixture):
 *
 *   - a quiz the list shows is one the learner opens (200, with questions);
 *   - a quiz the take refuses is not listed;
 *   - the rule (owner decision 2026-11-15, "through the accepted link"): a
 *     published quiz whose author holds an ACCEPTED link to the learner is
 *     listed and opens whatever tenant the author's account is in. Until
 *     that decision this suite pinned the opposite for the other-tenant
 *     quiz (the one 404, not listed);
 *   - what stays the one 404 of an unknown quiz, byte for byte (owner
 *     decision 2026-11-14), and is not listed: a draft, and a published quiz
 *     of a teacher with no link to the learner;
 *   - a learner token whose tenant is not the learner row's tenant is
 *     refused by the take before the quiz is read, so its list is empty.
 *
 * Skipped without DATABASE_URL (repo pattern); FAILS instead of skipping
 * under AIVO_REQUIRE_DB_CERTIFICATION=1. The runtime-role case uses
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
const FIXTURE_TOKEN = "learner-quiz-agreement-fixture-token";
const NOT_AVAILABLE_BODY = JSON.stringify({ error: "Quiz not available" });

let app: any;
let db: any;
let F: Awaited<ReturnType<typeof seed>>;

const uniq = (p: string) => `${p}-${randomUUID().slice(0, 8)}`;

type Person = { id: string; email: string; name: string; tenantId: string };
type Kid = { id: string; tenantId: string; user: Person };

/** identity-svc POST /api/auth/pin-login (buildAccessTokenClaims): sub is the learner's users.id. */
async function pinLoginToken(kid: Kid): Promise<string> {
  const { signJWT, permissionsForRole } = await import("@aivo/security");
  return signJWT(
    {
      sub: kid.user.id,
      tenantId: kid.user.tenantId ?? kid.tenantId,
      role: "LEARNER",
      token_use: "access",
      availableRoles: ["LEARNER"],
      permissions: permissionsForRole("LEARNER").map((p) => String(p)),
      email: kid.user.email,
      name: kid.user.name,
      learnerId: kid.id,
      sid: randomUUID(),
      amr: ["pin"],
      acr: "aal1",
      auth_time: Math.floor(Date.now() / 1000),
    } as any,
    "2h",
  );
}

/** apps/web mintServiceToken for a web PIN session: sub is the learners-row id, no learnerId claim. */
async function webPinSessionToken(kid: Kid): Promise<string> {
  const { signJWT } = await import("@aivo/security");
  return signJWT({ sub: kid.id, tenantId: kid.tenantId, role: "LEARNER", availableRoles: ["LEARNER"], token_use: "access" } as any, "10m");
}

async function seed() {
  const { tenants, users, learners, teacherQuizzes, quizQuestions } = await import("@aivo/db");

  const mkTenant = async (label: string, type: string) => {
    const [t] = await db.insert(tenants).values({ name: uniq(label), type } as any).returning();
    return t.id as string;
  };
  const mkUser = async (tenantId: string, role: string, name: string): Promise<Person> => {
    const [u] = await db
      .insert(users)
      .values({ tenantId, name, role, email: `${uniq(name)}@quiz-agreement.test`, emailVerified: true } as any)
      .returning();
    return u as Person;
  };
  const mkKid = async (tenantId: string, parent: Person, name: string, userTenantId = tenantId): Promise<Kid> => {
    const user = await mkUser(userTenantId, "LEARNER", name);
    const [l] = await db.insert(learners).values({ tenantId, userId: user.id, parentId: parent.id, name } as any).returning();
    return { id: l.id as string, tenantId, user };
  };
  /** The staging fixture route: ACCEPTED link in the LEARNER's tenant, published quiz in the TEACHER's. */
  const fixtureQuiz = async (teacher: Person, kid: Kid, title: string) => {
    const res = await app.inject({
      method: "POST",
      url: "/api/__test__/quiz-fixture",
      headers: { "x-fixture-auth": FIXTURE_TOKEN, "content-type": "application/json" },
      payload: { teacherEmail: teacher.email, learnerId: kid.id, title },
    });
    assert.equal(res.statusCode, 200, `quiz fixture for ${teacher.name}: ${res.body}`);
    return res.json() as { quizId: string; questionCount: number };
  };
  const directQuiz = async (teacher: Person, title: string, status: string) => {
    const [quiz] = await db.insert(teacherQuizzes).values({ tenantId: teacher.tenantId, teacherUserId: teacher.id, title, status } as any).returning();
    await db
      .insert(quizQuestions)
      .values({ tenantId: teacher.tenantId, quizId: quiz.id, sortOrder: 0, type: "true_false", prompt: "Is 2 even?", options: [], correctAnswer: "true", points: 1 } as any);
    return quiz.id as string;
  };

  // The family: identity-svc gives a self-registered PARENT a B2C_FAMILY tenant.
  const familyTenantId = await mkTenant("qa-family", "B2C_FAMILY");
  const parent = await mkUser(familyTenantId, "PARENT", "qa-parent");
  const alpha = await mkKid(familyTenantId, parent, "qa-alpha");
  // A teacher in the learner's own tenant, and one with nothing to do with alpha.
  const teacherSame = await mkUser(familyTenantId, "TEACHER", "qa-teacher-same-tenant");
  const teacherUnlinked = await mkUser(familyTenantId, "TEACHER", "qa-teacher-unlinked");
  // The staging teacher: registered themself, so they own a B2B_SCHOOL tenant.
  const schoolTenantId = await mkTenant("qa-school", "B2B_SCHOOL");
  const teacherOther = await mkUser(schoolTenantId, "TEACHER", "qa-teacher-other-tenant");

  const same = await fixtureQuiz(teacherSame, alpha, "Same-tenant quiz");
  const other = await fixtureQuiz(teacherOther, alpha, "Other-tenant quiz");
  const draftId = await directQuiz(teacherSame, "Same-tenant draft", "draft");
  const unlinkedId = await directQuiz(teacherUnlinked, "Unlinked teacher's quiz", "published");

  // A learner whose account lives in the school tenant while their learners
  // row lives in the family tenant: pin-login signs the ACCOUNT's tenant.
  const drifter = await mkKid(familyTenantId, parent, "qa-drifter", schoolTenantId);
  const drifterQuiz = await fixtureQuiz(teacherOther, drifter, "Other-tenant quiz");

  const tenantOf = async (quizId: string) => {
    const { eq } = await import("drizzle-orm");
    const [row] = await db.select({ tenantId: teacherQuizzes.tenantId }).from(teacherQuizzes).where(eq(teacherQuizzes.id, quizId));
    return row.tenantId as string;
  };
  assert.equal(await tenantOf(same.quizId), familyTenantId, "same-tenant teacher: the fixture quiz is in the learner's tenant");
  assert.equal(await tenantOf(other.quizId), schoolTenantId, "other-tenant teacher: the fixture quiz is in the TEACHER's tenant, as the quiz builder writes it");
  assert.equal(drifterQuiz.quizId, other.quizId, "one quiz per (teacher, title): the drifter is linked to the same quiz's author");

  return {
    familyTenantId, schoolTenantId, alpha, drifter,
    quiz: { same: same.quizId, other: other.quizId, draft: draftId, unlinked: unlinkedId },
    fixture: { same, other },
  };
}

before(async () => {
  if (SKIP) return;
  const Fastify = (await import("fastify")).default;
  const { createDb } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  const { registerTeacherQuizRoutes } = await import("../src/routes/teacher-quizzes.js");
  const { registerTestHelperRoutes } = await import("../src/routes/test-helpers.js");
  await initKeys();
  // The fixture route reads its gates at registration. It writes on the owner
  // connection here, as it does on staging through SEED_DATABASE_URL.
  process.env.FAMILY_TEST_MODE = "1";
  process.env.FIXTURE_AUTH_TOKEN = FIXTURE_TOKEN;
  if (process.env.NODE_ENV === "production") delete process.env.NODE_ENV;
  delete process.env.SEED_DATABASE_URL;
  db = createDb(process.env.DATABASE_URL!);
  app = Fastify({ logger: false });
  (app as any).db = db;
  await registerTeacherQuizRoutes(app);
  registerTestHelperRoutes(app);
  await app.ready();
  F = await seed();
});

after(async () => {
  if (SKIP) return;
  const { sql } = await import("drizzle-orm");
  const tenantIds = [F?.familyTenantId, F?.schoolTenantId].filter(Boolean) as string[];
  for (const table of ["quiz_responses", "quiz_submissions", "quiz_questions", "teacher_quizzes", "learner_teachers", "learners", "users"]) {
    for (const tenantId of tenantIds) {
      await db.execute(sql.raw(`DELETE FROM ${table} WHERE tenant_id = '${tenantId}'`)).catch(() => {});
    }
  }
  for (const tenantId of tenantIds) {
    await db.execute(sql`DELETE FROM tenants WHERE id = ${tenantId}`).catch(() => {});
  }
  await app?.close();
  await db?.$client?.end?.({ timeout: 2 });
});

const bearer = (token: string) => ({ authorization: `Bearer ${token}` });

/** What one learner session is told: the listed quiz ids, and the take answer per quiz id. */
async function observe(target: any, token: string, quizIds: Record<string, string>) {
  const list = await target.inject({ method: "GET", url: "/api/family/learner/quizzes", headers: bearer(token) });
  assert.equal(list.statusCode, 200, `list: ${list.body}`);
  const listed = new Set<string>((list.json().quizzes as Array<{ id: string }>).map((q) => q.id));
  const takes = new Map<string, any>();
  for (const [label, id] of Object.entries(quizIds)) {
    takes.set(label, await target.inject({ method: "GET", url: `/api/family/quizzes/${id}`, headers: bearer(token) }));
  }
  return { listed, takes };
}

/**
 * The invariant, whatever the rule for any one quiz is: listed if and only if
 * the take answers 200, and every refusal is the one 404 of an unknown quiz.
 */
function assertListAndTakeAgree(o: Awaited<ReturnType<typeof observe>>, quizIds: Record<string, string>, who: string) {
  for (const [label, id] of Object.entries(quizIds)) {
    const take = o.takes.get(label);
    const listed = o.listed.has(id);
    assert.ok([200, 404].includes(take.statusCode), `${who}, ${label}: take answered ${take.statusCode} ${take.body}`);
    assert.equal(
      listed,
      take.statusCode === 200,
      `${who}, ${label}: the list ${listed ? "shows" : "does not show"} this quiz and the take answers ${take.statusCode} ${take.statusCode === 200 ? "" : take.body}`,
    );
    if (take.statusCode === 404) assert.equal(take.body, NOT_AVAILABLE_BODY, `${who}, ${label}: the refusal is byte-identical to an unknown quiz`);
  }
}

/** Both token shapes of one learner, against one app. */
async function alphaCases(target: any, role: string) {
  const quizIds = { ...F.quiz, unknown: randomUUID() };
  for (const [shape, token] of [
    ["pin-login token", await pinLoginToken(F.alpha)],
    ["web PIN session token", await webPinSessionToken(F.alpha)],
  ] as const) {
    const who = `${role}, ${shape}`;
    const o = await observe(target, token, quizIds);
    assertListAndTakeAgree(o, quizIds, who);

    // A linked teacher's quiz is listed and opens, in the learner's own
    // tenant and in another one alike (owner decision 2026-11-15).
    for (const label of ["same", "other"] as const) {
      const taken = o.takes.get(label);
      assert.equal(taken.statusCode, 200, `${who}: the linked teacher's quiz (${label} tenant) opens: ${taken.body}`);
      assert.equal(taken.json().questions.length, F.fixture[label].questionCount, `${who}: every fixture question of the ${label}-tenant quiz is served`);
      assert.ok(taken.json().questions.every((q: any) => !("correctAnswer" in q)), `${who}: no answer key`);
    }
    assert.deepEqual([...o.listed].sort(), [F.quiz.same, F.quiz.other].sort(), `${who}: exactly the quizzes the learner can open are listed`);

    // What stays the one 404: no accepted link, not published, unknown.
    for (const label of ["draft", "unlinked", "unknown"]) {
      assert.equal(o.takes.get(label).statusCode, 404, `${who}: ${label} quiz`);
    }
  }
}

test("a learner is listed exactly the quizzes they can open: a linked teacher's quiz is listed and opens in the learner's tenant and in another one", { skip: SKIP }, async () => {
  await alphaCases(app, "owner role");
});

test("a learner token whose tenant is not the learner row's tenant is refused by the take and listed nothing", { skip: SKIP }, async () => {
  // pin-login signs `learnerUser.tenantId ?? learner.tenantId`: this learner's
  // account is in the school tenant, their learners row in the family tenant.
  // The quiz, its author and the token all share the school tenant, so only
  // the learner-in-tenant check stands between the list and the take.
  const token = await pinLoginToken(F.drifter);
  const quizIds = { other: F.quiz.other, same: F.quiz.same, unknown: randomUUID() };
  const o = await observe(app, token, quizIds);
  assertListAndTakeAgree(o, quizIds, "learner outside the token's tenant");
  for (const label of Object.keys(quizIds)) {
    assert.equal(o.takes.get(label).statusCode, 404, `learner outside the token's tenant, ${label} quiz`);
  }
  assert.deepEqual([...o.listed], [], "nothing is listed for a learner the take refuses");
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

test("on the non-bypassing app_runtime role the list and the take agree in the same way", { skip: SKIP }, async (t) => {
  const Fastify = (await import("fastify")).default;
  const { createDb, closeDb } = await import("@aivo/db");
  const { sql } = await import("drizzle-orm");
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
    // First line only: a driver error's message can carry the failed statement.
    skipReason = `cannot connect as the RLS runtime role: ${String((err as Error).message).split("\n")[0]}`;
  }
  if (skipReason) {
    if (runtimeDb) await closeDb(runtimeDb);
    prerequisiteSkipOrFail(skipReason); // throws under the certification env: this case never skips there
    return t.skip(skipReason);
  }

  const runtimeApp = Fastify({ logger: false });
  (runtimeApp as any).db = runtimeDb;
  await registerTeacherQuizRoutes(runtimeApp);
  await runtimeApp.ready();
  try {
    // The two connections really differ: outside a tenant context the runtime
    // role sees none of the learner rows the owner connection seeded.
    const unscoped = (await runtimeDb.execute(sql`select count(*)::int as n from learners where id = ${F.alpha.id}`)) as any;
    assert.equal(Number((unscoped.rows ?? unscoped)[0].n), 0, "RLS hides learners outside a tenant context");

    await alphaCases(runtimeApp, "app_runtime role");

    const quizIds = { other: F.quiz.other, unknown: randomUUID() };
    const o = await observe(runtimeApp, await pinLoginToken(F.drifter), quizIds);
    assertListAndTakeAgree(o, quizIds, "app_runtime role, learner outside the token's tenant");
    assert.deepEqual([...o.listed], [], "app_runtime role: nothing is listed for a learner the take refuses");
  } finally {
    await runtimeApp.close();
    await closeDb(runtimeDb);
  }
});
