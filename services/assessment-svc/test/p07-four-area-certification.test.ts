/**
 * P07 — four-area Discovery certification of the baseline → profile → lesson →
 * care-team journey (review REVIEW-2026-09-23.md §P07 cases 1-8; contract
 * IMPLEMENTATION-CONTRACT.md §1, §4-§7, §9). DB-backed, through the REAL
 * start → respond → finalize path and the REAL family / care-team projectors
 * against Postgres with the reviewed v2 bank imported and the four-area
 * sections rollout on for this file only (`AIVO_BASELINE_DISCOVERY_SECTIONS=1`
 * is set here and restored in `after`, the self-contained per-scenario pattern
 * discovery-bundle-sections.test.ts uses — never forced on globally, which
 * Q21 records breaks the measurement-persistence suites).
 *
 * Each of the eight required cases is one distinct, asserting test titled
 * `P07-Cn …`, and records a SANITIZED evidence line (executed case id, source
 * SHA, bank + calibration digests, HASHED profile revision, four-area coverage
 * states, consumer contracts) through test/helpers/p07-evidence.ts — never a
 * learner answer, item text, prompt, name, e-mail, token or raw id. Under
 * AIVO_REQUIRE_DB_CERTIFICATION a missing DB / bank is a FAILURE, never a green
 * skip (test/helpers/db-gate.ts).
 *
 * SCOPE — what this in-repo cert proves vs what it explicitly does not:
 *   - it runs the REAL scoring / finalization / persistence / DTO / projection
 *     code (no hosted model call);
 *   - C6 proves the consumer CONTRACTS assessment-svc owns and every downstream
 *     channel reads — the family-view 2.0 and care-team DTOs resolve ONE
 *     governing revision with per-subject MEASURED bands (never a grade-12 or
 *     aggregate fallback) and never cross learners. The four generation
 *     channels' own prompt / validator / cache wiring (lesson-shell, tutor
 *     chat, homework adaptation, homework chat) is proved by the shared
 *     resolver unit tests (packages/pedagogy instructional-context) and the
 *     learning-svc / ai-svc legs; see docs §10 / P07 §9 row P07-CERT.
 *   - it does NOT establish deployed bank coverage, real calibration validity
 *     or generated-content quality (contract §10).
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import type { FastifyInstance } from "fastify";
import { sql } from "drizzle-orm";
import { findAcademicKeyPaths } from "@aivo/aivo-intelligence-contracts";
import { dbSuiteDatabaseUrl } from "./helpers/db-gate.js";
import { withReconciliationSweepLock } from "./helpers/reconciliation-sweep-lock.js";
import { digestOf, hashId, p07EvidenceViolations, recordP07Case, snapshotHashesOf } from "./helpers/p07-evidence.js";

const URL = dbSuiteDatabaseUrl() ?? "";
const SKIP = !URL;
const HERE = path.dirname(fileURLToPath(import.meta.url));
const DB_ROOT = path.resolve(HERE, "../../../packages/db");

let app: FastifyInstance;
let db: any;
let adminToken = "";
const tenantId = randomUUID();
const learnerIds: string[] = [];
const userIds: string[] = [];
/** item_key → server truth (test-side only, never recorded). */
const bank = new Map<string, { answer: string; choices: string[]; subject: string; grade: string | null }>();
const env: Record<string, string | undefined> = {};
let bankVersion = "";
let bankContentHash = "";

/** A tiny asserting-check counter so the sanitized evidence can record HOW MANY
 *  checks a case made (recorded, never trusted as a gate). */
class Checks {
  n = 0;
  ok(v: unknown, m?: string): void {
    this.n += 1;
    assert.ok(v, m);
  }
  eq(a: unknown, b: unknown, m?: string): void {
    this.n += 1;
    assert.equal(a, b, m);
  }
  deep(a: unknown, b: unknown, m?: string): void {
    this.n += 1;
    assert.deepEqual(a, b, m);
  }
  ne(a: unknown, b: unknown, m?: string): void {
    this.n += 1;
    assert.notEqual(a, b, m);
  }
}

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
  return { learnerId, userId, parentId };
}

/** A governed speech (SLP) therapist assessment — the Speech evidence source. */
async function seedSpeechAssessment(learnerId: string): Promise<void> {
  await db.execute(sql`
    INSERT INTO therapist_assessments
      (tenant_id, learner_id, therapy_discipline, areas_of_focus, strengths, challenges,
       communication_notes, regulation_strategies, recommended_accommodations, instrument_version, completed_at)
    VALUES
      (${tenantId}, ${learnerId}, 'speech',
       ${JSON.stringify(["Receptive language comprehension", "Articulation of speech sounds"])}::jsonb,
       ${JSON.stringify(["Expressive vocabulary"])}::jsonb, '[]'::jsonb,
       ${null}, '[]'::jsonb, ${JSON.stringify(["Extended processing time"])}::jsonb,
       'CELF-5@2.0', now())
  `);
}

/** A structured adult behavioral observation — the SEL adult evidence source. */
async function seedBehavioralAssessment(learnerId: string): Promise<void> {
  await db.execute(sql`
    INSERT INTO therapist_assessments
      (tenant_id, learner_id, therapy_discipline, areas_of_focus, strengths, challenges,
       regulation_strategies, recommended_accommodations, completed_at)
    VALUES
      (${tenantId}, ${learnerId}, 'behavioral', '[]'::jsonb,
       ${JSON.stringify(["Stays calm during transitions"])}::jsonb,
       ${JSON.stringify(["Difficulty waiting for a turn"])}::jsonb,
       ${JSON.stringify(["First-then board"])}::jsonb,
       ${JSON.stringify(["Scheduled movement breaks"])}::jsonb, now())
  `);
}

type Item = { servedActivityId: string; servedItemId?: string; choices?: Array<{ id: string }>; support?: unknown; section?: string; prompt?: string };

function responseFor(item: Item, correct: boolean): string {
  const key = bank.get(item.servedActivityId);
  assert.ok(key, `served item ${item.servedActivityId} is in the imported bank`);
  return correct ? key.answer : key.choices.find((c) => c !== key.answer)!;
}

async function start(learnerId: string, token = adminToken) {
  return app.inject({ method: "POST", url: `/api/baseline/${learnerId}/start`, headers: { authorization: `Bearer ${token}` }, payload: {} });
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
}

/** Drive the four-area bundle with `correctOf` deciding each answer; `stopAfter`
 *  returns mid-bundle after that many servings (for the partial-run cases). */
