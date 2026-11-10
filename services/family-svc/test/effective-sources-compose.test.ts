/**
 * Parent effective sources (contract §4, SG09) — the pure composition.
 *
 * No database: `composeEffectiveSource` names the outcome of the resolver's
 * answer + the canonical weekly-plan rows; these cases pin every reason,
 * the delivery precedence, future isolation and the unknown-not-empty rule.
 */
import { test } from "node:test";
import assert from "node:assert/strict";

import {
  comparePlanPrecedence,
  composeEffectiveSource,
  isIsoCalendarDate,
  planObjectives,
  referenceDateFor,
  weekWindowOf,
  type EffectivePlanInput,
  type ResolvedClassSource,
} from "../src/lib/effective-sources.js";

const ON = "2026-11-11"; // Wednesday
const objectives = (n = 2) =>
  Array.from({ length: n }, (_, i) => ({ orderIndex: i, text: `Objective ${i + 1}` }));

function plan(over: Partial<EffectivePlanInput> = {}): EffectivePlanInput {
  return {
    id: "plan-1",
    scopeType: "LEARNER",
    state: "READY",
    weekStart: "2026-11-09",
    weekEnd: "2026-11-15",
    revision: 1,
    curriculumVersionId: null,
    objectives: objectives(),
    authorLive: true,
    title: "week-12.pdf",
    classroomName: null,
    unit: null,
    ...over,
  };
}

const CLASS: ResolvedClassSource = {
  versionId: "version-1",
  title: "Math 5 Syllabus",
  classroomName: "Math 5",
  unit: { id: "unit-2", title: "Fractions" },
  objectives: [{ id: "obj-1", text: "Add fractions with unlike denominators" }],
};

function compose(over: Partial<Parameters<typeof composeEffectiveSource>[0]> = {}) {
  return composeEffectiveSource({
    subject: "math",
    on: ON,
    resolverAnswered: true,
    resolved: null,
    plans: [],
    futureAssignments: [],
    hasExpiredSource: false,
    ...over,
  });
}

test("week window is Monday–Sunday and the reference date stays inside the requested week", () => {
  assert.deepEqual(weekWindowOf("2026-11-11"), { weekStart: "2026-11-09", weekEnd: "2026-11-15" });
  assert.deepEqual(weekWindowOf("2026-11-15"), { weekStart: "2026-11-09", weekEnd: "2026-11-15" });
  assert.deepEqual(weekWindowOf("2026-11-09"), { weekStart: "2026-11-09", weekEnd: "2026-11-15" });
  const week = weekWindowOf("2026-11-11");
  assert.equal(referenceDateFor(week, "2026-11-12"), "2026-11-12");
  assert.equal(referenceDateFor(week, "2026-11-01"), "2026-11-09");
  assert.equal(referenceDateFor(week, "2026-12-01"), "2026-11-15");
  assert.equal(isIsoCalendarDate("2026-02-30"), false);
  assert.equal(isIsoCalendarDate("2026-2-3"), false);
  assert.equal(isIsoCalendarDate("2026-02-28"), true);
});

test("class source alone: class_assignment_active with the resolver's version, unit and objectives", () => {
  const s = compose({ resolved: CLASS });
  assert.equal(s.kind, "class_source");
  assert.equal(s.reason, "class_assignment_active");
  assert.equal(s.versionId, "version-1");
  assert.equal(s.weeklyPlanId, null);
  assert.equal(s.classroomName, "Math 5");
  assert.deepEqual(s.unit, { id: "unit-2", title: "Fractions" });
  assert.deepEqual(s.objectives, CLASS.objectives);
  assert.deepEqual(s.comingNext, []);
});

test("a READY in-window parent plan is the source this week; the class source is listed as not in use", () => {
  const s = compose({ resolved: CLASS, plans: [plan()] });
  assert.equal(s.kind, "parent_weekly_plan");
  assert.equal(s.reason, "parent_plan_this_week");
  assert.equal(s.weeklyPlanId, "plan-1");
  assert.equal(s.classroomName, null);
  assert.deepEqual(s.objectives, [
    { id: "plan-1:0", text: "Objective 1" },
    { id: "plan-1:1", text: "Objective 2" },
  ]);
  assert.deepEqual(s.notInUse, [
    { kind: "class_source", versionId: "version-1", weeklyPlanId: null, title: "Math 5 Syllabus", why: "weekly_plan_in_use" },
  ]);
});

test("a parent plan that cannot serve leaves the class source in charge: class_overrides_parent_plan", () => {
  for (const [over, why] of [
    [{ state: "NEEDS_CORRECTION" }, "needs_correction"],
    [{ state: "CONFLICT" }, "in_conflict"],
    [{ state: "PROCESSING" }, "processing"],
    [{ authorLive: false }, "author_not_teaching"],
    [{ objectives: [] }, "no_objectives"],
  ] as const) {
    const s = compose({ resolved: CLASS, plans: [plan(over)] });
    assert.equal(s.kind, "class_source", why);
    assert.equal(s.reason, "class_overrides_parent_plan", why);
    assert.equal(s.versionId, "version-1");
    assert.equal(s.weeklyPlanId, null, "the unusable plan is never named as the source");
    assert.deepEqual(s.notInUse.map((n) => [n.weeklyPlanId, n.why]), [["plan-1", why]]);
  }
});

