/**
 * S4 — authored lessons are served with keyed choices in a seeded order that
 * is a pure function of (learnerId, sessionId, stepId), the same contract the
 * studio shuffle uses, so the correct answer is not systematically first.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { getAllTemplates, hasKeyedChoiceSet, choicePinReason, shuffleLessonChoices, type Step } from "@aivo/lesson-shell";

const keyIndex = (step: Step) => step.choices!.findIndex((c) => c.correct === true);
const shuffled = (steps: Step[]) => steps.filter((s) => hasKeyedChoiceSet(s) && choicePinReason(s) === null);

test("the served order is deterministic per (learner, session, step)", () => {
  const lesson = getAllTemplates().map((t) => t.lesson).find((l) => shuffled(l.steps).length >= 2)!;
  const a = shuffleLessonChoices(lesson, { learnerId: "learner-1", attempt: "session-1" }).lesson;
  const b = shuffleLessonChoices(lesson, { learnerId: "learner-1", attempt: "session-1" }).lesson;
  assert.deepEqual(a.steps.map((s) => s.choices), b.steps.map((s) => s.choices));
  const orders = new Set<string>();
  for (let i = 0; i < 20; i++) {
    const served = shuffleLessonChoices(lesson, { learnerId: "learner-1", attempt: `session-${i}` }).lesson;
    orders.add(JSON.stringify(shuffled(served.steps).map(keyIndex)));
  }
  assert.ok(orders.size > 1, "a new session gets a new order");
});

test("served correct-answer positions spread across indexes for every authored template", () => {
  const templates = getAllTemplates();
  const counts = new Map<number, number[]>();
  let first = 0;
  let total = 0;
  for (let s = 0; s < 40; s++) {
    for (const t of templates) {
      const served = shuffleLessonChoices(t.lesson, { learnerId: `learner-${s % 7}`, attempt: `session-${s}` }).lesson;
      for (const step of shuffled(served.steps)) {
        const n = step.choices!.length;
        const byIndex = counts.get(n) ?? Array.from({ length: n }, () => 0);
        byIndex[keyIndex(step)]! += 1;
        counts.set(n, byIndex);
        if (keyIndex(step) === 0) first += 1;
        total += 1;
      }
    }
  }
  assert.ok(total > 1000, `only ${total} served keyed sets`);
  for (const [n, byIndex] of counts) {
    const sets = byIndex.reduce((a, b) => a + b, 0);
    if (sets < 200) continue;
    for (const [i, c] of byIndex.entries()) {
      const share = c / sets;
      assert.ok(Math.abs(share - 1 / n) < 0.06, `n=${n} index ${i} share ${share.toFixed(3)}`);
    }
  }
  assert.ok(first / total < 0.45, `index 0 holds ${(first / total).toFixed(3)} of served keys`);
});

test("/prepare seeds the shuffle with the session id it inserts", () => {
  const src = readFileSync(new URL("../src/routes/lesson-shell.ts", import.meta.url), "utf8");
  assert.match(src, /shuffleLessonChoices\(composed\.lesson, \{ learnerId, attempt: preparedSessionId \}\)/);
  assert.match(src, /\.insert\(lessonSessions\)\s*\.values\(\{\s*id: preparedSessionId,/);
});
