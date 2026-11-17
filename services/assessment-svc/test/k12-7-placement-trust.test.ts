/**
 * K12-7 placement trust — the frozen placement bank through the REAL routes.
 *
 * What a deployment's bank state does to a learner, proven end to end on
 * `/api/baseline/:learnerId/{start,respond,pause,finalize}` (Fastify inject,
 * real Postgres):
 *
 *   1. an EMPTY bank database fails closed in production/staging with the
 *      typed `bank_unavailable` refusal and opens no session;
 *   2. a RESTORED approved frozen snapshot serves, and the session PINS it:
 *      bank id + version + pool hash in `bankRef`, the version and each
 *      subject's source version in `bankParams`, the measured language named;
 *   3. pause / resume keeps one run on the same pinned snapshot hash;
 *   4. a NEWER approved version holding ONE subject's pool reduces nothing:
 *      new starts draw the same pools, an in-flight run continues;
 *   5. a NEWER version that keeps every pool becomes the default, and a run
 *      pinned before it — in the pre-K12-7 persisted shape — replays on the
 *      version it started on through its last answer and its finalize;
 *   6. a pinned version that is WITHDRAWN (no longer review-approved) is a
 *      typed, resumable refusal on every write — never another version;
 *   7. a finalized Discovery v1 run holds no science / social-studies
 *      estimate, says so beside the enrolled grade, and never rewrites it.
 *
 * DB-backed (skips without AIVO_TEST_DATABASE_URL / DATABASE_URL on ordinary
 * runs; FAILS without one under AIVO_REQUIRE_DB_CERTIFICATION=1). Like
 * baseline-bank-insufficient.test.ts, the suite provisions its OWN database
 * on the same server, migrated to the same journal: the routes serve the
 * `baseline-core` bank, and this suite must decide every version of it
 * without touching the bank any other suite reads. The serving default is the
 * real, review-approved v2 content (the checked-in bank file, mapped exactly
 * as the importer writes it); the newer versions are SYNTHETIC fixture items,
 * labelled as such. Every identity is synthetic. The database is dropped.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { dbSuiteDatabaseUrl } from "./helpers/db-gate.js";
import { createBaselineRunFixture, type BaselineRunFixture, type SeededLearner, type StartBody } from "./helpers/baseline-run.js";
import { bankRowsFromJson, readBankJson } from "./helpers/bank-json-db.js";

const URL = dbSuiteDatabaseUrl() ?? "";
const SKIP = !URL;

const V2_ROWS = bankRowsFromJson(readBankJson());
/** The serving default's version label (the checked-in, review-approved v2 bank file). */
const V2_VERSION = "v2.0.0";

let fx: BaselineRunFixture;
let admin: any = null;
let isolatedDbName = "";
let sqlTag: any;
let clearBankCache: () => void = () => {};
let envBefore: Record<string, string | undefined> = {};

/** SYNTHETIC fixture items — not curriculum content: a qualified pool for ONE subject at every grade K-12. */
function fixtureSubjectPool(subject: string, perGrade = 4): Array<Record<string, any>> {
  const rows: Array<Record<string, any>> = [];
  for (let grade = 0; grade <= 12; grade += 1) {
    for (let n = 0; n < perGrade; n += 1) {
      rows.push({
        itemKey: `k12-7-fixture.${subject}.g${grade}.${n}`,
        subject,
        skillId: `k12-7-fixture.${subject}.g${grade}.skill${n}`,
        gradeBand: grade === 0 ? "K" : String(grade),
        surface: "multiple_choice",
        prompt: `K12-7 fixture item (synthetic, not curriculum content): ${subject} grade ${grade} #${n}`,
        choices: [
          { id: "a", label: "Fixture choice A" },
          { id: "b", label: "Fixture choice B" },
        ],
        answerKey: "a",
        hints: [],
        modalities: ["visual"],
        lightReading: false,
        irtA: 1,
        irtB: Number(((grade - 4) * 0.55).toFixed(2)),
        irtC: 0,
        calibrationMethod: "authored_provisional",
        calibrationSampleSize: 0,
      });
    }
  }
  return rows;
}

