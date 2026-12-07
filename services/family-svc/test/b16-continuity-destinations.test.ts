/**
 * B16 — Parent Continuity: family-to-school linking and school change, real
 * Postgres (docs/backend-prek12-adaptive-2026-11-08/contracts-b16-continuity.md).
 *
 * Before this change the two kinds were unreachable: no destination-school
 * lookup existed, so a guardian could never obtain a destinationTenantId, and
 * the clients hard-blocked both kinds. These cases pin the new contract:
 *
 *   B16-1  lookup lists linkable (B2B_SCHOOL / B2B_DISTRICT, active) tenants
 *          only, excludes the learner's own tenant for family_to_school_link,
 *          matches on tenant OR school name, carries display fields only
 *          (never admin PII / enrolment counts), paginates (≤20) and validates
 *          the query (≥2 chars, escaped LIKE wildcards).
 *   B16-2  lookup authorization: own guardian / co-parent seat / platform
 *          reviewer 200; stranger parent 403; learner 403; foreign admin 404;
 *          unauthenticated 401; unknown learner 404.
 *   B16-3  school_change lookup flags the learner's current (district) tenant.
 *   B16-4  draft refuses a non-linkable destination (400) and staff outside
 *          the destination tenant (403 CROSS_TENANT_DENIED), both audited.
 *   B16-5  the drafted+previewed request is the invitation: visible to the
 *          destination tenant's admins only; a parent cannot self-approve as
 *          destination_admin; a foreign admin cannot decide (404); approve →
 *          authorized → commit creates the scoped link + the staff grant;
 *          identical decision replays are 200 `replayed`, conflicting ones 409.
 *   B16-6  decline is terminal (`cancelled`); later decisions are
 *          ILLEGAL_TRANSITION; the decline replays idempotently; audited.
 *   B16-7  school_change across districts is visible to the destination
 *          admin, never to the source district's admin inbox.
 *
 * Skipped without DATABASE_URL; FAILS under AIVO_REQUIRE_DB_CERTIFICATION=1
 * without one (dbSuiteSkip).
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { dbSuiteSkip } from "./helpers/db-gate.js";
import type { ContinuityTransport } from "../src/services/continuity/transport.js";

const SKIP = dbSuiteSkip();
const BASE = "/api/family/continuity";

let _shared: { app: any; db: any } | null = null;
let _teardown: (() => Promise<void>) | null = null;

async function bootstrap() {
  if (_shared) return _shared;
  const Fastify = (await import("fastify")).default;
  const { provisionTestDatabase } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  const { registerContinuityRoutes } = await import("../src/routes/continuity.js");
  await initKeys();
  const { db, teardown } = await provisionTestDatabase();
  const transport: ContinuityTransport = {
    async payerTransition() {
      return { ok: true, detail: { httpStatus: 200 } };
    },
    async updateAffiliation() {
      return { ok: false, status: "unavailable", reason: "stub: identity-svc affiliation path not configured" };
    },
    async routeReassessment() {
      return { ok: false, status: "unavailable", reason: "stub: recommendation-svc not configured" };
    },
  };
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerContinuityRoutes(app, { transport });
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
  _teardown = null;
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

interface Person {
  id: string;
  email: string;
  jwt: string;
}

interface World {
  /** A token unique to this world; every tenant / school name contains it so lookups are world-scoped. */
  token: string;
  familyTenantId: string;
  schoolTenantId: string;
  schoolTenantName: string;
  schoolId: string;
  districtTenantId: string;
  districtTenantName: string;
  districtSchoolIds: { middle: string; high: string };
  sponsorTenantId: string;
  suspendedTenantId: string;
  otherFamilyTenantId: string;
  platformTenantId: string;
  parent: Person;
  coParent: Person;
  stranger: Person;
  learnerUser: Person;
  schoolAdmin: Person;
  secondSchoolAdmin: Person;
  teacher: Person;
  deactivatedTeacher: Person;
  districtAdmin: Person;
  reviewer: Person;
  learner: { id: string; name: string };
  mkUser: (tenantId: string, role: string, name: string) => Promise<Person>;
}

/**
 * A family learner (B2C tenant) plus the directory the lookup must filter:
 * a linkable school tenant, a linkable district with two schools, a sponsor
 * tenant, a suspended school tenant and another family tenant — all named
 * with the same world token.
 */
