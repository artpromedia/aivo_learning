import { describe, expect, it } from "vitest";
import {
  EXCERPT_MAX_LENGTH,
  mapAssessmentEvidenceRow,
  mapBrainStateRow,
  mapCaregiverObservationRow,
  mapCurriculumObjectiveRow,
  mapSurfaceSubmissionRow,
  mapTherapySessionRow,
  truncateExcerpt,
} from "./agent-tools.js";

const ID = "00000000-0000-4000-8000-0000000000a1";

describe("truncateExcerpt", () => {
  it("passes short text through unchanged", () => {
    expect(truncateExcerpt("short")).toBe("short");
  });

  it("trims surrounding whitespace", () => {
    expect(truncateExcerpt("  padded  ")).toBe("padded");
  });

  it("truncates to the cap with an ellipsis marker, never exceeding the cap", () => {
    const long = "x".repeat(EXCERPT_MAX_LENGTH + 50);
    const out = truncateExcerpt(long);
    expect(out.length).toBe(EXCERPT_MAX_LENGTH);
    expect(out.endsWith("…")).toBe(true);
  });

  it("honors a caller-supplied shorter cap", () => {
    const out = truncateExcerpt("a very long label that exceeds a short cap", 10);
    expect(out.length).toBe(10);
  });
});

describe("mapAssessmentEvidenceRow (read_assessments)", () => {
  it("produces a minimum-necessary evidence item — no raw jsonb value", () => {
    const item = mapAssessmentEvidenceRow({
      id: ID,
      constructId: "EF-01",
      domain: "attention",
      evidenceKind: "direct_observation",
      contributorRole: "teacher",
      scale: "1-5",
      unit: null,
      createdAt: new Date("2026-01-15T00:00:00Z"),
    });
    expect(item.id).toBe(ID);
    expect(item.kind).toBe("assessment_evidence");
    expect(item.label).toContain("EF-01");
    expect(item.content).toContain("teacher");
    expect(item.content.length).toBeLessThanOrEqual(EXCERPT_MAX_LENGTH);
    // No key named "value" (the raw scored payload) ever appears on the mapped shape.
    expect(item).not.toHaveProperty("value");
  });
});

describe("mapBrainStateRow (read_brain_profile)", () => {
  const base = {
    id: ID,
    version: 3,
    learningProfileRevisionId: "rev-1",
    learningProfileVersion: 2,
    updatedAt: new Date("2026-02-01T00:00:00Z"),
  };

  it("returns id/revision/updated_at metadata for an approved profile", () => {
    const item = mapBrainStateRow({ ...base, approvalStatus: "approved" });
    expect(item).not.toBeNull();
    expect(item!.id).toBe(ID);
    expect(item!.kind).toBe("brain_profile_revision");
    expect(item!.content).toContain("rev-1");
    expect(item!.content).toContain("profileVersion=2");
  });

  it("never surfaces a non-approved revision (pending_parent_review, amended, declined)", () => {
    expect(mapBrainStateRow({ ...base, approvalStatus: "pending_parent_review" })).toBeNull();
    expect(mapBrainStateRow({ ...base, approvalStatus: "amended" })).toBeNull();
    expect(mapBrainStateRow({ ...base, approvalStatus: "declined" })).toBeNull();
    expect(mapBrainStateRow({ ...base, approvalStatus: null })).toBeNull();
  });

  it("never includes the profile jsonb columns (mastery/iep/sensory) — only scalar identity fields", () => {
    const item = mapBrainStateRow({ ...base, approvalStatus: "approved" })!;
    const serialized = JSON.stringify(item);
    expect(serialized).not.toContain("masteryLevels");
    expect(serialized).not.toContain("iepProfile");
    expect(serialized).not.toContain("sensoryProfile");
  });
});

describe("mapCaregiverObservationRow (read_parent_input)", () => {
  it("maps to a parent_input evidence item with a bounded excerpt", () => {
    const item = mapCaregiverObservationRow({
      id: ID,
      category: "Sleep",
      mood: "tired",
      notes: "Rough night, up twice.",
      date: new Date("2026-03-01T00:00:00Z"),
    });
    expect(item.kind).toBe("parent_input");
    expect(item.label).toContain("Sleep");
    expect(item.content).toContain("Rough night");
    expect(item.content.length).toBeLessThanOrEqual(EXCERPT_MAX_LENGTH);
  });
});

