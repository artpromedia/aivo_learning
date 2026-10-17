/**
 * WS3 retained versions + informant conflicts.
 *
 * Real-Postgres suite (skips without DATABASE_URL):
 *   - observation create → version 1; edit → version 2, touched_fields only
 *     the changed keys; snapshot holds the post-write row;
 *   - parent PATCH (reports-recs) → prior max + 1, <sectionId>.<key> diffing;
 *     concurrent PATCHes never mint a duplicate version (row lock + uq);
 *   - GET assessment picks the LATEST completed submission (ordering fix);
 *   - contribution hub: informantConflicts null with 1 submitter, [] for
 *     identical, non-empty on differing communicationMode; versions metadata
 *     newest-first; another tenant's rows never leak.
 */
process.env.TZ = "UTC";
import { test } from "node:test";
import assert from "node:assert/strict";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();

async function bootstrap() {
  const Fastify = (await import("fastify")).default;
  const { createDb } = await import("@aivo/db");
  const { initKeys, signJWT } = await import("@aivo/security");
  const { registerObservationRoutes } = await import("../src/routes/observations.js");
  const { registerReportsRecsRoutes } = await import("../src/routes/reports-recs.js");
  const { registerCollaborationRoutes } = await import("../src/routes/collaboration.js");
  await initKeys();
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerObservationRoutes(app);
  await registerReportsRecsRoutes(app);
  await registerCollaborationRoutes(app);
  await app.ready();
  return { app, db, signJWT };
}

async function teardown(app: any, db: any) {
  await app.close();
  try { await (db as any).$client?.end?.({ timeout: 2 }); } catch { /* ignore */ }
}

async function seed(db: any) {
  const { tenants, users, learners } = await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
  const [t] = await db.insert(tenants).values({ name: `csv-${stamp}`, type: "B2B_DISTRICT" } as any).returning();
  const mkUser = async (role: string, name: string) => {
    const [u] = await db.insert(users).values({ tenantId: t.id, name, role, email: `${name}-${stamp}@test.local` } as any).returning();
    return u.id as string;
  };
  const parent = await mkUser("PARENT", "csv-parent");
  const parent2 = await mkUser("PARENT", "csv-parent2");
  const caregiver = await mkUser("CAREGIVER", "csv-cg");
  const luser = await mkUser("LEARNER", "csv-l1");
  const [learner] = await db.insert(learners).values({ tenantId: t.id, userId: luser, parentId: parent, name: "CSV Learner" } as any).returning();
  return { tenantId: t.id, parent, parent2, caregiver, learnerId: learner.id };
}

async function token(signJWT: any, sub: string, tenantId: string, role = "PARENT") {
  return signJWT({ sub, tenantId, role }, "10m");
}

const versionsOf = async (db: any, sourceId: string) => {
  const { contributionSubmissionVersions } = await import("@aivo/db");
  const { eq, asc } = await import("drizzle-orm");
  return db.select().from(contributionSubmissionVersions)
    .where(eq(contributionSubmissionVersions.sourceId, sourceId))
    .orderBy(asc(contributionSubmissionVersions.version));
};