async function seedWorld(db: any, opts: { coParentSeat?: boolean; learnerId?: string } = {}): Promise<World> {
  const { tenants, users, learners, learnerParents, schools } = await import("@aivo/db");
  const token = uniq("harbor").replace(/[^a-z0-9]/gi, "");
  const mkTenant = async (type: string, name: string, extra: Record<string, unknown> = {}) => {
    const [t] = await db.insert(tenants).values({ name, type, settings: {}, ...extra } as any).returning();
    return t.id as string;
  };
  const familyTenantId = await mkTenant("B2C_FAMILY", `Family ${token} home`);
  const otherFamilyTenantId = await mkTenant("B2C_FAMILY", `Family ${token} neighbours`);
  const schoolTenantName = `Academy ${token}`;
  const schoolTenantId = await mkTenant("B2B_SCHOOL", schoolTenantName, { settings: { curriculumFramework: "Common Core" } });
  const districtTenantName = `Unified ${token} District`;
  const districtTenantId = await mkTenant("B2B_DISTRICT", districtTenantName, { settings: { curriculumFramework: "Common Core" } });
  const sponsorTenantId = await mkTenant("B2B_NONPROFIT", `Foundation ${token}`);
  const suspendedTenantId = await mkTenant("B2B_SCHOOL", `Closed ${token} School`, { status: "suspended" });
  const platformTenantId = await mkTenant("B2B_DISTRICT", `Platform ${uniq("ops")}`);

  const mkUser = async (tenantId: string, role: string, name: string): Promise<Person> => {
    const [u] = await db
      .insert(users)
      .values({ tenantId, name, role, email: `${uniq(name)}@test.local`, emailVerified: true } as any)
      .returning();
    const jwt = await tokenFor({ sub: u.id, tenantId, role, email: u.email });
    return { id: u.id as string, email: u.email as string, jwt };
  };
  const parent = await mkUser(familyTenantId, "PARENT", "b16-parent");
  const coParent = await mkUser(familyTenantId, "PARENT", "b16-coparent");
  const stranger = await mkUser(familyTenantId, "PARENT", "b16-stranger");
  const learnerUserRow = await mkUser(familyTenantId, "LEARNER", "b16-kid");
  const schoolAdmin = await mkUser(schoolTenantId, "SCHOOL_ADMIN", "b16-school-admin");
  const secondSchoolAdmin = await mkUser(schoolTenantId, "DISTRICT_ADMIN", "b16-second-admin");
  const teacher = await mkUser(schoolTenantId, "TEACHER", "b16-teacher");
  const deactivatedTeacher = await mkUser(schoolTenantId, "TEACHER", "b16-gone-teacher");
  const { eq } = await import("drizzle-orm");
  await db.update(users).set({ deactivatedAt: new Date() }).where(eq(users.id, deactivatedTeacher.id));
  const districtAdmin = await mkUser(districtTenantId, "DISTRICT_ADMIN", "b16-district-admin");
  const reviewer = await mkUser(platformTenantId, "PLATFORM_ADMIN", "b16-reviewer");

  const name = uniq("Continuity Kid");
  const [learner] = await db
    .insert(learners)
    .values({
      id: opts.learnerId,
      tenantId: familyTenantId,
      userId: learnerUserRow.id,
      parentId: parent.id,
      name,
      dateOfBirth: "2015-04-05",
      curriculumFramework: "Common Core",
    } as any)
    .returning();
  const learnerUser = { ...learnerUserRow, jwt: await tokenFor({ sub: learnerUserRow.id, tenantId: familyTenantId, role: "LEARNER", learnerId: learner.id }) };
  await db.insert(learnerParents).values({
    tenantId: familyTenantId,
    learnerId: learner.id,
    userId: parent.id,
    isPrimary: true,
    source: "primary_parent",
    status: "ACTIVE",
    acceptedAt: new Date(),
  } as any);
  if (opts.coParentSeat) {
    await db.insert(learnerParents).values({
      tenantId: familyTenantId,
      learnerId: learner.id,
      userId: coParent.id,
      isPrimary: false,
      source: "family_invitation",
      status: "ACCEPTED",
      acceptedAt: new Date(),
      invitedBy: parent.id,
    } as any);
  }
  const [school] = await db
    .insert(schools)
    .values({ tenantId: schoolTenantId, name: `Academy ${token} Primary`, city: "Harborview", state: "WA", principalName: "Dr. Secret", principalEmail: "principal@secret.local", enrollmentCapacity: 420 } as any)
    .returning();
  const [middle] = await db
    .insert(schools)
    .values({ tenantId: districtTenantId, name: `Middle ${token}`, city: "Harborview", state: "WA" } as any)
    .returning();
  const [high] = await db
    .insert(schools)
    .values({ tenantId: districtTenantId, name: `High ${token}`, city: "Harborview", state: "WA" } as any)
    .returning();
  // A retired school must never be offered.
  await db.insert(schools).values({ tenantId: districtTenantId, name: `Retired ${token}`, status: "closed" } as any);
  return {
    token,
    familyTenantId,
    schoolTenantId,
    schoolTenantName,
    schoolId: school.id,
    districtTenantId,
    districtTenantName,
    districtSchoolIds: { middle: middle.id, high: high.id },
    sponsorTenantId,
    suspendedTenantId,
    otherFamilyTenantId,
    platformTenantId,
    parent,
    coParent,
    stranger,
    learnerUser,
    schoolAdmin,
    secondSchoolAdmin,
    teacher,
    deactivatedTeacher,
    districtAdmin,
    reviewer,
    learner: { id: learner.id, name },
    mkUser,
  };
}

function call(app: any, method: string, url: string, jwt: string | null, payload?: unknown) {
  return app.inject({
    method,
    url,
    headers: jwt ? { authorization: `Bearer ${jwt}` } : {},
    ...(payload !== undefined ? { payload } : {}),
  });
}

function lookup(app: any, jwt: string | null, params: Record<string, string>) {
  const qs = new URLSearchParams(params).toString();
  return call(app, "GET", `${BASE}/destinations?${qs}`, jwt);
}

