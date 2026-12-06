/**
 * CC1 (audit CT4, decision D4): the planner serves only what it can serve
 * honestly at NON_VERBAL and PRE_SYMBOLIC, falls back to another activity for
 * the same skill, and otherwise says why nothing was served.
 */
import { describe, it, expect } from "vitest";
import {
  activityDeliveryAtLevel,
  applyLevelVariant,
  planSession,
  TutorPolicyError,
  unavailableSkillMessage,
  type LearnerContext,
} from "../index.js";
import { defineTutor, type TutorDefinition, NO_MEMORY, standardActionPolicy } from "@aivo/tutor-sdk";
import type { Activity, ContentPack, LevelVariant } from "@aivo/content-pack";
import { initialMasteryRecord } from "@aivo/pedagogy";

const ALL_LEVELS = ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"] as const;
type Level = (typeof ALL_LEVELS)[number];

const tutor: TutorDefinition = defineTutor({
  id: "math-coach-all-levels@1.0.0",
  schemaVersion: 1,
  persona: {
    id: "math-coach",
    name: "Coach",
    tagline: "Let's count together.",
    voiceStyle: "calm",
    locale: "en-US",
  },
  capabilities: ["chat"],
  subjects: ["math"],
  gradeBands: ["K", "1", "2"],
  functioningLevels: [...ALL_LEVELS],
  skillGraphRefs: ["ccss.math.k.cc"],
  defaultContentPackRefs: ["k-math-fall-2026"],
  toolset: ["get_learner_snapshot"],
  actionPolicy: standardActionPolicy(),
  memoryPolicy: NO_MEMORY,
  policy: { requiresConsent: false, requirePiiScrubbing: true },
});

function packOf(activities: Activity[]): ContentPack {
  return {
    id: "k-math-fall-2026",
    title: "K Math Fall 2026",
    version: "1.0.0",
    schemaVersion: 1,
    subject: "math",
    gradeBand: "K",
    skillGraphRefs: ["ccss.math.k.cc"],
    publisher: { name: "AIVO" },
    license: "Proprietary",
    publishedAt: "2026-08-01T00:00:00Z",
    assets: [],
    activities,
  };
}

function ctxAt(level: Level): LearnerContext {
  return { learnerId: "l-1", functioningLevel: level, masteryRecords: [], recentOutcomes: [] };
}

function variant(prompt: string, extra: Partial<LevelVariant> = {}): LevelVariant {
  return { prompt, responseMode: "selection", supports: ["switch scan"], ...extra };
}

const choices = [
  { id: "c1", label: "One", correct: false },
  { id: "c2", label: "Two", correct: true },
  { id: "c3", label: "Three", correct: false },
];

function mc(id: string, skillId: string, adaptations: Activity["adaptations"], extra: Partial<Activity> = {}): Activity {
  return {
    id,
    title: id,
    skillId,
    type: "multiple_choice",
    prompt: `Standard prompt for ${id}`,
    difficulty: "core",
    choices,
    adaptations,
    ...extra,
  };
}

