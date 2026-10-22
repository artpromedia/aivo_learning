/**
 * task-support@v1 CI guard (no database).
 *
 * Fails when:
 *  - a canonical learner subject (@aivo/brand LEARNER_SUBJECTS) has no
 *    task-support policy row, or a row names an unknown subject / tutor;
 *  - any content item fails the authoring validator (falsely generative or
 *    falsely independent claims, key smuggling, meaning-changing variants,
 *    examples the real scorer does not reproduce);
 *  - content in source claims a review it did not get (approved / reviewer);
 *  - a projected task step leaks a server-held key or server-served copy;
 *  - the checked-in coverage matrix or handoff fixtures drift from what the
 *    real contracts generate (so a missing row cannot be hidden in a doc).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { LEARNER_SUBJECTS } from "@aivo/brand";
import {
  projectStepForClient,
  stepCopyPaths,
  subjectPolicyIssues,
  SUBJECT_TASK_SUPPORT_POLICIES,
  taskSupportKeyPaths,
  validateTaskSupportItem,
} from "@aivo/lesson-shell";
import { TASK_SUPPORT_ITEMS } from "../src/services/task-support/index.js";
import { buildCoverageMatrix, buildHandoffFixtures, coverageMarkdown } from "../src/services/task-support/coverage.js";
import { taskSupportStepFor } from "../src/services/task-support/runtime.js";

const docs = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "docs", "learning-experience", "task-support");

test("T25: every canonical learner subject resolves to exactly one task-support policy row", () => {
  assert.deepEqual(subjectPolicyIssues(), []);
  const brand = LEARNER_SUBJECTS.map((s) => s.slug).sort();
  assert.deepEqual(Object.keys(SUBJECT_TASK_SUPPORT_POLICIES).sort(), brand, "policy rows must match @aivo/brand LEARNER_SUBJECTS");
  for (const s of LEARNER_SUBJECTS) {
    assert.equal(SUBJECT_TASK_SUPPORT_POLICIES[s.slug as keyof typeof SUBJECT_TASK_SUPPORT_POLICIES].tutor, s.tutorKey, `${s.slug} tutor`);
  }
});

test("every content item passes the authoring validator (real scorer runs its examples)", () => {
  const failures = TASK_SUPPORT_ITEMS.map((item) => ({ key: item.itemKey, issues: validateTaskSupportItem(item) })).filter((r) => r.issues.length > 0);
  assert.deepEqual(failures, []);
  assert.equal(new Set(TASK_SUPPORT_ITEMS.map((i) => i.itemKey)).size, TASK_SUPPORT_ITEMS.length, "item keys are unique");
});

test("engineering-authored content never claims a review it did not get", () => {
  for (const item of TASK_SUPPORT_ITEMS) {
    assert.equal(item.status, "in_review", `${item.itemKey} must ship in_review`);
    assert.equal(item.reviewedBy ?? null, null, `${item.itemKey} must not name a reviewer`);
  }
});

test("T23: no projected task step carries a key, server-held copy or worked solution", () => {
  for (const item of TASK_SUPPORT_ITEMS) {
    const step = taskSupportStepFor({ id: "x", itemKey: item.itemKey, version: item.version, schema: item.schema, construct: item.construct, payload: item.payload, answerKey: item.answerKey, scoringMode: item.scoringMode, rubric: null, status: "approved", authoredBy: "e", reviewedBy: "r" });
    assert.ok(step, `${item.itemKey} builds a step`);
    const wire = projectStepForClient(step!);
    assert.deepEqual(taskSupportKeyPaths(wire), [], item.itemKey);
    assert.deepEqual(stepCopyPaths(wire), [], item.itemKey);
    const json = JSON.stringify(wire);
    const key = item.answerKey as { workedSolution: string; supports: Array<{ content: string; assistanceKind: string }> };
    const payload = item.payload as { demand: string; model?: { text: string } };
    // An instructional model DELIBERATELY shown (reconstruction) and the
    // options of a recognition item are visible by design; anything else
    // naming the worked solution is a hidden answer leaking.
    const shownByDesign = payload.model?.text === key.workedSolution || payload.demand === "recognition";
    if (!shownByDesign) assert.equal(json.includes(key.workedSolution), false, `${item.itemKey} leaks its worked solution`);
    for (const s of key.supports) {
      // Read-aloud scripts restate the visible stimulus; every other
      // support's content is served (and recorded) on request only.
      if (s.assistanceKind !== "accommodation") assert.equal(json.includes(s.content), false, `${item.itemKey} leaks support content`);
    }
  }
});

test("coverage matrix and handoff fixtures match what the contracts generate (drift guard)", () => {
  const matrix = buildCoverageMatrix();
  assert.equal(readFileSync(join(docs, "coverage-matrix.json"), "utf8"), `${JSON.stringify(matrix, null, 2)}\n`, "run: pnpm --filter @aivo/learning-svc task-support:fixtures");
  assert.equal(readFileSync(join(docs, "coverage-matrix.md"), "utf8"), coverageMarkdown(matrix));
  const fixtures = buildHandoffFixtures();
  const onDisk = readdirSync(join(docs, "fixtures")).filter((f) => f.endsWith(".json")).sort();
  assert.deepEqual(onDisk, Object.keys(fixtures).map((k) => `${k}.json`).sort(), "fixture set");
  for (const [name, value] of Object.entries(fixtures)) {
    assert.equal(readFileSync(join(docs, "fixtures", `${name}.json`), "utf8"), `${JSON.stringify(value, null, 2)}\n`, `fixture ${name}`);
  }
  // The matrix never hides a row: all 16 subjects, explicit gaps listed.
  assert.equal(matrix.subjects.length, 16);
  assert.ok(matrix.gaps.length > 0, "uncovered combinations stay explicit");
});

test("the derived task-understanding annotation never changes a served content version (quarantine matching)", async () => {
  const { servedContentVersion } = await import("../src/services/mastery-observation-contract.js");
  const steps = [
    { id: "a", stage: "practice", kind: "mcq", prompt: "If it sinks, why?", hints: [], choices: [{ t: "x", correct: true }] },
  ];
  const annotated = [{ ...steps[0], taskUnderstanding: { contractVersion: "task-support@v1", subject: "science", adapter: "spark.claim_evidence", language: "en", source: "prompt", question: null, anchors: [] } }];
  assert.equal(servedContentVersion(annotated), servedContentVersion(steps));
  assert.notEqual(servedContentVersion([...steps, { id: "ts-x", stage: "practice", kind: "teach", prompt: "p", hints: [] }]), servedContentVersion(steps), "a bound task step is content");
});
