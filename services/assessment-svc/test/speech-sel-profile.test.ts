/**
 * Governed Speech / SEL sections (migration 0300, contract §2.3, §6, §9
 * Q5/Q6/P03-F5) — DB backed, through the REAL start → respond → finalize path
 * and the REAL family / care-team projectors against Postgres with the reviewed
 * v2 bank imported and the sections rollout knob on for the finalize legs. Under
 * AIVO_REQUIRE_DB_CERTIFICATION a missing bank / DB is a FAILURE, never a green
 * skip (test/helpers/db-gate.ts).
 *
 * Pinned guarantees:
 *   - a governed speech therapist assessment (therapy_discipline='speech') is
 *     composed into a `CommunicationProfile` on the revision: measure kind
 *     external_assessment, DESCRIPTIVE dimension levels, `slp` evidence source —
 *     and NO academic key, θ or SE anywhere in the section;
 *   - a structured adult behavioral observation + the SEL section's UNSCORED
 *     per-skill task counts compose a `SelProfile`: adult strengths and
 *     regulation-skill sources, supports, and `learnerTaskEvidence` counts —
 *     never a score, grade, strength or skill invented from the counts;
 *   - no governed speech assessment ⇒ `speech_profile` null and Speech coverage
 *     `unsupported`; SEL learner tasks alone ⇒ `provisional` (learner_tasks_only);
 *   - a governed adult SEL observation + learner tasks ⇒ SEL `sufficient`; a
 *     governed speech assessment ⇒ Speech `sufficient`;
 *   - the family view 2.0 surfaces communicationProfile + selProfile from the
 *     governed columns and still validates the contracts schema, with θ /
 *     academic keys never leaking into either section;
 *   - the care-team view surfaces the SEL supports/strengths and the
 *     communication dimensions a live teacher link is entitled to.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { sql } from "drizzle-orm";
import { dbSuiteDatabaseUrl } from "./helpers/db-gate.js";
import { findAcademicKeyPaths } from "@aivo/aivo-intelligence-contracts";

const URL = dbSuiteDatabaseUrl() ?? "";
const SKIP = !URL;

let app: FastifyInstance;
let db: any;
let adminToken = "";
const tenantId = randomUUID();
const learnerIds: string[] = [];
const userIds: string[] = [];
/** item_key → server truth (test-side only). */
const bank = new Map<string, { answer: string; choices: string[]; subject: string; grade: string | null }>();
const env: Record<string, string | undefined> = {};

function setEnv(name: string, value: string | undefined): void {
  if (!(name in env)) env[name] = process.env[name];
  if (value === undefined) delete process.env[name];
  else process.env[name] = value;
}

async function rows<T = any>(q: any): Promise<T[]> {
  return (await db.execute(q)) as T[];
}

async function seedLearner(grade = "3"): Promise<{ learnerId: string; parentId: string }> {
  const learnerId = randomUUID();
  const userId = randomUUID();
  const parentId = randomUUID();
  learnerIds.push(learnerId);
  userIds.push(userId, parentId);
  const parentEmail = `p-${parentId.slice(0, 8)}@x.test`;
  await db.execute(sql`INSERT INTO users (id, tenant_id, name, role) VALUES (${userId}, ${tenantId}, 'Learner User', 'LEARNER')`);
  await db.execute(sql`INSERT INTO users (id, tenant_id, name, email, role) VALUES (${parentId}, ${tenantId}, 'Parent User', ${parentEmail}, 'PARENT')`);
  await db.execute(sql`
    INSERT INTO learners (id, tenant_id, user_id, parent_id, name, grade_level)
    VALUES (${learnerId}, ${tenantId}, ${userId}, ${parentId}, 'Discovery Learner', ${grade})
  `);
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
  return { learnerId, parentId };
}

