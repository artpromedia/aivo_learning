/**
 * BC-P0 — copy-lint gates (design doc 11 §vocabulary, acceptance rows 5/7).
 *
 * Parent-facing Brain Clone copy must never say clone/copy/scan/extract/upload/replicate
 * (negated uses stay allowed so disclosures can state what AIVO does NOT do), and the whole
 * static catalog — stage meta, chip labels, narration framing — must stay clean.
 */

import { describe, it, expect } from "vitest";
import { checkCopy, allStaticCopy, COPY, helperSynthesis, learnerLabel, openingCopy } from "./language";
import { STAGE_META } from "./storyboard";
import { SOURCE_LABELS } from "./provenance";
import { twoBrainDescription } from "./narration";

describe("brain-clone copy lint (doc 11 banned vocabulary)", () => {
  it("rejects non-negated banned vocabulary in parent copy", () => {
    expect(checkCopy("AIVO copies & personalizes the foundation.").ok).toBe(false);
    expect(checkCopy("We clone the teaching brain for your child.").ok).toBe(false);
    expect(checkCopy("AIVO scans your child's results.").ok).toBe(false);
    expect(checkCopy("We extract insights from the assessment.").ok).toBe(false);
    expect(checkCopy("Your child's mind is uploaded to AIVO.").ok).toBe(false);
    expect(checkCopy("AIVO replicates the learning model.").ok).toBe(false);
  });

  it("allows negated mentions so disclosures can say what AIVO does NOT do", () => {
    expect(checkCopy("Nothing is copied from anyone.").ok).toBe(true);
    expect(checkCopy("This is an educational model—not a copy of their biological brain.").ok).toBe(true);
  });

  it('exempts "switch scanning" — a real access support name', () => {
    expect(checkCopy("Supports include read-aloud and switch scanning.").ok).toBe(true);
    expect(checkCopy("Switch-scanning access is preserved.").ok).toBe(true);
  });

  it("the full static catalog is clean under the extended lint", () => {
    for (const text of allStaticCopy()) {
      const res = checkCopy(text);
      expect(res.ok, `violation in: "${text}" → ${JSON.stringify(res.violations)}`).toBe(true);
    }
  });

  it("the stream caption and labels follow the copy law verbatim", () => {
    expect(COPY.streamCaption).toBe("synthesizes & personalizes →");
    expect(COPY.sourceBrainLabel).toBe("AIVO Main Brain");
    expect(learnerLabel("Amara")).toBe("Amara's Learning Brain");
  });

  it("the canonical helper says nothing is copied from anyone", () => {
    const helper = helperSynthesis("Amara");
    expect(helper).toMatch(/nothing is copied from anyone/);
    expect(checkCopy(helper).ok).toBe(true);
  });

  it("live title is 'Creating {label}', ready title is '{label} is ready to review'", () => {
    expect(openingCopy("Amara", "live").title).toBe("Creating Amara's Learning Brain");
    expect(openingCopy("Amara", "replay", { ready: true }).title).toBe(
      "Amara's Learning Brain is ready to review",
    );
  });

  it("every stage title and caption is clean", () => {
    for (const meta of Object.values(STAGE_META)) {
      expect(checkCopy(meta.title).ok, meta.title).toBe(true);
      expect(checkCopy(meta.caption.replace(/\{name\}/g, "Sam")).ok, meta.caption).toBe(true);
    }
  });

  it("every provenance chip label is clean and verbatim-stable", () => {
    for (const label of Object.values(SOURCE_LABELS)) {
      expect(checkCopy(label).ok, label).toBe(true);
    }
    expect(SOURCE_LABELS.system_inference).toBe("AIVO inference");
  });

  it("the two-brain narration is clean and names the Main Brain", () => {
    const d = twoBrainDescription("Amara");
    expect(checkCopy(d).ok, JSON.stringify(checkCopy(d).violations)).toBe(true);
    expect(d).toMatch(/AIVO Main Brain/);
  });
});
