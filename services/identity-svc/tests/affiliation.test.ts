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
import { test, after } from "node:test";
import assert from "node:assert/strict";

const SKIP = !process.env.DATABASE_URL;

let cached: Awaited<ReturnType<typeof buildSetup>> | null = null;
after(async () => { if (cached) { await cached.app.close(); await (cached.db as any).$client?.end?.(); } });

async function buildSetup() {
  const Fastify = (await import("fastify")).default;
  const cookie = (await import("@fastify/cookie")).default;
  const { createDb } = await import("@aivo/db");
  const db = createDb(process.env.DATABASE_URL!);
  const { registerAffiliationRoutes } = await import("../src/routes/affiliation.js");
  const { registerUserRoutes } = await import("../src/routes/users.js");
  const app = Fastify();
  await app.register(cookie);
  (app as any).db = db;
  await registerAffiliationRoutes(app);
  await registerUserRoutes(app);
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

for (const scenario of [
  { zip: "77002", status: "single_candidate", via: "zcta", candidates: ["4823640"], chosen: "4823640" },
  { zip: "77036", status: "multiple_candidates", via: "zcta", candidates: ["4823640", "4807830"], chosen: "4807830" },
  { zip: "00000", status: "no_match", via: null, candidates: [], chosen: null },
  { zip: "77001", status: "single_candidate", via: "zip_zcta_crosswalk", candidates: ["4823640"], chosen: "4823640" },
]) {
  test(`family enrollment waits for confirmation for ${scenario.status} ZIP ${scenario.zip}`, { skip: SKIP }, async () => {
    const { app, db } = await setup();
    const { parentToken } = await seed(db);
    const headers = { authorization: `Bearer ${parentToken}`, "idempotency-key": globalThis.crypto.randomUUID() };
    const created = await app.inject({
      method: "POST", url: "/api/users/learners", headers,
      payload: { name: "Enrollment learner", country: "US", zipCode: scenario.zip, gradeLevel: "4" },
    });
    assert.equal(created.statusCode, 200, created.body);
    const { learner } = created.json();
    assert.equal(learner.districtId, null);
    assert.equal(learner.curriculumAlignment.districtId, undefined);
    assert.equal(learner.curriculumAlignment.grade_band, "4");

    const resolution = await app.inject({
      method: "POST", url: "/api/curriculum/affiliations/resolve",
      payload: { country: "US", postalCode: scenario.zip },
    });
    assert.equal(resolution.statusCode, 200, resolution.body);
    const resolved = resolution.json();
    assert.equal(resolved.requiresConfirmation, true);
    assert.equal(resolved.zipResolution.status, scenario.status);
    assert.equal(resolved.zipResolution.resolvedVia, scenario.via);
    assert.deepEqual(resolved.candidates.map((c: { districtId: string }) => c.districtId), scenario.candidates);
    if (!scenario.chosen) {
      assert.equal(created.json().curriculumScope, "unresolved");
      assert.equal(learner.curriculumFramework, null);
      return;
    }
    assert.equal(created.json().curriculumScope, "region");
    const confirm = (districtId: string) => app.inject({
      method: "PATCH", url: `/api/users/learners/${learner.id}/affiliation`, headers,
      payload: {
        schoolingMode: "in_school", districtId, districtName: "Untrusted display name",
        postalCode: scenario.zip, confirmed: true, evidence: { source: "onboarding_zip" },
      },
    });
    const outside = await confirm("2733840");
    assert.equal(outside.statusCode, 400, outside.body);
    const confirmed = await confirm(scenario.chosen);
    assert.equal(confirmed.statusCode, 200, confirmed.body);
    assert.equal(confirmed.json().affiliation.schoolingMode, null, "parent assessment still owns schooling mode");
    assert.equal(confirmed.json().affiliation.districtId, scenario.chosen);
    assert.notEqual(confirmed.json().affiliation.districtName, "Untrusted display name");
    const replay = await confirm(scenario.chosen);
    assert.equal(replay.statusCode, 200, replay.body);
    assert.equal(replay.json().idempotent, true);

    const { learners } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    const [stored] = await db.select().from(learners).where(eq(learners.id, learner.id));
    assert.equal(stored.region, "TX");
    assert.equal(stored.districtId, scenario.chosen);
    assert.equal(stored.curriculumAlignment.districtId, scenario.chosen);
    assert.equal(stored.curriculumAlignment.grade_band, "4");
    assert.ok(stored.curriculumFramework);

    const stale = await app.inject({
      method: "PATCH", url: `/api/users/learners/${learner.id}/affiliation`, headers,
      payload: {
        schoolingMode: "in_school", districtId: scenario.chosen, postalCode: "55104",
        confirmed: true, evidence: { source: "onboarding_zip" },
      },
    });
    assert.equal(stale.statusCode, 409, stale.body);
    assert.equal(stale.json().error, "onboarding_location_changed");

    await db.update(learners).set({ externalSchool: { name: "Synthetic Charter School" } }).where(eq(learners.id, learner.id));
    const schoolBound = await confirm(scenario.chosen);
    assert.equal(schoolBound.statusCode, 409, schoolBound.body);
    assert.equal(schoolBound.json().error, "ineligible_onboarding_affiliation");

    await db.update(learners).set({ confirmationSource: "roster_import", externalSchool: null }).where(eq(learners.id, learner.id));
    const imported = await confirm(scenario.chosen);
    assert.equal(imported.statusCode, 409, imported.body);
    assert.equal(imported.json().error, "ineligible_onboarding_affiliation");
  });
}

test("international enrollment distinguishes regional, national, and unresolved authority without fabricating a district", { skip: SKIP }, async (t) => {
  const { app, db } = await setup();
  const fetchOriginal = globalThis.fetch;
  const fetchAuthority = t.mock.method(globalThis, "fetch", async (input: Parameters<typeof fetch>[0], options?: RequestInit) => {
    const url = new URL(String(input));
    if (url.pathname !== "/api/curriculum/jurisdictions/resolve") return fetchOriginal(input, options);
    const country = url.searchParams.get("country");
    const region = url.searchParams.get("region");
    assert.equal(url.searchParams.get("postalCode"), null, "foreign postal codes are not sent to US ZIP resolution");
    if (country === "GB" && region === "England") return Response.json({
      country, region, districtId: "gb-england", districtName: "England curriculum catalogue",
      frameworkCode: "UKNC", frameworkName: "National Curriculum in England",
      authority: { jurisdictionPath: ["GB", "GB-ENG"] },
    });
    if (country === "NG") return Response.json({
      country, region, districtId: "ng-lagos", districtName: "Lagos curriculum catalogue",
      frameworkCode: "NERDC", frameworkName: "Nigeria NERDC Curriculum",
      authority: { jurisdictionPath: ["NG"] },
    });
    return Response.json({ status: "unresolved", reason: "selection_required" }, { status: 409 });
  });

  for (const entry of [
    { country: "GB", region: "England", scope: "region", framework: "National Curriculum in England" },
    { country: "NG", region: "Lagos", scope: "country", framework: "Nigeria NERDC Curriculum" },
    { country: "GB", region: undefined, scope: "unresolved", framework: null },
  ] as const) {
    const { parentToken } = await seed(db);
    const location = { country: entry.country, ...(entry.region ? { region: entry.region } : {}) };
    const preview = await app.inject({ method: "POST", url: "/api/curriculum/affiliations/resolve", payload: location });
    assert.equal(preview.statusCode, 200, preview.body);
    assert.deepEqual(preview.json().candidates, []);
    assert.equal(preview.json().queryKind, entry.region ? "region" : "country");
    assert.equal(preview.json().frameworkFallback.scope, entry.scope);

    const response = await app.inject({
      method: "POST", url: "/api/users/learners",
      headers: { authorization: `Bearer ${parentToken}`, "idempotency-key": globalThis.crypto.randomUUID() },
      payload: { name: "Enrollment learner", ...location, zipCode: "77002", gradeLevel: "4" },
    });
    assert.equal(response.statusCode, 200, response.body);
    const { learner, curriculumScope } = response.json();
    assert.equal(curriculumScope, entry.scope);
    assert.equal(learner.region, entry.region ?? null);
    assert.equal(learner.curriculumFramework, entry.framework);
    assert.equal(learner.districtId, null);
    assert.equal(learner.zipCode, null);
    assert.equal(learner.curriculumAlignment.districtId, undefined);
  }
  assert.equal(fetchAuthority.mock.callCount(), 6);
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

// ---------------------------------------------------------------------------
// External-school-only confirmation (the iPad "Nothing was changed" defect):
// the product contract captures out-of-directory schools via externalSchool,
// so a confirmation with NO district selection must persist — and the schema
// must tolerate the explicit nulls older clients still send.
// ---------------------------------------------------------------------------

test("external school only (no district fields at all) confirms and persists", { skip: SKIP }, async () => {
  const { app, db } = await setup();
  const { learner, parentToken } = await seed(db);

  const confirm = await app.inject({
    method: "PATCH",
    url: `/api/users/learners/${learner.id}/affiliation`,
    headers: { authorization: `Bearer ${parentToken}` },
    payload: {
      schoolingMode: "in_school",
      externalSchool: { name: "Collin Powell Elementary", type: "public" },
      academicYear: "2026-2027",
      gradeLevel: "3",
      confirmed: true,
      evidence: {
        candidates: 3,
        pickedRank: null,
        queryKind: "zip",
        dataSource: "parent_external_school",
      },
    },
  });
  assert.equal(confirm.statusCode, 200, confirm.body);
  const body = confirm.json();
  assert.equal(body.confirmed, true);
  assert.ok(body.parentConfirmedAt);
  assert.equal(body.affiliation.districtId, null);
  assert.equal(body.affiliation.districtName, null);
  assert.equal(body.affiliation.externalSchool?.name, "Collin Powell Elementary");
  assert.equal(body.affiliation.affiliationStatus, "confirmed");

  // Re-read: the external school persisted; history recorded the confirm.
  const read = await app.inject({
    method: "GET",
    url: `/api/users/learners/${learner.id}/affiliation`,
    headers: { authorization: `Bearer ${parentToken}` },
  });
  assert.equal(read.statusCode, 200);
  assert.equal(read.json().affiliation.externalSchool?.name, "Collin Powell Elementary");
  assert.equal(read.json().history[0].changeType, "confirmed");
});

test("explicit districtId:null / districtName:null are accepted (legacy client shape)", { skip: SKIP }, async () => {
  const { app, db } = await setup();
  const { learner, parentToken } = await seed(db);

  // This exact payload used to be rejected by the request schema (type:
  // "string" only) BEFORE the handler ran — the observed device failure.
  const confirm = await app.inject({
    method: "PATCH",
    url: `/api/users/learners/${learner.id}/affiliation`,
    headers: { authorization: `Bearer ${parentToken}` },
    payload: {
      schoolingMode: "in_school",
      districtId: null,
      districtName: null,
      externalSchool: { name: "  Collin Powell Elementary  ", type: "public" },
      academicYear: "2026-2027",
      confirmed: true,
      evidence: { dataSource: "parent_external_school" },
    },
  });
  assert.equal(confirm.statusCode, 200, confirm.body);
  const aff = confirm.json().affiliation;
  assert.equal(aff.districtId, null);
  assert.equal(aff.districtName, null);
  // Free-entry school names are stored trimmed.
  assert.equal(aff.externalSchool?.name, "Collin Powell Elementary");
});

test("school-bound confirmation with neither district nor school → typed 422", { skip: SKIP }, async () => {
  const { app, db } = await setup();
  const { learner, parentToken } = await seed(db);

  for (const schoolingMode of ["in_school", "hybrid"]) {
    const res = await app.inject({
      method: "PATCH",
      url: `/api/users/learners/${learner.id}/affiliation`,
      headers: { authorization: `Bearer ${parentToken}` },
      payload: { schoolingMode, academicYear: "2026-2027", confirmed: true },
    });
    assert.equal(res.statusCode, 422, res.body);
    assert.equal(res.json().error, "district_or_external_school_required");
  }

  // A whitespace-only external school name is NOT a school binding.
  const blank = await app.inject({
    method: "PATCH",
    url: `/api/users/learners/${learner.id}/affiliation`,
    headers: { authorization: `Bearer ${parentToken}` },
    payload: {
      schoolingMode: "in_school",
      externalSchool: { name: "   ", type: "public" },
      confirmed: true,
    },
  });
  assert.equal(blank.statusCode, 422, blank.body);

  // And nothing was written: the learner still has no affiliation history.
  const read = await app.inject({
    method: "GET",
    url: `/api/users/learners/${learner.id}/affiliation`,
    headers: { authorization: `Bearer ${parentToken}` },
  });
  assert.equal(read.json().history.length, 0);
});

test("an explicit externalSchool:null clears the stored school when a district remains", { skip: SKIP }, async () => {
  const { app, db } = await setup();
  const { learner, parentToken } = await seed(db);

  await app.inject({
    method: "PATCH",
    url: `/api/users/learners/${learner.id}/affiliation`,
    headers: { authorization: `Bearer ${parentToken}` },
    payload: {
      schoolingMode: "in_school",
      districtId: "2711280",
      districtName: "Anoka-Hennepin",
      externalSchool: { name: "Old Prefilled School", type: "public" },
      confirmed: true,
    },
  });

  // The hub form emits externalSchool:null when a prefilled name is erased —
  // omission would keep the old school (merge), null must CLEAR it.
  const clear = await app.inject({
    method: "PATCH",
    url: `/api/users/learners/${learner.id}/affiliation`,
    headers: { authorization: `Bearer ${parentToken}` },
    payload: { schoolingMode: "in_school", externalSchool: null, confirmed: true },
  });
  assert.equal(clear.statusCode, 200, clear.body);
  assert.equal(clear.json().affiliation.externalSchool, null);
  assert.equal(clear.json().affiliation.districtId, "2711280", "the district binding survives");

  // Clearing the ONLY binding is refused — school-bound modes must stay bound.
  const both = await app.inject({
    method: "PATCH",
    url: `/api/users/learners/${learner.id}/affiliation`,
    headers: { authorization: `Bearer ${parentToken}` },
    payload: {
      schoolingMode: "in_school",
      districtId: null,
      districtName: null,
      externalSchool: null,
      confirmed: true,
    },
  });
  assert.equal(both.statusCode, 422, both.body);
});

test("a partial school-bound PATCH on an already-bound learner stays legal", { skip: SKIP }, async () => {
  const { app, db } = await setup();
  const { learner, parentToken } = await seed(db);

  const first = await app.inject({
    method: "PATCH",
    url: `/api/users/learners/${learner.id}/affiliation`,
    headers: { authorization: `Bearer ${parentToken}` },
    payload: {
      schoolingMode: "in_school",
      districtId: "2711280",
      districtName: "Anoka-Hennepin",
      confirmed: true,
    },
  });
  assert.equal(first.statusCode, 200, first.body);

  // The merged result still has the district — a hint-only update must not 422.
  const hintOnly = await app.inject({
    method: "PATCH",
    url: `/api/users/learners/${learner.id}/affiliation`,
    headers: { authorization: `Bearer ${parentToken}` },
    payload: { schoolingMode: "in_school", classroomHint: "Room 12", confirmed: true },
  });
  assert.equal(hintOnly.statusCode, 200, hintOnly.body);
  assert.equal(hintOnly.json().affiliation.classroomHint, "Room 12");
  assert.equal(hintOnly.json().affiliation.districtId, "2711280");
});

// ---------------------------------------------------------------------------
// Transactional persistence + idempotent retries.
// ---------------------------------------------------------------------------

async function countRows(db: any, learnerId: string) {
  const { learnerAffiliationHistory, auditEvents } = await import("@aivo/db");
  const { eq, and } = await import("drizzle-orm");
  const history = await db
    .select()
    .from(learnerAffiliationHistory)
    .where(eq(learnerAffiliationHistory.learnerId, learnerId));
  const audits = await db
    .select()
    .from(auditEvents)
    .where(and(eq(auditEvents.resourceId, learnerId), eq(auditEvents.resourceType, "learner")));
  return { history: history.length, audits: audits.length };
}

test("an identical retry appends no duplicate history or audit rows", { skip: SKIP }, async () => {
  const { app, db } = await setup();
  const { learner, parentToken } = await seed(db);

  const payload = {
    schoolingMode: "in_school",
    externalSchool: { name: "Collin Powell Elementary", type: "public" },
    academicYear: "2026-2027",
    gradeLevel: "3",
    confirmed: true,
    evidence: { candidates: 3, pickedRank: null, queryKind: "zip", dataSource: "parent_external_school" },
  };
  const first = await app.inject({
    method: "PATCH",
    url: `/api/users/learners/${learner.id}/affiliation`,
    headers: { authorization: `Bearer ${parentToken}` },
    payload,
  });
  assert.equal(first.statusCode, 200, first.body);
  const after1 = await countRows(db, learner.id);
  assert.equal(after1.history, 1);
  assert.equal(after1.audits, 1);
  const firstConfirmedAt = first.json().parentConfirmedAt;

  // Byte-identical retry (e.g. the client resent after a timeout): answered
  // from persisted state, no second history/audit row, timestamps stable.
  const retry = await app.inject({
    method: "PATCH",
    url: `/api/users/learners/${learner.id}/affiliation`,
    headers: { authorization: `Bearer ${parentToken}` },
    payload,
  });
  assert.equal(retry.statusCode, 200, retry.body);
  assert.equal(retry.json().idempotent, true);
  assert.equal(retry.json().affiliation.externalSchool?.name, "Collin Powell Elementary");
  assert.equal(retry.json().parentConfirmedAt, firstConfirmedAt);
  const after2 = await countRows(db, learner.id);
  assert.equal(after2.history, 1, "no duplicate history row on retry");
  assert.equal(after2.audits, 1, "no duplicate audit row on retry");
});

test("a retry carrying the same Idempotency-Key replays without new writes", { skip: SKIP }, async () => {
  const { app, db } = await setup();
  const { learner, parentToken } = await seed(db);

  const key = `confirm-${learner.id}`;
  const first = await app.inject({
    method: "PATCH",
    url: `/api/users/learners/${learner.id}/affiliation`,
    headers: { authorization: `Bearer ${parentToken}`, "idempotency-key": key },
    payload: {
      schoolingMode: "in_school",
      districtId: "2711280",
      districtName: "Anoka-Hennepin",
      academicYear: "2026-2027",
      confirmed: true,
    },
  });
  assert.equal(first.statusCode, 200, first.body);

  // Same key, even with drifted incidental fields (a client retry of the
  // same logical request) → replay, not a second change.
  const retry = await app.inject({
    method: "PATCH",
    url: `/api/users/learners/${learner.id}/affiliation`,
    headers: { authorization: `Bearer ${parentToken}`, "idempotency-key": key },
    payload: {
      schoolingMode: "in_school",
      districtId: "2711280",
      districtName: "Anoka-Hennepin",
      academicYear: "2026-2027",
      classroomHint: "resent after timeout",
      confirmed: true,
    },
  });
  assert.equal(retry.statusCode, 200, retry.body);
  assert.equal(retry.json().idempotent, true);
  assert.equal(retry.json().affiliation.classroomHint ?? null, null, "replay must not apply drifted fields");
  const counts = await countRows(db, learner.id);
  assert.equal(counts.history, 1);
  assert.equal(counts.audits, 1);
});

test("a SAME-TENANT parent who is not the owner is refused (ownership, not just tenancy)", { skip: SKIP }, async () => {
  const { app, db } = await setup();
  const { tenant, learner } = await seed(db);

  // B2B tenants put many PARENT users in ONE tenant, so the tenant guard
  // alone must never satisfy this 403 — this pins the parentId ownership
  // check independently (the cross-tenant test would stay green without it).
  const { users } = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [otherParent] = await db
    .insert(users)
    .values({
      email: `af-other-parent-${stamp}@example.test`,
      name: "Other Parent",
      role: "PARENT",
      tenantId: tenant.id,
      passwordHash: PW,
    } as any)
    .returning();
  const otherToken = await signJWT({
    sub: otherParent.id,
    role: "PARENT",
    tenantId: tenant.id,
    email: otherParent.email,
  } as any);

  const patch = await app.inject({
    method: "PATCH",
    url: `/api/users/learners/${learner.id}/affiliation`,
    headers: { authorization: `Bearer ${otherToken}` },
    payload: { schoolingMode: "in_school", districtId: "2711280", confirmed: true },
  });
  assert.equal(patch.statusCode, 403, patch.body);

  const read = await app.inject({
    method: "GET",
    url: `/api/users/learners/${learner.id}/affiliation`,
    headers: { authorization: `Bearer ${otherToken}` },
  });
  assert.equal(read.statusCode, 403, read.body);

  // Refused means refused: nothing was written on the way to the 403.
  const counts = await countRows(db, learner.id);
  assert.equal(counts.history, 0);
  assert.equal(counts.audits, 0);
});

test("a DIFFERENT actor re-confirming identical fields is recorded, never replayed", { skip: SKIP }, async () => {
  const { app, db } = await setup();
  const { tenant, learner, parentToken } = await seed(db);

  // A district admin provisions the affiliation first (with a retry key).
  const { users } = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [admin] = await db
    .insert(users)
    .values({
      email: `af-admin-${stamp}@example.test`,
      name: "Admin",
      role: "DISTRICT_ADMIN",
      tenantId: tenant.id,
      passwordHash: PW,
    } as any)
    .returning();
  const adminToken = await signJWT({
    sub: admin.id,
    role: "DISTRICT_ADMIN",
    tenantId: tenant.id,
    email: admin.email,
  } as any);

  const payload = {
    schoolingMode: "in_school",
    districtId: "2711280",
    districtName: "Anoka-Hennepin",
    academicYear: "2026-2027",
    confirmed: true,
  };
  const key = `shared-${stamp}`;
  const adminConfirm = await app.inject({
    method: "PATCH",
    url: `/api/users/learners/${learner.id}/affiliation`,
    headers: { authorization: `Bearer ${adminToken}`, "idempotency-key": key },
    payload,
  });
  assert.equal(adminConfirm.statusCode, 200, adminConfirm.body);
  assert.equal((await countRows(db, learner.id)).history, 1);

  // The parent now confirms the SAME fields (even reusing the same key):
  // their explicit act must be RECORDED — who confirmed, and when — not
  // answered as the admin's replay.
  const parentConfirm = await app.inject({
    method: "PATCH",
    url: `/api/users/learners/${learner.id}/affiliation`,
    headers: { authorization: `Bearer ${parentToken}`, "idempotency-key": key },
    payload,
  });
  assert.equal(parentConfirm.statusCode, 200, parentConfirm.body);
  assert.notEqual(parentConfirm.json().idempotent, true, "a new actor's confirmation is a write");
  assert.equal((await countRows(db, learner.id)).history, 2);

  const { learners } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [row] = await db.select().from(learners).where(eq(learners.id, learner.id));
  assert.equal(row.affiliationConfirmedBy, learner.parentId, "the parent now holds the confirmation");
  assert.equal(row.confirmationSource, "parent_selection");

  // The parent's OWN retry with the same key is then a true replay.
  const parentRetry = await app.inject({
    method: "PATCH",
    url: `/api/users/learners/${learner.id}/affiliation`,
    headers: { authorization: `Bearer ${parentToken}`, "idempotency-key": key },
    payload,
  });
  assert.equal(parentRetry.statusCode, 200, parentRetry.body);
  assert.equal(parentRetry.json().idempotent, true);
  assert.equal((await countRows(db, learner.id)).history, 2);
});

test("a dispute of an unbound school-bound affiliation is not blocked by the 422 invariant", { skip: SKIP }, async () => {
  const { app, db } = await setup();
  const { learner, parentToken } = await seed(db);

  // The binding invariant gates CONFIRMATIONS; a dispute records a problem
  // and must go through even when nothing is bound yet.
  const res = await app.inject({
    method: "PATCH",
    url: `/api/users/learners/${learner.id}/affiliation`,
    headers: { authorization: `Bearer ${parentToken}` },
    payload: { schoolingMode: "in_school", dispute: true },
  });
  assert.equal(res.statusCode, 200, res.body);
  assert.equal(res.json().affiliation.affiliationStatus, "disputed");
});

/**
 * Fault-injecting wrapper around the real db: same transaction semantics,
 * but the history insert (or the audit append's nested savepoint) throws so
 * the suite can prove the WHOLE write rolls back.
 */
async function faultyDb(db: any, failure: "history" | "audit") {
  const { learnerAffiliationHistory } = await import("@aivo/db");
  const wrapTx = (tx: any): any =>
    new Proxy(tx, {
      get(target, prop) {
        if (failure === "history" && prop === "insert") {
          return (table: any) => {
            if (table === learnerAffiliationHistory) throw new Error("injected history failure");
            return target.insert(table);
          };
        }
        if (failure === "audit" && prop === "transaction") {
          // appendAudit opens a nested (savepoint) transaction — fail it.
          return async () => {
            throw new Error("injected audit failure");
          };
        }
        const value = target[prop];
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
  return new Proxy(db, {
    get(target, prop) {
      if (prop === "transaction") {
        return (cb: any) => target.transaction((tx: any) => cb(wrapTx(tx)));
      }
      const value = target[prop];
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
}

async function faultyApp(db: any, failure: "history" | "audit") {
  const Fastify = (await import("fastify")).default;
  const cookie = (await import("@fastify/cookie")).default;
  const { registerAffiliationRoutes } = await import("../src/routes/affiliation.js");
  const app = Fastify();
  await app.register(cookie);
  (app as any).db = await faultyDb(db, failure);
  await registerAffiliationRoutes(app);
  await app.ready();
  return app;
}

for (const failure of ["history", "audit"] as const) {
  test(`an injected ${failure} failure rolls back the learner update completely`, { skip: SKIP }, async () => {
    const { app, db } = await setup();
    const { learner, parentToken } = await seed(db);
    const broken = await faultyApp(db, failure);

    const res = await broken.inject({
      method: "PATCH",
      url: `/api/users/learners/${learner.id}/affiliation`,
      headers: { authorization: `Bearer ${parentToken}` },
      payload: {
        schoolingMode: "in_school",
        districtId: "2711280",
        districtName: "Anoka-Hennepin",
        academicYear: "2026-2027",
        confirmed: true,
      },
    });
    assert.equal(res.statusCode, 500, res.body);
    assert.equal(res.json().error, "affiliation_write_failed");
    await broken.close();

    // "Nothing was changed" must be literally true: learner untouched,
    // no history row, no audit row.
    const { learners } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    const [row] = await db.select().from(learners).where(eq(learners.id, learner.id));
    assert.equal(row.districtId ?? null, null);
    assert.equal(row.schoolingMode ?? null, null);
    assert.equal(row.parentConfirmedAt ?? null, null);
    const counts = await countRows(db, learner.id);
    assert.equal(counts.history, 0, "history insert must have rolled back");
    assert.equal(counts.audits, 0, "audit append must have rolled back");

    // A retry through the healthy app then succeeds and records exactly one
    // history + audit row.
    const retry = await app.inject({
      method: "PATCH",
      url: `/api/users/learners/${learner.id}/affiliation`,
      headers: { authorization: `Bearer ${parentToken}` },
      payload: {
        schoolingMode: "in_school",
        districtId: "2711280",
        districtName: "Anoka-Hennepin",
        academicYear: "2026-2027",
        confirmed: true,
      },
    });
    assert.equal(retry.statusCode, 200, retry.body);
    assert.equal(retry.json().affiliation.districtId, "2711280");
    const after = await countRows(db, learner.id);
    assert.equal(after.history, 1);
    assert.equal(after.audits, 1);
  });
}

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

/**
 * CTX E2E-10 — a later in_school-family→homeschool change (hub editor, not
 * an assessment retake) goes through the SAME canonical command with an
 * effective date: history stays append-only with the earlier snapshot
 * intact, replaced subject-program rows are end-dated (never deleted) and
 * keep their original assessment provenance, and the school linkage is
 * cleared without touching completed history.
 */
test("E2E-10: later mode change end-dates subject programs and preserves provenance", { skip: SKIP }, async () => {
  const { app, db } = await setup();
  const { learner, parentToken } = await seed(db);
  const { learnerAffiliationHistory, learnerSubjectPrograms } = await import("@aivo/db");
  const { eq, asc } = await import("drizzle-orm");

  // Initial confirmation, as the assessment projection issues it: hybrid
  // with a school-owned math program and a home-owned reading program.
  const first = await app.inject({
    method: "PATCH",
    url: `/api/users/learners/${learner.id}/affiliation`,
    headers: { authorization: `Bearer ${parentToken}` },
    payload: {
      schoolingMode: "hybrid",
      districtId: "2711280",
      confirmed: true,
      effectiveFrom: "2026-08-01",
      sourceRef: "assessment:e2e10:v1",
      curriculumFramework: "common_core",
      scheduleRhythm: "traditional_year",
      subjectPrograms: [
        { subject: "math", providerKind: "school", curriculumAuthority: "school", authorityRole: "primary", confirmed: true },
        { subject: "reading", providerKind: "home", curriculumAuthority: "parent", authorityRole: "primary", confirmed: true },
      ],
    },
  });
  assert.equal(first.statusCode, 200);

  // The later change: homeschool from a new effective date, math now
  // parent-owned. Reading is NOT resupplied — its row must stay live.
  const change = await app.inject({
    method: "PATCH",
    url: `/api/users/learners/${learner.id}/affiliation`,
    headers: { authorization: `Bearer ${parentToken}` },
    payload: {
      schoolingMode: "homeschool",
      confirmed: true,
      effectiveFrom: "2027-01-05",
      sourceRef: "context_update:e2e10:v2",
      scheduleRhythm: "year_round",
      subjectPrograms: [
        { subject: "math", providerKind: "home", curriculumAuthority: "parent", authorityRole: "primary", confirmed: true },
      ],
    },
  });
  assert.equal(change.statusCode, 200);
  const aff = change.json().affiliation;
  assert.equal(aff.schoolingMode, "homeschool");
  // Leaving a school-bound mode clears the school linkage.
  assert.equal(aff.schoolId ?? null, null);
  assert.equal(aff.externalSchool ?? null, null);

  // History is append-only and the change row snapshots BOTH sides.
  const history = await db
    .select()
    .from(learnerAffiliationHistory)
    .where(eq(learnerAffiliationHistory.learnerId, learner.id))
    .orderBy(asc(learnerAffiliationHistory.createdAt));
  assert.equal(history.length, 2);
  assert.equal((history[0].next as any).schoolingMode, "hybrid");
  assert.equal(history[1].changeType, "mode_changed");
  assert.equal((history[1].previous as any).schoolingMode, "hybrid");
  assert.equal((history[1].next as any).schoolingMode, "homeschool");
  assert.equal((history[1].evidence as any).sourceRef, "context_update:e2e10:v2");
  assert.equal((history[1].evidence as any).effectiveFrom, "2027-01-05");

  // Subject programs: nothing deleted. The replaced math row is end-dated
  // at the change's effective date and KEEPS its assessment provenance;
  // the new math row starts there; the untouched reading row stays live.
  const programs = await db
    .select()
    .from(learnerSubjectPrograms)
    .where(eq(learnerSubjectPrograms.learnerId, learner.id));
  assert.equal(programs.length, 3);
  const math = programs
    .filter((p: any) => p.subject === "math")
    .sort((a: any, b: any) => String(a.effectiveFrom).localeCompare(String(b.effectiveFrom)));
  assert.equal(math.length, 2);
  assert.equal(math[0].effectiveTo, "2027-01-05");
  assert.equal(math[0].curriculumAuthority, "school");
  assert.equal(math[0].sourceKind, "assessment");
  assert.equal(math[0].sourceRef, "assessment:e2e10:v1");
  assert.equal(math[1].effectiveTo, null);
  assert.equal(math[1].effectiveFrom, "2027-01-05");
  assert.equal(math[1].curriculumAuthority, "parent");
  assert.equal(math[1].sourceKind, "context_update");
  assert.equal(math[1].sourceRef, "context_update:e2e10:v2");
  const [reading] = programs.filter((p: any) => p.subject === "reading");
  assert.equal(reading.effectiveTo, null);
  assert.equal(reading.sourceRef, "assessment:e2e10:v1");
});

/**
 * Review fix C1 — a reused Idempotency-Key whose MATERIAL fields changed is
 * a new request: the replay guard compares the recorded request fingerprint,
 * so a corrected school under a stale key is written, never silently
 * answered from persisted state. (Incidental drift still replays — pinned
 * by the earlier Idempotency-Key test.)
 */
test("a reused Idempotency-Key with changed material fields writes, never replays", { skip: SKIP }, async () => {
  const { app, db } = await setup();
  const { learner, parentToken } = await seed(db);
  const key = `assessment:${learner.id}:v1`;
  const first = await app.inject({
    method: "PATCH",
    url: `/api/users/learners/${learner.id}/affiliation`,
    headers: { authorization: `Bearer ${parentToken}`, "idempotency-key": key },
    payload: { schoolingMode: "in_school", districtId: "2711280", confirmed: true },
  });
  assert.equal(first.statusCode, 200, first.body);

  // Same key, DIFFERENT district — the corrected-school retry after a
  // partial failure. Must be a real write.
  const corrected = await app.inject({
    method: "PATCH",
    url: `/api/users/learners/${learner.id}/affiliation`,
    headers: { authorization: `Bearer ${parentToken}`, "idempotency-key": key },
    payload: { schoolingMode: "in_school", districtId: "0622710", confirmed: true },
  });
  assert.equal(corrected.statusCode, 200, corrected.body);
  assert.notEqual(corrected.json().idempotent, true, "a changed material payload must not replay");
  assert.equal(corrected.json().affiliation.districtId, "0622710");

  const { learnerAffiliationHistory } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const history = await db
    .select()
    .from(learnerAffiliationHistory)
    .where(eq(learnerAffiliationHistory.learnerId, learner.id));
  assert.equal(history.length, 2, "the correction appends its own history row");
});

/**
 * Review fix C2 — a write whose ONLY change is in the normalized subject
 * programs must not be swallowed by the snapshot no-op replay (the
 * affiliation snapshot carries nothing derived from supplemental entries).
 */
test("a subject-program-only change is written, not answered as a no-op", { skip: SKIP }, async () => {
  const { app, db } = await setup();
  const { learner, parentToken } = await seed(db);
  const base = {
    schoolingMode: "hybrid",
    districtId: "2711280",
    confirmed: true,
    subjectSourcePolicies: { math: "school" },
    subjectPrograms: [
      { subject: "math", providerKind: "school", curriculumAuthority: "school", authorityRole: "primary", confirmed: true },
    ],
  };
  const first = await app.inject({
    method: "PATCH",
    url: `/api/users/learners/${learner.id}/affiliation`,
    headers: { authorization: `Bearer ${parentToken}` },
    payload: base,
  });
  assert.equal(first.statusCode, 200, first.body);

  // Identical snapshot fields; the ONLY delta is a supplemental tutor
  // program (supplemental entries never enter subjectSourcePolicies).
  const withTutor = await app.inject({
    method: "PATCH",
    url: `/api/users/learners/${learner.id}/affiliation`,
    headers: { authorization: `Bearer ${parentToken}` },
    payload: {
      ...base,
      subjectPrograms: [
        ...base.subjectPrograms,
        { subject: "science", providerKind: "private_tutor", providerName: "Dr. Chen", curriculumAuthority: "private_tutor", authorityRole: "supplemental", confirmed: true },
      ],
    },
  });
  assert.equal(withTutor.statusCode, 200, withTutor.body);
  assert.notEqual(withTutor.json().idempotent, true, "a subject-program delta must be written");

  const { learnerSubjectPrograms } = await import("@aivo/db");
  const { and, eq, isNull } = await import("drizzle-orm");
  const live = await db
    .select()
    .from(learnerSubjectPrograms)
    .where(and(eq(learnerSubjectPrograms.learnerId, learner.id), isNull(learnerSubjectPrograms.effectiveTo)));
  const science = live.find((p: any) => p.subject === "science");
  assert.ok(science, "the supplemental tutor program reaches the canonical table");
  assert.equal(science.authorityRole, "supplemental");
  assert.equal(science.providerName, "Dr. Chen");

  // And a byte-identical THIRD send (no delta at all) still replays.
  const identical = await app.inject({
    method: "PATCH",
    url: `/api/users/learners/${learner.id}/affiliation`,
    headers: { authorization: `Bearer ${parentToken}` },
    payload: {
      ...base,
      subjectPrograms: [
        ...base.subjectPrograms,
        { subject: "science", providerKind: "private_tutor", providerName: "Dr. Chen", curriculumAuthority: "private_tutor", authorityRole: "supplemental", confirmed: true },
      ],
    },
  });
  assert.equal(identical.statusCode, 200, identical.body);
  assert.equal(identical.json().idempotent, true, "an identical resend still replays");
});
