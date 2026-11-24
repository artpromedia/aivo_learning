/**
 * C12: the journey server-evidence exporter against real Postgres, end to end
 * through the journey-evidence verifier (C11).
 *
 * Sessions are prepared, answered and completed through the ACTUAL routes
 * (`buildApp()` driven with `app.inject`). The exporter
 * (scripts/release/journey-server-evidence-export.mjs) then reads the same
 * database through its own read-only connection, and its signed export is
 * checked by scripts/curriculum/journey-evidence.mjs against receipts built
 * with the e2e journey recorder from what the routes answered.
 *
 * THIS IS A TEST DATABASE. The candidate manifest is synthetic, so the export
 * is labelled a test export and the verifier awards nothing: every receipt
 * here, although it claims to be live so that the verifier runs every live
 * cross-check, is rejected for its synthetic candidate. What the suite shows
 * is that those are the ONLY reasons left, that a tampered export, a
 * wrong-tenant or wrong-build session and a wrong database are refused, and
 * that this database can never yield an export a real candidate could use.
 * No device, browser or model was involved; nothing here is journey evidence.
 *
 * DB-gated like every learning-svc suite (skips without DATABASE_URL,
 * REQUIRED under AIVO_REQUIRE_DB_CERTIFICATION=1). Synthetic identities and
 * synthetic work only.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { signJWT } from "@aivo/security";
import { correctAnswerFor, type Step } from "@aivo/lesson-shell";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import { lessonServingDecision } from "../src/services/lesson-script-mode.js";
import { LESSON_PROMPT_VERSION, LESSON_SCHEMA_VERSION, MODEL_POLICY_VERSION } from "../src/services/lesson-script-versions.js";
import { bootHarness, call, complete, seedFamily, sessionRow, shellEvents, storedShell, wrongAnswerFor, type CallResult, type Family, type Harness } from "./helpers/k12-7-harness.js";
import { createJourneyRecorder, opaqueRef, type JourneyReceipt } from "../../../e2e/utils/journey-receipt.js";
import {
  DATABASE_URL_ENV,
  ExportRefusal,
  TEST_EXPORT_NOTICE,
  exportJourneyServerEvidence,
  openReadOnly,
  readDatabaseIdentity,
  sha256Ref,
} from "../../../scripts/release/journey-server-evidence-export.mjs";
import { checkServerEvidence, signServerEvidence, verifyJourneyEvidence, SERVER_EVIDENCE_KEY_ENV } from "../../../scripts/curriculum/journey-evidence.mjs";

const SKIP = dbSuiteSkip();
const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const KEY = "c12-test-journey-server-evidence-key-0123456789";
const realFetch = globalThis.fetch;
const stamp = randomBytes(4).toString("hex");
/** The build and the candidate label this process serves under for the suite. Both are test values. */
const COMMIT = randomBytes(20).toString("hex");
const CANDIDATE_ID = `SYNTHETIC-c12-test-candidate-${stamp}`;
const OTHER_COMMIT = randomBytes(20).toString("hex");
const SYNTHETIC_NOTICE = "SYNTHETIC C12 test candidate - a test database, not learner, device or release evidence";
/** Text a learner typed in this suite. None of it may reach the export. */
const SECRET = { working: `zebra-c12-working-${stamp}`, denied: `zebra-c12-denied-${stamp}` };

let h: Harness;
let sql: any;
let candidate: Record<string, any>;
let famA: Family;
let famB: Family;
/** A second learner of the candidate tenant, whose sessions were served by another build and another candidate. */
let stray: { learnerId: string };
const priorEnv: Record<string, string | undefined> = {};

interface Journey {
  sessionId: string;
  receipt: JourneyReceipt;
  attempts: { key: string; result: string; inputMode: string; workStatus: string | null }[];
  completion: Record<string, any> | null;
}
let completed: Journey;
let blocked: Journey;
let otherTenantSession: string;
let otherBuildSession: string;
let otherCandidateSession: string;

const answer = (token: string, sessionId: string, step: Step, response: unknown, key: string, extra: Record<string, unknown> = {}): Promise<CallResult> =>
  call(h, token, "POST", `/api/learning/lesson-shell/${sessionId}/answer`, { stepId: step.id, response, hintsUsed: 0, inputMode: "tap", clientEventId: key, ...extra });

async function prepareSession(fam: Family, learnerId = fam.learnerId): Promise<string> {
  const prep = await call(h, fam.parentToken, "POST", "/api/learning/lesson-shell/prepare", { learnerId, tutorSlug: "nova", startFresh: true });
  assert.equal(prep.status, 200, prep.raw.slice(0, 300));
  assert.equal(prep.body.status, "ready", prep.raw.slice(0, 300));
  return prep.body.sessionId as string;
}

async function currentStep(sessionId: string): Promise<Step | null> {
  const shell = await storedShell(h, sessionId);
  return shell.state.completedAt ? null : ((shell.lesson.steps[shell.state.stepIndex] as Step | undefined) ?? null);
}

