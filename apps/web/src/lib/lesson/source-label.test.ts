/**
 * Source-label truth conditions (mission 9e): generated vs authored_fallback
 * vs authored → exact label ids; "AI generated" NEVER for bank/authored
 * serves; learner surface shows the neutral line only for generated content.
 */
import { describe, it, expect } from "vitest";
import {
  isAiLabel,
  readContentProvenance,
  resolveSourceLabelId,
  showLearnerGeneratedLine,
} from "./source-label";

describe("resolveSourceLabelId", () => {
  it("maps each persisted serve mode to its exact label id", () => {
    expect(resolveSourceLabelId({ contentSource: "generated" })).toBe("aiGenerated");
    expect(resolveSourceLabelId({ contentSource: "generated_reviewed" })).toBe("aiGeneratedReviewed");
    expect(resolveSourceLabelId({ contentSource: "bank" })).toBe("reviewedBank");
    expect(resolveSourceLabelId({ contentSource: "reviewed_bank" })).toBe("reviewedBank");
    expect(resolveSourceLabelId({ contentSource: "reviewed_bank_fallback" })).toBe("reviewedBank");
    expect(resolveSourceLabelId({ contentSource: "authored" })).toBe("authored");
    expect(resolveSourceLabelId({ contentSource: "authored_fallback", fallbackReason: "model_unavailable" })).toBe(
      "authoredFallback",
    );
    expect(resolveSourceLabelId({ contentSource: "observational" })).toBe("observational");
    expect(resolveSourceLabelId({ contentSource: "paused" })).toBe("paused");
  });

  it("an authored serve carrying a generation-failure reason is labelled a fallback, never plain 'authored'", () => {
    expect(resolveSourceLabelId({ contentSource: "authored", fallbackReason: "generation_timeout" })).toBe(
      "authoredFallback",
    );
  });

  it("absent/unknown provenance renders NOTHING (null), never a guess", () => {
    expect(resolveSourceLabelId(null)).toBeNull();
    expect(resolveSourceLabelId(undefined)).toBeNull();
    expect(resolveSourceLabelId({})).toBeNull();
    expect(resolveSourceLabelId({ contentSource: "" })).toBeNull();
    expect(resolveSourceLabelId({ contentSource: "mystery_mode" })).toBeNull();
  });

  it("'AI generated' NEVER renders for bank or authored serves", () => {
    for (const contentSource of ["bank", "reviewed_bank", "reviewed_bank_fallback", "authored", "authored_fallback"]) {
      const id = resolveSourceLabelId({ contentSource });
      expect(id).not.toBeNull();
      expect(isAiLabel(id!)).toBe(false);
    }
    // ...even when generation metadata is present on the row (llm_preferred
    // fallback keeps generationMode but the SERVE was authored).
    const fallback = resolveSourceLabelId({
      contentSource: "authored_fallback",
      generationMode: "llm_preferred",
      fallbackReason: "safety_gate_failed",
    });
    expect(fallback).toBe("authoredFallback");
    expect(isAiLabel(fallback!)).toBe(false);
  });
});

describe("showLearnerGeneratedLine — 'Made for how you learn.'", () => {
  it("shows only for generated content", () => {
    expect(showLearnerGeneratedLine({ contentSource: "generated" })).toBe(true);
    expect(showLearnerGeneratedLine({ contentSource: "generated_reviewed" })).toBe(true);
  });
  it("never for bank/authored/fallback/absent", () => {
    for (const contentSource of ["bank", "reviewed_bank", "authored", "authored_fallback", "observational", "paused"]) {
      expect(showLearnerGeneratedLine({ contentSource }), contentSource).toBe(false);
    }
    expect(showLearnerGeneratedLine(null)).toBe(false);
  });
});

describe("readContentProvenance — tolerant, never inventing", () => {
  it("reads provenance keys when present", () => {
    expect(
      readContentProvenance({ contentSource: "authored_fallback", fallbackReason: "timeout", generationMode: "llm_preferred" }),
    ).toEqual({ contentSource: "authored_fallback", fallbackReason: "timeout", generationMode: "llm_preferred" });
  });
  it("returns null when contentSource is absent or malformed", () => {
    expect(readContentProvenance(null)).toBeNull();
    expect(readContentProvenance("generated")).toBeNull();
    expect(readContentProvenance({ mins: 12, stars: 3 })).toBeNull();
    expect(readContentProvenance({ contentSource: 42 })).toBeNull();
  });
});
