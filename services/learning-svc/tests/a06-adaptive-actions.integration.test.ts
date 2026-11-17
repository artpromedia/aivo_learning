/**
 * A06 / R4 / J1(d) / J4 / J5 / J8 — learner help controls change instruction,
 * against real Postgres (same harness as lesson-shell.test.ts). Synthetic
 * learner; the plant/animal cells concept lesson (draft bundle).
 *
 *   J4  first "another way" on the membrane-vs-wall item serves the reviewed
 *       alternate in place; asking again inserts a DIFFERENT representation
 *       before the item under a new, persisted plan version and returns to
 *       the item; the same request id replays without a second change.
 *   R4  a stale basePlanVersion / cursor is a 409 with the current version.
 *   J5  a microphone failure is a response-method change recorded as
 *       uncertain; read-aloud is access (no hint rung charged).
 *   J1d an unclear word is defined, not treated as a concept gap.
 *   J9  "I'm ready" never grants mastery; try-with-me exposes the item and
 *       its later pass is guided practice, never independent.
 *   legacy /event: repeated another-way rotates to a different line, never
 *       repeats the same text, and never changes steps.
 *
 * Skipped when DATABASE_URL is unset.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { signJWT } from "@aivo/security";
import { correctAnswerFor, type Step } from "@aivo/lesson-shell";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import { performance } from "node:perf_hooks";
import { cpus, platform, arch } from "node:os";
import { projectLearnerStage, LEARNER_STAGE_CAPABILITIES } from "@aivo/lesson-shell/client";
import { ScaffoldPatchV1Schema } from "../../../packages/tutor-surface-protocol/src/learner-stage-v1.js";
import { createLearnerStageController, createSupportTiming, type SupportTimingSample } from "../../../packages/stage-runtime/src/learner/index.js";

const SKIP = dbSuiteSkip();

let app: any;
let db: any;
let closeDb: any;

async function boot() {
  const { initKeys } = await import("@aivo/security");
  await initKeys();
  const dbmod = await import("@aivo/db");
  closeDb = dbmod.closeDb;
  db = dbmod.createDb(process.env.DATABASE_URL!);
  const { buildApp } = await import("../src/index.js");
  app = await buildApp();
}

interface Family { tenantId: string; learnerId: string; parentToken: string }

async function seedFamily(): Promise<Family> {
  const { tenants, users, learners, brainStates, learnerProfiles, subscriptions } = await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db.insert(tenants).values({ name: `a06-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db.insert(users).values({ tenantId: t.id, name: "Synthetic Parent", email: `a06-p-${stamp}@test.local`, role: "PARENT" } as any).returning();
  const [child] = await db.insert(users).values({ tenantId: t.id, name: "Synthetic Learner", email: `a06-l-${stamp}@test.local`, role: "LEARNER" } as any).returning();
  const [learner] = await db.insert(learners).values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "Synthetic Learner", gradeLevel: "7" } as any).returning();
  await db.insert(brainStates).values({
    tenantId: t.id, learnerId: learner.id, masteryLevels: {}, functioningLevelProfile: { level: "STANDARD" },
    activeAccommodations: [], curriculumAlignment: { grade_band: "7", delivery_level: "5" }, approvalStatus: "approved", version: 1,
  } as any);
  await db.insert(learnerProfiles).values({ learnerId: learner.id, tenantId: t.id, thetaPlacement: 0, subjectThetas: {} } as any);
  await db.insert(subscriptions).values({ tenantId: t.id, userId: parent.id, plan: "premium", stripeStatus: "active", currentPeriodEnd: new Date(Date.now() + 30 * 864e5) } as any);
  return { tenantId: t.id, learnerId: learner.id, parentToken: await signJWT({ sub: parent.id, tenantId: t.id, role: "PARENT" }) };
}

async function call(fam: Family, method: string, url: string, payload?: unknown) {
  const res = await app.inject({ method, url, headers: { authorization: `Bearer ${fam.parentToken}` }, payload });
  return { status: res.statusCode, body: res.json() };
}

async function stored(sessionId: string): Promise<{ lesson: { steps: Step[] }; state: any }> {
  const { lessonSessions } = await import("@aivo/db");
  const { eq } = await import("drizzle-orm");
  const [row] = await db.select().from(lessonSessions).where(eq(lessonSessions.id, sessionId));
  return (row.sessionData as any).lessonShell;
}

/** Answer the current step correctly until the cursor sits on `stepId`. */
async function advanceTo(fam: Family, sessionId: string, stepId: string) {
  for (let guard = 0; guard < 40; guard++) {
    const shell = await stored(sessionId);
    const cur = shell.lesson.steps[shell.state.stepIndex]!;
    if (cur.id === stepId) return;
    const r = await call(fam, "POST", `/api/learning/lesson-shell/${sessionId}/answer`, {
      stepId: cur.id, response: correctAnswerFor(cur), hintsUsed: 0, inputMode: "tap", clientEventId: `adv-${cur.id}-${guard}`,
    });
    assert.equal(r.status, 200, `advance ${cur.id}: ${JSON.stringify(r.body)}`);
  }
  assert.fail(`never reached ${stepId}`);
}

