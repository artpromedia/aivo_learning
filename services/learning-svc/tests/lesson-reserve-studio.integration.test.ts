/**
 * Generated-lesson reserve on the aivo.lesson.v1 studio (LESSON_STUDIO_V1):
 * POST /api/learning/lesson-studio/prepare over Postgres, ai-svc stubbed at
 * the HTTP seam.
 *
 * A studio generation is bound to one authorized occurrence, so the studio
 * reserve is generated AHEAD for an authorized occurrence that has no
 * generation yet (same runtime, invoke and review ports; captured, not
 * published). When that occurrence's fresh generation fails, prepare claims
 * the row and publishes it exactly as a fresh publication; every resume then
 * reopens exactly that generation.
 *
 * LABEL: ci-local-synthetic. Every model reply is an authored kit fixture;
 * synthetic learners only.
 */
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { sql } from "drizzle-orm";
import { lessonErrorSchema, lessonSequenceDocumentSchema } from "@aivo/lesson-studio";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import { aiStopped, authorize, bootLs3, kitAssignment, kitReplyFor, learner, prepareStudio, rows, type Ls3Harness } from "./helpers/ls3-harness.js";
import { manageDiscovery } from "./helpers/discovery-release.js";

const SKIP = dbSuiteSkip();
let t: Ls3Harness;
let studioReserve: typeof import("../src/services/lesson-studio-reserve.js");
let resolveForAssignment: typeof import("../src/routes/lesson-studio.js").resolveForAssignment;

before(async () => {
  if (SKIP) return;
  t = await bootLs3();
  studioReserve = await import("../src/services/lesson-studio-reserve.js");
  ({ resolveForAssignment } = await import("../src/routes/lesson-studio.js"));
});
after(async () => {
  if (SKIP) return;
  await t.close();
});

const rowsOf = (res: any): any[] => (Array.isArray(res) ? res : res.rows);

async function reserveRows(learnerId: string): Promise<any[]> {
  return rowsOf(await t.h.db.execute(sql`SELECT * FROM lesson_reserve_items WHERE learner_id = ${learnerId}::uuid AND format = 'lesson_studio_v1' ORDER BY created_at`));
}

async function fillFor(fam: { tenantId: string; learnerId: string }) {
  return studioReserve.fillStudioReserve(t.h.db, { tenantId: fam.tenantId, learnerId: fam.learnerId, trigger: "nightly" }, { resolve: resolveForAssignment });
}

test("[stub generation] studio: the reserve is generated ahead for an authorized occurrence (captured, not published)", { skip: SKIP }, async () => {
  t.setAi((body) => kitReplyFor(body));
  const fam = await learner(t.h, { grade: "4" });
  const body = kitAssignment(fam, "growth-table", { assignmentId: "asg-reserve-a", occurrenceId: "occ-reserve-a-1" });
  const auth = await authorize(t, body);
  assert.equal(auth.status, 200, auth.raw.slice(0, 300));
  const before = t.ai.length;
  const r = await fillFor(fam);
  assert.equal(r.filled, 1, JSON.stringify(r));
  assert.ok(t.ai.length > before, "the studio runtime invoked the model for the reserve");
  const items = await reserveRows(fam.learnerId);
  assert.equal(items.length, 1);
  assert.equal(items[0].state, "ready");
  assert.equal(items[0].script.scope, items[0].grounding_key, "bound to its occurrence's scope");
  assert.equal((await rows(t, "lesson_studio_generations", { learner_id: fam.learnerId })).length, 0, "nothing was published");
  assert.equal((await rows(t, "lesson_sessions", { learner_id: fam.learnerId })).length, 0, "no session yet");
  const [assignment] = await rows(t, "lesson_studio_assignments", { learner_id: fam.learnerId });
  assert.equal(assignment.authorized_generation_id, null);
  // A second pass does not generate the same occurrence again.
  const again = await fillFor(fam);
  assert.equal(again.filled, 0);
});

