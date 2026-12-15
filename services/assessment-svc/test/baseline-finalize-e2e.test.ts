/**
 * Adaptive Baseline V2 — transactional finalize E2E (DB-backed, node:test).
 *
 * Drives the real HTTP flow (start → respond* → finalize) against Postgres and
 * proves the hardened finalization:
 *   - all downstream writes (learner profile, adaptive profile, curriculum
 *     delivery level, provenance, mastery placement, session status, audit)
 *     land atomically;
 *   - a double-finalize is idempotent (no duplicate append-only rows);
 *   - concurrent finalizes serialize and produce at most one profile revision;
 *   - a cross-tenant staff token is refused (negative RBAC);
 *   - baseline θ seeds per-subject learner_skill_mastery placement.
 *
 * Skips cleanly without AIVO_TEST_DATABASE_URL / DATABASE_URL.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { sql } from "drizzle-orm";
import { dbSuiteDatabaseUrl } from "./helpers/db-gate.js";
import { withReconciliationSweepLock } from "./helpers/reconciliation-sweep-lock.js";

const URL = dbSuiteDatabaseUrl() ?? "";
const SKIP = !URL;

let app: FastifyInstance;
let db: any;
const tenantId = randomUUID();
const otherTenantId = randomUUID();
const learnerId = randomUUID();
const userId = randomUUID();
const parentId = randomUUID();
let adminToken = "";
let foreignStaffToken = "";

async function driveToFinalizeReady(): Promise<string> {
  const start = await app.inject({
    method: "POST",
    url: `/api/baseline/${learnerId}/start`,
    headers: { authorization: `Bearer ${adminToken}` },
    payload: { gradeBand: "3" },
  });
  assert.equal(start.statusCode, 200, start.body);
  type Item = {
    servedActivityId: string;
    servedItemId?: string;
    choices?: Array<{ id: string }>;
    support?: unknown;
  };
  const body = start.json() as { sessionId: string; item?: Item; done: boolean };
  const sessionId = body.sessionId;
  let item = body.item;
  let done = body.done;
  let guard = 0;
  while (!done && item && guard++ < 300) {
    const res = await app.inject({
      method: "POST",
      url: `/api/baseline/${learnerId}/respond`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: {
        sessionId,
        servedActivityId: item.servedActivityId,
        // Frozen-instance echo (ADR 0014 Decision 5): every serving carries
        // its instance id and /respond must return it.
        ...(item.servedItemId ? { servedItemId: item.servedItemId } : {}),
        response: item.choices?.[0]?.id ?? "0",
        responseTimeMs: 1200,
        // Supported-retest servings carry a `support` block and require the
        // matching phase marker.
        supported: item.support != null,
      },
    });
    assert.equal(res.statusCode, 200, res.body);
    const j = res.json() as { item?: Item; done: boolean };
    item = j.item;
    done = j.done;
  }
  return sessionId;
}

/** Restored in `after` so this file cannot leak the flag into another suite. */
let flagBefore: string | undefined;