async function driveBundle(
  learnerId: string,
  correctOf: (item: Item) => boolean,
  opts: { stopAfter?: number } = {},
): Promise<DriveResult> {
  const s = await start(learnerId);
  assert.equal(s.statusCode, 200, s.body);
  const sj = s.json() as { sessionId: string; item?: Item; done: boolean; discovery?: any };
  let item = sj.item;
  let done = sj.done;
  let lastDiscovery = sj.discovery;
  const served: Item[] = [];
  let index = 0;
  while (!done && item && index < 400) {
    served.push(item);
    if (opts.stopAfter !== undefined && served.length >= opts.stopAfter) {
      return { sessionId: sj.sessionId, served, lastDiscovery, done: false };
    }
    const res = await respond(learnerId, sj.sessionId, item, correctOf(item));
    assert.equal(res.statusCode, 200, res.body);
    const j = res.json() as { item?: Item; done: boolean; discovery?: any };
    item = j.item;
    done = j.done;
    if (j.discovery) lastDiscovery = j.discovery;
    index += 1;
  }
  return { sessionId: sj.sessionId, served, lastDiscovery, done };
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

async function revisionFor(sessionId: string) {
  const [rev] = await rows(sql`SELECT * FROM learner_adaptive_profiles WHERE source_baseline_session_id = ${sessionId}`);
  return rev;
}

async function familyView(learnerId: string, parentId: string): Promise<{ res: any; body: any }> {
  const { signJWT } = await import("@aivo/security");
  const token = await signJWT({ sub: parentId, role: "PARENT", tenantId } as any);
  const res = await app.inject({
    method: "GET",
    url: `/api/assessments/learner/${learnerId}/profile/family-view`,
    headers: { authorization: `Bearer ${token}` },
  });
  return { res, body: res.statusCode === 200 ? (res.json() as any) : null };
}

async function careTeamView(learnerId: string, userId: string, role: string): Promise<any> {
  const { signJWT } = await import("@aivo/security");
  const token = await signJWT({ sub: userId, role, tenantId } as any);
  return app.inject({
    method: "GET",
    url: `/api/assessments/learner/${learnerId}/profile/care-team-view`,
    headers: { authorization: `Bearer ${token}` },
  });
}

/** Every string key anywhere in `value` (nested). */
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

/** Coverage areas as key→state, for sanitized evidence (no counts / levels). */
function coverageStates(coverage: any): Record<string, string> {
  const out: Record<string, string> = {};
  for (const a of coverage?.areas ?? []) out[a.key] = a.state;
  return out;
}

/** A pinned, valid TEST-ONLY math artifact applicable to the imported bank. */
async function importTestOnlyMathArtifact(): Promise<{ pin: string; artifactId: string; digest: string }> {
  const { computeScaleArtifactDigest } = await import("@aivo/scoring");
  const lib: any = await import(pathToFileURL(path.join(DB_ROOT, "scripts/lib/scale-artifact-import.ts")).href);
  const [b] = await rows<{ version: string; content_hash: string }>(
    sql`SELECT version, content_hash FROM assessment_bank_versions WHERE bank_id = 'baseline-core' ORDER BY created_at DESC LIMIT 1`,
  );
  const artifact: Record<string, unknown> = {
    format: "measurement-scale-artifact/1",
    artifactId: `msa_p07_math_test_only_${b.version.replace(/[^a-z0-9]/gi, "_")}`,
    key: "p07-cert-math-test-only",
    version: `0.1.0-test-${b.version}`,
    scope: "test_only",
    subjectKey: "math",
    unit: "grade_equivalent",
    meaning: "TEST-ONLY CONTRACT FIXTURE (P07 certification) — no psychometric validity; halves allowed for the Math 5.5 passthrough.",
    resolution: 0.5,
    conversion: [
      { theta: -6, value: 0 },
      { theta: 6, value: 12 },
    ],
    claimRules: { maxStandardError: 0.35, minIndependentItems: 6, intervalZ: 1 },
    applicability: {
      bankId: "baseline-core",
      bankVersion: b.version,
      bankContentHash: b.content_hash,
      kernelVersions: ["aivo-irt-kernel/1.0.0"],
      estimatorVersions: ["elo-sgd-3pl/1.0.0", "aivo-posterior/1.0.0"],
      enrolledGrades: { min: "K", max: "12" },
      contentLanguages: ["en"],
    },
    method: { kind: "test_fixture", sampleSize: null, studyRefs: [] },
    validFrom: "2026-01-01T00:00:00Z",
    validTo: "2099-01-01T00:00:00Z",
    approval: null,
    withdrawnAt: null,
    withdrawnReason: null,
  };
  artifact.digest = computeScaleArtifactDigest(artifact, (t: string) => createHash("sha256").update(t, "utf8").digest("hex"));
  await lib.importScaleArtifact(db, artifact, { production: false });
  return {
    pin: `${artifact.key}@${artifact.version}#${artifact.digest}`,
    artifactId: artifact.artifactId as string,
    digest: artifact.digest as string,
  };
}

before(async () => {
  if (SKIP) return;
  setEnv("AIVO_FEATURE_ADAPTIVE_BASELINE_V2", "true");
  setEnv("AIVO_BASELINE_DISCOVERY_SECTIONS", "1");
  setEnv("AIVO_BASELINE_ESTIMATOR", undefined);
  setEnv("AIVO_SCALE_ARTIFACT_PINS", undefined);
  // Pin the unit-test configuration: buildApp gates its outbox / reconcile /
  // purge background crons on NODE_ENV !== "test", so the C8 recovery + outbox
  // assertions stay deterministic (this file's worker process is isolated).
  setEnv("NODE_ENV", "test");
  const { createDb } = await import("@aivo/db");
  const { signJWT, initKeys } = await import("@aivo/security");
  const { buildApp } = await import("../src/index.js");
  const { clearBankCacheForTest } = await import("../src/services/assessment-bank-db.js");
  await initKeys();
  db = createDb(URL);
  app = await buildApp(db);
  await app.ready();
  clearBankCacheForTest();
  await db.execute(sql`INSERT INTO tenants (id, name, type) VALUES (${tenantId}, 'P07 Four-Area Cert Tenant', 'B2C_FAMILY')`);
  adminToken = await signJWT({ sub: randomUUID(), role: "PLATFORM_ADMIN", tenantId } as any);
  const [b] = await rows<{ version: string; content_hash: string }>(
    sql`SELECT version, content_hash FROM assessment_bank_versions WHERE bank_id = 'baseline-core' ORDER BY created_at DESC LIMIT 1`,
  );
  assert.ok(b, "the reviewed v2 bank is imported (run pnpm assessment:bank:import:v2)");
  bankVersion = b.version;
  bankContentHash = b.content_hash;
  const keys = await rows<{ item_key: string; answer_key: string; choices: Array<{ id: string }>; subject: string; grade_band: string | null }>(
    sql`SELECT i.item_key, i.answer_key, i.choices, i.subject, i.grade_band
          FROM assessment_bank_items i JOIN assessment_bank_versions v ON v.id = i.bank_version_id
         WHERE v.bank_id = 'baseline-core'`,
  );
  assert.ok(keys.length > 0, "the reviewed v2 bank has items");
  for (const k of keys) bank.set(k.item_key, { answer: k.answer_key, choices: k.choices.map((c) => c.id), subject: k.subject, grade: k.grade_band });
});

after(async () => {
  if (SKIP) return;
  for (const [name, value] of Object.entries(env)) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
  try {
    const { resetPinnedScaleArtifactsCache } = await import("../src/services/scale-artifacts.js");
    resetPinnedScaleArtifactsCache();
  } catch {
    /* module may not have loaded on a skipped run */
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
    sql`DELETE FROM caseload_assignments WHERE learner_id = ANY(${ids}::uuid[])`,
    sql`DELETE FROM access_grant_permissions WHERE grant_id IN (SELECT id FROM learner_access_grants WHERE learner_id = ANY(${ids}::uuid[]))`,
    sql`DELETE FROM learner_access_grants WHERE learner_id = ANY(${ids}::uuid[])`,
    sql`DELETE FROM learner_teachers WHERE learner_id = ANY(${ids}::uuid[])`,
    sql`DELETE FROM learner_parents WHERE learner_id = ANY(${ids}::uuid[])`,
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
      /* best-effort cleanup of a disposable cert database */
    }
  }
  await app?.close();
});

