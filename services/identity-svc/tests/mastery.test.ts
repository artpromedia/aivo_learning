import { test } from "node:test";
import assert from "node:assert/strict";
import { sessionMean, aggregateMastery, type MasterySessionRow } from "../src/lib/mastery.js";

test("sessionMean averages numeric mastery scores, ignoring non-numbers", () => {
  assert.equal(sessionMean(null), null);
  assert.equal(sessionMean({}), null);
  assert.equal(sessionMean({ a: 0.8, b: 0.6 }), 0.7);
  assert.equal(sessionMean({ a: 0.8, b: "oops" }), 0.8); // non-numeric dropped
  assert.equal(sessionMean({ a: "x", b: null }), null); // nothing usable
});

test("aggregateMastery rolls up by subject / grade / school as 0–100 percentages", () => {
  const rows: MasterySessionRow[] = [
    { subject: "math", masteryAfter: { frac: 0.8, dec: 0.6 }, gradeLevel: "3", schoolId: "s1", schoolName: "Alpha" },
    { subject: "math", masteryAfter: { frac: 0.9 }, gradeLevel: "4", schoolId: "s1", schoolName: "Alpha" },
    { subject: "reading", masteryAfter: { ph: 0.5 }, gradeLevel: "3", schoolId: "s2", schoolName: "Beta" },
    // no usable mastery → excluded entirely
    { subject: "math", masteryAfter: {}, gradeLevel: "3", schoolId: "s1", schoolName: "Alpha" },
  ];
  const r = aggregateMastery(rows);

  assert.equal(r.totalSessions, 3);
  assert.equal(r.totalLearners, 0);

  // bySubject (alpha-sorted): math = mean(0.7, 0.9) = 0.8 → 80 (2 sessions)
  assert.deepEqual(r.bySubject, [
    { subject: "math", mastery: 80, sessions: 2, learnerWeightedMastery: null, learners: 0 },
    { subject: "reading", mastery: 50, sessions: 1, learnerWeightedMastery: null, learners: 0 },
  ]);

  // byGrade (numeric-sorted): "3" = mean(0.7, 0.5) = 0.6 → 60 (2); "4" = 90 (1)
  assert.deepEqual(r.byGrade, [
    { grade: "3", mastery: 60, sessions: 2, learnerWeightedMastery: null, learners: 0 },
    { grade: "4", mastery: 90, sessions: 1, learnerWeightedMastery: null, learners: 0 },
  ]);

  // bySchool (mastery desc): s1 = 0.8 → 80 (2); s2 = 50 (1)
  assert.deepEqual(r.bySchool, [
    { schoolId: "s1", schoolName: "Alpha", mastery: 80, sessions: 2, learnerWeightedMastery: null, learners: 0 },
    { schoolId: "s2", schoolName: "Beta", mastery: 50, sessions: 1, learnerWeightedMastery: null, learners: 0 },
  ]);
});

test("aggregateMastery clamps out-of-range scores and skips null grade/school", () => {
  const rows: MasterySessionRow[] = [
    { subject: "x", masteryAfter: { a: 1.5 }, gradeLevel: null, schoolId: null, schoolName: null },
  ];
  const r = aggregateMastery(rows);
  assert.equal(r.bySubject[0].mastery, 100); // 1.5 → clamped
  assert.equal(r.byGrade.length, 0); // null grade contributes to nothing
  assert.equal(r.bySchool.length, 0); // null school contributes to nothing
  assert.equal(r.totalSessions, 1);
});

test("aggregateMastery computes learnerWeightedMastery alongside session-weighted mastery (PR-08)", () => {
  const rows: MasterySessionRow[] = [
    ...Array.from({ length: 10 }, () => ({
      learnerId: "learner-heavy",
      subject: "math",
      masteryAfter: { add: 0.9 },
      gradeLevel: "3",
      schoolId: "s1",
      schoolName: "Alpha",
    })),
    {
      learnerId: "learner-light",
      subject: "math",
      masteryAfter: { add: 0.3 },
      gradeLevel: "3",
      schoolId: "s1",
      schoolName: "Alpha",
    },
  ];
  const r = aggregateMastery(rows);
  assert.equal(r.totalSessions, 11);
  assert.equal(r.totalLearners, 2);
  // Session-weighted: (10*0.9 + 0.3)/11 = 84.54% -> 85; Learner-weighted: (0.9 + 0.3)/2 = 60% -> 60
  assert.equal(r.bySubject[0].mastery, 85);
  assert.equal(r.bySubject[0].learnerWeightedMastery, 60);
  assert.equal(r.bySubject[0].learners, 2);
  assert.equal(r.byGrade[0].learnerWeightedMastery, 60);
  assert.equal(r.bySchool[0].learnerWeightedMastery, 60);
});
