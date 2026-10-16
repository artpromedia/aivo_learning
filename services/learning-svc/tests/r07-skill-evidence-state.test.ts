/**
 * R07 reproduction (red-team review Oct 2026): the prepare path treated a
 * skill as mastered if ANY of the last 50 completed sessions recorded a
 * score >= 70, and completion built peer snapshots from the MAXIMUM
 * historical score. Both ignore a newer weaker result.
 *
 * Contract after the fix: ONE canonical per-skill evidence state
 * (deriveSkillEvidenceState) used by the sequencer's mastery view and the
 * completion snapshots — recency-ordered, regression-aware, with the
 * policy's minimum observation count.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { PROGRESSION_POLICY } from "@aivo/pedagogy";
import {
  deriveSkillEvidenceState,
  masteredSkillIdsFrom,
  snapshotScoresFrom,
} from "../src/services/skill-evidence-state.js";

const at = (iso: string) => new Date(iso);
/** Newest first, as the routes read them. */
const SESSIONS = [
  { completedAt: at("2026-10-14T10:00:00Z"), masteryAfter: { "ccss-math.4.NF.A.1": 40 } },
  { completedAt: at("2026-10-07T10:00:00Z"), masteryAfter: { "ccss-math.4.NF.A.1": 85 } },
  { completedAt: at("2026-10-01T10:00:00Z"), masteryAfter: { "ccss-math.4.NF.A.1": 80, "ccss-math.3.NF.A.1": 90 } },
  { completedAt: at("2026-09-25T10:00:00Z"), masteryAfter: { "ccss-math.3.NF.A.1": 88 } },
];

test("R07: an older high score followed by a credible regression is NOT current mastery", () => {
  const state = deriveSkillEvidenceState(SESSIONS, { now: at("2026-10-15T00:00:00Z") });
  const fractions = state.get("ccss-math.4.NF.A.1")!;
  assert.equal(fractions.latestScore, 40);
  assert.equal(fractions.bestScore, 85);
  assert.equal(fractions.status, "regressed");
  assert.equal(fractions.masteredCurrent, false);
  assert.equal(masteredSkillIdsFrom(state).has("ccss-math.4.NF.A.1"), false);
});

test("R07: peer snapshots use the CURRENT score, never the best-ever", () => {
  const state = deriveSkillEvidenceState(SESSIONS, { now: at("2026-10-15T00:00:00Z") });
  const snapshots = snapshotScoresFrom(state);
  assert.equal(snapshots.get("ccss-math.4.NF.A.1"), 40);
  assert.equal(snapshots.get("ccss-math.3.NF.A.1"), 90);
});

test("a skill with repeated mastery-level observations and no regression is mastered_current", () => {
  const state = deriveSkillEvidenceState(SESSIONS, { now: at("2026-10-15T00:00:00Z") });
  const prereq = state.get("ccss-math.3.NF.A.1")!;
  assert.equal(prereq.observations, 2);
  assert.equal(prereq.status, "mastered_current");
  assert.equal(prereq.masteredCurrent, true);
});

test("one good observation is evidence, not mastery (policy minimum observations)", () => {
  const single = deriveSkillEvidenceState(
    [{ completedAt: at("2026-10-14T10:00:00Z"), masteryAfter: { s: 95 } }],
    { now: at("2026-10-15T00:00:00Z") },
  );
  assert.equal(single.get("s")!.status, PROGRESSION_POLICY.masteryMinObservations > 1 ? "emerging" : "mastered_current");
  assert.equal(single.get("s")!.masteredCurrent, PROGRESSION_POLICY.masteryMinObservations <= 1);
});

test("stale mastery evidence is flagged for a retention check, not silently trusted", () => {
  const stale = deriveSkillEvidenceState(
    [
      { completedAt: at("2026-06-01T10:00:00Z"), masteryAfter: { s: 90 } },
      { completedAt: at("2026-05-20T10:00:00Z"), masteryAfter: { s: 85 } },
    ],
    { now: at("2026-10-15T00:00:00Z") },
  );
  assert.equal(stale.get("s")!.status, "mastered_stale");
  assert.equal(stale.get("s")!.masteredCurrent, false);
  assert.equal(stale.get("s")!.needsRetentionCheck, true);
});
