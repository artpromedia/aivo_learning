import { describe, it, expect } from "vitest";
import type { Activity } from "@aivo/content-pack";
import {
  transformActivity,
  transformToSupported,
  transformToLowVerbal,
  transformToNonVerbal,
  transformToPreSymbolic,
  isDownhill,
  isUnavailableAtLevel,
  FUNCTIONING_LEVEL_ORDER,
  UNAVAILABLE_AT_LEVEL,
  type FunctioningLevel,
  type LevelTransformResult,
} from "../index.js";

const baseMC: Activity = {
  id: "mc-1",
  title: "Counting apples",
  skillId: "ccss.math.k.cc.b.4",
  type: "multiple_choice",
  prompt: "How many apples are on the tree?",
  difficulty: "core",
  choices: [
    { id: "a", label: "Three apples on the tree", correct: false },
    { id: "b", label: "Four apples on the tree", correct: true },
    { id: "c", label: "Five apples on the tree", correct: false },
    { id: "d", label: "Six apples on the tree", correct: false },
  ],
};

const baseVoice: Activity = {
  id: "v-1",
  title: "Say the word",
  skillId: "ccss.math.k.cc.a.1",
  type: "voice",
  prompt: "Say the number you see.",
  difficulty: "intro",
  expectedAnswer: "five|5",
};

const freeFormVoice: Activity = {
  id: "v-free",
  title: "Tell me about it",
  skillId: "ccss.ela.k.sl.1",
  type: "voice",
  prompt: "Tell me about your favourite animal.",
  difficulty: "intro",
  freeForm: true,
};

const baseDragDrop: Activity = {
  id: "dd-1",
  title: "Sort the shapes",
  skillId: "ccss.math.k.g.b.4",
  type: "drag_drop",
  prompt: "Drag the circle into the matching outline.",
  difficulty: "stretch",
  choices: [{ id: "circle", label: "Circle", value: "circle-zone" }],
};

const baseMatch: Activity = {
  id: "m-1",
  title: "Match the pairs",
  skillId: "ccss.math.k.cc.b.5",
  type: "match",
  prompt: "Match each number to its dots.",
  difficulty: "core",
  choices: [
    { id: "p1", label: "3", value: "three-dots" },
    { id: "p2", label: "5", value: "five-dots" },
  ],
};

const narration: Activity = {
  id: "n-1",
  title: "One touch, one number",
  skillId: "ccss.math.k.cc.b.4",
  type: "narration",
  prompt: "One touch gets one number. I press the first star: one.",
  difficulty: "intro",
};

const singleTarget: Activity = {
  id: "t-1",
  title: "Make the drum play",
  skillId: "early.cause-effect",
  type: "tap",
  prompt: "Tap the drum.",
  difficulty: "intro",
  choices: [{ id: "drum", label: "Drum", correct: true }],
};

function served(result: LevelTransformResult): Activity {
  if (isUnavailableAtLevel(result)) throw new Error(`expected an activity, got ${result.reason}`);
  return result;
}

describe("FUNCTIONING_LEVEL_ORDER", () => {
  it("matches the canonical 5-step ladder", () => {
    expect(FUNCTIONING_LEVEL_ORDER).toEqual([
      "STANDARD",
      "SUPPORTED",
      "LOW_VERBAL",
      "NON_VERBAL",
      "PRE_SYMBOLIC",
    ]);
  });
  it("isDownhill rejects same-level and uphill transforms", () => {
    expect(isDownhill("STANDARD", "STANDARD")).toBe(false);
    expect(isDownhill("PRE_SYMBOLIC", "STANDARD")).toBe(false);
    expect(isDownhill("STANDARD", "LOW_VERBAL")).toBe(true);
  });
});

describe("transformToSupported", () => {
  it("clamps maxOnScreenChoices to ≤3 and turns on subtitles", () => {
    const out = transformToSupported(baseMC);
    expect(out.adaptations?.maxOnScreenChoices).toBe(3);
    expect(out.adaptations?.forceSubtitles).toBe(true);
    expect(out.adaptations?.extraThinkingTimeMs).toBeGreaterThanOrEqual(4_000);
    expect(out.tags).toContain("level:supported");
  });
  it("preserves activity type and choices", () => {
    const out = transformToSupported(baseMC);
    expect(out.type).toBe("multiple_choice");
    expect(out.choices?.length).toBe(4);
  });
});

