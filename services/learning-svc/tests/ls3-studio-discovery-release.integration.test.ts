/**
 * LS-3 discovery release: the lesson studio stays behind discovery (owner
 * decision: a learner has no access to learning until discovery is
 * complete), through the real routes over Postgres with ai-svc stubbed at
 * the HTTP seam. The gate is `discovery_brain_gate` (migration 0433), read
 * with readDiscoveryRelease exactly as lesson-shell prepare reads it.
 *
 *   - a learner with no discovery registry row is served as before;
 *   - a learner in discovery (managed, no approved revision) is answered
 *     409 { error: "discovery_review_required", state: "missing_brain" } on
 *     prepare (a reopen of an accepted generation included), delivery, work
 *     load/save, check, journey and journey advance — no model call, no new
 *     generation, no saved work, no check event, no journey change;
 *   - the service-only assignment route and the Today source (join keys,
 *     no lesson content) stay open;
 *   - the same learner, once the discovery is approved, is served again.
 *
 * LABEL: ci-local-synthetic. The lessons are the kit's authored examples;
 * learners and their work are synthetic. Nothing here measures a model.
 */
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { emptyStudioWork } from "@aivo/lesson-studio";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import { approveDiscovery, gateOf, manageDiscovery } from "./helpers/discovery-release.js";
import { BASE, authorize, authorizeAndPrepare, bootLs3, call, growthAssignment, kitReplyFor, learner, prepareStudio, rows, type Family, type Ls3Harness } from "./helpers/ls3-harness.js";

const SKIP = dbSuiteSkip();
const HELD = { error: "discovery_review_required", state: "missing_brain" };
let t: Ls3Harness;

before(async () => {
  if (SKIP) return;
  t = await bootLs3();
  t.setAi((body) => kitReplyFor(body));
});
after(async () => {
  if (SKIP) return;
  await t.close();
});

const ok = (res: { status: number; raw: string }) => assert.equal(res.status, 200, res.raw.slice(0, 600));

interface Opened {
  fam: Family;
  sequence: any;
  deliveries: any[];
}

async function open(fam: Family, body: Record<string, any>): Promise<Opened> {
  const prepared = await authorizeAndPrepare(t, fam, body);
  ok(prepared);
  const deliveries: any[] = [];
  for (const step of prepared.body.sequence.steps) {
    const res = await call(t.h, fam.parentToken, "POST", `${BASE}/delivery`, { contract: "aivo.lesson-delivery.v1", request: step });
    ok(res);
    deliveries.push(res.body);
  }
  return { fam, sequence: prepared.body, deliveries };
}

const session = (work: Record<string, unknown>) => ({ work: { ...emptyStudioWork(), ...work }, hintUsed: false, transferOpen: false, transferText: "", transferSaved: false });
const MINT_BASIL = { quantities: { p1: 4, p2: 3 }, recordedCounts: true };

function routes(o: Opened, token: string, ids: { assignmentId: string; occurrenceId: string }) {
  const d0 = o.deliveries[0];
  const { sourceMarks: _s, ...submitted } = { ...emptyStudioWork(), ...MINT_BASIL } as any;
  return {
    prepare: () => prepareStudio(t, o.fam, ids, token),
    delivery: () => call(t.h, token, "POST", `${BASE}/delivery`, { contract: "aivo.lesson-delivery.v1", request: o.sequence.sequence.steps[0] }),
    load: () => call(t.h, token, "POST", `${BASE}/work`, { contract: "aivo.lesson-work.v1", draftKey: d0.stepKey }),
    save: () => call(t.h, token, "PUT", `${BASE}/work`, { contract: "aivo.lesson-work.v1", draftKey: d0.stepKey, baseRevision: 0, session: session(MINT_BASIL) }),
    check: () => call(t.h, token, "POST", `${BASE}/check`, { contract: "aivo.lesson-check.v1", draftKey: d0.stepKey, attemptKey: "dr-attempt-1", baseRevision: 0, work: submitted, hintUsed: false }),
    journey: () => call(t.h, token, "POST", `${BASE}/journey`, { contract: "aivo.lesson-journey.v1", sequence: o.sequence.sequence }),
    advance: () => call(t.h, token, "POST", `${BASE}/journey/advance`, {
      contract: "aivo.lesson-journey.v1",
      advance: { sequence: o.sequence.sequence, stepIndex: 0, step: o.sequence.sequence.steps[0], studioId: d0.delivery.studio.id, studioVersion: d0.delivery.studio.version, draftKey: d0.stepKey, checkStatus: "matched" },
    }),
  };
}

test("a learner with no discovery registry row is served as before", { skip: SKIP }, async () => {
  const fam = await learner(t.h, { grade: "4" });
  assert.equal((await gateOf(t.h.db, fam.tenantId, fam.learnerId)).managed, false);
  const o = await open(fam, growthAssignment(fam, "growth-table", { assignmentId: "asg-dr-u", occurrenceId: "occ-dr-u" }));
  const r = routes(o, fam.parentToken, { assignmentId: "asg-dr-u", occurrenceId: "occ-dr-u" });
  ok(await r.load());
  ok(await r.journey());
});

