/**
 * TEST FIXTURE — a synthetic, objective-coherent content pack (PF03).
 *
 * The starter Nova K pack is a skill SAMPLER: its instruction teaches
 * K.CC.B.4 while its practice/transfer items teach a dozen other skills,
 * so objective-bound planning (correctly) refuses it. Planner/route tests
 * need a pack that can teach ONE objective through the whole loop; this
 * fixture is that pack. It is never registered, seeded or served at
 * runtime — fixtures are not runtime fallbacks.
 *
 * Activities carry the reviewed metadata the planner reads:
 * `representation:<kind>` and `context:<family>` tags, and per-level
 * variants for the high-support levels.
 */
import type { Activity, ContentPack } from "@aivo/content-pack";

export const FIXTURE_SKILL = "ccss-math.K.CC.B.4";
/** A real graph prerequisite of FIXTURE_SKILL is not required by tests. */
export const FIXTURE_OTHER_SKILL = "ccss-math.K.OA.A.2";

const ALL_LEVELS = ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"] as const;

function mc(
  id: string,
  phase: Activity["phase"],
  tags: string[],
  over: Partial<Activity> = {},
): Activity {
  return {
    id,
    title: `Fixture ${id}`,
    skillId: FIXTURE_SKILL,
    type: "multiple_choice",
    phase,
    prompt: `Fixture prompt ${id}`,
    difficulty: "core",
    choices: [
      { id: "c1", label: "3", correct: false },
      { id: "c2", label: "4", correct: true },
    ],
    tags,
    adaptations: {
      functioningLevels: [...ALL_LEVELS],
      variants: {
        LOW_VERBAL: { prompt: `Point: ${id}`, responseMode: "selection", supports: ["fewer choices"] },
        NON_VERBAL: { prompt: `Touch: ${id}`, responseMode: "selection", supports: ["picture choices"] },
        PRE_SYMBOLIC: { prompt: `Partner: ${id}`, responseMode: "selection", supports: ["real objects"] },
      },
    },
    ...over,
  };
}

/** Build the fixture pack (fresh copy per call). */
export function objectiveFixturePack(overrides: Partial<ContentPack> = {}): ContentPack {
  const activities: Activity[] = [
    {
      ...mc("fx-inst-01", "instruction", ["representation:pictorial", "context:space"]),
      type: "narration",
      choices: undefined,
    },
    {
      ...mc("fx-inst-02", "instruction", ["representation:pictorial", "context:space"]),
      type: "video",
      choices: undefined,
    },
    mc("fx-guided-01", "guided_practice", ["representation:concrete", "context:space"], { difficulty: "intro" }),
    mc("fx-guided-02", "guided_practice", ["representation:pictorial", "context:space"]),
    mc("fx-ind-01", "independent_practice", ["representation:pictorial", "context:space"]),
    mc("fx-ind-02", "independent_practice", ["representation:abstract", "context:space"]),
    mc("fx-form-01", "formative_check", ["representation:pictorial", "context:space"]),
    mc("fx-sum-01", "summative", ["representation:abstract", "context:space"]),
    mc("fx-trans-01", "transfer", ["representation:abstract", "context:kitchen"]),
    mc("fx-trans-02", "transfer", ["representation:pictorial", "context:garden"]),
    mc("fx-reteach-01", "reteach", ["representation:concrete", "context:space"]),
    // A verbal-only item on the objective skill (no level variants): Q03.
    {
      ...mc("fx-voice-01", "independent_practice", ["representation:verbal", "context:space"]),
      type: "voice",
      choices: undefined,
      expectedAnswer: "four",
      adaptations: { functioningLevels: ["STANDARD", "SUPPORTED"] },
    },
    // Another skill's content in the SAME phases, listed FIRST so a phase-
    // only composer would pick it (Q06).
    { ...mc("fx-other-inst", "instruction", []), skillId: FIXTURE_OTHER_SKILL, type: "narration", choices: undefined },
    { ...mc("fx-other-ind", "independent_practice", []), skillId: FIXTURE_OTHER_SKILL },
    { ...mc("fx-other-trans", "transfer", []), skillId: FIXTURE_OTHER_SKILL },
  ];
  // Other-skill items first so phase-only selection would pick them.
  activities.sort((a, b) => Number(b.skillId === FIXTURE_OTHER_SKILL) - Number(a.skillId === FIXTURE_OTHER_SKILL));
  return {
    id: "test-fixture-nova-k-objective",
    title: "Fixture — one objective, full loop",
    version: "1.0.0-fixture",
    schemaVersion: 1,
    subject: "math",
    gradeBand: "K",
    skillGraphRefs: ["ccss-math-k"],
    publisher: { name: "test", email: "test@example.invalid" },
    license: "test-only",
    publishedAt: "2026-01-01T00:00:00Z",
    activities,
    assets: [],
    ...overrides,
  } as unknown as ContentPack;
}
