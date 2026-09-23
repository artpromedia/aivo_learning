/**
 * Schema-drift resilience — code deployed AHEAD of the database's applied
 * migrations must not 500 every learner-scoped endpoint.
 *
 * Reproduces the 2026-07-29 production incident: the curriculum-alignment
 * release shipped a Drizzle `learners` schema containing the migration-0180
 * affiliation columns while the production database had only received a
 * journal backfill (never an actual `migrate`). Every bare `select()` of
 * `learners` mapped the new columns, so Postgres raised 42703 inside
 * verifyParentOwnership — before authorization even ran — and every family
 * surface (dashboard, mastery, detail, sessions, IEP, collaboration, team
 * entitlements) returned 500.
 *
 * The suite provisions its OWN database (so dropping columns cannot affect
 * the suites sharing DATABASE_URL), drops the 0180 learner columns to
 * recreate "DB behind code", and asserts:
 *   - verifyParentOwnership / verifyLearnerAccess resolve instead of throwing,
 *   - the parent still reads dashboard / mastery / detail (200),
 *   - a stranger is still denied (403 — errors must fail closed, not open).
 *
 * Skipped without DATABASE_URL (same opt-in pattern as the other DB-gated
 * suites).
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { dbSuiteSkip } from "./helpers/db-gate.js";

const SKIP = dbSuiteSkip();

// The learner columns added by drizzle/0180_curriculum_alignment_domain.sql.
const MIGRATION_0180_LEARNER_COLUMNS = [
  "affiliation_status",
  "parent_confirmed_at",
  "affiliation_confirmed_by",
  "confirmation_source",
  "affiliation_evidence",
  "external_school",
  "classroom_hint",
];

let _shared: { app: any; db: any } | null = null;
let _teardown: (() => Promise<void>) | null = null;

async function bootstrap() {
  if (_shared) return _shared;
  const Fastify = (await import("fastify")).default;
  const { createDb, provisionTestDatabase, closeDb } = await import("@aivo/db");
  const { sql } = await import("drizzle-orm");
  const { initKeys } = await import("@aivo/security");
  const { registerEngagementRoutes } = await import("../src/routes/engagement.js");
  const { registerReportsRecsRoutes } = await import("../src/routes/reports-recs.js");
  const { registerRecommendationRoutes } = await import("../src/routes/recommendations.js");
  await initKeys();

  // Dedicated database: DROP COLUMN in the shared DATABASE_URL database
  // would break the other suites running in parallel against it.
  const driftDbName = `family_drift_${process.pid}_${Date.now()}`;
  const admin = createDb(process.env.DATABASE_URL!);
  await admin.execute(sql.raw(`CREATE DATABASE "${driftDbName}"`));
  const driftUrl = new URL(process.env.DATABASE_URL!);
  driftUrl.pathname = `/${driftDbName}`;

  const { db, teardown } = await provisionTestDatabase(driftUrl.toString());

  // Simulate the production drift: the deployed Drizzle schema knows the
  // 0180 columns, the database does not.
  await db.execute(
    sql.raw(
      `ALTER TABLE learners ${MIGRATION_0180_LEARNER_COLUMNS.map((c) => `DROP COLUMN IF EXISTS "${c}"`).join(", ")}`,
    ),
  );

  const app = Fastify({ logger: false });
  (app as any).db = db;
  await registerEngagementRoutes(app);
  await registerReportsRecsRoutes(app);
  await registerRecommendationRoutes(app);
  await app.ready();

  _teardown = async () => {
    await app.close();
    await teardown();
    try {
      await admin.execute(sql.raw(`DROP DATABASE "${driftDbName}" WITH (FORCE)`));
    } catch {
      /* best-effort cleanup */
    }
    await closeDb(admin as any);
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