// ---------------------------------------------------------------------------
// P07-C1 — one four-area bundle, distinct academic estimates, Speech + SEL
// ---------------------------------------------------------------------------
test("P07-C1: one Discovery bundle is exactly Math/ELA(reading+writing)/Speech/SEL; a Grade-7 learner with different per-subject patterns gets distinct evidenced estimates while the class target stays 7; Speech + SEL evidence is typed; no forced 5.5", { skip: SKIP }, async () => {
  const c = new Checks();
  const { subjectMeasurementSchema, familyLearningProfileViewV2_1Schema } = await import("@aivo/aivo-intelligence-contracts/schema");
  const { learnerId, parentId } = await seedLearner("7");
  await seedSpeechAssessment(learnerId);
  await seedBehavioralAssessment(learnerId);

  // Different per-subject accuracy → different θ, from ONE bundle.
  const perSubject = new Map<string, number>();
  const r = await driveBundle(learnerId, (item) => {
    const subj = bank.get(item.servedActivityId)?.subject ?? "";
    const n = perSubject.get(subj) ?? 0;
    perSubject.set(subj, n + 1);
    if (subj === "math") return n % 4 !== 0; // ~75% correct
    if (subj === "reading") return n % 2 === 0; // 50%
    if (subj === "writing") return n % 3 === 0; // ~33%
    return n % 2 === 0; // sel alternates
  });
  c.ok(r.done, "the four-area bundle ran to completion");
  const fin = await finalize(learnerId, r.sessionId);
  c.eq(fin.statusCode, 200, fin.body);

  const rev = await revisionFor(r.sessionId);
  c.ok(rev, "finalize wrote a revision");
  // Exactly four areas, in order, ELA carries reading+writing.
  const cov = rev.discovery_coverage;
  c.deep(cov.areas.map((a: any) => a.key), ["math", "ela", "speech", "sel"], "four areas in order");
  const ela = cov.areas.find((a: any) => a.key === "ela");
  c.deep(ela.subdomains.map((s: any) => s.key), ["reading", "writing"], "ELA subdomains reading, writing");

  // Class target retained, independent of enrolled grade and measured ability.
  c.eq(rev.enrolled_grade, "7", "enrolled grade 7");
  c.eq(rev.target_curriculum_grade, "7", "class curriculum target stays 7");

  // Distinct evidenced academic estimates from ONE bundle.
  const placements = rev.academic_placements as Record<string, any>;
  const academic = ["math", "reading", "writing"]
    .map((k) => placements[k])
    .filter((p) => p && p.measurement?.basis === "estimated");
  c.ok(academic.length >= 2, `at least two academic subjects estimated (got ${academic.length})`);
  const thetas = new Set(academic.map((p) => p.measurement.theta));
  c.ok(thetas.size >= 2, `distinct per-subject θ (got ${[...thetas].join(", ")})`);
  // Typed results: every estimated measurement validates against the contract.
  for (const p of academic) {
    const parsed = subjectMeasurementSchema.safeParse(p.measurement);
    c.ok(parsed.success, `${p.measurement.subjectKey}: ${JSON.stringify(parsed.error?.issues ?? [])}`);
  }
  // No forced exact/fractional grade from uncalibrated responses.
  for (const [k, p] of Object.entries(placements)) {
    c.eq(p.exactGradeEquivalent ?? null, null, `${k}: no exact grade equivalent without a calibration artifact`);
    c.ne(p.claim.kind, "point", `${k}: uncalibrated responses never resolve to a point`);
    c.eq(p.claim.artifact, null, `${k}: no calibration artifact pinned in this case`);
  }

  // Speech + SEL produce their own typed evidence — no academic key, θ or grade.
  c.ok(rev.speech_profile, "Speech section produced from governed SLP evidence");
  c.eq(rev.speech_profile.measure.kind, "external_assessment", "Speech uses its own measure, not academic IRT");
  c.deep(findAcademicKeyPaths(rev.speech_profile), [], "no academic key in the Speech section");
  c.ok(rev.sel_profile, "SEL section produced");
  c.ok(rev.sel_profile.learnerTaskEvidence.tasksResponded > 0, "unscored SEL task counts recorded");
  c.deep(findAcademicKeyPaths(rev.sel_profile), [], "no academic key / grade in the SEL section");

  // The family view (a downstream typed contract; served as 2.1 = 2.0 + placementAreas) validates.
  const { res, body } = await familyView(learnerId, parentId);
  c.eq(res.statusCode, 200, res.body);
  const parsed = familyLearningProfileViewV2_1Schema.safeParse(body);
  c.ok(parsed.success, parsed.success ? "" : JSON.stringify(parsed.error.issues));

  const evidence = recordP07Case({
    caseId: "P07-C1",
    title: "one four-area bundle, distinct academic estimates, typed Speech + SEL, class target retained",
    assertions: c.n,
    bank: { bankId: "baseline-core", bankVersion, contentHash: bankContentHash, snapshotHashes: snapshotHashesOf((await sessionRow(r.sessionId)).state) },
    calibration: null,
    profileRevisions: [{ revisionDigest: hashId(tenantId, rev.id), profileVersion: rev.profile_version, reviewStatus: rev.review_status, guardianReviewStatus: rev.guardian_review_status, basis: cov.basis }],
    coverage: coverageStates(cov),
    consumerContracts: { familyView: body.familyViewVersion },
    notes: { distinctThetaCount: thetas.size, academicEstimated: academic.length },
  });
  assert.deepEqual(p07EvidenceViolations(evidence), [], "C1 evidence is sanitized");
});