async function draft(app: any, jwt: string, body: Record<string, unknown>, expect = 201) {
  const res = await call(app, "POST", `${BASE}/transitions`, jwt, body);
  assert.equal(res.statusCode, expect, res.body);
  return res.json();
}
async function preview(app: any, jwt: string, id: string, expectedVersion: number) {
  const res = await call(app, "POST", `${BASE}/transitions/${id}/preview`, jwt, { expectedVersion });
  assert.equal(res.statusCode, 200, res.body);
  return res.json();
}
function decideRaw(app: any, jwt: string, id: string, body: Record<string, unknown>) {
  return call(app, "POST", `${BASE}/transitions/${id}/decisions`, jwt, { verification: { method: "jwt" }, ...body });
}
async function decide(app: any, jwt: string, id: string, body: Record<string, unknown>, expect = 200) {
  const res = await decideRaw(app, jwt, id, body);
  assert.equal(res.statusCode, expect, res.body);
  return res.json();
}

// ───────────────────────────────────────────────────────────────────────────

function assertDestinationPrivacy(body: unknown) {
  assert.doesNotMatch(JSON.stringify(body), /Dr\. Secret|principal@secret/);
  function visit(value: unknown) {
    assert.notEqual(value, 420, "destination data must not expose the capacity");
    assert.notEqual(value, "420", "destination data must not expose a stringified capacity");
    if (Array.isArray(value)) {
      value.forEach(visit);
    } else if (value !== null && typeof value === "object") {
      for (const [key, field] of Object.entries(value)) {
        assert.doesNotMatch(key, /^enrollmentCapacity$/i);
        assert.doesNotMatch(key, /email/i);
        visit(field);
      }
    }
  }
  visit(body);
}

test("B16-1 privacy assertions allow UUID digits but reject nested capacity and contact leaks", () => {
  assertDestinationPrivacy({ learnerId: "00000420-0000-4000-8000-000000000001", schools: [], nextCursor: null });
  for (const leak of [
    { nested: [{ capacity: 420 }] },
    { nested: [{ capacity: "420" }] },
    { nested: [{ enrollmentCapacity: 1 }] },
    { nested: [{ email: "redacted" }] },
    { nested: [{ contactEmail: "redacted" }] },
    { nested: [{ contact: "Dr. Secret" }] },
    { nested: [{ contact: "principal@secret" }] },
  ]) assert.throws(() => assertDestinationPrivacy(leak));
});

test("B16-1 destination lookup lists linkable tenants only, display fields only, paginated and validated", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  // An id holding the digits 420 proves the capacity check tells id digits
  // from a leaked capacity of 420. The rest is random so the suite can run
  // again on the same database (a fixed id collided with the last run's row).
  const w = await seedWorld(db, { learnerId: `00000420-${randomUUID().slice(9)}` });

  const res = await lookup(app, w.parent.jwt, { learnerId: w.learner.id, q: w.token });
  assert.equal(res.statusCode, 200, res.body);
  const body = res.json();
  assert.equal(body.kind, "family_to_school_link");
  assert.equal(body.learnerId, w.learner.id);
  assert.match(body.learnerId, /420/);
  assert.equal(body.source.service, "family-svc");
  const ids = body.destinations.map((d: any) => d.tenantId);
  assert.ok(ids.includes(w.schoolTenantId), "the school tenant is linkable");
  assert.ok(ids.includes(w.districtTenantId), "the district tenant is linkable");
  assert.ok(!ids.includes(w.familyTenantId), "the learner's own family tenant is never a destination");
  assert.ok(!ids.includes(w.otherFamilyTenantId), "another family tenant is never a destination");
  assert.ok(!ids.includes(w.sponsorTenantId), "a sponsor tenant cannot receive a programme link");
  assert.ok(!ids.includes(w.suspendedTenantId), "a suspended tenant is not offered");
  assert.equal(body.destinations.length, 2);
  assert.equal(body.hasMore, false);
  assert.equal(body.nextCursor, null);

  const school = body.destinations.find((d: any) => d.tenantId === w.schoolTenantId);
  assert.deepEqual(Object.keys(school).sort(), ["current", "kind", "name", "schools", "tenantId"]);
  assert.equal(school.kind, "school");
  assert.equal(school.current, false);
  assert.equal(school.name, w.schoolTenantName);
  assert.equal(school.schools.length, 1);
  assert.deepEqual(Object.keys(school.schools[0]).sort(), ["city", "id", "name", "state"]);
  assert.equal(school.schools[0].id, w.schoolId);
  assert.equal(school.schools[0].city, "Harborview");
  assert.equal(school.schools[0].state, "WA");
  assertDestinationPrivacy(body);

  const district = body.destinations.find((d: any) => d.tenantId === w.districtTenantId);
  assert.equal(district.kind, "district");
  assert.deepEqual(district.schools.map((s: any) => s.id).sort(), [w.districtSchoolIds.high, w.districtSchoolIds.middle].sort());
  assert.ok(!district.schools.some((s: any) => s.name.startsWith("Retired")), "a closed school is not offered");

  // A school-name match returns its tenant with the matching school first.
  const bySchool = await lookup(app, w.parent.jwt, { learnerId: w.learner.id, q: `Middle ${w.token}` });
  assert.equal(bySchool.statusCode, 200, bySchool.body);
  assert.deepEqual(bySchool.json().destinations.map((d: any) => d.tenantId), [w.districtTenantId]);
  assert.deepEqual(bySchool.json().destinations[0].schools.map((s: any) => s.id), [w.districtSchoolIds.middle]);

  // Pagination: limit=1 pages through both tenants with an opaque cursor.
  const page1 = await lookup(app, w.parent.jwt, { learnerId: w.learner.id, q: w.token, limit: "1" });
  assert.equal(page1.statusCode, 200, page1.body);
  assert.equal(page1.json().destinations.length, 1);
  assert.equal(page1.json().hasMore, true);
  assert.equal(typeof page1.json().nextCursor, "string");
  const page2 = await lookup(app, w.parent.jwt, { learnerId: w.learner.id, q: w.token, limit: "1", cursor: page1.json().nextCursor });
  assert.equal(page2.statusCode, 200, page2.body);
  assert.equal(page2.json().destinations.length, 1);
  assert.equal(page2.json().hasMore, false);
  assert.notEqual(page1.json().destinations[0].tenantId, page2.json().destinations[0].tenantId);
  const badCursor = await lookup(app, w.parent.jwt, { learnerId: w.learner.id, q: w.token, cursor: "not-a-cursor" });
  assert.equal(badCursor.statusCode, 400, badCursor.body);
  assert.equal(badCursor.json().error.code, "VALIDATION_FAILED");

  // Query validation: too short, unsupported kind, oversized limit is clamped by the schema (400).
  const short = await lookup(app, w.parent.jwt, { learnerId: w.learner.id, q: "a" });
  assert.equal(short.statusCode, 400, short.body);
  assert.equal(short.json().error.code, "VALIDATION_FAILED");
  const spaces = await lookup(app, w.parent.jwt, { learnerId: w.learner.id, q: "   " });
  assert.equal(spaces.statusCode, 400, spaces.body);
  const badKind = await lookup(app, w.parent.jwt, { learnerId: w.learner.id, q: w.token, kind: "payer_change" });
  assert.equal(badKind.statusCode, 400, badKind.body);
  const bigLimit = await lookup(app, w.parent.jwt, { learnerId: w.learner.id, q: w.token, limit: "500" });
  assert.equal(bigLimit.statusCode, 200, bigLimit.body);
  assert.ok(bigLimit.json().destinations.length <= 20, "a page is never more than 20 tenants");

  // LIKE wildcards are literal: "%%" matches nothing instead of everything.
  const wildcard = await lookup(app, w.parent.jwt, { learnerId: w.learner.id, q: "%%" });
  assert.equal(wildcard.statusCode, 200, wildcard.body);
  assert.deepEqual(wildcard.json().destinations, []);
  const underscore = await lookup(app, w.parent.jwt, { learnerId: w.learner.id, q: `__${w.token}` });
  assert.equal(underscore.statusCode, 200, underscore.body);
  assert.deepEqual(underscore.json().destinations, []);
});

