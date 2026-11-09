/**
 * Resolved education context (CTX delta) — DB-backed resolver tests.
 *
 * Proves against real Postgres: NULL schooling_mode reports missing and
 * is NEVER inferred from the absence of a school; homeschool and
 * not_in_school never require affiliation (not_applicable, never an
 * error); in_school completeness requires a parent-CONFIRMED affiliation;
 * hybrid completeness requires every mapped subject parent-resolved and
 * disputed program rows keep the context incomplete; the route is
 * parent-scoped with cross-family 404; the normalized subject-program
 * rows surface with their authority roles.
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();

let _shared: { app: any; db: any } | null = null;
let _teardown: (() => Promise<void>) | null = null;

async function bootstrap() {
  if (_shared) return _shared;
  const Fastify = (await import("fastify")).default;
  const { provisionTestDatabase } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  const { registerEducationContextRoutes } = await import("../src/routes/education-context.js");
  const { registerCurriculumHubRoutes } = await import("../src/routes/curriculum-hub.js");
  await initKeys();
  const { db, teardown } = await provisionTestDatabase();
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerEducationContextRoutes(app);
  await registerCurriculumHubRoutes(app);
  await app.ready();
  _teardown = async () => {
    await app.close();
    await teardown();
  };
  _shared = { app, db };
  return _shared;
}

after(async () => {
  if (_teardown) await _teardown();
  _shared = null;
});

let counter = 0;
function uniq(p: string) {
  counter += 1;
  return `${p}-${Date.now()}-${counter}`;
}

async function tokenFor(claims: Record<string, unknown>) {
  const { signJWT } = await import("@aivo/security");
  return signJWT(claims, "10m");
}

async function world(db: any, learnerOverrides: Record<string, unknown> = {}) {
  const { tenants, users, learners } = await import("@aivo/db");
  const [tenant] = await db.insert(tenants).values({ name: uniq("ctx"), type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db
    .insert(users)
    .values({ tenantId: tenant.id, name: "Ctx Parent", role: "PARENT", email: `${uniq("cp")}@test.local`, emailVerified: true } as any)
    .returning();
  const [kidUser] = await db
    .insert(users)
    .values({ tenantId: tenant.id, name: "Kid", role: "LEARNER", email: `${uniq("ck")}@test.local` } as any)
    .returning();
  const [learner] = await db
    .insert(learners)
    .values({
      tenantId: tenant.id,
      userId: kidUser.id,
      parentId: parent.id,
      name: "Kid",
      gradeLevel: "5",
      ...learnerOverrides,
    } as any)
    .returning();
  const headers = {
    authorization: `Bearer ${await tokenFor({ sub: parent.id, tenantId: tenant.id, role: "PARENT", email: parent.email })}`,
  };
  return { tenant, parent, learner, headers };
}

test("NULL schooling mode is missing — never inferred homeschool from no school", { skip: SKIP }, async () => {
  const { db } = await bootstrap();
  const { resolveEducationContext } = await import("../src/lib/education-context.js");
  const w = await world(db); // no schoolingMode, no school
  const ctx = (await resolveEducationContext(db, w.learner.id))!;
  assert.equal(ctx.schoolingMode, null);
  assert.equal(ctx.complete, false);
  assert.ok(ctx.missing.includes("schooling_mode"));
  assert.equal(ctx.facts.schooling_mode, "missing");
});

test("homeschool never requires affiliation; confirmed homeschool context is complete", { skip: SKIP }, async () => {
  const { db } = await bootstrap();
  const { resolveEducationContext } = await import("../src/lib/education-context.js");
  const w = await world(db, {
    schoolingMode: "homeschool",
    academicYear: "2026-27",
    curriculumFramework: "TEKS",
    scheduleRhythm: "year_round",
  });
  const ctx = (await resolveEducationContext(db, w.learner.id))!;
  assert.equal(ctx.facts.affiliation, "not_applicable", "no district/school ask for homeschool");
  assert.equal(ctx.complete, true, JSON.stringify(ctx.missing));
  assert.equal(ctx.scheduleRhythm, "year_round");
});

test("in_school is incomplete until the affiliation is parent-CONFIRMED", { skip: SKIP }, async () => {
  const { db } = await bootstrap();
  const { resolveEducationContext } = await import("../src/lib/education-context.js");
  const { schools, learners } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const w = await world(db, { schoolingMode: "in_school" });
  const before = (await resolveEducationContext(db, w.learner.id))!;
  assert.equal(before.complete, false);
  assert.ok(before.missing.includes("affiliation"));

  const [school] = await db
    .insert(schools)
    .values({ tenantId: w.tenant.id, name: uniq("Elm ES") } as any)
    .returning();
  await db
    .update(learners)
    .set({ schoolId: school.id, affiliationStatus: "confirmed", parentConfirmedAt: new Date() })
    .where(eq(learners.id, w.learner.id));
  const after = (await resolveEducationContext(db, w.learner.id))!;
  assert.equal(after.facts.affiliation, "confirmed");
  assert.equal(after.complete, true, JSON.stringify(after.missing));
});

test("hybrid completeness requires every subject parent-resolved; disputed rows block", { skip: SKIP }, async () => {
  const { db } = await bootstrap();
  const { resolveEducationContext } = await import("../src/lib/education-context.js");
  const { learnerSubjectPrograms, learners, schools } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const w = await world(db, { schoolingMode: "hybrid" });
  const [school] = await db.insert(schools).values({ tenantId: w.tenant.id, name: uniq("Oak MS") } as any).returning();
  await db
    .update(learners)
    .set({
      schoolId: school.id,
      affiliationStatus: "confirmed",
      subjectSourcePolicies: { math: "school" },
    })
    .where(eq(learners.id, w.learner.id));

  // A normalized co-op science program, not yet confirmed → incomplete.
  const [program] = await db
    .insert(learnerSubjectPrograms)
    .values({
      learnerId: w.learner.id,
      subject: "science",
      providerKind: "co_op",
      providerName: "Riverbend Co-op",
      curriculumAuthority: "co_op",
      authorityRole: "primary",
      confirmationStatus: "unconfirmed",
      sourceKind: "assessment",
    } as any)
    .returning();
  const mid = (await resolveEducationContext(db, w.learner.id))!;
  assert.equal(mid.facts.subject_sources, "unconfirmed");
  assert.equal(mid.complete, false);
  assert.equal(mid.subjectPrograms.length, 1);
  assert.equal(mid.subjectPrograms[0].providerKind, "co_op");

  await db
    .update(learnerSubjectPrograms)
    .set({ confirmationStatus: "confirmed", confirmedAt: new Date() })
    .where(eq(learnerSubjectPrograms.id, program.id));
  const done = (await resolveEducationContext(db, w.learner.id))!;
  assert.equal(done.facts.subject_sources, "confirmed");
  assert.equal(done.complete, true, JSON.stringify(done.missing));

  await db
    .update(learnerSubjectPrograms)
    .set({ confirmationStatus: "disputed" })
    .where(eq(learnerSubjectPrograms.id, program.id));
  const disputed = (await resolveEducationContext(db, w.learner.id))!;
  assert.equal(disputed.facts.subject_sources, "disputed");
  assert.equal(disputed.complete, false);
});

test("two live PRIMARY programs for one subject are refused by the database itself", { skip: SKIP }, async () => {
  const { db } = await bootstrap();
  const { learnerSubjectPrograms } = await import("@aivo/db");
  const w = await world(db, { schoolingMode: "hybrid" });
  await db.insert(learnerSubjectPrograms).values({
    learnerId: w.learner.id,
    subject: "science",
    providerKind: "school",
    curriculumAuthority: "school",
    authorityRole: "primary",
  } as any);
  await assert.rejects(
    async () =>
      db.insert(learnerSubjectPrograms).values({
        learnerId: w.learner.id,
        subject: "science",
        providerKind: "co_op",
        curriculumAuthority: "co_op",
        authorityRole: "primary",
      } as any),
    (err: unknown) =>
      /learner_subject_programs_live_primary_uq|duplicate key/i.test(
        `${(err as Error).message} ${String((err as { cause?: unknown }).cause ?? "")}`,
      ),
    "the hybrid two-primary conflict can never be silently persisted",
  );
  // A supplemental provider coexists fine.
  await db.insert(learnerSubjectPrograms).values({
    learnerId: w.learner.id,
    subject: "science",
    providerKind: "co_op",
    curriculumAuthority: "co_op",
    authorityRole: "supplemental",
  } as any);
});

test("route: parents read their own learner; cross-family is 404", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const mine = await world(db, { schoolingMode: "not_in_school" });
  const other = await world(db);
  const ok = await app.inject({
    method: "GET",
    url: `/api/family/learners/${mine.learner.id}/education-context`,
    headers: mine.headers,
  });
  assert.equal(ok.statusCode, 200, ok.body);
  assert.equal(ok.json().schoolingMode, "not_in_school");
  assert.equal(ok.json().facts.affiliation, "not_applicable");

  const foreign = await app.inject({
    method: "GET",
    url: `/api/family/learners/${mine.learner.id}/education-context`,
    headers: other.headers,
  });
  assert.equal(foreign.statusCode, 404);
});

test("hub route: a CAREGIVER token reads the hub ONLY with an ACCEPTED care link (review fix C8)", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { users, learnerCaregivers } = await import("@aivo/db");
  const w = await world(db, { schoolingMode: "in_school", districtId: "2711280" });

  // A caregiver from ANOTHER family (no link) — the role alone must not
  // open the hub's canonical context + school identity.
  const [stranger] = await db
    .insert(users)
    .values({ tenantId: w.tenant.id, name: "Unlinked Caregiver", role: "CAREGIVER", email: `${uniq("cgx")}@test.local` } as any)
    .returning();
  const strangerHeaders = {
    authorization: `Bearer ${await tokenFor({ sub: stranger.id, tenantId: w.tenant.id, role: "CAREGIVER", email: stranger.email })}`,
  };
  const denied = await app.inject({
    method: "GET",
    url: `/api/family/learners/${w.learner.id}/curriculum`,
    headers: strangerHeaders,
  });
  assert.equal(denied.statusCode, 403, denied.body);

  // The SAME token with an ACCEPTED learner_caregivers link reads the hub
  // (read-only).
  await db.insert(learnerCaregivers).values({
    tenantId: w.tenant.id,
    learnerId: w.learner.id,
    caregiverEmail: stranger.email,
    caregiverUserId: stranger.id,
    invitedBy: w.parent.id,
    status: "ACCEPTED",
    acceptedAt: new Date(),
  } as any);
  const allowed = await app.inject({
    method: "GET",
    url: `/api/family/learners/${w.learner.id}/curriculum`,
    headers: strangerHeaders,
  });
  assert.equal(allowed.statusCode, 200, allowed.body);
  assert.equal(allowed.json().readOnly, true);
});