describe("transformToLowVerbal", () => {
  it("marks a scored voice item unavailable instead of inventing a one-button tap", () => {
    const out = transformToLowVerbal(baseVoice);
    expect(out).toEqual({
      kind: UNAVAILABLE_AT_LEVEL,
      activityId: "v-1",
      skillId: "ccss.math.k.cc.a.1",
      level: "LOW_VERBAL",
      reason: "requires_speech",
    });
  });
  it("keeps a free-form (unscored) voice turn", () => {
    const out = served(transformToLowVerbal(freeFormVoice));
    expect(out.type).toBe("voice");
    expect(out.tags).toContain("level:low_verbal");
  });
  it("keeps every choice label exactly as authored", () => {
    const out = served(transformToLowVerbal(baseMC));
    expect(out.choices).toEqual(baseMC.choices);
    expect(out.choices?.some((c) => c.label.includes("…"))).toBe(false);
  });
  it("keeps distractors that differ only after the 17th character distinct", () => {
    const similar: Activity = {
      ...baseMC,
      choices: [
        { id: "a", label: "The rabbit runs to the barn", correct: true },
        { id: "b", label: "The rabbit runs to the pond", correct: false },
      ],
    };
    const labels = served(transformToLowVerbal(similar)).choices!.map((c) => c.label);
    expect(new Set(labels).size).toBe(2);
  });
  it("lowers the on-screen hint to 2", () => {
    const out = served(transformToLowVerbal(baseMC));
    expect(out.adaptations?.maxOnScreenChoices).toBe(2);
  });
});

describe("transformToNonVerbal", () => {
  it.each([
    ["drag_drop", baseDragDrop, "requires_dragging"],
    ["match", baseMatch, "requires_matching"],
    ["scored voice", baseVoice, "requires_speech"],
    ["free-form voice", freeFormVoice, "requires_speech"],
  ] as const)("marks a %s item unavailable (%s) and never recasts it as Yes/No", (_name, activity, reason) => {
    const out = transformToNonVerbal(activity);
    expect(isUnavailableAtLevel(out)).toBe(true);
    expect(out).toMatchObject({ kind: UNAVAILABLE_AT_LEVEL, level: "NON_VERBAL", reason });
    expect(JSON.stringify(out)).not.toMatch(/"Yes"|"No"/);
  });
  it("keeps the correct choice and one authored distractor, in authored order", () => {
    const out = served(transformToNonVerbal(baseMC));
    expect(out.choices).toEqual([baseMC.choices![0], baseMC.choices![1]]);
    expect(out.choices?.filter((c) => c.correct).length).toBe(1);
    expect(out.adaptations?.reducedMotion).toBe(true);
  });
  it("puts the correct choice where the content put it, not always first", () => {
    const correctFirst: Activity = {
      ...baseMC,
      choices: [
        { id: "x", label: "Four", correct: true },
        { id: "y", label: "Two", correct: false },
        { id: "z", label: "Six", correct: false },
      ],
    };
    expect(served(transformToNonVerbal(correctFirst)).choices!.map((c) => c.id)).toEqual(["x", "y"]);
    expect(served(transformToNonVerbal(baseMC)).choices!.map((c) => c.id)).toEqual(["a", "b"]);
  });
  it("leaves an unscored choice item's choices alone", () => {
    const feelings: Activity = {
      ...baseMC,
      id: "sel-1",
      type: "tap",
      choices: [
        { id: "happy", label: "Happy" },
        { id: "sad", label: "Sad" },
        { id: "calm", label: "Calm" },
      ],
    };
    expect(served(transformToNonVerbal(feelings)).choices).toEqual(feelings.choices);
  });
});