async function seedTeacher(learnerId: string, parentId: string): Promise<string> {
  const teacherId = randomUUID();
  userIds.push(teacherId);
  const email = `t-${teacherId.slice(0, 8)}@x.test`;
  await db.execute(
    sql`INSERT INTO users (id, tenant_id, name, email, role, email_verified) VALUES (${teacherId}, ${tenantId}, 'Teacher User', ${email}, 'TEACHER', true)`,
  );
  await db.execute(sql`
    INSERT INTO learner_teachers (tenant_id, learner_id, teacher_email, teacher_user_id, invited_by, status, accepted_at)
    VALUES (${tenantId}, ${learnerId}, ${email}, ${teacherId}, ${parentId}, 'ACCEPTED', now())
  `);
  return teacherId;
}

/** Seed a governed speech (SLP) therapist assessment for the learner. */
async function seedSpeechAssessment(
  learnerId: string,
  opts: {
    instrumentVersion?: string | null;
    areasOfFocus?: string[];
    strengths?: string[];
    communicationNotes?: string | null;
    recommendedAccommodations?: string[];
    completed?: boolean;
  } = {},
): Promise<void> {
  const areasOfFocus = JSON.stringify(opts.areasOfFocus ?? ["Receptive language comprehension", "Articulation of speech sounds"]);
  const strengths = JSON.stringify(opts.strengths ?? ["Expressive vocabulary"]);
  const accoms = JSON.stringify(opts.recommendedAccommodations ?? ["Extended processing time", "Visual supports"]);
  const completedAt = opts.completed === false ? null : new Date().toISOString();
  await db.execute(sql`
    INSERT INTO therapist_assessments
      (tenant_id, learner_id, therapy_discipline, areas_of_focus, strengths, challenges,
       communication_notes, regulation_strategies, recommended_accommodations, instrument_version, completed_at)
    VALUES
      (${tenantId}, ${learnerId}, 'speech', ${areasOfFocus}::jsonb, ${strengths}::jsonb, '[]'::jsonb,
       ${opts.communicationNotes ?? null}, '[]'::jsonb, ${accoms}::jsonb,
       ${opts.instrumentVersion === undefined ? "CELF-5@2.0" : opts.instrumentVersion}, ${completedAt})
  `);
}

/** Seed a governed behavioral therapist assessment (structured adult SEL source). */
async function seedBehavioralAssessment(
  learnerId: string,
  opts: {
    strengths?: string[];
    challenges?: string[];
    regulationStrategies?: string[];
    recommendedAccommodations?: string[];
    completed?: boolean;
  } = {},
): Promise<void> {
  const strengths = JSON.stringify(opts.strengths ?? ["Stays calm during transitions"]);
  const challenges = JSON.stringify(opts.challenges ?? ["Difficulty waiting for a turn"]);
  const reg = JSON.stringify(opts.regulationStrategies ?? ["First-then board"]);
  const accoms = JSON.stringify(opts.recommendedAccommodations ?? ["Scheduled movement breaks"]);
  const completedAt = opts.completed === false ? null : new Date().toISOString();
  await db.execute(sql`
    INSERT INTO therapist_assessments
      (tenant_id, learner_id, therapy_discipline, areas_of_focus, strengths, challenges,
       regulation_strategies, recommended_accommodations, completed_at)
    VALUES
      (${tenantId}, ${learnerId}, 'behavioral', '[]'::jsonb, ${strengths}::jsonb, ${challenges}::jsonb,
       ${reg}::jsonb, ${accoms}::jsonb, ${completedAt})
  `);
}

type Item = { servedActivityId: string; servedItemId?: string; support?: unknown; section?: string; prompt?: string };

function responseFor(item: Item, correct: boolean): string {
  const key = bank.get(item.servedActivityId);
  assert.ok(key, `served item ${item.servedActivityId} is in the imported bank`);
  return correct ? key.answer : key.choices.find((c) => c !== key.answer)!;
}

async function start(learnerId: string) {
  return app.inject({ method: "POST", url: `/api/baseline/${learnerId}/start`, headers: { authorization: `Bearer ${adminToken}` }, payload: {} });
}

async function respond(learnerId: string, sessionId: string, item: Item, correct: boolean) {
  return app.inject({
    method: "POST",
    url: `/api/baseline/${learnerId}/respond`,
    headers: { authorization: `Bearer ${adminToken}` },
    payload: {
      sessionId,
      servedActivityId: item.servedActivityId,
      ...(item.servedItemId ? { servedItemId: item.servedItemId } : {}),
      response: responseFor(item, correct),
      responseTimeMs: 1500,
      supported: item.support != null,
    },
  });
}

