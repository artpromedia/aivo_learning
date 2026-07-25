import { describe, it, expect } from "vitest";
import { humanJoin, narrateStage, twoBrainDescription, textAlternative } from "./narration";
import { buildStoryboard } from "./storyboard";
import { buildProvenance, evidence } from "./provenance";
import type { Decision, VisualSignature } from "./types";

const sig: VisualSignature = { primaryHue: 200, accentHues: [320], pulseMs: 1500 };
const decisions: Decision[] = [
  {
    id: "support_read_aloud",
    category: "accessibility",
    title: "Read-aloud support",
    summary: "Audio support reduces reading load.",
    whatChanges: ["Offer read-aloud"],
    provenance: buildProvenance([evidence("parent_report"), evidence("iep_document")]),
  },
];

describe("brain-clone narration (prompt §13)", () => {
  it("humanJoin renders natural lists", () => {
    expect(humanJoin(["a"])).toBe("a");
    expect(humanJoin(["a", "b"])).toBe("a and b");
    expect(humanJoin(["a", "b", "c"])).toBe("a, b, and c");
  });

  it("the two-brain description names both brains and the left-to-right direction", () => {
    const d = twoBrainDescription("Mia");
    expect(d).toMatch(/AIVO Main Brain/);
    expect(d).toMatch(/Mia's Learning Brain/);
    expect(d).toMatch(/left/i);
    expect(d).toMatch(/right/i);
    expect(d).toMatch(/left to right/i);
    expect(d).toMatch(/not a copy of a biological brain/i);
  });

  it("a reached replay stage reads in the past tense with its sources", () => {
    const sb = buildStoryboard({ learnerFirstName: "Mia", mode: "replay", decisions, visualSignature: sig });
    const supports = sb.stages.find((s) => s.id === "adding_supports")!;
    const line = narrateStage(supports, "Mia", "replay");
    expect(line).toMatch(/^Step 4 of 7\. Adding learning supports\./);
    expect(line).toMatch(/have been added/);
    expect(line).toMatch(/the parent assessment/);
  });

  it("a not-yet-reached live stage reads 'Not started yet'", () => {
    const sb = buildStoryboard({
      learnerFirstName: "Mia",
      mode: "live",
      decisions,
      visualSignature: sig,
      live: { status: "gathering_input" as never, failed: false, activeStageId: "gathering_input" },
    });
    const tutors = sb.stages.find((s) => s.id === "calibrating_tutors")!;
    expect(narrateStage(tutors, "Mia", "live")).toMatch(/Not started yet/);
  });

  it("the full text alternative covers every step and each decision's source", () => {
    const sb = buildStoryboard({ learnerFirstName: "Mia", mode: "replay", decisions, visualSignature: sig });
    const text = textAlternative({ learnerFirstName: "Mia", mode: "replay", stages: sb.stages });
    expect(text).toMatch(/Step 1 of 7/);
    expect(text).toMatch(/Step 7 of 7/);
    expect(text).toMatch(/Read-aloud support/);
    expect(text).toMatch(/From parent assessment/);
  });
});