before(async () => {
  if (SKIP) return;
  // Every route this file drives sits behind the adaptiveBaselineV2
  // kill-switch, which defaults OFF — so the suite has to turn on the feature
  // it is testing. It never did: the whole file only passed where something
  // ambient happened to export AIVO_FEATURE_ADAPTIVE_BASELINE_V2, and answered
  // 503 feature_disabled everywhere else, including CI. A test must carry its
  // own prerequisites.
  flagBefore = process.env.AIVO_FEATURE_ADAPTIVE_BASELINE_V2;
  process.env.AIVO_FEATURE_ADAPTIVE_BASELINE_V2 = "true";
  const { createDb } = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const { buildApp } = await import("../src/index.js");
  db = createDb(URL);
  app = await buildApp(db);
  await app.ready();
  // Seed the FK parents (tenant + user + parent) then the learner.
  await db.execute(sql`INSERT INTO tenants (id, name, type) VALUES (${tenantId}, 'Test Tenant', 'B2C_FAMILY') ON CONFLICT (id) DO NOTHING`);
  await db.execute(sql`INSERT INTO users (id, tenant_id, name, role) VALUES (${userId}, ${tenantId}, 'Learner User', 'LEARNER') ON CONFLICT (id) DO NOTHING`);
  await db.execute(sql`INSERT INTO users (id, tenant_id, name, role) VALUES (${parentId}, ${tenantId}, 'Parent User', 'PARENT') ON CONFLICT (id) DO NOTHING`);
  await db.execute(sql`
    INSERT INTO learners (id, tenant_id, user_id, parent_id, name, grade_level)
    VALUES (${learnerId}, ${tenantId}, ${userId}, ${parentId}, 'Test Learner', '3')
    ON CONFLICT (id) DO NOTHING
  `);
  // Requirement-grade parent assessment (ADR 0014): completed + access trio
  // + primary-parent respondent — satisfies the system-default readiness
  // policy so the start/finalize gates admit these runs.
  // Guardian consent — readiness fails closed without it (BD-1 item 2); the
  // fixture records it the way real onboarding does.
  await db.execute(sql`
    INSERT INTO consents (tenant_id, subject_id, subject_type, consent_type, granted, actor_id, actor_role, method)
    VALUES (${tenantId}, ${learnerId}, 'learner', 'child_data_collection', true, ${parentId}, 'parent', 'in_app_attestation')
  `);
  await db.execute(sql`
    INSERT INTO parent_assessments
      (tenant_id, learner_id, submitted_by, submitter_relationship,
       verified_education_decision_authority, communication_mode,
       device_interaction, response_method, responses, completed_at)
    VALUES
      (${tenantId}, ${learnerId}, ${parentId}, 'parent',
       true, 'verbal', 'independent', 'touch_select', '{}'::jsonb, now())
  `);
  adminToken = await signJWT({ sub: randomUUID(), role: "PLATFORM_ADMIN", tenantId } as any);
  foreignStaffToken = await signJWT({ sub: randomUUID(), role: "TEACHER", tenantId: otherTenantId } as any);
});

after(async () => {
  if (SKIP) return;
  if (flagBefore === undefined) delete process.env.AIVO_FEATURE_ADAPTIVE_BASELINE_V2;
  else process.env.AIVO_FEATURE_ADAPTIVE_BASELINE_V2 = flagBefore;
  await db.execute(sql`DELETE FROM learner_skill_mastery WHERE learner_id = ${learnerId}`);
  await db.execute(sql`DELETE FROM learner_adaptive_profiles WHERE learner_id = ${learnerId}`);
  await db.execute(sql`DELETE FROM learner_profiles WHERE learner_id = ${learnerId}`);
  await db.execute(sql`DELETE FROM baseline_readiness_snapshots WHERE learner_id = ${learnerId}`);
  await db.execute(sql`DELETE FROM baseline_generated_items WHERE learner_id = ${learnerId}`);
  await db.execute(sql`DELETE FROM adaptive_baseline_sessions WHERE learner_id = ${learnerId}`);
  await db.execute(sql`DELETE FROM baseline_requirement_sets WHERE learner_id = ${learnerId}`);
  await db.execute(sql`DELETE FROM adaptive_event_outbox WHERE learner_id = ${learnerId}`);
  await db.execute(sql`DELETE FROM brain_clone_job_events WHERE learner_id = ${learnerId}`);
  await db.execute(sql`DELETE FROM brain_clone_jobs WHERE learner_id = ${learnerId}`);
  await db.execute(sql`DELETE FROM consents WHERE subject_id = ${learnerId}`);
  await db.execute(sql`DELETE FROM parent_assessments WHERE learner_id = ${learnerId}`);
  await db.execute(sql`DELETE FROM brain_profile_changes WHERE learner_id = ${learnerId}`);
  await db.execute(sql`DELETE FROM learners WHERE id = ${learnerId}`);
  await db.execute(sql`DELETE FROM users WHERE id IN (${userId}, ${parentId})`);
  await db.execute(sql`DELETE FROM tenants WHERE id = ${tenantId}`);
  await app.close();
});

