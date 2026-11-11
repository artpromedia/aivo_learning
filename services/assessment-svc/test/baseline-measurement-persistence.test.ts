/**
 * Measurement persistence + revision writers (four-area Discovery contract
 * §4, §5, §9 P02-K*; critic S2, §B7, §B16, §B17, N-C) — DB-backed, through
 * the REAL start → respond → finalize path against Postgres with the
 * reviewed v2 bank imported.
 *
 * Pinned guarantees:
 *   - finalize persists a guessing-aware contracts SubjectMeasurement per
 *     academic subject (learner_profiles.subject_estimates + the revision's
 *     placements), distinct from the frozen 2-PL shadow; confidence is null;
 *     every placement carries claim / operational / sufficiency / supported
 *     evidence / item count / assessedAt / source;
 *   - AIVO_BASELINE_ESTIMATOR=posterior runs the posterior per subject;
 *   - SEL items never produce an academic placement, a subject θ, a mastery
 *     seed or a delivery band, and a LEGACY delivery_levels.social band is
 *     dropped on the next write; science is kept, tagged out_of_blueprint;
 *   - mastery seed nObs is looked up by the canonical subject key;
 *   - completedAt is the run's own completion (never the finalize time), and
 *     the revision's assessed_at is that instant;
 *   - claims: policy band without artifacts; a pinned, valid test-only
 *     artifact is applied in a test environment; a production-class
 *     environment refuses that pin and the baseline still finalizes (band);
 *   - S2: an answer committed between the caller's read and the finalize
 *     lock is measured and kept (deterministic interleaving), and a truly
 *     concurrent respond + finalize never persists a placement computed
 *     from state other than the persisted state;
 *   - carry-forward of a subject the run did not measure, with its original
 *     assessedAt; SEL never carried;
 *   - a synthesis revision inherits assessed_at from the baseline revision
 *     and neither its approval nor a guardian acknowledgement refreshes it;
 *   - finalize replay answers the session's OWN revision (0296 link) and
 *     writes no duplicate revision or outbox row;
 *   - synthesis queues on the revision writers' advisory lock before its
 *     first read, and is atomic (a failed revision insert leaves no snapshot
 *     or evidence behind);
 *   - a new baseline retires the prior subject-less instructional override,
 *     citing it in provenance, and a carried subject override is credited to
 *     the revision that recorded the adult decision;
 *   - a re-baseline carries from the prior governing revision everything it
 *     does not measure — every accommodation (the IEP-required one still
 *     governs), the synthesis profile, adult / recommendation access and
 *     cognitive fields with their field provenance — and cites it.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import type { FastifyInstance } from "fastify";
import { sql } from "drizzle-orm";
import { dbSuiteDatabaseUrl } from "./helpers/db-gate.js";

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
/** item_key → { answer, choices } from the imported bank (server truth, test-side only). */
const answerKeys = new Map<string, { answer: string; choices: string[]; subject: string }>();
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
  await db.execute(sql`INSERT INTO users (id, tenant_id, name, role) VALUES (${userId}, ${tenantId}, 'Learner User', 'LEARNER')`);
  await db.execute(sql`INSERT INTO users (id, tenant_id, name, role) VALUES (${parentId}, ${tenantId}, 'Parent User', 'PARENT')`);
  await db.execute(sql`
    INSERT INTO learners (id, tenant_id, user_id, parent_id, name, grade_level)
    VALUES (${learnerId}, ${tenantId}, ${userId}, ${parentId}, 'Measured Learner', ${grade})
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

type Item = { servedActivityId: string; servedItemId?: string; choices?: Array<{ id: string }>; support?: unknown };
type Policy = (item: { key: string; supported: boolean; index: number }) => boolean;

function responseFor(item: Item, correct: boolean): string {
  const key = answerKeys.get(item.servedActivityId);
  assert.ok(key, `served item ${item.servedActivityId} is in the imported bank`);
  if (correct) return key.answer;
  return key.choices.find((c) => c !== key.answer)!;
}

async function start(learnerId: string): Promise<{ sessionId: string; item?: Item; done: boolean }> {
  const res = await app.inject({
    method: "POST",
    url: `/api/baseline/${learnerId}/start`,
    headers: { authorization: `Bearer ${adminToken}` },
    payload: { gradeBand: "3" },
  });
  assert.equal(res.statusCode, 200, res.body);
  return res.json();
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

/**
 * Drive a run with `policy` deciding each answer. `leave` > 0 stops that
 * many servings before the end and returns the pending item.
 */
async function drive(
  learnerId: string,
  policy: Policy,
  opts: { leave?: number } = {},
): Promise<{ sessionId: string; pending: Item | null }> {
  const s = await start(learnerId);
  let item = s.item;
  let done = s.done;
  let index = 0;
  const history: Item[] = [];
  while (!done && item && index < 300) {
    history.push(item);
    const res = await respond(learnerId, s.sessionId, item, policy({ key: item.servedActivityId, supported: item.support != null, index }));
    assert.equal(res.statusCode, 200, res.body);
    const j = res.json() as { item?: Item; done: boolean };
    item = j.item;
    done = j.done;
    index++;
    if (opts.leave && !done && item) {
      // Peek: stop while there are still `leave` servings to go is not
      // knowable in advance, so stop at the first serving once the
      // independent run has produced enough evidence to place subjects.
      if (index >= 14) return { sessionId: s.sessionId, pending: item };
    }
  }
  return { sessionId: s.sessionId, pending: null };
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

/** Answer correctly on every other serving (both outcomes per subject ⇒ interior estimates). */
const alternate: Policy = ({ index }) => index % 2 === 0;

before(async () => {
  if (SKIP) return;
  setEnv("AIVO_FEATURE_ADAPTIVE_BASELINE_V2", "true");
  setEnv("AIVO_BASELINE_ESTIMATOR", undefined);
  setEnv("AIVO_SCALE_ARTIFACT_PINS", undefined);
  const { createDb } = await import("@aivo/db");
  const { signJWT } = await import("@aivo/security");
  const { buildApp } = await import("../src/index.js");
  db = createDb(URL);
  app = await buildApp(db);
  await app.ready();
  await db.execute(sql`INSERT INTO tenants (id, name, type) VALUES (${tenantId}, 'Measurement Tenant', 'B2C_FAMILY')`);
  adminToken = await signJWT({ sub: randomUUID(), role: "PLATFORM_ADMIN", tenantId } as any);
  const keys = await rows<{ item_key: string; answer_key: string; choices: Array<{ id: string }>; subject: string }>(
    sql`SELECT i.item_key, i.answer_key, i.choices, i.subject
          FROM assessment_bank_items i JOIN assessment_bank_versions v ON v.id = i.bank_version_id
         WHERE v.bank_id = 'baseline-core'`,
  );
  assert.ok(keys.length > 0, "the reviewed v2 bank is imported");
  for (const k of keys) answerKeys.set(k.item_key, { answer: k.answer_key, choices: k.choices.map((c) => c.id), subject: k.subject });
});

after(async () => {
  if (SKIP) return;
  for (const [name, value] of Object.entries(env)) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
  const { resetPinnedScaleArtifactsCache } = await import("../src/services/scale-artifacts.js");
  resetPinnedScaleArtifactsCache();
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
    sql`DELETE FROM adaptive_baseline_sessions WHERE learner_id = ANY(${ids}::uuid[])`,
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
      // Best-effort cleanup of a disposable test database.
    }
  }
  await app.close();
});

test("finalize persists guessing-aware SubjectMeasurements + measurement provenance; confidence null; legacy SEL/Speech bands dropped; completedAt kept", { skip: SKIP }, async () => {
  const { subjectMeasurementSchema } = await import("@aivo/aivo-intelligence-contracts/schema");
  const { learnerId } = await seedLearner();
  // A LEGACY SEL / Speech academic band written before the four-area rule.
  await db.execute(sql`
    UPDATE learners SET curriculum_alignment = ${JSON.stringify({
      grade_band: "3",
      delivery_levels: { social: "1", speech: "2", geography: "2" },
      delivery_levels_theta: { social: -1.5, speech: -0.5 },
    })}::jsonb WHERE id = ${learnerId}
  `);
  const { sessionId } = await drive(learnerId, alternate);
  const before = await sessionRow(sessionId);
  // Migration 0394: the last answer saves every response and the run AWAITS
  // its finalize — it is not 'completed' until a revision exists for it.
  assert.equal(before.status, "awaiting_finalization");
  assert.ok(before.completed_at, "the last answer completed the run");
  const administered: Array<{ itemId: string; skipped?: boolean }> = before.state.run.administered;
  const subjectOf = (key: string) => answerKeys.get(key)?.subject ?? "unknown";
  const bySubject = new Map<string, number>();
  for (const r of administered) if (!r.skipped) bySubject.set(subjectOf(r.itemId), (bySubject.get(subjectOf(r.itemId)) ?? 0) + 1);

  const res = await finalize(learnerId, sessionId);
  assert.equal(res.statusCode, 200, res.body);

  // completedAt is the run's own completion — never overwritten by finalize.
  const after = await sessionRow(sessionId);
  assert.equal(new Date(after.completed_at).getTime(), new Date(before.completed_at).getTime());
  assert.ok(new Date(after.finalized_at).getTime() > new Date(after.completed_at).getTime());

  const [profile] = await rows(sql`SELECT * FROM learner_profiles WHERE learner_id = ${learnerId}`);
  const estimates = profile.subject_estimates as Record<string, any>;
  assert.ok(estimates && Object.keys(estimates).length > 0, "subject_estimates written");
  assert.equal(estimates.social, undefined, "SEL never enters subject estimates for placement");
  assert.equal(estimates.speech, undefined);
  for (const [key, m] of Object.entries(estimates)) {
    assert.equal(m.lineage.seedSource, "none", key);
    assert.equal(m.lineage.seed, 0, key);
    assert.equal(m.lineage.kernelVersion, "aivo-irt-kernel/1.0.0", key);
    assert.match(String(m.lineage.bankContentHash), /^sha256:[0-9a-f]{64}$/, key);
    assert.equal(m.mode, "sgd", key);
    if (m.basis === "estimated") {
      const parsed = subjectMeasurementSchema.safeParse(m);
      assert.equal(parsed.success, true, `${key}: ${JSON.stringify(parsed.error?.issues ?? [])}`);
    }
  }
  // Verify both persisted values against the pinned bank. Distinct raw
  // estimates can round to the same tenth, so inequality of the display
  // maps is not a valid assertion (the kernel's golden tests prove c matters).
  const shadow = after.state.estimatorShadow.legacySubjectThetas2pl as Record<string, number>;
  const compat = profile.subject_thetas as Record<string, number>;
  assert.equal(compat.sel, undefined, "no academic θ for SEL in the compat map");
  const { estimateSubjectThetas, legacySubjectThetas2pl } = await import("@aivo/adaptive-baseline");
  const pin = after.state.bankRef;
  assert.ok(pin?.bankId && pin?.bankVersion, "the run retains its frozen bank pin");
  const bankRows = await rows(sql`
    SELECT i.* FROM assessment_bank_items i
    JOIN assessment_bank_versions v ON v.id = i.bank_version_id
    WHERE v.bank_id = ${pin.bankId} AND v.version = ${pin.bankVersion}
  `);
  assert.ok(bankRows.length > 0, "the exact pinned bank is available for replay");
  const { difficultyForItem } = await import("../src/services/baseline-difficulty.js");
  const replayBank = bankRows.map((r: any) => {
    const { difficulty, discrimination, guessing } = difficultyForItem({ skillId: r.skill_id, learnerGradeBand: "3", authoredIrt: { a: r.irt_a, b: r.irt_b, c: r.irt_c } });
    return { id: r.item_key, skillId: r.skill_id, subjectId: r.subject, difficulty, discrimination, guessing,
      modalities: r.modalities, lightReading: r.light_reading };
  });
  const replayState = { administered: after.state.discovery
    ? ["math", "ela.reading", "ela.writing"].flatMap((key) => after.state.discovery.sections[key]?.run?.administered ?? [])
    : after.state.run.administered };
  const expected = estimateSubjectThetas(replayState, replayBank, { mode: "sgd", priorTheta: 0 });
  // (+ 0: JSON has no -0, and a theta rounding to -0 reads back as 0. Item
  // exposure is seeded per run, so which subject rounds to -0 varies.)
  const academic = Object.fromEntries(Object.entries(expected).filter(([key]) => !["sel", "social", "speech"].includes(key)).map(([k, v]) => [k, (v as number) + 0]));
  assert.deepEqual(compat, academic, "the persisted compatibility map comes from the guessing-aware kernel");
  const shadow2pl = Object.fromEntries(Object.entries(legacySubjectThetas2pl(replayState, replayBank)).map(([k, v]) => [k, (v as number) + 0]));
  assert.deepEqual(shadow, shadow2pl, "the frozen shadow stays 2-PL");
  for (const [raw, theta] of Object.entries(compat)) {
    const canonical = raw === "social_studies" ? "social-studies" : raw;
    // (+ 0: JSON has no -0.)
    assert.equal(theta, Math.round(estimates[canonical].theta * 10) / 10 + 0, `compat ${raw} is the kernel value`);
  }

  // The revision: placements, measurement provenance, lineage.
  const rev = await revisionFor(sessionId);
  assert.ok(rev, "revision linked to its session (source_baseline_session_id)");
  assert.equal(new Date(rev.assessed_at).getTime(), new Date(before.completed_at).getTime());
  assert.equal(new Date(rev.assessment_started_at).getTime(), new Date(before.started_at).getTime());
  assert.equal(rev.estimator_version, "elo-sgd-3pl/1.0.0");
  assert.match(rev.assessment_method, /^adaptive-baseline-3pl\/aivo-irt-kernel\/1\.0\.0\//);
  assert.equal(rev.measurement_lineage.seedSource, "none");
  assert.equal(rev.measurement_lineage.servingRunSeedSource, "legacy_unrecorded");
  const placements = rev.academic_placements as Record<string, any>;
  assert.equal(placements.social, undefined, "no SEL academic placement");
  assert.equal(placements.sel, undefined);
  assert.ok(placements.math && placements.reading, "math and reading placed");
  for (const [key, p] of Object.entries(placements)) {
    assert.equal(p.confidence, null, `${key}: confidence retired`);
    assert.equal(p.source, "baseline", key);
    assert.equal(new Date(p.assessedAt).getTime(), new Date(before.completed_at).getTime(), key);
    assert.equal(p.independentItemCount, p.measurement.independentCount, key);
    assert.equal(p.claim.kind, "policy_band", `${key}: no artifact pinned`);
    assert.equal(p.claim.artifact, null, key);
    assert.equal(p.operational.band, p.currentIndependentLevel, key);
    assert.deepEqual(p.evidenceSufficiency, p.measurement.sufficiency, key);
    assert.ok(Array.isArray(p.supportedEvidence.conditionKeys), key);
    assert.equal(p.baselineScope, key === "math" || key === "reading" || key === "writing" ? "in_blueprint" : "out_of_blueprint", key);
    if (p.supportedEvidence.helped < 2) assert.equal(p.currentSupportedLevel, p.currentIndependentLevel, `${key}: no helped evidence ⇒ supported == independent`);
  }
  // Science (outside the four areas) keeps its placement for lesson delivery,
  // tagged out of blueprint — whenever the run estimated it.
  for (const key of ["science", "social-studies"]) {
    if (estimates[key]?.basis === "estimated") {
      assert.equal(placements[key]?.baselineScope, "out_of_blueprint", `${key} kept for delivery, out of blueprint`);
      assert.equal(estimates[key].area, null, `${key} maps to no Discovery area`);
    } else {
      assert.equal(placements[key], undefined, `${key} below the item floor is reported, not placed`);
    }
  }

  // Delivery bands: academic only, stamped; the legacy SEL / Speech bands are dropped.
  const [learner] = await rows(sql`SELECT curriculum_alignment FROM learners WHERE id = ${learnerId}`);
  const levels = learner.curriculum_alignment.delivery_levels as Record<string, string>;
  assert.equal(levels.social, undefined, "legacy delivery_levels.social ignored and dropped");
  assert.equal(levels.speech, undefined, "legacy delivery_levels.speech ignored and dropped");
  assert.equal(learner.curriculum_alignment.delivery_levels_theta.social, undefined);
  assert.equal(levels.geography, "2", "an unmeasured academic band is kept");
  assert.equal(levels.math, placements.math.currentIndependentLevel);
  assert.equal(learner.curriculum_alignment.delivery_levels_policy, "delivery-policy/1");

  // Mastery seeds: academic only, each with its subject's real evidence volume.
  const mastery = await rows<{ skill_id: string; n_obs: number }>(
    sql`SELECT skill_id, n_obs FROM learner_skill_mastery WHERE learner_id = ${learnerId}`,
  );
  assert.equal(mastery.find((m) => m.skill_id === "baseline:sel"), undefined, "no SEL mastery seed");
  for (const m of mastery) {
    const raw = m.skill_id.replace(/^baseline:/, "");
    assert.equal(m.n_obs, bySubject.get(raw) ?? 0, `${m.skill_id} nObs`);
    assert.ok(m.n_obs > 0, `${m.skill_id} nObs is the subject's real evidence volume`);
  }
  assert.ok(bySubject.has("sel"), `the reviewed bank served SEL items in this run: ${JSON.stringify([...bySubject])}`);
});