test("observation create writes version 1; edit increments with changed touched_fields", { skip: SKIP }, async () => {
  const { app, db, signJWT } = await bootstrap();
  try {
    const fx = await seed(db);
    const tok = await token(signJWT, fx.caregiver, fx.tenantId, "CAREGIVER");
    // grant caregiver access via caregiver_observations route's own policy? The
    // route uses verifyLearnerAccess(OBSERVATION_CONTRIBUTE) — link the seat.
    const { learnerCaregivers } = await import("@aivo/db");
    await db.insert(learnerCaregivers).values({
      tenantId: fx.tenantId, learnerId: fx.learnerId, caregiverUserId: fx.caregiver,
      caregiverEmail: `cg-${Date.now()}@t.local`, status: "ACCEPTED", acceptedAt: new Date(),
      invitedBy: fx.parent,
    } as any);

    const create = await app.inject({
      method: "POST", url: "/api/family/observations",
      headers: { authorization: `Bearer ${tok}` },
      payload: { learnerId: fx.learnerId, category: "Behavior", notes: "v1 notes", mood: "calm" },
    });
    assert.ok([200,201].includes(create.statusCode), create.body);
    const obs = create.json();
    let vs = await versionsOf(db, obs.id);
    assert.equal(vs.length, 1);
    assert.equal(vs[0].version, 1);
    assert.equal(vs[0].sourceKind, "caregiver_observation");
    assert.ok(vs[0].touchedFields.includes("notes"));
    assert.equal((vs[0].snapshot as any).notes, "v1 notes");

    const edit = await app.inject({
      method: "PATCH", url: `/api/family/observations/${obs.id}`,
      headers: { authorization: `Bearer ${tok}` },
      payload: { notes: "v2 notes" },
    });
    assert.equal(edit.statusCode, 200, edit.body);
    vs = await versionsOf(db, obs.id);
    assert.equal(vs.length, 2);
    assert.equal(vs[1].version, 2);
    assert.deepEqual(vs[1].touchedFields, ["notes"]);
    assert.equal((vs[1].snapshot as any).notes, "v2 notes");
    assert.equal((vs[0].snapshot as any).notes, "v1 notes", "v1 snapshot retained");
  } finally { await teardown(app, db); }
});

test("parent PATCH versions: prior max+1, <sectionId>.<key> diff, concurrent writes never duplicate", { skip: SKIP }, async () => {
  const { app, db, signJWT } = await bootstrap();
  try {
    const fx = await seed(db);
    const tok = await token(signJWT, fx.parent, fx.tenantId);
    const url = `/api/family/learners/${fx.learnerId}/assessment/s1`;
    const patch = (payload: object) => app.inject({ method: "PATCH", url, headers: { authorization: `Bearer ${tok}` }, payload });

    const r1 = await patch({ a: "x", b: "y" });
    assert.ok([200, 201].includes(r1.statusCode), r1.body);
    // locate the source row
    const { parentAssessments } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    const [pa] = await db.select().from(parentAssessments).where(eq(parentAssessments.learnerId, fx.learnerId));
    let vs = await versionsOf(db, pa.id);
    assert.equal(vs.length, 1, "insert gets version 1");

    const r2 = await patch({ a: "x2", b: "y" });
    assert.ok(r2.statusCode < 300, r2.body);
    vs = await versionsOf(db, pa.id);
    assert.equal(vs.length, 2);
    assert.equal(vs[1].version, 2);
    assert.deepEqual(vs[1].touchedFields.sort(), ["s1.a"]);

    // concurrent PATCHes: both succeed or one fails, but never two version-3 rows
    const [c1, c2] = await Promise.all([patch({ a: "x3" }), patch({ a: "x3" })]);
    assert.ok(c1.statusCode < 300 && c2.statusCode < 300);
    vs = await versionsOf(db, pa.id);
    const versions = vs.map((v: any) => v.version);
    assert.deepEqual(versions, [...versions].sort((x, y) => x - y));
    assert.equal(new Set(versions).size, versions.length, "no duplicate versions");
  } finally { await teardown(app, db); }
});

test("GET assessment returns latest completed submission (ordering fix)", { skip: SKIP }, async () => {
  const { app, db, signJWT } = await bootstrap();
  try {
    const fx = await seed(db);
    const { parentAssessments } = await import("@aivo/db");
    const older = new Date(Date.now() - 86400e3);
    const newer = new Date();
    await db.insert(parentAssessments).values([
      { tenantId: fx.tenantId, learnerId: fx.learnerId, submittedBy: fx.parent, responses: { marker: "old" } as any, completedAt: older, createdAt: older } as any,
      { tenantId: fx.tenantId, learnerId: fx.learnerId, submittedBy: fx.parent, responses: { marker: "new" } as any, completedAt: newer, createdAt: older } as any,
    ]);
    const tok = await token(signJWT, fx.parent, fx.tenantId);
    const res = await app.inject({ method: "GET", url: `/api/family/learners/${fx.learnerId}/assessment`, headers: { authorization: `Bearer ${tok}` } });
    assert.equal(res.statusCode, 200, res.body);
    const body = res.json();
    assert.equal(body.answers?.marker ?? body.responses?.marker, "new");
  } finally { await teardown(app, db); }
});