async function setupFamily(db: any) {
  const { tenants, users, learners } = await import("@aivo/db");
  const [t] = await db
    .insert(tenants)
    .values({ name: uniq("drift"), type: "B2C_FAMILY" } as any)
    .returning({ id: tenants.id });
  const mkUser = async (role: string, name: string) => {
    const [u] = await db
      .insert(users)
      .values({
        tenantId: t.id,
        name,
        role,
        email: `${uniq(name)}@test.local`,
        emailVerified: true,
      } as any)
      .returning({ id: users.id, email: users.email });
    return u as { id: string; email: string };
  };
  const parent = await mkUser("PARENT", "drift-parent");
  const stranger = await mkUser("PARENT", "drift-stranger");
  const learnerUser = await mkUser("LEARNER", "drift-kid");
  // Raw SQL: a drizzle insert emits EVERY mapped column (missing ones as
  // `default`), so it would itself trip over the dropped columns.
  const { sql } = await import("drizzle-orm");
  const inserted: any = await db.execute(
    sql`insert into learners (tenant_id, user_id, parent_id, name, grade_level)
        values (${t.id}, ${learnerUser.id}, ${parent.id}, ${"Drift Kid"}, ${"3"})
        returning id`,
  );
  const learner = { id: (inserted[0] ?? inserted.rows?.[0]).id as string };
  return { tenantId: t.id, parent, stranger, learner };
}

test(
  "auth helpers resolve (fail-closed, no throw) when learners is missing the 0180 columns",
  { skip: SKIP },
  async () => {
    const { db } = await bootstrap();
    const { verifyParentOwnership, verifyLearnerAccess } = await import("../src/auth.js");
    const { PROGRESS_READ } = await import("../src/lib/learner-read-access.js");
    const { tenantId, parent, stranger, learner } = await setupFamily(db);

    assert.equal(
      await verifyParentOwnership(db, tenantId, parent.id, learner.id),
      true,
      "parent-owner must still pass ownership when unrelated columns are missing",
    );
    assert.equal(
      await verifyParentOwnership(db, tenantId, stranger.id, learner.id),
      false,
      "non-owner must still be denied",
    );
    assert.equal(
      (await verifyLearnerAccess(db, { tenantId, sub: parent.id, role: "PARENT" }, learner.id, PROGRESS_READ)).allow,
      true,
      "verifyLearnerAccess must not escape a schema error as a throw",
    );
    assert.equal(
      (await verifyLearnerAccess(db, { tenantId, sub: stranger.id, role: "PARENT" }, learner.id, PROGRESS_READ)).allow,
      false,
      "verifyLearnerAccess stays fail-closed for strangers",
    );
  },
);

test(
  "learner-scoped reads return 200 for the parent and 403 for a stranger under drift",
  { skip: SKIP },
  async () => {
    const { app, db } = await bootstrap();
    const { tenantId, parent, stranger, learner } = await setupFamily(db);

    const parentToken = await tokenFor({ sub: parent.id, tenantId, role: "PARENT", email: parent.email });
    const strangerToken = await tokenFor({ sub: stranger.id, tenantId, role: "PARENT", email: stranger.email });

    for (const path of [
      `/api/family/learners/${learner.id}/dashboard`,
      `/api/family/learners/${learner.id}/mastery`,
      `/api/family/learners/${learner.id}/detail`,
      `/api/family/learners/${learner.id}/sessions`,
      // The recommendations read is the durable brain_recommendations route
      // (the synthesized /learners/:id/recommendations path was removed).
      `/api/family/recommendations/${learner.id}`,
    ]) {
      const ok = await app.inject({ method: "GET", url: path, headers: { authorization: `Bearer ${parentToken}` } });
      assert.equal(ok.statusCode, 200, `${path} must not 500 under additive schema drift (got ${ok.statusCode}: ${ok.body})`);

      const denied = await app.inject({ method: "GET", url: path, headers: { authorization: `Bearer ${strangerToken}` } });
      assert.equal(denied.statusCode, 403, `${path} must stay fail-closed for non-owners (got ${denied.statusCode})`);
    }

    const detail = await app.inject({
      method: "GET",
      url: `/api/family/learners/${learner.id}/detail`,
      headers: { authorization: `Bearer ${parentToken}` },
    });
    const body = detail.json();
    assert.equal(body.firstName, "Drift", "detail projection still returns the learner fields it uses");
    assert.equal(body.guardianIds?.[0], parent.id);
  },
);
