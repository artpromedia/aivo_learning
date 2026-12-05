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
 *   - a school-bound learner's ZIP never overwrites a stored district or a
 *     school binding (the district comes from the school attended);
 *   - Idempotency-Key replays still replay, and a changed postalCode under a
 *     reused key is a new request;
 *   - the migration-seeded alias table equals the bundled artifact, and the
 *     0349 backfill rewrites alias ids to LEAIDs (learners + DISTRICT-scope
 *     assignments + DISTRICT-scope calendars), promotes a learner's
 *     legacy_static id ONLY when the learner's own ZIP overlaps that LEA
 *     (otherwise withdraws the prefix guess), and its down restores exactly.
 *
 * DB-gated: skipped without DATABASE_URL (identity-svc's standard harness).
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

const SKIP = !process.env.DATABASE_URL;

const HOUSTON_ISD = "4823640";
const ALIEF_ISD = "4807830";

let cached: Awaited<ReturnType<typeof buildSetup>> | null = null;
after(async () => { if (cached) { await cached.app.close(); await (cached.db as any).$client?.end?.(); } });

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

async function seed(
  db: any,
  opts: {
    districtId?: string;
    districtName?: string;
    zipCode?: string;
    country?: string | null;
    externalSchool?: Record<string, unknown>;
  } = {},
) {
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
      country: opts.country ?? null,
      ...(opts.districtId ? { districtId: opts.districtId } : {}),
      ...(opts.districtName ? { districtName: opts.districtName } : {}),
      ...(opts.zipCode ? { zipCode: opts.zipCode } : {}),
      ...(opts.externalSchool ? { externalSchool: opts.externalSchool } : {}),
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

test("a null-country learner still resolves a five-digit US ZIP through NCES", { skip: SKIP }, async () => {
  const { app, db } = await setup();
  const { learner, parentToken } = await seed(db, { country: null });
  assert.equal(learner.country, null);

  const res = await patch(app, learner.id, parentToken, {
    schoolingMode: "homeschool",
    postalCode: "77002",
    confirmed: true,
  });
  assert.equal(res.statusCode, 200, res.body);
  assert.equal(res.json().zipResolution.status, "single_candidate");

  const row = await learnerRow(db, learner.id);
  assert.equal(row.zipCode, "77002");
  assert.equal((row.affiliationEvidence as any).zipResolution.dataSource, "nces_database");
});

test("a null-country learner keeps a non-US postal code typed without NCES lookup", { skip: SKIP }, async () => {
  const { app, db } = await setup();
  const { learner, parentToken } = await seed(db, { country: null });
  assert.equal(learner.country, null);

  const res = await patch(app, learner.id, parentToken, {
    schoolingMode: "homeschool",
    postalCode: "SW1A 1AA",
    confirmed: true,
  });
  assert.equal(res.statusCode, 200, res.body);
  assert.equal(res.json().affiliation.zipCode, "SW1A 1AA");
  assert.equal(res.json().zipResolution, undefined);

  const row = await learnerRow(db, learner.id);
  assert.equal(row.zipCode, "SW1A 1AA");
  assert.equal((row.affiliationEvidence as any).zipResolution, undefined);
});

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

test("in_school: a ZIP-only PATCH never overwrites the learner's stored district", { skip: SKIP }, async () => {
  const { app, db } = await setup();
  // The child attends an Alief ISD school; the family lives in a Houston ISD ZIP.
  const { learner, parentToken } = await seed(db, { districtId: ALIEF_ISD, districtName: "ALIEF ISD" });
  const res = await patch(app, learner.id, parentToken, {
    schoolingMode: "in_school",
    postalCode: "77002",
    confirmed: true,
  });
  assert.equal(res.statusCode, 200, res.body);
  const row = await learnerRow(db, learner.id);
  assert.equal(row.zipCode, "77002", "the ZIP is still saved");
  assert.equal(row.districtId, ALIEF_ISD, "the stored district is kept");
  assert.equal(row.districtName, "ALIEF ISD");
  const ev = (row.affiliationEvidence as any).zipResolution;
  assert.equal(ev.status, "single_candidate");
  assert.equal(ev.districtId, ALIEF_ISD);
  assert.equal(ev.districtIdSource, null);
  assert.equal(ev.zipDistrictNotApplied, "existing_district");
  assert.equal(ev.districtInPostalCode, false);
});

for (const mode of ["in_school", "hybrid"] as const) {
  test(`${mode}: a school binding (sent or stored) keeps the ZIP from setting the district`, { skip: SKIP }, async () => {
    const { app, db } = await setup();
    // Sent with the PATCH.
    const sent = await seed(db);
    const res = await patch(app, sent.learner.id, sent.parentToken, {
      schoolingMode: mode,
      postalCode: "77002",
      externalSchool: { name: "Transfer Charter Academy" },
      confirmed: true,
    });
    assert.equal(res.statusCode, 200, res.body);
    let row = await learnerRow(db, sent.learner.id);
    assert.equal(row.zipCode, "77002");
    assert.equal(row.districtId ?? null, null, "no district inferred from the home ZIP");
    assert.equal((row.affiliationEvidence as any).zipResolution.zipDistrictNotApplied, "school_binding");

    // Already stored on the learner.
    const stored = await seed(db, { externalSchool: { name: "Transfer Charter Academy" } });
    const res2 = await patch(app, stored.learner.id, stored.parentToken, {
      schoolingMode: mode,
      postalCode: "77002",
      confirmed: true,
    });
    assert.equal(res2.statusCode, 200, res2.body);
    row = await learnerRow(db, stored.learner.id);
    assert.equal(row.zipCode, "77002");
    assert.equal(row.districtId ?? null, null);
    assert.equal((row.affiliationEvidence as any).zipResolution.zipDistrictNotApplied, "school_binding");
  });
}

test("a malformed US postal code is a typed 400 and changes nothing", { skip: SKIP }, async () => {
  const { app, db } = await setup();
  const { learner, parentToken } = await seed(db, { country: "US" });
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

test("0349 backfill: aliases → LEAIDs (learners, DISTRICT assignments + calendars); prefix guesses only when the ZIP agrees; down restores", { skip: SKIP }, async () => {
  const { db } = await setup();
  const { sql } = await import("drizzle-orm");
  const { curriculumAssignments, curriculumVersions, curriculumSources, schoolCalendars } = await import("@aivo/db");
  // legacy_static ids were 3-digit-prefix guesses: promoted only when the
  // learner's own ZIP overlaps that LEA (directly or via the crosswalk).
  const { learner, tenant, parent } = await seed(db, { districtId: "HISD", zipCode: "77002" });
  const poBox = await seed(db, { districtId: "HISD", zipCode: "77001-0001" });
  // 55440 is a Minneapolis PO-box ZIP (no ZCTA, not in the crosswalk); the
  // old prefix map guessed SPPS-MN (Saint Paul) for it. Withdrawn.
  const wrongGuess = await seed(db, { districtId: "SPPS-MN", districtName: "St. Paul Public Schools", zipCode: "55440" });
  // 55101 is Saint Paul, guessed MPS-MN (Minneapolis). Withdrawn, never promoted.
  const swapped = await seed(db, { districtId: "MPS-MN", districtName: "Minneapolis Public Schools", zipCode: "55101" });
  const noZip = await seed(db, { districtId: "LAUSD", districtName: "Los Angeles Unified" });
  // Catalogue slugs were explicit picks: rewritten regardless of ZIP.
  const slugLearner = await seed(db, { districtId: "tx-houston-isd" });
  const untouched = await seed(db, { districtId: "2711280" });
  const ids = [learner, poBox.learner, wrongGuess.learner, swapped.learner, noZip.learner, slugLearner.learner, untouched.learner].map(
    (l) => l.id,
  );

  const require = createRequire(import.meta.url);
  const drizzleDir = join(dirname(require.resolve("@aivo/db/package.json")), "drizzle");
  const statements = (file: string) =>
    readFileSync(file, "utf8")
      .split(/-->\s*statement-breakpoint/)
      .map((s) => s.trim())
      .filter(Boolean);
  const backfill = statements(join(drizzleDir, "0349_bx10_district_id_aliases.sql")).filter((s) =>
    s.includes('INSERT INTO "district_id_backfill_log"'),
  );
  const restore = statements(join(drizzleDir, "down", "0349_bx10_district_id_aliases.down.sql")).filter((s) =>
    s.includes('FROM "district_id_backfill_log"'),
  );
  assert.equal(backfill.length, 4, "learners (rewrite), learners (withdraw guesses), assignments, calendars");
  assert.equal(restore.length, 4);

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
      // A DISTRICT-scope calendar published under the catalogue slug.
      const [calendar] = await tx
        .insert(schoolCalendars)
        .values({ tenantId: tenant.id, scopeType: "DISTRICT", scopeId: "tx-houston-isd", name: "BX10 HISD calendar" } as any)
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
          SELECT id::text AS id, district_id, district_name FROM learners
           WHERE id IN (${sql.join(ids.map((id) => sql`${id}`), sql`, `)})`);
        const map = new Map<string, { id: string | null; name: string | null }>();
        for (const row of (r as any).rows ?? r) map.set(row.id, { id: row.district_id, name: row.district_name });
        const a = await tx.execute(sql`SELECT scope_id FROM curriculum_assignments WHERE id = ${assignment.id}`);
        const c = await tx.execute(sql`SELECT scope_id FROM school_calendars WHERE id = ${calendar.id}`);
        return {
          map,
          scope: ((a as any).rows ?? a)[0].scope_id as string,
          calendarScope: ((c as any).rows ?? c)[0].scope_id as string,
        };
      };
      let state = await read();
      assert.equal(state.map.get(learner.id)?.id, HOUSTON_ISD, "HISD + ZIP 77002 (in Houston ISD) is promoted");
      assert.equal(state.map.get(poBox.learner.id)?.id, HOUSTON_ISD, "HISD + PO box 77001 → crosswalk → promoted");
      assert.deepEqual(state.map.get(wrongGuess.learner.id), { id: null, name: null }, "SPPS-MN guess for a Minneapolis ZIP withdrawn");
      assert.deepEqual(state.map.get(swapped.learner.id), { id: null, name: null }, "MPS-MN guess for a Saint Paul ZIP withdrawn");
      assert.deepEqual(state.map.get(noZip.learner.id), { id: null, name: null }, "a guess with no ZIP to verify it is withdrawn");
      assert.equal(state.map.get(slugLearner.learner.id)?.id, HOUSTON_ISD);
      assert.equal(state.map.get(untouched.learner.id)?.id, "2711280");
      assert.equal(state.scope, HOUSTON_ISD, "published district curriculum keeps matching");
      assert.equal(state.calendarScope, HOUSTON_ISD, "published district calendar keeps matching");

      const log = await tx.execute(sql`
        SELECT table_name, previous_value, alias_kind, outcome FROM district_id_backfill_log
         WHERE row_id IN (${sql.join([...ids, assignment.id, calendar.id].map((id) => sql`${id}`), sql`, `)})
         ORDER BY table_name, previous_value, outcome`);
      assert.deepEqual(
        ((log as any).rows ?? log).map((r: any) => `${r.table_name}:${r.previous_value}:${r.alias_kind}:${r.outcome}`),
        [
          "curriculum_assignments:HISD:legacy_static:rewritten",
          "learners:HISD:legacy_static:rewritten",
          "learners:HISD:legacy_static:rewritten",
          "learners:LAUSD:legacy_static:unverified_prefix_guess",
          "learners:MPS-MN:legacy_static:unverified_prefix_guess",
          "learners:SPPS-MN:legacy_static:unverified_prefix_guess",
          "learners:tx-houston-isd:catalogue_slug:rewritten",
          "school_calendars:tx-houston-isd:catalogue_slug:rewritten",
        ],
      );

      for (const stmt of restore) await tx.execute(sql.raw(stmt));
      state = await read();
      assert.equal(state.map.get(learner.id)?.id, "HISD");
      assert.equal(state.map.get(poBox.learner.id)?.id, "HISD");
      assert.deepEqual(state.map.get(wrongGuess.learner.id), { id: "SPPS-MN", name: "St. Paul Public Schools" });
      assert.deepEqual(state.map.get(swapped.learner.id), { id: "MPS-MN", name: "Minneapolis Public Schools" });
      assert.deepEqual(state.map.get(noZip.learner.id), { id: "LAUSD", name: "Los Angeles Unified" });
      assert.equal(state.map.get(slugLearner.learner.id)?.id, "tx-houston-isd");
      assert.equal(state.map.get(untouched.learner.id)?.id, "2711280");
      assert.equal(state.scope, "HISD");
      assert.equal(state.calendarScope, "tx-houston-isd");
      throw new Rollback();
    });
  } catch (err) {
    if (!(err instanceof Rollback)) throw err;
  }
});
