/**
 * Dry-run reconciliation against a REAL migrated Postgres with PLANTED
 * divergence (CC-08). Skips unless AIVO_CC08_RECONCILE_DATABASE_URL names a
 * throwaway database that has the full journaled migration set plus
 * 0252_mastery_write_authority applied:
 *
 *   createdb aivo_cc08_reconcile
 *   DATABASE_URL=postgres://…/aivo_cc08_reconcile pnpm --filter @aivo/db run db:migrate
 *   psql postgres://…/aivo_cc08_reconcile -f packages/db/drizzle/0252_mastery_write_authority.sql
 *   AIVO_CC08_RECONCILE_DATABASE_URL=postgres://…/aivo_cc08_reconcile node --test scripts/__tests__/reconcile-mastery-authority.test.mjs
 *
 * Proves: the planted canonical-vs-projection gap is reported with the
 * right numbers and is UNEXPLAINED when nothing is in flight but EXPLAINED
 * when an owner command is pending; an owner-side edit after the last
 * applied command is reported as explained; dead-lettered owner traffic is
 * unexplained; an ELA learner whose canonical rows are keyed `reading` while
 * the projection is keyed `ela` (two key spaces — review-2 P1) is compared
 * under the projection key and flagged, never reported as "absent"; and the
 * run mutates NOTHING (row counts + content digests are identical before and
 * after, and the session is read-only).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const URL = process.env.AIVO_CC08_RECONCILE_DATABASE_URL;
const requireFromDb = createRequire(path.join(ROOT, "packages", "db", "package.json"));

async function digestOf(sql) {
  const tables = ["brain_states", "learner_skill_mastery", "brain_state_commands", "adaptive_event_outbox", "gradebook_entries", "web_skill_masteries", "mastery_observation_intake"];
  const h = createHash("sha256");
  const counts = {};
  for (const t of tables) {
    const rows = await sql.unsafe(`SELECT to_jsonb(x) AS j FROM ${t} x ORDER BY 1`);
    counts[t] = rows.length;
    for (const r of rows) h.update(JSON.stringify(r.j));
  }
  return { counts, digest: h.digest("hex") };
}

test("dry-run reconciliation reports planted divergence and mutates nothing", { skip: !URL && "AIVO_CC08_RECONCILE_DATABASE_URL not set" }, async () => {
  const postgres = requireFromDb("postgres");
  const admin = postgres(URL, { max: 1 });
  const { reconcile } = await import("../reconcile-mastery-authority.mjs");
  const tenant = randomUUID();
  const parent = randomUUID();
  const learner = randomUUID();
  const brainId = randomUUID();
  const elaLearner = randomUUID();
  const elaBrainId = randomUUID();
  try {
    await admin`INSERT INTO tenants (id, name, type) VALUES (${tenant}, 'cc08-reconcile', 'B2C_FAMILY')`;
    await admin`INSERT INTO users (id, name, role, email) VALUES (${parent}, 'Reconcile Parent', 'PARENT', ${`reconcile-${parent.slice(0, 8)}@test.local`})`;
    await admin`INSERT INTO learners (id, tenant_id, user_id, parent_id, name) VALUES (${learner}, ${tenant}, ${parent}, ${parent}, 'Reconcile Learner')`;
    // PLANTED: projection says 20% while the canonical mean is 70%.
    await admin`INSERT INTO brain_states (id, tenant_id, learner_id, mastery_levels, scaffold_levels, approval_status, version, state_seq)
                VALUES (${brainId}, ${tenant}, ${learner}, ${admin.json({ math: 0.2 })}, ${admin.json({ s1: { level: 3, streak: 0, updatedAt: "x" } })}, 'approved', 1, 1)`;
    for (const [skill, p] of [["math.a", 0.8], ["math.b", 0.6]]) {
      await admin`INSERT INTO learner_skill_mastery (learner_id, tenant_id, skill_id, subject, p_mastery, theta) VALUES (${learner}, ${tenant}, ${skill}, 'math', ${p}, 0)`;
    }
    // PLANTED: the last applied scaffold command recorded rung 1, the row now says rung 3 (owner edit).
    await admin`INSERT INTO brain_state_commands (tenant_id, learner_id, command_type, idempotency_key, source_service, observed_at, payload, status, result, applied_brain_state_id, applied_state_seq, adjudicated_at)
                VALUES (${tenant}, ${learner}, 'brain.scaffold.apply_evidence', ${`brain-cmd:scaffold:${randomUUID()}`}, 'learning-svc', now(), '{}'::jsonb, 'applied',
                        ${admin.json({ after: { scaffoldLevels: { s1: { level: 1, streak: 0, updatedAt: "x" } } }, baseline: { scaffoldLevels: {} } })}, ${brainId}, 1, now())`;
    // PLANTED (review-2 P1): an ELA learner — canonical rows under mastery-svc's key
    // `reading` (mean 70%), projection under the family key `ela` (20%), NO `reading`
    // key on the brain row at all. The old comparison found no projection and reported
    // "absent (explained)"; it must be compared under `ela` and flagged.
    await admin`INSERT INTO learners (id, tenant_id, user_id, parent_id, name) VALUES (${elaLearner}, ${tenant}, ${parent}, ${parent}, 'Reconcile ELA Learner')`;
    await admin`INSERT INTO brain_states (id, tenant_id, learner_id, mastery_levels, scaffold_levels, approval_status, version, state_seq)
                VALUES (${elaBrainId}, ${tenant}, ${elaLearner}, ${admin.json({ ela: 20 })}, ${admin.json({})}, 'approved', 1, 0)`;
    for (const [skill, p] of [["reading.a", 0.8], ["reading.b", 0.6]]) {
      await admin`INSERT INTO learner_skill_mastery (learner_id, tenant_id, skill_id, subject, p_mastery, theta) VALUES (${elaLearner}, ${tenant}, ${skill}, 'reading', ${p}, 0)`;
    }
    // PLANTED: a dead-lettered owner command.
    await admin`INSERT INTO adaptive_event_outbox (tenant_id, learner_id, event_type, payload, source_service, audience, target_path, idempotency_key, status)
                VALUES (${tenant}, ${learner}, 'owner.command', '{}'::jsonb, 'learning-svc', 'brain-svc', '/api/brain/inbox/commands', ${`brain-cmd:dead:${randomUUID()}`}, 'dead_letter')`;

    const before = await digestOf(admin);
    const ro = postgres(URL, { max: 1, connection: { default_transaction_read_only: "on" } });
    let report;
    try {
      report = await reconcile(ro, { tolerancePct: 1 });
    } finally {
      await ro.end({ timeout: 5 });
    }
    const after = await digestOf(admin);
    assert.deepEqual(after, before, "reconciliation must not mutate any store");
    assert.equal(report.readOnlySession, true);
    assert.equal(report.mode, "dry-run");

    const gap = report.divergences.find((d) => d.kind === "canonical_vs_brain_projection" && d.learnerId === learner);
    assert.ok(gap, JSON.stringify(report.divergences));
    assert.equal(gap.canonicalPct, 70);
    assert.equal(gap.projectedPct, 20);
    assert.equal(gap.explained, false, "nothing in flight → unexplained");

    assert.equal(gap.projectionKey, "math");

    const elaGap = report.divergences.find((d) => d.kind === "canonical_vs_brain_projection" && d.learnerId === elaLearner);
    assert.ok(elaGap, "ELA projection must be compared under the family key, not reported absent");
    assert.equal(elaGap.subject, "reading");
    assert.equal(elaGap.projectionKey, "ela");
    assert.equal(elaGap.canonicalPct, 70);
    assert.equal(elaGap.projectedPct, 20);
    assert.equal(elaGap.explained, false);
    assert.equal(report.reconciliationVersion, "cc-08-v2");
    assert.ok(report.checks.canonicalVsBrainProjection.projectionKeysCompared >= 2);

    const edit = report.divergences.find((d) => d.kind === "owner_edit_since_last_command" && d.learnerId === learner);
    assert.ok(edit);
    assert.equal(edit.explained, true);

    const dead = report.divergences.find((d) => d.kind === "dead_lettered_owner_traffic" && d.audience === "brain-svc");
    assert.ok(dead && dead.explained === false);
    assert.ok(report.summary.unexplained >= 3);

    // Now a pending owner command for the learner EXPLAINS the projection gap.
    await admin`INSERT INTO adaptive_event_outbox (tenant_id, learner_id, event_type, payload, source_service, audience, target_path, idempotency_key, status)
                VALUES (${tenant}, ${learner}, 'owner.command', '{}'::jsonb, 'learning-svc', 'brain-svc', '/api/brain/inbox/commands', ${`brain-cmd:pending:${randomUUID()}`}, 'pending')`;
    const ro2 = postgres(URL, { max: 1, connection: { default_transaction_read_only: "on" } });
    try {
      const report2 = await reconcile(ro2, { tolerancePct: 1 });
      const gap2 = report2.divergences.find((d) => d.kind === "canonical_vs_brain_projection" && d.learnerId === learner);
      assert.equal(gap2.explained, true);
      assert.match(gap2.explanation, /undelivered/);
    } finally {
      await ro2.end({ timeout: 5 });
    }

    // A read-only session refuses a write (the guard the script relies on).
    const ro3 = postgres(URL, { max: 1, connection: { default_transaction_read_only: "on" } });
    try {
      await assert.rejects(() => ro3`UPDATE brain_states SET state_seq = 99 WHERE id = ${brainId}`, /read-only/);
    } finally {
      await ro3.end({ timeout: 5 });
    }
  } finally {
    await admin`DELETE FROM adaptive_event_outbox WHERE learner_id IN (${learner}, ${elaLearner})`;
    await admin`DELETE FROM brain_state_commands WHERE learner_id IN (${learner}, ${elaLearner})`;
    await admin`DELETE FROM learner_skill_mastery WHERE learner_id IN (${learner}, ${elaLearner})`;
    await admin`DELETE FROM brain_states WHERE learner_id IN (${learner}, ${elaLearner})`;
    await admin`DELETE FROM learners WHERE id IN (${learner}, ${elaLearner})`;
    await admin`DELETE FROM users WHERE id = ${parent}`;
    await admin`DELETE FROM tenants WHERE id = ${tenant}`;
    await admin.end({ timeout: 5 });
  }
});