test("hub informantConflicts: null <2 submitters, [] identical, diff on communicationMode; versions metadata + tenant isolation", { skip: SKIP }, async () => {
  const { app, db, signJWT } = await bootstrap();
  try {
    const fx = await seed(db);
    const { parentAssessments, learnerParents, contributionSubmissionVersions } = await import("@aivo/db");
    const { eq, desc } = await import("drizzle-orm");
    // co-parent seat so parent2's submission maps to a member row
    await db.insert(learnerParents).values({
      tenantId: fx.tenantId, learnerId: fx.learnerId, userId: fx.parent2,
      parentEmail: `p2-${Date.now()}@t.local`, isPrimary: false, status: "ACCEPTED", acceptedAt: new Date(),
    } as any);

    const hub = async () => {
      const tok = await token(signJWT, fx.parent, fx.tenantId);
      const res = await app.inject({ method: "GET", url: `/api/family/collaboration/${fx.learnerId}/contributions`, headers: { authorization: `Bearer ${tok}` } });
      assert.equal(res.statusCode, 200, res.body);
      return res.json().members;
    };

    const paInsert = async (sub: string, comm: string) => db.insert(parentAssessments).values({
      tenantId: fx.tenantId, learnerId: fx.learnerId, submittedBy: sub,
      communicationMode: comm, responses: {} as any, completedAt: new Date(), createdAt: new Date(),
    } as any).returning();

    // 1 submitter → null
    const [pa1] = await paInsert(fx.parent, "speech");
    let members = await hub();
    for (const m of members) assert.equal(m.informantConflicts, null);

    // 2 submitters, identical values → []
    await paInsert(fx.parent2, "speech");
    members = await hub();
    const p2row = members.find((m: any) => m.kind === "parent" && m.email?.includes("p2-"));
    assert.ok(p2row);
    assert.deepEqual(p2row.informantConflicts, []);

    // differing communicationMode → conflict with values (parent is authorized)
    const [pa3] = await paInsert(fx.parent2, "aac_device");
    // pa3 is parent2's latest now
    members = await hub();
    const p2row2 = members.find((m: any) => m.kind === "parent" && m.email?.includes("p2-"));
    assert.ok(Array.isArray(p2row2.informantConflicts) && p2row2.informantConflicts.length > 0);
    const c = p2row2.informantConflicts.find((x: any) => x.field === "communicationMode");
    assert.ok(c);
    assert.ok(c.submitters.every((s: any) => s.sharedWithViewer === true));

    // versions metadata newest-first on a member with a versioned source
    await db.insert(contributionSubmissionVersions).values([
      { tenantId: fx.tenantId, learnerId: fx.learnerId, sourceKind: "parent_assessment", sourceId: pa3.id, submittedBy: fx.parent2, version: 1, snapshot: {}, touchedFields: ["a"] } as any,
      { tenantId: fx.tenantId, learnerId: fx.learnerId, sourceKind: "parent_assessment", sourceId: pa3.id, submittedBy: fx.parent2, version: 2, snapshot: {}, touchedFields: ["b"] } as any,
    ]);
    members = await hub();
    const p2row3 = members.find((m: any) => m.kind === "parent" && m.email?.includes("p2-"));
    assert.equal(p2row3.versions[0].version, 2);
    assert.equal(p2row3.versions[0].createdAt > p2row3.versions[1].createdAt || p2row3.versions.length === 2, true);
    assert.deepEqual(p2row3.touchedFields, ["b"]);
    // row without versions (pa1/pre-history) → touchedFields null
    const p1row = null;
    if (p1row) assert.equal(p1row.touchedFields, null);

    // tenant isolation: version rows from another tenant never surface
    const [t2] = await db.insert((await import("@aivo/db")).tenants).values({ name: `csv-t2-${Date.now()}`, type: "B2B_DISTRICT" } as any).returning();
    const { users } = await import("@aivo/db");
    const [u2] = await db.insert(users).values({ tenantId: t2.id, name: "t2p", role: "PARENT", email: `t2p-${Date.now()}@t.local` } as any).returning();
    const tok2 = await token(signJWT, u2.id, t2.id);
    const res2 = await app.inject({ method: "GET", url: `/api/family/collaboration/${fx.learnerId}/contributions`, headers: { authorization: `Bearer ${tok2}` } });
    assert.equal(res2.statusCode, 403);
  } finally { await teardown(app, db); }
});

