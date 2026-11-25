/**
 * B18 (studio templates): an aivo.lesson.v1 `model` step checked against
 * constraints the host holds, not against one canonical model. Through the
 * real authorize, prepare, delivery, work and check routes over Postgres,
 * with ai-svc stubbed at the HTTP seam (the kit's authored growth-table
 * example is the model reply).
 *
 * The host key names `constraints` (`aivo.studio-host-key.v1`): here "the
 * mint grew exactly one centimetre more than the basil". Every recorded
 * model that keeps it is met, two different ones included; a model that
 * does not is a revise; an unrecorded model is not checked at all; a key the
 * empty model already keeps is refused at authorization; a constraint that
 * names no counter of the served step has no scorer, so the work waits for
 * review. The key never reaches the learner: not in the delivery, not in a
 * work or check reply.
 *
 * LABEL: ci-local-synthetic. Synthetic learners and work; no model is called.
 */
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { emptyStudioWork, findServerHeldFields, lessonCheckResponseSchema, lessonDeliveryDocumentSchema } from "@aivo/lesson-studio";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import { BASE, authorize, authorizeAndPrepare, bootLs3, call, growthAssignment, kitReplyFor, learner, type Family, type Ls3Harness } from "./helpers/ls3-harness.js";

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

/** "Mint grew one centimetre more than basil": many models keep it. */
const ONE_MORE = {
  contract: "aivo.studio-host-key.v1",
  constraints: [{ terms: [{ referent: ["mint"], coefficient: 1 }, { referent: ["basil"], coefficient: -1 }], op: "eq", value: 1 }],
  disclosures: ["mint grew more"],
};

async function open(fam: Family, scoring: Record<string, unknown>, label: string) {
  const prepared = await authorizeAndPrepare(t, fam, growthAssignment(fam, "growth-table", { assignmentId: `asg-b18-${label}`, occurrenceId: `occ-b18-${label}`, scoring }));
  ok(prepared);
  const res = await call(t.h, fam.parentToken, "POST", `${BASE}/delivery`, { contract: "aivo.lesson-delivery.v1", request: prepared.body.sequence.steps[0] });
  ok(res);
  return lessonDeliveryDocumentSchema.parse(res.body);
}

async function saveAndCheck(fam: Family, delivery: any, quantities: Record<string, number>, recordedCounts: boolean, attemptKey: string) {
  const work = { ...emptyStudioWork(), quantities, recordedCounts };
  const saved = await call(t.h, fam.parentToken, "PUT", `${BASE}/work`, { contract: "aivo.lesson-work.v1", draftKey: delivery.stepKey, baseRevision: 0, session: { work, hintUsed: false, transferOpen: false, transferText: "", transferSaved: false }, inputMode: "manipulate" });
  ok(saved);
  const { sourceMarks: _s, ...submitted } = work as any;
  const checked = await call(t.h, fam.parentToken, "POST", `${BASE}/check`, { contract: "aivo.lesson-check.v1", draftKey: delivery.stepKey, attemptKey, baseRevision: saved.body.revision, work: submitted, hintUsed: false, inputMode: "manipulate" });
  return { saved, checked };
}

test("two different models that keep the held constraint are both met, independently; one that does not is a revise", { skip: SKIP }, async () => {
  const cases: Array<[Record<string, number>, string, string]> = [
    [{ p1: 4, p2: 3 }, "independent", "matched"],
    [{ p1: 9, p2: 8 }, "independent", "matched"],
    [{ p1: 3, p2: 3 }, "submitted", "revise"],
  ];
  for (const [index, [quantities, status, check]] of cases.entries()) {
    const fam = await learner(t.h, { grade: "4" });
    const delivery = await open(fam, ONE_MORE, `m${index}`);
    assert.equal(delivery.delivery.studio.tool, "model");
    assert.deepEqual(findServerHeldFields(delivery), []);
    assert.ok(!JSON.stringify(delivery).includes("constraints") && !JSON.stringify(delivery).includes("coefficient"), "the key is not delivered");
    const { checked } = await saveAndCheck(fam, delivery, quantities, true, `b18-${index}`);
    ok(checked);
    const reply = lessonCheckResponseSchema.parse(checked.body);
    assert.equal(reply.workReceipt.status, status, checked.raw.slice(0, 600));
    assert.equal(reply.check.status, check);
    assert.equal(reply.workReceipt.evidence?.scorer, "aivo.studio-host-key/1");
    assert.equal(reply.workReceipt.countsTowardMastery, status === "independent");
    assert.ok(!checked.raw.includes("coefficient") && !checked.raw.includes("constraints"), "the key is not in the check reply");
  }
});

test("an unrecorded model is not checked; a constraint naming no served counter has no scorer and waits for review", { skip: SKIP }, async () => {
  const fam = await learner(t.h, { grade: "4" });
  const delivery = await open(fam, ONE_MORE, "unrecorded");
  const { checked } = await saveAndCheck(fam, delivery, { p1: 4, p2: 3 }, false, "b18-unrecorded");
  ok(checked);
  assert.equal(checked.body.check.status, "empty", "draft quantities are not a model the learner recorded");

  const fam2 = await learner(t.h, { grade: "4" });
  const unnamed = { contract: "aivo.studio-host-key.v1", constraints: [{ terms: [{ referent: ["sunflower"], coefficient: 1 }], op: "eq", value: 2 }] };
  const delivery2 = await open(fam2, unnamed, "unnamed");
  const { checked: pending } = await saveAndCheck(fam2, delivery2, { p1: 4, p2: 3 }, true, "b18-unnamed");
  ok(pending);
  assert.equal(pending.body.workReceipt.status, "submitted");
  assert.equal(pending.body.workReceipt.reasonCode, "adult_review_pending");
  assert.equal(pending.body.workReceipt.evidence.scorer, null);
});

test("a key the empty model already keeps is refused when the assignment is authorized", { skip: SKIP }, async () => {
  const fam = await learner(t.h, { grade: "4" });
  const trivial = { contract: "aivo.studio-host-key.v1", constraints: [{ terms: [{ referent: ["mint"], coefficient: 1 }], op: "ge", value: 0 }] };
  const res = await authorize(t, growthAssignment(fam, "growth-table", { assignmentId: "asg-b18-trivial", occurrenceId: "occ-b18-trivial", scoring: trivial }));
  assert.equal(res.status, 400, res.raw.slice(0, 300));
  assert.equal(res.body.code, "invalid_request");
  assert.equal(res.body.reason, "host_key_constraints_trivial");
  const zeroCoefficient = { contract: "aivo.studio-host-key.v1", constraints: [{ terms: [{ referent: ["mint"], coefficient: 0 }], op: "eq", value: 3 }] };
  const bad = await authorize(t, growthAssignment(fam, "growth-table", { assignmentId: "asg-b18-zero", occurrenceId: "occ-b18-zero", scoring: zeroCoefficient }));
  assert.equal(bad.status, 400);
  assert.equal(bad.body.reason, "assignment_body_invalid");
});