describe("transformToPreSymbolic", () => {
  it("marks a choice between referents unavailable instead of a content-free ▶", () => {
    const out = transformToPreSymbolic(baseMC);
    expect(out).toMatchObject({ kind: UNAVAILABLE_AT_LEVEL, level: "PRE_SYMBOLIC", reason: "needs_authored_variant" });
  });
  it.each([baseVoice, baseDragDrop, baseMatch])("marks $type unavailable", (activity) => {
    expect(isUnavailableAtLevel(transformToPreSymbolic(activity))).toBe(true);
  });
  it("marks a tap with no target unavailable", () => {
    expect(isUnavailableAtLevel(transformToPreSymbolic({ ...singleTarget, choices: [] }))).toBe(true);
    expect(
      isUnavailableAtLevel(transformToPreSymbolic({ ...singleTarget, choices: [{ id: "go", label: "  " }] })),
    ).toBe(true);
  });
  it("keeps a single authored target with its label, scored observationally", () => {
    const out = served(transformToPreSymbolic(singleTarget));
    expect(out.choices).toEqual([{ id: "drum", label: "Drum" }]);
    expect(out.tags).toContain("level:pre_symbolic");
    expect(out.tags).toContain("score:observational");
  });
  it("presents an activity that asks for no answer as authored", () => {
    const out = served(transformToPreSymbolic(narration));
    expect(out.prompt).toBe(narration.prompt);
    expect(out.type).toBe("narration");
    expect(out.tags).toContain("score:observational");
  });
});

describe("transformActivity (composition)", () => {
  it("STANDARD is a no-op apart from default-adaptation merge", () => {
    const out = transformActivity(baseMC, "STANDARD");
    expect(out).toEqual(baseMC);
  });
  it("STANDARD with defaults merges into adaptations", () => {
    const out = served(
      transformActivity(baseMC, "STANDARD", {
        defaultAdaptations: { reducedMotion: true },
      }),
    );
    expect(out.adaptations?.reducedMotion).toBe(true);
  });
  it("a four-choice item has no honest PRE_SYMBOLIC form", () => {
    const out = transformActivity(baseMC, "PRE_SYMBOLIC");
    expect(out).toMatchObject({ kind: UNAVAILABLE_AT_LEVEL, level: "PRE_SYMBOLIC", activityId: "mc-1" });
  });
  it("composes a single target all the way to PRE_SYMBOLIC and drops stale level tags", () => {
    const out = served(transformActivity(singleTarget, "PRE_SYMBOLIC"));
    expect(out.choices).toEqual([{ id: "drum", label: "Drum" }]);
    expect(out.tags).toContain("level:pre_symbolic");
    expect(out.tags).not.toContain("level:supported");
    expect(out.tags).not.toContain("level:low_verbal");
    expect(out.tags).not.toContain("level:non_verbal");
  });
  it("LOW_VERBAL stops short and keeps the authored item", () => {
    const out = served(transformActivity(baseMC, "LOW_VERBAL"));
    expect(out.type).toBe("multiple_choice");
    expect(out.choices).toEqual(baseMC.choices);
    expect(out.tags).toContain("level:low_verbal");
  });
  it("stamps the requested level on a marker raised further up the ladder", () => {
    const out = transformActivity(baseVoice, "NON_VERBAL");
    expect(out).toMatchObject({ kind: UNAVAILABLE_AT_LEVEL, level: "NON_VERBAL", reason: "requires_speech" });
  });
});

// ---------------------------------------------------------------------------
// A constant answer can never be correct across content (CC1, audit CT4).
//
// Before CC1 the NON_VERBAL transform made "Yes" the correct answer to every
// drag-and-drop, matching and voice item, and a learner who always tapped
// "Yes" scored 100%. These properties hold for every level and every item in
// a corpus whose authored answers vary in label, position and type.
// ---------------------------------------------------------------------------

const LEVELS: readonly FunctioningLevel[] = FUNCTIONING_LEVEL_ORDER;
const NUMBER_WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"];

function buildCorpus(): Activity[] {
  const out: Activity[] = [baseMC, baseVoice, freeFormVoice, baseDragDrop, baseMatch, narration, singleTarget];
  for (let n = 0; n < 40; n += 1) {
    const size = 2 + (n % 4); // 2 to 5 choices
    const correctAt = (n * 7) % size; // the correct position moves with the content
    const choices = Array.from({ length: size }, (_, i) => ({
      id: `c${n}-${i}`,
      label: `${NUMBER_WORDS[(n + i) % 10]} ${i % 2 === 0 ? "blocks in the tower" : "counters"}`,
      correct: i === correctAt,
    }));
    out.push({
      id: `gen-${n}`,
      title: `Generated ${n}`,
      skillId: `skill.${n % 5}`,
      type: n % 2 === 0 ? "multiple_choice" : "tap",
      prompt: `How many? (${n})`,
      difficulty: "core",
      choices,
    });
    out.push({
      id: `gen-voice-${n}`,
      title: `Say ${n}`,
      skillId: `skill.${n % 5}`,
      type: "voice",
      prompt: "Say the number.",
      difficulty: "core",
      expectedAnswer: n % 3 === 0 ? NUMBER_WORDS[n % 10] : `${NUMBER_WORDS[n % 10]}|${n % 10}`,
    });
    out.push({
      id: `gen-dd-${n}`,
      title: `Drag ${n}`,
      skillId: `skill.${n % 5}`,
      type: n % 2 === 0 ? "drag_drop" : "match",
      prompt: "Put each one where it goes.",
      difficulty: "core",
      choices: choices.map((c) => ({ id: c.id, label: c.label, value: `zone-${c.id}` })),
    });
  }
  return out;
}

