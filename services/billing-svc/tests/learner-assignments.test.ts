import { test } from "node:test";
import assert from "node:assert/strict";
import {
  parseSelectedSubjects,
  assignmentStatusFromStripe,
} from "../src/lib/learner-assignments.js";

test("parseSelectedSubjects keeps only selectable subjects, dedupes, caps at 2", () => {
  assert.deepEqual(parseSelectedSubjects("science,coding"), ["science", "coding"]);
  assert.deepEqual(parseSelectedSubjects(["science", "science", "coding"]), ["science", "coding"]);
  // core + premium-only are not selectable, and the cap is 2
  assert.deepEqual(parseSelectedSubjects("math,speech,science,coding,music"), ["science", "coding"]);
  assert.deepEqual(parseSelectedSubjects(null), []);
  assert.deepEqual(parseSelectedSubjects("not-a-subject"), []);
});

test("assignmentStatusFromStripe maps to assignment lifecycle states", () => {
  assert.equal(assignmentStatusFromStripe("trialing"), "trialing");
  assert.equal(assignmentStatusFromStripe("active"), "active");
  assert.equal(assignmentStatusFromStripe("past_due"), "past_due");
  assert.equal(assignmentStatusFromStripe("canceled"), "canceled");
  assert.equal(assignmentStatusFromStripe("unpaid"), "canceled");
  assert.equal(assignmentStatusFromStripe("something_else"), "inactive");
  assert.equal(assignmentStatusFromStripe(null), "inactive");
});
