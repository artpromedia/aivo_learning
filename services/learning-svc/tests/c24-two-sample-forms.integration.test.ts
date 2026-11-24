/**
 * C24 through the REAL prepare and answer routes over migrated Postgres:
 * version 2 of Nova's Grade 12 two-sample inference lesson
 * (`nova.two-sample-inference`), whose independent check, transfer item and
 * reserve forms are answered with the learner's own comparison and
 * conclusion in an evidence form (constructed-response/v1, read by the C17
 * adapter). DB-gated like every learning-svc route suite.
 *
 * Cases the order names, by test:
 *   a valid interval interpretation; reversed sign
 *     with consistent labels ...................... "a valid interval"
 *   an unjustified causal claim; a hinted revision  "an unjustified causal claim"
 *   correct arithmetic with an unsupported claim .. "correct arithmetic"
 *   outside the rubric ............................ "outside the rubric"
 *   a fresh unaided transfer (new data) ........... "fresh unaided transfer"
 *   a client without form capability (served v1) .. "a client that does not declare"
 *   a learner not enrolled (course assignment) .... "a learner not enrolled"
 * Replay of a version 1 session uses the same mechanism as the calculus
 * lesson (a version 1 template resolves by id), proved by the C8 suite.
 *
 * Version 2's digest is approved here by SYNTHETIC reviewers in this
 * disposable database (through the review route). That is a test fixture,
 * not a review of the content.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";
import { sessionRow } from "./helpers/k12-7-harness.js";
import { sample, settleSamples } from "./helpers/c17-harness.js";
import { STAT, assertReceipt, atCheck, bootSlice, c, criteria, current, interval, learner, learnerFacing, num, start, submit, text } from "./helpers/c8-c24-harness.js";

const SKIP = dbSuiteSkip();
let teardown: (() => Promise<void>) | undefined;

before(async () => {
  if (SKIP) return;
  teardown = await bootSlice(STAT);
});

after(async () => {
  if (SKIP) return;
  try {
    settleSamples();
  } finally {
    await teardown?.();
  }
});

const STAT_WORK = {
  difference: text("Riverside minus Hillcrest"),
  method: text("A two-proportion z interval, because the two towns were sampled separately and at random and each answer is yes or no."),
  conditions: text("Both samples are random and independent of each other, and each town has at least 10 yes and 10 no answers."),
  estimate: num("0.14"),
  interval: interval("0.04", "0.24"),
  conclusion: text("We are 95% confident the proportion of all Riverside residents who support the lane is between 4 and 24 percentage points higher than for Hillcrest residents."),
};
const APP_WORK = {
  difference: text("Flashcard app minus Quiz app"),
  method: text("A two-sample t interval for the difference in means, because the volunteers were randomly assigned to two separate groups and gains are measurements."),
  conditions: text("Random assignment makes the groups independent, and each group has 32 volunteers, more than 30, with no strong skew."),
  estimate: num("2.6"),
  interval: interval("0.97", "4.23"),
  conclusion: text("Using the Flashcard app causes a higher mean gain than the Quiz app for volunteers like these."),
};

/** A prepared, enrolled, form-capable session with the cursor on the slice's independent check. */
test("a valid interval interpretation is independent, and a reversed group order with the sign that goes with it earns the same", { skip: SKIP }, async () => {
  const a = await atCheck(STAT);
  const met = await submit(a.fam, a.sessionId, a.step, STAT_WORK);
  const receipt = assertReceipt(met, { status: "independent", reasonCode: null, outcome: "independent_demonstration", counts: true });
  assert.equal(receipt.evidence!.rubricId, "nova.two-sample.check@1");
  assert.deepEqual(criteria(met), { "group-order": "met", method: "met", conditions: "met", estimate: "met", interval: "met", conclusion: "met" });
  sample("c24.check.valid-interval-interpretation", met);

  const b = await atCheck(STAT);
  const reversed = await submit(b.fam, b.sessionId, b.step, {
    ...STAT_WORK,
    difference: text("p_hillcrest - p_riverside"),
    estimate: num("-14%"),
    interval: interval("-24", "-4"),
    conclusion: text("Hillcrest residents are less likely to support the lane than Riverside residents, by about 4 to 24 percentage points."),
  });
  assertReceipt(reversed, { status: "independent", reasonCode: null, outcome: "independent_demonstration", counts: true });
  assert.equal(reversed.body.masteryDelta, met.body.masteryDelta);
  sample("c24.check.reversed-order-consistent-sign", reversed);
});