test("B16-2 destination lookup authorization: guardians and platform only; strangers 403; foreign callers 404", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { eq, and, sql } = await import("drizzle-orm");
  const { auditEvents } = await import("@aivo/db");
  const w = await seedWorld(db, { coParentSeat: true });
  const params = { learnerId: w.learner.id, q: w.token };

  assert.equal((await lookup(app, null, params)).statusCode, 401);
  const asParent = await lookup(app, w.parent.jwt, params);
  assert.equal(asParent.statusCode, 200, asParent.body);
  const asCoParent = await lookup(app, w.coParent.jwt, params);
  assert.equal(asCoParent.statusCode, 200, asCoParent.body);
  const asReviewer = await lookup(app, w.reviewer.jwt, params);
  assert.equal(asReviewer.statusCode, 200, asReviewer.body);

  const asStranger = await lookup(app, w.stranger.jwt, params);
  assert.equal(asStranger.statusCode, 403, asStranger.body);
  assert.equal(asStranger.json().error.code, "FORBIDDEN");
  const asLearner = await lookup(app, w.learnerUser.jwt, params);
  assert.equal(asLearner.statusCode, 403, asLearner.body);
  const asForeignAdmin = await lookup(app, w.districtAdmin.jwt, params);
  assert.equal(asForeignAdmin.statusCode, 404, asForeignAdmin.body);
  assert.equal(asForeignAdmin.json().error.code, "NOT_FOUND");
  const asSchoolAdmin = await lookup(app, w.schoolAdmin.jwt, params);
  assert.equal(asSchoolAdmin.statusCode, 404, asSchoolAdmin.body, "a destination admin never searches on a family's behalf");
  const unknownLearner = await lookup(app, w.parent.jwt, { learnerId: "00000000-0000-4000-8000-000000000000", q: w.token });
  assert.equal(unknownLearner.statusCode, 404, unknownLearner.body);
  const badLearner = await lookup(app, w.parent.jwt, { learnerId: "nope", q: w.token });
  assert.equal(badLearner.statusCode, 404, badLearner.body);

  const refusals = await db
    .select({ details: auditEvents.details })
    .from(auditEvents)
    .where(and(eq(auditEvents.eventType, "CONTINUITY_TRANSITION_REFUSED"), sql`${auditEvents.details}->>'learnerId' = ${w.learner.id}`));
  const surfaces = refusals.map((r: any) => r.details?.surface);
  assert.ok(surfaces.filter((s: unknown) => s === "destinations").length >= 3, `lookup refusals are audited: ${JSON.stringify(surfaces)}`);
});