describe("mapTherapySessionRow (read_team_observations)", () => {
  it("maps to a team_observation evidence item with a goal count, not raw goal ids", () => {
    const item = mapTherapySessionRow({
      id: ID,
      sessionDate: new Date("2026-03-02T00:00:00Z"),
      duration: "30min",
      notes: "Worked on turn-taking.",
      goalsAddressed: ["goal-1", "goal-2"],
    });
    expect(item.kind).toBe("team_observation");
    expect(item.content).toContain("goalsAddressed=2");
  });
});

describe("mapSurfaceSubmissionRow (read_classroom_evidence)", () => {
  it("maps a description-bearing submission", () => {
    const item = mapSurfaceSubmissionRow({ id: ID, surface: "math", description: "Solved 8/10 problems", correct: 1, createdAt: new Date("2026-03-03T00:00:00Z") });
    expect(item.kind).toBe("classroom_evidence");
    expect(item.content).toContain("Solved 8/10");
  });

  it("falls back to a correctness summary when description is empty", () => {
    const item = mapSurfaceSubmissionRow({ id: ID, surface: "scratchpad", description: "", correct: -1, createdAt: new Date("2026-03-03T00:00:00Z") });
    expect(item.content).toContain("n/a");
  });
});

describe("mapCurriculumObjectiveRow (read_curriculum_objectives)", () => {
  it("maps metadata only — objective text, requirement, cognitive level", () => {
    const item = mapCurriculumObjectiveRow({ id: ID, objectiveText: "Identify main idea in a short passage", requirement: "required", cognitiveLevel: "understand" });
    expect(item.kind).toBe("curriculum_objective");
    expect(item.content).toContain("requirement=required");
    expect(item.content).toContain("cognitiveLevel=understand");
  });
});

/* ------------------- F08: mode plans + audience filtering ------------------- */

import type { Database } from "@aivo/db";
import type { AgentMode, AgentToolName } from "@aivo/iep-contracts";
import { audienceAllows, buildAgentToolExecutor, MODE_TOOLS } from "./agent-tools.js";
import { TOOL_REGISTRY } from "../domain/agent/tools.js";

describe("MODE_TOOLS (F08) — drafting modes carry the implemented evidence readers", () => {
  const expectPlan = (mode: AgentMode, tools: AgentToolName[]) => {
    for (const tool of tools) {
      expect(MODE_TOOLS[mode], `${mode} should include ${tool}`).toContain(tool);
    }
  };

  it("goal_drafting reads assessments, classroom evidence, family input and curriculum objectives", () => {
    expectPlan("goal_drafting", ["read_assessments", "read_classroom_evidence", "read_parent_input", "read_curriculum_objectives", "read_goal_measurement_plans", "read_goal_observations"]);
  });

  it("iep_section_drafting reads assessments, family input, team observations, classroom evidence, curriculum objectives and the approved brain profile", () => {
    expectPlan("iep_section_drafting", ["read_assessments", "read_parent_input", "read_team_observations", "read_classroom_evidence", "read_curriculum_objectives", "read_brain_profile"]);
  });

  it("transition_planning reads curriculum objectives and family input", () => {
    expectPlan("transition_planning", ["read_curriculum_objectives", "read_parent_input"]);
  });

  it("amendment_drafting reads assessments and family input; progress_report_drafting reads team + classroom evidence", () => {
    expectPlan("amendment_drafting", ["read_assessments", "read_parent_input", "compare_iep_versions"]);
    expectPlan("progress_report_drafting", ["read_team_observations", "read_classroom_evidence"]);
  });

  it("parent_explanation and learner_summary include family input (an all-audience tool)", () => {
    expectPlan("parent_explanation", ["read_parent_input"]);
    expectPlan("learner_summary", ["read_parent_input", "read_curriculum_objectives"]);
  });

  it("every planned tool exists in the closed registry", () => {
    for (const plan of Object.values(MODE_TOOLS)) {
      for (const tool of plan) expect(TOOL_REGISTRY[tool]).toBeDefined();
    }
  });
});