async function cellsSession(fam: Family): Promise<string> {
  const p = await call(fam, "POST", "/api/learning/lesson-shell/prepare", { learnerId: fam.learnerId, tutorSlug: "spark", conceptId: "science.cells.plant-animal" });
  assert.equal(p.body.status, "ready", JSON.stringify(p.body).slice(0, 400));
  assert.equal(p.body.planVersion, 0);
  return p.body.sessionId;
}

const adapt = (fam: Family, sessionId: string, body: Record<string, unknown>) =>
  call(fam, "POST", `/api/learning/lesson-shell/${sessionId}/adapt`, body);

before(async () => { if (SKIP) return; await boot(); });
after(async () => { if (SKIP) return; await app?.close?.(); if (db && closeDb) await closeDb(db); });

test("P06 support-delivery measurement (real adapt/projector/reducer)", { skip: SKIP, timeout: 600_000 }, async () => {
  assert.ok(!SKIP, "P06 measurement requires a migrated, disposable local DATABASE_URL");
  const requestedRuns = process.env.P06_MEASURE_RUNS;
  const runs = requestedRuns === undefined ? 1 : Number(requestedRuns);
  assert.ok(requestedRuns === undefined || (Number.isInteger(runs) && runs >= 200 && runs <= 1000), "P06_MEASURE_RUNS must be 200..1000");
  const samples: Record<SupportTimingSample["phase"], number[]> = { received: [], applied: [], visible: [], announced: [] };
  for (let index = 0; index < runs; index++) {
    const fam = await seedFamily();
    const sid = await cellsSession(fam);
    await advanceTo(fam, sid, "cl7");
    const shell = await stored(sid);
    const step = shell.lesson.steps[shell.state.stepIndex]!;
    const envelope = projectLearnerStage({ sessionId: sid, step, planVersion: 0, locale: "en", capabilities: LEARNER_STAGE_CAPABILITIES });
    assert.equal(envelope.kind, "snapshot");
    if (envelope.kind !== "snapshot") throw new Error("unsupported measurement fixture");
    const timing = createSupportTiming(() => performance.now(), ({ phase, ms }) => samples[phase].push(ms));
    const controller = createLearnerStageController(timing);
    const ref = envelope.snapshot.ref;
    const commandId = `p06-measure-${index}`;
    controller.dispatch({ type: "SNAPSHOT_RECEIVED", snapshot: envelope.snapshot });
    controller.dispatch({ type: "SUPPORT_REQUESTED", ref, commandId, reason: "learner-help" });
    const response = await adapt(fam, sid, { signal: "explain_another_way", stepId: "cl7", requestId: commandId, basePlanVersion: 0, learnerStage: { capabilities: LEARNER_STAGE_CAPABILITIES } });
    assert.equal(response.status, 200, JSON.stringify(response.body));
    assert.equal(response.body.replayed, false, "measure fresh decisions, never replay shortcuts");
    const patch = ScaffoldPatchV1Schema.parse(response.body.learnerStagePatch);
    assert.equal(patch.support, "hint");
    assert.equal(patch.provenance?.requestId, commandId);
    controller.dispatch({ type: "COMMAND_STATUS_CHANGED", commandId, status: "acknowledged" });
    controller.dispatch({ type: "PATCH_RECEIVED", patch });
    const state = controller.getSnapshot();
    assert.equal(state.activePatch?.patchId, patch.patchId);
    assert.equal(state.phase, "walkthrough");
    assert.ok(state.walkthrough[0]?.cue.text);
    // Headless callback cost only: these are not browser paint or screen-reader measurements.
    timing.visible(patch.patchId);
    timing.announced(patch.patchId);
    assert.ok(Object.values(samples).every((values) => values.length === index + 1));
  }
  if (requestedRuns === undefined) return;
  const percentile = (values: number[], p: number) => [...values].sort((a, b) => a - b)[Math.ceil(values.length * p) - 1]!;
  console.log(`P06_BENCH N=${runs} scenario=fresh-authored-science-hint transport=fastify-inject database=postgres headless=true`);
  console.log(`P06_MACHINE node=${process.version} os=${platform()}/${arch()} cpu=${cpus()[0]?.model} logical_cpus=${cpus().length}`);
  for (const [phase, values] of Object.entries(samples)) {
    console.log(`P06_TIMING ${phase} p50_ms=${percentile(values, 0.5).toFixed(3)} p95_ms=${percentile(values, 0.95).toFixed(3)}`);
  }
  const modeled = percentile(samples.applied, 0.95) + 150;
  console.log(`P06_BUDGET applied_p95_plus_modeled_150ms_RTT=${modeled.toFixed(3)}ms target=2000ms local_compute_budget=${modeled <= 2000 ? "met" : "not-met"} device_end_to_end=unverified`);
});

