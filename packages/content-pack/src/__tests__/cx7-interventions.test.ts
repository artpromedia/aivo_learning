import { validateGraph } from "@aivo/skill-graphs";
import { describe, expect, it } from "vitest";
import {
  ARTICULATION_PRACTICE_SETS, INTERVENTION_DRAFT_PACKS, SEEDED_PACKS,
  getInterventionDraftPack, getNumberSenseManipulatives, getSeededPack, numberSenseManipulativeSteps,
} from "../seeds/index.js";
import { levelVariantFindings, validateAuthoredPackFloor } from "../validate-floor.js";

describe("CX7 held intervention seeds", () => {
  it("has one draft per requested language, age register and track", () => {
    expect(new Set(INTERVENTION_DRAFT_PACKS.map(({ pack }) => pack.id)).size).toBe(15);
    for (const flag of ["structuredLiteracy", "numberSense", "aacCommunication", "harmonySocialSkills"] as const) {
      const grades = INTERVENTION_DRAFT_PACKS.filter(draft => draft.flag === flag).flatMap(draft => draft.grades);
      expect(grades).toEqual(["3", "4", "5", "6", "7", "8", "9", "10", "11", "12"]);
    }
    expect(INTERVENTION_DRAFT_PACKS.find(draft => draft.flag === "transition18To21")?.grades).toEqual(["ADULT"]);
  });

  it.each(INTERVENTION_DRAFT_PACKS)("$pack.id stays out of learner serving and clears every non-review floor check", entry => {
    const { pack, graph, flag } = entry;
    expect(validateGraph(graph)).toEqual([]);
    expect(SEEDED_PACKS[pack.id]).toBeUndefined();
    expect(getSeededPack(pack.id)).toBeUndefined();
    expect(getInterventionDraftPack(pack.id)).toBeUndefined();
    expect(getInterventionDraftPack(pack.id, { [flag]: false })).toBeUndefined();
    expect(getInterventionDraftPack(pack.id, { [flag]: true })).toBe(entry);
    expect(pack.review).toBeUndefined();
    expect(validateAuthoredPackFloor(pack, { resolveGraph: id => id === graph.id ? graph : undefined }))
      .toEqual([expect.objectContaining({ code: "missing_review" })]);
  });

  it("aligns distinct AAC access tasks to observational evidence and preserves learner choice", () => {
    const variants = INTERVENTION_DRAFT_PACKS.filter(entry => entry.flag === "aacCommunication")
      .flatMap(entry => entry.pack.activities.filter(activity => activity.adaptations?.variants?.NON_VERBAL));
    expect(variants).toHaveLength(12);
    for (const activity of variants) {
      const variant = activity.adaptations!.variants!.NON_VERBAL!;
      expect(variant.prompt).not.toBe(activity.prompt);
      expect(variant.scoring).toBe("observational");
      expect(variant.choices?.every(choice => choice.correct === undefined)).toBe(true);
      expect(variant.authoredBy).toBe("agent_checked");
      expect(variant.agentReview!.writer).not.toBe(variant.agentReview!.reviewer);
      expect(levelVariantFindings(activity, "NON_VERBAL")).toEqual([]);
      expect(levelVariantFindings(activity, "NON_VERBAL", "speech", {
        withdrawnBatches: [variant.agentReview!.batch],
      }).map(issue => issue.code)).toEqual(["agent_batch_withdrawn"]);
    }
  });

  it("holds facilitator-only audio examples out of learner prompts and answer keys", () => {
    for (const { pack, facilitatorScripts } of INTERVENTION_DRAFT_PACKS.filter(entry => entry.flag === "structuredLiteracy")) {
      const encoding = pack.activities.find(activity => activity.id.endsWith("encoding-independent_practice"))!;
      expect(facilitatorScripts[encoding.id]).toContain("Say red");
      expect(JSON.stringify(encoding)).not.toContain("Say red");
      expect(encoding.choices).toBeUndefined();
      expect(encoding.scoring).toBe("observational");
    }
  });

  it("uses real activity metadata for each CRA step", () => {
    const numberPacks = INTERVENTION_DRAFT_PACKS.filter(entry => entry.flag === "numberSense");
    for (const { pack } of numberPacks) {
      const get = (kind: string) => pack.activities.filter(activity => activity.tags?.includes(`representation:${kind}`));
      const concrete = get("concrete");
      expect(concrete).toHaveLength(4);
      expect(get("pictorial")).toHaveLength(4);
      expect(get("symbolic")).toHaveLength(4);
      for (const activity of concrete) {
        expect(numberSenseManipulativeSteps(activity.id)).toContain(activity.prompt);
        const { items, targets, placements } = getNumberSenseManipulatives(activity.id)!;
        expect(items.length).toBeGreaterThan(0);
        expect(targets.length).toBeGreaterThan(1);
        expect(Object.keys(placements)).toEqual(items.map(({ id }) => id));
        expect(Object.values(placements).every(target => target === null)).toBe(true);
      }
      expect(numberSenseManipulativeSteps(get("symbolic")[0]!.id)).toBeUndefined();
      expect(getNumberSenseManipulatives(get("symbolic")[0]!.id)).toBeUndefined();
    }
  });

  it("exposes original word targets in all three positions for each locale", () => {
    for (const locale of ["en-US", "es"] as const) {
      const targets = ARTICULATION_PRACTICE_SETS[locale];
      expect(targets).toHaveLength(4);
      for (const { words } of targets) {
        for (const position of ["initial", "medial", "final"] as const) {
          expect(new Set(words[position]).size).toBe(3);
        }
      }
    }
  });
});