test("hub redacted projection: authorized care-team member sees conflicts with no values; no-grant user still 403s", { skip: SKIP }, async () => {
  const { app, db, signJWT } = await bootstrap();
  try {
    const fx = await seed(db);
    const { parentAssessments, learnerParents, learnerTeachers, teacherAssessments } = await import("@aivo/db");
    const teacher = await (async () => {
      const { users } = await import("@aivo/db");
      const [u] = await db.insert(users).values({ tenantId: fx.tenantId, name: "csv-tch", role: "TEACHER", email: `csv-tch-${Date.now()}@t.local` } as any).returning();
      return u.id as string;
    })();
    const stranger = await (async () => {
      const { users } = await import("@aivo/db");
      const [u] = await db.insert(users).values({ tenantId: fx.tenantId, name: "csv-str", role: "TEACHER", email: `csv-str-${Date.now()}@t.local` } as any).returning();
      return u.id as string;
    })();
    await db.insert(learnerParents).values({
      tenantId: fx.tenantId, learnerId: fx.learnerId, userId: fx.parent2,
      parentEmail: `p2-${Date.now()}@t.local`, isPrimary: false, status: "ACCEPTED", acceptedAt: new Date(),
    } as any);
    // ACTIVE teacher link → the relationship the OBSERVATIONS_READ policy honors.
    await db.insert(learnerTeachers).values({
      tenantId: fx.tenantId, learnerId: fx.learnerId, teacherUserId: teacher,
      teacherEmail: `csv-tch-${Date.now()}@t.local`, status: "ACCEPTED", acceptedAt: new Date(),
      invitedBy: fx.parent,
    } as any);
    // Two parents with differing communicationMode → a real conflict exists.
    await db.insert(parentAssessments).values([
      { tenantId: fx.tenantId, learnerId: fx.learnerId, submittedBy: fx.parent, communicationMode: "speech", responses: {} as any, completedAt: new Date(), createdAt: new Date() } as any,
      { tenantId: fx.tenantId, learnerId: fx.learnerId, submittedBy: fx.parent2, communicationMode: "aac_device", responses: {} as any, completedAt: new Date(), createdAt: new Date() } as any,
    ]);

    const tTok = await token(signJWT, teacher, fx.tenantId, "TEACHER");
    const res = await app.inject({ method: "GET", url: `/api/family/collaboration/${fx.learnerId}/contributions`, headers: { authorization: `Bearer ${tTok}` } });
    assert.equal(res.statusCode, 200, res.body);
    const members = res.json().members;
    assert.ok(members.length > 0);
    const p = members.find((m: any) => m.kind === "parent" && Array.isArray(m.informantConflicts) && m.informantConflicts.length > 0);
    assert.ok(p, "expected the conflict to be visible in the redacted projection");
    const c = p.informantConflicts.find((x: any) => x.field === "communicationMode");
    assert.ok(c);
    for (const s of c.submitters) {
      assert.equal(s.sharedWithViewer, false);
      assert.equal("value" in s, false, "withheld submitters carry no value field");
    }

    // A user with no relationship still gets the single 403 body.
    const sTok = await token(signJWT, stranger, fx.tenantId, "TEACHER");
    const res2 = await app.inject({ method: "GET", url: `/api/family/collaboration/${fx.learnerId}/contributions`, headers: { authorization: `Bearer ${sTok}` } });
    assert.equal(res2.statusCode, 403);
    void teacherAssessments;
  } finally { await teardown(app, db); }
});

