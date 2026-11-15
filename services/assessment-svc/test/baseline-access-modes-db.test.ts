/**
 * B14 — baseline access-mode states and access preferences, real Postgres.
 *
 *   GET /api/assessment/baseline/access-modes?learnerId=
 *   PUT /api/assessment/baseline/access-preferences
 *   POST /api/baseline/:learnerId/start   (mode_not_available gate)
 *
 * Proves: the states come from server truth (no speech service configured →
 * speech unavailable; no adult evidence → partner/aac pending_review; a
 * primary parent's canonical "partner response" → partner available with
 * source primary_parent); the preferences write is a compare-and-set
 * (409 stale_version with currentVersion, nothing overwritten); a
 * pending_review / unavailable mode cannot become the primary response mode
 * (409 mode_not_available); the legacy accessibility POST bumps the same
 * version; every write and refusal lands in audit_events; the start route
 * refuses a mode whose state is not available and never opens a session for
 * it; a served decoding item under read-aloud carries the suppression marker.
 *
 * Skipped without DATABASE_URL (dbSuiteDatabaseUrl); fails loudly under the
 * certification run.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { sql } from "drizzle-orm";
import { dbSuiteDatabaseUrl } from "./helpers/db-gate.js";

const URL = dbSuiteDatabaseUrl() ?? "";
const SKIP = !URL;

let app: FastifyInstance;
let db: any;
const tenantId = randomUUID();
const learnerId = randomUUID();
const userId = randomUUID();
const parentId = randomUUID();
const strangerLearnerId = randomUUID();
const strangerUserId = randomUUID();
const strangerParentId = randomUUID();
let parentToken = "";
let learnerToken = "";
let adminToken = "";
let strangerToken = "";
let flagBefore: string | undefined;
let speechUrlBefore: string | undefined;

async function get(token: string, learner = learnerId) {
  return app.inject({ method: "GET", url: `/api/assessment/baseline/access-modes?learnerId=${learner}`, headers: { authorization: `Bearer ${token}` } });
}
async function put(token: string, body: Record<string, unknown>, headers: Record<string, string> = {}) {
  return app.inject({ method: "PUT", url: "/api/assessment/baseline/access-preferences", headers: { authorization: `Bearer ${token}`, ...headers }, payload: { learnerId, ...body } });
}
async function auditRows(action?: string) {
  const rows = (await db.execute(sql`
    SELECT details FROM audit_events
     WHERE event_type = 'BASELINE_ACCESS_PREFERENCES_UPDATED'
       AND details->>'learnerId' = ${learnerId}
     ORDER BY created_at ASC
  `)) as Array<{ details: Record<string, unknown> }>;
  return action ? rows.filter((r) => r.details.action === action) : rows;
}

before(async () => {
  if (SKIP) return;
  flagBefore = process.env.AIVO_FEATURE_ADAPTIVE_BASELINE_V2;
  process.env.AIVO_FEATURE_ADAPTIVE_BASELINE_V2 = "true";
  speechUrlBefore = process.env.SPEECH_EVAL_SVC_URL;
  delete process.env.SPEECH_EVAL_SVC_URL;
  const { createDb } = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const { buildApp } = await import("../src/index.js");
  db = createDb(URL);
  app = await buildApp(db);
  await app.ready();
  await db.execute(sql`INSERT INTO tenants (id, name, type) VALUES (${tenantId}, 'B14 Tenant', 'B2C_FAMILY') ON CONFLICT (id) DO NOTHING`);
  await db.execute(sql`INSERT INTO users (id, tenant_id, name, role) VALUES (${userId}, ${tenantId}, 'B14 Learner', 'LEARNER') ON CONFLICT (id) DO NOTHING`);
  await db.execute(sql`INSERT INTO users (id, tenant_id, name, role) VALUES (${parentId}, ${tenantId}, 'B14 Parent', 'PARENT') ON CONFLICT (id) DO NOTHING`);
  await db.execute(sql`INSERT INTO users (id, tenant_id, name, role) VALUES (${strangerUserId}, ${tenantId}, 'B14 Stranger', 'LEARNER') ON CONFLICT (id) DO NOTHING`);
  await db.execute(sql`INSERT INTO users (id, tenant_id, name, role) VALUES (${strangerParentId}, ${tenantId}, 'B14 Stranger Parent', 'PARENT') ON CONFLICT (id) DO NOTHING`);
  await db.execute(sql`
    INSERT INTO learners (id, tenant_id, user_id, parent_id, name, grade_level)
    VALUES (${learnerId}, ${tenantId}, ${userId}, ${parentId}, 'B14 Learner', '3')
    ON CONFLICT (id) DO NOTHING
  `);
  await db.execute(sql`
    INSERT INTO learners (id, tenant_id, user_id, parent_id, name, grade_level)
    VALUES (${strangerLearnerId}, ${tenantId}, ${strangerUserId}, ${strangerParentId}, 'B14 Stranger', '3')
    ON CONFLICT (id) DO NOTHING
  `);
  // Readiness fixtures for the start gate (consent + requirement-grade parent row).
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
  parentToken = await signJWT({ sub: parentId, role: "PARENT", tenantId } as any);
  learnerToken = await signJWT({ sub: userId, role: "LEARNER", tenantId } as any);
  adminToken = await signJWT({ sub: randomUUID(), role: "PLATFORM_ADMIN", tenantId } as any);
  strangerToken = await signJWT({ sub: strangerUserId, role: "LEARNER", tenantId } as any);
});

after(async () => {
  if (SKIP) return;
  if (flagBefore === undefined) delete process.env.AIVO_FEATURE_ADAPTIVE_BASELINE_V2;
  else process.env.AIVO_FEATURE_ADAPTIVE_BASELINE_V2 = flagBefore;
  if (speechUrlBefore !== undefined) process.env.SPEECH_EVAL_SVC_URL = speechUrlBefore;
  for (const learner of [learnerId, strangerLearnerId]) {
    await db.execute(sql`DELETE FROM baseline_readiness_snapshots WHERE learner_id = ${learner}`);
    await db.execute(sql`DELETE FROM baseline_generated_items WHERE learner_id = ${learner}`);
    await db.execute(sql`DELETE FROM adaptive_baseline_sessions WHERE learner_id = ${learner}`);
    await db.execute(sql`DELETE FROM baseline_requirement_sets WHERE learner_id = ${learner}`);
    await db.execute(sql`DELETE FROM adaptive_event_outbox WHERE learner_id = ${learner}`);
    await db.execute(sql`DELETE FROM learner_accessibility_prefs WHERE learner_id = ${learner}`);
    await db.execute(sql`DELETE FROM learner_adaptive_profiles WHERE learner_id = ${learner}`);
    await db.execute(sql`DELETE FROM consents WHERE subject_id = ${learner}`);
    await db.execute(sql`DELETE FROM parent_assessments WHERE learner_id = ${learner}`);
    await db.execute(sql`DELETE FROM learners WHERE id = ${learner}`);
  }
  await db.execute(sql`DELETE FROM users WHERE id IN (${userId}, ${parentId}, ${strangerUserId}, ${strangerParentId})`);
  await db.execute(sql`DELETE FROM tenants WHERE id = ${tenantId}`);
  await app.close();
});

test("GET access-modes: every mode typed; speech unavailable without a speech service; partner/aac pending adult confirmation; no preferences yet", { skip: SKIP }, async () => {
  const res = await get(parentToken);
  assert.equal(res.statusCode, 200, res.body);
  assert.equal(res.headers["cache-control"], "private, no-store");
  const body = res.json();
  assert.equal(body.contract, "baseline-access-states/1");
  assert.equal(body.learnerId, learnerId);
  const by = Object.fromEntries(body.modes.map((m: any) => [m.mode, m]));
  assert.deepEqual(Object.keys(by).sort(), ["aac", "keyboard", "partner", "readAloud", "speech", "touch"]);
  assert.equal(by.touch.state, "available");
  assert.equal(by.keyboard.state, "available");
  assert.equal(by.readAloud.state, "available");
  assert.equal(by.speech.state, "unavailable");
  assert.equal(by.speech.reason, "speech_service_not_configured");
  assert.equal(by.speech.retryable, false);
  assert.equal(by.partner.state, "pending_review");
  assert.equal(by.partner.reason, "adult_confirmation_required");
  assert.equal(by.aac.state, "pending_review");
  assert.equal(body.preferences, null);
  assert.equal(body.preferencesVersion, 0);
  assert.ok(["bank", "policy"].includes(body.constructRestrictions.source));
  for (const r of body.constructRestrictions.restrictions) {
    assert.equal(typeof r.construct, "string");
    assert.ok(Array.isArray(r.refuses));
  }
  assert.equal(body.speech.configured, false);
  // Rule A: nothing score-shaped on the wire.
  assert.ok(!/theta|"score"|difficulty/.test(res.body));
});

test("GET access-modes: authorization — the learner and their guardian may read; another learner may not; an unknown learner is not an existence oracle", { skip: SKIP }, async () => {
  assert.equal((await get(learnerToken)).statusCode, 200);
  assert.equal((await get(strangerToken)).statusCode, 403);
  assert.equal((await get(strangerToken, randomUUID())).statusCode, 403);
  assert.equal((await get(adminToken, randomUUID())).statusCode, 404);
  assert.equal((await app.inject({ method: "GET", url: `/api/assessment/baseline/access-modes?learnerId=${learnerId}` })).statusCode, 401);
});

test("PUT access-preferences is a write on the learner's behalf: a teacher or caregiver who may READ the learner is refused the write (run authority, not canAccessLearner)", { skip: SKIP }, async () => {
  const { signJWT } = await import("@aivo/security");
  const teacherId = randomUUID();
  const caregiverId = randomUUID();
  await db.execute(sql`INSERT INTO users (id, tenant_id, name, role, email) VALUES (${teacherId}, ${tenantId}, 'B14 Teacher', 'TEACHER', ${`b14-teacher-${teacherId}@example.test`})`);
  await db.execute(sql`INSERT INTO users (id, tenant_id, name, role, email) VALUES (${caregiverId}, ${tenantId}, 'B14 Caregiver', 'CAREGIVER', ${`b14-caregiver-${caregiverId}@example.test`})`);
  try {
    // An accepted teacher link (no school-proctoring policy) and a caregiver
    // progress-read grant: both pass canAccessLearner.
    await db.execute(sql`
      INSERT INTO learner_teachers (tenant_id, learner_id, teacher_email, teacher_user_id, invited_by, status, accepted_at)
      VALUES (${tenantId}, ${learnerId}, ${`b14-teacher-${teacherId}@example.test`}, ${teacherId}, ${parentId}, 'ACCEPTED', now())`);
    const [grant] = (await db.execute(sql`
      INSERT INTO learner_access_grants (tenant_id, learner_id, granted_by, user_id, relationship, invitation_source, status)
      VALUES (${tenantId}, ${learnerId}, ${parentId}, ${caregiverId}, 'caregiver', 'parent_invited', 'ACCEPTED')
      RETURNING id`)) as Array<{ id: string }>;
    await db.execute(sql`
      INSERT INTO access_grant_permissions (grant_id, permission_key, granted_by)
      VALUES (${grant.id}, 'caregiver.progress.view', ${parentId})`);
    const teacherToken = await signJWT({ sub: teacherId, role: "TEACHER", tenantId } as any);
    const caregiverToken = await signJWT({ sub: caregiverId, role: "CAREGIVER", tenantId } as any);
    const strangerParentToken = await signJWT({ sub: strangerParentId, role: "PARENT", tenantId } as any);

    for (const [who, token] of [["teacher", teacherToken], ["caregiver", caregiverToken]] as const) {
      assert.equal((await get(token)).statusCode, 200, `${who} may still read the access states`);
      const res = await put(token, { expectedVersion: 0, responseMode: "touch", readAloud: "always" });
      assert.equal(res.statusCode, 403, `${who}: ${res.body}`);
      assert.deepEqual(res.json(), {
        error: "assessment_capability_denied",
        code: "assessment_capability_denied",
        reason: "input_only_contributor",
        permitted: ["adult_instrument"],
        retryable: false,
      });
    }
    // No relationship at all: the plain 403 the contract names.
    const stranger = await put(strangerParentToken, { expectedVersion: 0, readAloud: "always" });
    assert.equal(stranger.statusCode, 403);
    assert.equal(stranger.json().code, "access_denied");

    const rows = (await db.execute(sql`SELECT 1 FROM learner_accessibility_prefs WHERE learner_id = ${learnerId}`)) as Array<unknown>;
    assert.equal(rows.length, 0, "a refused writer stores nothing");
    assert.equal((await auditRows()).length, 0, "and no preferences write is recorded");
  } finally {
    await db.execute(sql`DELETE FROM learner_teachers WHERE learner_id = ${learnerId}`);
    await db.execute(sql`DELETE FROM access_grant_permissions WHERE grant_id IN (SELECT id FROM learner_access_grants WHERE learner_id = ${learnerId})`);
    await db.execute(sql`DELETE FROM learner_access_grants WHERE learner_id = ${learnerId}`);
    await db.execute(sql`DELETE FROM users WHERE id IN (${teacherId}, ${caregiverId})`);
  }
});

test("PUT access-preferences: compare-and-set — create at 0, bump to 1, a stale writer gets 409 stale_version{currentVersion} and overwrites nothing", { skip: SKIP }, async () => {
  const missing = await put(parentToken, { responseMode: "touch", readAloud: "onRequest" });
  assert.equal(missing.statusCode, 400);
  assert.equal(missing.json().code, "expected_version_required");

  const created = await put(parentToken, { expectedVersion: 0, responseMode: "touch", readAloud: "onRequest" });
  assert.equal(created.statusCode, 200, created.body);
  assert.equal(created.json().preferencesVersion, 1);
  assert.equal(created.json().previousVersion, 0);
  assert.deepEqual({ ...created.json().preferences, updatedAt: undefined }, { responseMode: "touch", readAloud: "onRequest", updatedAt: undefined });
  assert.equal(created.headers.etag, '"1"');

  // Same client, version echoed via If-Match: read-aloud changes, version 2.
  const updated = await put(learnerToken, { readAloud: "always" }, { "if-match": '"1"' });
  assert.equal(updated.statusCode, 200, updated.body);
  assert.equal(updated.json().preferencesVersion, 2);
  assert.equal(updated.json().preferences.responseMode, "touch", "untouched field survives");
  assert.equal(updated.json().preferences.readAloud, "always");

  // Another device still holding version 1 is refused with the live version.
  const stale = await put(parentToken, { expectedVersion: 1, readAloud: "off" });
  assert.equal(stale.statusCode, 409, stale.body);
  assert.equal(stale.json().code, "stale_version");
  assert.equal(stale.json().currentVersion, 2);
  assert.equal(stale.json().retryable, true);
  const [row] = (await db.execute(sql`SELECT version, baseline_read_aloud FROM learner_accessibility_prefs WHERE learner_id = ${learnerId}`)) as Array<any>;
  assert.equal(row.version, 2);
  assert.equal(row.baseline_read_aloud, "always", "the stale write changed nothing");

  // A conflicting If-Match + body pair is refused before any read.
  const mismatch = await put(parentToken, { expectedVersion: 2, readAloud: "off" }, { "if-match": '"1"' });
  assert.equal(mismatch.statusCode, 400);
  assert.equal(mismatch.json().code, "expected_version_mismatch");
  assert.equal((await put(parentToken, { expectedVersion: 2, readAloud: "sometimes" })).json().code, "read_aloud_invalid");
  assert.equal((await put(parentToken, { expectedVersion: 2, responseMode: "telepathy" })).json().code, "response_mode_invalid");
  assert.equal((await put(parentToken, { expectedVersion: 2 })).json().code, "no_preference_fields");

  // GET reflects the stored choice and version.
  const after = await get(parentToken);
  assert.equal(after.json().preferencesVersion, 2);
  assert.equal(after.json().preferences.readAloud, "always");

  const writes = await auditRows();
  assert.ok(writes.some((r) => r.details.action === "created" && r.details.version === 1));
  assert.ok(writes.some((r) => r.details.action === "updated" && r.details.version === 2 && r.details.previousVersion === 1));
  // Each write records the run capability it was made under.
  assert.equal(writes.find((r) => r.details.action === "created")?.details.capability, "guardian_facilitator");
  assert.equal(writes.find((r) => r.details.action === "updated")?.details.capability, "learner_self");
  assert.ok(writes.some((r) => r.details.action === "refused" && r.details.reason === "stale_version" && r.details.currentVersion === 2));
});

test("PUT access-preferences: a pending_review or unavailable mode cannot become the primary response mode (409 mode_not_available), and is audited", { skip: SKIP }, async () => {
  const partner = await put(parentToken, { expectedVersion: 2, responseMode: "partner" });
  assert.equal(partner.statusCode, 409, partner.body);
  assert.equal(partner.json().code, "mode_not_available");
  assert.equal(partner.json().state, "pending_review");
  assert.equal(partner.json().reason, "adult_confirmation_required");
  assert.equal(partner.json().recovery.action, "adult_confirm_access_profile");

  const speech = await put(parentToken, { expectedVersion: 2, responseMode: "speech", microphonePermission: "granted" });
  assert.equal(speech.statusCode, 409, speech.body);
  assert.equal(speech.json().state, "unavailable");
  assert.equal(speech.json().reason, "speech_service_not_configured");

  const [row] = (await db.execute(sql`SELECT version, baseline_response_mode FROM learner_accessibility_prefs WHERE learner_id = ${learnerId}`)) as Array<any>;
  assert.equal(row.version, 2, "a refused mode never bumps the version");
  assert.equal(row.baseline_response_mode, "touch");
  const refused = await auditRows("refused");
  assert.ok(refused.some((r) => r.details.reason === "mode_not_available" && r.details.mode === "partner" && r.details.state === "pending_review"));
});

test("partner becomes available once the primary parent's canonical row records partner-assisted response; the PUT then admits it", { skip: SKIP }, async () => {
  await db.execute(sql`
    INSERT INTO parent_assessments
      (tenant_id, learner_id, submitted_by, submitter_relationship,
       verified_education_decision_authority, communication_mode,
       device_interaction, response_method, responses, completed_at)
    VALUES
      (${tenantId}, ${learnerId}, ${parentId}, 'parent',
       true, 'verbal', 'partner_assisted', 'partner_response', '{}'::jsonb, now())
  `);
  const res = await get(parentToken);
  const by = Object.fromEntries(res.json().modes.map((m: any) => [m.mode, m]));
  assert.equal(by.partner.state, "available", JSON.stringify(by.partner));
  assert.equal(by.partner.source, "primary_parent");
  assert.equal(by.partner.required, true);
  assert.equal(by.aac.state, "available", "partner_assisted device interaction is AAC evidence in the canonical derivation");

  const ok = await put(parentToken, { expectedVersion: 2, responseMode: "partner" });
  assert.equal(ok.statusCode, 200, ok.body);
  assert.equal(ok.json().preferencesVersion, 3);
  assert.equal(ok.json().preferences.responseMode, "partner");
  assert.deepEqual(ok.json().modeState, { mode: "partner", state: "available", source: "primary_parent" });
});

test("the legacy accessibility POST bumps the same version, so a baseline writer holding the old version is stale", { skip: SKIP }, async () => {
  const legacy = await app.inject({
    method: "POST",
    url: "/api/assessments/accessibility-preferences",
    headers: { authorization: `Bearer ${parentToken}` },
    payload: { learnerId, readAloud: true },
  });
  assert.equal(legacy.statusCode, 200, legacy.body);
  assert.equal(legacy.json().version, 4);
  const read = await app.inject({ method: "GET", url: `/api/assessments/accessibility-preferences/${learnerId}`, headers: { authorization: `Bearer ${parentToken}` } });
  assert.equal(read.json().version, 4);
  assert.equal(read.json().prefs.readAloud, true);
  const stale = await put(parentToken, { expectedVersion: 3, readAloud: "off" });
  assert.equal(stale.statusCode, 409);
  assert.equal(stale.json().currentVersion, 4);
  const fresh = await put(parentToken, { expectedVersion: 4, readAloud: "off" });
  assert.equal(fresh.statusCode, 200);
  assert.equal(fresh.json().preferencesVersion, 5);
});

test("start: a requested response mode whose state is not available is a typed 409 and opens NO session", { skip: SKIP }, async () => {
  const speech = await app.inject({
    method: "POST",
    url: `/api/baseline/${learnerId}/start`,
    headers: { authorization: `Bearer ${adminToken}` },
    payload: { gradeBand: "3", accessPreferences: { responseMode: "speech", microphonePermission: "granted", readAloud: "onRequest" } },
  });
  assert.equal(speech.statusCode, 409, speech.body);
  assert.equal(speech.json().code, "mode_not_available");
  assert.equal(speech.json().state, "unavailable");
  assert.equal(speech.json().reason, "speech_service_not_configured");
  assert.equal(speech.json().retryable, false);

  const sessions = (await db.execute(sql`SELECT count(*)::int AS n FROM adaptive_baseline_sessions WHERE learner_id = ${learnerId}`)) as Array<{ n: number }>;
  assert.equal(sessions[0].n, 0, "no session row for a refused mode");
  const blocked = (await db.execute(sql`
    SELECT details FROM audit_events WHERE event_type = 'BASELINE_START_BLOCKED' AND details->>'learnerId' = ${learnerId} AND details->>'blocker' = 'mode_not_available'
  `)) as Array<{ details: Record<string, unknown> }>;
  assert.ok(blocked.length >= 1);
  assert.equal(blocked[0].details.mode, "speech");

  // aac has no adult evidence for the stranger learner → pending_review refusal with recovery.
  await db.execute(sql`
    INSERT INTO consents (tenant_id, subject_id, subject_type, consent_type, granted, actor_id, actor_role, method)
    VALUES (${tenantId}, ${strangerLearnerId}, 'learner', 'child_data_collection', true, ${strangerParentId}, 'parent', 'in_app_attestation')
  `);
  await db.execute(sql`
    INSERT INTO parent_assessments
      (tenant_id, learner_id, submitted_by, submitter_relationship,
       verified_education_decision_authority, communication_mode,
       device_interaction, response_method, responses, completed_at)
    VALUES
      (${tenantId}, ${strangerLearnerId}, ${strangerParentId}, 'parent',
       true, 'verbal', 'independent', 'touch_select', '{}'::jsonb, now())
  `);
  const aac = await app.inject({
    method: "POST",
    url: `/api/baseline/${strangerLearnerId}/start`,
    headers: { authorization: `Bearer ${adminToken}` },
    payload: { gradeBand: "3", accessPreferences: { responseMode: "aac" } },
  });
  assert.equal(aac.statusCode, 409, aac.body);
  assert.equal(aac.json().state, "pending_review");
  assert.equal(aac.json().recovery.action, "adult_confirm_access_profile");
});

test("start: an available mode (partner, adult-confirmed) opens the run and records the admitting state; read-aloud suppression is marked exactly on decoding items", { skip: SKIP }, async () => {
  const start = await app.inject({
    method: "POST",
    url: `/api/baseline/${learnerId}/start`,
    headers: { authorization: `Bearer ${adminToken}` },
    payload: { gradeBand: "3", accessPreferences: { responseMode: "partner", readAloud: "always" } },
  });
  assert.equal(start.statusCode, 200, start.body);
  const body = start.json() as { sessionId: string; item: Record<string, unknown> | null; done: boolean };
  const [row] = (await db.execute(sql`SELECT state FROM adaptive_baseline_sessions WHERE id = ${body.sessionId}`)) as Array<{ state: any }>;
  assert.deepEqual(row.state.admittedModeState, { state: "available", source: "primary_parent" });
  assert.equal(row.state.readAloudRequested, true);
  assert.equal(row.state.accessPreferences.responseMode, "partner");

  // Walk the run: every served item carries the suppression marker iff its construct refuses read-aloud.
  let item = body.item;
  let done = body.done;
  let guard = 0;
  let served = 0;
  let suppressed = 0;
  const check = (it: Record<string, unknown>) => {
    served += 1;
    const refuses = it.area === "letter_sounds";
    assert.equal(it.readAloudSuppressed === "construct_restricted", refuses, JSON.stringify({ area: it.area, readAloudSuppressed: it.readAloudSuppressed }));
    if (refuses) {
      suppressed += 1;
      assert.equal(it.readAloudConstruct, "letter_sounds");
    }
  };
  while (!done && item && guard++ < 300) {
    check(item);
    const res = await app.inject({
      method: "POST",
      url: `/api/baseline/${learnerId}/respond`,
      headers: { authorization: `Bearer ${adminToken}` },
      payload: {
        sessionId: body.sessionId,
        servedActivityId: item.servedActivityId,
        ...(item.servedItemId ? { servedItemId: item.servedItemId } : {}),
        response: (item.choices as Array<{ id: string }> | undefined)?.[0]?.id ?? "0",
        responseTimeMs: 900,
        supported: item.support != null,
      },
    });
    assert.equal(res.statusCode, 200, res.body);
    const j = res.json() as { item: Record<string, unknown> | null; done: boolean };
    item = j.item;
    done = j.done;
  }
  assert.ok(served > 0, "at least one item was served");
  if (suppressed > 0) {
    // The frozen provenance rows record the suppression too.
    const rows = (await db.execute(sql`
      SELECT count(*)::int AS n FROM baseline_generated_items
       WHERE session_id = ${body.sessionId} AND accessibility_result->>'readAloudSuppressed' = 'construct_restricted'
    `)) as Array<{ n: number }>;
    assert.equal(rows[0].n, suppressed);
  }
});
