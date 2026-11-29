/**
 * Candidate community facilitator (DV-4, E2E-03): one fictional
 * COMMUNITY_FACILITATOR on persona P3's foundation, with an active cohort
 * assignment over P3's learner, so the sponsor journey has a facilitator to
 * sign in as (CMP10, schema/community-facilitator.ts).
 *
 * Runs AFTER the P1–P5 persona seed (it reuses P3's foundation tenant, sponsor
 * admin and learner). Fixed ids, so re-running is the reset. Staging/test only.
 *
 *   DATABASE_URL=… AIVO_PERSONA_SEED_TARGET=staging STAGING_PERSONA_PASSWORD=… \
 *   pnpm --filter @aivo/db run db:seed:candidate-facilitator
 */
import argon2 from "argon2";
import { sql } from "drizzle-orm";
import { closeDb, createDb } from "./index.js";

export const CANDIDATE_FACILITATOR = Object.freeze({
  tenantId: "a1b00000-0003-4000-8000-000000000001", // P3 foundation
  sponsorAdminId: "a1b00001-0003-4000-8000-000000000002", // P3 sponsor admin
  learnerId: "a1b00003-0003-4000-8000-000000000001", // P3 learner
  userId: "a1b00001-0003-4000-8000-000000000010",
  email: "p3-community-facilitator@staging.aivo.invalid",
  name: "Tomas Vega (synthetic)",
  cohortId: "a1b00008-0003-4000-8000-000000000001",
  assignmentId: "a1b00008-0003-4000-8000-000000000101",
  cohortLearnerId: "a1b00008-0003-4000-8000-000000000201",
});

export function assertFacilitatorSeedAllowed(env: Record<string, string | undefined>): void {
  const target = String(env.AIVO_PERSONA_SEED_TARGET ?? "").trim().toLowerCase();
  if (target !== "staging" && target !== "test") {
    throw new Error("AIVO_PERSONA_SEED_TARGET must be staging (or test)");
  }
  for (const key of ["NODE_ENV", "AIVO_DEPLOY_ENV"]) {
    if (String(env[key] ?? "").trim().toLowerCase() === "production") throw new Error(`${key}=production: staging-only seed`);
  }
  if (/prod/i.test(String(env.DATABASE_URL ?? ""))) throw new Error("DATABASE_URL looks like production");
}

const rows = (r: any): any[] => (Array.isArray(r) ? r : r.rows);

async function main() {
  assertFacilitatorSeedAllowed(process.env);
  const url = process.env.DATABASE_URL;
  const password = process.env.STAGING_PERSONA_PASSWORD ?? "";
  if (!url) throw new Error("DATABASE_URL is required");
  if (password.length < 16) throw new Error("STAGING_PERSONA_PASSWORD must be at least 16 characters");
  const f = CANDIDATE_FACILITATOR;
  const db = createDb(url);
  try {
    const found = rows(
      await db.execute(sql`SELECT
        (SELECT count(*) FROM tenants WHERE id = ${f.tenantId}::uuid)::int AS tenant,
        (SELECT count(*) FROM learners WHERE id = ${f.learnerId}::uuid)::int AS learner`),
    )[0];
    if (!found || found.tenant !== 1 || found.learner !== 1) {
      throw new Error("P3 persona rows are missing: run seed:staging-personas first");
    }
    const hash = await argon2.hash(password);
    await db.transaction(async (tx: any) => {
      await tx.execute(sql`INSERT INTO users (id, tenant_id, email, password_hash, name, role, email_verified, school_id, provisioned_by, must_change_password, deactivated_at)
        VALUES (${f.userId}::uuid, ${f.tenantId}::uuid, ${f.email}, ${hash}, ${f.name}, 'COMMUNITY_FACILITATOR'::user_role, true, NULL, 'staging_persona', false, NULL)
        ON CONFLICT (id) DO UPDATE SET tenant_id = EXCLUDED.tenant_id, email = EXCLUDED.email, password_hash = EXCLUDED.password_hash,
          name = EXCLUDED.name, role = EXCLUDED.role, email_verified = true, must_change_password = false, deactivated_at = NULL, updated_at = now()`);
      await tx.execute(sql`INSERT INTO sponsor_cohorts (id, tenant_id, name, site_label, status, created_by)
        VALUES (${f.cohortId}::uuid, ${f.tenantId}::uuid, 'P3 Saturday Learning Lab (synthetic)', 'Community Center (synthetic)', 'active', ${f.sponsorAdminId}::uuid)
        ON CONFLICT (id) DO UPDATE SET status = 'active', updated_at = now()`);
      await tx.execute(sql`INSERT INTO sponsor_cohort_assignments (id, tenant_id, cohort_id, facilitator_user_id, status, assigned_by, revoked_by, revoked_at)
        VALUES (${f.assignmentId}::uuid, ${f.tenantId}::uuid, ${f.cohortId}::uuid, ${f.userId}::uuid, 'active', ${f.sponsorAdminId}::uuid, NULL, NULL)
        ON CONFLICT (id) DO UPDATE SET status = 'active', revoked_by = NULL, revoked_at = NULL, updated_at = now()`);
      await tx.execute(sql`INSERT INTO sponsor_cohort_learners (id, tenant_id, cohort_id, learner_id, approved_support_cue, status, added_by)
        VALUES (${f.cohortLearnerId}::uuid, ${f.tenantId}::uuid, ${f.cohortId}::uuid, ${f.learnerId}::uuid, 'Offer a short movement break after 20 minutes.', 'active', ${f.sponsorAdminId}::uuid)
        ON CONFLICT (id) DO UPDATE SET status = 'active', updated_at = now()`);
    });
    console.log(JSON.stringify({ mode: "seed", facilitator: f.email, tenantId: f.tenantId, cohortId: f.cohortId, learners: 1 }, null, 2));
  } finally {
    await closeDb(db);
  }
}

main().catch((err) => {
  console.error(`[seed:candidate-facilitator] ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
