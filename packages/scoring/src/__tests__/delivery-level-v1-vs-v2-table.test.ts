/**
 * WS1.1 — Table-driven comparison of delivery-policy/1 vs delivery-policy/2
 * across enrolled grades K..12 × ability grades K..12 (169 cells).
 *
 * Uses the canonical authored ladder (b = (grade - 4) * 0.55) to assert that:
 *   1. projectOperationalBandV2 places every (enrolled, ability) pair at
 *      exact ability clamped to [K, enrolled], including enrolled=7, ability=4 -> 4.
 *   2. projectOperationalBand (v1) miscalibrates this same table (e.g.,
 *      enrolled=7, ability=4 -> 6) and records the concrete failure evidence.
 */
import { describe, expect, it } from "vitest";
import {
  BASELINE_CORE_V2_GRADE_LADDER,
  GRADE_BANDS,
  gradeBandIndex,
  projectOperationalBand,
  projectOperationalBandV2,
  type GradeBand,
} from "../delivery-level.js";

function thetaForAbilityGrade(ability: GradeBand): number {
  const idx = gradeBandIndex(ability);
  return (idx - BASELINE_CORE_V2_GRADE_LADDER.anchorGrade) * BASELINE_CORE_V2_GRADE_LADDER.logitsPerGrade;
}

function expectedClampedBand(enrolled: GradeBand, ability: GradeBand): GradeBand {
  const enrolledIdx = gradeBandIndex(enrolled);
  const abilityIdx = gradeBandIndex(ability);
  const clamped = Math.max(0, Math.min(enrolledIdx, abilityIdx));
  return GRADE_BANDS[clamped] as GradeBand;
}

describe("WS1.1: delivery-policy/2 vs delivery-policy/1 across K..12 × K..12", () => {
  const table: Array<{
    enrolled: GradeBand;
    ability: GradeBand;
    theta: number;
    expected: GradeBand;
  }> = [];

  for (const enrolled of GRADE_BANDS) {
    for (const ability of GRADE_BANDS) {
      table.push({
        enrolled,
        ability,
        theta: thetaForAbilityGrade(ability),
        expected: expectedClampedBand(enrolled, ability),
      });
    }
  }

  it("places every enrolled(K..12) × ability(K..12) cell accurately under v2", () => {
    expect(table).toHaveLength(169);

    for (const row of table) {
      const projection = projectOperationalBandV2(
        row.theta,
        row.enrolled,
        BASELINE_CORE_V2_GRADE_LADDER,
      );
      expect(
        projection.band,
        `v2 failed for enrolled=${row.enrolled}, ability=${row.ability}, theta=${row.theta.toFixed(2)}`,
      ).toBe(row.expected);
      expect(projection.policyVersion).toBe("delivery-policy/2");
    }
  });

  it("places the canonical red-team persona (enrolled=7, ability=4) at grade 4 under v2", () => {
    const thetaGrade4 = thetaForAbilityGrade("4");
    expect(thetaGrade4).toBeCloseTo(0, 6);

    const v2 = projectOperationalBandV2(thetaGrade4, "7", BASELINE_CORE_V2_GRADE_LADDER);
    expect(v2.band).toBe("4");
    expect(v2.policyVersion).toBe("delivery-policy/2");
  });

  it("demonstrates v1 failing the K..12 × K..12 table (evidence of miscalibration)", () => {
    const v1Mismatches: Array<{
      enrolled: GradeBand;
      ability: GradeBand;
      theta: number;
      expected: GradeBand;
      v1Actual: GradeBand;
    }> = [];

    for (const row of table) {
      const v1 = projectOperationalBand(row.theta, row.enrolled);
      if (v1.band !== row.expected) {
        v1Mismatches.push({
          enrolled: row.enrolled,
          ability: row.ability,
          theta: Number(row.theta.toFixed(2)),
          expected: row.expected,
          v1Actual: v1.band,
        });
      }
    }

    // Confirm the specific red-team finding: enrolled=7, ability=4 (theta=0)
    // is erroneously placed at grade 6 by v1 instead of grade 4.
    const personaMismatch = v1Mismatches.find(
      (m) => m.enrolled === "7" && m.ability === "4",
    );
    expect(personaMismatch).toBeDefined();
    expect(personaMismatch?.expected).toBe("4");
    expect(personaMismatch?.v1Actual).toBe("6");

    // v1 fails a substantial share of the K-12 × K-12 matrix because it
    // interprets the absolute ladder θ as an enrolled-relative offset and caps
    // drops at 3 bands.
    expect(v1Mismatches.length).toBeGreaterThan(50);

    // Log a compact summary as reproducible test output evidence.
    // eslint-disable-next-line no-console
    console.info(
      `[WS1.1 evidence] v2 mismatches: 0/${table.length}; v1 mismatches: ${v1Mismatches.length}/${table.length} (e.g. enrolled=7, ability=4 -> v1=${personaMismatch?.v1Actual}, v2=4)`,
    );
  });
});
