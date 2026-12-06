/**
 * CC6 part 3 (audit CT6): speech, SEL, executive-function and life-skills
 * responses that no key can check are served as observational, never as an
 * accuracy item; keyed choices keep accuracy; prompt_level is only authored.
 */
import { describe, it, expect } from "vitest";
import { OBSERVATIONAL_BY_DEFAULT_SUBJECTS, planSession, servedScoring, type LearnerContext } from "../index.js";
import { defineTutor, type TutorDefinition, NO_MEMORY, standardActionPolicy } from "@aivo/tutor-sdk";
import type { Activity, ContentPack } from "@aivo/content-pack";

const keyed = [
  { id: "c1", label: "Calm", correct: true },
  { id: "c2", label: "Angry", correct: false },
];

function act(id: string, type: Activity["type"], extra: Partial<Activity> = {}): Activity {
  return { id, title: id, skillId: `s-${id}`, type, prompt: `Prompt ${id}`, difficulty: "core", ...extra };
}

describe("servedScoring", () => {
  it("covers exactly the four subjects with no answer checker", () => {
    expect([...OBSERVATIONAL_BY_DEFAULT_SUBJECTS].sort()).toEqual(["executive_function", "life_skills", "sel", "speech"]);
  });

  it("authored scoring wins, including prompt_level and accuracy", () => {
    expect(servedScoring(act("a", "voice", { scoring: "prompt_level" }), "speech")).toBe("prompt_level");
    expect(servedScoring(act("b", "voice", { scoring: "accuracy" }), "sel")).toBe("accuracy");
  });

  it.each(OBSERVATIONAL_BY_DEFAULT_SUBJECTS)("%s: voice and drawing responses are observational", (subject) => {
    expect(servedScoring(act("v", "voice", { expectedAnswer: "I feel calm" }), subject)).toBe("observational");
    expect(servedScoring(act("d", "draw"), subject)).toBe("observational");
  });

  it.each(OBSERVATIONAL_BY_DEFAULT_SUBJECTS)("%s: a choice, drag or match item with no correct choice is observational", (subject) => {
    for (const type of ["multiple_choice", "tap", "drag_drop", "match"] as const) {
      expect(servedScoring(act("u", type, { choices: [{ id: "x", label: "X" }] }), subject)).toBe("observational");
      expect(servedScoring(act("n", type), subject)).toBe("observational");
    }
  });

  it.each(OBSERVATIONAL_BY_DEFAULT_SUBJECTS)("%s: a keyed choice item keeps accuracy", (subject) => {
    expect(servedScoring(act("k", "multiple_choice", { choices: keyed }), subject)).toBeUndefined();
    expect(servedScoring(act("t", "tap", { choices: keyed }), subject)).toBeUndefined();
  });

  it("an activity that asks for no response is not scored", () => {
    for (const type of ["narration", "video", "audio"] as const) {
      expect(servedScoring(act("p", type), "sel")).toBeUndefined();
    }
  });

  it("other subjects are unchanged", () => {
    expect(servedScoring(act("m", "voice", { expectedAnswer: "4" }), "math")).toBeUndefined();
    expect(servedScoring(act("w", "draw"), "writing")).toBeUndefined();
  });

  it("an activity the PRE_SYMBOLIC transform served is observational in every subject", () => {
    expect(servedScoring(act("ps", "tap", { tags: ["level:pre_symbolic", "score:observational"] }), "math")).toBe(
      "observational",
    );
  });
});

describe("planSession serves the scoring mode", () => {
  const tutor: TutorDefinition = defineTutor({
    id: "sel-coach@1.0.0",
    schemaVersion: 1,
    persona: { id: "sel-coach", name: "Coach", tagline: "Let's talk feelings.", voiceStyle: "calm", locale: "en-US" },
    capabilities: ["chat"],
    subjects: ["sel"],
    gradeBands: ["K", "1", "2"],
    functioningLevels: ["STANDARD", "SUPPORTED"],
    skillGraphRefs: ["casel.k"],
    defaultContentPackRefs: ["sel-k"],
    toolset: ["get_learner_snapshot"],
    actionPolicy: standardActionPolicy(),
    memoryPolicy: NO_MEMORY,
    policy: { requiresConsent: false, requirePiiScrubbing: true },
  });

  function pack(subject: string, activities: Activity[]): ContentPack {
    return {
      id: "sel-k",
      title: "SEL K",
      version: "1.0.0",
      schemaVersion: 1,
      subject,
      gradeBand: "K",
      skillGraphRefs: ["casel.k"],
      publisher: { name: "AIVO" },
      license: "Proprietary",
      publishedAt: "2026-08-01T00:00:00Z",
      assets: [],
      activities,
    } as ContentPack;
  }

  const ctx: LearnerContext = { learnerId: "l-1", functioningLevel: "STANDARD", masteryRecords: [], recentOutcomes: [] };

  it("a SEL voice response is served observational and a keyed choice is not", () => {
    const plan = planSession(
      tutor,
      ctx,
      pack("sel", [act("voice", "voice", { expectedAnswer: "I feel calm" }), act("mc", "multiple_choice", { choices: keyed })]),
      { seed: 1 },
    );
    const byId = Object.fromEntries(plan.activities.map((a) => [a.id, a]));
    expect(byId.voice?.scoring).toBe("observational");
    expect(byId.mc).toBeDefined();
    expect(byId.mc?.scoring).toBeUndefined();
  });

  it("the same voice activity in a math pack keeps no scoring field", () => {
    const plan = planSession(tutor, ctx, pack("math", [act("voice", "voice", { expectedAnswer: "4" })]), { seed: 1 });
    expect(plan.activities[0]?.scoring).toBeUndefined();
  });
});
