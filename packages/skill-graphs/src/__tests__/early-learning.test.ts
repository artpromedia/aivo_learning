import { EARLY_COMMUNICATION_STAGES } from "@aivo/aivo-intelligence-contracts";
import { describe, expect, it } from "vitest";
import { isGraphProductionReady } from "../attestations.js";
import { validateGraph } from "../graph.js";
import { aivoEarlyLearningGraph, EARLY_LEARNING_SKILLS } from "../seeds/early-learning.js";

describe("AIVO early learning graph", () => {
  it("covers all seven communication stages with observable evidence", () => {
    const stages = new Set(aivoEarlyLearningGraph.skills.map(({ stage }) => stage));
    expect(stages).toEqual(new Set(EARLY_COMMUNICATION_STAGES));
    expect(validateGraph(aivoEarlyLearningGraph)).toEqual([]);
    expect(aivoEarlyLearningGraph.skills.every((skill) => skill.evidenceStatements?.length)).toBe(true);
  });

  it("sequences choice representations but lets a learner practice vital requests immediately", () => {
    const { objectChoice, photoChoice, symbolChoice, requests } = EARLY_LEARNING_SKILLS;
    expect(photoChoice.prerequisites).toEqual([objectChoice.id]);
    expect(symbolChoice.prerequisites).toEqual([photoChoice.id]);
    expect(requests.entryPoint).toBe(true);
    expect(requests.prerequisites).toEqual([]);
    expect(isGraphProductionReady(aivoEarlyLearningGraph)).toBe(false);
  });
});
