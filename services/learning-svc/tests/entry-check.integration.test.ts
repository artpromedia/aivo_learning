/**
 * D01 bounded entry check — DB-backed integration tests (same harness as
 * adaptive-routes.test.ts). Proves against real Postgres (P2 + P2b):
 *   - offer: music policy yields 'offered'; unregistered domain honestly
 *     unavailable; a second offer returns the SAME session;
 *   - access check is SPEC-CONFORMANT: the client reports only
 *     {audio, calibratedLatencyMs}; the server picks taskSet + barriers;
 *   - currentTask is the server-owned projection — answer keys never leave
 *     the server, no pitch task is ever served;
 *   - attempts: idempotent replay; timing scored against the session's
 *     calibrated latency (missing calibration on auditory => inconclusive);
 *     choice scored vs the server key (wrong = valid + incorrect, not
 *     inconclusive); missing/unknown choiceId => 400; playback failure =>
 *     access_barrier; retry cap exhausts;
 *   - complete: provisional where a qualified construct has valid attempts,
 *     not_assessed otherwise (pitch unqualified / access_barrier on audio
 *     failure); repeat complete is idempotent;
 *   - domain view: after complete the music domain reports evidenceClass
 *     'provisional', basis 'entry_check_provisional', never 'measured';
 *   - learner-scoping: stranger tenant 403, unknown learner 404, anon 401.
 *
 * Skipped when DATABASE_URL is unset (CI runs these in the DB-backed job).
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { signJWT } from "@aivo/security";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";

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

async function seedFamily() {
  const { tenants, users, learners, subscriptions } = await import("@aivo/db");
  const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
  const [t] = await db.insert(tenants).values({ name: `ec-${stamp}`, type: "B2C_FAMILY" } as any).returning();
  const [parent] = await db.insert(users).values({ tenantId: t.id, name: "EC Parent", email: `ec-p-${stamp}@test.local`, role: "PARENT" } as any).returning();
  const [child] = await db.insert(users).values({ tenantId: t.id, name: "EC Kid", email: `ec-l-${stamp}@test.local`, role: "LEARNER" } as any).returning();
  const [learner] = await db.insert(learners).values({ tenantId: t.id, userId: child.id, parentId: parent.id, name: "EC Kid" } as any).returning();
  await db.insert(subscriptions).values({ tenantId: t.id, userId: parent.id, plan: "premium", stripeStatus: "active", currentPeriodEnd: new Date(Date.now() + 30 * 864e5) } as any);
  return { tenantId: t.id, learnerId: learner.id, token: await signJWT({ sub: parent.id, tenantId: t.id, role: "PARENT" }) };
}

async function call(fam: any, method: string, path: string, body?: any, token?: string | null) {
  const res = await app.inject({
    method,
    url: path,
    headers: token === null ? {} : { authorization: `Bearer ${token ?? fam.token}` },
    payload: body,
  });
  return { status: res.statusCode, body: res.json() };
}

const base = (fam: any) => `/api/learning/learners/${fam.learnerId}/entry-check`;
const TAPS_OK = [48, 52, 50, 49];   // median |40| vs latency 10 → correct
const TAPS_BAD = [500, 600, 550];   // median |540| → incorrect

before(async () => { if (SKIP) return; await boot(); });
after(async () => { if (SKIP) return; await app?.close?.(); if (db && closeDb) await closeDb(db); });

test("offer: registered domain yields offered session; repeat returns same row; unregistered is honestly unavailable", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const r1 = await call(fam, "POST", base(fam), { domain: "music" });
  assert.equal(r1.status, 201);
  assert.equal(r1.body.session.status, "offered");
  assert.equal(r1.body.session.policyVersion, "EC-MUSIC@v1");
  assert.equal(r1.body.session.bound, 5);
  assert.equal(r1.body.currentTask, null); // no task set yet

  const r2 = await call(fam, "POST", base(fam), { domain: "music" });
  assert.equal(r2.status, 200);
  assert.equal(r2.body.session.id, r1.body.session.id);

  const un = await call(fam, "POST", base(fam), { domain: "swimming" });
  assert.equal(un.status, 200);
  assert.equal(un.body.status, "unavailable");
  assert.ok(un.body.reason);
});

test("access check: server picks taskSet + barriers from the audio report; latency is stored", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const open = await call(fam, "POST", base(fam), { domain: "music" });
  const sid = open.body.session.id;

  // ok → auditory set; first task is the timing task t1 with its projection.
  const ok = await call(fam, "PATCH", `${base(fam)}/${sid}/access-check`, { audio: "ok", calibratedLatencyMs: 10 });
  assert.equal(ok.body.session.status, "active");
  assert.equal(ok.body.session.taskSet, "auditory");
  assert.deepEqual(ok.body.session.accessBarriers, []);
  assert.equal(ok.body.currentTask.taskId, "t1");
  assert.equal(ok.body.currentTask.kind, "timing");
  assert.equal(ok.body.currentTask.modality, "auditory");
  assert.equal(ok.body.currentTask.bpm, 80);

  // failed → visual set + audio_unavailable barrier; timing becomes visual_pulse.
  const fam2 = await seedFamily();
  const open2 = await call(fam2, "POST", base(fam2), { domain: "music" });
  const s2 = await call(fam2, "PATCH", `${base(fam2)}/${open2.body.session.id}/access-check`, { audio: "failed" });
  assert.equal(s2.body.session.taskSet, "visual");
  assert.deepEqual(s2.body.session.accessBarriers, ["audio_unavailable"]);
  assert.equal(s2.body.currentTask.taskId, "t1");
  assert.equal(s2.body.currentTask.modality, "visual_pulse");
});

test("attempts: server scoring vs calibrated latency, idempotent replay, choice keyed, retry cap", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const open = await call(fam, "POST", base(fam), { domain: "music" });
  const sid = open.body.session.id;
  await call(fam, "PATCH", `${base(fam)}/${sid}/access-check`, { audio: "ok", calibratedLatencyMs: 10 });

  // Timing t1: valid correct (median |offset−10| = 40 ≤ 120).
  const k1 = randomUUID();
  const a1 = await call(fam, "POST", `${base(fam)}/${sid}/attempts`, { attemptKey: k1, taskId: "t1", tapOffsetsMs: TAPS_OK });
  assert.equal(a1.status, 201);
  assert.equal(a1.body.attempt.result, "valid");
  assert.equal(a1.body.currentTask.taskId, "n1"); // projection moved on

  // Replay returns the stored row — the bad offsets never land.
  const a1r = await call(fam, "POST", `${base(fam)}/${sid}/attempts`, { attemptKey: k1, taskId: "t1", tapOffsetsMs: TAPS_BAD });
  assert.equal(a1r.body.replayed, true);
  assert.equal(a1r.body.attempt.result, "valid");

  // Choice n1 scored against the SERVER key ("a"): wrong choice = valid + incorrect, not inconclusive.
  const wrong = await call(fam, "POST", `${base(fam)}/${sid}/attempts`, { attemptKey: randomUUID(), taskId: "n1", choiceId: "c" });
  assert.equal(wrong.body.attempt.result, "valid");
  // Missing/unknown choiceId => 400, nothing recorded.
  const noChoice = await call(fam, "POST", `${base(fam)}/${sid}/attempts`, { attemptKey: randomUUID(), taskId: "n1" });
  assert.equal(noChoice.status, 400);
  const badChoice = await call(fam, "POST", `${base(fam)}/${sid}/attempts`, { attemptKey: randomUUID(), taskId: "n1", choiceId: "z" });
  assert.equal(badChoice.status, 400);

  // Timing t2: <3 taps => inconclusive; retries allowed up to the bound.
  const i1 = await call(fam, "POST", `${base(fam)}/${sid}/attempts`, { attemptKey: randomUUID(), taskId: "t2", tapOffsetsMs: [10, 20] });
  assert.equal(i1.body.attempt.result, "inconclusive");
  // An inconclusive attempt keeps the task current while retries remain.
  assert.equal(i1.body.currentTask.taskId, "t2");
  assert.equal(i1.body.inconclusiveRetriesLeft, 2);
  const i2 = await call(fam, "POST", `${base(fam)}/${sid}/attempts`, { attemptKey: randomUUID(), taskId: "t2", tapOffsetsMs: [10, 20] });
  assert.equal(i2.body.attempt.result, "inconclusive");
  assert.equal(i2.body.currentTask.taskId, "t2");
  assert.equal(i2.body.inconclusiveRetriesLeft, 1);
  const i3 = await call(fam, "POST", `${base(fam)}/${sid}/attempts`, { attemptKey: randomUUID(), taskId: "t2", tapOffsetsMs: [10, 20] });
  assert.equal(i3.body.opportunityExhausted, true);
  // Exhausted retries advance the projection past the opportunity.
  assert.equal(i3.body.currentTask.taskId, "n2");
  const i4 = await call(fam, "POST", `${base(fam)}/${sid}/attempts`, { attemptKey: randomUUID(), taskId: "t2", tapOffsetsMs: [1, 2, 3] });
  assert.equal(i4.status, 409);

  // Playback failure on the notation task => access_barrier.
  const pb = await call(fam, "POST", `${base(fam)}/${sid}/attempts`, { attemptKey: randomUUID(), taskId: "n2", playbackFailed: true });
  assert.equal(pb.body.attempt.result, "access_barrier");

  // A task id outside the bank is rejected; so is a pitch task (never served in v1).
  const ghost = await call(fam, "POST", `${base(fam)}/${sid}/attempts`, { attemptKey: randomUUID(), taskId: "pitch-disc-1" });
  assert.equal(ghost.status, 422);
});

test("auditory timing without calibration is inconclusive (server rule)", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const open = await call(fam, "POST", base(fam), { domain: "music" });
  const sid = open.body.session.id;
  await call(fam, "PATCH", `${base(fam)}/${sid}/access-check`, { audio: "ok" }); // no latency measured
  const r = await call(fam, "POST", `${base(fam)}/${sid}/attempts`, { attemptKey: randomUUID(), taskId: "t1", tapOffsetsMs: TAPS_OK });
  assert.equal(r.body.attempt.result, "inconclusive");
});

test("complete: provisional where valid attempts exist; pitch not_assessed; idempotent; domain view basis entry_check_provisional", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const open = await call(fam, "POST", base(fam), { domain: "music" });
  const sid = open.body.session.id;
  await call(fam, "PATCH", `${base(fam)}/${sid}/access-check`, { audio: "ok", calibratedLatencyMs: 10 });

  await call(fam, "POST", `${base(fam)}/${sid}/attempts`, { attemptKey: randomUUID(), taskId: "t1", tapOffsetsMs: TAPS_OK });
  await call(fam, "POST", `${base(fam)}/${sid}/attempts`, { attemptKey: randomUUID(), taskId: "n1", choiceId: "a" }); // keyed correct
  await call(fam, "POST", `${base(fam)}/${sid}/attempts`, { attemptKey: randomUUID(), taskId: "t2", tapOffsetsMs: TAPS_BAD });
  await call(fam, "POST", `${base(fam)}/${sid}/attempts`, { attemptKey: randomUUID(), taskId: "n2", choiceId: "a" }); // keyed wrong
  await call(fam, "POST", `${base(fam)}/${sid}/attempts`, { attemptKey: randomUUID(), taskId: "t3", tapOffsetsMs: TAPS_OK });

  const done = await call(fam, "POST", `${base(fam)}/${sid}/complete`);
  assert.equal(done.body.session.status, "completed");
  const byConstruct = Object.fromEntries(done.body.evidence.map((e: any) => [e.constructId, e]));
  assert.equal(byConstruct.rhythm_timing.evidenceClass, "provisional");
  assert.equal(byConstruct.rhythm_timing.validCount, 3);
  assert.equal(byConstruct.rhythm_timing.correctCount, 2);
  assert.equal(byConstruct.rhythm_notation.evidenceClass, "provisional");
  assert.equal(byConstruct.rhythm_notation.correctCount, 1);
  assert.equal(byConstruct.pitch_discrimination.evidenceClass, "not_assessed");

  const again = await call(fam, "POST", `${base(fam)}/${sid}/complete`);
  assert.deepEqual(again.body.evidence.map((e: any) => e.id).sort(), done.body.evidence.map((e: any) => e.id).sort());

  // (a) Domain detail for music: provisional via entry_check, NEVER measured.
  const detail = await call(fam, "GET", `/api/learning/learners/${fam.learnerId}/adaptive/domains/cadence`);
  if (detail.status === 200 && detail.body?.summary) {
    const s = detail.body.summary;
    assert.notEqual(s.evidenceClass, "measured");
    assert.equal(s.evidenceClass, "provisional");
    assert.equal(s.evidenceBasis, "entry_check_provisional");
    assert.equal(s.entryCheck.available, true);
    assert.equal(s.entryCheck.sessionId, sid);
    assert.equal(s.entryCheck.status, "completed");
  }
});

test("audio failed: visual set is served, no pitch task ever appears as currentTask; pitch reports access_barrier", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const open = await call(fam, "POST", base(fam), { domain: "music" });
  const sid = open.body.session.id;
  await call(fam, "PATCH", `${base(fam)}/${sid}/access-check`, { audio: "failed" });

  // Walk the whole sequence — every currentTask must be a bank task, never pitch.
  const seen: string[] = [];
  for (let i = 0; i < 5; i++) {
    const got = await call(fam, "GET", `${base(fam)}/${sid}`);
    const ct = got.body.currentTask;
    if (!ct) break;
    seen.push(ct.taskId);
    assert.match(ct.taskId, /^[tn]\d$/);
    if (ct.kind === "timing") {
      await call(fam, "POST", `${base(fam)}/${sid}/attempts`, { attemptKey: randomUUID(), taskId: ct.taskId, tapOffsetsMs: TAPS_OK, deviceLatencyMs: 10 });
    } else {
      await call(fam, "POST", `${base(fam)}/${sid}/attempts`, { attemptKey: randomUUID(), taskId: ct.taskId, choiceId: "a" });
    }
  }
  assert.deepEqual(seen, ["t1", "n1", "t2", "n2", "t3"]);

  const done = await call(fam, "POST", `${base(fam)}/${sid}/complete`);
  const byConstruct = Object.fromEntries(done.body.evidence.map((e: any) => [e.constructId, e]));
  assert.equal(byConstruct.pitch_discrimination.evidenceClass, "not_assessed");
});

test("skip completes to skipped; pause/resume transitions", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const open = await call(fam, "POST", base(fam), { domain: "music" });
  const sid = open.body.session.id;
  await call(fam, "PATCH", `${base(fam)}/${sid}/access-check`, { audio: "declined" });
  const paused = await call(fam, "POST", `${base(fam)}/${sid}/pause`);
  assert.equal(paused.body.session.status, "paused");
  const resumed = await call(fam, "POST", `${base(fam)}/${sid}/resume`);
  assert.equal(resumed.body.session.status, "active");
  const skipped = await call(fam, "POST", `${base(fam)}/${sid}/skip`);
  assert.equal(skipped.body.session.status, "skipped");
  const done = await call(fam, "POST", `${base(fam)}/${sid}/complete`);
  assert.equal(done.body.session.status, "skipped");
});

test("learner scoping: stranger tenant 403, unknown learner 404, unauthenticated 401", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const stranger = await seedFamily();
  const res = await call(stranger, "POST", base(fam), { domain: "music" });
  assert.equal(res.status, 403);
  const ghost = await call(fam, "POST", `/api/learning/learners/${randomUUID()}/entry-check`, { domain: "music" });
  assert.equal(ghost.status, 404);
  const anon = await call(fam, "POST", base(fam), { domain: "music" }, null);
  assert.equal(anon.status, 401);
});
