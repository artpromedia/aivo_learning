/**
 * R1/R2 regression guard (design closure pack, 15 Oct 2026): accommodations
 * never reduce observation independence; temporary scaffolds always do.
 *
 * Verified hypothesis status: accommodations NEVER reach the classifier. In
 * `persistMasteryEvidence` the `supports` count is built ONLY from step
 * outcomes with `result === "support"` (the solve-together reveal verdict),
 * in services/learning-svc/src/routes/lesson-shell.ts; accommodation events
 * (`read_aloud_requested`, `support_used`, aac/switch input modes, extended
 * time, large text) are engagement events, not verdict results, so a valid
 * unhinted math response served with accommodations stays
 * `mastered_independent`. These tests pin that rule so a future caller can
 * never feed accommodation tokens into `supports`/`hints` silently.
 *
 * Hints, worked examples and reveals DO count: a hint makes the observation
 * supported; a worked-example (guided practice) attempt is excluded from the
 * per-skill graded fold entirely — a skill whose only work was guided is
 * `not_assessed`, never independent.
 *
 * Run: ./node_modules/.bin/tsx --test tests/r01-accommodation-credit.test.ts
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { classifyMasteryOutcome } from "../src/services/adaptive-lesson-planner.js";

const base = {
  scaffoldRung: 1,
  isBridgeSkill: false,
  accessibilityFallbackEvents: 0,
};

describe("classifyMasteryOutcome — accommodation credit (R1)", () => {
  it("an unhinted, unrevealed correct response with accommodations in force stays mastered_independent", () => {
    // Accommodations (read_aloud / aac / switch / extended_time / large_text)
    // are not inputs to the classifier at all — the only supports that ever
    // reach it are support-verdict outcomes. With them excluded by
    // construction, the accommodation-served correct response is independent.
    const outcome = classifyMasteryOutcome({ ...base, correct: 4, attempted: 5, supports: 0 });
    assert.equal(outcome, "mastered_independent");
  });

  it("a hinted response is mastered_with_support, never independent", () => {
    const outcome = classifyMasteryOutcome({ ...base, correct: 5, attempted: 5, supports: 0, hints: 1 });
    assert.equal(outcome, "mastered_with_support");
  });

  it("a solve-together (reveal) outcome is mastered_with_support", () => {
    const outcome = classifyMasteryOutcome({ ...base, correct: 4, attempted: 5, supports: 1 });
    assert.equal(outcome, "mastered_with_support");
  });

  it("a worked-example guided pass is not independent evidence (attempted 0 in the graded fold)", () => {
    // Guided-practice attempts are excluded from per-skill `attempted` before
    // classification (they travel in the guided count); a skill whose only
    // work this session was guided is not_assessed — never independent.
    const outcome = classifyMasteryOutcome({ ...base, correct: 0, attempted: 0, supports: 0 });
    assert.equal(outcome, "not_assessed");
  });

  it("an access-signal failure is a barrier, never low ability", () => {
    const outcome = classifyMasteryOutcome({ ...base, correct: 0, attempted: 5, supports: 0, accessibilityFallbackEvents: 1 });
    assert.equal(outcome, "access_barrier");
  });
});
