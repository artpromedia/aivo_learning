/**
 * Honest-label invariants for the family learning-profile view (hard product
 * rules):
 *   1. band calibration NEVER prints as an exact grade — band label only,
 *      exactGradeEquivalent ignored;
 *   2. absent sourceMode ⇒ NO chip at all;
 *   3. "reviewed_bank" is neutral copy; AI-personalized only for explicit
 *      llm_personalized modes.
 */
import { describe, it, expect } from "vitest";
import {
  guardianStatusKey,
  placementLevelDisplay,
  professionalStatusKey,
  sourceChipFor,
  subjectLeaf,
} from "./learning-profile-model";

describe("placementLevelDisplay — band is never an exact grade", () => {
  it("renders the band label for band calibration", () => {
    expect(
      placementLevelDisplay({
        calibration: "band",
        bandLabel: "3-5",
        exactGradeEquivalent: null,
        currentIndependentLevel: "4",
      }),
    ).toEqual({ kind: "band", label: "3-5" });
  });

  it("NEVER falls back to an exact grade for a band placement", () => {
    // Defensive case: even if a buggy server sent an exactGradeEquivalent on
    // a band row, the display must not print it.
    const display = placementLevelDisplay({
      calibration: "band",
      bandLabel: "3-5",
      exactGradeEquivalent: "4.2",
      currentIndependentLevel: "4",
    });
    expect(display).toEqual({ kind: "band", label: "3-5" });
  });

  it("a band without a label is unknown — not a guessed grade", () => {
    expect(
      placementLevelDisplay({
        calibration: "band",
        bandLabel: null,
        exactGradeEquivalent: "4.2",
        currentIndependentLevel: "4",
      }),
    ).toEqual({ kind: "unknown" });
  });

  it("point calibration shows the exact grade equivalent", () => {
    expect(
      placementLevelDisplay({
        calibration: "point",
        bandLabel: null,
        exactGradeEquivalent: "4.2",
        currentIndependentLevel: "4",
      }),
    ).toEqual({ kind: "point", label: "4.2" });
  });

  it("point calibration without an equivalent falls back to the independent level, then unknown", () => {
    expect(
      placementLevelDisplay({
        calibration: "point",
        bandLabel: null,
        exactGradeEquivalent: null,
        currentIndependentLevel: "4",
      }),
    ).toEqual({ kind: "point", label: "4" });
    expect(
      placementLevelDisplay({
        calibration: "point",
        bandLabel: null,
        exactGradeEquivalent: null,
        currentIndependentLevel: null,
      }),
    ).toEqual({ kind: "unknown" });
  });
});

describe("sourceChipFor — chip only with an explicit sourceMode", () => {
  it("renders NO chip when sourceMode is absent (the family-view default)", () => {
    expect(sourceChipFor(undefined)).toBeNull();
    expect(sourceChipFor(null)).toBeNull();
    expect(sourceChipFor("")).toBeNull();
  });

  it("labels reviewed_bank neutrally", () => {
    expect(sourceChipFor("reviewed_bank")).toEqual({ kind: "reviewed_bank" });
    expect(sourceChipFor("reviewed_bank_fallback")).toEqual({ kind: "reviewed_bank" });
  });

  it("labels AI-personalized ONLY for explicit llm_personalized modes", () => {
    expect(sourceChipFor("llm_personalized")).toEqual({ kind: "ai_personalized" });
    expect(sourceChipFor("llm_personalized_uncalibrated_held")).toEqual({
      kind: "ai_personalized",
    });
  });

  it("keeps unknown modes neutral — never an AI claim", () => {
    expect(sourceChipFor("observational")).toEqual({ kind: "other", label: "observational" });
    expect(sourceChipFor("some_future_mode")).toEqual({
      kind: "other",
      label: "some future mode",
    });
  });
});

describe("status leaves", () => {
  it("maps guardian statuses to their leaves (unknown → pending)", () => {
    expect(guardianStatusKey("acknowledged")).toBe("acknowledged");
    expect(guardianStatusKey("changes_requested")).toBe("changesRequested");
    expect(guardianStatusKey("pending")).toBe("pending");
    expect(guardianStatusKey("whatever")).toBe("pending");
  });

  it("maps professional statuses to their leaves (unknown/null → notRequired)", () => {
    expect(professionalStatusKey("pending")).toBe("pending");
    expect(professionalStatusKey("approved")).toBe("approved");
    expect(professionalStatusKey("rejected")).toBe("rejected");
    expect(professionalStatusKey("superseded")).toBe("superseded");
    expect(professionalStatusKey("not_required")).toBe("notRequired");
    expect(professionalStatusKey(null)).toBe("notRequired");
  });
});

describe("subjectLeaf", () => {
  it("maps known subjects and leaves unknown ones to the humanized fallback", () => {
    expect(subjectLeaf("math")).toBe("math");
    expect(subjectLeaf("social_studies")).toBe("socialStudies");
    expect(subjectLeaf("finnish_folklore")).toBeNull();
  });
});
