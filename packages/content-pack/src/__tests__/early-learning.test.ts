import { EARLY_COMMUNICATION_STAGES, PROMPT_LEVELS, trialEvidenceKind } from "@aivo/aivo-intelligence-contracts";
import { describe, expect, it } from "vitest";
import { lintPackNeurodiversity } from "../content-lint.js";
import {
  EARLY_LEARNING_ACTIVITY_PACKS,
  EARLY_LEARNING_REQUEST_KEYS,
  getEarlyLearningActivityPack,
  toEarlyLearningTrialRecord,
} from "../seeds/early-learning.js";
import { SEEDED_PACKS } from "../seeds/index.js";
import { validateContentPack } from "../validate.js";
import { levelVariantFindings } from "../validate-floor.js";

describe("early learning activity packs", () => {
  it("uses the three age registers at their exact boundaries and stays out of the published registry", () => {
    for (const [age, register] of [
      [3, "ages_3_7"], [7, "ages_3_7"], [8, "ages_8_13"], [13, "ages_8_13"], [14, "ages_14_21"], [21, "ages_14_21"],
    ] as const) {
      const pack = getEarlyLearningActivityPack(age);
      expect(pack?.ageRegister).toBe(register);
      expect(pack?.version).toMatch(/-draft$/);
      expect(SEEDED_PACKS).not.toHaveProperty(pack!.id);
    }
    for (const age of [2, 22, 7.5, NaN]) expect(getEarlyLearningActivityPack(age)).toBeUndefined();
  });

  it("covers and validates every stage with observation and a fade toward independence in each register", () => {
    for (const pack of Object.values(EARLY_LEARNING_ACTIVITY_PACKS)) {
      expect(validateContentPack(pack), pack.id).toEqual([]);
      expect(lintPackNeurodiversity(pack), pack.id).toEqual([]);
      expect(new Set(pack.activities.map(({ stage }) => stage))).toEqual(new Set(EARLY_COMMUNICATION_STAGES));
      expect(Object.keys(pack.sequences.requests.requestPractice ?? {})).toEqual([...EARLY_LEARNING_REQUEST_KEYS]);
      for (const { activities, materials, skill, teaching } of Object.values(pack.sequences)) {
        expect(materials.length).toBeGreaterThan(0);
        expect(teaching.errorlessMethod.length).toBeGreaterThan(0);
        expect(teaching.promptFading.length).toBeGreaterThan(0);
        expect(teaching.fadingLevels.every((level) => PROMPT_LEVELS.includes(level))).toBe(true);
        expect(teaching.fadingLevels.at(-1)).toBe("independent");
        expect(activities.map(({ phase }) => phase)).toEqual(["instruction", "guided_practice", "transfer"]);
        for (const activity of activities) {
          expect(activity.skillId).toBe(skill.id);
          expect(activity.scoring).toBe("prompt_level");
          expect(activity.choices?.some(({ correct }) => correct === true) ?? false).toBe(false);
          expect(activity.adaptations?.variants?.NON_VERBAL?.prompt).not.toBe(activity.prompt);
          for (const level of ["NON_VERBAL", "PRE_SYMBOLIC"] as const) {
            if (!activity.adaptations?.variants?.[level]) continue;
            expect(levelVariantFindings(activity, level, pack.subject), activity.id).toEqual([]);
          }
        }
      }
    }
  });

  it("progresses from two objects to three photos to four symbols without substituting abstraction for real objects", () => {
    for (const { sequences } of Object.values(EARLY_LEARNING_ACTIVITY_PACKS)) {
      const { objectChoice, photoChoice, symbolChoice } = sequences;
      expect([objectChoice, photoChoice, symbolChoice].map(({ teaching }) => teaching.choice)).toEqual([
        { representation: "objects", count: 2 }, { representation: "photos", count: 3 }, { representation: "symbols", count: 4 },
      ]);
      expect([objectChoice, photoChoice, symbolChoice].map(({ materialLabels }) => materialLabels?.length)).toEqual([2, 3, 4]);
      for (const sequence of [objectChoice, photoChoice, symbolChoice]) {
        for (const activity of sequence.activities) {
          expect(activity.type).toBe("narration");
          expect(activity.choices).toBeUndefined();
          expect(activity.adaptations?.variants?.NON_VERBAL?.choices).toEqual([]);
        }
      }
      expect(objectChoice.activities[1]?.adaptations?.variants?.PRE_SYMBOLIC).toMatchObject({ type: "narration", choices: [], scoring: "observational" });
      for (const sequence of [photoChoice, symbolChoice]) {
        expect(sequence.activities.every((activity) => !activity.adaptations?.variants?.PRE_SYMBOLIC)).toBe(true);
      }
    }
  });

  it("binds a prompt-level trial to the observed activity and keeps independent observations out of accuracy", () => {
    const [activity] = EARLY_LEARNING_ACTIVITY_PACKS.ages_14_21.activities;
    const observation = {
      learnerId: "learner", sessionId: "session", goalId: null, objectiveId: null, taskAnalysisStepId: null,
      trialIndex: 0, response: "engaged", latencyMs: null, setting: "school",
      recordedBy: { role: "teacher", userId: "observer" }, recordedAt: "2026-12-06T00:00:00Z",
    } as const;
    for (const promptLevel of ["model", "independent"] as const) {
      const record = toEarlyLearningTrialRecord(activity!, { ...observation, promptLevel });
      expect(record).toMatchObject({ skillId: activity!.skillId, activityId: activity!.id, promptLevel });
      expect(trialEvidenceKind(record)).toBe("observational");
    }
  });
});
