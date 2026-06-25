import { describe, it, expect } from "vitest";
import {
  chipFor,
  evidence,
  deriveConfidence,
  buildProvenance,
  inferenceIntegrityProblems,
  assertInferenceIntegrity,
  detectConflicts,
  lowerConfidence,
  summarizeContributors,
} from "./provenance";
import type { Decision } from "./types";

describe("brain-clone provenance + confidence (prompt §8, §9)", () => {
  it("maps each source to its correct chip; inference is labelled 'AIVO inference'", () => {
    expect(chipFor("teacher_report")).toBe("Reported by teacher");
    expect(chipFor("learner_baseline")).toBe("Observed during baseline");
    expect(chipFor("iep_document")).toBe("From IEP");
    expect(chipFor("system_inference")).toBe("AIVO inference");
  });

  it("derives confidence from the number of independent human/observed sources", () => {
    expect(deriveConfidence([evidence("parent_report"), evidence("learner_baseline")])).toBe("high");
    expect(deriveConfidence([evidence("parent_report")])).toBe("medium");
    expect(deriveConfidence([evidence("system_inference")])).toBe("needs_more_evidence");
    expect(deriveConfidence([])).toBe("needs_more_evidence");
  });

  it("flags a conclusion with no human evidence as an AIVO inference needing more evidence", () => {
    const p = buildProvenance([evidence("system_inference")]);
    expect(p.isInference).toBe(true);
    expect(p.needsMoreEvidence).toBe(true);
  });

  it("a conclusion with a human source is not an inference", () => {
    const p = buildProvenance([evidence("therapist_report", "AAC recommended")]);
    expect(p.isInference).toBe(false);
    expect(p.confidence).toBe("medium");
  });

  it("detects an inference masquerading as a human source", () => {
    const bad: Decision = {
      id: "d_bad",
      category: "accommodations",
      title: "Extended time added",
      summary: "x",
      provenance: { sources: [evidence("teacher_report")], confidence: "high", isInference: true, needsMoreEvidence: false },
      whatChanges: [],
    };
    expect(inferenceIntegrityProblems(bad).length).toBeGreaterThan(0);
    expect(() => assertInferenceIntegrity(bad)).toThrow();
  });

  it("detects an inference-only conclusion that forgot to mark itself as an inference", () => {
    const bad: Decision = {
      id: "d_bad2",
      category: "accommodations",
      title: "Extended time added",
      summary: "x",
      provenance: { sources: [evidence("system_inference")], confidence: "low", isInference: false, needsMoreEvidence: false },
      whatChanges: [],
    };
    expect(inferenceIntegrityProblems(bad).join(" ")).toMatch(/not marked as an inference/);
  });

  it("a well-formed decision passes the integrity guard", () => {
    const good: Decision = {
      id: "d_ok",
      category: "accessibility",
      title: "Read-aloud support added",
      summary: "Audio support improves comprehension.",
      provenance: buildProvenance([evidence("parent_report"), evidence("learner_baseline", "stronger with audio")]),
      whatChanges: ["Offer read-aloud", "Preserve grade-level targets"],
    };
    expect(inferenceIntegrityProblems(good)).toEqual([]);
  });

  it("records disagreements as conflicts and chooses the safer option (prompt §9)", () => {
    const conflicts = detectConflicts(
      [
        {
          category: "attention_pacing",
          area: "attention endurance",
          optimistic: evidence("parent_report", "sustained attention"),
          cautious: evidence("learner_baseline", "short endurance"),
        },
      ],
      "Mia",
    );
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0].resolution).toBe("safer_option");
    expect(conflicts[0].parentCopy).toMatch(/more supportive option/i);
    expect(conflicts[0].parentCopy).toMatch(/Mia/);
  });

  it("lowers confidence one notch for unresolved conflicts", () => {
    expect(lowerConfidence("high")).toBe("medium");
    expect(lowerConfidence("medium")).toBe("low");
    expect(lowerConfidence("low")).toBe("needs_more_evidence");
  });

  it("summarizes only authorized human contributors; inferences are not contributors", () => {
    const decisions: Decision[] = [
      { id: "1", category: "strengths", title: "t", summary: "s", whatChanges: [], provenance: buildProvenance([evidence("parent_report"), evidence("learner_baseline")]) },
      { id: "2", category: "tutor_strategies", title: "t", summary: "s", whatChanges: [], provenance: buildProvenance([evidence("system_inference")]) },
    ];
    const summary = summarizeContributors(decisions);
    expect(summary.usedCount).toBe(2); // parent + baseline
    expect(summary.used).not.toContain("AIVO inference");
  });
});