test("B16-3 school_change lookup includes and flags the learner's current district tenant", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { learners, learnerParents } = await import("@aivo/db");
  const w = await seedWorld(db);
  // A learner enrolled directly in the district tenant, managed by a parent of that tenant.
  const districtParent = await w.mkUser(w.districtTenantId, "PARENT", "b16-district-parent");
  const districtKidUser = await w.mkUser(w.districtTenantId, "LEARNER", "b16-district-kid");
  const [kid] = await db
    .insert(learners)
    .values({ tenantId: w.districtTenantId, userId: districtKidUser.id, parentId: districtParent.id, name: uniq("District Kid"), dateOfBirth: "2014-02-02", schoolId: w.districtSchoolIds.middle } as any)
    .returning();
  await db.insert(learnerParents).values({ tenantId: w.districtTenantId, learnerId: kid.id, userId: districtParent.id, isPrimary: true, source: "primary_parent", status: "ACTIVE", acceptedAt: new Date() } as any);

  const change = await lookup(app, districtParent.jwt, { learnerId: kid.id, q: w.token, kind: "school_change" });
  assert.equal(change.statusCode, 200, change.body);
  const current = change.json().destinations.find((d: any) => d.tenantId === w.districtTenantId);
  assert.ok(current, "the current district is offered for a school change");
  assert.equal(current.current, true);
  assert.equal(current.schools.length, 2);
  const other = change.json().destinations.find((d: any) => d.tenantId === w.schoolTenantId);
  assert.equal(other.current, false);

  const link = await lookup(app, districtParent.jwt, { learnerId: kid.id, q: w.token, kind: "family_to_school_link" });
  assert.equal(link.statusCode, 200, link.body);
  assert.ok(!link.json().destinations.some((d: any) => d.tenantId === w.districtTenantId), "the current tenant is excluded for a new link");

  // The family parent of another tenant cannot look up on the district kid's behalf.
  const foreign = await lookup(app, w.parent.jwt, { learnerId: kid.id, q: w.token, kind: "school_change" });
  assert.equal(foreign.statusCode, 404, foreign.body);
});

test("B16-4 draft refuses a non-linkable destination and staff outside the destination tenant", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { eq, and, sql } = await import("drizzle-orm");
  const { auditEvents } = await import("@aivo/db");
  const w = await seedWorld(db);
  const base = { kind: "family_to_school_link", learnerId: w.learner.id, request: { scope: ["progress_summary"] } };

  const family = await call(app, "POST", `${BASE}/transitions`, w.parent.jwt, { ...base, idempotencyKey: uniq("fam"), destinationTenantId: w.otherFamilyTenantId });
  assert.equal(family.statusCode, 400, family.body);
  assert.equal(family.json().error.code, "VALIDATION_FAILED");
  assert.equal(family.json().error.fields[0].field, "destinationTenantId");
  const sponsor = await call(app, "POST", `${BASE}/transitions`, w.parent.jwt, { ...base, idempotencyKey: uniq("spon"), destinationTenantId: w.sponsorTenantId });
  assert.equal(sponsor.statusCode, 400, sponsor.body);
  const suspended = await call(app, "POST", `${BASE}/transitions`, w.parent.jwt, { ...base, idempotencyKey: uniq("susp"), destinationTenantId: w.suspendedTenantId });
  assert.equal(suspended.statusCode, 400, suspended.body);
  assert.match(suspended.json().error.message, /not active/);
  const changeToFamily = await call(app, "POST", `${BASE}/transitions`, w.parent.jwt, { kind: "school_change", learnerId: w.learner.id, idempotencyKey: uniq("chg"), destinationTenantId: w.otherFamilyTenantId, request: { scope: ["progress_summary"] } });
  assert.equal(changeToFamily.statusCode, 400, changeToFamily.body);

  // Staff: a user of another tenant and a deactivated destination teacher are both refused.
  const foreignStaff = await call(app, "POST", `${BASE}/transitions`, w.parent.jwt, {
    ...base,
    idempotencyKey: uniq("staff"),
    destinationTenantId: w.schoolTenantId,
    request: { scope: ["progress_summary"], staffUserIds: [w.teacher.id, w.districtAdmin.id] },
  });
  assert.equal(foreignStaff.statusCode, 403, foreignStaff.body);
  assert.equal(foreignStaff.json().error.code, "CROSS_TENANT_DENIED");
  assert.equal(foreignStaff.json().error.fields.length, 1);
  assert.match(foreignStaff.json().error.fields[0].message, new RegExp(w.districtAdmin.id));
  const goneStaff = await call(app, "POST", `${BASE}/transitions`, w.parent.jwt, {
    ...base,
    idempotencyKey: uniq("gone"),
    destinationTenantId: w.schoolTenantId,
    request: { scope: ["progress_summary"], staffUserIds: [w.deactivatedTeacher.id] },
  });
  assert.equal(goneStaff.statusCode, 403, goneStaff.body);
  assert.equal(goneStaff.json().error.code, "CROSS_TENANT_DENIED");

  const refusals = await db
    .select({ details: auditEvents.details })
    .from(auditEvents)
    .where(and(eq(auditEvents.eventType, "CONTINUITY_TRANSITION_REFUSED"), sql`${auditEvents.details}->>'learnerId' = ${w.learner.id}`));
  const codes = refusals.map((r: any) => r.details?.code);
  assert.ok(codes.includes("CROSS_TENANT_DENIED"), codes.join(","));
  assert.ok(codes.includes("VALIDATION_FAILED"), codes.join(","));

  // Nothing was drafted by any of this.
  const list = await call(app, "GET", `${BASE}/transitions?learnerId=${w.learner.id}`, w.parent.jwt);
  assert.equal(list.statusCode, 200, list.body);
  assert.deepEqual(list.json().transitions, []);
});