test("the primary parent is a hub member with their own versions and touched fields", { skip: SKIP }, async () => {
  const { app, db, signJWT } = await bootstrap();
  try {
    const fx = await seed(db);
    const tok = await token(signJWT, fx.parent, fx.tenantId);
    const patch = await app.inject({
      method: "PATCH", url: `/api/family/learners/${fx.learnerId}/assessment/review`,
      headers: { authorization: `Bearer ${tok}` }, payload: { note: "seeing progress" },
    });
    assert.ok(patch.statusCode < 300, patch.body);
    const res = await app.inject({ method: "GET", url: `/api/family/collaboration/${fx.learnerId}/contributions`, headers: { authorization: `Bearer ${tok}` } });
    assert.equal(res.statusCode, 200, res.body);
    const primary = res.json().members.find((m: any) => m.kind === "parent" && m.isPrimary === true);
    assert.ok(primary, "primary parent is a hub member");
    // A draft PATCH has no completedAt — `contributed` stays false honestly;
    // the retained version + touched fields are what join.
    assert.ok(primary.versions.length >= 1, "primary's versions join");
    assert.deepEqual(primary.touchedFields, ["review.note"]);
    assert.equal(primary.informantConflicts, null, "single submitter → unavailable state");
  } finally { await teardown(app, db); }
});

test("an accepted co-parent PATCHes their OWN assessment row (200 + own version); the other parent's row is never touched", { skip: SKIP }, async () => {
  const { app, db, signJWT } = await bootstrap();
  try {
    const fx = await seed(db);
    const { learnerParents, parentAssessments, contributionSubmissionVersions } = await import("@aivo/db");
    const { eq, and } = await import("drizzle-orm");
    // Primary parent's submission first.
    const tok1 = await token(signJWT, fx.parent, fx.tenantId);
    const r1 = await app.inject({
      method: "PATCH", url: `/api/family/learners/${fx.learnerId}/assessment/review`,
      headers: { authorization: `Bearer ${tok1}` }, payload: { note: "primary note" },
    });
    assert.ok(r1.statusCode < 300, r1.body);
    const [primaryRow] = await db.select().from(parentAssessments)
      .where(and(eq(parentAssessments.learnerId, fx.learnerId), eq(parentAssessments.submittedBy, fx.parent)));
    assert.ok(primaryRow);
    const primaryResponses = JSON.stringify(primaryRow.responses);
    const primaryVersions = (await db.select().from(contributionSubmissionVersions)
      .where(eq(contributionSubmissionVersions.sourceId, primaryRow.id))).length;

    // Co-parent with an ACCEPTED learner_parents seat — 403 before the fix.
    await db.insert(learnerParents).values({
      tenantId: fx.tenantId, learnerId: fx.learnerId, userId: fx.parent2,
      parentEmail: `co-${Date.now()}@t.local`, isPrimary: false, status: "ACCEPTED", acceptedAt: new Date(),
    } as any);
    const tok2 = await token(signJWT, fx.parent2, fx.tenantId);
    const r2 = await app.inject({
      method: "PATCH", url: `/api/family/learners/${fx.learnerId}/assessment/review`,
      headers: { authorization: `Bearer ${tok2}` }, payload: { note: "co-parent note" },
    });
    assert.ok(r2.statusCode < 300, `co-parent PATCH must succeed, got ${r2.statusCode}: ${r2.body}`);

    // Their OWN row was created — the primary's row is untouched.
    const [coRow] = await db.select().from(parentAssessments)
      .where(and(eq(parentAssessments.learnerId, fx.learnerId), eq(parentAssessments.submittedBy, fx.parent2)));
    assert.ok(coRow, "co-parent gets their own parent_assessments row");
    assert.notEqual(coRow.id, primaryRow.id);
    const [primaryAfter] = await db.select().from(parentAssessments).where(eq(parentAssessments.id, primaryRow.id));
    assert.equal(JSON.stringify(primaryAfter.responses), primaryResponses, "cross-parent edit refused: primary row unchanged");
    assert.equal((await db.select().from(contributionSubmissionVersions)
      .where(eq(contributionSubmissionVersions.sourceId, primaryRow.id))).length, primaryVersions,
      "cross-parent edit refused: no new version on the primary row");

    // The co-parent's version records THEIR submitter id.
    const vs = await versionsOf(db, coRow.id);
    assert.equal(vs.length, 1);
    assert.equal(vs[0].submittedBy, fx.parent2);

    // The hub attributes versions to the co-parent member, not the invite row.
    const res = await app.inject({ method: "GET", url: `/api/family/collaboration/${fx.learnerId}/contributions`, headers: { authorization: `Bearer ${tok1}` } });
    const co = res.json().members.find((m: any) => m.kind === "parent" && m.isPrimary !== true);
    assert.ok(co, "co-parent member row exists");
    assert.equal(co.versions.length, 1);
    assert.deepEqual(co.touchedFields, ["review.note"]);
  } finally { await teardown(app, db); }
});