// ---------------------------------------------------------------------------
// P07-C2 — a test-only calibrated contract; band-only parallel; no fake grades
// ---------------------------------------------------------------------------
test("P07-C2: a pinned TEST-ONLY calibrated math contract flows unchanged into the authorized family report while the operational band guides instruction; a parallel subject stays band-only; SEL/Speech never render a grade; production refuses the test-only pin", { skip: SKIP }, async () => {
  const c = new Checks();
  const { resetPinnedScaleArtifactsCache, loadPinnedScaleArtifacts } = await import("../src/services/scale-artifacts.js");
  const artifact = await importTestOnlyMathArtifact();

  // Loader truth: a test env loads it; a production-class env refuses the
  // test-only pin — the fixture never certifies real validity.
  const nonProd = await loadPinnedScaleArtifacts(db, { AIVO_SCALE_ARTIFACT_PINS: artifact.pin, NODE_ENV: "test" });
  c.deep([...nonProd.bySubject.keys()], ["math"], "test env loads the math artifact");
  const prod = await loadPinnedScaleArtifacts(db, { AIVO_SCALE_ARTIFACT_PINS: artifact.pin, NODE_ENV: "production" });
  c.eq(prod.bySubject.size, 0, "production refuses the test-only artifact");
  c.ok(prod.refused[0]?.reasons.includes("test_only_in_production"), JSON.stringify(prod.refused));

  setEnv("AIVO_SCALE_ARTIFACT_PINS", artifact.pin);
  resetPinnedScaleArtifactsCache();
  let rev: any;
  let body: any;
  try {
    const { learnerId, parentId } = await seedLearner("7");
    await seedSpeechAssessment(learnerId);
    await seedBehavioralAssessment(learnerId);
    // Answer math strongly and consistently so the artifact resolves a claim.
    const perSubject = new Map<string, number>();
    const r = await driveBundle(learnerId, (item) => {
      const subj = bank.get(item.servedActivityId)?.subject ?? "";
      const n = perSubject.get(subj) ?? 0;
      perSubject.set(subj, n + 1);
      if (subj === "math") return true; // strong, consistent math evidence
      return n % 2 === 0;
    });
    c.ok(r.done, "the bundle completed");
    const fin = await finalize(learnerId, r.sessionId);
    c.eq(fin.statusCode, 200, fin.body);
    rev = await revisionFor(r.sessionId);

    // The math claim carries the test-only artifact — the calibrated contract.
    const math = rev.academic_placements.math;
    c.ok(["point", "range"].includes(math.claim.kind), `math is a calibrated claim (${math.claim.kind})`);
    c.eq(math.claim.artifact?.key, "p07-cert-math-test-only", "the pinned artifact is named on the claim");
    c.eq(math.claim.artifact?.scope, "test_only", "scope is test_only");
    c.eq(math.claim.unit, "grade_equivalent", "the claim is on the artifact's grade-equivalent scale");
    // The operational band mapping still guides instruction, separately.
    c.ok(math.operational.band, "an explicit operational band exists to guide instruction");
    c.eq(math.currentIndependentLevel, math.operational.band, "delivery follows the operational band, not the calibrated point");

    // The calibrated claim flows UNCHANGED into the authorized family report.
    const view = await familyView(learnerId, parentId);
    c.eq(view.res.statusCode, 200, view.res.body);
    body = view.body;
    const mathWire = body.academicPlacements.find((p: any) => p.subjectKey === "math");
    c.eq(mathWire.precision.kind, math.claim.kind, "the family report carries the same claim kind");
    c.eq(mathWire.calibrationArtifact?.scope, "test_only", "the family report marks the test-only contract");
    if (mathWire.precision.kind === "point") {
      c.ok(Number.isFinite(mathWire.precision.value), "a point carries a finite value");
      c.eq(mathWire.precision.resolution, 0.5, "halves are allowed (Math 5.5 passthrough)");
      c.ne(String(mathWire.precision.value), "7", "the point is the measured value, never the enrolled grade");
    }

    // Parallel band-only subject: no artifact ⇒ no validated exact grade.
    const reading = rev.academic_placements.reading;
    c.eq(reading.claim.kind, "policy_band", "reading has no artifact ⇒ policy band");
    c.eq(reading.claim.artifact, null, "no calibration artifact for reading");
    const readingWire = body.academicPlacements.find((p: any) => p.subjectKey === "reading");
    c.eq(readingWire.precision.kind, "policy_band", "reading renders band-only on the wire");
    c.eq(readingWire.exactGradeEquivalent ?? null, null, "no exact grade without calibration evidence");

    // SEL never renders a school grade; Speech never an invented grade equivalent.
    c.deep(findAcademicKeyPaths(body.selProfile), [], "SEL section has no school grade");
    if (body.communicationProfile) {
      c.eq(body.communicationProfile.gradeEquivalent ?? null, null, "Speech has no invented grade equivalent");
      c.deep(findAcademicKeyPaths(body.communicationProfile), [], "no academic grade key in the Speech section");
    }
  } finally {
    setEnv("AIVO_SCALE_ARTIFACT_PINS", undefined);
    resetPinnedScaleArtifactsCache();
  }

  const evidence = recordP07Case({
    caseId: "P07-C2",
    title: "test-only calibrated math contract passthrough; band-only parallel; no fabricated grades; production refuses the pin",
    assertions: c.n,
    bank: { bankId: "baseline-core", bankVersion, contentHash: bankContentHash },
    calibration: { artifactId: artifact.artifactId, digest: artifact.digest, scope: "test_only", status: "loaded_test_only_refused_in_production" },
    profileRevisions: [{ revisionDigest: hashId(tenantId, rev.id), profileVersion: rev.profile_version, reviewStatus: rev.review_status, guardianReviewStatus: rev.guardian_review_status }],
    consumerContracts: { familyView: body.familyViewVersion, mathClaimKind: rev.academic_placements.math.claim.kind },
    notes: { fixtureCertifiesValidity: false },
  });
  assert.deepEqual(p07EvidenceViolations(evidence), [], "C2 evidence is sanitized");
});

// ---------------------------------------------------------------------------
// P07-C3 — baseline scope vs downstream curriculum
// ---------------------------------------------------------------------------
test("P07-C3: science / social-studies neither satisfy nor block baseline completion; no science area, placement or ability is inferred from Math/ELA; the four-area coverage never contains a science section", { skip: SKIP }, async () => {
  const c = new Checks();
  const { learnerId } = await seedLearner("7");
  // Answer academic items wrong to walk the CAT down into prerequisite probes —
  // the widest opportunity for an out-of-blueprint item to leak in.
  const r = await driveBundle(learnerId, (item) => (bank.get(item.servedActivityId)?.subject === "sel" ? true : false));
  c.ok(r.done, "the bundle completed");
  // No out-of-blueprint subject was ever served.
  for (const it of r.served) {
    const subj = bank.get(it.servedActivityId)?.subject;
    c.ok(!["science", "social_studies", "social-studies"].includes(String(subj)), `served ${it.servedActivityId} (${subj}) is in-blueprint`);
  }
  const fin = await finalize(learnerId, r.sessionId);
  c.eq(fin.statusCode, 200, fin.body); // completion never requires science
  const finJson = fin.json() as { discovery?: any };
  c.eq(finJson.discovery.status, "complete", "the bundle completed without any science/social-studies section");
  c.deep(finJson.discovery.areas.map((a: any) => a.key), ["math", "ela", "speech", "sel"], "no science area in the four-area coverage");

  const rev = await revisionFor(r.sessionId);
  const [profile] = await rows(sql`SELECT subject_estimates, subject_thetas FROM learner_profiles WHERE learner_id = ${learnerId}`);
  const estimates = (profile.subject_estimates ?? {}) as Record<string, unknown>;
  const placements = (rev.academic_placements ?? {}) as Record<string, unknown>;
  for (const forbidden of ["science", "social-studies", "social_studies"]) {
    c.eq(estimates[forbidden], undefined, `no ${forbidden} ability inferred (subject_estimates)`);
    c.eq((profile.subject_thetas ?? {})[forbidden], undefined, `no ${forbidden} θ inferred`);
    c.eq(placements[forbidden], undefined, `no ${forbidden} placement produced`);
  }
  // Math / ELA were measured — science was simply never in scope, not blocked.
  c.ok(placements.math || placements.reading, "math / reading were placed within the bundle");

  const evidence = recordP07Case({
    caseId: "P07-C3",
    title: "science/social-studies out of baseline scope; no inferred science; no science section",
    assertions: c.n,
    bank: { bankId: "baseline-core", bankVersion, contentHash: bankContentHash },
    calibration: null,
    profileRevisions: [{ revisionDigest: hashId(tenantId, rev.id), profileVersion: rev.profile_version, reviewStatus: rev.review_status, guardianReviewStatus: rev.guardian_review_status }],
    coverage: coverageStates(rev.discovery_coverage),
    notes: {
      servedSubjects: [...new Set(r.served.map((it) => bank.get(it.servedActivityId)?.subject ?? "unknown"))].sort(),
      consumerCurriculumRegression: "science-classwork-objective-and-access-supports proven by packages/pedagogy instructional-context + learning-svc",
    },
  });
  assert.deepEqual(p07EvidenceViolations(evidence), [], "C3 evidence is sanitized");
});