test("B16-5 invitation: destination admins only; no self-approval; approve → commit links + grants; idempotent replays", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { eq, and } = await import("drizzle-orm");
  const { learnerRecordLinks, learnerAccessGrants, auditEvents, notificationTasks } = await import("@aivo/db");
  const w = await seedWorld(db);

  // The guardian finds the destination through the lookup and drafts from it.
  const found = await lookup(app, w.parent.jwt, { learnerId: w.learner.id, q: w.schoolTenantName });
  assert.equal(found.statusCode, 200, found.body);
  const destination = found.json().destinations.find((d: any) => d.tenantId === w.schoolTenantId);
  assert.ok(destination);
  const d = await draft(app, w.parent.jwt, {
    idempotencyKey: uniq("invite"),
    kind: "family_to_school_link",
    learnerId: w.learner.id,
    destinationTenantId: destination.tenantId,
    destinationSchoolId: destination.schools[0].id,
    request: { scope: ["progress_summary", "mastery_estimates"], staffUserIds: [w.teacher.id] },
  });
  assert.equal(d.transition.status, "drafted");
  assert.deepEqual(d.transition.requiredDecisions.map((r: any) => r.party).sort(), ["destination_admin", "source_guardian"]);

  // Before the preview nothing is in any inbox; after it the destination admins see the invitation.
  const early = await call(app, "GET", `${BASE}/inbox`, w.schoolAdmin.jwt);
  assert.equal(early.statusCode, 200, early.body);
  assert.ok(!early.json().transitions.some((row: any) => row.transition.id === d.transition.id));
  const p = await preview(app, w.parent.jwt, d.transition.id, d.transition.version);
  assert.deepEqual(p.preview.willGrant, [{ userId: w.teacher.id, relationship: "district_teacher" }]);

  for (const admin of [w.schoolAdmin, w.secondSchoolAdmin]) {
    const inbox = await call(app, "GET", `${BASE}/inbox`, admin.jwt);
    assert.equal(inbox.statusCode, 200, inbox.body);
    const row = inbox.json().transitions.find((r: any) => r.transition.id === d.transition.id);
    assert.ok(row, "destination admin sees the invitation");
    assert.equal(row.pendingDecision.party, "destination_admin");
  }
  const foreignInbox = await call(app, "GET", `${BASE}/inbox`, w.districtAdmin.jwt);
  assert.equal(foreignInbox.statusCode, 200, foreignInbox.body);
  assert.deepEqual(foreignInbox.json().transitions, [], "another tenant's admin sees nothing");
  const tasks = await db.select().from(notificationTasks).where(eq(notificationTasks.learnerId, w.learner.id));
  assert.deepEqual(new Set(tasks.map((t: any) => t.audienceUserId)), new Set([w.schoolAdmin.id, w.secondSchoolAdmin.id]));
  assert.ok(tasks.every((t: any) => t.tenantId === w.schoolTenantId));

  // Nobody but a live admin of the destination tenant holds destination_admin.
  const selfApprove = await decideRaw(app, w.parent.jwt, d.transition.id, { expectedVersion: p.transition.version, party: "destination_admin", decision: "approve", previewVersion: p.previewVersion });
  assert.equal(selfApprove.statusCode, 403, selfApprove.body);
  assert.equal(selfApprove.json().error.code, "FORBIDDEN");
  const foreignApprove = await decideRaw(app, w.districtAdmin.jwt, d.transition.id, { expectedVersion: p.transition.version, party: "destination_admin", decision: "approve", previewVersion: p.previewVersion });
  assert.equal(foreignApprove.statusCode, 404, foreignApprove.body);
  const teacherApprove = await decideRaw(app, w.teacher.jwt, d.transition.id, { expectedVersion: p.transition.version, party: "destination_admin", decision: "approve", previewVersion: p.previewVersion });
  assert.equal(teacherApprove.statusCode, 403, teacherApprove.body);
  const adminAsGuardian = await decideRaw(app, w.schoolAdmin.jwt, d.transition.id, { expectedVersion: p.transition.version, party: "source_guardian", decision: "approve", previewVersion: p.previewVersion });
  assert.equal(adminAsGuardian.statusCode, 403, adminAsGuardian.body);

  // Guardian approves; an identical replay (even with the pre-decision version) is 200 replayed.
  const guardianBody = { expectedVersion: p.transition.version, party: "source_guardian", decision: "approve", previewVersion: p.previewVersion };
  const a1 = await decide(app, w.parent.jwt, d.transition.id, guardianBody);
  assert.equal(a1.transition.status, "awaiting_decisions");
  assert.equal(a1.replayed, false);
  const a1again = await decide(app, w.parent.jwt, d.transition.id, guardianBody);
  assert.equal(a1again.replayed, true);
  assert.equal(a1again.transition.status, "awaiting_decisions");
  assert.equal(a1again.transition.version, a1.transition.version);
  assert.equal(a1again.decisions.length, 1);
  // A conflicting replay by the same guardian is a typed conflict.
  const flip = await decideRaw(app, w.parent.jwt, d.transition.id, { ...guardianBody, expectedVersion: a1.transition.version, decision: "reject" });
  assert.equal(flip.statusCode, 409, flip.body);
  assert.equal(flip.json().error.code, "DECISION_ALREADY_RECORDED");

  // Destination admin approves → authorized; replays find the authorized row.
  const adminBody = { expectedVersion: a1.transition.version, party: "destination_admin", decision: "approve", previewVersion: p.previewVersion, note: "welcome" };
  const a2 = await decide(app, w.schoolAdmin.jwt, d.transition.id, adminBody);
  assert.equal(a2.transition.status, "authorized");
  const a2again = await decide(app, w.schoolAdmin.jwt, d.transition.id, adminBody);
  assert.equal(a2again.replayed, true);
  assert.equal(a2again.transition.status, "authorized");
  assert.equal(a2again.decisions.length, 2);
  // The second admin cannot add a decision: the party is already recorded.
  const other = await decideRaw(app, w.secondSchoolAdmin.jwt, d.transition.id, { ...adminBody, expectedVersion: a2.transition.version });
  assert.equal(other.statusCode, 409, other.body);
  assert.equal(other.json().error.code, "DECISION_ALREADY_RECORDED");
  const pendingNow = await call(app, "GET", `${BASE}/inbox`, w.schoolAdmin.jwt);
  assert.ok(!pendingNow.json().transitions.some((r: any) => r.transition.id === d.transition.id), "nothing pending once approved");

  // Commit by the approving admin creates the scoped link and the staff grant.
  const c = await call(app, "POST", `${BASE}/transitions/${d.transition.id}/commit`, w.schoolAdmin.jwt, { expectedVersion: a2.transition.version });
  assert.equal(c.statusCode, 202, c.body);
  assert.equal(c.json().transition.status, "committed");
  const links = await db.select().from(learnerRecordLinks).where(and(eq(learnerRecordLinks.learnerId, w.learner.id), eq(learnerRecordLinks.status, "active")));
  assert.equal(links.length, 1);
  assert.equal(links[0].linkedTenantId, w.schoolTenantId);
  assert.equal(links[0].linkedSchoolId, destination.schools[0].id);
  assert.deepEqual([...links[0].scope].sort(), ["mastery_estimates", "progress_summary"]);
  assert.equal(links[0].tenantId, w.familyTenantId, "custody stays with the family tenant");
  const grants = await db.select().from(learnerAccessGrants).where(and(eq(learnerAccessGrants.learnerId, w.learner.id), eq(learnerAccessGrants.userId, w.teacher.id)));
  assert.equal(grants.length, 1);
  assert.equal(grants[0].status, "ACCEPTED");
  assert.equal(grants[0].invitationSource, "district");
  assert.equal(grants[0].tenantId, w.schoolTenantId);
  assert.equal(grants[0].grantedBy, w.schoolAdmin.id, "the approving admin issues the grant");
  assert.equal(grants[0].relationship, "district_teacher");
  const receipts = c.json().receipts.map((r: any) => [r.effectKind, r.outcome]);
  assert.deepEqual(receipts.filter(([k]: string[]) => k === "record_link_created" || k === "access_grant_created").map(([, o]: string[]) => o), ["applied", "applied"]);
  assert.ok(receipts.some(([k, o]: string[]) => k === "affiliation_updated" && o === "not_compensable"), "external affiliation stays honestly unavailable");

  const audits = await db.select({ eventType: auditEvents.eventType, details: auditEvents.details }).from(auditEvents).where(eq(auditEvents.resourceId, d.transition.id));
  const names = audits.map((a: any) => a.eventType);
  for (const e of ["CONTINUITY_TRANSITION_DRAFTED", "CONTINUITY_TRANSITION_PREVIEWED", "CONTINUITY_TRANSITION_DECIDED", "CONTINUITY_TRANSITION_AUTHORIZED", "CONTINUITY_TRANSITION_COMMITTED"]) {
    assert.ok(names.includes(e), `audit ${e} missing: ${names.join(",")}`);
  }
  assert.equal(names.filter((n: string) => n === "CONTINUITY_TRANSITION_DECIDED").length, 2, "replays do not add decision audits");
  const decided = audits.filter((a: any) => a.eventType === "CONTINUITY_TRANSITION_DECIDED").map((a: any) => a.details.party).sort();
  assert.deepEqual(decided, ["destination_admin", "source_guardian"]);
});

