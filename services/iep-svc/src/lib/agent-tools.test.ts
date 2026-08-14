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