// ---------------------------------------------------------------------------
// P07-C4 — missing / partial / unsupported evidence, safe continuation
// ---------------------------------------------------------------------------
test("P07-C4: a partial bundle finalizes with truthful typed states (no false sufficiency, no invented four numeric results); missing Speech adult evidence stays unsupported and SEL learner-tasks-only stays provisional (no ability penalty); a re-start safely resumes ONE bundle in the pinned bank", { skip: SKIP }, async () => {
  const c = new Checks();

  // (a) A partial bundle: only Math answered, then finalize.
  const partial = await seedLearner("7");
  const pr = await driveBundle(partial.learnerId, () => true, { stopAfter: 1 });
  const pfin = await finalize(partial.learnerId, pr.sessionId);
  c.eq(pfin.statusCode, 200, pfin.body);
  const pj = (pfin.json() as { discovery?: any }).discovery;
  const byKey = Object.fromEntries(pj.areas.map((a: any) => [a.key, a]));
  c.ne(byKey.ela.state, "sufficient", "ELA never sufficient when it did not run");
  c.ne(byKey.sel.state, "sufficient", "SEL never sufficient when it did not run");
  c.eq(byKey.speech.state, "unsupported", "Speech stays unsupported (no learner tasks)");
  // Completion invented no four numeric results: only the run subjects are placed.
  const prev = await revisionFor(pr.sessionId);
  const placed = Object.keys(prev.academic_placements ?? {});
  c.ok(!placed.includes("reading") || !placed.includes("writing"), "an un-run ELA subdomain has no invented placement");
  for (const forbidden of ["social", "sel", "speech"]) c.eq((prev.academic_placements ?? {})[forbidden], undefined, `no numeric ${forbidden} result invented`);

  // (b) Missing adult evidence: SEL learner-tasks-only ⇒ provisional; Speech ⇒
  // unsupported. Neither is a failing or penalising state.
  const missing = await seedLearner("3"); // K-6 window has SEL learner tasks
  const mr = await driveBundle(missing.learnerId, (_it) => true);
  c.ok(mr.done, "the bundle completed");
  const mfin = await finalize(missing.learnerId, mr.sessionId);
  c.eq(mfin.statusCode, 200, mfin.body);
  const mrev = await revisionFor(mr.sessionId);
  const mAreas = new Map(mrev.discovery_coverage.areas.map((a: any) => [a.key, a]));
  c.eq((mAreas.get("speech") as any).state, "unsupported", "no governed speech evidence ⇒ unsupported");
  c.eq((mAreas.get("speech") as any).reason, "no_reviewed_speech_tasks", "the unsupported reason is typed");
  c.eq((mAreas.get("sel") as any).state, "provisional", "SEL learner tasks alone ⇒ provisional (no false sufficiency)");
  c.eq((mAreas.get("sel") as any).reason, "learner_tasks_only", "the provisional reason is typed");
  // A missing/unsupported area never becomes an ability penalty (no SEL/Speech θ).
  const [mprofile] = await rows(sql`SELECT subject_estimates FROM learner_profiles WHERE learner_id = ${missing.learnerId}`);
  for (const forbidden of ["social", "sel", "speech"]) c.eq((mprofile.subject_estimates ?? {})[forbidden], undefined, `${forbidden} carries no ability score`);

  // (c) Safe continuation: a re-start resumes the SAME single bundle.
  const resume = await seedLearner("3");
  const rr = await driveBundle(resume.learnerId, (_it) => true, { stopAfter: 2 });
  const restart = await start(resume.learnerId);
  c.eq(restart.statusCode, 200, restart.body);
  const rj = restart.json() as { sessionId: string; resumed?: boolean };
  c.eq(rj.sessionId, rr.sessionId, "the re-start resumes the same bundle");
  c.eq(rj.resumed, true, "resume, not a new bundle");
  const [inflight] = await rows(sql`SELECT count(*)::int AS n FROM adaptive_baseline_sessions WHERE learner_id = ${resume.learnerId} AND status = 'in_progress'`);
  c.eq(inflight.n, 1, "exactly one in-progress bundle");

  const evidence = recordP07Case({
    caseId: "P07-C4",
    title: "partial/unsupported/provisional typed states, no false sufficiency, no invented numbers, safe resume",
    assertions: c.n,
    bank: { bankId: "baseline-core", bankVersion, contentHash: bankContentHash },
    calibration: null,
    profileRevisions: [
      { revisionDigest: hashId(tenantId, prev.id), profileVersion: prev.profile_version, reviewStatus: prev.review_status, guardianReviewStatus: prev.guardian_review_status, basis: "partial" },
      { revisionDigest: hashId(tenantId, mrev.id), profileVersion: mrev.profile_version, reviewStatus: mrev.review_status, guardianReviewStatus: mrev.guardian_review_status, basis: "missing_adult_evidence" },
    ],
    coverage: coverageStates(mrev.discovery_coverage),
    notes: { partialCoverage: coverageStates(pj), fullerAccessMatrix: "AAC/fatigue/multilingual/skip/barrier proven by baseline-access-barrier.test.ts + baseline-skip-resume.test.ts" },
  });
  assert.deepEqual(p07EvidenceViolations(evidence), [], "C4 evidence is sanitized");
});

// ---------------------------------------------------------------------------
// P07-C5 — independent vs supported, guessing, posterior; Speech/SEL own rules
// ---------------------------------------------------------------------------
test("P07-C5: guessing-aware per-subject estimation with estimator provenance; supported success never inflates independent mastery nor invents a whole-grade supported gain; the posterior estimator is selectable with parity; Speech/SEL keep their own measures without forced academic IRT or diagnosis", { skip: SKIP }, async () => {
  const c = new Checks();
  const { subjectMeasurementSchema } = await import("@aivo/aivo-intelligence-contracts/schema");

  // Default (sgd) run. Alternate per subject so both outcomes exist → interior,
  // guessing-aware estimates (deterministic, never random).
  const a = await seedLearner("7");
  await seedSpeechAssessment(a.learnerId);
  await seedBehavioralAssessment(a.learnerId);
  const perSubjectA = new Map<string, number>();
  const ar = await driveBundle(a.learnerId, (item) => {
    const subj = bank.get(item.servedActivityId)?.subject ?? "";
    const n = perSubjectA.get(subj) ?? 0;
    perSubjectA.set(subj, n + 1);
    return n % 2 === 0;
  });
  const finA = await finalize(a.learnerId, ar.sessionId);
  c.eq(finA.statusCode, 200, finA.body);
  const [profileA] = await rows(sql`SELECT subject_estimates, subject_thetas FROM learner_profiles WHERE learner_id = ${a.learnerId}`);
  const revA = await revisionFor(ar.sessionId);
  const sess = await sessionRow(ar.sessionId);
  const shadow = sess.state.estimatorShadow.legacySubjectThetas2pl as Record<string, number>;
  const compat = (profileA.subject_thetas ?? {}) as Record<string, number>;
  // Guessing-aware 3-PL differs from the frozen 2-PL shadow.
  c.ok(
    Object.keys(compat).some((k) => shadow[k] !== undefined && shadow[k] !== compat[k]),
    `guessing moved a subject: ${JSON.stringify(compat)} vs ${JSON.stringify(shadow)}`,
  );
  const estA = (profileA.subject_estimates ?? {}) as Record<string, any>;
  let estimatedSeen = 0;
  for (const [k, m] of Object.entries(estA)) {
    if (m.basis !== "estimated") continue;
    estimatedSeen += 1;
    c.eq(m.lineage.kernelVersion, "aivo-irt-kernel/1.0.0", `${k}: versioned kernel`);
    c.eq(m.mode, "sgd", `${k}: default estimator mode`);
    c.ok(subjectMeasurementSchema.safeParse(m).success, `${k}: valid SubjectMeasurement`);
  }
  c.ok(estimatedSeen > 0, "at least one academic subject estimated");
  // Supported never inflates independent; no automatic whole-grade supported gain.
  for (const [k, p] of Object.entries(revA.academic_placements as Record<string, any>)) {
    c.eq(p.independentItemCount, p.measurement.independentCount, `${k}: independent count is the independent evidence`);
    if (p.supportedEvidence.helped < 2) c.eq(p.currentSupportedLevel, p.currentIndependentLevel, `${k}: supported == independent without >=2 helped successes`);
    c.ok(Array.isArray(p.supportedEvidence.conditionKeys), `${k}: supported evidence recorded either way`);
  }

  // Posterior selectable, with its own provenance.
  const b = await seedLearner("7");
  const perSubjectB = new Map<string, number>();
  const br = await driveBundle(b.learnerId, (item) => {
    const subj = bank.get(item.servedActivityId)?.subject ?? "";
    const n = perSubjectB.get(subj) ?? 0;
    perSubjectB.set(subj, n + 1);
    return n % 2 === 0;
  });
  setEnv("AIVO_BASELINE_ESTIMATOR", "posterior");
  try {
    const finB = await finalize(b.learnerId, br.sessionId);
    c.eq(finB.statusCode, 200, finB.body);
  } finally {
    setEnv("AIVO_BASELINE_ESTIMATOR", undefined);
  }
  const revB = await revisionFor(br.sessionId);
  c.eq(revB.estimator_version, "aivo-posterior/1.0.0", "posterior estimator recorded as provenance");
  const [profileB] = await rows(sql`SELECT subject_estimates FROM learner_profiles WHERE learner_id = ${b.learnerId}`);
  const estB = Object.values((profileB.subject_estimates ?? {}) as Record<string, any>).filter((m) => m.basis === "estimated");
  c.ok(estB.some((m) => m.mode === "posterior"), "at least one subject served by the posterior");
  for (const m of estB) {
    if (m.mode === "sgd") c.ok(m.fallbackReason, `${m.subjectKey}: sgd only as a recorded posterior fallback`);
    else c.eq(m.lineage.estimatorVersion, "aivo-posterior/1.0.0", `${m.subjectKey}: posterior estimator version`);
  }

  // Speech/SEL keep their own scoring rules, source and context — no academic
  // IRT, θ, grade or diagnosis.
  c.eq(revA.speech_profile.measure.kind, "external_assessment", "Speech uses external_assessment, not academic IRT");
  c.deep(findAcademicKeyPaths(revA.speech_profile), [], "no academic key in Speech");
  c.deep(findAcademicKeyPaths(revA.sel_profile), [], "no academic key / grade in SEL");
  for (const forbidden of ["diagnosis", "iq", "emotionalAge", "percentile", "theta"]) {
    c.eq(keysDeep(revA.speech_profile).has(forbidden), false, `Speech never carries ${forbidden}`);
    c.eq(keysDeep(revA.sel_profile).has(forbidden), false, `SEL never carries ${forbidden}`);
  }

  const evidence = recordP07Case({
    caseId: "P07-C5",
    title: "guessing-aware estimation + estimator provenance; supported!=independent; posterior parity; Speech/SEL own rules",
    assertions: c.n,
    bank: { bankId: "baseline-core", bankVersion, contentHash: bankContentHash },
    calibration: null,
    profileRevisions: [
      { revisionDigest: hashId(tenantId, revA.id), profileVersion: revA.profile_version, reviewStatus: revA.review_status, guardianReviewStatus: revA.guardian_review_status, basis: "sgd" },
      { revisionDigest: hashId(tenantId, revB.id), profileVersion: revB.profile_version, reviewStatus: revB.review_status, guardianReviewStatus: revB.guardian_review_status, basis: "posterior" },
    ],
    notes: { sgdEstimatorVersion: revA.estimator_version, posteriorEstimatorVersion: revB.estimator_version },
  });
  assert.deepEqual(p07EvidenceViolations(evidence), [], "C5 evidence is sanitized");
});