/** Another learner in `fam`'s tenant, with the same parent. */
async function addLearner(fam: Family, label: string): Promise<{ learnerId: string; learnerToken: string }> {
  const { users, learners, brainStates, learnerProfiles } = h.dbm;
  const alignment = { grade_band: fam.grade, delivery_level: fam.grade };
  const [child] = await h.db.insert(users).values({ tenantId: fam.tenantId, name: "Synthetic Learner", email: `${label}-${stamp}-${Date.now()}@test.local`, role: "LEARNER" } as any).returning();
  const [learner] = await h.db
    .insert(learners)
    .values({ tenantId: fam.tenantId, userId: child.id, parentId: fam.parentId, name: "Synthetic Learner", gradeLevel: fam.grade, curriculumAlignment: alignment } as any)
    .returning();
  await h.db.insert(brainStates).values({
    tenantId: fam.tenantId, learnerId: learner.id, masteryLevels: {}, functioningLevelProfile: { level: "STANDARD" }, activeAccommodations: [],
    curriculumAlignment: alignment, approvalStatus: "approved", version: 1,
  } as any);
  await h.db.insert(learnerProfiles).values({ learnerId: learner.id, tenantId: fam.tenantId, thetaPlacement: 0, subjectThetas: {} } as any);
  return { learnerId: learner.id, learnerToken: await signJWT({ sub: child.id, tenantId: fam.tenantId, role: "LEARNER", learnerId: learner.id }) };
}

function recorderFor(fam: Family, sessionId: string, tag: string) {
  const journey = createJourneyRecorder({
    receiptId: `c12-test-${tag}-${stamp}`,
    // The claim a live receipt would make, so the verifier runs every live check. The candidate is synthetic, so it is awarded nothing.
    sourceClass: "live_candidate",
    candidate: { candidateId: candidate.candidateId, commit: candidate.commit, environment: candidate.environment, tenantRef: candidate.tenantRef },
    platform: "web",
    client: { build: candidate.builds.web, deviceClass: "browser", os: "node test harness" },
    cellId: "math:3",
    actor: { signedIn: true, entryPoint: "/learner", learnerRef: opaqueRef(fam.learnerId) },
    effectiveFlags: { ...candidate.flags },
    evidenceLink: "services/learning-svc/tests/journey-server-evidence-export.test.ts",
  });
  journey.session({ sessionId });
  journey.action("entry", "open_today");
  journey.reach("entry");
  journey.action("launch", "start_lesson");
  journey.reach("delivered");
  return journey;
}

/** Ledger-shaped platform rows for the one cell the journeys ran in. */
const rowsFor = (objectiveIds: string[]) =>
  ["web", "ios", "android"].map((platform) => ({
    id: `math:3:${platform}`, cellId: "math:3", grade: "3", subject: "math", tutor: "nova", platform,
    ordinaryEntryPoint: platform === "web" ? "/learner" : "LearnerHome", objectiveIds, status: "untested",
  }));

const exportSessions = (sessionIds: string[], over: Record<string, unknown> = {}) =>
  exportJourneyServerEvidence({ sql, candidate, tenantId: famA.tenantId, sessionIds, key: KEY, ...over });

async function refusalsOf(run: () => Promise<unknown>): Promise<string[]> {
  try {
    await run();
  } catch (err) {
    assert.ok(err instanceof ExportRefusal, `expected an ExportRefusal, got ${err}`);
    return (err as InstanceType<typeof ExportRefusal>).refusals.map((r: { code: string }) => r.code);
  }
  return assert.fail("expected the export to be refused");
}

const verify = (receipts: unknown[], serverEvidence: unknown, objectiveIds: string[], over: Record<string, unknown> = {}) =>
  verifyJourneyEvidence({ platformRows: rowsFor(objectiveIds), receipts, candidate, serverEvidence, serverEvidenceKey: KEY, now: Date.now(), ...over });