test("B16-6 decline by the destination admin is terminal, idempotent and audited", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { eq, and } = await import("drizzle-orm");
  const { auditEvents, learnerRecordLinks } = await import("@aivo/db");
  const w = await seedWorld(db);
  const d = await draft(app, w.parent.jwt, {
    idempotencyKey: uniq("decline"),
    kind: "family_to_school_link",
    learnerId: w.learner.id,
    destinationTenantId: w.schoolTenantId,
    request: { scope: ["progress_summary"] },
  });
  const p = await preview(app, w.parent.jwt, d.transition.id, d.transition.version);
  const body = { expectedVersion: p.transition.version, party: "destination_admin", decision: "reject", previewVersion: p.previewVersion, note: "not enrolled here" };
  const r = await decide(app, w.schoolAdmin.jwt, d.transition.id, body);
  assert.equal(r.transition.status, "cancelled");
  assert.equal(r.transition.cancelReason, "rejected_by_destination_admin");
  const again = await decide(app, w.schoolAdmin.jwt, d.transition.id, body);
  assert.equal(again.replayed, true);
  assert.equal(again.transition.status, "cancelled");

  const late = await decideRaw(app, w.parent.jwt, d.transition.id, { expectedVersion: r.transition.version, party: "source_guardian", decision: "approve", previewVersion: p.previewVersion });
  assert.equal(late.statusCode, 409, late.body);
  assert.equal(late.json().error.code, "ILLEGAL_TRANSITION");
  const commit = await call(app, "POST", `${BASE}/transitions/${d.transition.id}/commit`, w.parent.jwt, { expectedVersion: r.transition.version });
  assert.equal(commit.statusCode, 409, commit.body);

  const pending = await call(app, "GET", `${BASE}/inbox`, w.schoolAdmin.jwt);
  assert.ok(!pending.json().transitions.some((row: any) => row.transition.id === d.transition.id));
  const history = await call(app, "GET", `${BASE}/inbox?status=cancelled`, w.schoolAdmin.jwt);
  assert.ok(history.json().transitions.some((row: any) => row.transition.id === d.transition.id && row.pendingDecision === null));

  const links = await db.select().from(learnerRecordLinks).where(eq(learnerRecordLinks.learnerId, w.learner.id));
  assert.equal(links.length, 0, "a declined request links nothing");
  const audits = await db.select({ eventType: auditEvents.eventType, details: auditEvents.details }).from(auditEvents).where(and(eq(auditEvents.resourceId, d.transition.id), eq(auditEvents.eventType, "CONTINUITY_TRANSITION_CANCELLED")));
  assert.equal(audits.length, 1);
  assert.equal(audits[0].details.reason, "rejected_by_destination_admin");
});