describe("activityDeliveryAtLevel", () => {
  it("an activity with no declared levels serves STANDARD and SUPPORTED only", () => {
    const a = mc("u", "s1", undefined);
    expect(activityDeliveryAtLevel(a, "STANDARD")).toEqual({ status: "served", via: "transform" });
    expect(activityDeliveryAtLevel(a, "SUPPORTED")).toEqual({ status: "served", via: "transform" });
    for (const level of ["LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"] as const) {
      expect(activityDeliveryAtLevel(a, level)).toEqual({ status: "unavailable", reason: "level_not_declared" });
    }
  });

  it("treats an undeclared authoredBy at NON_VERBAL and PRE_SYMBOLIC as a template", () => {
    const a = mc("t", "s1", {
      functioningLevels: [...ALL_LEVELS],
      variants: { NON_VERBAL: variant("Tap two."), PRE_SYMBOLIC: variant("Touch the drum.") },
    });
    expect(activityDeliveryAtLevel(a, "NON_VERBAL")).toEqual({ status: "unavailable", reason: "template_variant" });
    expect(activityDeliveryAtLevel(a, "PRE_SYMBOLIC")).toEqual({ status: "unavailable", reason: "template_variant" });
  });

  it("serves human and reviewed variants at NON_VERBAL and PRE_SYMBOLIC", () => {
    const a = mc("h", "s1", {
      functioningLevels: [...ALL_LEVELS],
      variants: {
        NON_VERBAL: variant("Tap two.", { authoredBy: "human" }),
        PRE_SYMBOLIC: variant("Touch the drum.", { authoredBy: "generated_reviewed" }),
      },
    });
    expect(activityDeliveryAtLevel(a, "NON_VERBAL")).toEqual({ status: "served", via: "authored_variant" });
    expect(activityDeliveryAtLevel(a, "PRE_SYMBOLIC")).toEqual({ status: "served", via: "authored_variant" });
  });

  it("keeps serving template variants at LOW_VERBAL and SUPPORTED (D4)", () => {
    const a = mc("lv", "s1", {
      functioningLevels: [...ALL_LEVELS],
      variants: {
        SUPPORTED: variant("Pick two.", { authoredBy: "template" }),
        LOW_VERBAL: variant("Tap two.", { authoredBy: "template" }),
      },
    });
    expect(activityDeliveryAtLevel(a, "SUPPORTED").status).toBe("served");
    expect(activityDeliveryAtLevel(a, "LOW_VERBAL").status).toBe("served");
  });

  it("passes on the transform's reason when it cannot adapt the activity", () => {
    const dd: Activity = {
      id: "dd",
      title: "Sort",
      skillId: "s1",
      type: "drag_drop",
      prompt: "Drag the circle.",
      difficulty: "core",
      choices: [{ id: "circle", label: "Circle", value: "zone" }],
      adaptations: { functioningLevels: [...ALL_LEVELS] },
    };
    expect(activityDeliveryAtLevel(dd, "NON_VERBAL")).toEqual({ status: "unavailable", reason: "requires_dragging" });
    expect(activityDeliveryAtLevel(mc("m4", "s1", { functioningLevels: [...ALL_LEVELS] }), "PRE_SYMBOLIC")).toEqual({
      status: "unavailable",
      reason: "needs_authored_variant",
    });
  });
});