test("a class weekly plan is a class source; a learner plan outranks it (delivery precedence)", () => {
  const classPlan = plan({ id: "class-plan", scopeType: "CLASSROOM", classroomName: "Math 5", title: "Week 12" });
  const onlyClass = compose({ resolved: CLASS, plans: [classPlan] });
  assert.equal(onlyClass.kind, "class_source");
  assert.equal(onlyClass.reason, "class_assignment_active");
  assert.equal(onlyClass.weeklyPlanId, "class-plan");
  assert.equal(onlyClass.classroomName, "Math 5");

  const both = compose({ resolved: CLASS, plans: [classPlan, plan()] });
  assert.equal(both.kind, "parent_weekly_plan");
  assert.equal(both.weeklyPlanId, "plan-1");
  assert.ok(both.notInUse.some((n) => n.weeklyPlanId === "class-plan" && n.why === "lower_precedence"));

  // Class plan in charge while the parent's own plan waits on a correction.
  const overridden = compose({ plans: [classPlan, plan({ state: "NEEDS_CORRECTION" })] });
  assert.equal(overridden.kind, "class_source");
  assert.equal(overridden.reason, "class_overrides_parent_plan");

  // Same scope: latest week start, then latest revision.
  const ordered = [
    plan({ id: "a", weekStart: "2026-11-02", revision: 9 }),
    plan({ id: "b", weekStart: "2026-11-09", revision: 1 }),
    plan({ id: "c", weekStart: "2026-11-09", revision: 2 }),
    plan({ id: "d", scopeType: "CLASSROOM", weekStart: "2026-11-09", revision: 5 }),
  ].sort(comparePlanPrecedence);
  assert.deepEqual(ordered.map((p) => p.id), ["c", "b", "a", "d"]);
});

test("no source: each none reason is distinct and never names a source", () => {
  assert.equal(compose().reason, "no_published_source");
  assert.equal(compose({ plans: [plan({ state: "NEEDS_CORRECTION" })] }).reason, "plan_needs_correction");
  // A correction still waiting for its week has no window yet — it is about now.
  assert.equal(
    compose({ plans: [plan({ state: "NEEDS_CORRECTION", weekStart: null, weekEnd: null })] }).reason,
    "plan_needs_correction",
  );
  assert.equal(compose({ plans: [plan({ state: "CONFLICT" })] }).reason, "plan_in_conflict");
  assert.equal(compose({ hasExpiredSource: true }).reason, "outside_effective_window");
  for (const s of [
    compose(),
    compose({ plans: [plan({ state: "CONFLICT" })] }),
    compose({ hasExpiredSource: true }),
  ]) {
    assert.equal(s.kind, "none");
    assert.equal(s.versionId, null);
    assert.equal(s.weeklyPlanId, null);
    assert.deepEqual(s.objectives, []);
  }
  // Withdrawn / superseded / unrecognised states say nothing about this week.
  for (const state of ["WITHDRAWN", "SUPERSEDED", "SOMETHING_NEW"]) {
    const s = compose({ plans: [plan({ state })] });
    assert.equal(s.reason, "no_published_source", state);
    assert.deepEqual(s.notInUse, [], state);
  }
});

test("future-dated content appears only in comingNext, never as the current source", () => {
  const nextWeek = plan({ id: "next", weekStart: "2026-11-16", weekEnd: "2026-11-22" });
  const s = compose({
    plans: [nextWeek],
    futureAssignments: [
      { versionId: "version-2", title: "Math 5 Term 2", effectiveFrom: "2026-12-01" },
      { versionId: "version-0", title: "Already live", effectiveFrom: ON },
    ],
  });
  assert.equal(s.kind, "none");
  assert.equal(s.reason, "outside_effective_window");
  assert.equal(s.weeklyPlanId, null);
  assert.deepEqual(s.notInUse, []);
  assert.deepEqual(s.comingNext, [
    { kind: "parent_weekly_plan", versionId: null, weeklyPlanId: "next", title: "week-12.pdf", effectiveFrom: "2026-11-16" },
    { kind: "class_source", versionId: "version-2", weeklyPlanId: null, title: "Math 5 Term 2", effectiveFrom: "2026-12-01" },
  ]);

  // With a class source live now, the future plan still only comes next.
  const withClass = compose({ resolved: CLASS, plans: [nextWeek] });
  assert.equal(withClass.kind, "class_source");
  assert.equal(withClass.reason, "class_assignment_active");
  assert.deepEqual(withClass.comingNext.map((c) => c.weeklyPlanId), ["next"]);

  // A future plan that is not READY (or has no objectives) is not promised.
  const unready = compose({
    plans: [
      plan({ id: "x", weekStart: "2026-11-16", weekEnd: "2026-11-22", state: "PROCESSING" }),
      plan({ id: "y", weekStart: "2026-11-16", weekEnd: "2026-11-22", objectives: [] }),
    ],
  });
  assert.deepEqual(unready.comingNext, []);
  // A past plan is neither current nor upcoming.
  const past = compose({ plans: [plan({ weekStart: "2026-11-02", weekEnd: "2026-11-08" })] });
  assert.equal(past.kind, "none");
  assert.deepEqual(past.comingNext, []);
});

test("resolver unavailable: unknown, never none — and no plan is named as the source", () => {
  const s = compose({ resolverAnswered: false, resolved: null, plans: [plan()] });
  assert.equal(s.kind, "unknown");
  assert.equal(s.reason, "resolver_unavailable");
  assert.equal(s.weeklyPlanId, null);
  assert.deepEqual(s.objectives, []);
});

test("plan objectives: ordered, blank text dropped, stable id kept when present", () => {
  assert.deepEqual(
    planObjectives({
      id: "p",
      objectives: [
        { orderIndex: 2, text: "third" },
        { orderIndex: 0, text: "first", id: "stable-1" },
        { orderIndex: 1, text: "" },
        null,
      ],
    }),
    [
      { id: "stable-1", text: "first" },
      { id: "p:2", text: "third" },
    ],
  );
  assert.deepEqual(planObjectives({ id: "p", objectives: "nope" }), []);
});
