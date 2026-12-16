import { describe, expect, it } from "vitest";
import { MATH_TOPIC_MAP, normalizeMathSkillId, resolveMathTopic } from "../src/math-topic-map.js";
import { generateTopicMathScene } from "../src/teaching-topic-generators.js";
import { planLessonActivities, realizeGeneratedLesson } from "../src/generated-activity.js";

describe("math topic map resolver", () => {
  it("includes the supplied 549 topic rows and the extra PreK resolver row", () => {
    expect(MATH_TOPIC_MAP).toHaveLength(550);
    expect(MATH_TOPIC_MAP.some((row) => row.key === "prek.math.notice-quantity")).toBe(true);
  });

  it("normalizes supported CCSS spellings", () => {
    expect(normalizeMathSkillId("ccss-math.3.NF.A.1")).toBe("3.NF.A.1");
    expect(normalizeMathSkillId("ccss.math.3.nf.a.1")).toBe("3.NF.A.1");
    expect(normalizeMathSkillId("CCSS.Math.Content.3.NF.A.1")).toBe("3.NF.A.1");
    expect(normalizeMathSkillId("3.NF.A.1")).toBe("3.NF.A.1");
    expect(normalizeMathSkillId("4.MD.C.5 — Angle measure")).toBe("4.MD.C.5");
    expect(normalizeMathSkillId("ccss-math.HSA.REI.D.11")).toBe("HSA-REI.D.11");
    expect(normalizeMathSkillId("ccss.math.hsa.rei.d.11")).toBe("HSA-REI.D.11");
  });

  it("matches keys and universe ids case-insensitively", () => {
    const row = MATH_TOPIC_MAP.find((candidate) => candidate.universeId.startsWith("u.math."));
    expect(row).toBeDefined();
    expect(normalizeMathSkillId(row!.key.toLowerCase())).toBe(row!.key);
    expect(normalizeMathSkillId(row!.universeId.toUpperCase())).toBe(row!.key);
    expect(resolveMathTopic([row!.universeId.toUpperCase()])).toBe(row);
  });

  it("falls back from a missing trailing-letter standard to its parent", () => {
    const parent = MATH_TOPIC_MAP.find((row) => /^(?:K|[1-8])\.[A-Z]+\.[A-Z]\.\d+$/.test(row.key));
    expect(parent).toBeDefined();
    expect(resolveMathTopic([`${parent!.key}z`])).toBe(parent);
  });

  it("falls back to the first row in a standard cluster", () => {
    const first = MATH_TOPIC_MAP.find((row) => row.key.startsWith("3.NF.A."));
    expect(first).toBeDefined();
    expect(resolveMathTopic(["3.NF.A.999"])).toBe(first);
  });

  it("rejects malformed legacy codes and continues to later IDs", () => {
    expect(normalizeMathSkillId("3.NF.d")).toBeNull();
    expect(resolveMathTopic(["3.NF.d"])).toBeNull();
    const row = MATH_TOPIC_MAP.find((candidate) => candidate.key === "3.NF.A.1");
    expect(resolveMathTopic(["3.NF.d", "ccss-math.3.NF.A.1"])).toBe(row);
  });

  it("B6.9 (4.MD.B.4): renders fractional line plot with halves, fourths, eighths, difference prompt, exact fractions, and zero grade-6 terms", () => {
    const row = resolveMathTopic(["ccss-math.4.MD.B.4"]);
    expect(row).toBeDefined();
    expect(row!.kind).toBe("data_display");
    const spec = row!.spec as { view: string; focus: string; values: number[] };
    expect(spec.view).toBe("line_plot");
    expect(spec.focus).toBe("fraction_difference");
    // Must include halves (0.5), fourths (0.25/0.75), and eighths (0.125/0.375/0.875).
    expect(spec.values).toContain(0.5);
    expect(spec.values).toContain(0.25);
    expect(spec.values).toContain(0.125);
    expect(spec.values).toContain(0.375);
    expect(spec.values).toContain(0.875);

    const seg = generateTopicMathScene(
      {
        kind: "data_display",
        view: "line_plot",
        focus: "fraction_difference",
        values: spec.values,
      },
      "seg-4-md-b-4",
    );
    expect(seg).not.toBeNull();
    const model = seg!.model as {
      beats: { caption: string; why?: string }[];
      guided: { prompt: string; choices: { label: string }[]; feedbackRight: string; hints?: string[] };
      misconception: {
        prompt: string;
        feedbackYes: string;
        feedbackNo: string;
        reteach: { caption: string; why?: string }[];
        fresh: { prompt: string; choices: { label: string }[]; feedbackRight: string };
      };
    };
    const textChunks: string[] = [
      ...model.beats.flatMap((b) => [b.caption, b.why ?? ""]),
      model.guided.prompt,
      ...model.guided.choices.map((c) => c.label),
      model.guided.feedbackRight,
      ...(model.guided.hints ?? []),
      model.misconception.prompt,
      model.misconception.feedbackYes,
      model.misconception.feedbackNo,
      ...model.misconception.reteach.flatMap((b) => [b.caption, b.why ?? ""]),
      model.misconception.fresh.prompt,
      ...model.misconception.fresh.choices.map((c) => c.label),
      model.misconception.fresh.feedbackRight,
    ];
    const allText = textChunks.join("\n");
    expect(model.guided.prompt).toMatch(/difference between the longest and shortest/i);
    expect(allText).not.toMatch(/\b\d+\.\d+\b/);
    expect(allText).not.toMatch(/\b(range|IQR|median)\b/i);
    expect(model.guided.choices.some((c) => c.label === "3/4")).toBe(true);
  });

  it("B6.9 (4.MD.B.4): hand-built K-5 two-action line-plot fixture passes realizeGeneratedLesson (test-only, never reserved)", () => {
    const lesson = {
      title: "Line Plots with Halves, Fourths, and Eighths",
      objective: "Make a line plot to display measurements in halves, fourths, and eighths of a unit, and solve addition and subtraction problems using the plot.",
      why: "Line plots help compare fractional lengths at a glance.",
      already: ["Measure to the nearest eighth inch"],
      byEnd: "Plot fractional measurements and subtract to compare lengths.",
      skillCode: "ccss-math.4.MD.B.4",
      nextUp: "Compare two line plots",
      homeworkTie: null,
      steps: [
        { id: "s1", stage: "ready", kind: "welcome", prompt: "Let's plot and subtract fractional lengths.", hints: [] },
        {
          id: "s2",
          stage: "ready",
          kind: "mcq",
          prompt: "Line plot of ribbon lengths (inches): 1/8 (1 X), 1/4 (2 Xs), 1/2 (1 X), 7/8 (1 X). Which length is the shortest?",
          simplePrompt: "Which ribbon length is shortest?",
          choices: [{ t: "1/8", correct: true }, { t: "1/4" }, { t: "7/8" }],
          reduced: [0, 1],
          hints: ["Compare the fractions on the number line."],
          masteryDelta: 8,
          activity: { template: "choose-answer@1" },
        },
        {
          id: "s3",
          stage: "learn",
          kind: "teach",
          prompt: "Place each measurement at its tick mark, then subtract shortest from longest: 7/8 - 1/8 = 6/8 = 3/4.",
          chunks: ["Line plot (inches): 1/8 (1 X), 1/4 (2 Xs), 1/2 (2 Xs), 3/4 (1 X), 7/8 (1 X).", "7/8 - 1/8 = 6/8 = 3/4."],
          hints: [],
        },
        {
          id: "s4",
          stage: "guided",
          kind: "guided",
          prompt: "Line plot of twig lengths (inches): 1/4 (1 X), 1/2 (2 Xs), 3/4 (1 X), 7/8 (1 X). What is 7/8 - 1/4?",
          simplePrompt: "Find 7/8 - 1/4.",
          choices: [{ t: "5/8", correct: true }, { t: "3/8" }, { t: "6/8" }],
          reduced: [0, 1],
          hints: ["Rewrite 1/4 as 2/8.", "Subtract 7/8 - 2/8."],
          anotherWay: "Count back 2 eighths from 7/8 on the line plot.",
          masteryDelta: 10,
          activity: { template: "work-it-together@1" },
        },
        {
          id: "s5",
          stage: "practice",
          kind: "manipulate",
          difficultyTier: "core",
          prompt: "Place each measured ribbon onto its fractional tick-mark bin on the line plot (1/8, 1/4, 1/2, 7/8).",
          simplePrompt: "Match each ribbon to its tick mark.",
          hints: ["Check the denominator of each fraction."],
          feedbackRight: "Each measurement sits at its exact fraction tick mark.",
          masteryDelta: 12,
          activity: {
            template: "sort-into-groups@1",
            groups: [
              { id: "a", label: "1/8 in" },
              { id: "b", label: "1/4 in" },
              { id: "c", label: "1/2 in" },
            ],
            items: [
              { label: "Bead A: 1/8 inch", group: "a" },
              { label: "Bead B: 2/8 inch", group: "b" },
              { label: "Bead C: 4/8 inch", group: "c" },
              { label: "Bead D: 1/4 inch", group: "b" },
            ],
          },
        },
        {
          id: "s6",
          stage: "practice",
          kind: "ink",
          difficultyTier: "challenge",
          prompt: "Sketch a line plot with marks at 1/8, 3/8, and 7/8, and show 7/8 - 3/8 = 1/2.",
          hints: ["Label eighths evenly between 0 and 1."],
          activity: {
            template: "draw-to-show@1",
            describeInstead: "Describe where you place 1/8, 3/8, and 7/8 and how you subtract.",
          },
        },
        {
          id: "s7",
          stage: "show",
          kind: "mcq",
          isCheck: true,
          prompt: "Line plot of pencil lengths (inches): 1/8 (1 X), 3/8 (2 Xs), 1/2 (1 X), 7/8 (1 X). What is the difference between the longest and shortest pencil?",
          simplePrompt: "Subtract shortest from longest: 7/8 - 1/8.",
          choices: [{ t: "3/4", correct: true }, { t: "5/8" }, { t: "1/2" }],
          reduced: [0, 1],
          hints: ["Subtract 1/8 from 7/8 and simplify 6/8."],
          masteryDelta: 15,
          activity: { template: "choose-answer@1" },
        },
        {
          id: "s8",
          stage: "reflect",
          kind: "reflect",
          prompt: "Which part of fractional line plots feels clearest now?",
          choices: [{ t: "Placing eighths and fourths" }, { t: "Subtracting fractions" }],
          hints: [],
          activity: { template: "look-back@1" },
        },
      ],
    };
    const plan = planLessonActivities({
      subject: "math",
      gradeTarget: "4",
      deliveryLevel: "4",
      accessClass: "standard",
      tutorSlug: "nova",
      objectiveTexts: [lesson.objective],
      seed: "b69-4-md-b-4",
    });
    const twoActionPlan = {
      ...plan,
      slots: plan.slots.map((slot) => {
        if (slot.id === "s5") {
          return { ...slot, kind: "manipulate" as const, template: { id: "sort-into-groups" as const, version: 1 as const } };
        }
        if (slot.id === "s6") {
          return { ...slot, kind: "ink" as const, template: { id: "draw-to-show" as const, version: 1 as const } };
        }
        if (slot.id === "s7") {
          return { ...slot, kind: "mcq" as const, template: { id: "choose-answer" as const, version: 1 as const } };
        }
        return slot;
      }),
    };
    const realized = realizeGeneratedLesson(lesson as never, twoActionPlan, {
      subject: "math",
      gradeTarget: "4",
      deliveryLevel: "4",
      tutorSlug: "nova",
      accessClass: "standard",
    });
    expect(realized.problems).toEqual([]);
    expect(realized.lesson.steps).toHaveLength(8);
    expect(realized.lesson.steps.find((s) => s.id === "s5")?.kind).toBe("manipulate");
  });
});