async function insertBankVersion(
  version: string,
  rows: Array<Record<string, any>>,
  opts: { reviewState?: string; frozen?: boolean } = {},
): Promise<void> {
  const { assessmentBankVersions, assessmentBankItems } = await import("@aivo/db");
  const { recomputeImportContentHash } = await import("../src/services/bank-inventory.js");
  const frozen = opts.frozen ?? true;
  const [v] = await fx.db
    .insert(assessmentBankVersions)
    .values({
      bankId: "baseline-core",
      version,
      // The importer's own content hash over these rows.
      contentHash: recomputeImportContentHash("baseline-core", version, rows as any),
      reviewedBy: "k12-7 placement trust suite (synthetic reviewer)",
      reviewedAt: new Date(),
      reviewState: opts.reviewState ?? "approved",
      frozen,
      frozenAt: frozen ? new Date() : null,
    })
    .returning();
  for (let i = 0; i < rows.length; i += 100) {
    await fx.db.insert(assessmentBankItems).values(rows.slice(i, i + 100).map((r) => ({ ...r, bankVersionId: v.id })));
  }
  clearBankCache();
}

async function setReviewState(version: string, reviewState: string): Promise<void> {
  await fx.db.execute(
    sqlTag`UPDATE assessment_bank_versions SET review_state = ${reviewState} WHERE bank_id = 'baseline-core' AND version = ${version}`,
  );
  clearBankCache();
}

