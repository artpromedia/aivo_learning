/**
 * Reproducible ministry-scale district fixture (perf workstream).
 *
 * One tenant with:
 *   - 500 schools (log-ish size distribution: a few huge, a long tail)
 *   - 260,000 learners (2% unassigned; 5% created inside 30 days)
 *   - 350 SIS connections (schools rostered), 20 admin invites, branding
 *   - 12 pilot programs across schools
 *   - 365 days of district_mastery_daily trend
 *   - 600 activity rows (mixed allowlisted + internal actions)
 *   - 39,000 IEP profiles, 26,000 active IEP goals, 8,000 active caseload
 *     assignments, 6,000 active interventions
 *   - 16 declared compliance controls with accepted evidence
 *
 * Deterministic: fixed name/marker; re-running purges + reseeds the same
 * tenant. Bulk data is generated INSIDE Postgres (generate_series), so the
 * seed takes seconds, not hours.
 *
 * Usage: DATABASE_URL=... npx tsx scripts/perf/seed-district-scale.mts
 */
import { createDb, closeDb } from "@aivo/db";
import { sql } from "drizzle-orm";

/**
 * Tenant-name PREFIX: each run creates a FRESH tenant (prefix + timestamp)
 * instead of purging the previous one — deleting 260k learners fans out
 * foreign-key checks across dozens of referencing tables and takes far
 * longer than seeding. Old perf tenants are inert for per-tenant
 * benchmarks; drop the whole perf database when disk matters.
 */
export const PERF_TENANT_PREFIX = "PERF Ministry District";

