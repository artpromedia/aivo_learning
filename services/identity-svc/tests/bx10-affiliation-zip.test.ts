/**
 * BX10 phase 1 — affiliation confirm saves the ZIP and the canonical NCES
 * LEAID for EVERY schooling mode; the 0349 alias table + backfill.
 *
 * Pins:
 *   - PATCH with postalCode persists learners.zip_code and the ZIP's LEAID in
 *     in_school, hybrid, homeschool and not_in_school (D-30: homeschoolers
 *     follow their state's standards from their ZIP), with evidence;
 *   - a PO-box ZIP (77001) reaches the same LEAID through the crosswalk;
 *   - a ZIP spanning districts writes NO district until the family picks one
 *     of ITS candidates; a pick outside the ZIP is refused for home modes;
 *   - legacy ids are canonicalized on write (HISD → 4823640);
 *   - Idempotency-Key replays still replay, and a changed postalCode under a
 *     reused key is a new request;
 *   - the migration-seeded alias table equals the bundled artifact, and the
 *     0349 backfill rewrites alias ids to LEAIDs (learners + DISTRICT-scope
 *     assignments) and its down restores them exactly.
 *
 * DB-gated: skipped without DATABASE_URL (identity-svc's standard harness).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

const SKIP = !process.env.DATABASE_URL;

const HOUSTON_ISD = "4823640";
const ALIEF_ISD = "4807830";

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

async function seed(db: any, opts: { districtId?: string } = {}) {
  const { tenants, users, learners } = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [tenant] = await db
    .insert(tenants)
    .values({ name: `BX10 Tenant ${stamp}`, type: "B2C_FAMILY" } as any)
    .returning();
  const [parent] = await db
    .insert(users)
    .values({
      email: `bx10-parent-${stamp}@example.test`,
      name: "BX10 Parent",
      role: "PARENT",
      tenantId: tenant.id,
      passwordHash: PW,
    } as any)
    .returning();
  const [learnerUser] = await db
    .insert(users)
    .values({ email: `bx10-kid-${stamp}@example.test`, name: "Kid", role: "LEARNER", tenantId: tenant.id } as any)
    .returning();
  const [learner] = await db
    .insert(learners)
    .values({
      tenantId: tenant.id,
      userId: learnerUser.id,
      parentId: parent.id,
      name: "Kid",
      gradeLevel: "4",
      ...(opts.districtId ? { districtId: opts.districtId } : {}),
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

async function learnerRow(db: any, id: string) {
  const { learners } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [row] = await db.select().from(learners).where(eq(learners.id, id));
  return row;
}

async function historyCount(db: any, learnerId: string) {
  const { learnerAffiliationHistory } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const rows = await db
    .select()
    .from(learnerAffiliationHistory)
    .where(eq(learnerAffiliationHistory.learnerId, learnerId));
  return rows.length;
}

function patch(app: any, learnerId: string, token: string, payload: Record<string, unknown>, key?: string) {
  return app.inject({
    method: "PATCH",
    url: `/api/users/learners/${learnerId}/affiliation`,
    headers: { authorization: `Bearer ${token}`, ...(key ? { "idempotency-key": key } : {}) },
    payload,
  });
}

for (const mode of ["in_school", "hybrid", "homeschool", "not_in_school"] as const) {
  test(`${mode}: confirm saves the ZIP and its LEAID (77002 → Houston ISD)`, { skip: SKIP }, async () => {
    const { app, db } = await setup();
    const { learner, parentToken } = await seed(db);
    const res = await patch(app, learner.id, parentToken, {
      schoolingMode: mode,
      postalCode: "77002",
      confirmed: true,
    });
    assert.equal(res.statusCode, 200, res.body);
    const body = res.json();
    assert.equal(body.affiliation.zipCode, "77002");
    assert.equal(body.affiliation.districtId, HOUSTON_ISD);
    assert.equal(body.affiliation.districtName, "HOUSTON ISD");
    assert.equal(body.zipResolution.status, "single_candidate");

    const row = await learnerRow(db, learner.id);
    assert.equal(row.zipCode, "77002");
    assert.equal(row.districtId, HOUSTON_ISD);
    assert.equal(row.schoolingMode, mode);
    const ev = (row.affiliationEvidence as any).zipResolution;
    assert.equal(ev.postalCode, "77002");
    assert.equal(ev.status, "single_candidate");
    assert.equal(ev.districtId, HOUSTON_ISD);
    assert.equal(ev.districtIdSource, "zip_single_candidate");
    assert.equal(ev.dataSource, "nces_database");
    if (mode === "homeschool" || mode === "not_in_school") {
      // Jurisdiction context only — no school connection is recorded.
      assert.equal(row.schoolId, null);
      assert.equal(row.externalSchool, null);
    }
  });
}

test("homeschool: a PO-box ZIP (77001) reaches Houston ISD through the ZIP→ZCTA crosswalk", { skip: SKIP }, async () => {
  const { app, db } = await setup();
  const { learner, parentToken } = await seed(db);
  const res = await patch(app, learner.id, parentToken, {
    schoolingMode: "homeschool",
    postalCode: "77001",
    confirmed: true,
  });
  assert.equal(res.statusCode, 200, res.body);
  assert.equal(res.json().zipResolution.resolvedVia, "zip_zcta_crosswalk");
  assert.equal(res.json().zipResolution.zcta, "77002");
  const row = await learnerRow(db, learner.id);
  assert.equal(row.zipCode, "77001");
  assert.equal(row.districtId, HOUSTON_ISD);
  assert.equal((row.affiliationEvidence as any).zipResolution.resolvedVia, "zip_zcta_crosswalk");
});

test("homeschool: a split ZIP writes no district until the family picks one of its candidates", { skip: SKIP }, async () => {
  const { app, db } = await setup();
  const { learner, parentToken } = await seed(db);

  const noPick = await patch(app, learner.id, parentToken, {
    schoolingMode: "homeschool",
    postalCode: "77036",
    confirmed: true,
  });
  assert.equal(noPick.statusCode, 200, noPick.body);
  assert.equal(noPick.json().zipResolution.status, "multiple_candidates");
  assert.deepEqual(
    noPick.json().zipResolution.candidates.map((c: any) => c.districtId),
    [HOUSTON_ISD, ALIEF_ISD],
  );
  let row = await learnerRow(db, learner.id);
  assert.equal(row.zipCode, "77036");
  assert.equal(row.districtId, null, "never a guessed district");

  // A district outside the ZIP is refused for a home mode.
  const outside = await patch(app, learner.id, parentToken, {
    schoolingMode: "homeschool",
    postalCode: "77036",
    districtId: "2711280",
    confirmed: true,
  });
  assert.equal(outside.statusCode, 400, outside.body);
  assert.equal(outside.json().error, "district_not_in_postal_code");
  assert.equal(outside.json().candidates.length, 2);

  const pick = await patch(app, learner.id, parentToken, {
    schoolingMode: "homeschool",
    postalCode: "77036",
    districtId: ALIEF_ISD,
    confirmed: true,
  });
  assert.equal(pick.statusCode, 200, pick.body);
  row = await learnerRow(db, learner.id);
  assert.equal(row.districtId, ALIEF_ISD);
  assert.equal(row.districtName, "ALIEF ISD");
  assert.equal((row.affiliationEvidence as any).zipResolution.districtIdSource, "family_pick");
});

test("in_school: a legacy id (HISD) is stored as its canonical LEAID with provenance", { skip: SKIP }, async () => {
  const { app, db } = await setup();
  const { learner, parentToken } = await seed(db);
  const res = await patch(app, learner.id, parentToken, {
    schoolingMode: "in_school",
    districtId: "HISD",
    districtName: "Houston ISD",
    postalCode: "77036",
    confirmed: true,
  });
  assert.equal(res.statusCode, 200, res.body);
  const row = await learnerRow(db, learner.id);
  assert.equal(row.districtId, HOUSTON_ISD);
  assert.equal(row.zipCode, "77036");
  const ev = (row.affiliationEvidence as any).zipResolution;
  assert.deepEqual(ev.districtIdCanonicalizedFrom, { input: "HISD", kind: "legacy_static" });
  assert.equal(ev.districtIdSource, "explicit");
  assert.equal(ev.districtInPostalCode, true);
});

test("a malformed US postal code is a typed 400 and changes nothing", { skip: SKIP }, async () => {
  const { app, db } = await setup();
  const { learner, parentToken } = await seed(db);
  const res = await patch(app, learner.id, parentToken, {
    schoolingMode: "homeschool",
    postalCode: "77-0",
    confirmed: true,
  });
  assert.equal(res.statusCode, 400, res.body);
  assert.equal(res.json().error, "invalid_postal_code");
  const row = await learnerRow(db, learner.id);
  assert.equal(row.zipCode ?? null, null);
  assert.equal(row.schoolingMode ?? null, null);
});

test("Idempotency-Key replay still replays with postalCode; a changed ZIP under the key writes", { skip: SKIP }, async () => {
  const { app, db } = await setup();
  const { learner, parentToken } = await seed(db);
  const key = `bx10-${learner.id}`;
  const payload = { schoolingMode: "homeschool", postalCode: "77002", confirmed: true };

  const first = await patch(app, learner.id, parentToken, payload, key);
  assert.equal(first.statusCode, 200, first.body);
  assert.equal(await historyCount(db, learner.id), 1);

  const retry = await patch(app, learner.id, parentToken, { ...payload, classroomHint: "resent" }, key);
  assert.equal(retry.statusCode, 200, retry.body);
  assert.equal(retry.json().idempotent, true);
  assert.equal(retry.json().affiliation.zipCode, "77002");
  assert.equal(await historyCount(db, learner.id), 1, "no duplicate history row");

  // Same key, different ZIP: the fingerprint differs → a real new write.
  const moved = await patch(app, learner.id, parentToken, { ...payload, postalCode: "77036", districtId: ALIEF_ISD }, key);
  assert.equal(moved.statusCode, 200, moved.body);
  assert.notEqual(moved.json().idempotent, true);
  assert.equal(moved.json().affiliation.zipCode, "77036");
  assert.equal(moved.json().affiliation.districtId, ALIEF_ISD);
  assert.equal(await historyCount(db, learner.id), 2);

  // An identical body without a key is a snapshot no-op (zipCode is in the snapshot).
  const same = await patch(app, learner.id, parentToken, { ...payload, postalCode: "77036", districtId: ALIEF_ISD });
  assert.equal(same.json().idempotent, true);
  assert.equal(await historyCount(db, learner.id), 2);
});

test("the migration-seeded alias table equals the bundled artifact; DB canonicalization works", { skip: SKIP }, async () => {
  const { db } = await setup();
  const { districtIdAliases } = await import("@aivo/db");
  const { canonicalizeDistrictId } = await import("../src/services/district-id-aliases.js");
  const rows = await db.select().from(districtIdAliases);
  const require = createRequire(import.meta.url);
  const artifact = JSON.parse(
    readFileSync(join(dirname(require.resolve("@aivo/db/package.json")), "data", "nces", "district-id-aliases.json"), "utf8"),
  ) as { aliases: Array<{ alias: string; canonicalNcesId: string; kind: string; source: string }> };
  const norm = (r: any) => `${r.alias}|${r.canonicalNcesId}|${r.kind}|${r.source}`;
  assert.deepEqual(rows.map(norm).sort(), artifact.aliases.map(norm).sort());

  for (const id of ["HISD", "tx-houston-isd", HOUSTON_ISD]) {
    const c = await canonicalizeDistrictId(id, db);
    assert.equal(c?.canonicalNcesId, HOUSTON_ISD, id);
    assert.equal(c?.via, "db", id);
  }
});

test("0349 backfill rewrites alias ids to LEAIDs (learners + DISTRICT assignments); down restores", { skip: SKIP }, async () => {
  const { db } = await setup();
  const { sql } = await import("drizzle-orm");
  const { curriculumAssignments, curriculumVersions, curriculumSources } = await import("@aivo/db");
  const { learner, tenant, parent } = await seed(db, { districtId: "HISD" });
  const slugLearner = await seed(db, { districtId: "tx-houston-isd" });
  const untouched = await seed(db, { districtId: "2711280" });

  const require = createRequire(import.meta.url);
  const drizzleDir = join(dirname(require.resolve("@aivo/db/package.json")), "drizzle");
  const statements = (file: string) =>
    readFileSync(file, "utf8")
      .split(/-->\s*statement-breakpoint/)
      .map((s) => s.trim())
      .filter(Boolean);
  const backfill = statements(join(drizzleDir, "0349_bx10_district_id_aliases.sql")).filter((s) =>
    s.includes('WITH "changed"'),
  );
  const restore = statements(join(drizzleDir, "down", "0349_bx10_district_id_aliases.down.sql")).filter((s) =>
    s.includes('FROM "district_id_backfill_log"'),
  );
  assert.equal(backfill.length, 2);
  assert.equal(restore.length, 2);

  class Rollback extends Error {}
  try {
    await db.transaction(async (tx: any) => {
      // A DISTRICT-scope assignment published under the legacy id.
      const [source] = await tx
        .insert(curriculumSources)
        .values({
          tenantId: tenant.id,
          authorityType: "district",
          authorityName: "BX10 district source",
          sourceType: "official_publication",
          createdBy: parent.id,
        } as any)
        .returning();
      const [version] = await tx
        .insert(curriculumVersions)
        .values({ sourceId: source.id, tenantId: tenant.id, title: "BX10 math", subject: "math", createdBy: parent.id } as any)
        .returning();
      const [assignment] = await tx
        .insert(curriculumAssignments)
        .values({
          curriculumVersionId: version.id,
          tenantId: tenant.id,
          scopeType: "DISTRICT",
          scopeId: "HISD",
          subject: "math",
          effectiveFrom: "2026-08-01",
          assignedBy: parent.id,
        } as any)
        .returning();

      // A slug-scoped assignment whose canonical twin is already live for the
      // same (tenant, scope, subject, version, start): left as-is, because
      // curriculum_assignments_live_exact_uq would refuse the rewrite and
      // the twin already serves those learners.
      const twinBase = {
        curriculumVersionId: version.id,
        tenantId: tenant.id,
        scopeType: "DISTRICT",
        subject: "reading",
        effectiveFrom: "2026-08-01",
        assignedBy: parent.id,
      };
      const [slugScoped] = await tx
        .insert(curriculumAssignments)
        .values({ ...twinBase, scopeId: "tx-houston-isd" } as any)
        .returning();
      await tx.insert(curriculumAssignments).values({ ...twinBase, scopeId: HOUSTON_ISD } as any);

      for (const stmt of backfill) await tx.execute(sql.raw(stmt));
      const twinRead = await tx.execute(sql`SELECT scope_id FROM curriculum_assignments WHERE id = ${slugScoped.id}`);
      assert.equal(((twinRead as any).rows ?? twinRead)[0].scope_id, "tx-houston-isd");

      const read = async () => {
        const r = await tx.execute(sql`
          SELECT id::text AS id, district_id FROM learners
           WHERE id IN (${learner.id}, ${slugLearner.learner.id}, ${untouched.learner.id})`);
        const map = new Map<string, string>();
        for (const row of (r as any).rows ?? r) map.set(row.id, row.district_id);
        const a = await tx.execute(sql`SELECT scope_id FROM curriculum_assignments WHERE id = ${assignment.id}`);
        return { map, scope: ((a as any).rows ?? a)[0].scope_id as string };
      };
      let state = await read();
      assert.equal(state.map.get(learner.id), HOUSTON_ISD);
      assert.equal(state.map.get(slugLearner.learner.id), HOUSTON_ISD);
      assert.equal(state.map.get(untouched.learner.id), "2711280");
      assert.equal(state.scope, HOUSTON_ISD, "published district curriculum keeps matching");

      const log = await tx.execute(sql`
        SELECT table_name, previous_value, alias_kind FROM district_id_backfill_log
         WHERE row_id IN (${learner.id}, ${slugLearner.learner.id}, ${assignment.id})
         ORDER BY table_name, previous_value`);
      assert.deepEqual(
        ((log as any).rows ?? log).map((r: any) => `${r.table_name}:${r.previous_value}:${r.alias_kind}`),
        [
          "curriculum_assignments:HISD:legacy_static",
          "learners:HISD:legacy_static",
          "learners:tx-houston-isd:catalogue_slug",
        ],
      );

      for (const stmt of restore) await tx.execute(sql.raw(stmt));
      state = await read();
      assert.equal(state.map.get(learner.id), "HISD");
      assert.equal(state.map.get(slugLearner.learner.id), "tx-houston-isd");
      assert.equal(state.scope, "HISD");
      throw new Rollback();
    });
  } catch (err) {
    if (!(err instanceof Rollback)) throw err;
  }
});