/**
 * A completed session over a CONTROLLED pool (the finalizer's generated-pool
 * path: `state.generatedBank`), driven through the real engine in-process and
 * finalized through the real finalizer — so SEL, science and a raw key that
 * differs from its canonical key (`social_studies`) each carry enough
 * independent evidence for an estimate, which the reviewed bank's short
 * legacy run does not guarantee.
 */
async function craftedCompletedSession(learnerId: string, subjects: string[]): Promise<string> {
  const { makeSnapshot, resolveItem } = await import("../src/services/baseline-bank.js");
  const { startServerSession, submitServerResponse, serializeServerSession } = await import(
    "../src/services/baseline-session.js"
  );
  const items: any[] = [];
  for (const subject of subjects) {
    for (let i = 0; i < 10; i++) {
      const id = `${subject}-crafted-${i}`;
      items.push({
        baseline: {
          id,
          skillId: `${subject}.skill-${i % 3}`,
          difficulty: Math.round((-1.5 + (3 * i) / 9) * 100) / 100,
          modalities: ["visual"],
          lightReading: false,
          discrimination: 1.2,
          guessing: 0.2,
          subjectId: subject,
        },
        prompt: `Crafted ${id}`,
        choices: [
          { id: "a", label: "Right" },
          { id: "b", label: "Wrong" },
        ],
        surface: "multiple_choice",
        answerKey: "a",
      });
    }
  }
  const generatedBank = { bankId: "crafted-pool", bankVersion: "t1", contentLanguage: "en", items };
  const snapshot = makeSnapshot(generatedBank);
  let st: any = startServerSession({ snapshot, exposureSeed: "measurement-suite" });
  let n = 0;
  while (st.item && !st.done && n < 200) {
    const inRetest = st.session.run.phase === "supported_retest";
    const out: any = submitServerResponse({
      session: st.session,
      snapshot,
      servedActivityId: st.item.servedActivityId,
      response: inRetest || n % 2 === 0 ? "a" : "b",
      responseTimeMs: 1000,
      supported: inRetest,
    });
    assert.ok(out.ok, JSON.stringify(out));
    st = { session: out.session, item: out.item, done: out.done };
    n++;
    assert.ok(resolveItem(snapshot, st.item?.servedActivityId ?? items[0].baseline.id));
  }
  const state = { ...serializeServerSession(st.session), bankParams: { gradeBand: "3" }, generatedBank };
  const [row] = await rows(sql`
    INSERT INTO adaptive_baseline_sessions (tenant_id, learner_id, status, state, completed_at)
    VALUES (${tenantId}, ${learnerId}, 'completed', ${JSON.stringify(state)}::jsonb, now() - interval '5 minutes')
    RETURNING id
  `);
  return row.id;
}

