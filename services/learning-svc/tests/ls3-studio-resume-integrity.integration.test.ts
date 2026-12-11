/** Synthetic saved drafts, including incomplete writes and broken session links. */
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { emptyStudioWork, lessonErrorSchema, lessonWorkDocumentSchema } from "@aivo/lesson-studio";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import { BASE, authorizeAndPrepare, bootLs3, call, growthAssignment, kitReplyFor, learner, rows, type Ls3Harness } from "./helpers/ls3-harness.js";

const skip = dbSuiteSkip();
let t: Ls3Harness;
before(async () => {
  if (skip) return;
  t = await bootLs3();
  t.setAi((body) => kitReplyFor(body));
});
after(async () => { if (!skip) await t.close(); });

async function draft() {
  const fam = await learner(t.h, { grade: "4" });
  const prepared = await authorizeAndPrepare(t, fam, growthAssignment(fam, "growth-table"));
  assert.equal(prepared.status, 200, prepared.raw);
  const delivered = await call(t.h, fam.parentToken, "POST", `${BASE}/delivery`, {
    contract: "aivo.lesson-delivery.v1", request: prepared.body.sequence.steps[0],
  });
  assert.equal(delivered.status, 200, delivered.raw);
  const key = { contract: "aivo.lesson-work.v1", draftKey: delivered.body.stepKey };
  const load = () => call(t.h, fam.parentToken, "POST", `${BASE}/work`, key);
  const save = (baseRevision: number, n: number) => call(t.h, fam.parentToken, "PUT", `${BASE}/work`, {
    ...key, baseRevision,
    session: {
      work: { ...emptyStudioWork(), quantities: { p1: n, p2: 0 } },
      hintUsed: false, transferOpen: false, transferText: "", transferSaved: false,
    },
  });
  const initial = await load();
  assert.equal(initial.status, 200);
  assert.equal(initial.body.revision, 0);
  const first = await save(0, 1);
  assert.equal(first.status, 200, first.raw);
  const [work] = await rows(t, "lesson_studio_step_work", { learner_id: fam.learnerId });
  return { load, save, work };
}

function refused(res: { status: number; body: unknown }, status = 503) {
  assert.equal(res.status, status);
  const error = lessonErrorSchema.parse(res.body);
  assert.equal(error.code, status === 404 ? "generation_not_found" : "lesson_generation_withheld");
}

test("a concurrent resume never pairs a saved revision with the next edit", { skip }, async () => {
  const { load, save } = await draft();
  for (let n = 2; n <= 6; n++) {
    const [loaded, saved] = await Promise.all([load(), save(n - 1, n)]);
    assert.equal(saved.status, 200, saved.raw);
    assert.equal(loaded.status, 200, loaded.raw);
    const doc = lessonWorkDocumentSchema.parse(loaded.body);
    assert.ok(doc.revision === n - 1 || doc.revision === n);
    assert.equal(doc.session?.work.quantities.p1, doc.revision);
    assert.equal(doc.receipt?.revision, doc.revision);
  }
  assert.equal((await save(5, 6)).body.replayed, true);
  assert.equal((await save(5, 7)).status, 409);
});

test("a missing saved revision cannot look empty or be replaced by an offline save", { skip }, async () => {
  const { load, save, work } = await draft();
  const { sql } = t.h.orm;
  await t.h.db.execute(sql`delete from lesson_studio_step_work where id = ${work.id}`);
  refused(await load());
  refused(await save(1, 2));
  assert.equal((await rows(t, "lesson_studio_step_work", { id: work.id })).length, 0);
});

test("a different revision or owner cannot supply a resume or a conflict response", { skip }, async () => {
  const { load, save, work } = await draft();
  const { sql } = t.h.orm;
  await t.h.db.execute(sql`update lesson_studio_step_work set revision = 9 where id = ${work.id}`);
  refused(await load());
  refused(await save(1, 2));
  await t.h.db.execute(sql`update lesson_studio_step_work set revision = 1, learner_id = ${randomUUID()} where id = ${work.id}`);
  refused(await load());
  refused(await save(0, 4));
  const [unchanged] = await rows(t, "lesson_studio_step_work", { id: work.id });
  assert.deepEqual(unchanged.session, work.session);
});

test("resume and offline writes reject a session linked to another generation", { skip }, async () => {
  const { load, save, work } = await draft();
  const { sql } = t.h.orm;
  await t.h.db.execute(sql`update lesson_sessions set session_data = jsonb_set(session_data, '{studio,generationId}', '"other-generation"') where id = ${work.lesson_session_id}`);
  refused(await load(), 404);
  refused(await save(1, 2), 404);
});