before(async () => {
  if (SKIP) return;
  for (const name of ["AIVO_FEATURE_STUDIO_PRACTICE_LESSONS", "GIT_SHA", "AIVO_LESSON_CANDIDATE_ID"]) priorEnv[name] = process.env[name];
  // The authored lesson, not a practice-only studio lesson (receipts on a practice-only lesson are `unassessed` by design).
  process.env.AIVO_FEATURE_STUDIO_PRACTICE_LESSONS = "false";
  process.env.GIT_SHA = COMMIT;
  process.env.AIVO_LESSON_CANDIDATE_ID = CANDIDATE_ID;
  h = await bootHarness();
  // External services are best-effort in prepare; refuse them deterministically.
  globalThis.fetch = (async () => new Response(JSON.stringify({ error: "stubbed-out" }), { status: 503 })) as typeof fetch;
  sql = openReadOnly(process.env.DATABASE_URL);

  famA = await seedFamily(h, { grade: "3", label: "c12-a" });
  famB = await seedFamily(h, { grade: "3", label: "c12-b" });
  const serving = lessonServingDecision();
  candidate = {
    schema: "aivo.journey-candidate/1",
    synthetic: true,
    notice: SYNTHETIC_NOTICE,
    candidateId: CANDIDATE_ID,
    commit: COMMIT,
    environment: "SYNTHETIC-c12-test-environment",
    tenantRef: sha256Ref(famA.tenantId),
    databaseRef: (await readDatabaseIdentity(sql)).databaseRef,
    builds: { web: "SYNTHETIC-c12-web-build", ios: null, android: null },
    // The serving flags this process runs under, read from the service's own resolver and version pins.
    flags: {
      lessonScriptMode: serving.configuredMode,
      lessonServingState: serving.state,
      generatedLessonsKillSwitch: serving.killSwitch !== null,
      lessonPromptVersion: LESSON_PROMPT_VERSION,
      lessonModelPolicyVersion: MODEL_POLICY_VERSION,
      lessonSchemaVersion: LESSON_SCHEMA_VERSION,
    },
    notBefore: new Date(Date.now() - 60_000).toISOString().replace(/\.\d{3}Z$/, "Z"),
    maxReceiptAgeHours: 72,
  };

  // --- Sessions the candidate did NOT serve: another build, another candidate label, another tenant.
  const strayLearner = await addLearner(famA, "c12-stray");
  stray = { learnerId: strayLearner.learnerId };
  process.env.GIT_SHA = OTHER_COMMIT;
  otherBuildSession = await prepareSession(famA, strayLearner.learnerId);
  process.env.GIT_SHA = COMMIT;
  process.env.AIVO_LESSON_CANDIDATE_ID = `SYNTHETIC-c12-another-candidate-${stamp}`;
  otherCandidateSession = await prepareSession(famA, strayLearner.learnerId);
  process.env.AIVO_LESSON_CANDIDATE_ID = CANDIDATE_ID;
  otherTenantSession = await prepareSession(famB);

  // --- Journey 1: a miss, a corrected revision, the rest of the lesson, a completion.
  {
    const sessionId = await prepareSession(famA);
    const journey = recorderFor(famA, sessionId, "completed");
    const attempts: Journey["attempts"] = [];
    let missed: string | null = null;
    let revised: string | null = null;
    let planVersion = 0;
    for (let n = 0; n < 60; n++) {
      const step = await currentStep(sessionId);
      if (!step) break;
      const graded = step.kind === "mcq" && (step as any).choices?.some((c: any) => c.correct);
      if (graded && missed === null) {
        // The first graded choice step: answer wrong once, with typed working attached.
        const key = `c12-${stamp}-miss`;
        const r = await answer(famA.learnerToken, sessionId, step, wrongAnswerFor(step), key, {
          work: { binding: { planVersion: 0 }, baseRevision: 0, value: { contractVersion: "learner-work/v1", parts: [{ kind: "typed_step", id: "s1", text: SECRET.working }] } },
        });
        assert.equal(r.status, 200, r.raw.slice(0, 400));
        assert.equal(r.body.result, "incorrect");
        missed = key;
        attempts.push({ key, result: r.body.result, inputMode: "tap", workStatus: r.body.workReceipt?.status ?? null });
        journey.action("work", "submit", { kind: "attempt", id: key });
        journey.support("auto_hint", "instructional");
        continue;
      }
      const key = `c12-${stamp}-a${n}`;
      const r = await answer(famA.learnerToken, sessionId, step, correctAnswerFor(step), key);
      assert.equal(r.status, 200, `answer ${step.id}: ${r.raw.slice(0, 300)}`);
      attempts.push({ key, result: r.body.result, inputMode: "tap", workStatus: r.body.workReceipt?.status ?? null });
      planVersion = r.body.workReceipt?.binding?.planVersion ?? planVersion;
      const revision = missed !== null && revised === null;
      if (revision) revised = key;
      journey.action(revision ? "revision" : "work", "submit", { kind: "attempt", id: key });
      if (r.body.completed) break;
    }
    assert.ok(missed && revised, "the lesson held a graded choice step to miss and revise");
    const done = await complete(h, famA, sessionId);
    assert.equal(done.status, 200, done.raw.slice(0, 300));
    const recognition = done.body.learnerRecognitionV2.receipt;
    journey.action("recap", "complete", { kind: "completion", id: recognition.completionId });
    journey.reach("completed");
    journey.deliver({
      objectiveId: recognition.objectiveId,
      // The lesson template the session was served; the e2e lane reads the same identifier from its fixture.
      contentId: (await storedShell(h, sessionId)).templateId,
      contentVersion: recognition.sourceVersion,
      artifactVersion: `plan-v${planVersion}`,
      rubricVersion: recognition.policyVersion,
      enrolledGrade: "3",
    });
    journey.observe({ kind: "independent_check", attemptId: missed, mode: "tap", eligible: true, assessable: true, help: "none" });
    journey.observe({ kind: "first_cue_revision", cueAttemptId: missed!, revisionAttemptId: revised, mode: "tap", corrected: true });
    journey.observe({ kind: "submission", attemptId: missed!, mode: "tap", resolved: true, referenceCorrect: false, scoredCorrect: false });
    journey.observe({ kind: "submission", attemptId: revised!, mode: "tap", resolved: true, referenceCorrect: true, scoredCorrect: true });
    completed = { sessionId, attempts, completion: recognition, receipt: journey.finish({ outcome: "passed", inputMode: "tap" }) };
  }

  // --- Journey 2: blocked. A denied voice capture, one miss in another mode, and the learner stops. No completion.
  {
    const sessionId = await prepareSession(famA);
    const journey = recorderFor(famA, sessionId, "blocked");
    const attempts: Journey["attempts"] = [];
    for (let n = 0; n < 20; n++) {
      const step = await currentStep(sessionId);
      assert.ok(step, "the lesson has a graded choice step");
      if (step.kind === "mcq" && (step as any).choices?.some((c: any) => c.correct)) {
        const deniedKey = `c12-${stamp}-denied`;
        const denied = await answer(famA.learnerToken, sessionId, step, {}, deniedKey, {
          inputMode: "voice",
          work: {
            binding: { planVersion: 0 },
            baseRevision: 0,
            value: {
              contractVersion: "learner-work/v1",
              disposition: "capture_denied",
              parts: [{ kind: "typed_step", id: "s1", text: SECRET.denied }, { kind: "capture_denied", id: "d1", mode: "voice", reason: "permission_denied" }],
            },
          },
        });
        assert.equal(denied.status, 200, denied.raw.slice(0, 400));
        assert.equal(denied.body.reasonCode, "capture_denied");
        attempts.push({ key: deniedKey, result: denied.body.result, inputMode: "voice", workStatus: denied.body.workReceipt?.status ?? null });
        journey.action("work", "submit_voice", { kind: "attempt", id: deniedKey });
        const missKey = `c12-${stamp}-blocked-miss`;
        const miss = await answer(famA.learnerToken, sessionId, step, wrongAnswerFor(step), missKey);
        assert.equal(miss.status, 200, miss.raw.slice(0, 400));
        assert.equal(miss.body.result, "incorrect");
        attempts.push({ key: missKey, result: miss.body.result, inputMode: "tap", workStatus: miss.body.workReceipt?.status ?? null });
        journey.action("work", "submit", { kind: "attempt", id: missKey });
        journey.support("auto_hint", "instructional");
        journey.observe({ kind: "denied_input", deniedMode: "voice", recoveredMode: "tap", completedAfterRecovery: false });
        journey.observe({ kind: "submission", attemptId: missKey, mode: "tap", resolved: true, referenceCorrect: false, scoredCorrect: false });
        break;
      }
      const key = `c12-${stamp}-b${n}`;
      const r = await answer(famA.learnerToken, sessionId, step, correctAnswerFor(step), key);
      assert.equal(r.status, 200, `answer ${step.id}: ${r.raw.slice(0, 300)}`);
      attempts.push({ key, result: r.body.result, inputMode: "tap", workStatus: r.body.workReceipt?.status ?? null });
      journey.action("work", "submit", { kind: "attempt", id: key });
    }
    journey.deliver({ contentId: (await storedShell(h, sessionId)).templateId });
    blocked = { sessionId, attempts, completion: null, receipt: journey.finish({ outcome: "failed", inputMode: "tap", blocked: { stage: "work", reasonCode: "learner_stopped_after_denied_capture" } }) };
  }
});

