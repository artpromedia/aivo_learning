/**
 * S5 on lesson-studio constructed work, through the real routes over Postgres
 * with ai-svc stubbed at the HTTP seam.
 *
 *   - ink and spoken compose answers are scored against the key's expected
 *     utterances, and a miss comes back as a specific revision prompt;
 *   - work that genuinely waits for an adult is resolved by
 *     POST /lesson-studio/work/:workId/review: only an adult with write access
 *     to the learner may accept it or return it for revision.
 *
 * LABEL: ci-local-synthetic. The lessons are the kit's authored examples;
 * learners and their work are synthetic.
 */
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { emptyStudioWork, lessonCheckResponseSchema, lessonDeliveryDocumentSchema, lessonErrorSchema } from "@aivo/lesson-studio";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import { BASE, GROWTH_KEY, authorizeAndPrepare, bootLs3, call, growthAssignment, kitReplyFor, learner, rows, type Family, type Ls3Harness } from "./helpers/ls3-harness.js";

const SKIP = dbSuiteSkip();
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
  deliveries: any[];
}

async function open(fam: Family, body: Record<string, any>): Promise<Opened> {
  const prepared = await authorizeAndPrepare(t, fam, body);
  ok(prepared);
  const deliveries: any[] = [];
  for (const step of prepared.body.sequence.steps) {
    const res = await call(t.h, fam.parentToken, "POST", `${BASE}/delivery`, { contract: "aivo.lesson-delivery.v1", request: step });
    ok(res);
    deliveries.push(lessonDeliveryDocumentSchema.parse(res.body));
  }
  return { fam, deliveries };
}

const session = (work: Record<string, unknown>) => ({ work: { ...emptyStudioWork(), ...work }, hintUsed: false, transferOpen: false, transferText: "", transferSaved: false });
const save = (o: Opened, step: number, baseRevision: number, work: Record<string, unknown>, inputMode: string) =>
  call(t.h, o.fam.parentToken, "PUT", `${BASE}/work`, { contract: "aivo.lesson-work.v1", draftKey: o.deliveries[step].stepKey, baseRevision, session: session(work), inputMode });
function check(o: Opened, step: number, attemptKey: string, baseRevision: number, work: Record<string, unknown>, inputMode: string) {
  const { sourceMarks: _s, ...submitted } = { ...emptyStudioWork(), ...work } as any;
  return call(t.h, o.fam.parentToken, "POST", `${BASE}/check`, { contract: "aivo.lesson-check.v1", draftKey: o.deliveries[step].stepKey, attemptKey, baseRevision, work: submitted, hintUsed: false, inputMode });
}
const review = (token: string, workId: string, body: Record<string, unknown>) => call(t.h, token, "POST", `${BASE}/work/${workId}/review`, body);

async function workIdOf(fam: Family): Promise<string> {
  const [row] = await rows(t, "lesson_studio_step_work", { learner_id: fam.learnerId });
  assert.ok(row, "the step's work is stored");
  return row.id;
}

const UTTERANCE_KEY = { ...GROWTH_KEY, utterances: ["mint grew more than basil"] };

test("S5: a spoken compose answer is scored against the expected utterance; a miss gets a specific revision prompt", { skip: SKIP }, async () => {
  const fam = await learner(t.h, { grade: "4", activeAccommodations: ["speech_to_text"] });
  const o = await open(fam, growthAssignment(fam, "growth-table", { assignmentId: "asg-s5-say", occurrenceId: "occ-s5-say", scoring: UTTERANCE_KEY }));
  const partial = { fields: { p1: "Basil", p2: "Basil grew more." } };
  ok(await save(o, 1, 0, partial, "dictate"));
  const miss = lessonCheckResponseSchema.parse((await check(o, 1, "say-1", 1, partial, "dictate")).body);
  assert.equal(miss.check.status, "revise");
  assert.equal(miss.workReceipt.reasonCode, "criteria_not_met");
  assert.equal(miss.check.subject?.misconception, "utterance_incomplete");
  assert.match(miss.check.subject?.revisionPrompt ?? "", /every word/);

  const said = { fields: { p1: "Mint", p2: "Mint grew 4 cm, more than basil." } };
  ok(await save(o, 1, 1, said, "dictate"));
  const met = lessonCheckResponseSchema.parse((await check(o, 1, "say-2", 2, said, "dictate")).body);
  assert.equal(met.check.status, "matched");
  assert.equal(met.workReceipt.reasonCode, "revised_after_feedback");
  assert.notEqual(met.workReceipt.reasonCode, "adult_review_pending");
});