test("SEL items never produce a placement / θ / mastery seed / delivery band; science is out of blueprint; nObs is keyed canonically", { skip: SKIP }, async () => {
  const { learnerId } = await seedLearner();
  const sessionId = await craftedCompletedSession(learnerId, ["math", "sel", "social_studies", "science"]);
  const before = await sessionRow(sessionId);
  const counts = new Map<string, number>();
  for (const r of before.state.run.administered as Array<{ itemId: string; skipped?: boolean }>) {
    if (!r.skipped) counts.set(r.itemId.split("-crafted-")[0]!, (counts.get(r.itemId.split("-crafted-")[0]!) ?? 0) + 1);
  }
  // Preconditions that make every assertion below bite.
  for (const subject of ["math", "sel", "social_studies", "science"]) {
    assert.ok((counts.get(subject) ?? 0) >= 4, `${subject} carries an estimate's worth of evidence: ${JSON.stringify([...counts])}`);
  }

  const res = await finalize(learnerId, sessionId);
  assert.equal(res.statusCode, 200, res.body);
  const after = await sessionRow(sessionId);
  // The SEL answers were evidence the kernel saw…
  assert.ok(after.state.estimatorShadow.legacySubjectThetas2pl.sel !== undefined, "the 2-PL shadow still records SEL");

  // …but no academic θ, estimate, placement, seed or band comes of them.
  const [profile] = await rows(sql`SELECT subject_thetas, subject_estimates FROM learner_profiles WHERE learner_id = ${learnerId}`);
  assert.equal(profile.subject_thetas.sel, undefined);
  assert.equal(profile.subject_estimates.social, undefined);
  const rev = await revisionFor(sessionId);
  assert.equal(rev.academic_placements.social, undefined);
  assert.equal(rev.academic_placements.sel, undefined);
  assert.equal(rev.academic_placements.math.baselineScope, "in_blueprint");
  assert.equal(rev.academic_placements.science.baselineScope, "out_of_blueprint");
  assert.equal(rev.academic_placements["social-studies"].baselineScope, "out_of_blueprint");
  assert.equal(profile.subject_estimates.science.area, null);
  const [learner] = await rows(sql`SELECT curriculum_alignment FROM learners WHERE id = ${learnerId}`);
  assert.equal(learner.curriculum_alignment.delivery_levels.social, undefined, "no SEL delivery band");
  assert.ok(learner.curriculum_alignment.delivery_levels.science, "science keeps its delivery band");
  const mastery = await rows<{ skill_id: string; n_obs: number }>(
    sql`SELECT skill_id, n_obs FROM learner_skill_mastery WHERE learner_id = ${learnerId}`,
  );
  assert.equal(mastery.find((m) => m.skill_id === "baseline:sel"), undefined, "no SEL mastery seed");
  // Raw `social_studies` ≠ canonical `social-studies`: nObs is its real volume, not 0.
  const ss = mastery.find((m) => m.skill_id === "baseline:social_studies");
  assert.ok(ss, JSON.stringify(mastery));
  assert.equal(ss!.n_obs, counts.get("social_studies"));
  assert.equal(mastery.find((m) => m.skill_id === "baseline:math")?.n_obs, counts.get("math"));

  // Supported level: the rule over the REAL supported-retest ledger — no
  // automatic boost; supported evidence recorded with its condition keys.
  const { supportedLevelFor } = await import("../src/services/adaptive-profile-writer.js");
  const ledger = (after.state.run.supportedRetest ?? []) as Array<{ itemId: string; correctWithSupport: boolean }>;
  const canonical = (raw: string) => (raw === "social_studies" ? "social-studies" : raw);
  const difficultyOf = (itemId: string) => {
    const i = Number(itemId.split("-crafted-")[1]);
    return Math.round((-1.5 + (3 * i) / 9) * 100) / 100;
  };
  for (const [key, p] of Object.entries(rev.academic_placements as Record<string, any>)) {
    const mine = ledger.filter((r) => canonical(r.itemId.split("-crafted-")[0]!) === key);
    const helped = mine.filter((r) => r.correctWithSupport).map((r) => difficultyOf(r.itemId));
    assert.equal(p.supportedEvidence.attempted, mine.length, key);
    assert.equal(p.supportedEvidence.helped, helped.length, key);
    if (mine.length > 0) assert.ok(p.supportedEvidence.conditionKeys.length > 0, key);
    assert.equal(
      p.currentSupportedLevel,
      supportedLevelFor({ independent: p.currentIndependentLevel, enrolledBand: "3", helpedDifficulties: helped }),
      key,
    );
  }
  assert.ok(ledger.length > 0, "the run had a supported-retest pass");
});

test("AIVO_BASELINE_ESTIMATOR=posterior runs the posterior per subject", { skip: SKIP }, async () => {
  const { learnerId } = await seedLearner();
  const { sessionId } = await drive(learnerId, alternate);
  setEnv("AIVO_BASELINE_ESTIMATOR", "posterior");
  try {
    const res = await finalize(learnerId, sessionId);
    assert.equal(res.statusCode, 200, res.body);
  } finally {
    setEnv("AIVO_BASELINE_ESTIMATOR", undefined);
  }
  const [profile] = await rows(sql`SELECT subject_estimates FROM learner_profiles WHERE learner_id = ${learnerId}`);
  const estimated = Object.values(profile.subject_estimates as Record<string, any>).filter((m) => m.basis === "estimated");
  assert.ok(estimated.length > 0);
  for (const m of estimated) {
    if (m.mode === "sgd") assert.ok(m.fallbackReason, `${m.subjectKey}: SGD only as a recorded posterior fallback`);
    else {
      assert.equal(m.mode, "posterior", m.subjectKey);
      assert.equal(m.lineage.estimatorVersion, "aivo-posterior/1.0.0", m.subjectKey);
    }
  }
  assert.ok(estimated.some((m) => m.mode === "posterior"), "at least one subject served by the posterior");
  const rev = await revisionFor(sessionId);
  assert.equal(rev.estimator_version, "aivo-posterior/1.0.0");
  assert.equal(rev.measurement_lineage.estimatorMode, "posterior");
});