after(async () => {
  globalThis.fetch = realFetch;
  for (const [name, value] of Object.entries(priorEnv)) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
  if (SKIP) return;
  await sql?.end({ timeout: 5 });
  await h?.close();
});

test("a completed session exports as the server recorded it, and the verifier finds nothing wrong with its receipt except the synthetic candidate", { skip: SKIP }, async () => {
  const signed = await exportSessions([completed.sessionId, blocked.sessionId]);
  assert.equal(signed.schema, "aivo.journey-server-evidence/1");
  assert.equal(signed.synthetic, true);
  assert.equal(signed.notice, TEST_EXPORT_NOTICE);
  assert.deepEqual([signed.candidateId, signed.commit, signed.tenantRef, signed.databaseRef], [CANDIDATE_ID, COMMIT, sha256Ref(famA.tenantId), candidate.databaseRef]);

  const session = signed.sessions.find((s: any) => s.sessionId === completed.sessionId);
  assert.ok(session);
  assert.equal(session.learnerRef, sha256Ref(famA.learnerId));
  assert.equal(session.status, "COMPLETED");
  // The server's attempts are exactly the ones the routes accepted, in order, with the server's verdicts.
  assert.deepEqual(session.attempts.map((a: any) => a.attemptId), completed.attempts.map((a) => a.key));
  for (const [index, attempt] of session.attempts.entries()) {
    const sent = completed.attempts[index];
    assert.equal(attempt.recordedResult, sent.result, attempt.attemptId);
    assert.equal(attempt.workStatus, sent.workStatus, attempt.attemptId);
    assert.equal(attempt.inputMode, sent.inputMode);
  }
  const miss = session.attempts.find((a: any) => a.attemptId.endsWith("-miss"));
  assert.deepEqual([miss.result, miss.workStatus, miss.assistance], ["incorrect", "submitted", "none"]);
  const revision = session.attempts[session.attempts.indexOf(miss) + 1];
  assert.deepEqual([revision.result, revision.workStatus, revision.assistance], ["correct", "supported", "cue"], "a revision after feedback is supported work, never independent");
  assert.ok(session.attempts.some((a: any) => a.recordedResult === "accepted" && a.result === "unresolved"), "an ungraded step has no verdict on correctness");
  // The completion is the one the route answered with; the versions are the completion receipt's.
  assert.deepEqual(session.completion, {
    completionId: completed.completion!.completionId,
    issuedAt: new Date(completed.completion!.completedAt).toISOString(),
    evidenceOutcome: completed.completion!.evidenceOutcome,
  });
  assert.deepEqual(
    [session.objectiveId, session.contentVersion, session.rubricVersion, session.artifactVersion],
    [completed.completion!.objectiveId, completed.completion!.sourceVersion, completed.completion!.policyVersion, completed.receipt.delivered.artifactVersion],
  );
  // The serving decision and flags are the ones learning-svc stored with the session row.
  const stored = (await sessionRow(h, completed.sessionId)).qualityGateResult.lessonServingDecision;
  assert.equal(session.servingDecision.candidateId, CANDIDATE_ID);
  assert.equal(session.servingDecision.buildCommit, COMMIT);
  assert.equal(session.servingDecision.templateId, stored.versions.template.id);
  assert.equal(session.servingDecision.scorerVersion, stored.versions.scorerVersion);
  assert.equal(session.servingDecision.state, stored.serving.state);
  for (const [flag, value] of Object.entries(candidate.flags)) assert.equal(session.effectiveFlags[flag], value, flag);
  assert.ok(session.supportHistory.some((entry: any) => entry.kind === "scaffold_applied" && entry.class === "instructional"), "the automatic hint after the miss is recorded support");

  // End to end through the verifier: the export verifies for its synthetic candidate ...
  const check = checkServerEvidence(signed, { key: KEY, candidate });
  assert.deepEqual([check.verified, check.reason, check.synthetic, check.sessions.size], [true, null, true, 2]);
  const report = verify([completed.receipt], signed, [completed.completion!.objectiveId]);
  assert.deepEqual(report.provenance, { serverEvidence: "verified", reason: null, sessions: 2, syntheticExport: true });
  // ... and every live cross-check of the receipt against it holds. The only reasons left are the synthetic ones.
  assert.deepEqual(report.rejected.map((entry: any) => [entry.receiptId, [...entry.reasons].sort()]), [
    [completed.receipt.receiptId, ["synthetic:candidate", "synthetic:marker_in_live_receipt"]],
  ]);
  assert.equal(report.receipts.passesAwarded, 0);
  assert.equal(report.receipts.acceptedLive, 0);
  assert.deepEqual(report.totals.resolved, { passed: 0, failed: 0, held: 0, unavailable: 0, untested: 3, total: 3 });

  // A receipt that contradicts the server is caught by the same checks: a made-up attempt, a wrong version, an unlisted hint.
  const invented = structuredClone(completed.receipt);
  invented.serverEvidence.attemptIds.push("made-up-attempt");
  invented.uiActions.push({ ...invented.uiActions.at(-1)!, seq: invented.uiActions.length + 1, stage: "work", action: "submit", serverRef: { kind: "attempt", id: "made-up-attempt" } });
  const wrongVersion = structuredClone(completed.receipt);
  wrongVersion.delivered.rubricVersion = "some-other-rubric";
  const noHelpListed = structuredClone(completed.receipt);
  noHelpListed.supportHistory = [];
  const wrongLearner = structuredClone(completed.receipt);
  wrongLearner.actor.learnerRef = opaqueRef(famB.learnerId);
  for (const [receipt, reason] of [
    [invented, "fabricated:attempt_not_server_issued"],
    [wrongVersion, "fabricated:delivered_mismatch:rubricVersion"],
    [noHelpListed, "fabricated:support_history_omits_server_assistance"],
    [wrongLearner, "fabricated:learner_mismatch"],
  ] as const) {
    const reasons = verify([receipt], signed, [completed.completion!.objectiveId]).rejected[0].reasons;
    assert.ok(reasons.includes(reason), `${reason} in ${reasons.join(", ")}`);
  }
});