// ---------------------------------------------------------------------------
// P07-C6 — every learning interaction reads ONE profile/subject/access contract
// ---------------------------------------------------------------------------
test("P07-C6: the family-view 2.0 and care-team DTOs the downstream channels read resolve ONE governing revision with per-subject MEASURED bands (never a grade-12 or aggregate fallback); the contract never crosses learners or reuses a stale placement", { skip: SKIP }, async () => {
  const c = new Checks();
  const one = await seedLearner("7");
  const teacherId = randomUUID();
  userIds.push(teacherId);
  const teacherEmail = `t-${teacherId.slice(0, 8)}@x.test`;
  await db.execute(sql`INSERT INTO users (id, tenant_id, name, email, role, email_verified) VALUES (${teacherId}, ${tenantId}, 'Teacher', ${teacherEmail}, 'TEACHER', true)`);
  await db.execute(sql`INSERT INTO learner_teachers (tenant_id, learner_id, teacher_email, teacher_user_id, invited_by, status, accepted_at) VALUES (${tenantId}, ${one.learnerId}, ${teacherEmail}, ${teacherId}, ${one.parentId}, 'ACCEPTED', now())`);

  // A Grade-7 learner who performs BELOW grade — the measured bands must drive
  // every consumer surface, never enrollment (7) or a grade-12 fallback.
  const r = await driveBundle(one.learnerId, (item) => bank.get(item.servedActivityId)?.subject === "sel" ? true : false);
  c.ok(r.done, "bundle completed");
  const fin = await finalize(one.learnerId, r.sessionId);
  c.eq(fin.statusCode, 200, fin.body);
  const rev = await revisionFor(r.sessionId);

  // Family view (the guardian channel's contract).
  const fam = await familyView(one.learnerId, one.parentId);
  c.eq(fam.res.statusCode, 200, fam.res.body);
  c.eq(fam.body.revisionId, rev.id, "family view resolves the finalized governing revision");
  const famBands: Record<string, string> = {};
  for (const key of ["math", "reading", "writing"]) {
    const p = fam.body.academicPlacements.find((x: any) => x.subjectKey === key);
    if (!p) continue;
    famBands[key] = p.currentIndependentLevel;
    c.ne(p.currentIndependentLevel, "12", `${key}: never a grade-12 fallback`);
    c.ok(Number(p.currentIndependentLevel) <= 7 || p.currentIndependentLevel === "K", `${key}: measured band at/below the enrolled target`);
  }
  c.ok(Object.keys(famBands).length >= 2, "per-subject bands present");

  // Care-team view (the teacher channel's contract) — SAME governing revision.
  const ct = await careTeamView(one.learnerId, teacherId, "TEACHER");
  c.eq(ct.statusCode, 200, ct.body);
  const ctb = ct.json() as any;
  c.eq(ctb.revisionId, rev.id, "care-team view resolves the SAME governing revision as the family view");
  c.deep(ctb.areas.map((a: any) => a.key), ["math", "ela", "speech", "sel"], "care-team four areas");
  for (const area of ctb.areas) {
    if (area.instructionalStart != null) c.ne(area.instructionalStart, "12", `${area.key}: teacher start is never grade 12`);
    c.eq(area.classTarget === null || area.classTarget === "7", true, `${area.key}: class target is the enrolled objective, not a measured/aggregate value`);
  }

  // Cross-learner isolation: a second learner never shares the revision or bands.
  const two = await seedLearner("7");
  const r2 = await driveBundle(two.learnerId, (_it) => true); // strong performer
  c.ok(r2.done, "second bundle completed");
  c.eq((await finalize(two.learnerId, r2.sessionId)).statusCode, 200);
  const rev2 = await revisionFor(r2.sessionId);
  c.ne(rev2.id, rev.id, "distinct learners get distinct governing revisions");
  const fam2 = await familyView(two.learnerId, two.parentId);
  c.eq(fam2.body.revisionId, rev2.id, "the second learner's contract resolves its OWN revision (no cross-learner reuse)");
  c.ne(fam2.body.revisionId, fam.body.revisionId, "no stale/cross-learner placement reuse");

  const evidence = recordP07Case({
    caseId: "P07-C6",
    title: "one governing revision + measured bands across the family/care-team consumer contracts; no grade-12/aggregate fallback; learner isolation",
    assertions: c.n,
    bank: { bankId: "baseline-core", bankVersion, contentHash: bankContentHash },
    calibration: null,
    profileRevisions: [
      { revisionDigest: hashId(tenantId, rev.id), profileVersion: rev.profile_version, reviewStatus: rev.review_status, guardianReviewStatus: rev.guardian_review_status },
      { revisionDigest: hashId(tenantId, rev2.id), profileVersion: rev2.profile_version, reviewStatus: rev2.review_status, guardianReviewStatus: rev2.guardian_review_status },
    ],
    consumerContracts: {
      familyView: fam.body.familyViewVersion,
      careTeamRoles: ["teacher"],
      bandsDigest: digestOf(famBands),
      generationChannelWiring: "lesson-shell/tutor-chat/homework prompt+validator+cache proven by packages/pedagogy instructional-context resolver tests + learning-svc/ai-svc legs",
    },
  });
  assert.deepEqual(p07EvidenceViolations(evidence), [], "C6 evidence is sanitized");
});