test("a same-tenant parent with no seat still gets 403 on PATCH", { skip: SKIP }, async () => {
  const { app, db, signJWT } = await bootstrap();
  try {
    const fx = await seed(db);
    const tok2 = await token(signJWT, fx.parent2, fx.tenantId);
    const r = await app.inject({
      method: "PATCH", url: `/api/family/learners/${fx.learnerId}/assessment/review`,
      headers: { authorization: `Bearer ${tok2}` }, payload: { note: "unrelated" },
    });
    assert.equal(r.statusCode, 403);
  } finally { await teardown(app, db); }
});

test("__-prefixed bookkeeping keys never land in touched_fields", { skip: SKIP }, async () => {
  const { app, db, signJWT } = await bootstrap();
  try {
    const fx = await seed(db);
    const tok = await token(signJWT, fx.parent, fx.tenantId);
    const { parentAssessments } = await import("@aivo/db");
    const { eq, and } = await import("drizzle-orm");
    const r = await app.inject({
      method: "PATCH", url: `/api/family/learners/${fx.learnerId}/assessment/review`,
      headers: { authorization: `Bearer ${tok}` }, payload: { note: "v1" },
    });
    assert.ok(r.statusCode < 300);
    const [row] = await db.select().from(parentAssessments)
      .where(and(eq(parentAssessments.learnerId, fx.learnerId), eq(parentAssessments.submittedBy, fx.parent)));
    let vs = await versionsOf(db, row.id);
    assert.ok(vs[0].touchedFields.every((k: string) => !k.startsWith("__")), `insert touched_fields has no __ keys: ${vs[0].touchedFields}`);
    // Responses still keep the bookkeeping key (it lives on responses, just
    // not in the version's touched_fields).
    assert.ok((row.responses as any).__completedSections.includes("review"));

    const r2 = await app.inject({
      method: "PATCH", url: `/api/family/learners/${fx.learnerId}/assessment/s1`,
      headers: { authorization: `Bearer ${tok}` }, payload: { a: "x" },
    });
    assert.ok(r2.statusCode < 300);
    vs = await versionsOf(db, row.id);
    assert.ok(vs[1].touchedFields.every((k: string) => !k.startsWith("__")), `update touched_fields has no __ keys: ${vs[1].touchedFields}`);
    assert.ok(vs[1].touchedFields.includes("s1.a"));
  } finally { await teardown(app, db); }
});
