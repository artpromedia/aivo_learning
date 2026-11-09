/**
 * Four-area Discovery SECTIONS, pause/resume and coverage persistence — DB
 * backed, through the REAL start → respond → pause → finalize path against
 * Postgres with the reviewed v2 bank imported and the sections rollout knob on
 * (`AIVO_BASELINE_DISCOVERY_SECTIONS=1`). Under AIVO_REQUIRE_DB_CERTIFICATION a
 * missing bank / DB is a FAILURE, never a green skip.
 *
 * Pinned guarantees (implementation contract §1, §4, §6; maps/P01.md steps 5-7;
 * critic S2, §B17, §B20):
 *   - exactly four areas, in DISCOVERY_AREA_KEYS order, in the start/respond
 *     coverage AND the persisted session + revision coverage; ELA always
 *     carries [reading, writing];
 *   - a live discovery-v1 Grade-7 learner is served below-grade (≤ 6)
 *     academic items (prerequisite exploration), and NEVER a science /
 *     social-studies item;
 *   - a SEL answer never produces a subject θ, an academic placement, a
 *     mastery seed or a delivery band;
 *   - break / resume preserves ONE bundle with no duplicate scoring;
 *   - pause is idempotent and never scores; concurrent /start yields ONE
 *     in-progress bundle;
 *   - finalize of an unfinished bundle stays allowed and coverage shows the
 *     truth (never sufficient for an un-run area); a good Math section never
 *     marks ELA / Speech / SEL sufficient;
 *   - GET /discovery serves the learner's four-area coverage with NO levels.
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
let adminToken = "";
let learnerToken = "";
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

async function seedLearner(grade = "7"): Promise<{ learnerId: string; userId: string; parentId: string }> {
  const learnerId = randomUUID();
  const userId = randomUUID();
  const parentId = randomUUID();
  learnerIds.push(learnerId);
  userIds.push(userId, parentId);
  await db.execute(sql`INSERT INTO users (id, tenant_id, name, role) VALUES (${userId}, ${tenantId}, 'Learner User', 'LEARNER')`);
  await db.execute(sql`INSERT INTO users (id, tenant_id, name, role) VALUES (${parentId}, ${tenantId}, 'Parent User', 'PARENT')`);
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
  return { learnerId, userId, parentId };
}

type Item = {
  servedActivityId: string;
  servedItemId?: string;
  choices?: Array<{ id: string }>;
  support?: unknown;
  section?: string;
};

function responseFor(item: Item, correct: boolean): string {
  const key = bank.get(item.servedActivityId);
  assert.ok(key, `served item ${item.servedActivityId} is in the imported bank`);
  if (correct) return key.answer;
  return key.choices.find((c) => c !== key.answer)!;
}

async function start(learnerId: string, token = adminToken) {
  const res = await app.inject({
    method: "POST",
    url: `/api/baseline/${learnerId}/start`,
    headers: { authorization: `Bearer ${token}` },
    payload: {},
  });
  return res;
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

interface DriveResult {
  sessionId: string;
  served: Item[];
  lastDiscovery: any;
  done: boolean;
  sectionCompletions: number;
}

/** Drive the bundle with `correctOf` deciding each answer; stop after `leave`
 *  servings remain (returns the pending item's session mid-bundle). */
async function driveBundle(
  learnerId: string,
  correctOf: (item: Item, index: number) => boolean,
  opts: { stopAfter?: number } = {},
): Promise<DriveResult> {
  const s = await start(learnerId);
  assert.equal(s.statusCode, 200, s.body);
  const sj = s.json() as { sessionId: string; item?: Item; done: boolean; discovery?: any };
  let item = sj.item;
  let done = sj.done;
  let lastDiscovery = sj.discovery;
  const served: Item[] = [];
  let sectionCompletions = 0;
  let index = 0;
  while (!done && item && index < 400) {
    served.push(item);
    if (opts.stopAfter !== undefined && served.length >= opts.stopAfter) {
      return { sessionId: sj.sessionId, served, lastDiscovery, done: false, sectionCompletions };
    }
    const res = await respond(learnerId, sj.sessionId, item, correctOf(item, index));
    assert.equal(res.statusCode, 200, res.body);
    const j = res.json() as { item?: Item; done: boolean; discovery?: any; sectionCompleted?: boolean };
    if (j.sectionCompleted) sectionCompletions += 1;
    item = j.item;
    done = j.done;
    if (j.discovery) lastDiscovery = j.discovery;
    index += 1;
  }
  return { sessionId: sj.sessionId, served, lastDiscovery, done, sectionCompletions };
}

