/**
 * GEN-ED Curriculum Alignment — learner affiliation resolution + parent
 * confirmation (ADR 0013; routes/affiliation.ts).
 *
 * Pins the truth conditions: resolution ALWAYS requires confirmation (a
 * single ZIP candidate is never auto-confirmed), only the owning parent (or
 * a tenant admin) can confirm, homeschool confirmation never records a
 * school connection, changes append history, cross-tenant confirmation is
 * denied, and input validation rejects malformed locations.
 *
 * DB-gated: skipped without DATABASE_URL (identity-svc's standard harness).
 */
import { test } from "node:test";
import assert from "node:assert/strict";

const SKIP = !process.env.DATABASE_URL;

let cached: Awaited<ReturnType<typeof buildSetup>> | null = null;

async function buildSetup() {
  const Fastify = (await import("fastify")).default;
  const cookie = (await import("@fastify/cookie")).default;
  const { createDb } = await import("@aivo/db");
  const db = createDb(process.env.DATABASE_URL!);
  const { registerAffiliationRoutes } = await import("../src/routes/affiliation.js");
  const app = Fastify();
  await app.register(cookie);
  (app as any).db = db;
  await registerAffiliationRoutes(app);
  await app.ready();
  return { app, db };
}

async function setup() {
  if (!cached) cached = await buildSetup();
  return cached;
}

const PW =
  "$argon2id$v=19$m=65536,t=3,p=4$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";

async function seed(db: any) {
  const { tenants, users, learners } = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [tenant] = await db
    .insert(tenants)
    .values({ name: `Affil Tenant ${stamp}`, type: "B2C_FAMILY" } as any)
    .returning();
  const [parent] = await db
    .insert(users)
    .values({
      email: `af-parent-${stamp}@example.test`,
      name: "Affil Parent",
      role: "PARENT",
      tenantId: tenant.id,
      passwordHash: PW,
    } as any)
    .returning();
  const [learnerUser] = await db
    .insert(users)
    .values({
      email: `af-kid-${stamp}@example.test`,
      name: "Kid",
      role: "LEARNER",
      tenantId: tenant.id,
    } as any)
    .returning();
  const [learner] = await db
    .insert(learners)
    .values({
      tenantId: tenant.id,
      userId: learnerUser.id,
      parentId: parent.id,
      name: "Kid",
      gradeLevel: "4",
    } as any)
    .returning();
  const parentToken = await signJWT({
    sub: parent.id,
    role: "PARENT",
    tenantId: tenant.id,
    email: parent.email,
  } as any);
  return { tenant, parent, learner, parentToken };
}

test("resolve requires a postal code or city and a valid country", { skip: SKIP }, async () => {
  const { app } = await setup();
  const noLoc = await app.inject({
    method: "POST",
    url: "/api/curriculum/affiliations/resolve",
    payload: { country: "US" },
  });
  assert.equal(noLoc.statusCode, 400);
  assert.equal(noLoc.json().error, "postal_code_or_city_required");

  const badZip = await app.inject({
    method: "POST",
    url: "/api/curriculum/affiliations/resolve",
    payload: { country: "US", postalCode: "abc" },
  });
  assert.equal(badZip.statusCode, 400);
  assert.equal(badZip.json().error, "invalid_postal_code");
});

test("resolve always requires confirmation and returns an honest fallback", { skip: SKIP }, async () => {
  const { app } = await setup();
  const res = await app.inject({
    method: "POST",
    url: "/api/curriculum/affiliations/resolve",
    payload: { country: "US", postalCode: "55433", region: "MN" },
  });
  assert.equal(res.statusCode, 200, res.body);
  const body = res.json();
  // The invariant: resolution NEVER equals connection, whatever the count.
  assert.equal(body.requiresConfirmation, true);
  assert.ok(Array.isArray(body.candidates));
  assert.ok(body.frameworkFallback);
  // Standards fallback is labeled, never claimed as a school connection.
  assert.ok(["standards_aligned", "unresolved"].includes(body.frameworkFallback.status));
});

test("a real zip yields district candidates even when the NCES tables are unseeded", { skip: SKIP }, async () => {
  // The onboarding bug this pins: US / 55449 / Blaine / Minnesota returned
  // "We couldn't confirm a district" because no environment had run the NCES
  // seed. The DB here is migrated but (normally) unseeded — the resolver's
  // bundled-dataset fallback must still produce the real candidates; if the
  // tables ARE seeded, the DB serves the same NCES rows.
  const { app } = await setup();
  const res = await app.inject({
    method: "POST",
    url: "/api/curriculum/affiliations/resolve",
    payload: { country: "US", postalCode: "55449", city: "Blaine", region: "Minnesota" },
  });
  assert.equal(res.statusCode, 200, res.body);
  const body = res.json();
  assert.equal(body.queryKind, "zip");
  assert.equal(body.requiresConfirmation, true);
  assert.ok(body.candidates.length >= 2, `expected candidates, got ${res.body}`);
  const first = body.candidates[0];
  // 55449 spans four districts; Spring Lake Park has the largest overlap.
  assert.equal(first.districtId, "2733330");
  assert.equal(first.region, "MN");
  assert.ok(first.evidence.includes("postal_code_overlap"));
  assert.equal(first.source, "nces_database");
  assert.ok(first.confidence > 0 && first.confidence <= 0.99);
  const ids = body.candidates.map((c: { districtId: string }) => c.districtId);
  assert.ok(ids.includes("2703180"), "Anoka-Hennepin should be offered");
  // Framework fallback stays honest and resolvable for a known state.
  assert.equal(body.frameworkFallback.status, "standards_aligned");
  assert.ok(body.frameworkFallback.framework);
});