describe("audienceAllows (F04 preserved under F08)", () => {
  it("filters STAFF-audience tools for a family caller and admits them for staff", () => {
    for (const tool of ["read_assessments", "read_brain_profile", "read_team_observations", "read_classroom_evidence"] as const) {
      expect(audienceAllows(TOOL_REGISTRY[tool], "parent_guardian", false)).toBe(false);
      expect(audienceAllows(TOOL_REGISTRY[tool], "eligible_student", false)).toBe(false);
      expect(audienceAllows(TOOL_REGISTRY[tool], "case_manager", true)).toBe(true);
    }
  });

  it("all-audience tools pass for every audience", () => {
    for (const audience of ["parent_guardian", "eligible_student", "case_manager"]) {
      expect(audienceAllows(TOOL_REGISTRY.read_parent_input, audience, audience === "case_manager")).toBe(true);
      expect(audienceAllows(TOOL_REGISTRY.read_active_iep_version, audience, false)).toBe(true);
    }
  });
});

describe("buildAgentToolExecutor.allowedTools — audience-filtered plans (no denied receipts for filtered tools)", () => {
  const dbStub = {} as unknown as Database;
  const scope = { tenantId: "t", districtId: "d", schoolId: "s", learnerId: "l", planId: "p" };

  it("a family caller's iep_section_drafting plan carries NO staff readers", () => {
    const familyExec = buildAgentToolExecutor(dbStub, scope, false);
    const plan = familyExec.allowedTools("iep_section_drafting", "parent_guardian");
    expect(plan).toContain("read_active_iep_version");
    expect(plan).toContain("read_parent_input");
    for (const tool of plan) {
      expect(TOOL_REGISTRY[tool].audiences, `${tool} must be all-audience for a family caller`).toBe("all");
    }
  });

  it("a staff caller's iep_section_drafting plan carries the full evidence-reader set", () => {
    const staffExec = buildAgentToolExecutor(dbStub, scope, true);
    const plan = staffExec.allowedTools("iep_section_drafting", "case_manager");
    for (const tool of ["read_assessments", "read_parent_input", "read_team_observations", "read_classroom_evidence", "read_curriculum_objectives", "read_brain_profile"]) {
      expect(plan).toContain(tool);
    }
  });

  it("an unknown mode still falls back to grounding against the active version", () => {
    const exec = buildAgentToolExecutor(dbStub, scope, false);
    expect(exec.allowedTools("pwn_drafting", "parent_guardian")).toContain("read_active_iep_version");
  });
});

import { mapAdaptiveProfileRow } from "./agent-tools.js";

describe("IEP-03 — canonical assessment findings and approved adaptive profile grounding", () => {
  it("enriches mapAssessmentEvidenceRow content with bounded finding + support level without exposing a raw value key", () => {
    const item = mapAssessmentEvidenceRow({
      id: ID,
      constructId: "COM-01",
      domain: "communication",
      evidenceKind: "informant_report",
      contributorRole: "parent",
      scale: null,
      unit: null,
      createdAt: new Date("2026-03-10T00:00:00Z"),
      value: ["AAC device", "Gestures"],
      independenceLevel: "reminders",
      setting: "home",
    });
    expect(item).not.toHaveProperty("value");
    expect(item.content).toContain("AAC device");
    expect(item.content).toContain("[reminders]");
    expect(item.content).toContain("in home");
    expect(item.content.length).toBeLessThanOrEqual(EXCERPT_MAX_LENGTH);
  });

  it("mapAdaptiveProfileRow surfaces only approved adaptive profile revisions", () => {
    const baseProfile = {
      id: ID,
      profileVersion: 4,
      enrolledGrade: "4",
      schoolingMode: "in_school",
      academicPlacements: { math: { instructionalLevel: "3" }, reading: { instructionalLevel: "2" } },
      accommodations: [{ key: "read_aloud", required: true }, { key: "optional_hint", required: false }],
      reviewedAt: new Date("2026-03-12T00:00:00Z"),
      createdAt: new Date("2026-03-11T00:00:00Z"),
    };
    expect(mapAdaptiveProfileRow({ ...baseProfile, reviewStatus: "pending_review" })).toBeNull();
    const approved = mapAdaptiveProfileRow({ ...baseProfile, reviewStatus: "approved" });
    expect(approved).not.toBeNull();
    expect(approved!.kind).toBe("brain_profile_revision");
    expect(approved!.content).toContain("math=3");
    expect(approved!.content).toContain("read_aloud");
    expect(approved!.content).not.toContain("optional_hint");
  });
});