async function main() {
  const db = createDb(process.env.DATABASE_URL!);
  const started = Date.now();
  try {
    const created: any = await db.execute(sql`
      INSERT INTO tenants (name, type, seat_limit)
      VALUES (${PERF_TENANT_PREFIX + " " + new Date().toISOString()}, 'B2B_DISTRICT', 300000)
      RETURNING id`);
    const tenantId: string = (created.rows ?? created)[0].id;
    console.log(`[seed] created perf tenant ${tenantId}`);

    // Two FK-satisfying user rows reused by every learner (users.email has
    // no unique constraint, so upsert manually).
    const findUser = async (email: string, role: string): Promise<string> => {
      const found: any = await db.execute(
        sql`SELECT id FROM users WHERE email = ${email} AND tenant_id = ${tenantId} LIMIT 1`,
      );
      const row = (found.rows ?? found)[0];
      if (row) return row.id;
      const created: any = await db.execute(sql`
        INSERT INTO users (tenant_id, name, role, email)
        VALUES (${tenantId}, ${"Perf " + role}, ${role}, ${email}) RETURNING id`);
      return (created.rows ?? created)[0].id;
    };
    const parentId = await findUser("perf-parent@perf.local", "PARENT");
    const learnerUserId = await findUser("perf-learner@perf.local", "LEARNER");

    console.log("[seed] 500 schools…");
    await db.execute(sql`
      INSERT INTO schools (tenant_id, name, created_at)
      SELECT ${tenantId}, 'Perf School ' || i,
             now() - (i % 700) * interval '1 day'
      FROM generate_series(1, 500) AS g(i)`);

    console.log("[seed] 260,000 learners (bulk, in-database)…");
    // Weighted school sizes: school k (1..500) gets weight ~ 1/sqrt(k) —
    // a few thousand-learner schools and a long tail, like a real ministry.
    await db.execute(sql`
      WITH sch AS (
        SELECT id, row_number() OVER (ORDER BY name) AS rn
        FROM schools WHERE tenant_id = ${tenantId}
      ),
      weighted AS (
        SELECT id, rn, (1.0 / sqrt(rn)) AS w,
               sum(1.0 / sqrt(rn)) OVER () AS total_w
        FROM sch
      ),
      alloc AS (
        SELECT id, rn,
               floor(254800 * w / total_w)::int AS n
        FROM weighted
      )
      INSERT INTO learners (tenant_id, user_id, parent_id, school_id, name, created_at)
      SELECT ${tenantId}, ${learnerUserId}, ${parentId}, a.id,
             'L-' || a.rn || '-' || s.i,
             CASE WHEN s.i % 20 = 0 THEN now() - interval '3 days'
                  ELSE now() - interval '200 days' END
      FROM alloc a
      CROSS JOIN LATERAL generate_series(1, greatest(a.n, 1)) AS s(i)`);
    // Unassigned tail up to 260k exactly.
    await db.execute(sql`
      INSERT INTO learners (tenant_id, user_id, parent_id, school_id, name, created_at)
      SELECT ${tenantId}, ${learnerUserId}, ${parentId}, NULL,
             'L-un-' || i, now() - interval '100 days'
      FROM generate_series(1, greatest(260000 - (SELECT count(*) FROM learners WHERE tenant_id = ${tenantId}), 0)::int) AS g(i)`);

    console.log("[seed] SIS connections, invites, settings…");
    await db.execute(sql`
      INSERT INTO integration_connections (tenant_id, connector_id, connector_name, connector_type, status, external_org_id)
      SELECT ${tenantId}, 'clever', 'Clever', 'sis'::connector_type,
             (CASE WHEN rn <= 350 THEN 'active' ELSE 'error' END)::connection_status,
             id::text
      FROM (SELECT id, row_number() OVER (ORDER BY name) AS rn FROM schools WHERE tenant_id = ${tenantId} LIMIT 380) s`);
    await db.execute(sql`
      INSERT INTO district_admin_invites (tenant_id, email, name, role, invited_by, token_hash, expires_at, revoked_at)
      SELECT ${tenantId}, 'admin' || i || '@perf.local', 'Admin ' || i, 'DISTRICT_ADMIN',
             ${parentId}, md5(i::text), now() + interval '30 days',
             CASE WHEN i % 5 = 0 THEN now() ELSE NULL END
      FROM generate_series(1, 20) AS g(i)`);
    await db.execute(sql`
      INSERT INTO district_settings (tenant_id, branding)
      VALUES (${tenantId}, '{"logoUrl": "https://cdn.perf.local/logo.png"}'::jsonb)
      ON CONFLICT DO NOTHING`);

    console.log("[seed] pilots…");
    await db.execute(sql`
      INSERT INTO pilot_programs (tenant_id, name, status, lead_school_id, enrolled_learners, created_at)
      SELECT ${tenantId}, 'Pilot ' || i,
             (ARRAY['active','starting_soon','paused','completed'])[1 + (i % 4)],
             (SELECT id FROM schools WHERE tenant_id = ${tenantId} ORDER BY name LIMIT 1 OFFSET (i % 20)),
             i * 40, now() - (i * 10) * interval '1 day'
      FROM generate_series(1, 12) AS g(i)`);
    await db.execute(sql`
      INSERT INTO pilot_program_schools (program_id, school_id)
      SELECT p.id, s.id
      FROM pilot_programs p
      CROSS JOIN LATERAL (
        SELECT id FROM schools WHERE tenant_id = ${tenantId} ORDER BY name
        LIMIT 3 OFFSET (length(p.name) % 30)
      ) s
      WHERE p.tenant_id = ${tenantId}
      ON CONFLICT DO NOTHING`);

    console.log("[seed] 365 days of trend…");
    await db.execute(sql`
      INSERT INTO district_mastery_daily (tenant_id, day, mastery, on_track, at_risk, needs_support)
      SELECT ${tenantId}, (current_date - i),
             60 + (i % 25), 70 + (i % 20), 15 + (i % 10), 8 + (i % 6)
      FROM generate_series(0, 364) AS g(i)
      ON CONFLICT DO NOTHING`);

    console.log("[seed] activity (allowlisted + internal)…");
    await db.execute(sql`
      INSERT INTO district_activity_log (tenant_id, action, actor_id, actor_name, resource_type, resource_id, details, created_at)
      SELECT ${tenantId},
             (ARRAY['school.created','sis.sync.completed','report.generated','admin.invited','security.step_up_denied','impersonation.started'])[1 + (i % 6)],
             ${parentId}, 'Perf Operator', 'district', ${tenantId},
             jsonb_build_object('schoolName', 'Perf School ' || (i % 500)),
             now() - i * interval '37 minutes'
      FROM generate_series(1, 600) AS g(i)`);

    console.log("[seed] SPED clinical volume (39k profiles / 26k goals / 8k caseload / 6k interventions)…");
    await db.execute(sql`
      WITH sample AS (
        SELECT id, school_id, row_number() OVER (ORDER BY id) AS rn
        FROM learners WHERE tenant_id = ${tenantId} AND school_id IS NOT NULL
        LIMIT 39000
      )
      INSERT INTO iep_profiles (learner_id, lifecycle_state, review_date)
      SELECT id, 'finalised',
             now() + ((rn % 200) - 40) * interval '1 day'
      FROM sample`);
    await db.execute(sql`
      WITH sample AS (
        SELECT id, row_number() OVER (ORDER BY id) AS rn
        FROM learners WHERE tenant_id = ${tenantId} AND school_id IS NOT NULL
        LIMIT 26000
      )
      INSERT INTO iep_goals (learner_id, goal_text, status)
      SELECT id, 'Perf goal ' || rn, CASE WHEN rn % 8 = 0 THEN 'completed' ELSE 'active' END
      FROM sample`);
    await db.execute(sql`
      WITH sample AS (
        SELECT id, school_id, row_number() OVER (ORDER BY id) AS rn
        FROM learners WHERE tenant_id = ${tenantId} AND school_id IS NOT NULL
        LIMIT 8000
      )
      INSERT INTO caseload_assignments (tenant_id, therapist_user_id, learner_id, school_id, status, assigned_by)
      SELECT ${tenantId}, ${parentId}, id, school_id,
             CASE WHEN rn % 10 = 0 THEN 'ended' ELSE 'active' END, ${parentId}
      FROM sample`);
    await db.execute(sql`
      WITH sample AS (
        SELECT id, row_number() OVER (ORDER BY id) AS rn
        FROM learners WHERE tenant_id = ${tenantId} AND school_id IS NOT NULL
        LIMIT 6000
      )
      INSERT INTO interventions (learner_id, type, tier, start_date, status)
      SELECT id, 'reading', 2, '2026-01-01', CASE WHEN rn % 7 = 0 THEN 'completed' ELSE 'active' END
      FROM sample`);

    console.log("[seed] compliance controls + evidence…");
    const controls = [
      "dpa-status","ferpa-agreement","coppa-consent","staff-access-reviews","sso-enforcement",
      "mfa-adoption","dormant-accounts","data-residency","export-hygiene","iep-timeliness",
      "required-notices","staff-training","policy-exceptions","retention-configured",
      "roster-accuracy","consent-coverage",
    ];
    for (let i = 0; i < controls.length; i++) {
      const status = i % 5 === 0 ? "missing" : i % 7 === 0 ? "partial" : "met";
      await db.execute(sql`
        INSERT INTO district_compliance_controls (tenant_id, control_id, status, weight)
        VALUES (${tenantId}, ${controls[i]}, ${status}, 1)
        ON CONFLICT (tenant_id, control_id) DO UPDATE SET status = EXCLUDED.status`);
      if (status === "met") {
        await db.execute(sql`
          INSERT INTO district_compliance_evidence (tenant_id, control_id, title, evidence_date, status)
          VALUES (${tenantId}, ${controls[i]}, ${"Evidence for " + controls[i]}, now() - interval '10 days', 'accepted')`);
      }
    }

    await db.execute(sql`ANALYZE learners, schools, iep_goals, iep_profiles, caseload_assignments, interventions, district_mastery_daily, district_activity_log, integration_connections, pilot_programs, pilot_program_schools, district_admin_invites, district_compliance_controls, district_compliance_evidence`);

    const counts: any = await db.execute(sql`
      SELECT
        (SELECT count(*) FROM schools WHERE tenant_id = ${tenantId}) AS schools,
        (SELECT count(*) FROM learners WHERE tenant_id = ${tenantId}) AS learners`);
    const c = (counts.rows ?? counts)[0];
    console.log(
      `[seed] done in ${((Date.now() - started) / 1000).toFixed(1)}s — tenant ${tenantId}: ${c.schools} schools, ${c.learners} learners`,
    );
    console.log(tenantId);
  } finally {
    await closeDb(db);
  }
}

// Run only as a script — the benchmark imports PERF_TENANT_NAME from this
// module and must not trigger a reseed.
const isMain = process.argv[1]?.endsWith("seed-district-scale.mts");
if (isMain) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
