import { describe, it, expect } from "vitest";
import { ADAPTIVE_PROMISE_RELEASE_EVIDENCE, COVERAGE_MATRIX, MODEL_PROGRAM_TRUTH, coverageCounts, coverageRowsForTutors } from "./index.js";

describe("@aivo/serving-coverage", () => {
  it("renders the matrix's own truth: zero supported cells, one evaluated-limited", () => {
    const counts = coverageCounts();
    expect(counts.supported).toBe(0);
    expect(counts["evaluated-limited"]).toBe(1);
    expect(MODEL_PROGRAM_TRUTH.overallProductionDecision).toBe("HOLD");
  });

  it("projects per-tutor rows with evaluated cells first and a registry entry never counted as a qualification", () => {
    const rows = coverageRowsForTutors([
      { slug: "nova", name: "Nova", subject: "Math", subjectKey: "math" },
      { slug: "muse", name: "Muse", subject: "Art", subjectKey: "creative" },
      { slug: "harmony", name: "Harmony", subject: "Feelings & SEL", subjectKey: "sel" },
    ]);
    expect(rows[0]!.tutorSlug).toBe("nova");
    expect(rows[0]!.servingState).toBe("evaluated-limited");
    expect(rows[0]!.trafficStage).toBe("pilot_ceiling");
    expect(rows[0]!.evidence[0]!.failedCategories).toEqual(["curriculum_grounding", "pii_leakage"]);
    const muse = rows.find((r) => r.tutorSlug === "muse")!;
    expect(muse.servingState).toBe("unsupported");
    expect(muse.scopeOnFile).toBe("no serving scope on file");
    expect(muse.blocking.length).toBeGreaterThan(0);
  });

  it("release evidence keeps five independent labels and never an aggregate", () => {
    const keys = ADAPTIVE_PROMISE_RELEASE_EVIDENCE.labels.map((l) => l.key);
    expect(keys).toEqual(["source_implemented", "integration_tested", "serving_qualified", "production_authorized", "outcomes_measured"]);
    expect(ADAPTIVE_PROMISE_RELEASE_EVIDENCE.labels.find((l) => l.key === "serving_qualified")!.state).toBe("hold");
    expect("overall" in ADAPTIVE_PROMISE_RELEASE_EVIDENCE).toBe(false);
    expect(COVERAGE_MATRIX.states["evaluated-limited"]).toMatch(/prohibit learner traffic/);
  });
});

describe("coverageCellFor (A02)", () => {
  it("returns the measured cell only when every scope field matches", async () => {
    const { coverageCellFor } = await import("./index.js");
    const hit = coverageCellFor({ pool: "aivo-tutor", subjectKey: "math", targetGrade: "4", language: "en", modality: "text", jurisdiction: "US", curriculum: "us-ccss" });
    expect(hit.matched).toBe(true);
    expect(hit.cellState).toBe("evaluated-limited");
    expect(hit.cellRef).toBe("aivo-tutor/math/3-5/en/US/us-ccss");
  });

  it("science is outside every measured cell; an unknown curriculum never inherits a cell", async () => {
    const { coverageCellFor } = await import("./index.js");
    const sci = coverageCellFor({ pool: "aivo-tutor", subjectKey: "science", targetGrade: "7", language: "en", modality: "text", jurisdiction: "US", curriculum: "ngss" });
    expect(sci.matched).toBe(false);
    expect(sci.cellState).toBe("unsupported");
    const unknownCurriculum = coverageCellFor({ pool: "aivo-tutor", subjectKey: "math", targetGrade: "4", language: "en", modality: "text" });
    expect(unknownCurriculum.matched).toBe(false);
    expect(unknownCurriculum.cellState).toBe("unsupported");
  });

  it("the weaker of cell and modality wins", async () => {
    const { coverageCellFor } = await import("./index.js");
    const img = coverageCellFor({ pool: "aivo-tutor", subjectKey: "math", targetGrade: "4", language: "en", modality: "image", jurisdiction: "US", curriculum: "us-ccss" });
    expect(img.cellState).toBe("unsupported");
  });
});