/** A test-only math artifact that applies to the imported baseline-core bank. */
async function importTestOnlyMathArtifact(): Promise<string> {
  const { computeScaleArtifactDigest } = await import("@aivo/scoring");
  const lib: any = await import(pathToFileURL(path.join(DB_ROOT, "scripts/lib/scale-artifact-import.ts")).href);
  const [bank] = await rows<{ version: string; content_hash: string }>(
    sql`SELECT version, content_hash FROM assessment_bank_versions WHERE bank_id = 'baseline-core' ORDER BY created_at DESC LIMIT 1`,
  );
  const artifact: Record<string, unknown> = {
    format: "measurement-scale-artifact/1",
    artifactId: `msa_p3_math_test_only_${bank.version.replace(/[^a-z0-9]/gi, "_")}`,
    key: "p3-writers-math-test-only",
    version: `0.1.0-test-${bank.version}`,
    scope: "test_only",
    subjectKey: "math",
    unit: "grade_equivalent",
    meaning: "TEST-ONLY CONTRACT FIXTURE (measurement persistence suite) — no psychometric validity.",
    resolution: 0.5,
    conversion: [
      { theta: -6, value: 0 },
      { theta: 6, value: 12 },
    ],
    claimRules: { maxStandardError: 0.35, minIndependentItems: 6, intervalZ: 1 },
    applicability: {
      bankId: "baseline-core",
      bankVersion: bank.version,
      bankContentHash: bank.content_hash,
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
  return `${artifact.key}@${artifact.version}#${artifact.digest}`;
}

test("claims: a pinned test-only artifact applies in a test env; a production-class env refuses it and still finalizes on band output", { skip: SKIP }, async () => {
  const { resetPinnedScaleArtifactsCache, loadPinnedScaleArtifacts } = await import("../src/services/scale-artifacts.js");
  const pin = await importTestOnlyMathArtifact();
  setEnv("AIVO_SCALE_ARTIFACT_PINS", pin);
  resetPinnedScaleArtifactsCache();
  try {
    // Loader: digest recomputed; test env loads it, production refuses it.
    const nonProd = await loadPinnedScaleArtifacts(db, { AIVO_SCALE_ARTIFACT_PINS: pin, NODE_ENV: "test" });
    assert.deepEqual([...nonProd.bySubject.keys()], ["math"]);
    const prod = await loadPinnedScaleArtifacts(db, { AIVO_SCALE_ARTIFACT_PINS: pin, NODE_ENV: "production" });
    assert.equal(prod.bySubject.size, 0);
    assert.ok(prod.refused[0]?.reasons.includes("test_only_in_production"), JSON.stringify(prod.refused));
    // A pin naming another digest is refused (the stored document is never trusted by name).
    const wrong = pin.replace(/#sha256:.{4}/, "#sha256:0000");
    const mismatch = await loadPinnedScaleArtifacts(db, { AIVO_SCALE_ARTIFACT_PINS: wrong, NODE_ENV: "test" });
    assert.equal(mismatch.bySubject.size, 0);
    assert.ok(mismatch.refused[0]?.reasons.includes("pin_digest_mismatch"));

    // Test env, real finalize: the math claim is resolved on the artifact's scale.
    const a = await seedLearner();
    const runA = await drive(a.learnerId, alternate);
    const resA = await finalize(a.learnerId, runA.sessionId);
    assert.equal(resA.statusCode, 200, resA.body);
    const revA = await revisionFor(runA.sessionId);
    const mathA = revA.academic_placements.math;
    assert.ok(["range", "point"].includes(mathA.claim.kind), JSON.stringify(mathA.claim));
    assert.equal(mathA.claim.artifact?.key, "p3-writers-math-test-only");
    assert.equal(mathA.claim.artifact?.scope, "test_only");
    assert.equal(mathA.claim.unit, "grade_equivalent");
    // Reading has no artifact: policy band.
    assert.equal(revA.academic_placements.reading.claim.kind, "policy_band");
    assert.deepEqual(
      revA.measurement_lineage.scaleArtifacts.map((x: any) => x.subjectKey),
      ["math"],
    );

    // Production-class env, real finalize: the test-only pin is refused, the
    // baseline still finalizes, and math degrades to the policy band.
    const b = await seedLearner();
    const runB = await drive(b.learnerId, alternate);
    setEnv("NODE_ENV", "staging");
    let resB;
    try {
      resB = await finalize(b.learnerId, runB.sessionId);
    } finally {
      setEnv("NODE_ENV", env.NODE_ENV);
    }
    assert.equal(resB.statusCode, 200, resB.body);
    const revB = await revisionFor(runB.sessionId);
    assert.equal(revB.academic_placements.math.claim.kind, "policy_band");
    assert.equal(revB.academic_placements.math.claim.artifact, null);
    assert.deepEqual(revB.measurement_lineage.scaleArtifacts, []);
  } finally {
    setEnv("AIVO_SCALE_ARTIFACT_PINS", undefined);
    resetPinnedScaleArtifactsCache();
  }
});

test("S2: an answer committed between the caller's read and the finalize lock is measured and kept", { skip: SKIP }, async () => {
  const { finalizeBaselineSession, serviceAuditRequest } = await import("../src/services/baseline-finalizer.js");
  const { learnerId } = await seedLearner();
  const { sessionId, pending } = await drive(learnerId, alternate, { leave: 1 });
  assert.ok(pending, "the run still has a serving to answer");
  // The finalize caller read the row HERE (the route's pre-lock read)…
  const preLockRow = (await db.execute(sql`SELECT * FROM adaptive_baseline_sessions WHERE id = ${sessionId}`))[0];
  const { adaptiveBaselineSessions, learners } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [row] = await db.select().from(adaptiveBaselineSessions).where(eq(adaptiveBaselineSessions.id, sessionId));
  const countBefore = (preLockRow.state.run.administered as unknown[]).length;
  // …then a respond commits before the finalize takes its lock.
  const answered = await respond(learnerId, sessionId, pending!, true);
  assert.equal(answered.statusCode, 200, answered.body);
  const [learner] = await db.select().from(learners).where(eq(learners.id, learnerId));
  const outcome = await finalizeBaselineSession({
    db,
    learner,
    row,
    estimator: "sgd",
    request: serviceAuditRequest(console, "measurement-suite"),
    log: { info() {}, warn() {}, error() {} },
  });
  assert.equal(outcome.kind, "finalized");
  const after = await sessionRow(sessionId);
  const administered = after.state.run.administered as Array<{ itemId: string }>;
  assert.ok(administered.length > countBefore, "the committed answer was not overwritten by the pre-lock state");
  assert.ok(
    administered.some((r) => r.itemId === pending!.servedActivityId) ||
      (after.state.run.supportedRetest ?? []).some((r: any) => r.itemId === pending!.servedActivityId),
    "the concurrent answer is in the finalized state",
  );
  const [profile] = await rows(sql`SELECT items_administered FROM learner_profiles WHERE learner_id = ${learnerId}`);
  const { hydrateServerSession, finalizeServerSession } = await import("../src/services/baseline-session.js");
  const { resolveBaselineSnapshot } = await import("../src/services/baseline-bank-provider.js");
  const snapshot = await resolveBaselineSnapshot(db, { learnerId, ...after.state.bankParams });
  const replay = finalizeServerSession({ session: hydrateServerSession(after.state), snapshot, estimator: "sgd" });
  assert.equal(profile.items_administered, replay.result.itemsAdministered, "placement computed from the persisted state");
});

// SMOKE test, not the S2 regression guard: whether the respond commits
// between the finalize's pre-lock read and its lock depends on scheduling, so
// reverting the S2 fix can still pass here. The deterministic interleaving
// test above is the guard; this one checks the invariant holds under a real
// race (a 200 answer is never lost, the placement matches persisted state).
test("S2: a concurrent respond + finalize never persists a placement computed from other state", { skip: SKIP }, async () => {
  const { hydrateServerSession, finalizeServerSession } = await import("../src/services/baseline-session.js");
  const { resolveBaselineSnapshot } = await import("../src/services/baseline-bank-provider.js");
  for (let attempt = 0; attempt < 3; attempt++) {
    const { learnerId } = await seedLearner();
    const { sessionId, pending } = await drive(learnerId, alternate, { leave: 1 });
    assert.ok(pending);
    const [r, f] = await Promise.all([respond(learnerId, sessionId, pending!, false), finalize(learnerId, sessionId)]);
    assert.equal(f.statusCode, 200, f.body);
    assert.ok(r.statusCode === 200 || r.statusCode === 409, `respond: ${r.statusCode} ${r.body}`);
    const after = await sessionRow(sessionId);
    const answered = [
      ...(after.state.run.administered as Array<{ itemId: string }>),
      ...((after.state.run.supportedRetest ?? []) as Array<{ itemId: string }>),
    ].some((x) => x.itemId === pending!.servedActivityId);
    // A 200 answer is never lost; a refused answer never lands.
    assert.equal(answered, r.statusCode === 200, `respond ${r.statusCode}, answer persisted: ${answered}`);
    const snapshot = await resolveBaselineSnapshot(db, { learnerId, ...after.state.bankParams });
    const replay = finalizeServerSession({ session: hydrateServerSession(after.state), snapshot, estimator: "sgd" });
    const [profile] = await rows(sql`SELECT theta_placement, items_administered FROM learner_profiles WHERE learner_id = ${learnerId}`);
    assert.equal(profile.items_administered, replay.result.itemsAdministered);
    // theta_placement is a float4 column: equal to float precision.
    assert.ok(Math.abs(profile.theta_placement - replay.result.finalTheta) < 1e-5);
    // The subject measurements (jsonb, exact) are the persisted state's.
    const rev = await revisionFor(sessionId);
    for (const [key, p] of Object.entries(rev.academic_placements as Record<string, any>)) {
      assert.equal(p.measurement.theta, replay.subjectEstimates[key]!.theta, key);
      assert.equal(p.measurement.independentCount, replay.subjectEstimates[key]!.independentCount, key);
    }
  }
});

test("carry-forward: a subject this run did not measure is carried with its original assessedAt; SEL never", { skip: SKIP }, async () => {
  const { learnerId } = await seedLearner();
  const priorAssessed = "2026-02-01T09:00:00.000Z";
  const [prior] = await rows(sql`
    INSERT INTO learner_adaptive_profiles
      (tenant_id, learner_id, profile_version, enrolled_grade, target_curriculum_grade,
       academic_placements, revision_reason, review_status, assessed_at)
    VALUES (${tenantId}, ${learnerId}, 1, '3', '3',
       ${JSON.stringify({
         geography: { targetGrade: "3", currentIndependentLevel: "2", currentSupportedLevel: "2", currentInstructionalLevel: "2" },
         social: { targetGrade: "3", currentIndependentLevel: "1" },
         all: { currentInstructionalLevel: "2" },
       })}::jsonb, 'baseline', 'approved', ${priorAssessed})
    RETURNING id
  `);
  const { sessionId } = await drive(learnerId, alternate);
  const res = await finalize(learnerId, sessionId);
  assert.equal(res.statusCode, 200, res.body);
  const rev = await revisionFor(sessionId);
  const geo = rev.academic_placements.geography;
  assert.equal(geo.source, "carried_forward");
  assert.equal(geo.carriedFromRevisionId, prior.id);
  assert.equal(new Date(geo.assessedAt).toISOString(), priorAssessed, "original assessedAt, not this run's");
  assert.equal(geo.currentIndependentLevel, "2", "copied verbatim");
  assert.equal(rev.academic_placements.social, undefined, "SEL is never carried into academic placements");
  assert.equal(rev.academic_placements.all, undefined, "the pseudo-placement is never carried");
  assert.equal(rev.academic_placements.math.source, "baseline");

  // A synthesis over this revision cites the carried subject: its placement
  // is ledgered under THIS revision (the only baseline revision a bundle
  // reads), flagged carried_forward with the revision that measured it.
  const { runProfileSynthesis } = await import("../src/services/evidence-ledger.js");
  const out: any = await runProfileSynthesis(db, { tenantId, learnerId, requestedBy: null });
  assert.ok(!("error" in out), JSON.stringify(out));
  const [carried] = await rows(sql`
    SELECT id, validity_flags, value FROM assessment_evidence
     WHERE learner_id = ${learnerId} AND source_assessment_id = ${rev.id} AND construct_id = 'PLACEMENT-GEOGRAPHY'
  `);
  assert.ok(carried, "the carried placement is in the synthesis bundle");
  assert.deepEqual(carried.validity_flags, ["carried_forward"]);
  assert.equal(carried.value.carriedFromRevisionId, prior.id);
  const [synth] = await rows(sql`SELECT field_provenance FROM learner_adaptive_profiles WHERE id = ${out.revision.id}`);
  assert.ok(
    (synth.field_provenance.academicPlacements.evidenceIds as string[]).includes(carried.id),
    "the synthesized placements cite the carried subject's evidence",
  );
});

test("synthesis inherits assessed_at from the baseline revision; approval and a guardian acknowledgement never refresh it", { skip: SKIP }, async () => {
  const { runProfileSynthesis } = await import("../src/services/evidence-ledger.js");
  const { signJWT } = await import("@aivo/security");
  const { learnerId, parentId } = await seedLearner();
  const { sessionId } = await drive(learnerId, alternate);
  assert.equal((await finalize(learnerId, sessionId)).statusCode, 200);
  const baseline = await revisionFor(sessionId);

  const out: any = await runProfileSynthesis(db, { tenantId, learnerId, requestedBy: null });
  assert.ok(!("error" in out), JSON.stringify(out));
  const [synth] = await rows(sql`SELECT * FROM learner_adaptive_profiles WHERE id = ${out.revision.id}`);
  assert.equal(synth.review_status, "pending_review");
  assert.equal(synth.measured_from_revision_id, baseline.id);
  assert.equal(new Date(synth.assessed_at).getTime(), new Date(baseline.assessed_at).getTime());
  assert.equal(new Date(synth.assessment_started_at).getTime(), new Date(baseline.assessment_started_at).getTime());
  assert.equal(synth.assessment_method, baseline.assessment_method);
  assert.equal(synth.calibration_version, baseline.calibration_version);
  assert.equal(synth.estimator_version, baseline.estimator_version);
  assert.deepEqual(synth.measurement_lineage, baseline.measurement_lineage);

  const approve = await app.inject({
    method: "POST",
    url: `/api/assessments/learner/${learnerId}/profile/revisions/${synth.id}/review`,
    headers: { authorization: `Bearer ${adminToken}` },
    payload: { action: "approve" },
  });
  assert.equal(approve.statusCode, 200, approve.body);
  const [approved] = await rows(sql`SELECT * FROM learner_adaptive_profiles WHERE id = ${synth.id}`);
  assert.equal(approved.review_status, "approved");
  assert.ok(approved.effective_at, "approval sets effective_at");
  assert.ok(new Date(approved.effective_at).getTime() >= new Date(approved.reviewed_at).getTime() - 1);
  assert.equal(new Date(approved.assessed_at).getTime(), new Date(baseline.assessed_at).getTime());

  const parentToken = await signJWT({ sub: parentId, role: "PARENT", tenantId } as any, "5m");
  const ack = await app.inject({
    method: "POST",
    url: `/api/assessments/learner/${learnerId}/profile/revisions/${synth.id}/acknowledge`,
    headers: { authorization: `Bearer ${parentToken}` },
    payload: { decision: "approved" },
  });
  assert.equal(ack.statusCode, 200, ack.body);
  const [acked] = await rows(sql`SELECT * FROM learner_adaptive_profiles WHERE id = ${synth.id}`);
  assert.equal(acked.guardian_review_status, "acknowledged");
  assert.equal(new Date(acked.assessed_at).getTime(), new Date(baseline.assessed_at).getTime(), "an adult acknowledgement never refreshes assessed_at");
});

test("finalize replay answers the session's OWN revision and writes no duplicate revision or outbox row", { skip: SKIP }, async () => {
  const { learnerId } = await seedLearner();
  const { sessionId } = await drive(learnerId, alternate);
  const first = await finalize(learnerId, sessionId);
  assert.equal(first.statusCode, 200, first.body);
  const firstBody = first.json() as { adaptiveProfileId: string; adaptiveProfileVersion: number };
  // A newer revision lands after the finalize (e.g. an applied recommendation).
  await db.execute(sql`
    INSERT INTO learner_adaptive_profiles
      (tenant_id, learner_id, profile_version, enrolled_grade, target_curriculum_grade, revision_reason, review_status)
    VALUES (${tenantId}, ${learnerId}, ${firstBody.adaptiveProfileVersion + 1}, '3', '3', 'recommendation_effect', 'approved')
  `);
  const [countsBefore] = await rows(sql`
    SELECT (SELECT count(*)::int FROM learner_adaptive_profiles WHERE learner_id = ${learnerId}) AS revisions,
           (SELECT count(*)::int FROM adaptive_event_outbox WHERE idempotency_key = ${`baseline_finalized:${sessionId}`}) AS outbox
  `);
  assert.equal(countsBefore.outbox, 1);
  const replay = await finalize(learnerId, sessionId);
  assert.equal(replay.statusCode, 200, replay.body);
  const replayBody = replay.json() as { adaptiveProfileId: string; adaptiveProfileVersion: number; alreadyFinalized: boolean };
  assert.equal(replayBody.alreadyFinalized, true);
  assert.equal(replayBody.adaptiveProfileId, firstBody.adaptiveProfileId, "the session's own revision, not the latest");
  assert.equal(replayBody.adaptiveProfileVersion, firstBody.adaptiveProfileVersion);
  const [countsAfter] = await rows(sql`
    SELECT (SELECT count(*)::int FROM learner_adaptive_profiles WHERE learner_id = ${learnerId}) AS revisions,
           (SELECT count(*)::int FROM adaptive_event_outbox WHERE idempotency_key = ${`baseline_finalized:${sessionId}`}) AS outbox
  `);
  assert.deepEqual(countsAfter, countsBefore);
});

test("lock order: a recommendation apply (advisory lock, then learner rows) never deadlocks a concurrent finalize", { skip: SKIP }, async () => {
  // recommendation-svc's apply takes the revision writers' per-learner
  // advisory lock FIRST and then updates learner_profiles (rebaseline_request)
  // and learners (delivery_level_change). This drives exactly that order in
  // its own transaction, held open while a real finalize for the same learner
  // queues behind the advisory lock, then lets the apply touch the rows. A
  // finalize that locked learner_profiles before the advisory lock would close
  // a deadlock cycle here (Postgres aborts one side after deadlock_timeout).
  const { learnerId } = await seedLearner();
  // A learner_profiles row exists, so the finalize's upsert contends for it.
  await db.execute(sql`INSERT INTO learner_profiles (tenant_id, learner_id) VALUES (${tenantId}, ${learnerId})`);
  const { sessionId } = await drive(learnerId, alternate);
  const lockKey = `adaptive_profile:${learnerId}`;
  let holding!: () => void;
  const held = new Promise<void>((resolve) => (holding = resolve));
  let proceed!: () => void;
  const go = new Promise<void>((resolve) => (proceed = resolve));
  const apply = db.transaction(async (tx: any) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))`);
    holding();
    await go;
    await tx.execute(sql`UPDATE learner_profiles SET rebaseline_requested_at = now(), updated_at = now() WHERE learner_id = ${learnerId}`);
    await tx.execute(sql`UPDATE learners SET updated_at = now() WHERE id = ${learnerId}`);
  });
  await held;
  const finalizing = finalize(learnerId, sessionId);
  // Wait until the finalize is queued on THIS learner's advisory lock.
  let waiting = false;
  for (let i = 0; i < 200 && !waiting; i++) {
    const [w] = await rows<{ n: number }>(sql`
      SELECT count(*)::int AS n FROM pg_locks
       WHERE locktype = 'advisory' AND NOT granted
         AND objid::text::bigint = (hashtext(${lockKey})::bigint & 4294967295)
    `);
    waiting = w.n > 0;
    if (!waiting) await new Promise((r) => setTimeout(r, 25));
  }
  assert.ok(waiting, "the finalize queued behind the apply's advisory lock");
  // Give a finalize that already holds a learner row lock time to hold it.
  await new Promise((r) => setTimeout(r, 200));
  proceed();
  const [applied, finalized] = await Promise.allSettled([apply, finalizing]);
  assert.equal(applied.status, "fulfilled", applied.status === "rejected" ? String((applied as PromiseRejectedResult).reason) : "");
  assert.equal(finalized.status, "fulfilled");
  const res = (finalized as PromiseFulfilledResult<any>).value;
  assert.equal(res.statusCode, 200, res.body);
  assert.ok(await revisionFor(sessionId), "the finalize committed its revision");
  const [profile] = await rows(sql`SELECT rebaseline_requested_at FROM learner_profiles WHERE learner_id = ${learnerId}`);
  assert.equal(profile.rebaseline_requested_at, null, "the finalize ran after the apply and satisfied its rebaseline request");
});

/** Poll pg_locks until a session is queued (not granted) on this advisory key. */
async function waitForAdvisoryWaiter(lockKey: string): Promise<boolean> {
  for (let i = 0; i < 200; i++) {
    const [w] = await rows<{ n: number }>(sql`
      SELECT count(*)::int AS n FROM pg_locks
       WHERE locktype = 'advisory' AND NOT granted
         AND objid::text::bigint = (hashtext(${lockKey})::bigint & 4294967295)
    `);
    if (w.n > 0) return true;
    await new Promise((r) => setTimeout(r, 25));
  }
  return false;
}

test("synthesis takes the revision writers' lock before it reads: a concurrent writer's revision is never re-used as its version", { skip: SKIP }, async () => {
  // Another revision writer (e.g. a recommendation apply) holds the
  // per-learner advisory lock and appends a revision. The synthesis must
  // queue on that lock BEFORE reading anything — so it allocates its
  // version above the concurrent writer's and never races it.
  const { runProfileSynthesis } = await import("../src/services/evidence-ledger.js");
  const { learnerId } = await seedLearner();
  const { sessionId } = await drive(learnerId, alternate);
  assert.equal((await finalize(learnerId, sessionId)).statusCode, 200);
  const baseline = await revisionFor(sessionId);
  const lockKey = `adaptive_profile:${learnerId}`;
  let holding!: () => void;
  const held = new Promise<void>((resolve) => (holding = resolve));
  let proceed!: () => void;
  const go = new Promise<void>((resolve) => (proceed = resolve));
  const writer = db.transaction(async (tx: any) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${lockKey}))`);
    holding();
    await go;
    await tx.execute(sql`
      INSERT INTO learner_adaptive_profiles
        (tenant_id, learner_id, profile_version, enrolled_grade, target_curriculum_grade, revision_reason, review_status)
      VALUES (${tenantId}, ${learnerId}, ${baseline.profile_version + 1}, '3', '3', 'recommendation_effect', 'approved')
    `);
  });
  await held;
  const synthesizing = runProfileSynthesis(db, { tenantId, learnerId, requestedBy: null });
  let queued = false;
  let early: { snapshots: number; pending: number } | undefined;
  try {
    queued = await waitForAdvisoryWaiter(lockKey);
    // Queued before its first read: nothing of the synthesis exists yet.
    [early] = await rows<{ snapshots: number; pending: number }>(sql`
      SELECT (SELECT count(*)::int FROM assessment_bundle_snapshots WHERE learner_id = ${learnerId}) AS snapshots,
             (SELECT count(*)::int FROM learner_adaptive_profiles WHERE learner_id = ${learnerId} AND review_status = 'pending_review') AS pending
    `);
  } finally {
    // Always release the held writer, so a failing assertion cannot hang the suite.
    proceed();
  }
  const [written, synthesized] = await Promise.allSettled([writer, synthesizing]);
  assert.ok(queued, "the synthesis queued behind the writer's advisory lock");
  assert.deepEqual(early, { snapshots: 0, pending: 0 });
  assert.equal(written.status, "fulfilled", written.status === "rejected" ? String((written as PromiseRejectedResult).reason) : "");
  assert.equal(synthesized.status, "fulfilled", synthesized.status === "rejected" ? String((synthesized as PromiseRejectedResult).reason) : "");
  const out: any = (synthesized as PromiseFulfilledResult<any>).value;
  assert.ok(!("error" in out), JSON.stringify(out));
  assert.equal(out.revision.profileVersion, baseline.profile_version + 2, "allocated above the concurrent writer's revision");
});