/** Drive a bundle to completion (alternating answers), then return its session id. */
async function driveToCompletion(learnerId: string): Promise<string> {
  const s = await start(learnerId);
  assert.equal(s.statusCode, 200, s.body);
  const sj = s.json() as { sessionId: string; item?: Item; done: boolean };
  let item = sj.item;
  let done = sj.done;
  let index = 0;
  while (!done && item && index < 400) {
    const res = await respond(learnerId, sj.sessionId, item, index % 2 === 0);
    assert.equal(res.statusCode, 200, res.body);
    const j = res.json() as { item?: Item; done: boolean };
    item = j.item;
    done = j.done;
    index += 1;
  }
  assert.ok(done, "the bundle ran to completion");
  return sj.sessionId;
}

async function finalize(learnerId: string, sessionId: string) {
  const res = await app.inject({
    method: "POST",
    url: `/api/baseline/${learnerId}/finalize`,
    headers: { authorization: `Bearer ${adminToken}` },
    payload: { sessionId },
  });
  assert.equal(res.statusCode, 200, res.body);
  return res;
}

/** The persisted revision row a finalize wrote for a session. */
async function finalizedRevision(sessionId: string): Promise<any> {
  const [rev] = await rows(sql`SELECT * FROM learner_adaptive_profiles WHERE source_baseline_session_id = ${sessionId}`);
  assert.ok(rev, "a revision was written by finalize");
  return rev;
}

async function familyView(learnerId: string, parentId: string): Promise<any> {
  const { signJWT } = await import("@aivo/security");
  const token = await signJWT({ sub: parentId, role: "PARENT", tenantId } as any);
  const res = await app.inject({
    method: "GET",
    url: `/api/assessments/learner/${learnerId}/profile/family-view`,
    headers: { authorization: `Bearer ${token}` },
  });
  assert.equal(res.statusCode, 200, res.body);
  const { familyLearningProfileViewV2_1Schema } = await import("@aivo/aivo-intelligence-contracts/schema");
  const parsed = familyLearningProfileViewV2_1Schema.safeParse(res.json());
  assert.ok(parsed.success, parsed.success ? "" : JSON.stringify(parsed.error.issues));
  return { res, body: res.json() as any };
}

async function careTeamView(learnerId: string, teacherId: string): Promise<any> {
  const { signJWT } = await import("@aivo/security");
  const token = await signJWT({ sub: teacherId, role: "TEACHER", tenantId } as any);
  const res = await app.inject({
    method: "GET",
    url: `/api/assessments/learner/${learnerId}/profile/care-team-view`,
    headers: { authorization: `Bearer ${token}` },
  });
  return res;
}

/** Every string key anywhere in `value` (nested objects and arrays). */
function keysDeep(value: unknown, out = new Set<string>()): Set<string> {
  if (Array.isArray(value)) value.forEach((v) => keysDeep(v, out));
  else if (value !== null && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) {
      out.add(k);
      keysDeep(v, out);
    }
  }
  return out;
}

before(async () => {
  if (SKIP) return;
  setEnv("AIVO_FEATURE_ADAPTIVE_BASELINE_V2", "true");
  setEnv("AIVO_BASELINE_DISCOVERY_SECTIONS", "1");
  setEnv("AIVO_BASELINE_ESTIMATOR", undefined);
  const { createDb } = await import("@aivo/db");
  const { signJWT, initKeys } = await import("@aivo/security");
  const { buildApp } = await import("../src/index.js");
  const { clearBankCacheForTest } = await import("../src/services/assessment-bank-db.js");
  await initKeys();
  db = createDb(URL);
  app = await buildApp(db);
  await app.ready();
  clearBankCacheForTest();
  await db.execute(sql`INSERT INTO tenants (id, name, type) VALUES (${tenantId}, 'Speech/SEL Producer Tenant', 'B2C_FAMILY')`);
  adminToken = await signJWT({ sub: randomUUID(), role: "PLATFORM_ADMIN", tenantId } as any);
  const keys = await rows<{ item_key: string; answer_key: string; choices: Array<{ id: string }>; subject: string; grade_band: string | null }>(
    sql`SELECT i.item_key, i.answer_key, i.choices, i.subject, i.grade_band
          FROM assessment_bank_items i JOIN assessment_bank_versions v ON v.id = i.bank_version_id
         WHERE v.bank_id = 'baseline-core'`,
  );
  assert.ok(keys.length > 0, "the reviewed v2 bank is imported (run pnpm assessment:bank:import:v2)");
  for (const k of keys) {
    bank.set(k.item_key, { answer: k.answer_key, choices: k.choices.map((c) => c.id), subject: k.subject, grade: k.grade_band });
  }
});

