/**
 * REQUIRED MUTATION TEST 5 (design handoff rule 3): a learner's interests may
 * change how a lesson READS and nothing else.
 *
 * The same session is planned twice with the same deterministic rng, once
 * with a strong interest profile and once with none, and everything except
 * the placeholder-bearing display strings is deep-compared. Activity id,
 * skillId, difficulty, type, phase, rubric, asset refs, expected answers,
 * choice ids and correctness, the per-skill rationale, and every other field
 * the plan carries must be byte-identical. A theme that reached any of them
 * would be a theme that changed what the learner is being taught or how it is
 * scored, and this test fails the moment that happens.
 *
 * It also asserts the opposite direction: the themed run really did rewrite
 * the authored `{{noun}}` / `{{verb}}` copy. Without that the whole file
 * could pass by theming nothing at all.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import type { Activity, ContentPack } from "@aivo/content-pack";
import type { LearnerInterestProfile } from "@aivo/special-interest-engine";
import { planSession, type LearnerContext, type SessionPlan } from "@aivo/tutor-runtime";
import { getTutorDefinition } from "../src/modes/registry.js";

const SKILL_A = "ccss.math.k.cc.a.1";
const SKILL_B = "ccss.math.k.cc.a.2";

/**
 * Deterministic rng. A constant keeps both runs on the same pick even though
 * the themed run draws extra numbers while filling placeholders, which a
 * seeded sequence would not survive.
 */
const rng = () => 0;

/** Strong, unambiguous interest so a theme is certain to be picked. */
const dinoProfile: LearnerInterestProfile = {
  learnerId: "learner-1",
  signals: [
    {
      slug: "dinosaurs",
      source: "caregiver_intake",
      polarity: 1,
      confidence: 1,
      observedAt: new Date().toISOString(),
    },
  ],
};

function pack(): ContentPack {
  return {
    id: "invariant-pack",
    title: "Invariant Pack",
    version: "1.0.0",
    schemaVersion: 1,
    subject: "math",
    gradeBand: "K",
    skillGraphRefs: ["ccss-math-k"],
    publisher: { name: "AIVO" },
    license: "Proprietary",
    publishedAt: "2026-01-01T00:00:00Z",
    assets: [],
    activities: [
      {
        id: "act-placeholders",
        title: "Count the {{noun}}",
        skillId: SKILL_A,
        type: "multiple_choice",
        prompt: "How many {{noun}} can you {{verb}}?",
        difficulty: "core",
        phase: "guided_practice",
        assetRefs: [],
        tags: ["authored", "unit:counting"],
        rubric: { criteria: [{ id: "c1", label: "Counts to 10", weight: 1 }] },
        choices: [
          { id: "choice-1", label: "One {{noun}}", correct: true },
          { id: "choice-2", label: "Two", correct: false },
        ],
      },
      {
        id: "act-plain",
        title: "Say the number",
        skillId: SKILL_B,
        type: "voice",
        prompt: "Say how many blocks there are.",
        expectedAnswer: "three|3",
        difficulty: "core",
        phase: "independent_practice",
        tags: ["authored"],
      },
    ] as Activity[],
  };
}

function planFor(interestProfile?: LearnerInterestProfile): SessionPlan {
  const def = getTutorDefinition("nova");
  assert.ok(def, "nova must be in the tutor registry");
  const ctx: LearnerContext = {
    learnerId: "learner-1",
    functioningLevel: "STANDARD",
    masteryRecords: [],
    recentOutcomes: [],
    interestProfile,
  };
  return planSession(def!, ctx, pack(), { maxActivities: 4, rng });
}

/**
 * Strip exactly what a theme is allowed to touch: the authored display
 * strings and the `themed:<slug>` provenance tag. Everything left over is the
 * part of the plan that must not vary. Removing whole keys (rather than
 * listing the ones to compare) keeps the assertion honest as the Activity
 * type grows: a new standards or curriculum field is compared automatically.
 */
function nonDisplaySurface(plan: SessionPlan) {
  return {
    ...plan,
    activities: plan.activities.map((activity) => {
      const { title, prompt, choices, tags, ...rest } = activity as Activity & {
        [key: string]: unknown;
      };
      void title;
      void prompt;
      return {
        ...rest,
        choices: choices?.map(({ label, ...choice }) => {
          void label;
          return choice;
        }),
        tags: (tags ?? []).filter((tag) => !tag.startsWith("themed:")),
      };
    }),
  };
}

describe("interest theming never changes what is taught", () => {
  const themed = planFor(dinoProfile);
  const plain = planFor(undefined);

  it("actually themed the run under test", () => {
    // Guards the rest of the file: without a real theme every comparison
    // below would be trivially true.
    assert.ok(
      themed.activities[0].tags?.includes("themed:dinosaurs"),
      "expected the interest engine to pick the dinosaurs theme",
    );
    assert.notEqual(themed.activities[0].prompt, plain.activities[0].prompt);
    assert.ok(plain.activities[0].prompt.includes("{{noun}}"));
    assert.ok(!themed.activities[0].prompt.includes("{{noun}}"));
    assert.ok(!themed.activities[0].prompt.includes("{{verb}}"));
  });

  it("is byte-identical everywhere except the placeholder-bearing copy", () => {
    assert.deepEqual(nonDisplaySurface(themed), nonDisplaySurface(plain));
  });

  it("keeps the plan envelope identical", () => {
    assert.equal(themed.tutorId, plain.tutorId);
    assert.equal(themed.learnerId, plain.learnerId);
    assert.equal(themed.functioningLevel, plain.functioningLevel);
    assert.equal(themed.activities.length, plain.activities.length);
  });

  it("keeps the per-skill rationale identical", () => {
    // The rationale carries the skill ids and why each was scheduled: the
    // instructional decision itself, which no interest may influence.
    assert.deepEqual(themed.rationale, plain.rationale);
  });

  it("keeps activity identity, skill and difficulty identical", () => {
    for (let i = 0; i < plain.activities.length; i += 1) {
      const t = themed.activities[i];
      const p = plain.activities[i];
      assert.equal(t.id, p.id);
      assert.equal(t.skillId, p.skillId);
      assert.equal(t.difficulty, p.difficulty);
      assert.equal(t.type, p.type);
      assert.equal(t.phase, p.phase);
      assert.deepEqual(t.rubric, p.rubric);
      assert.deepEqual(t.assetRefs, p.assetRefs);
      assert.equal(t.expectedAnswer, p.expectedAnswer);
    }
  });

  it("keeps choice ids and correctness identical", () => {
    for (let i = 0; i < plain.activities.length; i += 1) {
      const t = themed.activities[i].choices ?? [];
      const p = plain.activities[i].choices ?? [];
      assert.equal(t.length, p.length);
      for (let c = 0; c < p.length; c += 1) {
        assert.equal(t[c].id, p[c].id);
        assert.equal(t[c].correct, p[c].correct);
        assert.equal(t[c].value, p[c].value);
      }
    }
  });

  it("leaves an activity with no authored placeholders completely untouched", () => {
    const t = themed.activities.find((a) => a.id === "act-plain");
    const p = plain.activities.find((a) => a.id === "act-plain");
    assert.ok(t && p);
    // Including the display strings and the tag list: nothing to theme means
    // nothing changes, not even the provenance tag.
    assert.deepEqual(t, p);
  });
});