describe("planSession at NON_VERBAL and PRE_SYMBOLIC (D4)", () => {
  it("skips a template variant and serves an authored activity for the same skill", () => {
    const pack = packOf([
      mc("template-first", "s1", {
        functioningLevels: [...ALL_LEVELS],
        variants: { NON_VERBAL: variant("Standard prompt, now tap.") },
      }),
      mc("authored-second", "s1", {
        functioningLevels: [...ALL_LEVELS],
        variants: { NON_VERBAL: variant("Tap the two blocks.", { authoredBy: "human" }) },
      }),
    ]);
    // rng 0 draws the template first; the planner must move past it.
    const plan = planSession(tutor, ctxAt("NON_VERBAL"), pack, { rng: () => 0 });
    expect(plan.activities.map((a) => a.id)).toEqual(["authored-second"]);
    expect(plan.activities[0]!.prompt).toBe("Tap the two blocks.");
    expect(plan.activities[0]!.tags).toContain("authored_variant");
    expect(plan.unavailable).toEqual([]);
  });

  it("falls back to another difficulty before giving up on a skill", () => {
    const pack = packOf([
      mc("core-template", "s1", {
        functioningLevels: [...ALL_LEVELS],
        variants: { NON_VERBAL: variant("Tap.") },
      }),
      mc(
        "intro-authored",
        "s1",
        {
          functioningLevels: [...ALL_LEVELS],
          variants: { NON_VERBAL: variant("Tap the two blocks.", { authoredBy: "human" }) },
        },
        { difficulty: "intro" },
      ),
    ]);
    const plan = planSession(tutor, ctxAt("NON_VERBAL"), pack, { rng: () => 0 });
    expect(plan.activities.map((a) => a.id)).toEqual(["intro-authored"]);
  });

  it("lists a skill it cannot serve, with an adult-readable reason, and serves the rest", () => {
    const pack = packOf([
      mc("served", "s1", {
        functioningLevels: [...ALL_LEVELS],
        variants: { NON_VERBAL: variant("Tap the two blocks.", { authoredBy: "human" }) },
      }),
      mc("template", "s2", {
        functioningLevels: [...ALL_LEVELS],
        variants: { NON_VERBAL: variant("Tap.") },
      }),
      {
        id: "voice",
        title: "Say it",
        skillId: "s2",
        type: "voice",
        prompt: "Say the number.",
        difficulty: "core",
        expectedAnswer: "two|2",
        adaptations: { functioningLevels: [...ALL_LEVELS] },
      },
    ]);
    const plan = planSession(tutor, ctxAt("NON_VERBAL"), pack, { rng: () => 0 });
    expect(plan.activities.map((a) => a.id)).toEqual(["served"]);
    expect(plan.unavailable).toEqual([
      {
        skillId: "s2",
        functioningLevel: "NON_VERBAL",
        code: "not_adapted_at_level",
        activities: [
          { activityId: "template", reason: "template_variant" },
          { activityId: "voice", reason: "requires_speech" },
        ],
        message:
          "Nothing for this skill has been adapted to this learner's level yet: 1 activity has only a templated version; 1 activity needs a spoken answer.",
      },
    ]);
  });

  it("throws not_adapted_at_level, with every skill's reasons, when nothing can be served", () => {
    const pack = packOf([
      mc("t1", "s1", { functioningLevels: [...ALL_LEVELS], variants: { PRE_SYMBOLIC: variant("Touch.") } }),
      mc("t2", "s2", { functioningLevels: [...ALL_LEVELS], variants: { PRE_SYMBOLIC: variant("Touch.") } }),
      mc("plain", "s3", { functioningLevels: [...ALL_LEVELS] }),
    ]);
    let caught: unknown;
    try {
      planSession(tutor, ctxAt("PRE_SYMBOLIC"), pack, { rng: () => 0 });
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(TutorPolicyError);
    const err = caught as TutorPolicyError;
    expect(err.code).toBe("not_adapted_at_level");
    expect(err.message).toContain("3 skills");
    expect(err.details?.unavailable?.map((u) => [u.skillId, u.activities.map((a) => a.reason)])).toEqual([
      ["s1", ["template_variant"]],
      ["s2", ["template_variant"]],
      ["s3", ["needs_authored_variant"]],
    ]);
  });

  it("still says no_activities_for_level when the pack never claims the level", () => {
    const pack = packOf([mc("std", "s1", { functioningLevels: ["STANDARD", "SUPPORTED"] })]);
    expect(() => planSession(tutor, ctxAt("NON_VERBAL"), pack, { rng: () => 0 })).toThrowError(
      expect.objectContaining({ code: "no_activities_for_level" }),
    );
  });

  it("reports a retrieval skill it cannot serve instead of dropping it silently", () => {
    const pack = packOf([
      mc("template", "s-old", { functioningLevels: [...ALL_LEVELS], variants: { NON_VERBAL: variant("Tap.") } }),
      mc("served", "s-new", {
        functioningLevels: [...ALL_LEVELS],
        variants: { NON_VERBAL: variant("Tap the two blocks.", { authoredBy: "human" }) },
      }),
    ]);
    const ctx: LearnerContext = {
      ...ctxAt("NON_VERBAL"),
      masteryRecords: [
        {
          ...initialMasteryRecord("s-old"),
          mastery: 0.8,
          reps: 3,
          intervalDays: 14,
          lastReviewedAt: new Date(Date.now() - 30 * 86_400_000).toISOString(),
        },
      ],
    };
    const plan = planSession(tutor, ctx, pack, { maxActivities: 4, rng: () => 0 });
    expect(plan.activities.map((a) => a.id)).toEqual(["served"]);
    expect(plan.unavailable.map((u) => u.skillId)).toEqual(["s-old"]);
  });

  it("serves no Yes/No recast and no content-free ▶ at any level", () => {
    const shapes: Activity[] = [
      mc("mc", "s1", { functioningLevels: [...ALL_LEVELS] }),
      {
        id: "dd",
        title: "Sort",
        skillId: "s2",
        type: "drag_drop",
        prompt: "Drag the circle.",
        difficulty: "core",
        choices: [{ id: "circle", label: "Circle", value: "zone" }],
        adaptations: { functioningLevels: [...ALL_LEVELS] },
      },
      {
        id: "match",
        title: "Match",
        skillId: "s3",
        type: "match",
        prompt: "Match the pairs.",
        difficulty: "core",
        choices: [
          { id: "p1", label: "3", value: "three" },
          { id: "p2", label: "5", value: "five" },
        ],
        adaptations: { functioningLevels: [...ALL_LEVELS] },
      },
      {
        id: "voice",
        title: "Say",
        skillId: "s4",
        type: "voice",
        prompt: "Say the number.",
        difficulty: "core",
        expectedAnswer: "five",
        adaptations: { functioningLevels: [...ALL_LEVELS] },
      },
    ];
    for (const level of ALL_LEVELS) {
      let served: Activity[] = [];
      try {
        served = planSession(tutor, ctxAt(level), packOf(shapes), { rng: () => 0 }).activities;
      } catch (err) {
        expect((err as TutorPolicyError).code).toBe("not_adapted_at_level");
      }
      for (const a of served) {
        const labels = (a.choices ?? []).map((c) => c.label);
        expect(labels, `${a.id} at ${level}`).not.toContain("Yes");
        expect(labels, `${a.id} at ${level}`).not.toContain("▶");
        if (a.choices?.some((c) => c.correct === true)) {
          expect(a.choices.some((c) => c.correct !== true), `${a.id} at ${level}`).toBe(true);
        }
      }
    }
  });
});

describe("unavailableSkillMessage", () => {
  it("counts reasons with singular and plural forms", () => {
    expect(
      unavailableSkillMessage([
        { reason: "template_variant" },
        { reason: "template_variant" },
        { reason: "requires_matching" },
      ]),
    ).toBe(
      "Nothing for this skill has been adapted to this learner's level yet: 2 activities have only a templated version; 1 activity needs matching pairs.",
    );
  });
});

describe("LevelVariant v2 (CC6, CT2): the variant's own task replaces the STANDARD one", () => {
  const twoPhotos = [
    { id: "p-drum", label: "drum", correct: true },
    { id: "p-cup", label: "cup", correct: false },
  ];

  it("serves the variant's type, choices, assets, stimulus, evidence claim and scoring", () => {
    const base = mc("base", "s1", undefined, {
      type: "voice",
      expectedAnswer: "drum|a drum",
      stimulus: "A long grade-level passage about a band.",
      assetRefs: ["a-passage"],
      choices: undefined,
    });
    const served = applyLevelVariant(
      base,
      variant("Touch the drum.", {
        authoredBy: "human",
        type: "tap",
        choices: twoPhotos,
        assetRefs: ["sym-drum", "sym-cup"],
        stimulus: "Photo of a drum and a cup.",
        scoring: "prompt_level",
        evidenceClaim: { demand: "recognition", note: "Selects a named object from two photos." },
      }),
      "PRE_SYMBOLIC",
    );
    expect(served.type).toBe("tap");
    expect(served.choices).toEqual(twoPhotos);
    expect(served.assetRefs).toEqual(["sym-drum", "sym-cup"]);
    expect(served.stimulus).toBe("Photo of a drum and a cup.");
    expect(served.prompt).toBe("Photo of a drum and a cup.\n\nTouch the drum.");
    expect(served.scoring).toBe("prompt_level");
    expect(served.evidenceClaim).toBeDefined();
    // The voice answer key keyed a different task, so it is not carried.
    expect(served).not.toHaveProperty("expectedAnswer");
    expect(served.tags).toEqual(["level:pre_symbolic", "authored_variant", "authorship:human"]);
    // The base activity is not changed.
    expect(base.type).toBe("voice");
    expect(base.expectedAnswer).toBe("drum|a drum");
  });

  it("a variant with no v2 fields is the base activity with the variant's prompt, as before", () => {
    const base = mc("plain", "s1", undefined, { scoring: "observational", tags: ["level:standard", "x"] });
    const served = applyLevelVariant(base, variant("Tap two."), "NON_VERBAL");
    expect(served.type).toBe("multiple_choice");
    expect(served.choices).toEqual(choices);
    expect(served.prompt).toBe("Tap two.");
    expect(served.scoring).toBe("observational");
    expect(served.tags).toEqual(["x", "level:non_verbal", "authored_variant", "authorship:template"]);
  });

  it("keeps the expected answer when the type does not change, and an absent scoring stays absent", () => {
    const base = mc("v", "s1", undefined, { type: "voice", expectedAnswer: "two", choices: undefined });
    const served = applyLevelVariant(base, variant("Say or sign two.", { responseMode: "aac_symbol" }), "LOW_VERBAL");
    expect(served.expectedAnswer).toBe("two");
    expect(served).not.toHaveProperty("scoring");
  });

  it("does not repeat a stimulus the variant prompt already carries", () => {
    const base = mc("s", "s1", undefined, { stimulus: "Three apples." });
    expect(applyLevelVariant(base, variant("Three apples. Tap three."), "NON_VERBAL").prompt).toBe("Three apples. Tap three.");
    expect(applyLevelVariant(base, variant("Tap three."), "NON_VERBAL").prompt).toBe("Three apples.\n\nTap three.");
  });

  it("planSession serves a NON_VERBAL learner the variant's own two choices, not the grade-level list", () => {
    const pack = packOf([
      mc("counting", "s1", {
        functioningLevels: [...ALL_LEVELS],
        variants: {
          NON_VERBAL: variant("Tap the drum.", { authoredBy: "human", type: "tap", choices: twoPhotos, scoring: "prompt_level" }),
        },
      }),
    ]);
    const plan = planSession(tutor, ctxAt("NON_VERBAL"), pack, { rng: () => 0 });
    const served = plan.activities[0]!;
    expect(served.type).toBe("tap");
    expect(served.choices!.map((c) => c.label)).toEqual(["drum", "cup"]);
    expect(served.scoring).toBe("prompt_level");
    const standard = planSession(tutor, ctxAt("STANDARD"), pack, { rng: () => 0 }).activities[0]!;
    expect(standard.choices!.map((c) => c.label)).toEqual(["One", "Two", "Three"]);
    expect(standard).not.toHaveProperty("scoring");
  });
});

describe("agent_checked variants (D4 as amended 2026-12-06)", () => {
  const review = {
    writer: "codex:cx4-run-1",
    reviewer: "devin:review-run-1",
    reviewedAt: "2026-12-06T05:00:00Z",
    batch: "cx4-k-math-001",
  };
  const twoChoices = [
    { id: "a", label: "Two", correct: true },
    { id: "b", label: "Five", correct: false },
  ];
  const agentVariant = (extra: Partial<LevelVariant> = {}): LevelVariant =>
    variant("Tap two dots.", { authoredBy: "agent_checked", agentReview: review, choices: twoChoices, ...extra });
  const claimed = (v: LevelVariant): Activity =>
    mc("ag", "s1", { functioningLevels: ["STANDARD", "NON_VERBAL"], variants: { NON_VERBAL: v } }, {
      prompt: "How many dots are on the card that Maya is holding up?",
    });

  it("is served at NON_VERBAL when it passes the level checks, and says how it was checked", () => {
    const a = claimed(agentVariant());
    expect(activityDeliveryAtLevel(a, "NON_VERBAL")).toEqual({ status: "served", via: "authored_variant" });
    const plan = planSession(tutor, ctxAt("NON_VERBAL"), packOf([a]));
    expect(plan.activities[0]!.choices).toEqual(twoChoices);
    expect(plan.activities[0]!.tags).toContain("authorship:agent_checked");
  });

  it("is not served without an independent review record", () => {
    expect(activityDeliveryAtLevel(claimed(agentVariant({ agentReview: undefined })), "NON_VERBAL")).toEqual({
      status: "unavailable",
      reason: "agent_variant_fails_checks",
    });
    const self = agentVariant({ agentReview: { ...review, reviewer: review.writer } });
    expect(activityDeliveryAtLevel(claimed(self), "NON_VERBAL")).toEqual({
      status: "unavailable",
      reason: "agent_variant_fails_checks",
    });
  });

  it("is not served when it repeats the STANDARD prompt or offers the STANDARD choices", () => {
    const repeats = agentVariant({ prompt: "How many dots are on the card that Maya is holding up? Tap one." });
    expect(activityDeliveryAtLevel(claimed(repeats), "NON_VERBAL").status).toBe("unavailable");
    const { choices: _c, ...noChoices } = agentVariant();
    expect(activityDeliveryAtLevel(claimed(noChoices as LevelVariant), "NON_VERBAL")).toEqual({
      status: "unavailable",
      reason: "agent_variant_fails_checks",
    });
  });

  it("a plan with only a failing agent variant says so to the adult", () => {
    const a = claimed(agentVariant({ agentReview: undefined }));
    try {
      planSession(tutor, ctxAt("NON_VERBAL"), packOf([a]));
      expect.unreachable("planSession should refuse");
    } catch (err) {
      expect(err).toBeInstanceOf(TutorPolicyError);
      expect((err as TutorPolicyError).code).toBe("not_adapted_at_level");
      expect(unavailableSkillMessage([{ reason: "agent_variant_fails_checks" }])).toContain(
        "has an agent-written version that fails the level checks",
      );
    }
  });

  it("human and person-reviewed variants are served as before, without the agent checks", () => {
    const human = claimed(variant("How many dots are on the card that Maya is holding up? Tap.", { authoredBy: "human" }));
    expect(activityDeliveryAtLevel(human, "NON_VERBAL")).toEqual({ status: "served", via: "authored_variant" });
  });
});
