import { describe, expect, it } from "vitest";
import type { Activity, ContentPack, LevelVariant } from "../types.js";
import {
  LEVEL_CLAIM_CHECK_MODE,
  LEVEL_CLAIM_LIMITS,
  WITHDRAWN_AGENT_BATCHES,
  isDecodingEncodingOrWritingSkill,
  levelVariantFindings,
  measureLevelClaims,
  normaliseClaimText,
} from "../validate-floor.js";

// CC6 part 2 (audit CT1, CT3): the floor's level-claim checks, measure mode.

const STANDARD_PROMPT = "Which fraction is equivalent to three quarters of the pizza Maya baked?";
const LONG_CHOICES = [
  { id: "a", label: "six eighths of the pizza", correct: true },
  { id: "b", label: "three sixths of the pizza" },
  { id: "c", label: "two quarters of the pizza" },
  { id: "d", label: "one half of the pizza" },
];

function activity(over: Partial<Activity> & { variants?: Partial<Record<string, LevelVariant>>; levels?: string[] } = {}): Activity {
  const { variants, levels, ...rest } = over;
  return {
    id: "a1",
    skillId: "ccss-math.3.NF.A.3b",
    type: "multiple_choice",
    phase: "guided_practice",
    prompt: STANDARD_PROMPT,
    choices: LONG_CHOICES,
    adaptations: {
      functioningLevels: (levels ?? ["STANDARD", "SUPPORTED", "NON_VERBAL"]) as never,
      variants: variants as never,
    },
    ...rest,
  } as Activity;
}

function pack(activities: Activity[], over: Partial<ContentPack> = {}): ContentPack {
  return { id: "p1", subject: "math", activities, ...over } as ContentPack;
}

const authored: LevelVariant = {
  prompt: "Tap the same amount.",
  responseMode: "selection",
  supports: ["photo cards"],
  authoredBy: "human",
  choices: [
    { id: "x", label: "six eighths", correct: true },
    { id: "y", label: "two quarters" },
  ],
};

function codes(m: ReturnType<typeof measureLevelClaims>): string[] {
  return m.findings.map((f) => f.code).sort();
}

