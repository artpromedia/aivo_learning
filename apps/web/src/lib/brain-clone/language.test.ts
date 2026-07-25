import { describe, it, expect } from "vitest";
import {
  DISCLOSURE,
  checkCopy,
  assertTruthfulCopy,
  allStaticCopy,
  openingCopy,
  withName,
} from "./language";

describe("brain-clone language truthfulness (prompt §1)", () => {
  it("the entire static copy catalog is truthful and non-stigmatizing", () => {
    for (const text of allStaticCopy()) {
      const res = checkCopy(text);
      expect(res.ok, `violation in: "${text}" → ${JSON.stringify(res.violations)}`).toBe(true);
    }
  });

  it("the disclosure states it is not a medical or neurological model", () => {
    expect(DISCLOSURE).toMatch(/not a medical or neurological model/i);
    expect(checkCopy(DISCLOSURE).ok).toBe(true);
  });

  it("permits negated medical/biological mentions (explaining what AIVO is NOT)", () => {
    expect(checkCopy("This is not a copy of their biological brain.").ok).toBe(true);
    expect(checkCopy("AIVO does not perform a brain scan.").ok).toBe(true);
  });

  it("rejects biological-replication / cloning claims", () => {
    expect(checkCopy("We have cloned your child's brain.").ok).toBe(false);
    expect(checkCopy("AIVO now thinks exactly like your child.").ok).toBe(false);
  });

  it("rejects diagnosis and clinical-certainty language", () => {
    expect(checkCopy("AIVO has diagnosed your child.").ok).toBe(false);
    expect(checkCopy("This medically certain result is final.").ok).toBe(false);
  });

  it("rejects permanent / unchangeable framing", () => {
    expect(checkCopy("This model permanently defines your child.").ok).toBe(false);
  });

  it("rejects stigmatizing labels", () => {
    for (const bad of ["low functioning", "below normal", "deficient", "your child failed", "incapable"]) {
      expect(checkCopy(bad).ok, bad).toBe(false);
    }
  });

  it("rejects fabricated processing percentages (prompt §7)", () => {
    expect(checkCopy("Processing… 45%").ok).toBe(false);
    expect(checkCopy("Analyzing the brain 80% complete").ok).toBe(false);
    expect(checkCopy("87% computed").ok).toBe(false);
  });

  it("uses explanatory replay language vs present-tense live language (prompt §7)", () => {
    const replay = openingCopy("Sam", "replay");
    const live = openingCopy("Sam", "live");
    expect(replay.title).toMatch(/^How AIVO built/);
    expect(live.title).toMatch(/^Creating/); // doc 11: "Building {name}'s AIVO learning brain" → "Creating {label}"
    // Neither claims a percentage or ongoing computation in replay.
    expect(checkCopy(replay.title + " " + replay.body).ok).toBe(true);
    expect(replay.body).not.toMatch(/%/);
  });

  it("assertTruthfulCopy throws on a violation", () => {
    expect(() => assertTruthfulCopy("We cloned your child's brain")).toThrow();
    expect(() => assertTruthfulCopy(withName("{name}'s learning brain is ready", "Mia"))).not.toThrow();
  });
});