after(async () => {
  if (SKIP) return;
  for (const [name, value] of Object.entries(env)) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
  const { clearBankCacheForTest } = await import("../src/services/assessment-bank-db.js");
  clearBankCacheForTest();
  const ids = learnerIds;
  const cleanups = [
    sql`DELETE FROM notification_tasks WHERE learner_id = ANY(${ids}::uuid[])`,
    sql`DELETE FROM learner_profile_acknowledgements WHERE learner_id = ANY(${ids}::uuid[])`,
    sql`DELETE FROM learner_skill_mastery WHERE learner_id = ANY(${ids}::uuid[])`,
    sql`DELETE FROM learner_adaptive_profiles WHERE learner_id = ANY(${ids}::uuid[])`,
    sql`DELETE FROM assessment_bundle_snapshots WHERE learner_id = ANY(${ids}::uuid[])`,
    sql`DELETE FROM assessment_evidence WHERE learner_id = ANY(${ids}::uuid[])`,
    sql`DELETE FROM therapist_assessments WHERE learner_id = ANY(${ids}::uuid[])`,
    sql`DELETE FROM learner_profiles WHERE learner_id = ANY(${ids}::uuid[])`,
    sql`DELETE FROM baseline_readiness_snapshots WHERE learner_id = ANY(${ids}::uuid[])`,
    sql`DELETE FROM baseline_generated_items WHERE learner_id = ANY(${ids}::uuid[])`,
    sql`DELETE FROM access_barrier_events WHERE learner_id = ANY(${ids}::uuid[])`,
    sql`DELETE FROM adaptive_baseline_sessions WHERE learner_id = ANY(${ids}::uuid[])`,
    sql`DELETE FROM baseline_requirement_evidence_links WHERE requirement_id IN (SELECT id FROM baseline_requirements WHERE learner_id = ANY(${ids}::uuid[]))`,
    sql`DELETE FROM baseline_requirements WHERE learner_id = ANY(${ids}::uuid[])`,
    sql`DELETE FROM baseline_requirement_sets WHERE learner_id = ANY(${ids}::uuid[])`,
    sql`DELETE FROM adaptive_event_outbox WHERE learner_id = ANY(${ids}::uuid[])`,
    sql`DELETE FROM brain_clone_job_events WHERE learner_id = ANY(${ids}::uuid[])`,
    sql`DELETE FROM brain_clone_jobs WHERE learner_id = ANY(${ids}::uuid[])`,
    sql`DELETE FROM parent_assessments WHERE learner_id = ANY(${ids}::uuid[])`,
    sql`DELETE FROM brain_profile_changes WHERE learner_id = ANY(${ids}::uuid[])`,
    sql`DELETE FROM learner_teachers WHERE learner_id = ANY(${ids}::uuid[])`,
    sql`DELETE FROM learners WHERE id = ANY(${ids}::uuid[])`,
    sql`DELETE FROM users WHERE id = ANY(${userIds}::uuid[])`,
    sql`DELETE FROM tenants WHERE id = ${tenantId}`,
  ];
  for (const q of cleanups) {
    try {
      await db.execute(q);
    } catch {
      /* best-effort cleanup */
    }
  }
  await app.close();
});

