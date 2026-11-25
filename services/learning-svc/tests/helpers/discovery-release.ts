/**
 * Discovery release fixtures over the real migrated schema (0433): put a
 * learner under managed discovery, and approve their discovery, the way
 * `reserve_discovery_brain` and `approve_discovery_brain` leave the rows
 * (packages/db/tests/discovery-brain-release.test.mjs walks the full
 * player → stage → approve path; these suites only need its end states).
 *
 *   manageDiscovery  — `reserve_discovery_brain`: a registry row, no active
 *                      revision → `discovery_brain_gate` says managed and
 *                      unreleased (the learner is in discovery).
 *   approveDiscovery — a parent-approved discovery version: an approved
 *                      profile revision, the registry's brain approved on
 *                      it, child-data consent, and the registry's active
 *                      revision → released.
 *
 * Synthetic learners only.
 */
import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";

export async function manageDiscovery(db: any, tenantId: string, learnerId: string): Promise<string> {
  const res = await db.execute(sql`SELECT reserve_discovery_brain(${tenantId}::uuid, ${learnerId}::uuid) AS brain_id`);
  const rows = Array.isArray(res) ? res : res.rows;
  return rows[0].brain_id as string;
}

export async function gateOf(db: any, tenantId: string, learnerId: string): Promise<{ managed: boolean; active_revision_id: string | null }> {
  const res = await db.execute(sql`SELECT * FROM discovery_brain_gate(${tenantId}::uuid, ${learnerId}::uuid)`);
  const rows = Array.isArray(res) ? res : res.rows;
  return rows[0];
}

export async function approveDiscovery(db: any, tenantId: string, learnerId: string, opts: { grade?: string } = {}): Promise<string> {
  const brainId = await manageDiscovery(db, tenantId, learnerId);
  const revision = randomUUID();
  const grade = opts.grade ?? "3";
  await db.transaction(async (tx: any) => {
    // The release function's own writer scope (approve_discovery_brain sets it).
    await tx.execute(sql`SELECT set_config('aivo.release_child', ${learnerId}, true)`);
    await tx.execute(sql`INSERT INTO consents (subject_id, subject_type, consent_type, granted) VALUES (${learnerId}::uuid, 'learner', 'child_data_collection', true)`);
    const versionRes = await tx.execute(sql`SELECT coalesce(max(profile_version), 0) + 1 AS n FROM learner_adaptive_profiles WHERE learner_id = ${learnerId}::uuid`);
    const n = Number((Array.isArray(versionRes) ? versionRes : versionRes.rows)[0].n);
    await tx.execute(sql`
      INSERT INTO learner_adaptive_profiles (id, tenant_id, learner_id, profile_version, enrolled_grade, target_curriculum_grade, review_status, revision_reason)
      VALUES (${revision}::uuid, ${tenantId}::uuid, ${learnerId}::uuid, ${n}, ${grade}, ${grade}, 'approved', 'baseline')`);
    await tx.execute(sql`
      INSERT INTO brain_states (id, tenant_id, learner_id, learning_profile_revision_id, learning_profile_version, approval_status)
      VALUES (${brainId}::uuid, ${tenantId}::uuid, ${learnerId}::uuid, ${revision}::uuid, ${n}, 'approved')
      ON CONFLICT (id) DO UPDATE SET learning_profile_revision_id = EXCLUDED.learning_profile_revision_id,
        learning_profile_version = EXCLUDED.learning_profile_version, approval_status = 'approved'`);
    const seedRes = await tx.execute(sql`
      INSERT INTO brain_seed_templates (name, grade_band, functioning_level, template)
      VALUES ('discovery-release-fixture', ${grade}, 'STANDARD', '{}'::jsonb) RETURNING id`);
    const seedId = (Array.isArray(seedRes) ? seedRes : seedRes.rows)[0].id;
    await tx.execute(sql`
      INSERT INTO discovery_brain_versions (revision_id, learner_id, session_id, report_id, profile_version, seed_id, seed_version,
        seed_level, seed_template, kt_priors, profile, approved_at, approved_role)
      VALUES (${revision}::uuid, ${learnerId}::uuid, ${randomUUID()}::uuid, ${randomUUID()}::uuid, ${n}, ${seedId}::uuid, 1,
        'STANDARD', '{}'::jsonb, '{}'::jsonb, '{}'::jsonb, now(), 'parent')`);
    await tx.execute(sql`
      UPDATE discovery_brain_registry SET candidate_revision_id = ${revision}::uuid, active_revision_id = ${revision}::uuid
      WHERE learner_id = ${learnerId}::uuid AND tenant_id = ${tenantId}::uuid`);
  });
  return revision;
}

/* ---------------------------- Fake databases ---------------------------- */

/** `discovery_brain_gate` for a learner with no discovery registry row (an existing learner): not managed, never held. */
export const UNMANAGED_RELEASE = { managed: false, active_revision_id: null, active_profile_version: null, brain_id: null } as const;

/** True for the gate read (src/services/discovery-release.ts): a drizzle `sql` naming discovery_brain_gate. */
export function isDiscoveryGateQuery(query: unknown): boolean {
  const chunks = (query as { queryChunks?: unknown[] } | null)?.queryChunks;
  return Array.isArray(chunks) && chunks.some((c) => Array.isArray((c as { value?: unknown })?.value) && (c as { value: string[] }).value.join("").includes("discovery_brain_gate"));
}

/**
 * A fake database's `execute` that answers the discovery gate read as an
 * unmanaged learner (in the result shape the fake uses: `{ rows }` or a bare
 * array) and passes every other query to the fake's own `execute`.
 */
export function withUnmanagedDiscovery(execute: (query: any) => unknown, shape: "rows" | "array" = "rows") {
  return async (query: any): Promise<any> => {
    if (isDiscoveryGateQuery(query)) return shape === "array" ? [{ ...UNMANAGED_RELEASE }] : { rows: [{ ...UNMANAGED_RELEASE }] };
    return execute(query);
  };
}