test("S5: an ink compose answer is scored the same way, and the scorer is named on the receipt", { skip: SKIP }, async () => {
  const fam = await learner(t.h, { grade: "4" });
  const o = await open(fam, growthAssignment(fam, "growth-table", { assignmentId: "asg-s5-ink", occurrenceId: "occ-s5-ink", scoring: UTTERANCE_KEY }));
  const wrong = { fields: { p1: "Tomato", p2: "The tomato was tall." } };
  ok(await save(o, 1, 0, wrong, "ink"));
  const miss = lessonCheckResponseSchema.parse((await check(o, 1, "ink-1", 1, wrong, "ink")).body);
  assert.equal(miss.check.status, "revise");
  assert.equal(miss.check.subject?.misconception, "utterance_mismatch");
  assert.equal(miss.workReceipt.evidence?.scorer, "studio-utterance-match/1");
});

test("S5: adult review accepts pending work; the learner, another family and a second review are refused", { skip: SKIP }, async () => {
  const fam = await learner(t.h, { grade: "4" });
  const o = await open(fam, growthAssignment(fam, "growth-table", { assignmentId: "asg-s5-review", occurrenceId: "occ-s5-review" }));
  const work = { fields: { p1: "Mint", p2: "Mint grew 4 cm and basil 3 cm." } };
  ok(await save(o, 1, 0, work, "type"));
  const pending = lessonCheckResponseSchema.parse((await check(o, 1, "r-1", 1, work, "type")).body);
  assert.equal(pending.workReceipt.reasonCode, "adult_review_pending");
  const workId = await workIdOf(fam);

  const byLearner = await review(fam.learnerToken, workId, { decision: "accept" });
  assert.equal(byLearner.status, 401, byLearner.raw.slice(0, 300));
  assert.equal(byLearner.body.reason, "adult_reviewer_required");
  assert.ok(lessonErrorSchema.safeParse(byLearner.body).success);

  const other = await learner(t.h, { grade: "4" });
  const byStranger = await review(other.parentToken, workId, { decision: "accept" });
  assert.equal(byStranger.status, 404, byStranger.raw.slice(0, 300));

  const bad = await review(fam.parentToken, workId, { decision: "approve" });
  assert.equal(bad.status, 400, bad.raw.slice(0, 300));
  assert.equal((await review(fam.parentToken, workId, { decision: "revise" })).body.reason, "review_note_required");

  const accepted = await review(fam.parentToken, workId, { decision: "accept", note: "Clear comparison with units." });
  ok(accepted);
  assert.equal(accepted.body.check.status, "matched");
  assert.equal(accepted.body.workReceipt.status, "supported");
  assert.equal(accepted.body.workReceipt.reasonCode, "adult_review_accepted");
  assert.equal(accepted.body.workReceipt.countsTowardMastery, false);
  assert.equal(accepted.body.transferOffered, true);
  assert.equal((await rows(t, "lesson_shell_events", { learner_id: fam.learnerId, event_type: "studio_review" })).length, 1);

  const again = await review(fam.parentToken, workId, { decision: "accept" });
  assert.equal(again.status, 409, again.raw.slice(0, 300));
  assert.equal(again.body.reason, "no_review_pending");
});

test("S5: adult review returns pending work for revision; the learner revises and checks again", { skip: SKIP }, async () => {
  const fam = await learner(t.h, { grade: "4" });
  const o = await open(fam, growthAssignment(fam, "growth-table", { assignmentId: "asg-s5-return", occurrenceId: "occ-s5-return" }));
  const work = { fields: { p1: "Mint", p2: "Mint grew more." } };
  ok(await save(o, 1, 0, work, "type"));
  ok(await check(o, 1, "rv-1", 1, work, "type"));
  const workId = await workIdOf(fam);

  const returned = await review(fam.parentToken, workId, { decision: "revise", note: "Add how many centimetres each plant grew." });
  ok(returned);
  assert.equal(returned.body.check.status, "revise");
  assert.equal(returned.body.workReceipt.reasonCode, "adult_review_revise");
  assert.equal(returned.body.check.subject.revisionPrompt, "Add how many centimetres each plant grew.");
  assert.equal(returned.body.transferOffered, false);

  const revised = { fields: { p1: "Mint", p2: "Mint grew 4 cm and basil grew 3 cm, so mint grew more." } };
  ok(await save(o, 1, 1, revised, "type"));
  const next = lessonCheckResponseSchema.parse((await check(o, 1, "rv-2", 2, revised, "type")).body);
  assert.equal(next.check.status, "review");
  assert.equal(next.workReceipt.revisedFrom?.attemptKey, "rv-1");
});