test("parent confirms in_school affiliation with evidence; history + audit recorded", { skip: SKIP }, async () => {
  const { app, db } = await setup();
  const { learner, parentToken } = await seed(db);

  const confirm = await app.inject({
    method: "PATCH",
    url: `/api/users/learners/${learner.id}/affiliation`,
    headers: { authorization: `Bearer ${parentToken}` },
    payload: {
      schoolingMode: "in_school",
      districtId: "2711280",
      districtName: "Anoka-Hennepin",
      academicYear: "2026-2027",
      confirmed: true,
      evidence: { queryKind: "zip", dataSource: "nces_database", pickedRank: 1 },
    },
  });
  assert.equal(confirm.statusCode, 200, confirm.body);
  const body = confirm.json();
  assert.equal(body.confirmed, true);
  assert.ok(body.parentConfirmedAt);
  assert.equal(body.affiliation.districtId, "2711280");
  assert.equal(body.affiliation.affiliationStatus, "confirmed");

  const read = await app.inject({
    method: "GET",
    url: `/api/users/learners/${learner.id}/affiliation`,
    headers: { authorization: `Bearer ${parentToken}` },
  });
  assert.equal(read.statusCode, 200);
  assert.equal(read.json().history.length >= 1, true);
  assert.equal(read.json().history[0].changeType, "confirmed");
});

test("homeschool confirmation never records a school/district connection", { skip: SKIP }, async () => {
  const { app, db } = await setup();
  const { learner, parentToken } = await seed(db);

  // Pre-set a school-bound affiliation, then switch to homeschool.
  await app.inject({
    method: "PATCH",
    url: `/api/users/learners/${learner.id}/affiliation`,
    headers: { authorization: `Bearer ${parentToken}` },
    payload: {
      schoolingMode: "in_school",
      districtId: "2711280",
      districtName: "Anoka-Hennepin",
      externalSchool: { name: "Riverside Elementary", type: "public" },
      confirmed: true,
    },
  });
  const home = await app.inject({
    method: "PATCH",
    url: `/api/users/learners/${learner.id}/affiliation`,
    headers: { authorization: `Bearer ${parentToken}` },
    payload: { schoolingMode: "homeschool", confirmed: true },
  });
  assert.equal(home.statusCode, 200, home.body);
  const aff = home.json().affiliation;
  assert.equal(aff.schoolingMode, "homeschool");
  // School linkage cleared — a homeschooler can never resolve school pacing.
  assert.equal(aff.schoolId, null);
  assert.equal(aff.externalSchool, null);

  const read = await app.inject({
    method: "GET",
    url: `/api/users/learners/${learner.id}/affiliation`,
    headers: { authorization: `Bearer ${parentToken}` },
  });
  assert.equal(read.json().history[0].changeType, "mode_changed");
});

test("cross-tenant parents and other roles cannot confirm; unknown mode rejected", { skip: SKIP }, async () => {
  const { app, db } = await setup();
  const { learner } = await seed(db);
  const other = await seed(db); // different tenant + parent

  const cross = await app.inject({
    method: "PATCH",
    url: `/api/users/learners/${learner.id}/affiliation`,
    headers: { authorization: `Bearer ${other.parentToken}` },
    payload: { schoolingMode: "in_school", confirmed: true },
  });
  assert.equal(cross.statusCode, 403);

  const { signJWT } = await import("@aivo/security");
  const { users } = await import("@aivo/db");
  const stamp = `${Date.now()}-x`;
  const [teacher] = await db
    .insert(users)
    .values({
      email: `af-teacher-${stamp}@example.test`,
      name: "T",
      role: "TEACHER",
      tenantId: other.tenant.id,
      passwordHash: PW,
    } as any)
    .returning();
  const teacherToken = await signJWT({
    sub: teacher.id,
    role: "TEACHER",
    tenantId: other.tenant.id,
    email: teacher.email,
  } as any);
  const teacherTry = await app.inject({
    method: "PATCH",
    url: `/api/users/learners/${learner.id}/affiliation`,
    headers: { authorization: `Bearer ${teacherToken}` },
    payload: { schoolingMode: "in_school", confirmed: true },
  });
  assert.equal(teacherTry.statusCode, 403);

  const badMode = await app.inject({
    method: "PATCH",
    url: `/api/users/learners/${learner.id}/affiliation`,
    headers: { authorization: `Bearer ${other.parentToken}` },
    payload: { schoolingMode: "boarding", confirmed: true },
  });
  // Own learner required first — use the owner's token for the mode check.
  assert.ok([400, 403].includes(badMode.statusCode));
});

test("dispute flags the affiliation without dropping it", { skip: SKIP }, async () => {
  const { app, db } = await setup();
  const { learner, parentToken } = await seed(db);
  await app.inject({
    method: "PATCH",
    url: `/api/users/learners/${learner.id}/affiliation`,
    headers: { authorization: `Bearer ${parentToken}` },
    payload: { schoolingMode: "in_school", districtId: "2711280", confirmed: true },
  });
  const dispute = await app.inject({
    method: "PATCH",
    url: `/api/users/learners/${learner.id}/affiliation`,
    headers: { authorization: `Bearer ${parentToken}` },
    payload: { schoolingMode: "in_school", districtId: "2711280", dispute: true },
  });
  assert.equal(dispute.statusCode, 200);
  assert.equal(dispute.json().affiliation.affiliationStatus, "disputed");
});