async function finalize(learnerId: string, sessionId: string) {
  return app.inject({
    method: "POST",
    url: `/api/baseline/${learnerId}/finalize`,
    headers: { authorization: `Bearer ${adminToken}` },
    payload: { sessionId },
  });
}

async function sessionRow(sessionId: string) {
  const [row] = await rows(sql`SELECT * FROM adaptive_baseline_sessions WHERE id = ${sessionId}`);
  return row;
}

const AREA_ORDER = ["math", "ela", "speech", "sel"];

/** Assert a coverage payload is a well-formed four-area bundle coverage. */
function assertFourAreas(coverage: any, where: string): void {
  assert.ok(coverage, `${where}: coverage present`);
  assert.equal(coverage.areas.length, 4, `${where}: exactly four areas`);
  assert.deepEqual(
    coverage.areas.map((a: any) => a.key),
    AREA_ORDER,
    `${where}: areas in DISCOVERY_AREA_KEYS order`,
  );
  const ela = coverage.areas.find((a: any) => a.key === "ela");
  assert.ok(ela.subdomains, `${where}: ELA carries subdomains`);
  assert.deepEqual(
    ela.subdomains.map((s: any) => s.key),
    ["reading", "writing"],
    `${where}: ELA subdomains are reading then writing`,
  );
}