test("J4/R4: asking again changes instruction structurally, versioned, persisted, idempotent", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const sid = await cellsSession(fam);
  await advanceTo(fam, sid, "cl7");

  const first = await adapt(fam, sid, { signal: "explain_another_way", stepId: "cl7", requestId: "j4-1", basePlanVersion: 0 });
  assert.equal(first.status, 200, JSON.stringify(first.body));
  assert.equal(first.body.revision.disposition, "in_place");
  assert.equal(first.body.revision.action, "alternate_explanation");
  assert.match(first.body.support.text, /wall and a membrane are different layers/);
  assert.equal(first.body.planVersion, 0);
  const firstPatch = first.body.learnerStagePatch;
  assert.equal(firstPatch.problemId, "cl7");
  assert.equal(firstPatch.support, "hint");
  assert.equal(firstPatch.revision, 0);
  assert.equal(firstPatch.provenance?.structural, false);
  assert.equal(firstPatch.walkthrough?.[0].cue.text, first.body.support.text);
  const firstReplay = await adapt(fam, sid, { signal: "explain_another_way", stepId: "cl7", requestId: "j4-1", basePlanVersion: 0 });
  assert.deepEqual(firstReplay.body.learnerStagePatch, first.body.learnerStagePatch);

  const second = await adapt(fam, sid, { signal: "explain_another_way", stepId: "cl7", requestId: "j4-2", basePlanVersion: 0 });
  assert.equal(second.status, 200, JSON.stringify(second.body));
  assert.equal(second.body.revision.disposition, "inserted");
  assert.notEqual(second.body.revision.action, "alternate_explanation", "never the same explanation twice");
  assert.equal(second.body.planVersion, 1);
  assert.equal(second.body.replacementSteps[0].id, second.body.revision.cursorStepId);
  assert.equal(second.body.replacementSteps.at(1)?.id ?? second.body.replacementSteps[1].id, "cl7", "the learner returns to the same item");
  assert.equal(second.body.revision.returnStepId, "cl7");
  assert.doesNotMatch(JSON.stringify(second.body.replacementSteps), /"correct"/, "no answer key on the wire");
  assert.ok(second.body.learnerStagePatch);
  if (second.body.learnerStagePatch.kind !== "support-unavailable") {
    const structuralPatch = second.body.learnerStagePatch;
    assert.equal(structuralPatch.problemId, "cl7");
    assert.equal(structuralPatch.revision, 1);
    assert.equal(structuralPatch.provenance?.structural, true);
  }

  const shell = await stored(sid);
  assert.equal(shell.state.adaptive.planVersion, 1);
  assert.equal(shell.lesson.steps[shell.state.stepIndex].id, second.body.revision.cursorStepId);

  // Same request id → the stored decision replays; nothing changes again.
  const replay = await adapt(fam, sid, { signal: "explain_another_way", stepId: "cl7", requestId: "j4-2", basePlanVersion: 0 });
  assert.equal(replay.body.replayed, true);
  assert.deepEqual(replay.body.revision, second.body.revision);
  assert.deepEqual(replay.body.learnerStagePatch, second.body.learnerStagePatch);
  assert.equal((await stored(sid)).state.adaptive.planVersion, 1);

  // A stale base version is a 409 with the current version + cursor (re-read).
  const stale = await adapt(fam, sid, { signal: "show_me", stepId: "cl7", requestId: "j4-3", basePlanVersion: 0 });
  assert.equal(stale.status, 409);
  assert.equal(stale.body.code, "plan_version_conflict");
  assert.equal(stale.body.currentPlanVersion, 1);
  assert.equal(stale.body.cursorStepId, second.body.revision.cursorStepId);

  // The adult read model explains what was retaught and why.
  const { learnerId } = fam;
  const revs = await call(fam, "GET", `/api/learning/learners/${learnerId}/adaptive/revisions?sessionId=${sid}`);
  assert.equal(revs.status, 200);
  assert.equal(revs.body.revisions.length, 2);
  assert.ok(revs.body.revisions.every((r: any) => typeof r.adultExplanation === "string" && r.adultExplanation.length > 0));
});