test("synthesis is atomic: a failed revision insert leaves no bundle snapshot and no new evidence behind", { skip: SKIP }, async () => {
  const { runProfileSynthesis } = await import("../src/services/evidence-ledger.js");
  const { learnerId } = await seedLearner();
  const { sessionId } = await drive(learnerId, alternate);
  assert.equal((await finalize(learnerId, sessionId)).statusCode, 200);
  // Fail THIS learner's pending revision insert — the synthesis's last write,
  // after it has materialized evidence and written its bundle snapshot.
  const fn = `aivo_test_fail_synth_${randomUUID().replace(/-/g, "")}`;
  await db.execute(sql.raw(`
    CREATE FUNCTION ${fn}() RETURNS trigger LANGUAGE plpgsql AS $$
    BEGIN
      IF NEW.learner_id = '${learnerId}'::uuid AND NEW.review_status = 'pending_review' THEN
        RAISE EXCEPTION 'test: revision insert refused';
      END IF;
      RETURN NEW;
    END $$
  `));
  await db.execute(sql.raw(`CREATE TRIGGER ${fn} BEFORE INSERT ON learner_adaptive_profiles FOR EACH ROW EXECUTE FUNCTION ${fn}()`));
  const count = async () =>
    (
      await rows<{ snapshots: number; evidence: number; revisions: number }>(sql`
        SELECT (SELECT count(*)::int FROM assessment_bundle_snapshots WHERE learner_id = ${learnerId}) AS snapshots,
               (SELECT count(*)::int FROM assessment_evidence WHERE learner_id = ${learnerId}) AS evidence,
               (SELECT count(*)::int FROM learner_adaptive_profiles WHERE learner_id = ${learnerId}) AS revisions
      `)
    )[0];
  try {
    const before = await count();
    await assert.rejects(runProfileSynthesis(db, { tenantId, learnerId, requestedBy: null }));
    assert.deepEqual(await count(), before, "every write of the failed synthesis rolled back");
  } finally {
    await db.execute(sql.raw(`DROP TRIGGER IF EXISTS ${fn} ON learner_adaptive_profiles`));
    await db.execute(sql.raw(`DROP FUNCTION IF EXISTS ${fn}()`));
  }
  // The same synthesis succeeds once nothing refuses it.
  const out: any = await runProfileSynthesis(db, { tenantId, learnerId, requestedBy: null });
  assert.ok(!("error" in out), JSON.stringify(out));
});