describe("measureLevelClaims (CC6, measure mode)", () => {
  it("runs in measure mode until CC11", () => {
    expect(LEVEL_CLAIM_CHECK_MODE).toBe("measure");
    expect(measureLevelClaims(pack([])).mode).toBe("measure");
  });

  it("a template variant (the STANDARD prompt plus a sentence, STANDARD choices) never counts", () => {
    const m = measureLevelClaims(
      pack([
        activity({
          variants: {
            NON_VERBAL: {
              prompt: `${STANDARD_PROMPT} Select by tap, pointing, eye gaze, switch scan, or AAC symbol.`,
              responseMode: "selection",
              supports: ["fixed positions"],
            },
          },
        }),
      ]),
    );
    expect(m.levels.NON_VERBAL).toMatchObject({ claimed: 1, counted: 0 });
    expect(codes(m)).toEqual([
      "level_variant_authorship_undeclared",
      "level_variant_choice_count",
      "level_variant_label_length",
      "level_variant_reading_load",
      "level_variant_repeats_standard_prompt",
    ]);
  });

  it("an authored variant with its own two short choices counts", () => {
    const m = measureLevelClaims(pack([activity({ variants: { NON_VERBAL: authored } })]));
    expect(m.findings).toEqual([]);
    expect(m.levels.NON_VERBAL).toEqual({
      claimed: 1,
      counted: 1,
      countedBy: { human: 1, generated_reviewed: 0, agent_checked: 0 },
    });
  });

  it("a variant declared as a template does not count, and generated_reviewed does", () => {
    const template = measureLevelClaims(pack([activity({ variants: { NON_VERBAL: { ...authored, authoredBy: "template" } } })]));
    expect(codes(template)).toEqual(["level_variant_template"]);
    const reviewed = measureLevelClaims(
      pack([activity({ variants: { NON_VERBAL: { ...authored, authoredBy: "generated_reviewed" } } })]),
    );
    expect(reviewed.levels.NON_VERBAL.counted).toBe(1);
  });

  it("the STANDARD comparison ignores case and punctuation", () => {
    const m = measureLevelClaims(
      pack([
        activity({
          variants: {
            NON_VERBAL: { ...authored, prompt: "which FRACTION is equivalent to three-quarters of the pizza maya baked" },
          },
        }),
      ]),
    );
    expect(codes(m)).toContain("level_variant_repeats_standard_prompt");
  });

  it("a short STANDARD prompt may be repeated", () => {
    const m = measureLevelClaims(
      pack([activity({ prompt: "Tap the cat.", variants: { NON_VERBAL: { ...authored, prompt: "Tap the cat." } } })]),
    );
    expect(m.findings).toEqual([]);
  });

  it("reading load is measured in words on the variant prompt, at each level's limit", () => {
    const words = (n: number) => Array.from({ length: n }, (_, i) => `w${i}`).join(" ");
    const nv = LEVEL_CLAIM_LIMITS.NON_VERBAL.maxPromptWords;
    const ps = LEVEL_CLAIM_LIMITS.PRE_SYMBOLIC.maxPromptWords;
    const at = measureLevelClaims(pack([activity({ variants: { NON_VERBAL: { ...authored, prompt: words(nv) } } })]));
    expect(at.findings).toEqual([]);
    const over = measureLevelClaims(pack([activity({ variants: { NON_VERBAL: { ...authored, prompt: words(nv + 1) } } })]));
    expect(codes(over)).toEqual(["level_variant_reading_load"]);
    const pre = measureLevelClaims(
      pack([
        activity({
          levels: ["STANDARD", "PRE_SYMBOLIC"],
          variants: { PRE_SYMBOLIC: { ...authored, prompt: words(ps + 1) } },
        }),
      ]),
    );
    expect(codes(pre)).toEqual(["level_variant_reading_load"]);
  });

  it("a variant that changes the type to one without choices does not inherit the STANDARD choices", () => {
    const { choices: _c, ...noChoices } = authored;
    const m = measureLevelClaims(
      pack([activity({ variants: { NON_VERBAL: { ...noChoices, type: "narration" } } })]),
    );
    expect(m.findings).toEqual([]);
  });

  it("a variant that keeps the type and writes no choices is measured on the STANDARD list", () => {
    const { choices: _c, ...noChoices } = authored;
    const m = measureLevelClaims(pack([activity({ variants: { NON_VERBAL: noChoices } })]));
    expect(codes(m)).toEqual(["level_variant_choice_count", "level_variant_label_length"]);
  });

  it("a claimed level with no variant is reported and does not count", () => {
    const m = measureLevelClaims(pack([activity({ variants: {} })]));
    expect(codes(m)).toEqual(["level_variant_missing"]);
    expect(m.levels.NON_VERBAL).toMatchObject({ claimed: 1, counted: 0 });
  });

  it("a level the pack leaves unclaimed is not counted as claimed", () => {
    const m = measureLevelClaims(
      pack([activity({ phase: "instruction", variants: {} })], { unclaimedLevels: { NON_VERBAL: "x".repeat(60) } } as never),
    );
    expect(m.levels.NON_VERBAL).toMatchObject({ claimed: 0, counted: 0 });
    expect(m.findings).toEqual([]);
  });

  describe("agent_checked variants (D4 as amended 2026-12-06)", () => {
    const review = { writer: "codex:cx4-run-17", reviewer: "devin:review-run-4", reviewedAt: "2026-12-06T05:00:00Z", batch: "cx4-math-g3-001" };
    const agentVariant = (over: Partial<LevelVariant> = {}): LevelVariant => ({
      ...authored,
      authoredBy: "agent_checked",
      agentReview: review,
      ...over,
    });

    it("count when they pass the checks and carry an independent review", () => {
      const m = measureLevelClaims(pack([activity({ variants: { NON_VERBAL: agentVariant() } })]));
      expect(m.findings).toEqual([]);
      expect(m.levels.NON_VERBAL.countedBy).toEqual({ human: 0, generated_reviewed: 0, agent_checked: 1 });
    });

    it("do not count without a review record, or when the writer reviewed its own work", () => {
      const none = measureLevelClaims(pack([activity({ variants: { NON_VERBAL: agentVariant({ agentReview: undefined }) } })]));
      expect(codes(none)).toEqual(["agent_checked_without_review"]);
      const self = measureLevelClaims(
        pack([activity({ variants: { NON_VERBAL: agentVariant({ agentReview: { ...review, reviewer: " Codex:CX4-run-17 " } }) } })]),
      );
      expect(codes(self)).toEqual(["agent_checked_without_review"]);
      const noBatch = measureLevelClaims(
        pack([activity({ variants: { NON_VERBAL: agentVariant({ agentReview: { ...review, batch: " " } }) } })]),
      );
      expect(codes(noBatch)).toEqual(["agent_checked_without_review"]);
      const badDate = measureLevelClaims(
        pack([activity({ variants: { NON_VERBAL: agentVariant({ agentReview: { ...review, reviewedAt: "yesterday" } }) } })]),
      );
      expect(codes(badDate)).toEqual(["agent_checked_without_review"]);
    });

    it("still have to pass every level check", () => {
      const m = measureLevelClaims(
        pack([activity({ variants: { NON_VERBAL: agentVariant({ prompt: `${STANDARD_PROMPT} Tap one.` }) } })]),
      );
      expect(codes(m)).toEqual(["level_variant_repeats_standard_prompt"]);
    });

    it("stop counting when their batch is withdrawn", () => {
      const m = measureLevelClaims(pack([activity({ variants: { NON_VERBAL: agentVariant() } })]), {
        withdrawnBatches: ["cx4-math-g3-001"],
      });
      expect(codes(m)).toEqual(["agent_batch_withdrawn"]);
      expect(m.levels.NON_VERBAL.counted).toBe(0);
    });

    it("levelVariantFindings checks one variant the same way", () => {
      expect(levelVariantFindings(activity({ variants: { NON_VERBAL: agentVariant() } }), "NON_VERBAL")).toEqual([]);
      expect(WITHDRAWN_AGENT_BATCHES).toEqual([]);
    });
  });

  describe("PRE_SYMBOLIC claims on decoding, encoding and writing skills", () => {
    const pre = (over: Partial<LevelVariant>, act: Partial<Activity> = {}) =>
      measureLevelClaims(
        pack(
          [
            activity({
              skillId: "ccss-ela.1.RF.3b",
              levels: ["STANDARD", "PRE_SYMBOLIC"],
              variants: { PRE_SYMBOLIC: { ...authored, ...over } },
              ...act,
            }),
          ],
          { subject: "ela" } as never,
        ),
      );

    it("need observational scoring and an evidence claim", () => {
      expect(codes(pre({}))).toEqual(["pre_symbolic_literacy_claim_unobserved"]);
      expect(codes(pre({ scoring: "observational" }))).toEqual(["pre_symbolic_literacy_claim_unobserved"]);
      expect(codes(pre({ evidenceClaim: { demand: "recognition", note: "n" } } as never))).toEqual([
        "pre_symbolic_literacy_claim_unobserved",
      ]);
      const ok = pre({ scoring: "observational", evidenceClaim: { demand: "recognition", note: "n" } } as never);
      expect(ok.findings).toEqual([]);
      expect(ok.levels.PRE_SYMBOLIC.counted).toBe(1);
    });

    it("prompt_level scoring is not observational", () => {
      expect(codes(pre({ scoring: "prompt_level", evidenceClaim: { demand: "recognition", note: "n" } } as never))).toEqual([
        "pre_symbolic_literacy_claim_unobserved",
      ]);
    });

    it("unscored instruction and reteach activities are not held to it", () => {
      expect(pre({}, { phase: "instruction" }).findings).toEqual([]);
      expect(pre({}, { phase: "reteach" }).findings).toEqual([]);
    });

    it("phonological awareness (RF.2) is oral and is not held to it", () => {
      expect(pre({}, { skillId: "ccss-ela.K.RF.2a" }).findings).toEqual([]);
    });
  });
});

describe("isDecodingEncodingOrWritingSkill", () => {
  it.each([
    ["ccss-ela.1.RF.3b", "ela", true],
    ["ccss-ela.2.RF.4a", "ela", true],
    ["ccss-ela.3.L.2e", "ela", true],
    ["ccss-ela.5.W.1", "ela", true],
    ["ccss-writing.1.L.2a", "writing", true],
    ["aivo.K.writing.name-letters", "writing", true],
    ["ccss-ela.K.RF.2a", "ela", false],
    ["ccss-ela.4.RL.1", "ela", false],
    ["ccss-ela.3.L.4a", "ela", false],
    ["ccss-math.3.NF.A.3b", "math", false],
  ])("%s in a %s pack: %s", (skillId, subject, expected) => {
    expect(isDecodingEncodingOrWritingSkill(skillId, subject)).toBe(expected);
  });
});

describe("normaliseClaimText", () => {
  it("lower-cases, strips accents and punctuation, and collapses spaces", () => {
    expect(normaliseClaimText("  Café… Tap THE  cat! ")).toBe("cafe tap the cat");
  });
});
