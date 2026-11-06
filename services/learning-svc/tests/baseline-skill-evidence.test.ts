/**
 * BD-3 item 4 — per-graph-skill BASELINE evidence as planner input.
 *
 * Pure classification: a missed calibrated item is credible gap evidence, an
 * independent correct answer is "met" for the prerequisite walk, a skip is a
 * self-regulation move (never a gap), mixed results are "conflicting", only
 * the newest session counts, and the subject filter keeps math evidence out
 * of a reading plan. With no rows the map is empty — behaviour stays exactly
 * today's (the lesson-shell overlay fills only "unknown" skills).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  classifyBaselineSkillEvidence,
  type BaselineEvidenceRow,
} from "../src/services/baseline-skill-evidence.js";

const row = (over: Partial<BaselineEvidenceRow>): BaselineEvidenceRow => ({
  graphSkillId: "ccss.math.3.oa.a.3",
  subject: "math",
  outcome: "correct",
  sessionId: "s-new",
  createdAt: new Date("2026-11-01T00:00:00Z"),
  ...over,
});

test("incorrect → gap; correct → met; skip alone → no entry (unknown)", () => {
  const out = classifyBaselineSkillEvidence(
    [
      row({ graphSkillId: "a", outcome: "incorrect" }),
      row({ graphSkillId: "b", outcome: "correct" }),
      row({ graphSkillId: "c", outcome: "skipped" }),
    ],
    "math",
  );
  assert.equal(out.get("a"), "gap");
  assert.equal(out.get("b"), "met");
  assert.equal(out.has("c"), false, "a skip is never evidence of a gap");
});

test("a correct AND an incorrect on the same skill → conflicting", () => {
  const out = classifyBaselineSkillEvidence(
    [row({ outcome: "correct" }), row({ outcome: "incorrect" })],
    "math",
  );
  assert.equal(out.get("ccss.math.3.oa.a.3"), "conflicting");
});

test("only the NEWEST session's rows count (a re-baseline replaces, never conflicts)", () => {
  const out = classifyBaselineSkillEvidence(
    [
      // rows arrive newest-first
      row({ sessionId: "s-new", outcome: "correct" }),
      row({ sessionId: "s-old", outcome: "incorrect" }),
    ],
    "math",
  );
  assert.equal(out.get("ccss.math.3.oa.a.3"), "met");
});

test("the subject filter keeps other subjects' evidence out of this plan", () => {
  const out = classifyBaselineSkillEvidence(
    [row({ subject: "reading", graphSkillId: "ccss.ela.3.rf.3", outcome: "incorrect" })],
    "math",
  );
  assert.equal(out.size, 0);
});

test("no rows → empty map → today's behaviour exactly", () => {
  assert.equal(classifyBaselineSkillEvidence([], "math").size, 0);
});