test("a new baseline retires the prior subject-less instructional override (cited in provenance) and credits a carried subject override to its own revision", { skip: SKIP }, async () => {
  const { learnerId } = await seedLearner();
  const recommendationId = randomUUID();
  const [prior] = await rows(sql`
    INSERT INTO learner_adaptive_profiles
      (tenant_id, learner_id, profile_version, enrolled_grade, target_curriculum_grade,
       academic_placements, access_profile, revision_reason, review_status, assessed_at)
    VALUES (${tenantId}, ${learnerId}, 1, '3', '3',
       ${JSON.stringify({
         geography: {
           targetGrade: "3",
           currentIndependentLevel: "2",
           currentInstructionalLevel: "3",
           assessedAt: "2026-02-01T09:00:00.000Z",
           source: "parent_approved_recommendation",
         },
       })}::jsonb,
       ${JSON.stringify({ instructionalOverride: { instructionalLevel: "2", source: "parent_approved_recommendation", recommendationId } })}::jsonb,
       'recommendation_effect', 'approved', '2026-02-01T09:00:00.000Z')
    RETURNING id
  `);
  const { sessionId } = await drive(learnerId, alternate);
  const res = await finalize(learnerId, sessionId);
  assert.equal(res.statusCode, 200, res.body);
  const rev = await revisionFor(sessionId);
  assert.equal(rev.access_profile.instructionalOverride, undefined, "the global override does not survive a new baseline");
  const retired = (rev.evidence_provenance as Array<{ source: string; detail: string }>).filter((e) =>
    e.detail.startsWith("instructional override retired"),
  );
  assert.equal(retired.length, 1, JSON.stringify(rev.evidence_provenance));
  assert.ok(retired[0]!.detail.includes(prior.id) && retired[0]!.detail.includes(recommendationId), retired[0]!.detail);
  // The subject override was not re-measured (geography is not in the bank): carried, credited to the decision.
  const geo = rev.academic_placements.geography;
  assert.equal(geo.source, "carried_forward");
  assert.equal(geo.carriedSource, "parent_approved_recommendation");
  assert.equal(geo.carriedFromRevisionId, prior.id);
  assert.equal(geo.currentInstructionalLevel, "3");
});

