import { describe, it, expect } from "vitest";
import { buildStoryboard, modeForStatus, storyboardTruthProblems, STATUS_TO_STAGE } from "./storyboard";
import { buildProvenance, evidence } from "./provenance";
import type { Decision, VisualSignature } from "./types";

const sig: VisualSignature = { primaryHue: 210, accentHues: [330, 50], pulseMs: 1400 };

const decisions: Decision[] = [
  {
    id: "strength_reading",
    category: "strengths",
    title: "Reading comprehension strength",
    summary: "Sam understands stories well when they are read aloud.",
    whatChanges: ["Start reading at a confident level"],
    provenance: buildProvenance([evidence("learner_baseline"), evidence("parent_report")]),
  },
  {
    id: "support_read_aloud",
    category: "accessibility",
    title: "Read-aloud support added",
    summary: "Audio support reduces reading load.",
    whatChanges: ["Offer read-aloud", "Preserve grade-level targets"],
    provenance: buildProvenance([evidence("parent_report", "requested read-aloud"), evidence("learner_baseline", "stronger with audio")]),
  },
  {
    id: "tutor_pacing",
    category: "tutor_strategies",
    title: "Shorter lesson segments",
    summary: "Tutors will use shorter segments.",
    whatChanges: ["Break lessons into shorter segments"],
    provenance: buildProvenance([evidence("system_inference")]),
  },
];

describe("brain-clone storyboard truthfulness (prompt §6, §7)", () => {
  it("never exposes a model-computation percentage", () => {
    const sb = buildStoryboard({ learnerFirstName: "Sam", mode: "replay", decisions, visualSignature: sig });
    expect(sb.isModelComputationPercent).toBe(false);
    expect(storyboardTruthProblems(sb)).toEqual([]);
    // Progress is only stage-count based.
    expect(sb.completedStageCount).toBe(sb.totalStages);
    expect(sb.totalStages).toBe(7);
  });

  it("replay mode reaches every stage and groups decisions by category", () => {
    const sb = buildStoryboard({ learnerFirstName: "Sam", mode: "replay", decisions, visualSignature: sig });
    expect(sb.mode).toBe("replay");
    expect(sb.stages.every((s) => s.reached)).toBe(true);
    const strengths = sb.stages.find((s) => s.id === "finding_strengths")!;
    expect(strengths.decisions.map((d) => d.id)).toContain("strength_reading");
    expect(strengths.regionsIlluminated).toContain("strengths");
    const supports = sb.stages.find((s) => s.id === "adding_supports")!;
    expect(supports.decisions.map((d) => d.id)).toContain("support_read_aloud");
  });

  it("live mode advances only to the backend's current stage and marks it indeterminate", () => {
    const sb = buildStoryboard({
      learnerFirstName: "Sam",
      mode: "live",
      decisions,
      visualSignature: sig,
      live: { status: "selecting_supports", failed: false },
    });
    const supports = sb.stages.find((s) => s.id === "adding_supports")!; // index 4
    const tutors = sb.stages.find((s) => s.id === "calibrating_tutors")!; // index 5
    expect(supports.reached).toBe(true);
    expect(supports.indeterminate).toBe(true);
    expect(tutors.reached).toBe(false);
    // future-stage decisions are NOT illuminated yet
    expect(tutors.regionsIlluminated).toEqual([]);
    // completed = the 3 stages strictly before the active one
    expect(sb.completedStageCount).toBe(3);
    expect(sb.completedStageCount).toBeLessThan(sb.totalStages);
  });

  it("a failed live job does not display success", () => {
    const sb = buildStoryboard({
      learnerFirstName: "Sam",
      mode: "live",
      decisions,
      visualSignature: sig,
      live: { status: "generating_profile", failed: true, failureCode: "GEN_TIMEOUT" },
    });
    expect(sb.live?.failed).toBe(true);
    expect(sb.completedStageCount).toBeLessThan(sb.totalStages);
    // review/approval stage must not be reached on failure
    expect(sb.stages.find((s) => s.id === "review_approval")!.reached).toBe(false);
  });

  it("chooses replay when a profile revision already exists, live while building", () => {
    expect(modeForStatus("approved", false)).toBe("replay");
    expect(modeForStatus("review_required", false)).toBe("replay");
    expect(modeForStatus("generating_profile", false)).toBe("live");
    expect(modeForStatus("queued", true)).toBe("live");
    expect(STATUS_TO_STAGE.configuring_tutors).toBe("calibrating_tutors");
  });

  it("refuses to assemble dishonest provenance", () => {
    const dishonest: Decision = {
      id: "bad",
      category: "accommodations",
      title: "Extended time",
      summary: "x",
      whatChanges: [],
      provenance: { sources: [evidence("system_inference")], confidence: "low", isInference: false, needsMoreEvidence: false },
    };
    expect(() =>
      buildStoryboard({ learnerFirstName: "Sam", mode: "replay", decisions: [dishonest], visualSignature: sig }),
    ).toThrow();
  });
});
