// LevelVariant v2 and activity topics (special-needs fix, Phase 0). The
// fields are additive: an old pack validates exactly as before, and a v2
// variant is accepted by the structural validator.
import { describe, expect, it } from "vitest";
import { validateContentPack } from "../validate.js";
import {
  CONTENT_TOPICS,
  TEMPLATE_BY_DEFAULT_LEVELS,
  VARIANT_AUTHORSHIPS,
  VARIANT_SCORING_MODES,
  variantAuthorship,
  variantScoring,
  type Activity,
  type ContentPack,
  type LevelVariant,
} from "../types.js";
import * as root from "../index.js";
import * as authoring from "../authoring.js";
import * as client from "../client.js";

function pack(activity: Activity): ContentPack {
  return {
    id: "p", title: "P", version: "1.0.0", schemaVersion: 1, subject: "math", gradeBand: "K", skillGraphRefs: [],
    publisher: { name: "AIVO" }, license: "CC-BY-4.0", publishedAt: "2026-09-01T00:00:00Z",
    assets: [], activities: [activity],
  };
}

const base: Activity = {
  id: "a1",
  title: "Which group has more?",
  skillId: "ccss-math.K.CC.6",
  type: "multiple_choice",
  phase: "guided_practice",
  prompt: "Look at the two groups of apples. Which group has more apples?",
  difficulty: "core",
  choices: [
    { id: "a", label: "The group of 5", correct: true },
    { id: "b", label: "The group of 2" },
    { id: "c", label: "They are the same" },
    { id: "d", label: "I cannot tell" },
  ],
};

const oldVariant: LevelVariant = {
  prompt: "Which has more?",
  responseMode: "selection",
  supports: ["modeled example"],
};

const v2Variant: LevelVariant = {
  prompt: "More?",
  responseMode: "selection",
  responseModes: ["selection", "eye_gaze", "switch_scan"],
  supports: ["photo choices", "errorless first trial"],
  type: "tap",
  choices: [
    { id: "more", label: "5 apples", correct: true },
    { id: "less", label: "2 apples" },
  ],
  assetRefs: ["photo-5-apples", "photo-2-apples"],
  stimulus: "Two photos of apples.",
  scoring: "prompt_level",
  authoredBy: "human",
  evidenceClaim: { demand: "recognition", note: "Chooses the larger of two photographed sets." },
};

describe("LevelVariant v2", () => {
  it("declares the closed vocabularies", () => {
    expect([...VARIANT_SCORING_MODES]).toEqual(["accuracy", "observational", "prompt_level"]);
    expect([...VARIANT_AUTHORSHIPS]).toEqual(["human", "generated_reviewed", "agent_checked", "template"]);
    expect([...TEMPLATE_BY_DEFAULT_LEVELS]).toEqual(["NON_VERBAL", "PRE_SYMBOLIC"]);
  });

  it("reads an undeclared NON_VERBAL or PRE_SYMBOLIC variant as a template", () => {
    expect(variantAuthorship("NON_VERBAL", oldVariant)).toBe("template");
    expect(variantAuthorship("PRE_SYMBOLIC", oldVariant)).toBe("template");
    expect(variantAuthorship("PRE_SYMBOLIC", undefined)).toBe("template");
  });

  it("does not guess an authorship at the other levels", () => {
    for (const level of ["STANDARD", "SUPPORTED", "LOW_VERBAL"]) {
      expect(variantAuthorship(level, oldVariant), level).toBeNull();
    }
  });

  it("returns a declared authorship as written, at every level", () => {
    for (const level of ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"]) {
      for (const authoredBy of VARIANT_AUTHORSHIPS) {
        expect(variantAuthorship(level, { authoredBy })).toBe(authoredBy);
      }
    }
  });

  it("scores by accuracy unless the variant says otherwise", () => {
    expect(variantScoring(oldVariant)).toBe("accuracy");
    expect(variantScoring(undefined)).toBe("accuracy");
    expect(variantScoring(v2Variant)).toBe("prompt_level");
    expect(variantScoring({ scoring: "observational" })).toBe("observational");
  });

  it("is additive: a v2 variant raises no structural issue an old variant does not", () => {
    const withOld: Activity = {
      ...base,
      adaptations: { functioningLevels: ["STANDARD", "NON_VERBAL"], variants: { NON_VERBAL: oldVariant } },
    };
    const withV2: Activity = {
      ...base,
      adaptations: { functioningLevels: ["STANDARD", "NON_VERBAL"], variants: { NON_VERBAL: v2Variant } },
    };
    const oldCodes = validateContentPack(pack(withOld)).map((i) => i.code).sort();
    const v2Codes = validateContentPack(pack(withV2)).map((i) => i.code).sort();
    expect(v2Codes).toEqual(oldCodes);
  });
});

describe("activity topics (D16)", () => {
  it("declares the eight topics in the order the contracts declare them", () => {
    expect([...CONTENT_TOPICS]).toEqual([
      "food_and_eating",
      "body_and_weight",
      "death_and_grief",
      "suicide_and_self_harm",
      "abuse_and_personal_safety",
      "family_structure",
      "romance",
      "violence",
    ]);
  });

  it("is additive: topics on an activity raise no structural issue", () => {
    const tagged: Activity = { ...base, topics: ["food_and_eating"] };
    expect(validateContentPack(pack(tagged)).map((i) => i.code).sort()).toEqual(
      validateContentPack(pack(base)).map((i) => i.code).sort(),
    );
  });
});

describe("entry points", () => {
  it("every entry exports the v2 vocabularies and helpers", () => {
    for (const [name, entry] of Object.entries({ root, authoring, client })) {
      for (const key of [
        "CONTENT_TOPICS",
        "VARIANT_AUTHORSHIPS",
        "VARIANT_SCORING_MODES",
        "TEMPLATE_BY_DEFAULT_LEVELS",
        "variantAuthorship",
        "variantScoring",
      ]) {
        expect(entry, `${name}.${key}`).toHaveProperty(key);
      }
    }
  });
});
