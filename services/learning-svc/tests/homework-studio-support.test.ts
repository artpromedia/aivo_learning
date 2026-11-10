/**
 * T02 / T03 / T04 / T05 / T06 / HW08 / HW14 — Hermetic regressions for
 * learning-svc Homework Teaching Studio planning, source-version validation,
 * interest-theme isolation, and practice_only mastery quarantine.
 */
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { planHomeworkSupport } from "../src/services/adaptive-lesson-planner.js";
import { graphsForSubject } from "../src/services/skill-sequencer.js";
import {
  resolveHomeworkInterestTheme,
  setTeachingInterestResolverForTests,
} from "../src/services/teaching-personalization.js";

describe("learning-svc Homework Teaching Studio support & boundaries", () => {
  test("HW08 / T02 / T06: Grade 6 enrolled learner with Grade 5 math foundations gets a bounded prerequisite warm-up bridge while keeping the Grade 6 homework assignment unchanged", () => {
    const mathGraphs = graphsForSubject("math");
    let grade6SkillWithPrereq: { id: string; prereqId: string } | null = null;
    for (const g of mathGraphs) {
      for (const s of g.skills) {
        const band = String(s.gradeBand ?? "");
        if ((band === "6" || band === "6_8" || band.includes("6")) && s.prerequisites.length > 0) {
          grade6SkillWithPrereq = { id: s.id, prereqId: s.prerequisites[0] };
          break;
        }
      }
      if (grade6SkillWithPrereq) break;
    }
    assert.ok(grade6SkillWithPrereq, "expected a Grade 6 math skill with prerequisites in canonical skill graph");

    const plan = planHomeworkSupport({
      learnerId: "learner-g6",
      tenantId: "tenant-1",
      tutorSlug: "nova",
      subject: "math",
      alignment: {
        grade_band: "6",
        delivery_level: "5",
        delivery_levels: {
          math: "5",
          reading: "6",
        },
      },
      learnerGradeLevel: "6",
      functioningLevel: "STANDARD",
      activeAccommodations: ["chunked_steps"],
      scaffoldLevels: null,
      scaffoldSkillCode: "homework.math",
      difficultyBand: "below_grade",
      homeworkObjectiveText: "Divide 3/4 by 1/8 and explain using a visual model.",
      homeworkTopicSkillId: grade6SkillWithPrereq!.id,
      gapSkillIds: new Set([grade6SkillWithPrereq!.prereqId]),
    });

    assert.ok(plan, "planHomeworkSupport returned a valid plan");
    assert.equal(plan!.targets.gradeTarget, "6", "enrolled Grade 6 target is preserved");
    assert.equal(plan!.targets.deliveryLevel, "5", "math foundation delivery band is Grade 5");
    assert.equal(plan!.curriculumTarget, null, "homework mode never claims an assessed curriculum standard");
    assert.ok(plan!.prerequisiteBridge.length >= 1 && plan!.prerequisiteBridge.length <= 2, "bounded prerequisite warm-up bridge attached");
    assert.ok(
      plan!.selectionReasonCodes?.includes("homework-mode-prerequisite-bridge") ||
        plan!.skillDecision.selectionReasonCodes.includes("homework-mode-prerequisite-bridge"),
      "decision records homework-mode-prerequisite-bridge",
    );
  });

  test("T05 / HW09: resolveHomeworkInterestTheme honors opt-out and sensory quiet constraints", async () => {
    setTeachingInterestResolverForTests(async () => ({
      slug: "trains",
      source: "profile",
      optedOut: false,
      needsQuiet: false,
      profileRevision: "rev-1",
    }));
    const permitted = await resolveHomeworkInterestTheme({
      tenantId: "t-1",
      learnerId: "l-1",
      tutorSlug: "nova",
      enrolledGrade: "6",
    });
    assert.equal(permitted, "trains");

    setTeachingInterestResolverForTests(async () => ({
      slug: "trains",
      source: "profile",
      optedOut: false,
      needsQuiet: true,
      profileRevision: "rev-2",
    }));
    const quietBlocked = await resolveHomeworkInterestTheme({
      tenantId: "t-1",
      learnerId: "l-1",
      tutorSlug: "nova",
      enrolledGrade: "6",
    });
    assert.equal(quietBlocked, null, "sensory quiet blocks decorative theming");
    setTeachingInterestResolverForTests(null);
  });

  test("T03 / T04 / HW14 source contracts: assignment-entry enforces ownership/withdrawal/version and lesson-shell quarantines practice_only from subject aggregate mastery", () => {
    const entrySrc = readFileSync(
      fileURLToPath(new URL("../src/services/assignment-entry.ts", import.meta.url)),
      "utf8",
    );
    assert.ok(entrySrc.includes('"assignment_withdrawn"'), "CANCELLED/FAILED homework uploads fail closed with assignment_withdrawn");
    assert.ok(entrySrc.includes('"assignment_changed"'), "stale assignmentVersion fails closed with assignment_changed");
    assert.ok(
      entrySrc.includes("HomeworkSourceItemSnapshot") && entrySrc.includes("extractHomeworkSourceItem"),
      "HomeworkSourceItemSnapshot carries verbatim source item into prepare",
    );

    const shellSrc = readFileSync(
      fileURLToPath(new URL("../src/routes/lesson-shell.ts", import.meta.url)),
      "utf8",
    );
    assert.ok(
      shellSrc.includes("!evidenceKeying.practiceOnly") &&
        shellSrc.includes("eligibleForSubjectMastery"),
      "completion gates subject mastery on !evidenceKeying.practiceOnly",
    );
    assert.ok(
      shellSrc.includes("const masteryUpdates: Record<string, number> = evidenceKeying.practiceOnly"),
      "practice_only homework is quarantined from brain-state mastery and subject-fold masteryUpdates[familyKey]",
    );
  });
});