test("a blocked attempt exports with no completion ID, and a receipt that invents one is rejected as fabricated", { skip: SKIP }, async () => {
  const signed = await exportSessions([blocked.sessionId]);
  const [session] = signed.sessions;
  assert.equal(session.completion, null, "the server issued no completion, so the export holds none");
  assert.notEqual(session.status, "COMPLETED");
  assert.deepEqual([session.contentVersion, session.rubricVersion], [null, null]);
  assert.deepEqual(session.attempts.map((a: any) => a.attemptId), blocked.attempts.map((a) => a.key));
  const denied = session.attempts.find((a: any) => a.attemptId.endsWith("-denied"));
  assert.deepEqual(
    [denied.result, denied.recordedResult, denied.inputMode, denied.reasonCode, denied.workStatus, denied.countsTowardMastery],
    ["access_barrier", "recorded", "voice", "capture_denied", "unassessed", false],
    "a denied capture is an access barrier, never a wrong answer",
  );
  assert.equal(session.attempts.at(-1).result, "incorrect");

  // The honest receipt: failed, blocked at work, completionId null. Nothing but the synthetic reasons is held against it.
  assert.equal(blocked.receipt.serverEvidence.completionId, null);
  const honest = verify([blocked.receipt], signed, ["unused"]);
  assert.deepEqual([...honest.rejected[0].reasons].sort(), ["synthetic:candidate", "synthetic:marker_in_live_receipt"]);

  // The same session claimed as a pass, with a completion ID nobody issued.
  const claimed: any = structuredClone(blocked.receipt);
  claimed.outcome = "passed";
  claimed.blocked = null;
  claimed.stagesReached = ["entry", "delivered", "completed"];
  claimed.serverEvidence.completionId = "made-up-completion";
  claimed.uiActions.push({ seq: claimed.uiActions.length + 1, stage: "recap", action: "complete", at: claimed.attempt.endedAt, serverRef: { kind: "completion", id: "made-up-completion" } });
  claimed.delivered = { ...claimed.delivered, objectiveId: "unused", contentVersion: "made-up", artifactVersion: session.artifactVersion, rubricVersion: "made-up" };
  const reasons = verify([claimed], signed, ["unused"]).rejected[0].reasons;
  assert.ok(reasons.includes("fabricated:completion_not_server_issued"), reasons.join(", "));
  assert.ok(reasons.includes("fabricated:delivered_mismatch:contentVersion"), reasons.join(", "));
});