test("real finalize: a governed speech assessment composes a CommunicationProfile (external_assessment, descriptive dimensions, slp) with no academic key or θ", { skip: SKIP }, async () => {
  const { learnerId } = await seedLearner("3");
  await seedSpeechAssessment(learnerId, {
    instrumentVersion: "CELF-5@2.0",
    areasOfFocus: ["Receptive language comprehension", "Articulation of speech sounds"],
    strengths: ["Expressive vocabulary"],
    recommendedAccommodations: ["Extended processing time"],
  });
  const sessionId = await driveToCompletion(learnerId);
  await finalize(learnerId, sessionId);
  const rev = await finalizedRevision(sessionId);
  const speech = rev.speech_profile;
  assert.ok(speech, "speech_profile was written");
  assert.equal(speech.measure.kind, "external_assessment");
  assert.equal(speech.measure.id, "CELF-5");
  assert.equal(speech.measure.version, "2.0");
  assert.deepEqual(speech.evidence.sources, ["slp"]);
  assert.equal(speech.evidence.taskCount, 0);
  const byKey = new Map(speech.dimensions.map((d: any) => [d.key, d]));
  assert.equal(byKey.get("receptive")?.level, "area_of_focus");
  assert.equal(byKey.get("receptive")?.independent, false);
  assert.equal(byKey.get("speech_sounds")?.level, "area_of_focus");
  assert.equal(byKey.get("expressive")?.level, "strength");
  assert.equal(byKey.get("expressive")?.independent, true);
  assert.deepEqual(speech.supports, ["Extended processing time"]);
  // No academic key, θ, SE or grade anywhere in the section.
  assert.deepEqual(findAcademicKeyPaths(speech), []);
  for (const forbidden of ["theta", "standardError", "score", "grade", "gradeLevel", "percentile"]) {
    assert.equal(keysDeep(speech).has(forbidden), false, `${forbidden} leaked into speech_profile`);
  }
});

test("real finalize: a structured adult behavioral observation + unscored SEL task counts compose a SelProfile — never a score or a grade", { skip: SKIP }, async () => {
  const { learnerId } = await seedLearner("3");
  await seedBehavioralAssessment(learnerId, {
    strengths: ["Stays calm during transitions"],
    challenges: ["Difficulty waiting for a turn"],
    regulationStrategies: ["First-then board"],
    recommendedAccommodations: ["Scheduled movement breaks"],
  });
  const sessionId = await driveToCompletion(learnerId);
  await finalize(learnerId, sessionId);
  const rev = await finalizedRevision(sessionId);
  const sel = rev.sel_profile;
  assert.ok(sel, "sel_profile was written");
  assert.deepEqual(sel.strengths, ["Stays calm during transitions"]);
  const regulation = sel.skills.find((s: any) => s.key === "regulation");
  assert.ok(regulation, "the regulation skill is present");
  assert.equal(regulation.description, null, "no description is invented from the structured lists");
  assert.equal(regulation.sources.length, 1);
  assert.equal(regulation.sources[0].role, "therapist");
  assert.equal(regulation.sources[0].setting, "clinic");
  for (const key of ["emotional_awareness", "social_interaction"]) {
    const skill = sel.skills.find((s: any) => s.key === key);
    assert.equal(skill.description, null, `${key} has no invented description`);
    assert.deepEqual(skill.sources, [], `${key} has no adult source`);
  }
  assert.ok(sel.supports.includes("First-then board"));
  assert.ok(sel.supports.includes("Scheduled movement breaks"));
  // Unscored learner task counts rode along — counts only, keyed by contract SEL keys.
  assert.ok(sel.learnerTaskEvidence, "learnerTaskEvidence is present");
  assert.ok(sel.learnerTaskEvidence.tasksResponded > 0, "SEL tasks were responded to");
  for (const key of Object.keys(sel.learnerTaskEvidence.bySkill)) {
    assert.ok(["emotional_awareness", "regulation", "social_interaction"].includes(key), `bySkill key ${key} is a contract SEL key`);
  }
  // Never a score, grade or academic key on the wire.
  assert.deepEqual(findAcademicKeyPaths(sel), []);
});

