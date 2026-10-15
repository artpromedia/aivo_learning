/**
 * D01 bounded entry check — DB-backed integration tests (same harness as
 * adaptive-routes.test.ts). Proves against real Postgres:
 *   - offer: music policy yields 'offered' session; unregistered domain is
 *     honestly unavailable; a second offer returns the SAME session (the
 *     partial unique open index);
 *   - attempts: append-only and idempotent on (session, attempt_key) — a
 *     replay returns the stored row, never a second count; server-side
 *     rhythm scoring (median |offset-latency| <= 120ms, >=3 taps), missing
 *     latency => inconclusive, playback failure => access_barrier; retry cap
 *     exhausts an opportunity;
 *   - complete: writes durable per-construct evidence — provisional when >=1
 *     valid attempt, not_assessed otherwise (pitch_discrimination is
 *     unqualified in EC-MUSIC@v1 so it can never be provisional); repeat
 *     complete is idempotent;
 *   - learner-scoping: a stranger tenant gets 403, unknown learner 404,
 *     unauthenticated 401.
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

async function call(fam: any, method: string, path: string, body?: any, token?: string) {
  const res = await app.inject({
    method,
    url: path,
    headers: token === null ? {} : { authorization: `Bearer ${token ?? fam.token}` },
    payload: body,
  });
  return { status: res.statusCode, body: res.json() };
}

before(async () => { if (SKIP) return; await boot(); });
after(async () => { if (SKIP) return; await app?.close?.(); if (db && closeDb) await closeDb(db); });

const base = (fam: any) => `/api/learning/learners/${fam.learnerId}/entry-check`;

test("offer: registered domain yields offered session; repeat returns same row; unregistered is honestly unavailable", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const r1 = await call(fam, "POST", base(fam), { domain: "music" });
  assert.equal(r1.status, 201);
  assert.equal(r1.body.session.status, "offered");
  assert.equal(r1.body.session.policyVersion, "EC-MUSIC@v1");
  assert.equal(r1.body.session.bound, 5);
  assert.deepEqual(r1.body.session.constructs, ["rhythm_timing", "rhythm_notation", "pitch_discrimination"]);

  const r2 = await call(fam, "POST", base(fam), { domain: "music" });
  assert.equal(r2.status, 200);
  assert.equal(r2.body.session.id, r1.body.session.id);

  const un = await call(fam, "POST", base(fam), { domain: "swimming" });
  assert.equal(un.status, 200);
  assert.equal(un.body.status, "unavailable");
  assert.ok(un.body.reason);
});

test("attempts: idempotent replay, server scoring, inconclusive + access_barrier, retry cap", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  await call(fam, "POST", base(fam), { domain: "music" });
  const open = await call(fam, "POST", base(fam), { domain: "music" });
  const sid = open.body.session.id;

  // Attempts before activation are rejected.
  const early = await call(fam, "POST", `${base(fam)}/${sid}/attempts`, { attemptKey: "k0", taskId: "timing-taps-1" });
  assert.equal(early.status, 409);

  await call(fam, "POST", `${base(fam)}/${sid}/access-check`, { taskSet: "auditory", accessBarriers: [] });

  // Valid correct rhythm attempt: taps offset ~50ms, latency 10 => median 40.
  const k1 = randomUUID();
  const a1 = await call(fam, "POST", `${base(fam)}/${sid}/attempts`, { attemptKey: k1, taskId: "timing-taps-1", tapOffsetsMs: [48, 52, 50, 49], deviceLatencyMs: 10 });
  assert.equal(a1.status, 201);
  assert.equal(a1.body.attempt.result, "valid");

  // Replay returns the stored row — no second count.
  const a1r = await call(fam, "POST", `${base(fam)}/${sid}/attempts`, { attemptKey: k1, taskId: "timing-taps-1", tapOffsetsMs: [900, 900, 900], deviceLatencyMs: 0 });
  assert.equal(a1r.status, 200);
  assert.equal(a1r.body.replayed, true);
  assert.equal(a1r.body.attempt.result, "valid");

  // Missing latency => inconclusive (client never decides).
  const a2 = await call(fam, "POST", `${base(fam)}/${sid}/attempts`, { attemptKey: randomUUID(), taskId: "timing-taps-2", tapOffsetsMs: [10, 20, 30] });
  assert.equal(a2.body.attempt.result, "inconclusive");

  // Two more inconclusive retries on the same task exhaust the opportunity.
  const a3 = await call(fam, "POST", `${base(fam)}/${sid}/attempts`, { attemptKey: randomUUID(), taskId: "timing-taps-2", tapOffsetsMs: [1, 2] });
  assert.equal(a3.body.attempt.result, "inconclusive");
  const a4 = await call(fam, "POST", `${base(fam)}/${sid}/attempts`, { attemptKey: randomUUID(), taskId: "timing-taps-2", tapOffsetsMs: [1, 2] });
  assert.equal(a4.body.opportunityExhausted, true);
  const a5 = await call(fam, "POST", `${base(fam)}/${sid}/attempts`, { attemptKey: randomUUID(), taskId: "timing-taps-2" });
  assert.equal(a5.status, 409);

  // Playback failure records access_barrier.
  const a6 = await call(fam, "POST", `${base(fam)}/${sid}/attempts`, { attemptKey: randomUUID(), taskId: "pitch-disc-1", playbackFailed: true });
  assert.equal(a6.body.attempt.result, "access_barrier");

  // Unknown task id is not in the package.
  const bad = await call(fam, "POST", `${base(fam)}/${sid}/attempts`, { attemptKey: randomUUID(), taskId: "made-up" });
  assert.equal(bad.status, 422);
});

test("complete: provisional only where valid attempts exist; pitch unqualified => not_assessed; idempotent", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const open = await call(fam, "POST", base(fam), { domain: "music" });
  const sid = open.body.session.id;
  await call(fam, "POST", `${base(fam)}/${sid}/access-check`, { taskSet: "auditory" });

  // One valid correct + one valid incorrect rhythm-timing attempt.
  await call(fam, "POST", `${base(fam)}/${sid}/attempts`, { attemptKey: randomUUID(), taskId: "timing-taps-1", tapOffsetsMs: [50, 55, 45], deviceLatencyMs: 10 });
  await call(fam, "POST", `${base(fam)}/${sid}/attempts`, { attemptKey: randomUUID(), taskId: "timing-taps-2", tapOffsetsMs: [500, 600, 550], deviceLatencyMs: 10 });
  // Notation presented -> valid exposure.
  await call(fam, "POST", `${base(fam)}/${sid}/attempts`, { attemptKey: randomUUID(), taskId: "notation-choice-1" });
  // Pitch attempted but unqualified in v1.
  await call(fam, "POST", `${base(fam)}/${sid}/attempts`, { attemptKey: randomUUID(), taskId: "pitch-disc-1" });

  const done = await call(fam, "POST", `${base(fam)}/${sid}/complete`);
  assert.equal(done.body.session.status, "completed");
  const byConstruct = Object.fromEntries(done.body.evidence.map((e: any) => [e.constructId, e]));
  assert.equal(byConstruct.rhythm_timing.evidenceClass, "provisional");
  assert.equal(byConstruct.rhythm_timing.validCount, 2);
  assert.equal(byConstruct.rhythm_timing.correctCount, 1);
  assert.equal(byConstruct.rhythm_notation.evidenceClass, "provisional");
  assert.equal(byConstruct.pitch_discrimination.evidenceClass, "not_assessed");

  // Repeat complete keeps the first write.
  const again = await call(fam, "POST", `${base(fam)}/${sid}/complete`);
  assert.equal(again.body.evidence.length, done.body.evidence.length);
  assert.deepEqual(again.body.evidence.map((e: any) => e.id).sort(), done.body.evidence.map((e: any) => e.id).sort());
});

test("skip completes to skipped; pause/resume transitions", { skip: SKIP }, async () => {
  const fam = await seedFamily();
  const open = await call(fam, "POST", base(fam), { domain: "music" });
  const sid = open.body.session.id;
  await call(fam, "POST", `${base(fam)}/${sid}/access-check`, { taskSet: "visual" });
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