test("an unjustified causal claim from a survey is not met, with a cue on the conclusion; the revision after it is supported", { skip: SKIP }, async () => {
  const { fam, sessionId, step } = await atCheck(STAT);
  const causal = await submit(fam, sessionId, step, { ...STAT_WORK, conclusion: text("Living in Riverside causes people to support the bike lane more than living in Hillcrest.") });
  assertReceipt(causal, { status: "submitted", reasonCode: "criterion_not_met", outcome: "accepted_attempt", counts: false });
  assert.deepEqual(causal.body.workEvidence.feedback, {
    criterionId: "conclusion",
    target: { kind: "field", id: "conclusion" },
    cue: "These groups were surveyed, not assigned. Can this study show that one thing causes another?",
  });
  const wire = learnerFacing(causal);
  for (const held of ["0.240", "0.040", "causal_claim", "association between"]) assert.ok(!wire.includes(held), held);
  sample("c24.check.unjustified-causal-claim", causal);

  const revised = await submit(fam, sessionId, step, STAT_WORK, { baseRevision: 1 });
  assertReceipt(revised, { status: "supported", reasonCode: "hint_used", outcome: "supported_success", counts: true });
  assert.equal(revised.body.masteryDelta, 6);
  sample("c24.check.hinted-revision", revised);
});

test("correct arithmetic with a claim the sampling design does not support is not met: every number is met, the conclusion is not", { skip: SKIP }, async () => {
  const { fam, sessionId, step } = await atCheck(STAT);
  const res = await submit(fam, sessionId, step, { ...STAT_WORK, conclusion: text("Every Riverside resident supports the lane more than every Hillcrest resident.") });
  assertReceipt(res, { status: "submitted", reasonCode: "criterion_not_met", outcome: "accepted_attempt", counts: false });
  assert.deepEqual(criteria(res), { "group-order": "met", method: "met", conditions: "met", estimate: "met", interval: "met", conclusion: "not_met" });
  assert.equal(res.body.workEvidence.feedback.criterionId, "conclusion");
  sample("c24.check.correct-arithmetic-unsupported-claim", res);
});

test("outside the rubric: a conclusion that names no direction is kept for review, never marked incorrect", { skip: SKIP }, async () => {
  const { fam, sessionId, step } = await atCheck(STAT);
  const res = await submit(fam, sessionId, step, { ...STAT_WORK, conclusion: text("The two towns are not the same on this question.") });
  assertReceipt(res, { status: "submitted", reasonCode: "outside_rubric_review", outcome: "outside_rubric_review", counts: false });
  assert.deepEqual([res.body.result, res.body.advance], ["recorded", true]);
  sample("c24.check.outside-rubric", res);
});

test("fresh unaided transfer: a randomized experiment with new data, a causal claim scoped to people like the volunteers, is independent", { skip: SKIP }, async () => {
  const { fam, sessionId, step } = await atCheck(STAT);
  assertReceipt(await submit(fam, sessionId, step, STAT_WORK), { status: "independent", reasonCode: null, outcome: "independent_demonstration", counts: true });
  const transfer = (await current(sessionId)).step;
  assert.equal(transfer.id, STAT.transfer);
  const res = await submit(fam, sessionId, transfer, APP_WORK);
  const receipt = assertReceipt(res, { status: "independent", reasonCode: null, outcome: "independent_demonstration", counts: true });
  assert.equal(receipt.evidence!.rubricId, "nova.two-sample.transfer@1");
  sample("c24.transfer.fresh-unaided", res);
});

test("a client that does not declare evidence_form is not offered version 2: an enrolled learner on it is served version 1, and the reason is logged by code", { skip: SKIP }, async () => {
  for (const slice of [STAT]) {
    const fam = await learner(slice);
    const before = c.logLines.length;
    const { shell } = await start(slice, fam, { clientCapabilities: { tts: true } });
    assert.equal(shell.templateId, `${slice.key}.v1`, "the earlier version, which serves no evidence form");
    assert.ok(!JSON.stringify(shell.lesson).includes('"evidenceForm"'));
    const withheld = c.logLines.slice(before).find((line) => line.includes("lesson_shell.scored_lesson_withheld"));
    assert.ok(withheld, "the withheld version is logged");
    assert.ok(withheld!.includes('"reason":"evidence_form_unsupported"'), withheld);
    // No declaration at all: the same.
    const none = await start(slice, await learner(slice), {});
    assert.equal(none.shell.templateId, `${slice.key}.v1`);
  }
});

test("a learner not enrolled in a statistics course is offered neither version, even on a form-capable client: the course assignment is kept", { skip: SKIP }, async () => {
  for (const course of [null, "Calculus"]) {
    const fam = await learner(STAT, course);
    const before = c.logLines.length;
    const { shell } = await start(STAT, fam);
    assert.notEqual(shell.templateId, `${STAT.key}.v2`, `with ${course}`);
    assert.notEqual(shell.templateId, `${STAT.key}.v1`);
    const withheld = c.logLines.slice(before).find((line) => line.includes("lesson_shell.scored_lesson_withheld"));
    assert.ok(withheld?.includes('"reason":"course_not_enrolled"'), withheld ?? "no withheld log line");
  }
  // Enrolled in Statistics: served, with the review receipt of version 2's digest.
  const fam = await learner(STAT, "Statistics");
  const { sessionId, shell } = await start(STAT, fam);
  assert.equal(shell.templateId, `${STAT.key}.v2`);
  const receipt = (await sessionRow(c.h, sessionId)).qualityGateResult?.scoredLesson;
  // Version 2 is its own review item, keyed by its template id.
  assert.deepEqual([receipt?.key, receipt?.contentVersion, receipt?.evidenceRole], [`${STAT.key}.v2`, 2, "graph"]);
});