// ---------------------------------------------------------------------------
// P07-C7 — role-scoped authorized reads over the governing revision
// ---------------------------------------------------------------------------
test("P07-C7: parent / co-parent / teacher / therapist / caregiver reads (DTO level) resolve the correct governing revision with role-appropriate permissions and explicit subject evidence, past a legacy low placement and MORE THAN 10 newer non-governing revisions", { skip: SKIP }, async () => {
  const c = new Checks();
  const {
    learnerAdaptiveProfiles,
    learnerAccessGrants,
    accessGrantPermissions,
    caseloadAssignments,
    learnerTeachers,
    users,
  } = await import("@aivo/db");
  const { permissionsForPreset, getLearnerPermission, signJWT } = await import("@aivo/security");
  const { learnerId, userId: learnerUserId, parentId } = await seedLearner("7");

  // The GOVERNING (approved) revision carries a LEGACY LOW math placement
  // (currentIndependentLevel 3, enrolled 7) with no measurement record — the
  // row a buggy "last 10 revisions" query would drop behind newer pending rows.
  const legacyPlacement = {
    targetGrade: "7",
    currentIndependentLevel: "3",
    currentSupportedLevel: "4",
    currentInstructionalLevel: "4",
    confidence: 0.5,
    evidenceSources: ["baseline_adaptive"],
    lastUpdatedAt: "2025-01-15T00:00:00.000Z",
  };
  const [governing] = await db
    .insert(learnerAdaptiveProfiles)
    .values({
      tenantId,
      learnerId,
      profileVersion: 1,
      enrolledGrade: "7",
      targetCurriculumGrade: "7",
      academicPlacements: { math: legacyPlacement, reading: { ...legacyPlacement, currentIndependentLevel: "4", currentInstructionalLevel: "5" }, writing: { ...legacyPlacement, currentIndependentLevel: "5", currentInstructionalLevel: "5" } },
      accessProfile: { requiresReadAloud: true, instructionChunkSize: "short" },
      accommodations: [{ source: "baseline", accommodation: "Directions read aloud", required: false, confidence: 0.8 }],
      revisionReason: "baseline",
      reviewStatus: "approved",
      effectiveAt: new Date("2025-01-16T00:00:00.000Z"),
    } as any)
    .returning();
  // MORE THAN 10 newer NON-governing (pending) revisions above it.
  for (let v = 2; v <= 14; v += 1) {
    await db.insert(learnerAdaptiveProfiles).values({
      tenantId,
      learnerId,
      profileVersion: v,
      enrolledGrade: "7",
      targetCurriculumGrade: "7",
      academicPlacements: {},
      revisionReason: "synthesis",
      reviewStatus: "pending_review",
    } as any);
  }

  // Roles: a co-parent guardian grant, a teacher link, an active therapist
  // caseload, and a full-support caregiver grant.
  const mkUser = async (role: string, label: string) => {
    const id = randomUUID();
    userIds.push(id);
    const email = `${label}-${id.slice(0, 8)}@x.test`;
    await db.insert(users).values({ id, tenantId, name: label, email, role, emailVerified: true } as any);
    return { id, email };
  };
  const coParent = await mkUser("PARENT", "coparent");
  await db.insert(learnerAccessGrants).values({ tenantId, learnerId, grantedBy: parentId, userId: coParent.id, relationship: "guardian", invitationSource: "parent_invited", status: "ACCEPTED" } as any);
  const teacher = await mkUser("TEACHER", "teacher");
  await db.insert(learnerTeachers).values({ tenantId, learnerId, teacherEmail: teacher.email, teacherUserId: teacher.id, invitedBy: parentId, status: "ACCEPTED", acceptedAt: new Date() } as any);
  const therapist = await mkUser("THERAPIST", "therapist");
  await db.insert(caseloadAssignments).values({ tenantId, therapistUserId: therapist.id, learnerId, organizationId: tenantId, status: "active", assignedBy: parentId } as any);
  const caregiver = await mkUser("CAREGIVER", "caregiver");
  const [cgGrant] = await db.insert(learnerAccessGrants).values({ tenantId, learnerId, grantedBy: parentId, userId: caregiver.id, relationship: "caregiver", invitationSource: "parent_invited", status: "ACCEPTED" } as any).returning();
  for (const key of permissionsForPreset("caregiver.full_support")) {
    await db.insert(accessGrantPermissions).values({ grantId: cgGrant.id, permissionKey: key, sensitiveCategory: getLearnerPermission(key)?.sensitive ?? null, grantedBy: parentId } as any);
  }

  // Parent family view: the governing (approved v1) revision survives >10 newer
  // pending rows, and the legacy low placement renders as legacy_uncalibrated,
  // never a near-enrollment band.
  const fam = await familyView(learnerId, parentId);
  c.eq(fam.res.statusCode, 200, fam.res.body);
  c.eq(fam.body.revisionId, governing.id, "family view resolves the governing revision past >10 newer rows");
  c.ok(fam.body.newerRevisions.newerNonGoverningCount > 10, `>10 newer non-governing revisions counted (${fam.body.newerRevisions.newerNonGoverningCount})`);
  const mathWire = fam.body.academicPlacements.find((p: any) => p.subjectKey === "math");
  c.eq(mathWire.precision.kind, "legacy_uncalibrated", "legacy low placement is legacy_uncalibrated, not a fabricated band");
  c.eq(mathWire.precision.storedPolicyLevel, "3", "the stored low level is shown, not a near-enrollment band");
  c.deep(fam.body.discovery.areas.map((a: any) => a.key), ["math", "ela", "speech", "sel"], "four areas");

  // Co-parent (guardian grant): reads the family view as a guardian.
  const coView = await familyView(learnerId, coParent.id);
  c.eq(coView.res.statusCode, 200, coView.res.body);
  c.eq(coView.body.authorization.audience, "guardian", "co-parent reads as a guardian");
  c.eq(coView.body.revisionId, governing.id, "co-parent sees the same governing revision");

  // Care-team roles: each gets its role-appropriate DTO over the SAME revision.
  const teacherView = (await careTeamView(learnerId, teacher.id, "TEACHER")).json() as any;
  c.eq(teacherView.role, "teacher");
  c.eq(teacherView.revisionId, governing.id, "teacher care-team view resolves the governing revision");
  c.ok(teacherView.omitted.includes("independent_vs_supported"), "teacher: independent/supported withheld (v1)");
  c.deep(teacherView.areas.map((a: any) => a.key), ["math", "ela", "speech", "sel"], "teacher four areas");
  c.eq(teacherView.areas[0].classTarget, "7", "teacher sees the class target");

  const therapistRes = await careTeamView(learnerId, therapist.id, "THERAPIST");
  c.eq(therapistRes.statusCode, 200, therapistRes.body);
  const therapistView = therapistRes.json() as any;
  c.eq(therapistView.role, "therapist");
  c.eq(therapistView.revisionId, governing.id, "therapist (caseload) resolves the governing revision");

  const caregiverRes = await careTeamView(learnerId, caregiver.id, "CAREGIVER");
  c.eq(caregiverRes.statusCode, 200, caregiverRes.body);
  const caregiverView = caregiverRes.json() as any;
  c.eq(caregiverView.role, "caregiver");
  c.ok(caregiverView.omitted.includes("academic_levels"), "caregiver is supports-only (academic levels omitted)");
  for (const area of caregiverView.areas) c.eq(area.instructionalStart, null, "caregiver never sees an instructional start");

  const evidence = recordP07Case({
    caseId: "P07-C7",
    title: "role-scoped authorized reads over the governing revision, past a legacy low placement and >10 newer non-governing revisions",
    assertions: c.n,
    bank: null,
    calibration: null,
    profileRevisions: [{ revisionDigest: hashId(tenantId, governing.id), profileVersion: governing.profileVersion, reviewStatus: governing.reviewStatus, guardianReviewStatus: governing.guardianReviewStatus ?? null, basis: "legacy_low_governing" }],
    consumerContracts: {
      familyView: fam.body.familyViewVersion,
      careTeamRoles: ["teacher", "therapist", "caregiver"],
      guardianAudiences: ["parent", "co_parent_grant"],
      newerNonGoverningCount: fam.body.newerRevisions.newerNonGoverningCount,
      caregiverOmitted: caregiverView.omitted,
    },
    coverage: coverageStates(fam.body.discovery),
    notes: { legacyLowRendered: mathWire.precision.kind },
  });
  assert.deepEqual(p07EvidenceViolations(evidence), [], "C7 evidence is sanitized");
});