test("a tampered export does not verify, so no receipt can lean on it", { skip: SKIP }, async () => {
  const signed = await exportSessions([completed.sessionId]);
  const objectiveIds = [completed.completion!.objectiveId];
  const flipped = structuredClone(signed);
  const miss = flipped.sessions[0].attempts.find((a: any) => a.result === "incorrect");
  miss.result = "correct";
  const completionAdded = structuredClone(await exportSessions([blocked.sessionId]));
  completionAdded.sessions[0].completion = { completionId: "made-up-completion", issuedAt: completionAdded.exportedAt, evidenceOutcome: "mastered" };
  const { synthetic: _label, notice: _notice, ...relabelled } = signed;
  const resignedElsewhere = signServerEvidence((({ integrity: _i, ...body }) => body)(signed), "another-key-another-key-another-key-0123");
  for (const [doc, reason] of [
    [flipped, "server_evidence_content_changed"],
    [completionAdded, "server_evidence_content_changed"],
    [relabelled, "server_evidence_content_changed"],
    [{ ...signed, integrity: { ...signed.integrity, hmac: "0".repeat(64) } }, "server_evidence_signature_invalid"],
    [resignedElsewhere, "server_evidence_signature_invalid"],
  ] as const) {
    const check = checkServerEvidence(doc, { key: KEY, candidate });
    assert.deepEqual([check.verified, check.reason, check.sessions.size], [false, reason, 0]);
    const report = verify([completed.receipt], doc, objectiveIds);
    assert.equal(report.provenance.serverEvidence, "not_verified");
    assert.ok(report.rejected[0].reasons.includes(`provenance_unverifiable:${reason}`), report.rejected[0].reasons.join(", "));
  }
});

test("a session outside the candidate's tenant or build is refused, and so is the whole export", { skip: SKIP }, async () => {
  // Another tenant's session, named beside a good one: nothing is exported.
  assert.deepEqual(await refusalsOf(() => exportSessions([completed.sessionId, otherTenantSession])), ["session_outside_candidate_tenant"]);
  // The right session with the wrong tenant: the tenant is checked against the manifest before anything else.
  assert.deepEqual(await refusalsOf(() => exportSessions([completed.sessionId], { tenantId: famB.tenantId })), ["tenant_not_the_candidates"]);
  // Served by this tenant, but by another commit, or under another candidate's label.
  assert.deepEqual(await refusalsOf(() => exportSessions([otherBuildSession])), ["session_outside_candidate_build"]);
  assert.deepEqual(await refusalsOf(() => exportSessions([otherCandidateSession])), ["session_outside_candidate"]);
  assert.deepEqual((await refusalsOf(() => exportSessions([completed.sessionId, otherBuildSession, otherCandidateSession]))).sort(), ["session_outside_candidate", "session_outside_candidate_build"]);
  // A manifest for another commit cannot claim this build's sessions.
  assert.deepEqual(await refusalsOf(() => exportSessions([completed.sessionId], { candidate: { ...candidate, commit: OTHER_COMMIT } })), ["session_outside_candidate_build"]);
  // A serving flag the manifest pins differently.
  const otherFlags = { ...candidate, flags: { ...candidate.flags, lessonPromptVersion: "lesson-shell/0.0.1" } };
  assert.deepEqual(await refusalsOf(() => exportSessions([completed.sessionId], { candidate: otherFlags })), ["session_flag_mismatch"]);
  // A session that started before the candidate did.
  const later = { ...candidate, notBefore: new Date(Date.now() + 3_600_000).toISOString().replace(/\.\d{3}Z$/, "Z") };
  assert.deepEqual(await refusalsOf(() => exportSessions([completed.sessionId], { candidate: later })), ["session_before_candidate"]);
  // A session that does not exist.
  assert.deepEqual(await refusalsOf(() => exportSessions(["00000000-0000-4000-8000-000000000000"])), ["session_not_found"]);

  // By learner: the fixture learner's sessions in the window, and only when every one of them is the candidate's.
  const byLearner = await exportSessions([], { learnerIds: [famA.learnerId] });
  assert.deepEqual(byLearner.sessions.map((s: any) => s.sessionId).sort(), [completed.sessionId, blocked.sessionId].sort());
  assert.deepEqual((await refusalsOf(() => exportSessions([], { learnerIds: [stray.learnerId] }))).sort(), ["session_outside_candidate", "session_outside_candidate_build"]);
  assert.deepEqual(await refusalsOf(() => exportSessions([], { learnerIds: [famB.learnerId] })), ["learner_outside_candidate_tenant"]);
  // The strays are counted: this database also holds lessons another build and another candidate served.
  assert.ok(byLearner.otherDeploymentSessions >= 2, `otherDeploymentSessions=${byLearner.otherDeploymentSessions}`);
});