test("J5: a mic failure changes the response method (uncertain, never wrong); read-aloud is access, no rung charged", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const sid = await cellsSession(fam);
  await advanceTo(fam, sid, "cl8");
  const hintBefore = (await stored(sid)).state.hintLevel;

  const mic = await adapt(fam, sid, { signal: "input_failure", stepId: "cl8", requestId: "j5-1", basePlanVersion: 0 });
  assert.equal(mic.status, 200);
  assert.equal(mic.body.revision.action, "response_mode_change");
  assert.equal(mic.body.revision.evidenceEffect, "uncertain");
  assert.equal(mic.body.revision.supportClass, "access");
  assert.ok(mic.body.nextActions.responseMethods.includes("tap"));

  const aloud = await adapt(fam, sid, { signal: "read_aloud", stepId: "cl8", requestId: "j5-2", basePlanVersion: 0 });
  assert.equal(aloud.body.revision.action, "access_read_aloud");
  assert.equal(aloud.body.revision.evidenceEffect, "access_only");
  assert.ok(aloud.body.support.text.length > 0, "reads the exact current content");
  assert.equal((await stored(sid)).state.hintLevel, hintBefore, "access never charges a hint rung");
});

test("J1(d): an unclear word is defined from the reviewed glossary — not a concept gap", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const sid = await cellsSession(fam);
  await advanceTo(fam, sid, "cl7");
  const r = await adapt(fam, sid, { signal: "term_unclear", term: "boundary", stepId: "cl7", requestId: "j1d-1", basePlanVersion: 0 });
  assert.equal(r.body.revision.action, "clarify_term");
  assert.match(r.body.support.text, /boundary/);
  assert.match(r.body.support.text, /edge that separates the inside/);
  assert.ok(r.body.revision.reasonCodes.includes("vocabulary-not-concept"));
});

test("J9: try-with-me exposes the item — its later pass is guided practice, never independent", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const sid = await cellsSession(fam);
  await advanceTo(fam, sid, "cl10");
  const together = await adapt(fam, sid, { signal: "try_with_me", stepId: "cl10", requestId: "j9-1", basePlanVersion: 0 });
  assert.equal(together.body.revision.action, "guided_practice");
  assert.equal(together.body.revision.exposesAnswer, true);
  assert.equal(together.body.learnerStagePatch.serverSelectedNextStep, true);
  // Answer the inserted guided rep, then the exposed check itself.
  await advanceTo(fam, sid, "cl10");
  const shell = await stored(sid);
  const cl10 = shell.lesson.steps[shell.state.stepIndex]!;
  const ans = await call(fam, "POST", `/api/learning/lesson-shell/${sid}/answer`, {
    stepId: "cl10", response: correctAnswerFor(cl10), hintsUsed: 0, inputMode: "tap", clientEventId: "j9-cl10",
  });
  assert.equal(ans.status, 200, JSON.stringify(ans.body));
  assert.equal(ans.body.result, "correct");
  assert.equal(ans.body.practice, "guided", "an exposed item's pass is guided practice, never independent mastery");
});

test("legacy /event: repeated another-way rotates to a different line and never changes steps", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const sid = await cellsSession(fam);
  await advanceTo(fam, sid, "cl7");
  const before = (await stored(sid)).lesson.steps.length;
  const ev = (key: string) => call(fam, "POST", `/api/learning/lesson-shell/${sid}/event`, { eventType: "another_way_requested", stepId: "cl7", clientEventId: key });
  const one = await ev("legacy-1");
  const two = await ev("legacy-2");
  assert.equal(one.status, 200);
  assert.ok(one.body.support?.text);
  assert.ok(two.body.support?.text);
  assert.notEqual(two.body.support.text, one.body.support.text, "the same explanation is never returned twice");
  assert.equal((await stored(sid)).lesson.steps.length, before, "a legacy client's step list is never changed underneath it");
  const again = await call(fam, "POST", `/api/learning/lesson-shell/${sid}/event`, { eventType: "explain_again_requested", stepId: "cl7", clientEventId: "legacy-3" });
  assert.ok(again.body.support?.text, "explain-again now teaches, it is not just a clock tick");
});

test("input validation: unknown or server-only signals and malformed ids are refused before any read", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const sid = await cellsSession(fam);
  const bad = await adapt(fam, sid, { signal: "incorrect_attempt", stepId: "cl1", requestId: "x", basePlanVersion: 0 });
  assert.equal(bad.status, 400);
  assert.equal(bad.body.code, "invalid_signal");
  const badId = await adapt(fam, sid, { signal: "show_me", stepId: "cl1", requestId: "has:colon", basePlanVersion: 0 });
  assert.equal(badId.status, 400);
  const badVer = await adapt(fam, sid, { signal: "show_me", stepId: "cl1", requestId: "ok-1", basePlanVersion: -1 });
  assert.equal(badVer.status, 400);
  const badCapabilities = await adapt(fam, sid, { signal: "show_me", stepId: "cl1", requestId: "ok-2", basePlanVersion: 0, learnerStage: { capabilities: { inputKinds: ["made-up"] } } });
  assert.equal(badCapabilities.status, 400);
});