test("finalizes atomically: profile, adaptive profile, mastery placement, session completed", { skip: SKIP }, async () => {
  const sessionId = await driveToFinalizeReady();
  const res = await app.inject({
    method: "POST",
    url: `/api/baseline/${learnerId}/finalize`,
    headers: { authorization: `Bearer ${adminToken}` },
    payload: { sessionId },
  });
  assert.equal(res.statusCode, 200, res.body);

  const [sess] = (await db.execute(
    sql`SELECT status FROM adaptive_baseline_sessions WHERE id = ${sessionId}`,
  )) as Array<{ status: string }>;
  assert.equal(sess.status, "completed");

  const profiles = (await db.execute(
    sql`SELECT theta_placement FROM learner_profiles WHERE learner_id = ${learnerId}`,
  )) as Array<unknown>;
  assert.equal(profiles.length, 1);

  const adaptive = (await db.execute(
    sql`SELECT profile_version FROM learner_adaptive_profiles WHERE learner_id = ${learnerId}`,
  )) as Array<{ profile_version: number }>;
  assert.ok(adaptive.length >= 1);

  const mastery = (await db.execute(
    sql`SELECT model_version FROM learner_skill_mastery WHERE learner_id = ${learnerId}`,
  )) as Array<{ model_version: string }>;
  assert.ok(mastery.length >= 1, "baseline seeds per-subject mastery placement");
  assert.ok(mastery.every((m) => m.model_version === "baseline-v2"));
});

test("double-finalize is idempotent — no duplicate adaptive-profile revision", { skip: SKIP }, async () => {
  const [sess] = (await db.execute(
    sql`SELECT id FROM adaptive_baseline_sessions WHERE learner_id = ${learnerId} AND status='completed' LIMIT 1`,
  )) as Array<{ id: string }>;
  const [before] = (await db.execute(
    sql`SELECT count(*)::int AS c FROM learner_adaptive_profiles WHERE learner_id = ${learnerId}`,
  )) as Array<{ c: number }>;
  const res = await app.inject({
    method: "POST",
    url: `/api/baseline/${learnerId}/finalize`,
    headers: { authorization: `Bearer ${adminToken}` },
    payload: { sessionId: sess.id },
  });
  assert.equal(res.statusCode, 200, res.body);
  assert.equal((res.json() as { alreadyFinalized?: boolean }).alreadyFinalized, true);
  const [after] = (await db.execute(
    sql`SELECT count(*)::int AS c FROM learner_adaptive_profiles WHERE learner_id = ${learnerId}`,
  )) as Array<{ c: number }>;
  assert.equal(after.c, before.c);
});

test("concurrent finalize produces at most one new profile revision", { skip: SKIP }, async () => {
  const sessionId = await driveToFinalizeReady();
  const [before] = (await db.execute(
    sql`SELECT count(*)::int AS c FROM learner_adaptive_profiles WHERE learner_id = ${learnerId}`,
  )) as Array<{ c: number }>;
  const [a, b] = await Promise.all([
    app.inject({
      method: "POST",
      url: `/api/baseline/${learnerId}/finalize`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { sessionId },
    }),
    app.inject({
      method: "POST",
      url: `/api/baseline/${learnerId}/finalize`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { sessionId },
    }),
  ]);
  assert.equal(a.statusCode, 200, a.body);
  assert.equal(b.statusCode, 200, b.body);
  const [after] = (await db.execute(
    sql`SELECT count(*)::int AS c FROM learner_adaptive_profiles WHERE learner_id = ${learnerId}`,
  )) as Array<{ c: number }>;
  assert.ok(after.c - before.c <= 1, "at most one revision from two concurrent finalizes");
});