test("a database that is not the candidate's is refused, and the exporter writes nothing to the one it reads", { skip: SKIP }, async () => {
  const { databaseRef: _omitted, ...unbound } = candidate;
  assert.deepEqual(await refusalsOf(() => exportSessions([completed.sessionId], { candidate: unbound })), ["candidate_names_no_database"]);
  const elsewhere = { ...candidate, databaseRef: sha256Ref("some other database") };
  assert.deepEqual(await refusalsOf(() => exportSessions([completed.sessionId], { candidate: elsewhere })), ["database_not_the_candidates"]);
  assert.deepEqual(await refusalsOf(() => exportSessions([completed.sessionId], { key: "too-short" })), ["signing_key_missing"]);

  // Read only: the exporter's connection cannot write, and an export leaves the session's rows as they were.
  await assert.rejects(() => sql`UPDATE lesson_sessions SET xp_earned = xp_earned WHERE id = ${completed.sessionId}`, /read-only transaction/);
  const digest = async () => JSON.stringify([await sessionRow(h, completed.sessionId), await shellEvents(h, completed.sessionId)]);
  const beforeExport = await digest();
  await exportSessions([completed.sessionId]);
  assert.equal(await digest(), beforeExport);
});

test("the export holds no learner work, no free text and no raw identifier", { skip: SKIP }, async () => {
  const signed = await exportSessions([completed.sessionId, blocked.sessionId]);
  const text = JSON.stringify(signed);
  // The typed working was stored on the attempt rows the exporter reads from ...
  const stored = JSON.stringify(await shellEvents(h, completed.sessionId)) + JSON.stringify(await shellEvents(h, blocked.sessionId));
  assert.ok(stored.includes(SECRET.working) && stored.includes(SECRET.denied), "the work is in the database");
  // ... and none of it, nor a name, an email or a raw tenant or learner ID, is in the export.
  for (const [what, value] of [
    ["typed working", SECRET.working],
    ["work kept beside a denied capture", SECRET.denied],
    ["tenant ID", famA.tenantId],
    ["learner ID", famA.learnerId],
    ["parent ID", famA.parentId],
    ["learner name", "Synthetic Learner"],
    ["an email", "@test.local"],
  ] as const) {
    assert.equal(text.includes(value), false, `${what} must not be exported`);
  }
  const shell = await storedShell(h, completed.sessionId);
  for (const step of shell.lesson.steps as { prompt?: string }[]) {
    if (step.prompt && step.prompt.length > 12) assert.equal(text.includes(step.prompt), false, "lesson text must not be exported");
  }
  // Every string in a session is an identifier token or a timestamp: nothing in it can hold a sentence.
  const strings: string[] = [];
  JSON.stringify(signed.sessions, (_key, value) => {
    if (typeof value === "string") strings.push(value);
    return value;
  });
  for (const value of strings) assert.match(value, /^[A-Za-z0-9][A-Za-z0-9._:@/+-]{0,159}$/, value);
});

test("a test database can never yield an export a real candidate could use", { skip: SKIP }, async () => {
  // The same manifest with the synthetic label taken off: the sessions were not served from staging or production, so nothing is exported.
  const { synthetic: _label, notice: _notice, ...unlabelled } = candidate;
  // (The strays planted above are a second reason: this database also holds lessons that other deployments served.)
  const refusals = await refusalsOf(() => exportSessions([completed.sessionId], { candidate: unlabelled }));
  assert.deepEqual(refusals, ["session_environment_not_certification_gated", "database_serves_another_deployment"]);
  // The labelled export, offered to that unlabelled candidate: refused by the verifier, so the receipt has no provenance.
  const signed = await exportSessions([completed.sessionId]);
  const report = verify([completed.receipt], signed, [completed.completion!.objectiveId], { candidate: unlabelled });
  assert.deepEqual([report.provenance.serverEvidence, report.provenance.reason], ["not_verified", "server_evidence_is_synthetic"]);
  assert.ok(report.rejected[0].reasons.includes("provenance_unverifiable:server_evidence_is_synthetic"));
  assert.equal(report.receipts.passesAwarded, 0);
});