/** Run `fn` with NODE_ENV (and optional knobs) set, the bank cache cleared around it. */
async function withEnv<T>(env: Record<string, string | undefined>, fn: () => Promise<T>): Promise<T> {
  const saved: Record<string, string | undefined> = {};
  for (const [k, v] of Object.entries(env)) {
    saved[k] = process.env[k];
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  clearBankCache();
  try {
    return await fn();
  } finally {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
    clearBankCache();
  }
}

const state = async (sessionId: string) => (await fx.session(sessionId)).state as Record<string, any>;
const start = async (l: SeededLearner, payload: Record<string, unknown> = {}) => fx.start(l.learnerId, fx.parentToken, payload);

before(async () => {
  if (SKIP) return;
  for (const k of ["NODE_ENV", "AIVO_BASELINE_DISCOVERY_SECTIONS", "AIVO_BASELINE_BANK_ACCEPT_NARROWER"]) envBefore[k] = process.env[k];
  delete process.env.AIVO_BASELINE_DISCOVERY_SECTIONS;
  delete process.env.AIVO_BASELINE_BANK_ACCEPT_NARROWER;
  const { createDb, provisionTestDatabase } = await import("@aivo/db");
  const { sql } = await import("drizzle-orm");
  const { clearBankCacheForTest } = await import("../src/services/assessment-bank-db.js");
  sqlTag = sql;
  clearBankCache = clearBankCacheForTest;
  // A dedicated database on the same server, migrated to the same journal.
  // CREATE DATABASE cannot run inside a transaction; execute() opens none.
  isolatedDbName = `assessment_k12_7_trust_${process.pid}_${Date.now()}`;
  admin = createDb(URL);
  await admin.execute(sql.raw(`CREATE DATABASE "${isolatedDbName}"`));
  const isolatedUrl = new globalThis.URL(URL);
  isolatedUrl.pathname = `/${isolatedDbName}`;
  const provisioned = await provisionTestDatabase(isolatedUrl.toString());
  await provisioned.teardown();
  fx = await createBaselineRunFixture(isolatedUrl.toString(), "K12-7 Placement Trust (synthetic tenant)");
});

after(async () => {
  if (SKIP) return;
  for (const [k, v] of Object.entries(envBefore)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  clearBankCache();
  await fx?.cleanup();
  if (admin) {
    try {
      if (isolatedDbName) await admin.execute(sqlTag.raw(`DROP DATABASE IF EXISTS "${isolatedDbName}" WITH (FORCE)`));
    } finally {
      await (admin as any).$client?.end?.({ timeout: 2 });
    }
  }
});

test("empty bank database: production/staging /start fails closed with the typed bank_unavailable refusal and opens no session", { skip: SKIP }, async () => {
  const [{ n }] = await fx.rows<{ n: number }>(sqlTag`SELECT count(*)::int AS n FROM assessment_bank_versions`);
  assert.equal(n, 0, "the topology is asserted: this database holds no bank version at all");
  const learner = await fx.seedLearner({ gradeLevel: "Grade 7" });
  for (const env of ["production", "staging"]) {
    for (const discovery of [undefined, "1"]) {
      const res = await withEnv({ NODE_ENV: env, AIVO_BASELINE_DISCOVERY_SECTIONS: discovery }, () => start(learner));
      assert.equal(res.statusCode, 503, `${env}/${discovery ?? "legacy"}: ${res.body}`);
      const body = res.json();
      assert.equal(body.error, "bank_unavailable");
      assert.equal(body.code, "bank_unavailable");
      assert.equal(body.reason, "no_servable_bank");
      assert.equal(body.retryable, false);
      assert.equal(JSON.stringify(body).includes("pnpm"), false, "no operator instruction leaks to the client");
    }
  }
  assert.deepEqual(await fx.sessionsOf(learner.learnerId), [], "a refusal leaves nothing to resume");

  // A frozen version that is NOT review-approved is the same state in production: nothing servable.
  await insertBankVersion("v0.9.0", V2_ROWS, { reviewState: "pending_review" });
  // …and so is an approved version that was never frozen.
  await insertBankVersion("v0.9.1", V2_ROWS, { frozen: false });
  const pendingOnly = await withEnv({ NODE_ENV: "production" }, () => start(learner));
  assert.equal(pendingOnly.statusCode, 503, pendingOnly.body);
  assert.equal(pendingOnly.json().code, "bank_unavailable");
  assert.deepEqual(await fx.sessionsOf(learner.learnerId), []);
  await fx.db.execute(sqlTag`DELETE FROM assessment_bank_items`);
  await fx.db.execute(sqlTag`DELETE FROM assessment_bank_versions`);
  clearBankCache();
});

let legacyLearner: SeededLearner;
let legacySession = "";
let legacyHash = "";

test("a restored approved frozen snapshot serves; the run pins bank id + version + pool hash and names each subject's source version and language", { skip: SKIP }, async () => {
  await insertBankVersion(V2_VERSION, V2_ROWS);
  legacyLearner = await fx.seedLearner({ gradeLevel: "Grade 7" });
  const res = await withEnv({ NODE_ENV: "staging" }, () => start(legacyLearner));
  assert.equal(res.statusCode, 200, res.body);
  const body = res.json() as StartBody & Record<string, any>;
  assert.deepEqual(body.bank, { bankId: "baseline-core", bankVersion: V2_VERSION });
  assert.ok(body.item?.servedItemId, "a frozen serving instance");
  assert.equal(body.personalization.scoredSource, "reviewed_bank");
  // The language each subject is measured in is named on the response and pinned on the run.
  assert.equal(body.placementLanguage.requestedLocale, "en");
  assert.equal(body.placementLanguage.fallbackApplied, false);
  const measuredIn = Object.values(body.placementLanguage.subjects as Record<string, { measuredInLanguage: string }>);
  assert.ok(measuredIn.length >= 5 && measuredIn.every((subject) => subject.measuredInLanguage === "en"));

  legacySession = body.sessionId;
  const s = await state(legacySession);
  assert.equal(s.bankRef.bankId, "baseline-core");
  assert.equal(s.bankRef.bankVersion, V2_VERSION);
  assert.match(s.bankRef.itemPoolSnapshotHash, /^fnv1a64-[0-9a-f]{16}$/);
  legacyHash = s.bankRef.itemPoolSnapshotHash;
  // K12-7: a legacy run pins its version too, and records which version each subject's pool came from.
  assert.equal(s.bankParams.bankVersion, V2_VERSION);
  assert.equal(s.bankParams.selectionVersion, undefined);
  assert.deepEqual(Object.keys(s.bankParams.subjectBankVersions).sort(), ["math", "reading", "science", "sel", "social_studies", "writing"]);
  assert.deepEqual([...new Set(Object.values(s.bankParams.subjectBankVersions))], [V2_VERSION]);
  assert.equal(s.bankParams.placementLanguage.requestedLocale, "en");
  // The frozen serving row names the bank it was drawn from.
  const [inst] = await fx.rows(sqlTag`SELECT bank_id, bank_version FROM baseline_generated_items WHERE session_id = ${legacySession}`);
  assert.deepEqual(inst, { bank_id: "baseline-core", bank_version: 2 });
});

test("pause / resume keeps ONE Discovery run on the same pinned snapshot: same bank, same pool hash, same language pin", { skip: SKIP }, async () => {
  const learner = await fx.seedLearner({ gradeLevel: "Grade 4" });
  await withEnv({ NODE_ENV: "staging", AIVO_BASELINE_DISCOVERY_SECTIONS: "1" }, async () => {
    const res = await start(learner);
    assert.equal(res.statusCode, 200, res.body);
    const started = res.json() as StartBody & Record<string, any>;
    const pinned = await state(started.sessionId);
    assert.equal(pinned.bankParams.selectionVersion, "discovery-v1");
    assert.equal(pinned.bankParams.bankVersion, V2_VERSION);
    assert.deepEqual([...new Set(Object.values(pinned.bankParams.subjectBankVersions))], [V2_VERSION]);
    // Discovery v1 never holds a science / social-studies item.
    assert.deepEqual(Object.keys(pinned.bankParams.subjectBankVersions).sort(), ["math", "reading", "sel", "writing"]);

    await fx.answer(learner.learnerId, fx.parentToken, started, { count: 2 });
    const paused = await fx.app.inject({
      method: "POST",
      url: `/api/baseline/${learner.learnerId}/pause`,
      headers: { authorization: `Bearer ${fx.parentToken}` },
      payload: { sessionId: started.sessionId, reason: "finish_later" },
    });
    assert.equal(paused.statusCode, 200, paused.body);

    const again = await start(learner);
    assert.equal(again.statusCode, 200, again.body);
    const resumed = again.json() as StartBody & Record<string, any>;
    assert.equal(resumed.resumed, true);
    assert.equal(resumed.sessionId, started.sessionId, "one run, never a second bundle");
    assert.deepEqual(resumed.bank, { bankId: "baseline-core", bankVersion: V2_VERSION });
    assert.equal(resumed.itemsAnswered, 2);
    assert.deepEqual(resumed.placementLanguage, started.placementLanguage);
    const after = await state(started.sessionId);
    assert.deepEqual(after.bankRef, pinned.bankRef, "the pinned ref (id, version, pool hash) is untouched by pause/resume");
    assert.deepEqual(after.bankParams, pinned.bankParams);
    assert.deepEqual(await fx.sessionsOf(learner.learnerId), [{ id: started.sessionId, status: "in_progress" }]);
  });
});

test("a NEWER approved version holding ONE subject's pool reduces nothing: new starts draw the same pools and an in-flight run continues", { skip: SKIP }, async () => {
  const { loadServedPlacementBank, clearServedPlacementBankCache } = await import("../src/services/placement-area-bank.js");
  clearServedPlacementBankCache();
  const servedBefore = await loadServedPlacementBank(fx.db, { prodLike: true });

  // v3.0.0: frozen, review-approved, a qualified math pool — and nothing else.
  await insertBankVersion("v3.0.0", fixtureSubjectPool("math"));

  await withEnv({ NODE_ENV: "production" }, async () => {
    clearServedPlacementBankCache();
    assert.deepEqual(await loadServedPlacementBank(fx.db, { prodLike: true }), servedBefore, "the family view's placement subjects are unchanged");
    assert.equal(servedBefore?.bankVersion, V2_VERSION);

    // New starts, every other subject and several grades: still served, from v2, with every pool.
    for (const gradeLevel of ["K", "Grade 3", "Grade 7", "Grade 12"]) {
      const learner = await fx.seedLearner({ gradeLevel });
      const res = await start(learner);
      assert.equal(res.statusCode, 200, `${gradeLevel}: ${res.body}`);
      const body = res.json() as StartBody & Record<string, any>;
      assert.deepEqual(body.bank, { bankId: "baseline-core", bankVersion: V2_VERSION }, gradeLevel);
      const s = await state(body.sessionId);
      for (const subject of ["math", "reading", "science", "social_studies", "writing"]) {
        assert.equal(s.bankParams.subjectBankVersions[subject], V2_VERSION, `${subject} @ ${gradeLevel}`);
      }
    }
    // Discovery v1 keeps its reading floor (the narrow version has no reading at all).
    const discoveryLearner = await fx.seedLearner({ gradeLevel: "Grade 9" });
    process.env.AIVO_BASELINE_DISCOVERY_SECTIONS = "1";
    try {
      const res = await start(discoveryLearner);
      assert.equal(res.statusCode, 200, res.body);
      assert.deepEqual(res.json().bank, { bankId: "baseline-core", bankVersion: V2_VERSION });
    } finally {
      delete process.env.AIVO_BASELINE_DISCOVERY_SECTIONS;
    }

    // The run pinned before the publish answers its next item on the same pool.
    const resumed = (await start(legacyLearner)).json() as StartBody;
    assert.equal(resumed.sessionId, legacySession);
    await fx.answer(legacyLearner.learnerId, fx.parentToken, resumed, { count: 1 });
    assert.equal((await state(legacySession)).bankRef.itemPoolSnapshotHash, legacyHash);
  });
});

test("a NEWER version that keeps every pool becomes the default; a run pinned before it (pre-K12-7 state shape) replays on its own version through finalize", { skip: SKIP }, async () => {
  // The state a build before K12-7 persisted for a legacy run: no version in
  // bankParams, the bank it started on in bankRef only.
  await fx.db.execute(sqlTag`
    UPDATE adaptive_baseline_sessions
       SET state = state #- '{bankParams,bankVersion}' #- '{bankParams,subjectBankVersions}'
     WHERE id = ${legacySession}`);
  const legacyShape = await state(legacySession);
  assert.equal("bankVersion" in legacyShape.bankParams, false);
  assert.equal(legacyShape.bankRef.bankVersion, V2_VERSION);

  // v4.0.0 = every v2 pool plus the new math pool, frozen and approved.
  await insertBankVersion("v4.0.0", [...V2_ROWS, ...fixtureSubjectPool("math")]);

  await withEnv({ NODE_ENV: "staging" }, async () => {
    // A NEW run starts on the new default…
    const fresh = await fx.seedLearner({ gradeLevel: "Grade 7" });
    const freshRes = await start(fresh);
    assert.equal(freshRes.statusCode, 200, freshRes.body);
    assert.deepEqual(freshRes.json().bank, { bankId: "baseline-core", bankVersion: "v4.0.0" });

    // …the run pinned before it resumes ITS bank, answers to its last item and finalizes.
    const resumedRes = await start(legacyLearner);
    assert.equal(resumedRes.statusCode, 200, resumedRes.body);
    const resumed = resumedRes.json() as StartBody & Record<string, any>;
    assert.equal(resumed.sessionId, legacySession, "the run is resumed, not abandoned for a new one");
    assert.equal(resumed.resumed, true);
    assert.deepEqual(resumed.bank, { bankId: "baseline-core", bankVersion: V2_VERSION });
    const answers = await fx.answer(legacyLearner.learnerId, fx.parentToken, resumed);
    assert.equal(answers.at(-1)?.body.done, true);
    const done = await state(legacySession);
    assert.equal(done.bankRef.itemPoolSnapshotHash, legacyHash, "the pool hash pinned at start is the one the last answer verified");
    assert.equal(done.bankRef.bankVersion, V2_VERSION);

    const finalized = await fx.finalize(legacyLearner.learnerId, fx.parentToken, legacySession);
    assert.equal(finalized.statusCode, 200, finalized.body);
  });

  // Every persisted trace of the run names the version it was measured on.
  const [revision] = await fx.rows<Record<string, any>>(sqlTag`
    SELECT calibration_version, measurement_lineage
      FROM learner_adaptive_profiles
     WHERE learner_id = ${legacyLearner.learnerId} AND source_baseline_session_id = ${legacySession}`);
  assert.equal(revision.calibration_version, `baseline-core@${V2_VERSION}`);
  assert.equal(revision.measurement_lineage.bankVersion, V2_VERSION);
  assert.equal(revision.measurement_lineage.itemPoolSnapshotHash, legacyHash);
  assert.match(revision.measurement_lineage.bankContentHash, /^sha256:[0-9a-f]{64}$/);
  const [profile] = await fx.rows<Record<string, any>>(sqlTag`SELECT subject_estimates FROM learner_profiles WHERE learner_id = ${legacyLearner.learnerId}`);
  const estimates = Object.entries(profile.subject_estimates as Record<string, any>);
  assert.ok(estimates.length > 0);
  for (const [subject, record] of estimates) {
    assert.equal(record.lineage.bankVersion, V2_VERSION, `${subject} names its source version`);
    assert.equal(record.lineage.bankContentHash, revision.measurement_lineage.bankContentHash, subject);
  }
  const served = await fx.rows<{ bank_version: number }>(sqlTag`SELECT DISTINCT bank_version FROM baseline_generated_items WHERE session_id = ${legacySession}`);
  assert.deepEqual(served, [{ bank_version: 2 }], "no serving of the run came from another version");
});

test("a pinned version that is withdrawn is a typed, resumable refusal on every write — never another version", { skip: SKIP }, async () => {
  // A run pinned to v4.0.0 (the default since the previous case).
  const learner = await fx.seedLearner({ gradeLevel: "Grade 5" });
  const started = await withEnv({ NODE_ENV: "staging" }, async () => (await start(learner)).json() as StartBody & Record<string, any>);
  assert.deepEqual(started.bank, { bankId: "baseline-core", bankVersion: "v4.0.0" });
  const pinned = await state(started.sessionId);

  // Review approval of v4.0.0 is withdrawn mid-run.
  await setReviewState("v4.0.0", "pending_review");
  await withEnv({ NODE_ENV: "staging" }, async () => {
    const answer = await fx.respond(learner.learnerId, fx.parentToken, fx.answerPayload(started.sessionId, started.item!));
    assert.equal(answer.statusCode, 409, answer.body);
    assert.deepEqual(answer.json(), { error: "bank_integrity_error", code: "bank_integrity_error", reason: "bank_version_unavailable", retryable: false });
    const finalize = await fx.finalize(learner.learnerId, fx.parentToken, started.sessionId);
    assert.equal(finalize.statusCode, 409, finalize.body);
    assert.equal(finalize.json().error, "bank_integrity_error");
    // Nothing was scored, no placement exists, and the run is intact.
    const after = await fx.session(started.sessionId);
    assert.equal(after.status, "in_progress");
    assert.deepEqual((after.state as any).bankRef, pinned.bankRef);
    assert.equal((after.state as any).itemsAnswered, 0);
    assert.deepEqual(await fx.rows(sqlTag`SELECT id FROM learner_adaptive_profiles WHERE learner_id = ${learner.learnerId}`), []);
  });

  // Approval restored: the same run continues on the same pinned pool.
  await setReviewState("v4.0.0", "approved");
  await withEnv({ NODE_ENV: "staging" }, async () => {
    const answer = await fx.respond(learner.learnerId, fx.parentToken, fx.answerPayload(started.sessionId, started.item!));
    assert.equal(answer.statusCode, 200, answer.body);
    assert.equal((await state(started.sessionId)).bankRef.itemPoolSnapshotHash, pinned.bankRef.itemPoolSnapshotHash);
  });
});

test("Discovery v1 never estimates science or social studies: the missing estimate sits beside the enrolled grade, which is never rewritten", { skip: SKIP }, async () => {
  const learner = await fx.seedLearner({ gradeLevel: "Grade 6" });
  await withEnv({ NODE_ENV: "staging", AIVO_BASELINE_DISCOVERY_SECTIONS: "1" }, async () => {
    const res = await start(learner);
    assert.equal(res.statusCode, 200, res.body);
    const started = res.json() as StartBody & Record<string, any>;
    const answers = await fx.answer(learner.learnerId, fx.parentToken, started);
    assert.equal(answers.at(-1)?.body.done, true, "the bundle ran to its last answer");
    const finalized = await fx.finalize(learner.learnerId, fx.parentToken, started.sessionId);
    assert.equal(finalized.statusCode, 200, finalized.body);
  });

  const [row] = await fx.rows<Record<string, any>>(sqlTag`
    SELECT l.grade_level, l.curriculum_alignment, p.subject_estimates, p.subject_thetas
      FROM learners l JOIN learner_profiles p ON p.learner_id = l.id
     WHERE l.id = ${learner.learnerId}`);
  // The enrolled grade is the record it was: finalize never rewrites it.
  assert.equal(row.grade_level, "Grade 6");
  // No estimate, θ or measurement record exists for a subject Discovery v1 does not administer.
  const outOfBlueprint = (key: string) => /science|social[-_]studies/.test(key);
  const estimated = Object.keys(row.subject_estimates ?? {});
  assert.ok(estimated.includes("math") && estimated.includes("reading"), `measured: ${estimated.join(", ")}`);
  assert.deepEqual(estimated.filter(outOfBlueprint), []);
  assert.deepEqual(Object.keys(row.subject_thetas ?? {}).filter(outOfBlueprint), []);
  // What the placement record says instead: not measured — with the band the
  // lessons are served at set to the ENROLLED band and labelled as such.
  const alignment = row.curriculum_alignment as Record<string, any>;
  assert.equal(alignment.delivery_levels_status.science, "not_measured");
  assert.equal(alignment.delivery_levels_status["social-studies"], "not_measured");
  assert.ok(
    alignment.delivery_levels_status.math === "sufficient" ||
      alignment.delivery_levels_status.math === "provisional",
    `expected sufficient or provisional for math, got ${alignment.delivery_levels_status.math}`,
  );
  assert.equal(alignment.delivery_levels.science, alignment.grade_band, "an unmeasured subject is served at the enrolled band");
  assert.equal(alignment.delivery_levels["social-studies"], alignment.grade_band);
  // The four-area coverage on the revision has exactly the four areas — never a science one.
  const [revision] = await fx.rows<Record<string, any>>(sqlTag`
    SELECT discovery_coverage FROM learner_adaptive_profiles
     WHERE learner_id = ${learner.learnerId} ORDER BY profile_version DESC LIMIT 1`);
  assert.deepEqual(
    (revision.discovery_coverage.areas as Array<{ key: string }>).map((a) => a.key),
    ["math", "ela", "speech", "sel"],
  );
});
