/**
 * Evidence sufficiency (implementation contract §4): one evaluator, the
 * `not_assessed` spelling, and no cut-off of its own — the item floor and
 * SE ceiling are the engine's constants (twin-tested below).
 */
import { SE_STOP, SUBJECT_THETA_MIN_ITEMS } from "@aivo/adaptive-baseline";
import { EVIDENCE_SUFFICIENCY_LEVELS } from "@aivo/aivo-intelligence-contracts";
import { describe, expect, it } from "vitest";

import {
  BASELINE_EVIDENCE_MAX_AGE_DAYS,
  EVIDENCE_SUFFICIENCY_VERSION,
  SUFFICIENCY_MAX_STANDARD_ERROR,
  SUFFICIENCY_MIN_INDEPENDENT_ITEMS,
  assessEvidenceSufficiency,
  type SufficiencyEvidence,
} from "../evidence-sufficiency.js";

/** Evidence that is sufficient on every axis; each row below breaks one. */
const GOOD: SufficiencyEvidence = {
  basis: "estimated",
  independentCount: 8,
  standardError: 0.45,
  floorBound: false,
  ceilingBound: false,
  converged: true,
  distinctSkills: 3,
};

describe("constants are the engine's own (twin)", () => {
  it("the item floor mirrors SUBJECT_THETA_MIN_ITEMS and the SE ceiling mirrors SE_STOP", () => {
    expect(SUFFICIENCY_MIN_INDEPENDENT_ITEMS).toBe(SUBJECT_THETA_MIN_ITEMS);
    expect(SUFFICIENCY_MAX_STANDARD_ERROR).toBe(SE_STOP);
    expect([SUFFICIENCY_MIN_INDEPENDENT_ITEMS, SUFFICIENCY_MAX_STANDARD_ERROR]).toEqual([4, 0.5]);
  });

  it("the staleness window is the moved re-baseline window (90 days)", () => {
    expect(BASELINE_EVIDENCE_MAX_AGE_DAYS).toBe(90);
  });
});

describe("assessEvidenceSufficiency — truth table", () => {
  const rows: Array<[string, Partial<SufficiencyEvidence>, string, string[]]> = [
    ["everything holds", {}, "sufficient", []],
    ["n = 0", { independentCount: 0 }, "not_assessed", ["no_independent_evidence"]],
    ["prior only", { basis: "prior_only", independentCount: 0, standardError: null }, "not_assessed", ["no_independent_evidence"]],
    ["n = 3 (below 4)", { basis: "insufficient", independentCount: 3, standardError: null }, "insufficient", ["below_min_items"]],
    ["n = 3 even if estimated", { independentCount: 3 }, "insufficient", ["below_min_items"]],
    ["n = 4 is enough items", { independentCount: 4 }, "sufficient", []],
    ["SE exactly 0.5", { standardError: 0.5 }, "sufficient", []],
    ["SE 0.8 (placement_stable stop)", { standardError: 0.8 }, "provisional", ["se_above_stop"]],
    ["SE unknown", { standardError: null }, "provisional", ["no_standard_error"]],
    ["SE non-finite", { standardError: Number.POSITIVE_INFINITY }, "provisional", ["no_standard_error"]],
    ["floor bound", { floorBound: true }, "provisional", ["floor_bound"]],
    ["ceiling bound", { ceilingBound: true }, "provisional", ["ceiling_bound"]],
    ["not converged", { converged: false }, "provisional", ["not_converged"]],
    ["one distinct skill", { distinctSkills: 1 }, "provisional", ["few_distinct_skills"]],
    [
      "every provisional reason is listed",
      { standardError: 0.9, floorBound: true, converged: false, distinctSkills: 1 },
      "provisional",
      ["se_above_stop", "floor_bound", "not_converged", "few_distinct_skills"],
    ],
    ["insufficient wins over provisional facts", { independentCount: 2, standardError: 2, converged: false }, "insufficient", ["below_min_items"]],
  ];
  for (const [name, patch, level, reasons] of rows) {
    it(`${name} → ${level}`, () => {
      const r = assessEvidenceSufficiency({ ...GOOD, ...patch });
      expect(r).toEqual({ level, reasons, version: EVIDENCE_SUFFICIENCY_VERSION });
    });
  }

  it("only ever emits the contract's levels (not_assessed spelling, never 'unmeasured')", () => {
    const seen = new Set(rows.map(([, patch]) => assessEvidenceSufficiency({ ...GOOD, ...patch }).level));
    expect([...seen].sort()).toEqual([...EVIDENCE_SUFFICIENCY_LEVELS].sort());
  });

  it("is versioned evidence-sufficiency/1", () => {
    expect(EVIDENCE_SUFFICIENCY_VERSION).toBe("evidence-sufficiency/1");
  });
});