test("the commands: export, then the strict importer over the 672-journey ledger, award nothing from a test export", { skip: SKIP }, async () => {
  const dir = mkdtempSync(join(tmpdir(), "c12-export-"));
  try {
    const candidatePath = join(dir, "candidate.synthetic.json");
    const exportPath = join(dir, "server-evidence.test.json");
    writeFileSync(candidatePath, `${JSON.stringify(candidate, null, 2)}\n`);
    mkdirSync(join(dir, "receipts"));
    writeFileSync(join(dir, "receipts", "web-math-3.json"), `${JSON.stringify(completed.receipt, null, 2)}\n`);
    const exporter = join(ROOT, "scripts/release/journey-server-evidence-export.mjs");
    const env = { ...process.env, [DATABASE_URL_ENV]: process.env.DATABASE_URL!, [SERVER_EVIDENCE_KEY_ENV]: KEY };

    // The database is named by its own variable: DATABASE_URL alone is never read.
    const { [DATABASE_URL_ENV]: _url, ...withoutUrl } = env;
    const unset = spawnSync(process.execPath, [exporter, "--print-database-ref"], { env: withoutUrl, encoding: "utf8" });
    assert.equal(unset.status, 1);
    assert.match(unset.stderr, new RegExp(`${DATABASE_URL_ENV} is not set`));
    assert.equal(execFileSync(process.execPath, [exporter, "--print-database-ref"], { env, encoding: "utf8" }).trim(), candidate.databaseRef);

    const args = [exporter, "--candidate", candidatePath, "--tenant-id", famA.tenantId, "--session-id", completed.sessionId, "--session-id", blocked.sessionId, "--out", exportPath];
    const out = execFileSync(process.execPath, args, { env, encoding: "utf8" });
    assert.match(out, /TEST OR SAMPLE EXPORT, no live evidence\): 2 sessions, \d+ attempts, 1 completions/);
    assert.equal(out.includes(famA.tenantId), false, "the raw tenant ID is not echoed");
    const written = JSON.parse(readFileSync(exportPath, "utf8"));
    assert.equal(checkServerEvidence(written, { key: KEY, candidate }).verified, true);
    // An export is never overwritten, and a refusal writes no file.
    const again = spawnSync(process.execPath, args, { env, encoding: "utf8" });
    assert.equal(again.status, 1);
    assert.match(again.stderr, /already exists/);
    const refusedPath = join(dir, "refused.json");
    const refused = spawnSync(process.execPath, [exporter, "--candidate", candidatePath, "--tenant-id", famA.tenantId, "--session-id", otherTenantSession, "--out", refusedPath], { env, encoding: "utf8" });
    assert.equal(refused.status, 1);
    assert.match(refused.stderr, /session_outside_candidate_tenant/);
    assert.equal(existsSync(refusedPath), false);

    // The importer itself, over the committed ledger.
    const evidenceOut = join(dir, "evidence");
    const importer = spawnSync(
      process.execPath,
      [join(ROOT, "scripts/curriculum/grade-learner-coverage.mjs"), "--receipts-dir", join(dir, "receipts"), "--candidate", candidatePath, "--server-evidence", exportPath, "--evidence-out", evidenceOut, "--strict"],
      { env, encoding: "utf8", cwd: ROOT },
    );
    assert.equal(importer.status, 1, `strict: the one receipt is rejected\n${importer.stderr}`);
    assert.match(importer.stdout, /Verified 1 receipts against 672 journeys: 0 passed, 0 failed, 0 held, 0 unavailable, 672 untested; 0 refused as fixture or synthetic, 1 rejected\./);
    const report = JSON.parse(readFileSync(join(evidenceOut, "journey-evidence.json"), "utf8"));
    assert.deepEqual(report.provenance, { serverEvidence: "verified", reason: null, sessions: 2, syntheticExport: true });
    assert.equal(report.receipts.passesAwarded, 0);
    assert.equal(report.totals.resolved.untested, 672);
    const reasons: string[] = report.rejected[0].reasons;
    assert.ok(reasons.includes("synthetic:candidate"), reasons.join(", "));
    // Nothing the server issued is disputed. The one other finding is recorded in docs/release, not hidden here:
    // the completion names its objective by standard code, and the ledger's cell pools hold universe objective IDs.
    assert.deepEqual(reasons.filter((reason) => !reason.startsWith("synthetic:")), ["objective_not_in_cell_pool"]);
    assert.match(readFileSync(join(evidenceOut, "journey-evidence.md"), "utf8"), /SYNTHETIC CANDIDATE[^\n]*\n[^\n]*Server evidence: verified\. The export is a TEST OR SAMPLE export: it supports no live pass\./);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
