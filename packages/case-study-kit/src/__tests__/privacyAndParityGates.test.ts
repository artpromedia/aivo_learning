import fs from "fs";
import path from "path";
import { assertPublicPayloadSafety, type PublicCaseStudyPayload } from "../types";
import {
  PINNED_FEATURED_LEARNER_ID,
  getFeaturedLearner,
  getSupervisionSplit,
  getTotalRigorStepUps,
} from "../selectors";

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

  test("reconciles exact N = 47 cohort, baseline KPIs, scaffolding (536 step-ups), and Week 5 supervision split", () => {
    expect(payload.headline_metrics.total_learners).toBe(47);
    expect(payload.blended_learner_summaries).toHaveLength(47);
    expect(payload.headline_metrics.mean_grade_mastery_lift_pts).toBe(17.8);
    expect(payload.headline_metrics.mean_gle_closed).toBe(1.27);
    expect(payload.headline_metrics.learners_with_significant_gain_pct).toBe(91.5);
    expect(payload.headline_metrics.median_weekly_monitoring_seconds).toBe(46);
    expect(payload.headline_metrics.mean_post_checkin_4wk_lift_pts).toBe(7.4);

    expect(payload.before_after_cohort_overview).toEqual({
      before_mastery_mean: 45.3,
      after_mastery_mean: 63.1,
      before_gle_gap_mean: -2.05,
      after_gle_gap_mean: -0.78,
      before_scaffolding_gle_mean: -1.72,
      after_scaffolding_gle_mean: -0.58,
      before_completion_pct_mean: 50.6,
      after_completion_pct_mean: 88.9,
    });

    expect(getTotalRigorStepUps(payload.blended_learner_summaries)).toBe(536);

    const supervision = getSupervisionSplit(payload);
    expect(supervision.flaggedCount).toBe(13);
    expect(supervision.flaggedPct).toBe(28);
    expect(supervision.autonomousCount).toBe(34);
    expect(supervision.autonomousPct).toBe(72);

    const cardCounts = payload.pilot_footprint_summary_cards.map((c) => c.learners_count);
    expect(cardCounts).toEqual([27, 14, 6]);
    expect(cardCounts.reduce((a, b) => a + b, 0)).toBe(47);
  });

  test("reconciles pinned featured digital twin LRN-1531 and 12-week trajectory breathers", () => {
    const featured = getFeaturedLearner(payload);
    expect(featured.learner_id).toBe(PINNED_FEATURED_LEARNER_ID);
    expect(featured.learning_profile).toBe("Bilingual / ELL Academic Transfer");
    expect(featured.developmental_band).toBe("Grades 3-8 (Multi-Grade)");
    expect(featured.before_mastery).toBe(46.0);
    expect(featured.after_mastery).toBe(67.3);
    expect(featured.net_mastery_gain).toBe(21.3);
    expect(featured.before_gle_gap).toBe(-2.0);
    expect(featured.after_gle_gap).toBe(-0.48);
    expect(featured.gle_gap_closed).toBe(1.52);
    expect(featured.before_completion_pct).toBe(57.1);
    expect(featured.after_completion_pct).toBe(89.5);
    expect(featured.rigor_step_ups).toBe(10);
    expect(featured.domain_before_after.map((d) => [d.domain, d.before_mastery, d.after_mastery])).toEqual([
      ["ELA", 42.0, 68.0],
      ["Math", 52.0, 72.0],
      ["Science", 44.0, 65.0],
      ["SEL", 48.0, 66.0],
      ["Speech_Fluency", 44.0, 65.5],
    ]);

    const w8 = payload.cohort_weekly_trajectory.find((w) => w.pilot_week === 8);
    const w11 = payload.cohort_weekly_trajectory.find((w) => w.pilot_week === 11);
    const w12 = payload.cohort_weekly_trajectory.find((w) => w.pilot_week === 12);
    expect(w8?.mean_active_minutes).toBe(118);
    expect(w8?.mean_assisted_accuracy).toBe(74.9);
    expect(w11?.mean_active_minutes).toBe(126);
    expect(w11?.mean_assisted_accuracy).toBe(76.1);
    expect(w12?.cumulative_step_ups).toBe(536);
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
