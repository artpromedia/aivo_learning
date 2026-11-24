/**
 * CR-F — the wire fixtures of the Homework Helper's authorized solution
 * reveal (homework-solution-reveal/1). Fixture shape tests only.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  FIXTURE_HOMEWORK_HELP_REPLY,
  FIXTURE_HOMEWORK_SOLUTION_REVEAL,
  FIXTURE_HOMEWORK_SOLUTION_REVEAL_BLOCK,
  FIXTURE_HOMEWORK_SOLUTION_REVEAL_UNVERIFIED,
  HOMEWORK_SOLUTION_BASES,
  HOMEWORK_SOLUTION_REVEAL_CONTRACT,
  HOMEWORK_SOLUTION_REVEAL_ERROR_CODES,
  HOMEWORK_SOLUTION_REVEAL_STATES,
  HOMEWORK_SOLUTION_STATEMENT_CODES,
  HOMEWORK_SOLUTION_STEPS_BASES,
  HOMEWORK_SOLUTION_VERIFICATIONS,
} from "../payloads.ts";

const REVEALED_KEYS = [
  "answerKind", "basis", "checked", "credit", "finalAnswer", "itemId", "itemNumber", "questionRevision", "revealId", "revealedAt",
  "sessionId", "solutionDigest", "statement", "stepsBasis", "steps", "verification", "visibleToAdults",
].sort();

test("solution reveal: the vocabularies are closed and an unverified solution is never worded as checked", () => {
  assert.equal(HOMEWORK_SOLUTION_REVEAL_CONTRACT, "homework-solution-reveal/1");
  assert.deepEqual([...HOMEWORK_SOLUTION_REVEAL_STATES], ["keep_going", "available", "revealed"]);
  assert.deepEqual([...HOMEWORK_SOLUTION_VERIFICATIONS], ["key_match", "solver_verified", "cross_checked", "unverified", "not_applicable"]);
  assert.deepEqual([...HOMEWORK_SOLUTION_STEPS_BASES], ["worked", "method_explanation", "answer_only", "outline"]);
  assert.equal(HOMEWORK_SOLUTION_BASES.length, 7);
  assert.equal(HOMEWORK_SOLUTION_STATEMENT_CODES.length, HOMEWORK_SOLUTION_VERIFICATIONS.length);
  for (const code of ["solution_reveal_not_eligible", "unconfirmed_question", "stale_question_revision", "session_already_completed", "solution_reveal_unavailable"]) {
    assert.ok((HOMEWORK_SOLUTION_REVEAL_ERROR_CODES as readonly string[]).includes(code), code);
  }
  for (const fixture of [FIXTURE_HOMEWORK_SOLUTION_REVEAL, FIXTURE_HOMEWORK_SOLUTION_REVEAL_UNVERIFIED]) {
    const block = fixture.solutionReveal;
    assert.deepEqual(Object.keys(block).sort(), ["available", "contract", "itemId", "itemNumber", "questionRevision", "replayed", "revealed", "state"]);
    assert.deepEqual([block.state, block.available], ["revealed", false]);
    const shown = block.revealed;
    assert.deepEqual(Object.keys(shown).sort(), REVEALED_KEYS);
    assert.ok((HOMEWORK_SOLUTION_VERIFICATIONS as readonly string[]).includes(shown.verification));
    assert.ok((HOMEWORK_SOLUTION_BASES as readonly string[]).includes(shown.basis));
    assert.ok((HOMEWORK_SOLUTION_STATEMENT_CODES as readonly string[]).includes(shown.statement.code));
    assert.equal(shown.checked, ["key_match", "solver_verified", "cross_checked"].includes(shown.verification));
    assert.deepEqual(shown.credit, { xp: 0, demonstration: "none" });
    assert.equal(shown.visibleToAdults, true);
    for (const step of shown.steps) assert.deepEqual(Object.keys(step).sort(), ["say", "work"]);
  }
  const unverified = FIXTURE_HOMEWORK_SOLUTION_REVEAL_UNVERIFIED.solutionReveal.revealed;
  assert.deepEqual([unverified.checked, unverified.statement.code], [false, "not_checked"]);
  assert.match(unverified.statement.text, /has not been checked/);
});

test("solution reveal: an item that is not revealed says keep_going or available and nothing else", () => {
  const block = FIXTURE_HOMEWORK_SOLUTION_REVEAL_BLOCK;
  assert.deepEqual(Object.keys(block).sort(), ["contract", "items"]);
  for (const item of Object.values(block.items)) {
    assert.equal(item.available, item.state === "available");
    if (item.state !== "revealed") {
      assert.deepEqual(Object.keys(item).sort(), ["available", "itemId", "itemNumber", "questionRevision", "state"]);
    }
  }
  // The helper reply carries the same block for its item, plus the contract.
  const onReply = FIXTURE_HOMEWORK_HELP_REPLY.solutionReveal!;
  assert.deepEqual(Object.keys(onReply).sort(), ["available", "contract", "itemId", "itemNumber", "questionRevision", "state"]);
  assert.deepEqual([onReply.state, onReply.available, onReply.itemId], ["keep_going", false, FIXTURE_HOMEWORK_HELP_REPLY.coaching.itemId]);
});
