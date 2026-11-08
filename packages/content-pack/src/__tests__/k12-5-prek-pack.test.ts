import { describe, expect, it } from "vitest";
import { getSeedGraph, PREK_OBSERVATION_LEVEL_DEFINITIONS, PREK_OBSERVATION_LEVELS } from "@aivo/skill-graphs";
import { SEEDED_PACKS } from "../index.js";

/**
 * K12-5 PreK pack contract: a PRE_K-labelled pack teaches PRE_K-graph
 * skills only (no kindergarten content relabelled), carries no timed
 * criterion, treats "not observed" as a state rather than a score, and
 * keeps the observation ladder exactly as the shared contract defines it.
 */
describe("K12-5 PreK packs", () => {
  const prekPacks = Object.values(SEEDED_PACKS).filter((pack) => pack.gradeBand === "PRE_K");

  it("the observation ladder is the shared four-state contract", () => {
    expect([...PREK_OBSERVATION_LEVELS]).toEqual(["independent", "prompted", "partner_assisted", "not_observed"]);
    for (const level of PREK_OBSERVATION_LEVELS) expect(PREK_OBSERVATION_LEVEL_DEFINITIONS[level].length).toBeGreaterThan(40);
  });

  it("math-prek-fall-2026 is registered and labelled PRE_K", () => {
    expect(prekPacks.map((p) => p.id)).toContain("math-prek-fall-2026");
  });

  for (const pack of prekPacks) {
    describe(pack.id, () => {
      it("teaches only PRE_K skills from the graphs it declares", () => {
        const graphs = pack.skillGraphRefs.map((ref) => getSeedGraph(ref)!);
        for (const activity of pack.activities) {
          const skill = graphs.flatMap((g) => g.skills).find((s) => s.id === activity.skillId);
          expect(skill, `${activity.id}: ${activity.skillId}`).toBeDefined();
          expect(skill!.gradeBand).toBe("PRE_K");
        }
      });

      it("never scores speed, and never scores 'not observed' as failure", () => {
        for (const activity of pack.activities) {
          const text = [activity.prompt, ...Object.values(activity.adaptations?.variants ?? {}).map((v) => v?.prompt ?? "")].join(" ");
          expect(text).not.toMatch(/within \d+ seconds|as fast as|how fast|beat the timer/i);
          for (const criterion of activity.rubric?.criteria ?? []) {
            const notObserved = criterion.levels.find((l) => /not observed/i.test(l.label));
            if (notObserved) expect(notObserved.descriptor).toMatch(/never as failure|not.*failure/i);
          }
        }
      });

      if (pack.id === "math-prek-fall-2026") {
        it("every summative and formative check carries the observation ladder with unique scores", () => {
          const checks = pack.activities.filter((a) => a.phase === "summative" || a.phase === "formative_check");
          expect(checks.length).toBeGreaterThanOrEqual(6);
          for (const activity of checks) {
            const ladder = activity.rubric?.criteria.find((c) => c.id === "observation");
            expect(ladder, activity.id).toBeDefined();
            expect(ladder!.levels.map((l) => l.label)).toEqual(["Independent", "Prompted", "Partner-assisted", "Not observed"]);
            expect(new Set(ladder!.levels.map((l) => l.score)).size).toBe(4);
          }
        });
      }
    });
  }
});
