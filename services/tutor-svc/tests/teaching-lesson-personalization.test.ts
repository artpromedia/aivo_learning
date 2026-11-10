/**
 * teaching-program/v1 — the governed interest decision for a teaching lesson.
 * Pure (no DB): `decideLessonInterest` over a resolved interest context.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { decideLessonInterest } from "../src/routes/internalLessonPersonalization.js";

const NOW = new Date("2026-11-08T15:00:00.000Z");
const CANDIDATES = ["apples", "fruit", "oranges", "trains"];
const signal = (slug: string, polarity: 1 | 0 | -1 = 1, confidence = 0.9) => ({
  slug,
  source: "caregiver_intake" as const,
  polarity,
  confidence,
  observedAt: "2026-11-01T00:00:00.000Z",
});
const ctx = (signals: ReturnType<typeof signal>[], opts: { excludeSlugs?: string[]; excludeCautions?: ("loud_audio" | "fast_motion" | "flashing")[] } = {}) => ({
  interestProfile: { learnerId: "synthetic-learner", signals },
  themeOptions: { excludeSlugs: opts.excludeSlugs ?? [], excludeCautions: opts.excludeCautions ?? [], recentlyUsed: [] },
});

test("a train-interest profile picks trains; an orange-interest profile picks oranges", () => {
  assert.equal(decideLessonInterest(ctx([signal("trains")]), CANDIDATES, NOW).slug, "trains");
  assert.equal(decideLessonInterest(ctx([signal("oranges")]), CANDIDATES, NOW).slug, "oranges");
});

test("an interest the program has not qualified is not silently remapped", () => {
  const d = decideLessonInterest(ctx([signal("dinosaurs")]), CANDIDATES, NOW);
  assert.equal(d.slug, null);
  assert.equal(d.emptyReason, "no_matching_interest");
});

test("stopped/paused and avoid signals are hard exclusions", () => {
  assert.equal(decideLessonInterest(ctx([signal("trains")], { excludeSlugs: ["trains"] }), CANDIDATES, NOW).slug, null);
  assert.equal(decideLessonInterest(ctx([signal("trains", -1)]), CANDIDATES, NOW).slug, null);
});

test("a loud-audio caution keeps the interest and asks for a quiet realization", () => {
  const d = decideLessonInterest(ctx([signal("trains")], { excludeCautions: ["loud_audio"] }), CANDIDATES, NOW);
  assert.equal(d.slug, "trains");
  assert.equal(d.needsQuiet, true);
});

test("unreadable constraints mean no theming", () => {
  const d = decideLessonInterest({}, CANDIDATES, NOW);
  assert.equal(d.slug, null);
  assert.equal(d.emptyReason, "constraints_unavailable");
});

test("the decision carries no profile data", () => {
  const d = decideLessonInterest(ctx([signal("trains"), signal("oranges", 1, 0.2)]), CANDIDATES, NOW);
  assert.deepEqual(Object.keys(d).sort(), ["emptyReason", "needsQuiet", "ok", "optedOut", "reasonCode", "slug"]);
});