test("a learner in discovery is held on every studio learner route with nothing generated or written, and is served once approved", { skip: SKIP }, async () => {
  const fam = await learner(t.h, { grade: "4" });
  const body = growthAssignment(fam, "growth-table", { assignmentId: "asg-dr", occurrenceId: "occ-dr" });
  const o = await open(fam, body);

  await manageDiscovery(t.h.db, fam.tenantId, fam.learnerId);
  const gate = await gateOf(t.h.db, fam.tenantId, fam.learnerId);
  assert.deepEqual([gate.managed, gate.active_revision_id], [true, null]);

  const aiBefore = t.ai.length;
  const generationsBefore = await rows(t, "lesson_studio_generations", { tenant_id: fam.tenantId });
  const [sessionBefore] = await rows(t, "lesson_sessions", { learner_id: fam.learnerId });
  for (const token of [fam.parentToken, fam.learnerToken]) {
    const r = routes(o, token, { assignmentId: body.assignmentId, occurrenceId: body.occurrenceId });
    for (const [label, run] of Object.entries(r)) {
      const res = await run();
      assert.equal(res.status, 409, `${label}: ${res.raw.slice(0, 300)}`);
      assert.deepEqual(res.body, HELD, label);
    }
  }
  // A fresh prepare of another occurrence is held before any generation too.
  ok(await authorize(t, { ...body, occurrenceId: "occ-dr-2" }));
  const fresh = await prepareStudio(t, fam, { assignmentId: body.assignmentId, occurrenceId: "occ-dr-2" });
  assert.deepEqual([fresh.status, fresh.body], [409, HELD]);

  assert.equal(t.ai.length, aiBefore, "no model call");
  assert.equal((await rows(t, "lesson_studio_generations", { tenant_id: fam.tenantId })).length, generationsBefore.length, "no generation");
  assert.equal((await rows(t, "lesson_studio_step_work", { lesson_session_id: sessionBefore.id })).length, 0, "no saved work");
  const [sessionAfter] = await rows(t, "lesson_sessions", { id: sessionBefore.id });
  assert.deepEqual(sessionAfter.session_data, sessionBefore.session_data, "no journey or check change");

  // Left open: the Today source (join keys only) for the learner.
  ok(await call(t.h, fam.learnerToken, "GET", `${BASE}/today-source`));

  // Approved: the same learner is served again.
  await approveDiscovery(t.h.db, fam.tenantId, fam.learnerId, { grade: "4" });
  const served = await prepareStudio(t, fam, { assignmentId: body.assignmentId, occurrenceId: body.occurrenceId });
  ok(served);
  assert.ok(served.body.sequence?.steps?.length > 0, JSON.stringify(served.body).slice(0, 300));
});

test("a gate that cannot be read serves nothing: the contract's retryable 503, no model call", { skip: SKIP }, async () => {
  const fam = await learner(t.h, { grade: "4" });
  const body = growthAssignment(fam, "growth-table", { assignmentId: "asg-dr-b", occurrenceId: "occ-dr-b" });
  ok(await authorize(t, body));
  const isGate = (query: unknown) => {
    const chunks = (query as { queryChunks?: unknown[] } | null)?.queryChunks;
    return Array.isArray(chunks) && chunks.some((c) => Array.isArray((c as { value?: unknown })?.value) && (c as { value: string[] }).value.join("").includes("discovery_brain_gate"));
  };
  const db = t.h.db;
  const broken = new Proxy(db, {
    get(target, prop) {
      if (prop === "execute") return (query: unknown) => (isGate(query) ? Promise.reject(new Error("gate read failed")) : target.execute(query));
      const value = Reflect.get(target, prop);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
  const Fastify = (await import("fastify")).default;
  const { registerLessonStudioRoutes } = await import("../src/routes/lesson-studio.js");
  const app = Fastify({ logger: false });
  registerLessonStudioRoutes(app, broken);
  await app.ready();
  try {
    const aiBefore = t.ai.length;
    const res = await app.inject({
      method: "POST",
      url: `${BASE}/prepare`,
      headers: { authorization: `Bearer ${fam.parentToken}` },
      payload: { learnerId: fam.learnerId, assignmentId: body.assignmentId, occurrenceId: body.occurrenceId },
    });
    assert.equal(res.statusCode, 503, res.body.slice(0, 300));
    const refusal = res.json();
    assert.deepEqual([refusal.code, refusal.reason, refusal.retryable], ["lesson_generation_unavailable", "discovery_release_unavailable", true]);
    assert.equal(t.ai.length, aiBefore, "no model call");
    assert.equal((await rows(t, "lesson_studio_generations", { tenant_id: fam.tenantId })).length, 0, "no generation");
  } finally {
    await app.close();
  }
});