test("B16-7 school_change across districts reaches the destination admin inbox and never the source district's", { skip: SKIP }, async () => {
  const { app, db } = await bootstrap();
  const { learners, learnerParents } = await import("@aivo/db");
  const w = await seedWorld(db);
  const districtParent = await w.mkUser(w.districtTenantId, "PARENT", "b16-moving-parent");
  const kidUser = await w.mkUser(w.districtTenantId, "LEARNER", "b16-moving-kid");
  const [kid] = await db
    .insert(learners)
    .values({ tenantId: w.districtTenantId, userId: kidUser.id, parentId: districtParent.id, name: uniq("Moving Kid"), dateOfBirth: "2013-09-09", schoolId: w.districtSchoolIds.high, curriculumFramework: "Common Core" } as any)
    .returning();
  await db.insert(learnerParents).values({ tenantId: w.districtTenantId, learnerId: kid.id, userId: districtParent.id, isPrimary: true, source: "primary_parent", status: "ACTIVE", acceptedAt: new Date() } as any);

  const found = await lookup(app, districtParent.jwt, { learnerId: kid.id, q: w.schoolTenantName, kind: "school_change" });
  assert.equal(found.statusCode, 200, found.body);
  const dest = found.json().destinations.find((d: any) => d.tenantId === w.schoolTenantId);
  assert.ok(dest && dest.current === false);

  const d = await draft(app, districtParent.jwt, {
    idempotencyKey: uniq("move"),
    kind: "school_change",
    learnerId: kid.id,
    destinationTenantId: dest.tenantId,
    request: { toSchoolId: dest.schools[0].id, scope: ["progress_summary"] },
  });
  assert.equal(d.transition.destinationSchoolId, dest.schools[0].id);
  const p = await preview(app, districtParent.jwt, d.transition.id, d.transition.version);
  assert.deepEqual(p.preview.willLink, ["progress_summary"]);

  const destInbox = await call(app, "GET", `${BASE}/inbox?kind=school_change`, w.schoolAdmin.jwt);
  assert.equal(destInbox.statusCode, 200, destInbox.body);
  assert.ok(destInbox.json().transitions.some((row: any) => row.transition.id === d.transition.id), "destination admin sees the school change");
  const sourceInbox = await call(app, "GET", `${BASE}/inbox`, w.districtAdmin.jwt);
  assert.equal(sourceInbox.statusCode, 200, sourceInbox.body);
  assert.ok(!sourceInbox.json().transitions.some((row: any) => row.transition.id === d.transition.id), "the source district's inbox is not the destination's");
  // The source district admin is not a destination_admin party here (403, in scope).
  const sourceVote = await decideRaw(app, w.districtAdmin.jwt, d.transition.id, { expectedVersion: p.transition.version, party: "destination_admin", decision: "approve", previewVersion: p.previewVersion });
  assert.equal(sourceVote.statusCode, 403, sourceVote.body);

  // Same-tenant school change without a school id is a validation failure, with one it drafts.
  const sameNoSchool = await call(app, "POST", `${BASE}/transitions`, districtParent.jwt, { idempotencyKey: uniq("same"), kind: "school_change", learnerId: kid.id, destinationTenantId: w.districtTenantId, request: {} });
  assert.equal(sameNoSchool.statusCode, 400, sameNoSchool.body);
  const cancel = await call(app, "POST", `${BASE}/transitions/${d.transition.id}/cancel`, districtParent.jwt, { expectedVersion: p.transition.version, reason: "changed plans" });
  assert.equal(cancel.statusCode, 200, cancel.body);
  const same = await draft(app, districtParent.jwt, { idempotencyKey: uniq("same2"), kind: "school_change", learnerId: kid.id, destinationTenantId: w.districtTenantId, request: { toSchoolId: w.districtSchoolIds.middle } });
  assert.equal(same.transition.destinationSchoolId, w.districtSchoolIds.middle);
});