test("[stub generation] studio prepare: fresh failure → the reserve lesson, published once; resume reopens exactly it", { skip: SKIP }, async () => {
  t.setAi((body) => kitReplyFor(body));
  const fam = await learner(t.h, { grade: "4" });
  const body = kitAssignment(fam, "growth-table", { assignmentId: "asg-reserve-b", occurrenceId: "occ-reserve-b-1" });
  assert.equal((await authorize(t, body)).status, 200);
  await fillFor(fam);
  const [item] = await reserveRows(fam.learnerId);
  t.setAi(() => aiStopped("unavailable"));
  const res = await prepareStudio(t, fam, { assignmentId: body.assignmentId, occurrenceId: body.occurrenceId });
  assert.equal(res.status, 200, res.raw.slice(0, 500));
  const doc = lessonSequenceDocumentSchema.parse(res.body);
  assert.equal(doc.serveState, "reserve");
  assert.equal(doc.generationId, item.generation_id, "the item's own generation");
  assert.deepEqual(doc.servingReceipt, {
    origin: "reserve_generation",
    reserveItemId: item.id,
    generationId: item.generation_id,
    contentSha256: item.script.contentSha256,
    contentGeneratedAt: new Date(item.created_at).toISOString(),
  });
  const [claimed] = await reserveRows(fam.learnerId);
  assert.equal(claimed.state, "claimed");
  const [assignment] = await rows(t, "lesson_studio_assignments", { learner_id: fam.learnerId });
  assert.equal(assignment.authorized_generation_id, item.generation_id);
  assert.equal(claimed.claimed_session_id, assignment.lesson_session_id);
  const [session] = await rows(t, "lesson_sessions", { id: assignment.lesson_session_id });
  assert.equal(session.content_source, "generated");
  assert.equal(session.quality_gate_result.servingReceipt.origin, "reserve_generation");
  // Resume (expectedGenerationId) reopens exactly the claimed generation, with no model call.
  t.setAi(() => {
    throw new Error("a resume never generates");
  });
  const resumed = await prepareStudio(t, fam, { assignmentId: body.assignmentId, occurrenceId: body.occurrenceId, expectedGenerationId: item.generation_id });
  assert.equal(resumed.status, 200, resumed.raw.slice(0, 400));
  assert.equal(lessonSequenceDocumentSchema.parse(resumed.body).generationId, item.generation_id);
  assert.equal((await rows(t, "lesson_studio_generations", { learner_id: fam.learnerId })).length, 1, "published once");
});

test("[stub generation] studio prepare: no reserve → the typed 503, nothing claimed; a pause never serves the reserve", { skip: SKIP }, async () => {
  t.setAi(() => aiStopped("unavailable"));
  const fam = await learner(t.h, { grade: "4" });
  const body = kitAssignment(fam, "growth-table", { assignmentId: "asg-reserve-c", occurrenceId: "occ-reserve-c-1" });
  assert.equal((await authorize(t, body)).status, 200);
  const res = await prepareStudio(t, fam, { assignmentId: body.assignmentId, occurrenceId: body.occurrenceId });
  assert.equal(res.status, 503, res.raw.slice(0, 300));
  assert.equal(res.body.code, "lesson_generation_unavailable");
  assert.ok(lessonErrorSchema.safeParse(res.body).success);

  // Paused: a ready reserve row is never served.
  t.setAi((b) => kitReplyFor(b));
  const fam2 = await learner(t.h, { grade: "4" });
  const body2 = kitAssignment(fam2, "growth-table", { assignmentId: "asg-reserve-d", occurrenceId: "occ-reserve-d-1" });
  assert.equal((await authorize(t, body2)).status, 200);
  await fillFor(fam2);
  process.env.AIVO_KILL_GENERATED_LESSONS = "true";
  try {
    const paused = await prepareStudio(t, fam2, { assignmentId: body2.assignmentId, occurrenceId: body2.occurrenceId });
    assert.equal(paused.status, 503, paused.raw.slice(0, 300));
    assert.equal(paused.body.code, "lesson_generation_paused");
    assert.deepEqual((await reserveRows(fam2.learnerId)).map((r) => r.state), ["ready"]);
    // ...and nothing is filled while paused.
    const r = await fillFor(fam2);
    assert.equal(r.skipped, "not_llm_required");
  } finally {
    delete process.env.AIVO_KILL_GENERATED_LESSONS;
  }
  // Under the discovery hold: the hold answers first, nothing is claimed, nothing filled.
  await manageDiscovery(t.h.db, fam2.tenantId, fam2.learnerId);
  t.setAi(() => aiStopped("unavailable"));
  const held = await prepareStudio(t, fam2, { assignmentId: body2.assignmentId, occurrenceId: body2.occurrenceId });
  assert.deepEqual([held.status, held.body.error], [409, "discovery_review_required"]);
  assert.deepEqual((await reserveRows(fam2.learnerId)).map((r) => r.state), ["ready"]);
  assert.equal((await fillFor(fam2)).skipped, "discovery_hold");
});