// ---------------------------------------------------------------------------
// P07-C8 — transactional finalize, replay, concurrency, recovery, outbox retry
// ---------------------------------------------------------------------------
test("P07-C8: finalize retry is idempotent (one revision, one outbox row), concurrent finalize yields at most one revision, a parked session is recovered exactly once, and the outbox delivers exactly once through a failing-then-succeeding transport", { skip: SKIP }, async () => {
  const c = new Checks();
  const { drainAdaptiveOutboxOnce } = await import("@aivo/db");

  // Real finalize.
  const one = await seedLearner("7");
  const r = await driveBundle(one.learnerId, (_it) => true);
  c.ok(r.done, "bundle completed");
  const fin = await finalize(one.learnerId, r.sessionId);
  c.eq(fin.statusCode, 200, fin.body);
  const finBody = fin.json() as { adaptiveProfileId: string; adaptiveProfileVersion: number; alreadyFinalized: boolean };
  c.eq(finBody.alreadyFinalized, false, "first finalize committed");

  // Retry is idempotent: same revision, no duplicate outbox row.
  const idem = `baseline_finalized:${r.sessionId}`;
  const [before] = await rows(sql`
    SELECT (SELECT count(*)::int FROM learner_adaptive_profiles WHERE learner_id = ${one.learnerId}) AS revisions,
           (SELECT count(*)::int FROM adaptive_event_outbox WHERE idempotency_key = ${idem}) AS outbox`);
  c.eq(before.outbox, 1, "one outbox row for the finalize event");
  const replay = await finalize(one.learnerId, r.sessionId);
  c.eq(replay.statusCode, 200, replay.body);
  const replayBody = replay.json() as { adaptiveProfileId: string; adaptiveProfileVersion: number; alreadyFinalized: boolean };
  c.eq(replayBody.alreadyFinalized, true, "the retry replays");
  c.eq(replayBody.adaptiveProfileId, finBody.adaptiveProfileId, "the retry answers the session's OWN revision");
  const [after] = await rows(sql`
    SELECT (SELECT count(*)::int FROM learner_adaptive_profiles WHERE learner_id = ${one.learnerId}) AS revisions,
           (SELECT count(*)::int FROM adaptive_event_outbox WHERE idempotency_key = ${idem}) AS outbox`);
  c.deep(after, before, "no duplicate revision or outbox row on retry");

  // Concurrent finalize on a fresh session → at most one new revision.
  const two = await seedLearner("7");
  const r2 = await driveBundle(two.learnerId, (_it) => true);
  const [rev2Before] = await rows(sql`SELECT count(*)::int AS c FROM learner_adaptive_profiles WHERE learner_id = ${two.learnerId}`);
  const [ca, cb] = await Promise.all([finalize(two.learnerId, r2.sessionId), finalize(two.learnerId, r2.sessionId)]);
  c.eq(ca.statusCode, 200, ca.body);
  c.eq(cb.statusCode, 200, cb.body);
  const [rev2After] = await rows(sql`SELECT count(*)::int AS c FROM learner_adaptive_profiles WHERE learner_id = ${two.learnerId}`);
  c.ok(rev2After.c - rev2Before.c <= 1, "two concurrent finalizes commit at most one revision");

  // Disconnect / restart: a completed-but-unfinalized session is recovered once.
  const { reconcileUnfinalizedBaselinesOnce } = await import("../src/jobs/baseline-finalize-reconciliation.js");
  const { configuredServingEstimator } = await import("../src/routes/baseline-run.js");
  const three = await seedLearner("7");
  const r3 = await driveBundle(three.learnerId, (_it) => true);
  c.ok(r3.done, "third bundle completed but is left unfinalized");
  // The sweep is global and other files of the suite sweep the same database,
  // so the back-dating, both sweeps and their assertions take one turn.
  await withReconciliationSweepLock(db, async () => {
    await db.execute(sql`UPDATE adaptive_baseline_sessions SET updated_at = now() - interval '30 minutes' WHERE id = ${r3.sessionId}`);
    const [rev3Before] = await rows(sql`SELECT count(*)::int AS c FROM learner_adaptive_profiles WHERE learner_id = ${three.learnerId}`);
    const stats = await reconcileUnfinalizedBaselinesOnce(db, console, { estimator: configuredServingEstimator() });
    c.ok(stats.finalized >= 1, `the worker recovered the parked session (${JSON.stringify(stats)})`);
    const [rev3After] = await rows(sql`SELECT count(*)::int AS c FROM learner_adaptive_profiles WHERE learner_id = ${three.learnerId}`);
    c.eq(rev3After.c, rev3Before.c + 1, "exactly one revision from recovery");
    const again = await reconcileUnfinalizedBaselinesOnce(db, console, { estimator: configuredServingEstimator() });
    c.eq(again.finalized, 0, "a second sweep is idempotent");
  });

  // Outbox retry: a failing-then-succeeding transport delivers exactly once.
  let attempts = 0;
  const failThenOk = drainAdaptiveOutboxOnce(db, {
    sourceService: "assessment-svc",
    idempotencyKeys: [idem],
    now: () => new Date(Date.now() + 10 * 60_000), // past any backoff
    deliver: async () => {
      attempts += 1;
      return attempts === 1 ? { ok: false as const, error: "transient", retryable: true } : { ok: true as const };
    },
  });
  const firstDrain = await failThenOk;
  c.eq(firstDrain.delivered, 0, "the transport failed the first attempt");
  c.eq(firstDrain.retried, 1, "the row was requeued, not dead-lettered");
  const secondDrain = await drainAdaptiveOutboxOnce(db, {
    sourceService: "assessment-svc",
    idempotencyKeys: [idem],
    now: () => new Date(Date.now() + 20 * 60_000),
    deliver: async () => {
      attempts += 1;
      return { ok: true as const };
    },
  });
  c.eq(secondDrain.delivered, 1, "the retry delivered exactly once");
  const [delivered] = await rows(sql`SELECT status FROM adaptive_event_outbox WHERE idempotency_key = ${idem}`);
  c.eq(delivered.status, "delivered", "the finalize event is delivered, once");

  const revOne = await revisionFor(r.sessionId);
  const evidence = recordP07Case({
    caseId: "P07-C8",
    title: "idempotent finalize retry, concurrent finalize, parked-session recovery, and exactly-once outbox delivery",
    assertions: c.n,
    bank: { bankId: "baseline-core", bankVersion, contentHash: bankContentHash },
    calibration: null,
    profileRevisions: [{ revisionDigest: hashId(tenantId, revOne.id), profileVersion: revOne.profile_version, reviewStatus: revOne.review_status, guardianReviewStatus: revOne.guardian_review_status }],
    notes: { outboxDeliveredOnce: true, recoveryIdempotent: true },
  });
  assert.deepEqual(p07EvidenceViolations(evidence), [], "C8 evidence is sanitized");
});