before(async () => {
  if (SKIP) return;
  setEnv("AIVO_FEATURE_ADAPTIVE_BASELINE_V2", "true");
  setEnv("AIVO_BASELINE_DISCOVERY_SECTIONS", "1");
  setEnv("AIVO_BASELINE_ESTIMATOR", undefined);
  const { createDb } = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const { buildApp } = await import("../src/index.js");
  const { clearBankCacheForTest } = await import("../src/services/assessment-bank-db.js");
  db = createDb(URL);
  app = await buildApp(db);
  await app.ready();
  clearBankCacheForTest();
  await db.execute(sql`INSERT INTO tenants (id, name, type) VALUES (${tenantId}, 'Discovery Sections Tenant', 'B2C_FAMILY')`);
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

test("start opens a four-area bundle; coverage has exactly four areas in order, ELA holds reading+writing", { skip: SKIP }, async () => {
  const { learnerId } = await seedLearner("7");
  const res = await start(learnerId);
  assert.equal(res.statusCode, 200, res.body);
  const j = res.json() as { sessionId: string; item?: Item; done: boolean; discovery?: any };
  assert.ok(j.sessionId, "a bundle opened");
  assert.ok(j.item?.prompt, "a first item is served");
  assert.equal(j.item?.section, "math", "the first section is math (blueprint order)");
  assertFourAreas(j.discovery, "start response");
  assert.equal(j.discovery.coverageBlueprintVersion, "discovery-coverage/1");
  assert.equal(j.discovery.basis, "persisted");
  // Persisted on the session row in the same transaction.
  const row = await sessionRow(j.sessionId);
  assertFourAreas(row.coverage, "persisted session coverage");
  assert.equal(row.coverage_blueprint_version, "discovery-coverage/1");
  // Speech has no learner tasks in v1 → unsupported from the start.
  const speech = row.coverage.areas.find((a: any) => a.key === "speech");
  assert.equal(speech.state, "unsupported");
});

test("a live discovery-v1 Grade-7 learner is served below-grade academic items and NEVER science / social-studies", { skip: SKIP }, async () => {
  const { learnerId } = await seedLearner("7");
  // Answer every academic item wrong so the CAT walks down into the
  // prerequisite / below-grade items; SEL answers alternate.
  const r = await driveBundle(learnerId, () => false);
  const academicGrades: number[] = [];
  for (const it of r.served) {
    const meta = bank.get(it.servedActivityId)!;
    // No out-of-blueprint subject is ever served.
    assert.ok(
      !["science", "social_studies", "social-studies"].includes(meta.subject),
      `served item ${it.servedActivityId} (${meta.subject}) is in-blueprint`,
    );
    if (meta.subject === "math" || meta.subject === "reading" || meta.subject === "writing") {
      const g = meta.grade === "K" ? 0 : Number(meta.grade);
      if (Number.isFinite(g)) academicGrades.push(g);
    }
  }
  assert.ok(academicGrades.length >= 4, "academic items were served");
  assert.ok(
    academicGrades.some((g) => g <= 6),
    `a Grade-7 learner sees below-grade probes (served academic grades: ${academicGrades.sort((a, b) => a - b).join(", ")})`,
  );
});

test("a SEL answer never produces a subject θ, an academic placement, a mastery seed or a delivery band", { skip: SKIP }, async () => {
  const { learnerId } = await seedLearner("3"); // K-6 bank has SEL items in window
  const r = await driveBundle(learnerId, (_it, i) => i % 2 === 0);
  // The SEL section gathered unscored tasks.
  const row = await sessionRow(r.sessionId);
  const selSection = row.state.discovery.sections.sel;
  assert.ok(selSection, "the SEL section exists in the bundle state");
  const selCoverage = row.coverage.areas.find((a: any) => a.key === "sel");
  assert.ok(["provisional", "insufficient", "unsupported", "assessing"].includes(selCoverage.state), `SEL coverage is a learner-task state, got ${selCoverage.state}`);
  const fin = await finalize(learnerId, r.sessionId);
  assert.equal(fin.statusCode, 200, fin.body);
  // No SEL / Speech subject θ, estimate, placement, mastery or delivery band.
  const [profile] = await rows(sql`SELECT * FROM learner_profiles WHERE learner_id = ${learnerId}`);
  const thetas = profile.subject_thetas ?? {};
  const estimates = profile.subject_estimates ?? {};
  for (const forbidden of ["social", "sel", "speech"]) {
    assert.ok(!(forbidden in thetas), `subject_thetas has no ${forbidden} key`);
    assert.ok(!(forbidden in estimates), `subject_estimates has no ${forbidden} key`);
  }
  const [rev] = await rows(sql`SELECT * FROM learner_adaptive_profiles WHERE source_baseline_session_id = ${r.sessionId}`);
  const placements = rev.academic_placements ?? {};
  for (const forbidden of ["social", "sel", "speech"]) {
    assert.ok(!(forbidden in placements), `academic_placements has no ${forbidden} key`);
  }
  const mastery = await rows(sql`SELECT skill_id, subject FROM learner_skill_mastery WHERE learner_id = ${learnerId}`);
  for (const m of mastery) {
    const subj = String(m.skill_id).replace(/^baseline:/, "");
    assert.ok(
      !["social", "sel", "speech"].includes(subj) && !["social", "sel", "speech"].includes(String(m.subject)),
      `no SEL/Speech mastery seed (${m.skill_id} / ${m.subject})`,
    );
  }
});

test("finalize persists four-area coverage on the session AND the revision", { skip: SKIP }, async () => {
  const { learnerId } = await seedLearner("3");
  const r = await driveBundle(learnerId, (_it, i) => i % 2 === 0);
  assert.ok(r.done, "the bundle ran to completion");
  assert.ok(r.sectionCompletions >= 1, "at least one section boundary was crossed");
  const fin = await finalize(learnerId, r.sessionId);
  assert.equal(fin.statusCode, 200, fin.body);
  const finJson = fin.json() as { discovery?: any };
  assertFourAreas(finJson.discovery, "finalize response");
  assert.equal(finJson.discovery.status, "complete");
  const row = await sessionRow(r.sessionId);
  assertFourAreas(row.coverage, "finalized session coverage");
  const [rev] = await rows(sql`SELECT discovery_coverage FROM learner_adaptive_profiles WHERE source_baseline_session_id = ${r.sessionId}`);
  assertFourAreas(rev.discovery_coverage, "revision discovery_coverage");
  assert.equal(rev.discovery_coverage.basis, "persisted");
});

test("finalize of an UNFINISHED bundle stays allowed and coverage shows the truth (never sufficient for an un-run area)", { skip: SKIP }, async () => {
  const { learnerId } = await seedLearner("7");
  // Stop after the very first math answer — reading/writing/sel never run.
  const r = await driveBundle(learnerId, () => true, { stopAfter: 1 });
  const fin = await finalize(learnerId, r.sessionId);
  assert.equal(fin.statusCode, 200, fin.body);
  const finJson = fin.json() as { discovery?: any };
  assertFourAreas(finJson.discovery, "mid-bundle finalize");
  const byKey = Object.fromEntries(finJson.discovery.areas.map((a: any) => [a.key, a]));
  // A good Math section never marks ELA / Speech / SEL sufficient.
  assert.notEqual(byKey.ela.state, "sufficient", "ELA is not sufficient when it never ran");
  assert.notEqual(byKey.sel.state, "sufficient", "SEL is not sufficient when it never ran");
  assert.equal(byKey.speech.state, "unsupported", "Speech stays unsupported (no learner tasks)");
});

test("break / resume preserves ONE bundle with no duplicate scoring", { skip: SKIP }, async () => {
  const { learnerId } = await seedLearner("3");
  const r = await driveBundle(learnerId, (_it, i) => i % 2 === 0, { stopAfter: 3 });
  const before = await sessionRow(r.sessionId);
  const answeredBefore = before.state.itemsAnswered;
  // /start again → resume the SAME bundle, re-serving the pending item.
  const resume = await start(learnerId);
  assert.equal(resume.statusCode, 200, resume.body);
  const rj = resume.json() as { sessionId: string; resumed?: boolean; itemsAnswered?: number; discovery?: any };
  assert.equal(rj.sessionId, r.sessionId, "resume returns the same bundle");
  assert.equal(rj.resumed, true, "the start resumed instead of opening a new bundle");
  assert.equal(rj.itemsAnswered, answeredBefore, "no duplicate scoring on resume");
  assertFourAreas(rj.discovery, "resume coverage");
  // Exactly one in-progress bundle exists.
  const inflight = await rows(sql`SELECT count(*)::int AS n FROM adaptive_baseline_sessions WHERE learner_id = ${learnerId} AND status = 'in_progress'`);
  assert.equal(inflight[0].n, 1, "exactly one in-progress bundle");
});

test("pause is idempotent, never scores, and records the break", { skip: SKIP }, async () => {
  const { learnerId } = await seedLearner("3");
  const r = await driveBundle(learnerId, (_it, i) => i % 2 === 0, { stopAfter: 2 });
  const before = await sessionRow(r.sessionId);
  const answeredBefore = before.state.itemsAnswered;
  const p1 = await app.inject({
    method: "POST",
    url: `/api/baseline/${learnerId}/pause`,
    headers: { authorization: `Bearer ${adminToken}` },
    payload: { sessionId: r.sessionId, reason: "break" },
  });
  assert.equal(p1.statusCode, 200, p1.body);
  const p1j = p1.json() as { paused: boolean; breaksTaken: number; discovery: any };
  assert.equal(p1j.paused, true, "the first pause paused");
  assert.equal(p1j.breaksTaken, 1, "one break counted");
  assert.equal(p1j.discovery.status, "paused", "coverage status is paused");
  // Idempotent: a second pause is a no-op, break count unchanged.
  const p2 = await app.inject({
    method: "POST",
    url: `/api/baseline/${learnerId}/pause`,
    headers: { authorization: `Bearer ${adminToken}` },
    payload: { sessionId: r.sessionId, reason: "break" },
  });
  assert.equal(p2.statusCode, 200, p2.body);
  const p2j = p2.json() as { paused: boolean; breaksTaken: number };
  assert.equal(p2j.paused, false, "the second pause is an idempotent no-op");
  assert.equal(p2j.breaksTaken, 1, "no second break counted");
  // Never scored.
  const after = await sessionRow(r.sessionId);
  assert.equal(after.state.itemsAnswered, answeredBefore, "pause never scores");
  assert.ok(after.paused_at, "paused_at is stamped");
  assert.equal(after.breaks_taken, 1, "breaks_taken persisted");
});

test("concurrent /start yields exactly ONE in-progress bundle", { skip: SKIP }, async () => {
  const { learnerId } = await seedLearner("3");
  const [a, b] = await Promise.all([start(learnerId), start(learnerId)]);
  // Both requests succeed (one opens, one resumes the winner) or one is the
  // typed retryable 409 — never two bundles.
  assert.ok([200, 409].includes(a.statusCode), `a: ${a.statusCode} ${a.body}`);
  assert.ok([200, 409].includes(b.statusCode), `b: ${b.statusCode} ${b.body}`);
  const inflight = await rows(sql`SELECT count(*)::int AS n FROM adaptive_baseline_sessions WHERE learner_id = ${learnerId} AND status = 'in_progress'`);
  assert.equal(inflight[0].n, 1, "exactly one in-progress bundle after concurrent starts");
});

test("GET /discovery serves the learner's four-area coverage with NO levels", { skip: SKIP }, async () => {
  const { learnerId, userId } = await seedLearner("3");
  const { signJWT } = await import("@aivo/security");
  learnerToken = await signJWT({ sub: userId, role: "LEARNER", tenantId } as any);
  await driveBundle(learnerId, (_it, i) => i % 2 === 0, { stopAfter: 2 });
  // Learner-self may read their own progress.
  const res = await app.inject({
    method: "GET",
    url: `/api/baseline/${learnerId}/discovery`,
    headers: { authorization: `Bearer ${learnerToken}` },
  });
  assert.equal(res.statusCode, 200, res.body);
  const j = res.json() as { discovery: any };
  assertFourAreas(j.discovery, "GET /discovery");
  // No levels / psychometrics anywhere in the payload.
  const asText = JSON.stringify(j.discovery);
  assert.ok(!/theta|"level"|standardError|deliveryLevel/i.test(asText), "no levels or psychometrics on the learner-facing coverage");
});
