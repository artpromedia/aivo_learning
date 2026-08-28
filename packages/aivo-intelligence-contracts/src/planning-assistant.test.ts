import { describe, expect, it } from "vitest";

import {
  PARENT_PLANNING_ACTION_KINDS,
  PLANNING_ACTION_KINDS_BY_WORKFLOW,
  PLANNING_ASSISTANT_OPEN_STATUSES,
  PLANNING_ASSISTANT_PROHIBITED_OPERATIONS,
  PLANNING_ASSISTANT_SESSION_STATUSES,
  PLANNING_ASSISTANT_TOOL_CLASSES,
  PLANNING_ASSISTANT_TURN_KINDS,
  PLANNING_WORKFLOWS,
  TEACHER_PLANNING_ACTION_KINDS,
  isPlanningSessionOpen,
  isPlanningWorkflow,
  planningActionKindsFor,
} from "./planning-assistant.js";
import { TUTOR_AGENT_ACTION_KINDS } from "./tutor-agent.js";

describe("planning-assistant vocabulary", () => {
  it("has exactly two strictly separated workflows", () => {
    expect(PLANNING_WORKFLOWS).toEqual([
      "teacher_syllabus",
      "parent_holiday_learning",
    ]);
    expect(isPlanningWorkflow("teacher_syllabus")).toBe(true);
    expect(isPlanningWorkflow("tutor_chat")).toBe(false);
  });

  it("teacher and parent action vocabularies are closed and disjoint from tutor actions (except say)", () => {
    expect(TEACHER_PLANNING_ACTION_KINDS).toHaveLength(10);
    expect(PARENT_PLANNING_ACTION_KINDS).toHaveLength(9);
    // Adult planning must not reuse the learner tutor vocabulary —
    // remediate/advance/etc. are meaningless (and dangerous) for adults.
    for (const kind of TUTOR_AGENT_ACTION_KINDS) {
      if (kind === "say") continue;
      expect(TEACHER_PLANNING_ACTION_KINDS).not.toContain(kind);
      expect(PARENT_PLANNING_ACTION_KINDS).not.toContain(kind);
    }
  });

  it("workflow → action-kinds map covers both workflows exactly", () => {
    expect(Object.keys(PLANNING_ACTION_KINDS_BY_WORKFLOW).sort()).toEqual([
      "parent_holiday_learning",
      "teacher_syllabus",
    ]);
    expect(planningActionKindsFor("teacher_syllabus")).toBe(
      TEACHER_PLANNING_ACTION_KINDS,
    );
    expect(planningActionKindsFor("parent_holiday_learning")).toBe(
      PARENT_PLANNING_ACTION_KINDS,
    );
  });

  it("session status vocabulary is closed; open statuses are a strict subset", () => {
    expect(PLANNING_ASSISTANT_SESSION_STATUSES).toHaveLength(16);
    for (const s of PLANNING_ASSISTANT_OPEN_STATUSES) {
      expect(PLANNING_ASSISTANT_SESSION_STATUSES).toContain(s);
    }
    expect(isPlanningSessionOpen("NEEDS_INPUT")).toBe(true);
    expect(isPlanningSessionOpen("APPLIED")).toBe(false);
    expect(isPlanningSessionOpen("CANCELLED")).toBe(false);
    expect(isPlanningSessionOpen("FAILED")).toBe(false);
  });

  it("turn kinds and tool classes are closed", () => {
    expect(PLANNING_ASSISTANT_TURN_KINDS).toEqual([
      "action",
      "tool_request",
      "fallback",
    ]);
    expect(PLANNING_ASSISTANT_TOOL_CLASSES).toEqual([
      "read",
      "draft_write",
      "approval_required",
      "prohibited",
    ]);
  });

  it("prohibited operations pin the never-list (publish/approve/activate/complete/mastery/grade/diagnosis/IEP/LMS/tenant)", () => {
    const ops = PLANNING_ASSISTANT_PROHIBITED_OPERATIONS;
    for (const required of [
      "publish_curriculum",
      "approve_holiday_plan",
      "activate_holiday_plan",
      "mark_activity_complete",
      "change_mastery",
      "change_grade",
      "change_diagnosis",
      "change_iep",
      "change_schooling_mode",
      "set_education_context",
      "confirm_affiliation",
      "change_tenant",
      "write_to_lms",
      "submit_to_lms",
      "alter_due_assignment",
    ]) {
      expect(ops).toContain(required);
    }
  });
});