test("refuses a cross-tenant staff token (negative RBAC)", { skip: SKIP }, async () => {
  const sessionId = await driveToFinalizeReady();
  const res = await app.inject({
    method: "POST",
    url: `/api/baseline/${learnerId}/finalize`,
    headers: { authorization: `Bearer ${foreignStaffToken}` },
    payload: { sessionId },
  });
  assert.equal(res.statusCode, 403);
});

test("§G: finalize response carries the committed profile revision + finalizedAt", { skip: SKIP }, async () => {
  const sessionId = await driveToFinalizeReady();
  const res = await app.inject({
    method: "POST",
    url: `/api/baseline/${learnerId}/finalize`,
    headers: { authorization: `Bearer ${adminToken}` },
    payload: { sessionId },
  });
  assert.equal(res.statusCode, 200, res.body);
  const body = res.json() as {
    adaptiveProfileId?: string | null;
    adaptiveProfileVersion?: number | null;
    finalizedAt?: string | null;
    alreadyFinalized?: boolean;
  };
  // HARD SUCCESS INVARIANT: 200 ⇒ a committed, read-back-verified revision.
  assert.ok(
    Number.isInteger(body.adaptiveProfileVersion) && (body.adaptiveProfileVersion as number) > 0,
    `positive adaptiveProfileVersion, got ${body.adaptiveProfileVersion}`,
  );
  assert.ok(typeof body.adaptiveProfileId === "string" && body.adaptiveProfileId.length > 0);
  assert.ok(body.finalizedAt && !Number.isNaN(Date.parse(body.finalizedAt)));
  assert.equal(body.alreadyFinalized, false);
  const [sess] = (await db.execute(
    sql`SELECT finalized_at FROM adaptive_baseline_sessions WHERE id = ${sessionId}`,
  )) as Array<{ finalized_at: string | null }>;
  assert.ok(sess.finalized_at != null, "finalized_at set");

  // The audit event rides INSIDE the finalize transaction (the finalizer
  // service owns it — the route is allowlisted in scripts/check-audit-trail
  // .mjs on the strength of THIS assertion, so it must stay DB-backed).
  const [audit] = (await db.execute(
    sql`SELECT count(*)::int AS c FROM audit_events
         WHERE event_type = 'BASELINE_ASSESSMENT_COMPLETED' AND resource_id = ${sessionId}`,
  )) as Array<{ c: number }>;
  assert.ok(audit.c >= 1, "BASELINE_ASSESSMENT_COMPLETED audit event committed with the finalize");
});