test("delivery bands record their own estimators: the global θ's serving estimator, the subjects' configured mode", { skip: SKIP }, async () => {
  // (a) A run finalized before any independent answer: the global posterior
  // is prior-only, so serving FALLS BACK to SGD while the configured
  // per-subject mode is the posterior. The global band must carry the SGD
  // label — the estimator its θ actually came from.
  const { learnerId } = await seedLearner();
  const s = await start(learnerId);
  // (b) A measured run: the subject bands carry the per-subject mode's label.
  const measured = await seedLearner();
  const { sessionId } = await drive(measured.learnerId, alternate);
  setEnv("AIVO_BASELINE_ESTIMATOR", "posterior");
  try {
    const res = await finalize(learnerId, s.sessionId);
    assert.equal(res.statusCode, 200, res.body);
    const res2 = await finalize(measured.learnerId, sessionId);
    assert.equal(res2.statusCode, 200, res2.body);
  } finally {
    setEnv("AIVO_BASELINE_ESTIMATOR", undefined);
  }
  const rev = await revisionFor(s.sessionId);
  const lineage = rev.measurement_lineage as Record<string, any>;
  assert.equal(lineage.servingFallbackReason, "posterior_prior_only", "serving fell back (the case this pins)");
  assert.equal(lineage.servingEstimatorVersion, "elo-sgd-3pl/1.0.0");
  assert.equal(rev.estimator_version, "aivo-posterior/1.0.0");
  const [learner] = await rows(sql`SELECT curriculum_alignment FROM learners WHERE id = ${learnerId}`);
  assert.equal(learner.curriculum_alignment.delivery_level_estimator, "elo-sgd-3pl/1.0.0", "the global θ is the SGD fallback's");

  const measuredRev = await revisionFor(sessionId);
  const [measuredLearner] = await rows(sql`SELECT curriculum_alignment FROM learners WHERE id = ${measured.learnerId}`);
  const alignment = measuredLearner.curriculum_alignment as Record<string, any>;
  assert.equal(alignment.delivery_level_estimator, measuredRev.measurement_lineage.servingEstimatorVersion);
  assert.ok(alignment.delivery_levels && Object.keys(alignment.delivery_levels).length > 0);
  assert.equal(alignment.delivery_levels_estimator, "aivo-posterior/1.0.0", "the subject θs are the posterior's");
});

test("legacy client-baseline finalize: no SEL θ, no stale kernel subject_estimates, completedAt kept", { skip: SKIP }, async () => {
  setEnv("AIVO_FEATURE_LEGACY_CLIENT_BASELINE", "1");
  try {
    const { learnerId } = await seedLearner();
    // A kernel finalize's record from an earlier run.
    await db.execute(sql`
      INSERT INTO learner_profiles (tenant_id, learner_id, subject_estimates)
      VALUES (${tenantId}, ${learnerId}, ${JSON.stringify({ math: { subjectKey: "math", basis: "estimated" } })}::jsonb)
    `);
    const bank: Array<Record<string, unknown>> = [];
    for (let i = 0; i < 12; i++) {
      for (const subjectId of ["math", "sel"]) {
        bank.push({
          id: `${subjectId}-${i}`,
          skillId: `${subjectId}.skill.${i % 3}`,
          difficulty: -1.5 + (i % 6) * 0.5,
          modalities: ["visual"],
          lightReading: false,
          subjectId,
        });
      }
    }
    const post = (url: string, payload: unknown) =>
      app.inject({ method: "POST", url, headers: { authorization: `Bearer ${adminToken}` }, payload: payload as any });
    const started = await post(`/api/assessments/adaptive-baseline/${learnerId}/start`, { bank, priorTheta: 0 });
    assert.equal(started.statusCode, 200, started.body);
    const { sessionId } = started.json() as { sessionId: string };
    let next = (started.json() as { nextItem: { id: string } | null }).nextItem;
    for (let i = 0; next && i < 40; i++) {
      const r = await post(`/api/assessments/adaptive-baseline/${learnerId}/respond`, {
        sessionId,
        item: next,
        response: { correct: i % 2 === 0, responseTimeMs: 1500 },
        bank,
      });
      assert.equal(r.statusCode, 200, r.body);
      const j = r.json() as { nextItem: { id: string } | null; stop: { stop?: boolean } | null };
      next = j.stop?.stop ? null : j.nextItem;
    }
    const completedAt = "2026-03-01T10:00:00.000Z";
    await db.execute(sql`UPDATE adaptive_baseline_sessions SET completed_at = ${completedAt} WHERE id = ${sessionId}`);
    const fin = await post(`/api/assessments/adaptive-baseline/${learnerId}/finalize`, { sessionId, bank });
    assert.equal(fin.statusCode, 200, fin.body);
    const body = fin.json() as { subjectThetas: Record<string, number> | null };
    assert.ok(body.subjectThetas && body.subjectThetas.math !== undefined, "math is estimated");
    assert.equal(body.subjectThetas!.sel, undefined, "the response carries no SEL θ");
    const [profile] = await rows(sql`SELECT subject_thetas, subject_estimates FROM learner_profiles WHERE learner_id = ${learnerId}`);
    assert.ok(profile.subject_thetas.math !== undefined);
    assert.equal(profile.subject_thetas.sel, undefined, "subject_thetas never carries an SEL θ");
    assert.equal(profile.subject_estimates, null, "the earlier kernel record no longer sits beside this run's placement");
    const row = await sessionRow(sessionId);
    assert.equal(new Date(row.completed_at).toISOString(), completedAt, "the run's own completion is kept");
  } finally {
    setEnv("AIVO_FEATURE_LEGACY_CLIENT_BASELINE", undefined);
  }
});

