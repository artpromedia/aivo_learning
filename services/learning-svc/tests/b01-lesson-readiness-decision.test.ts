/**
 * B01 (frontend audit F02) — unit proofs over the ONE readiness decision
 * both `/api/learning/lesson-shell/tutors` and `/prepare` consume:
 *
 *   1. a returning learner's mastered skill never comes back as the
 *      projected objective (the old projection walked with an empty set);
 *   2. under authored_only, a cell with no in-band template is
 *      `unavailable` with `no_inventory` — never `preparing`;
 *   3. `preparing` is ONLY emitted when a durable preparation record
 *      exists, whatever the script mode says;
 *   4. the etag changes when any input changes (completion evidence,
 *      preparation status), so clients can invalidate;
 *   5. entitlement and consent gate as `locked`.
 *
 * Pure — no DB, no app boot.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { getTutorShell } from "@aivo/lesson-shell";
import { graphsForSubject } from "../src/services/skill-sequencer.js";
import {
  decideLessonReadiness,
  type LessonReadinessInput,
} from "../src/services/lesson-readiness.js";

const NOW = new Date("2026-10-30T12:00:00Z");

function input(overrides: Partial<LessonReadinessInput> = {}): LessonReadinessInput {
  const shell = getTutorShell("nova")!;
  return {
    tutorSlug: "nova",
    subject: shell.subject,
    learner: {
      gradeLevel: "3",
      curriculumAlignment: { grade_band: "3", delivery_level: "3" },
    },
    masteredSkillIds: new Set<string>(),
    hasEvidence: false,
    evidenceFingerprint: null,
    scriptMode: "authored_only",
    servingDecision: null,
    entitlement: "entitled",
    baselineCompleted: true,
    consentReady: true,
    certifiedAvailable: null,
    preparation: null,
    now: NOW,
    ...overrides,
  };
}

function sageGrade12(overrides: Partial<LessonReadinessInput> = {}): LessonReadinessInput {
  const shell = getTutorShell("sage")!;
  return input({
    tutorSlug: "sage",
    subject: shell.subject,
    learner: {
      gradeLevel: "12",
      curriculumAlignment: { grade_band: "12", delivery_level: "12" },
    },
    ...overrides,
  });
}

test("a mastered skill never returns as the projected objective (F02 defect 1)", () => {
  const fresh = decideLessonReadiness(input());
  assert.ok(fresh.readinessV2.objective, "grade-3 Nova projects a first target");
  const firstTarget = fresh.readinessV2.objective!.id;
  const returning = decideLessonReadiness(
    input({
      masteredSkillIds: new Set([firstTarget]),
      hasEvidence: true,
      evidenceFingerprint: "2:2026-10-29T00:00:00.000Z",
    }),
  );
  assert.notEqual(returning.readinessV2.objective?.id, firstTarget, "the walk moved past the mastered skill");
  assert.equal(returning.readinessV2.nextBasis, "learner_evidence");
  assert.equal(fresh.readinessV2.nextBasis, "fresh_start");
});

test("authored_only + no in-band template → unavailable/no_inventory, never preparing (F02 defect 2)", () => {
  const d = decideLessonReadiness(sageGrade12());
  assert.equal(d.readinessV2.state, "unavailable");
  assert.ok(d.readinessV2.reasons.includes("no_inventory"));
  assert.equal(d.readiness, "none", "legacy projection derives from the honest state");
  assert.equal(d.inBandCount, 0, "fixture: sage has no grade-12 templates");
});

test("an llm mode alone is NOT a preparation job: no record → no preparing", () => {
  const d = decideLessonReadiness(sageGrade12({ scriptMode: "llm_preferred" }));
  assert.equal(d.readinessV2.state, "unavailable");
  assert.notEqual(d.readiness, "preparing");
  assert.equal(d.readinessV2.inventory, "generated_eligible");
});

test("a durable preparation record is what makes 'preparing' honest", () => {
  const preparation = {
    requestId: "11111111-1111-4111-8111-111111111111",
    status: "requested" as const,
    updatedAt: "2026-10-30T11:00:00.000Z",
  };
  const d = decideLessonReadiness(sageGrade12({ scriptMode: "llm_preferred", preparation }));
  assert.equal(d.readinessV2.state, "preparing");
  assert.equal(d.readiness, "preparing");
  assert.deepEqual(d.readinessV2.preparation, preparation);
  // A finished/ready record is no longer "preparing".
  const done = decideLessonReadiness(
    sageGrade12({ scriptMode: "llm_preferred", preparation: { ...preparation, status: "ready" } }),
  );
  assert.notEqual(done.readinessV2.state, "preparing");
});

test("etag changes when evidence or preparation inputs change (invalidation)", () => {
  const base = decideLessonReadiness(input());
  const afterCompletion = decideLessonReadiness(
    input({ hasEvidence: true, evidenceFingerprint: "1:2026-10-30T10:00:00.000Z" }),
  );
  assert.notEqual(base.readinessV2.etag, afterCompletion.readinessV2.etag);
  const prep = decideLessonReadiness(
    sageGrade12({
      scriptMode: "llm_preferred",
      preparation: { requestId: "r1", status: "requested", updatedAt: "2026-10-30T11:00:00.000Z" },
    }),
  );
  const prepDone = decideLessonReadiness(
    sageGrade12({
      scriptMode: "llm_preferred",
      preparation: { requestId: "r1", status: "ready", updatedAt: "2026-10-30T11:30:00.000Z" },
    }),
  );
  assert.notEqual(prep.readinessV2.etag, prepDone.readinessV2.etag);
  // Deterministic: identical inputs → identical etag.
  assert.equal(base.readinessV2.etag, decideLessonReadiness(input()).readinessV2.etag);
});

test("entitlement and consent gate as locked", () => {
  const locked = decideLessonReadiness(input({ entitlement: "not_entitled" }));
  assert.equal(locked.readinessV2.state, "locked");
  assert.deepEqual(locked.readinessV2.reasons, ["not_entitled"]);
  const consent = decideLessonReadiness(input({ consentReady: false }));
  assert.equal(consent.readinessV2.state, "locked");
  assert.deepEqual(consent.readinessV2.reasons, ["consent_required"]);
  const baseline = decideLessonReadiness(input({ baselineCompleted: false }));
  assert.equal(baseline.readinessV2.state, "unavailable");
  assert.deepEqual(baseline.readinessV2.reasons, ["baseline_required"]);
});

test("a bound in-band template is ready with authored inventory", () => {
  // The 2026-11-06 graph promotion put Wave-1 skills (no authored template)
  // first in the enriched grade-3 walk; the owner's authored-lesson
  // preference (skill-sequencer/4) restores the authored target, so the
  // fresh default is ready with authored inventory again, as before the
  // promotion…
  const fresh = decideLessonReadiness(input());
  assert.equal(fresh.readinessV2.state, "ready");
  assert.equal(fresh.readinessV2.inventory, "authored");
  assert.ok(fresh.nextLessonTitle, "ready carries the bound lesson title");
  // …and steering the walk to the authored comparing-fractions target
  // (3.NF.A.1, everything else at or below grade 3 mastered) is ready with
  // authored inventory too.
  const mastered = new Set<string>();
  for (const graph of graphsForSubject("math")) {
    for (const skill of graph.skills) {
      const grade = skill.gradeBand === "K" ? 0 : Number(skill.gradeBand);
      if (Number.isFinite(grade) && grade <= 3 && skill.id !== "ccss-math.3.NF.A.1") {
        mastered.add(skill.id);
      }
    }
  }
  const d = decideLessonReadiness(
    input({ masteredSkillIds: mastered, hasEvidence: true, evidenceFingerprint: "steered:1" }),
  );
  assert.equal(d.readinessV2.state, "ready");
  assert.equal(d.readinessV2.inventory, "authored");
  assert.ok(d.nextLessonTitle, "ready carries the bound lesson title");
});

// studio-practice/v1: a grade range where the tutor has no authored lesson.
function cadenceGrade(grade: string, overrides: Partial<LessonReadinessInput> = {}): LessonReadinessInput {
  const shell = getTutorShell("cadence")!;
  return input({
    tutorSlug: "cadence",
    subject: shell.subject,
    learner: { gradeLevel: grade, curriculumAlignment: { grade_band: grade, delivery_level: grade } },
    ...overrides,
  });
}

test("studio practice lessons make an empty grade practice only: flag on, authored_only, and only where the tutor has them", () => {
  // Cadence's authored lessons stop at grade 2; it has practice lessons for grades 3 to 5.
  const closed = decideLessonReadiness(cadenceGrade("3"));
  assert.equal(closed.readinessV2.state, "unavailable");
  assert.deepEqual(closed.readinessV2.reasons, ["no_inventory"]);

  const open = decideLessonReadiness(cadenceGrade("3", { studioPracticeLessons: true }));
  assert.equal(open.readinessV2.state, "practice_only");
  assert.equal(open.readiness, "practice_only");
  assert.ok(open.nextLessonTitle, "the tutor list names the practice lesson");
  assert.ok(!open.readinessV2.reasons.includes("no_inventory"));
  assert.notEqual(open.readinessV2.etag, closed.readinessV2.etag, "the change invalidates cached readiness");

  // Under an llm mode the skill would be generated and scored: practice lessons add nothing there.
  const llm = decideLessonReadiness(cadenceGrade("3", { studioPracticeLessons: true, scriptMode: "llm_preferred" }));
  assert.notEqual(llm.readinessV2.state, "practice_only");

  // A grade range with no practice lesson either stays unavailable (Cadence has none for 9 to 12).
  const none = decideLessonReadiness(cadenceGrade("10", { studioPracticeLessons: true }));
  assert.equal(none.readinessV2.state, "unavailable");
  assert.deepEqual(none.readinessV2.reasons, ["no_inventory"]);
});

test("studio practice lessons change nothing where the tutor has authored lessons, and never outrank a lock", () => {
  for (const overrides of [{}, { entitlement: "not_entitled" as const }, { consentReady: false }, { baselineCompleted: false }]) {
    const off = decideLessonReadiness(input(overrides));
    const on = decideLessonReadiness(input({ ...overrides, studioPracticeLessons: true }));
    assert.deepEqual(on.readinessV2, off.readinessV2);
  }
  assert.equal(decideLessonReadiness(cadenceGrade("3", { studioPracticeLessons: true, entitlement: "not_entitled" })).readinessV2.state, "locked");
  assert.equal(decideLessonReadiness(cadenceGrade("3", { studioPracticeLessons: true, consentReady: false })).readinessV2.state, "locked");
});