const corpus = buildCorpus();

function scored(a: Activity): boolean {
  return (a.choices ?? []).some((c) => c.correct === true);
}

describe("a constant answer can never be correct across content", () => {
  it.each(LEVELS)("at %s no transform marks a choice correct that the author did not", (level) => {
    for (const authored of corpus) {
      const out = transformActivity(authored, level);
      if (isUnavailableAtLevel(out)) continue;
      const authoredById = new Map((authored.choices ?? []).map((c) => [c.id, c]));
      for (const c of out.choices ?? []) {
        const original = authoredById.get(c.id);
        expect(original, `${authored.id}: choice ${c.id} was not authored`).toBeDefined();
        expect(c.label, `${authored.id}: label of ${c.id} changed`).toBe(original!.label);
        if (c.correct === true) expect(original!.correct, `${authored.id}: ${c.id} made correct`).toBe(true);
      }
      if (authored.type === "voice") expect(out.type).toBe("voice");
    }
  });

  it.each(LEVELS)("at %s a scored item keeps a wrong choice or is not served", (level) => {
    for (const authored of corpus) {
      if (!scored(authored) || !(authored.choices ?? []).some((c) => c.correct !== true)) continue;
      const out = transformActivity(authored, level);
      if (isUnavailableAtLevel(out)) continue;
      const choices = out.choices ?? [];
      if (!scored(out)) {
        // Only observational scoring may drop the answer key.
        expect(out.tags).toContain("score:observational");
        continue;
      }
      expect(choices.some((c) => c.correct !== true), `${authored.id} at ${level}`).toBe(true);
    }
  });

  it.each(LEVELS)("at %s no constant strategy scores 100%%", (level) => {
    const items = corpus
      .map((a) => transformActivity(a, level))
      .filter((r): r is Activity => !isUnavailableAtLevel(r) && scored(r));
    if (level === "PRE_SYMBOLIC") {
      // Observational scoring only: nothing is marked correct at all.
      expect(items).toEqual([]);
      return;
    }
    expect(items.length).toBeGreaterThan(0);
    const strategies: Record<string, (choices: NonNullable<Activity["choices"]>) => string | undefined> = {
      "always Yes": (cs) => cs.find((c) => c.label === "Yes")?.id,
      "always the first choice": (cs) => cs[0]?.id,
      "always the second choice": (cs) => cs[1]?.id,
      "always the last choice": (cs) => cs[cs.length - 1]?.id,
    };
    for (const [name, pick] of Object.entries(strategies)) {
      const right = items.filter((a) => {
        const id = pick(a.choices!);
        return a.choices!.some((c) => c.id === id && c.correct === true);
      }).length;
      expect(right, `${name} at ${level}: ${right}/${items.length}`).toBeLessThan(items.length);
    }
  });

  it.each(LEVELS)("at %s no served item offers a Yes/No the author did not write", (level) => {
    for (const authored of corpus) {
      const out = transformActivity(authored, level);
      if (isUnavailableAtLevel(out)) continue;
      const labels = (out.choices ?? []).map((c) => c.label);
      expect(labels).not.toContain("Yes");
      expect(labels).not.toContain("No");
      expect(labels).not.toContain("▶");
    }
  });

  it("serves no drag-and-drop, matching or voice item below LOW_VERBAL", () => {
    for (const authored of corpus.filter((a) => ["drag_drop", "match", "voice"].includes(a.type))) {
      expect(isUnavailableAtLevel(transformActivity(authored, "NON_VERBAL"))).toBe(true);
      expect(isUnavailableAtLevel(transformActivity(authored, "PRE_SYMBOLIC"))).toBe(true);
    }
  });
});
