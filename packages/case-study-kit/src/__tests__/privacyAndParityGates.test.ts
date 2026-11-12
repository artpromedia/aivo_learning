import fs from "fs";
import path from "path";
import { assertPublicPayloadSafety, type PublicCaseStudyPayload } from "../types";

const PAYLOAD_FILE = path.resolve(__dirname, "../../data/public_case_study_payload.json");

describe("Aivo Investor Case Study — Privacy, k-Anonymity & Math Parity Gates", () => {
  let payload: PublicCaseStudyPayload;

  beforeAll(() => {
    const raw = fs.readFileSync(PAYLOAD_FILE, "utf-8");
    payload = JSON.parse(raw) as PublicCaseStudyPayload;
  });

  test("passes server-side assertPublicPayloadSafety validator", () => {
    expect(() => assertPublicPayloadSafety(payload)).not.toThrow();
  });

  test("reconciles exact N = 47 cohort and 27 + 14 + 6 macro channel split", () => {
    expect(payload.headline_metrics.total_learners).toBe(47);
    expect(payload.blended_learner_summaries).toHaveLength(47);

    const cardCounts = payload.pilot_footprint_summary_cards.map((c) => c.learners_count);
    expect(cardCounts).toEqual([27, 14, 6]);
    expect(cardCounts.reduce((a, b) => a + b, 0)).toBe(47);
  });

  test("enforces joint k >= 5 across every (developmental_band x learning_profile) cell", () => {
    const jointCells = new Map<string, number>();
    for (const lrn of payload.blended_learner_summaries) {
      const key = `${lrn.developmental_band}::${lrn.learning_profile}`;
      jointCells.set(key, (jointCells.get(key) ?? 0) + 1);
    }

    for (const [, count] of jointCells.entries()) {
      expect(count).toBeGreaterThanOrEqual(5);
    }
  });

  test("blocks count-matching attacks against {6, 14, 27} across all public filter marginals", () => {
    const forbidden = new Set([6, 14, 27]);
    const byProfile = new Map<string, number>();
    const byBand = new Map<string, number>();

    for (const lrn of payload.blended_learner_summaries) {
      byProfile.set(lrn.learning_profile, (byProfile.get(lrn.learning_profile) ?? 0) + 1);
      byBand.set(lrn.developmental_band, (byBand.get(lrn.developmental_band) ?? 0) + 1);
    }

    for (const count of [...byProfile.values(), ...byBand.values()]) {
      expect(forbidden.has(count)).toBe(false);
    }
  });

  test("strips all geographic, timezone, date, and latent channel identifiers", () => {
    const rawJson = JSON.stringify(payload.blended_learner_summaries);
    expect(rawJson).not.toMatch(/_latent_channel|country|timezone|qatar|rewired|utc|2026-W/i);

    for (const lrn of payload.blended_learner_summaries) {
      expect(lrn.learner_id).toMatch(/^LRN-[0-9A-F]{4}$/);
      expect(lrn.domain_before_after).toHaveLength(5);
      expect(lrn.milestone_checkpoints).toHaveLength(4);
    }
  });

  test("maintains strict Before/After arithmetic parity across learners and cohort rollups", () => {
    for (const lrn of payload.blended_learner_summaries) {
      const expectedGain = Number((lrn.after_mastery - lrn.before_mastery).toFixed(1));
      expect(lrn.net_mastery_gain).toBeCloseTo(expectedGain, 1);
      expect(lrn.after_scaffolding_gle).toBeGreaterThanOrEqual(lrn.before_scaffolding_gle);
      expect(lrn.after_completion_pct).toBeGreaterThan(lrn.before_completion_pct);

      for (const dom of lrn.domain_before_after) {
        expect(dom.net_gain).toBeCloseTo(
          Number((dom.after_mastery - dom.before_mastery).toFixed(1)),
          1
        );
      }
    }

    // Weighted channel mean lift must reconcile with overall N=47 headline mean lift
    const weightedLift =
      payload.pilot_footprint_summary_cards.reduce(
        (acc, c) => acc + c.learners_count * c.mean_mastery_lift_pts,
        0
      ) / 47;
    expect(
      Math.abs(weightedLift - payload.headline_metrics.mean_grade_mastery_lift_pts)
    ).toBeLessThanOrEqual(0.2);
  });

  test("rejects tampered payloads containing unwhitelisted fields or k < 5 cells", () => {
    const leakedClone = structuredClone(payload);
    (leakedClone.blended_learner_summaries[0] as unknown as Record<string, unknown>).country =
      "Qatar";
    expect(() => assertPublicPayloadSafety(leakedClone)).toThrow(/Unwhitelisted|Leaked/i);

    const smallCellClone = structuredClone(payload);
    smallCellClone.blended_learner_summaries[0].developmental_band = "Grade 3 Exact";
    expect(() => assertPublicPayloadSafety(smallCellClone)).toThrow(/k-Anonymity Violation/i);
  });
});