test("real finalize with no governed evidence: speech_profile null; SEL learner tasks alone are provisional (learner_tasks_only), Speech unsupported", { skip: SKIP }, async () => {
  const { learnerId } = await seedLearner("3");
  const sessionId = await driveToCompletion(learnerId);
  await finalize(learnerId, sessionId);
  const rev = await finalizedRevision(sessionId);
  assert.equal(rev.speech_profile, null, "no governed speech assessment ⇒ speech_profile null");
  // SEL section ran (learner tasks) but no adult observation → task evidence only.
  assert.ok(rev.sel_profile, "sel_profile carries the learner task evidence");
  assert.deepEqual(rev.sel_profile.strengths, []);
  assert.ok(rev.sel_profile.learnerTaskEvidence.tasksResponded > 0);
  const areas = new Map(rev.discovery_coverage.areas.map((a: any) => [a.key, a]));
  assert.equal(areas.get("speech").state, "unsupported");
  assert.equal(areas.get("speech").reason, "no_reviewed_speech_tasks");
  assert.equal(areas.get("sel").state, "provisional");
  assert.equal(areas.get("sel").reason, "learner_tasks_only");
});

test("coverage: a governed adult SEL observation + learner tasks make SEL sufficient; a governed speech assessment makes Speech sufficient", { skip: SKIP }, async () => {
  const { learnerId } = await seedLearner("3");
  await seedSpeechAssessment(learnerId, {});
  await seedBehavioralAssessment(learnerId, {});
  const sessionId = await driveToCompletion(learnerId);
  await finalize(learnerId, sessionId);
  const rev = await finalizedRevision(sessionId);
  const areas = new Map(rev.discovery_coverage.areas.map((a: any) => [a.key, a]));
  assert.equal(areas.get("sel").state, "sufficient");
  assert.equal(areas.get("sel").reason, "learner_and_adult_evidence");
  assert.equal(areas.get("speech").state, "sufficient");
  assert.equal(areas.get("speech").reason, "external_evidence_governed");
});

test("family view 2.0 surfaces communicationProfile + selProfile from the governed columns, validates, and never leaks θ / academic keys", { skip: SKIP }, async () => {
  const { learnerId, parentId } = await seedLearner("3");
  await seedSpeechAssessment(learnerId, {});
  await seedBehavioralAssessment(learnerId, {});
  const sessionId = await driveToCompletion(learnerId);
  await finalize(learnerId, sessionId);
  const { res, body } = await familyView(learnerId, parentId);
  assert.equal(res.headers["cache-control"], "private, no-store");
  assert.ok(body.communicationProfile, "communicationProfile surfaced");
  assert.equal(body.communicationProfile.measure.kind, "external_assessment");
  assert.ok(body.selProfile, "selProfile surfaced");
  assert.ok(body.selProfile.learnerTaskEvidence.tasksResponded > 0);
  // θ / academic keys never reach either governed section.
  assert.deepEqual(findAcademicKeyPaths(body.communicationProfile), []);
  assert.deepEqual(findAcademicKeyPaths(body.selProfile), []);
  for (const forbidden of ["theta", "standardError"]) {
    assert.equal(keysDeep(body.communicationProfile).has(forbidden), false);
    assert.equal(keysDeep(body.selProfile).has(forbidden), false);
  }
});

test("care-team view surfaces the SEL supports/strengths and communication dimensions a live teacher link is entitled to", { skip: SKIP }, async () => {
  const { learnerId, parentId } = await seedLearner("3");
  const teacherId = await seedTeacher(learnerId, parentId);
  await seedSpeechAssessment(learnerId, {});
  await seedBehavioralAssessment(learnerId, {});
  const sessionId = await driveToCompletion(learnerId);
  await finalize(learnerId, sessionId);
  const res = await careTeamView(learnerId, teacherId);
  assert.equal(res.statusCode, 200, res.body);
  const body = res.json() as any;
  assert.ok(body.communication, "communication section surfaced");
  assert.ok(body.communication.dimensions.length > 0, "communication dimensions surfaced for the teacher tier");
  assert.equal(body.communication.measureId, "CELF-5");
  assert.ok(body.sel, "sel section surfaced");
  assert.ok(body.sel.supports.length > 0, "sel supports surfaced");
  assert.ok(Array.isArray(body.sel.strengths), "sel strengths surfaced for the teacher tier");
});