test("§G: unresolvable enrolled grade → typed 409, NOT finalized; fixing the grade finalizes the SAME session", { skip: SKIP }, async () => {
  const sessionId = await driveToFinalizeReady();
  const [before] = (await db.execute(
    sql`SELECT count(*)::int AS c FROM learner_adaptive_profiles WHERE learner_id = ${learnerId}`,
  )) as Array<{ c: number }>;
  await db.execute(sql`UPDATE learners SET grade_level = 'unknown' WHERE id = ${learnerId}`);
  try {
    const refused = await app.inject({
      method: "POST",
      url: `/api/baseline/${learnerId}/finalize`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: { sessionId },
    });
    // The old behavior warned adaptive_profile_skipped_unresolvable_grade and
    // COMMITTED a finalization with no canonical profile. Now: typed,
    // recoverable refusal, transaction rolled back, answers preserved.
    assert.equal(refused.statusCode, 409, refused.body);
    const rbody = refused.json() as { error?: string; retryable?: boolean; ref?: string };
    assert.equal(rbody.error, "baseline_grade_unresolvable");
    assert.equal(rbody.retryable, true);
    assert.ok(rbody.ref && /^AIVO-BL-/.test(rbody.ref), "sanitized support ref");
    const [sess] = (await db.execute(
      sql`SELECT finalized_at FROM adaptive_baseline_sessions WHERE id = ${sessionId}`,
    )) as Array<{ finalized_at: string | null }>;
    assert.equal(sess.finalized_at, null, "session NOT finalized");
    const [mid] = (await db.execute(
      sql`SELECT count(*)::int AS c FROM learner_adaptive_profiles WHERE learner_id = ${learnerId}`,
    )) as Array<{ c: number }>;
    assert.equal(mid.c, before.c, "no partial profile revision");
  } finally {
    await db.execute(sql`UPDATE learners SET grade_level = '3' WHERE id = ${learnerId}`);
  }
  // Data repaired → the SAME session finalizes (no re-run of the discovery).
  const retried = await app.inject({
    method: "POST",
    url: `/api/baseline/${learnerId}/finalize`,
    headers: { authorization: `Bearer ${adminToken}` },
    payload: { sessionId },
  });
  assert.equal(retried.statusCode, 200, retried.body);
  const retriedBody = retried.json() as { adaptiveProfileVersion?: number | null };
  assert.ok((retriedBody.adaptiveProfileVersion ?? 0) > 0);
  const [after] = (await db.execute(
    sql`SELECT count(*)::int AS c FROM learner_adaptive_profiles WHERE learner_id = ${learnerId}`,
  )) as Array<{ c: number }>;
  assert.equal(after.c, before.c + 1, "exactly one new revision");
});

test("§I: reconciliation worker finalizes a completed-but-unfinalized session exactly once", { skip: SKIP }, async () => {
  const { reconcileUnfinalizedBaselinesOnce } = await import(
    "../src/jobs/baseline-finalize-reconciliation.js"
  );
  const { configuredServingEstimator } = await import("../src/routes/baseline-run.js");
  const sessionId = await driveToFinalizeReady();
  // The sweep is global and other files of the suite sweep the same database,
  // so the back-dating, both sweeps and their assertions take one turn.
  await withReconciliationSweepLock(db, async () => {
    // Simulate the incident shape: run complete, finalize never committed, and
    // the session has sat past the worker's grace window.
    await db.execute(sql`
      UPDATE adaptive_baseline_sessions
         SET updated_at = now() - interval '30 minutes'
       WHERE id = ${sessionId}
    `);
    const [before] = (await db.execute(
      sql`SELECT count(*)::int AS c FROM learner_adaptive_profiles WHERE learner_id = ${learnerId}`,
    )) as Array<{ c: number }>;

    const stats = await reconcileUnfinalizedBaselinesOnce(db, console, {
      estimator: configuredServingEstimator(),
    });
    assert.ok(stats.finalized >= 1, `worker finalized the parked session (${JSON.stringify(stats)})`);
    const [sess] = (await db.execute(
      sql`SELECT finalized_at FROM adaptive_baseline_sessions WHERE id = ${sessionId}`,
    )) as Array<{ finalized_at: string | null }>;
    assert.ok(sess.finalized_at != null, "worker set finalized_at");
    const [after] = (await db.execute(
      sql`SELECT count(*)::int AS c FROM learner_adaptive_profiles WHERE learner_id = ${learnerId}`,
    )) as Array<{ c: number }>;
    assert.equal(after.c, before.c + 1, "exactly one revision from the worker");

    // A second sweep replays idempotently — no duplicate revision, no re-score.
    const again = await reconcileUnfinalizedBaselinesOnce(db, console, {
      estimator: configuredServingEstimator(),
    });
    assert.equal(again.finalized, 0);
    const [final] = (await db.execute(
      sql`SELECT count(*)::int AS c FROM learner_adaptive_profiles WHERE learner_id = ${learnerId}`,
    )) as Array<{ c: number }>;
    assert.equal(final.c, after.c);
  });
});