test("re-baseline carries forward what the baseline does not measure: accommodations (IEP-required kept), synthesis, adult/recommendation access + cognitive fields", { skip: SKIP }, async () => {
  const { lookupGoverningProfile } = await import("@aivo/db");
  const { learnerId } = await seedLearner();
  const recommendationId = randomUUID();
  const reviewerId = randomUUID();
  const accommodations = [
    { source: "iep", accommodation: "Extended time (1.5x)", required: true, confidence: 0.95 },
    { source: "teacher", accommodation: "Chunked directions", required: false, confidence: 0.6 },
    { token: "fidget_tool", source: "parent_approved_recommendation", required: false, recommendationId },
  ];
  const synthesisProfile = {
    communicationProfile: null,
    strengths: ["Visual memory"],
    interestsAndMotivators: ["dinosaurs"],
    regulationSupports: ["Movement breaks"],
    sensoryAccessNeeds: ["Noise-reducing headphones"],
    contextualBarriers: ["Timed tasks"],
    hypotheses: [],
    learnerVoice: [],
    contradictions: [],
    missingEvidence: [],
    evidenceSufficiency: [],
    limitations: [],
    reportedContext: [],
  };
  const adultProvenance = {
    evidenceIds: [randomUUID()],
    evidenceKinds: ["official_iep_504"],
    sourceRoles: ["official"],
    settings: ["school"],
    confidence: 0.9,
    contradiction: "none",
    verification: "verified",
  };
  const parentProvenance = { ...adultProvenance, evidenceKinds: ["informant_report"], sourceRoles: ["parent"], verification: "reported" };
  const fieldProvenance = {
    academicPlacements: { ...adultProvenance, evidenceKinds: ["direct_task"], sourceRoles: ["learner"] },
    accommodations: adultProvenance,
    accessProfile: adultProvenance,
    cognitiveProfile: parentProvenance,
    "synthesisProfile.strengths": parentProvenance,
    "recommendation:sensory_setting_change": { recommendationId, findingId: null, decidedBy: reviewerId, decidedRole: "PARENT" },
  };
  const priorAccess = {
    // θ-derived / telemetry: the new baseline re-measures these.
    readingAccessLevel: "prior-reading-level",
    languageComplexityLevel: "prior-language-level",
    // Adult/synthesis-sourced presentation supports the baseline never measures.
    // T01 / B2: processingTimeMultiplier is a documented/adult accommodation,
    // never inferred from response latency.
    processingTimeMultiplier: 2,
    visualSupportLevel: "high",
    audioSupportRequired: true,
    responseMode: "partner_assisted",
    choiceCountMax: 3,
    instructionChunkSize: "short",
    requiresReadAloud: true,
    requiresVisualSchedule: true,
    requiresSensoryBreaks: true,
    requiresAAC: true,
    reducedMotion: true,
    // Recommendation-applied fields (recommendation-svc apply).
    preferredSurfaces: ["tablet"],
    regulationSupports: ["Movement breaks"],
    sensorySettings: { preset: "low_stimulation" },
    languageSupports: { glossary: true },
  };
  const priorCognitive = {
    attentionEnduranceMinutes: 8,
    workingMemorySupport: "high",
    taskInitiationSupport: "moderate",
    cognitiveFlexibilitySupport: "light",
    frustrationTriggers: ["Timed tasks"],
    calmingStrategies: ["Movement breaks"],
    motivationThemes: ["dinosaurs"],
    specialInterests: ["dinosaurs"],
    functioningLevel: "emerging",
    tutorStrategy: { pacing: "slow" },
  };
  const [prior] = await rows(sql`
    INSERT INTO learner_adaptive_profiles
      (tenant_id, learner_id, profile_version, enrolled_grade, target_curriculum_grade,
       academic_placements, access_profile, cognitive_profile, accommodations,
       field_provenance, synthesis_profile, revision_reason, review_status,
       reviewed_by, reviewed_at, assessed_at)
    VALUES (${tenantId}, ${learnerId}, 1, '3', '3',
       ${JSON.stringify({ math: { targetGrade: "3", currentIndependentLevel: "1", currentSupportedLevel: "1", currentInstructionalLevel: "1", source: "baseline" } })}::jsonb,
       ${JSON.stringify(priorAccess)}::jsonb,
       ${JSON.stringify(priorCognitive)}::jsonb,
       ${JSON.stringify(accommodations)}::jsonb,
       ${JSON.stringify(fieldProvenance)}::jsonb,
       ${JSON.stringify(synthesisProfile)}::jsonb,
       'recommendation_effect', 'approved', ${reviewerId}, now(), '2026-02-01T09:00:00.000Z')
    RETURNING id, profile_version
  `);

  const { sessionId } = await drive(learnerId, alternate);
  const res = await finalize(learnerId, sessionId);
  assert.equal(res.statusCode, 200, res.body);
  const rev = await revisionFor(sessionId);
  assert.equal(rev.profile_version, prior.profile_version + 1, "append-only: the next version");
  assert.equal(rev.revision_reason, "baseline");
  assert.equal(rev.review_status, "approved", "baseline review semantics unchanged");
  assert.equal(rev.reviewed_by, null, "no reviewer is invented for a baseline revision");

  // The NEW revision governs — and still carries every required accommodation.
  const governing = await lookupGoverningProfile(db, { tenantId, learnerId });
  assert.equal(governing.status, "approved");
  if (governing.status !== "approved") return;
  assert.equal(governing.revision.id, rev.id, "the re-baseline revision governs");
  assert.deepEqual(governing.requiredAccommodationSources, [{ accommodation: "Extended time (1.5x)", authority: "iep" }]);

  // Accommodations: all of them, required and adult/recommendation-sourced, verbatim.
  assert.deepEqual(rev.accommodations, accommodations);
  // Synthesized EF / regulation data.
  assert.deepEqual(rev.synthesis_profile, synthesisProfile);

  // Access: the baseline re-measures its own fields…
  const ap = rev.access_profile;
  assert.notEqual(ap.readingAccessLevel, "prior-reading-level", "θ-derived reading access level is re-measured");
  assert.notEqual(ap.languageComplexityLevel, "prior-language-level", "θ-derived language level is re-measured");
  // D7: the prior's unattributed language level was a baseline's global band,
  // not an adult cap — retired, and this run's global band is recorded apart.
  assert.equal(ap.languageComplexityLevel, undefined, "a baseline language band is never carried as a language cap");
  assert.equal(typeof ap.baselineLanguageLevel, "string", "the global θ band is recorded as baselineLanguageLevel");
  assert.ok(
    ["none", "moderate_pacing_observed", "may_benefit_from_extended_pacing"].includes(ap.pacingHypothesis),
    "latency telemetry is re-measured as a pacing hypothesis",
  );
  assert.equal(rev.academic_placements.math.source, "baseline", "placements are re-measured");
  // …and carries forward everything it does not measure.
  for (const key of [
    "processingTimeMultiplier",
    "visualSupportLevel",
    "audioSupportRequired",
    "responseMode",
    "choiceCountMax",
    "instructionChunkSize",
    "requiresReadAloud",
    "requiresVisualSchedule",
    "requiresSensoryBreaks",
    "requiresAAC",
    "reducedMotion",
    "preferredSurfaces",
    "regulationSupports",
    "sensorySettings",
    "languageSupports",
  ] as const) {
    assert.deepEqual(ap[key], priorAccess[key], `accessProfile.${key} carried forward`);
  }
  // Cognitive: the baseline measures none of it — every adult/recommendation value carried.
  assert.deepEqual(rev.cognitive_profile, priorCognitive);

  // Field provenance travels with the carried assertions; the placements'
  // provenance does not (this run re-measured them).
  const fp = rev.field_provenance;
  assert.deepEqual(fp.accommodations, fieldProvenance.accommodations);
  assert.deepEqual(fp.accessProfile, fieldProvenance.accessProfile);
  assert.deepEqual(fp.cognitiveProfile, fieldProvenance.cognitiveProfile);
  assert.deepEqual(fp["synthesisProfile.strengths"], fieldProvenance["synthesisProfile.strengths"]);
  assert.deepEqual(fp["recommendation:sensory_setting_change"], fieldProvenance["recommendation:sensory_setting_change"]);
  assert.equal(fp.academicPlacements, undefined, "re-measured placements do not inherit the prior provenance");
  // The carry is never silent: provenance cites the revision it came from.
  const carried = (rev.evidence_provenance as Array<{ source: string; detail: string }>).filter((e) =>
    e.detail.startsWith("carried forward from governing revision"),
  );
  assert.equal(carried.length, 1, JSON.stringify(rev.evidence_provenance));
  assert.ok(carried[0]!.detail.includes(prior.id), carried[0]!.detail);

  // The prior revision is untouched (append-only lineage).
  const [priorAfter] = await rows(
    sql`SELECT accommodations, synthesis_profile, review_status FROM learner_adaptive_profiles WHERE id = ${prior.id}`,
  );
  assert.deepEqual(priorAfter.accommodations, accommodations);
  assert.deepEqual(priorAfter.synthesis_profile, synthesisProfile);
  assert.equal(priorAfter.review_status, "approved");
});
