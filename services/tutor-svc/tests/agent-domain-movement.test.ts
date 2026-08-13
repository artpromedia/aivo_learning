/**
 * All-Tutors Agentic Program — adapt_movement_activity executor tests.
 *
 * The adapter must be deterministic, honest about profiles it cannot read,
 * bounded for the turn prompt, and table-only: authored variants selected
 * by access-need category, never the standard form while the access
 * profile is active, never above moderate intensity on that track, and
 * never a word of the learner's goal text or any condition name in the
 * output.
 *
 * Imported directly (not via src/agent/tools.js) so this suite does not
 * depend on sibling domain modules still being written.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { buildDapeProfileSummary, DAPE_CATEGORY_LABELS } from "@aivo/scoring";
import {
  adaptMovementActivity,
  ADAPT_MOVEMENT_ACTIVITY_SCHEMA,
  MOVEMENT_ADAPTATION_TABLE,
} from "../src/agent/domain/movement-adaptation.js";
import type { DomainToolContext } from "../src/agent/tools.js";
import type { LessonObservation } from "../src/agent/orchestrator.js";

function ctxWith(brain?: Record<string, unknown>): DomainToolContext {
  const observation: LessonObservation = {
    beatIndex: 2,
    totalBeats: 8,
    beatKind: "guided",
    beatKinds: ["welcome", "goal", "micro", "example", "guided", "guided", "check", "celebrate"],
    prompt: "Time to move! Which activity should we try?",
    learnerResponse: "jumping!",
    isCorrect: true,
    skillId: "pe.k.movement.1",
  };
  return { learnerId: "11111111-1111-4111-8111-111111111111", observation, brain };
}

const profileWith = (
  categoryIds: string[],
  extra: Record<string, unknown> = {},
): Record<string, unknown> => ({
  dape_profile: {
    active: true,
    source: "goal",
    categories: categoryIds.map((id, i) => ({
      id,
      label: `label ${i}`,
      goalCount: categoryIds.length - i,
    })),
    totalMotorGoals: categoryIds.length,
    ...extra,
  },
});

interface Adaptation {
  for_category: string;
  variant: string;
  rationale: string;
}

const okDape = (r: Record<string, unknown>): Adaptation[] => {
  assert.equal(r.error, undefined);
  assert.equal(r.track, "dape");
  return r.adaptations as Adaptation[];
};

// Condition names and clinical vocabulary that must never appear in the
// module or its output — the tool speaks in movement terms only.
const CLINICAL =
  /\b(autis\w*|adhd|cerebral|palsy|epilep\w*|seizure\w*|diagnos\w*|disorder\w*|syndrome\w*|disabilit\w*|impair\w*|deficit\w*|paralys\w*|wheelchair|injur\w*|medicat\w*|therapist|prescri\w*)\b/i;

describe("adapt_movement_activity schema", () => {
  it("advertises a closed object schema requiring activity", () => {
    const params = ADAPT_MOVEMENT_ACTIVITY_SCHEMA.parameters as {
      type: string;
      required: string[];
      properties: Record<string, { enum?: string[] }>;
    };
    assert.equal(params.type, "object");
    assert.equal(ADAPT_MOVEMENT_ACTIVITY_SCHEMA.parameters.additionalProperties, false);
    assert.deepEqual(params.required, ["activity"]);
    assert.deepEqual(params.properties.environment.enum, ["classroom", "gym", "home", "outdoor"]);
    assert.deepEqual(params.properties.intensity.enum, ["low", "moderate", "high"]);
    assert.match(ADAPT_MOVEMENT_ACTIVITY_SCHEMA.description, /refuses/i);
    assert.match(ADAPT_MOVEMENT_ACTIVITY_SCHEMA.description, /never the standard form/i);
  });
});

describe("adapt_movement_activity standard track", () => {
  it("returns the base form with the exact no-profile note when brain is absent", () => {
    const result = adaptMovementActivity({ activity: "jumping jacks" }, ctxWith());
    assert.equal(result.error, undefined);
    assert.equal(result.track, "standard");
    assert.equal(result.activity, "Jumping Jacks");
    assert.equal(result.variant, MOVEMENT_ADAPTATION_TABLE[0].base);
    assert.equal(result.note, "no DAPE/access profile on record — standard track");
    assert.equal(result.adaptations, undefined);
    assert.equal((result.safety_notes as string[]).length, 3);
  });

  it("treats an inactive dape_profile as no profile", () => {
    const brain = {
      dape_profile: { active: false, source: "none", categories: [], totalMotorGoals: 0 },
    };
    const result = adaptMovementActivity({ activity: "stretching" }, ctxWith(brain));
    assert.equal(result.track, "standard");
    assert.equal(result.note, "no DAPE/access profile on record — standard track");
  });

  it("allows high intensity on the standard track", () => {
    const result = adaptMovementActivity({ activity: "relay race", intensity: "high" }, ctxWith());
    assert.equal(result.track, "standard");
    assert.equal(result.intensity, "high");
    assert.equal(result.intensity_note, undefined);
  });
});

describe("adapt_movement_activity dape track", () => {
  it("selects authored variants for the profile's categories, in profile order", () => {
    const result = adaptMovementActivity(
      { activity: "stretching" },
      ctxWith(profileWith(["balance", "midline_crossing"])),
    );
    const adaptations = okDape(result);
    assert.deepEqual(
      adaptations.map((a) => a.for_category),
      ["balance", "midline_crossing"],
    );
    const stretching = MOVEMENT_ADAPTATION_TABLE.find((e) => e.id === "stretching")!;
    assert.equal(adaptations[0].variant, stretching.variants.balance!.variant);
    assert.equal(adaptations[1].rationale, stretching.variants.midline_crossing!.rationale);
    assert.equal(result.source, "authored adaptation table + learner access profile");
    assert.equal((result.safety_notes as string[]).length, 3);
  });

  it("accepts a profile built by the real buildDapeProfileSummary", () => {
    const summary = buildDapeProfileSummary(
      [{ id: "g1", domain: "motor", goalText: "maintain standing balance during transitions" }],
      [],
    );
    assert.equal(summary.active, true);
    const result = adaptMovementActivity(
      { activity: "balance beam" },
      ctxWith({ dape_profile: summary as unknown as Record<string, unknown> }),
    );
    const adaptations = okDape(result);
    assert.equal(result.activity, "Balance Line Walk");
    assert.ok(adaptations.some((a) => a.for_category === "balance"));
  });

  it("never surfaces the base form anywhere in a dape-track payload", () => {
    const allCategories = Object.keys(DAPE_CATEGORY_LABELS);
    for (const entry of MOVEMENT_ADAPTATION_TABLE) {
      const result = adaptMovementActivity(
        { activity: entry.name },
        ctxWith(profileWith(allCategories)),
      );
      const adaptations = okDape(result);
      assert.equal(result.variant, undefined, `${entry.id} leaked a top-level variant`);
      assert.equal(result.note, undefined, `${entry.id} leaked the standard-track note`);
      assert.ok(
        !JSON.stringify(result).includes(entry.base),
        `${entry.id} echoed its standard form on the dape track`,
      );
      assert.ok(adaptations.length >= 1 && adaptations.length <= 4);
    }
  });

  it("clamps high intensity to moderate with a note; low passes through", () => {
    const brain = profileWith(["heavy_work"]);
    const high = adaptMovementActivity({ activity: "wall push-ups", intensity: "high" }, ctxWith(brain));
    okDape(high);
    assert.equal(high.intensity, "moderate");
    assert.ok(typeof high.intensity_note === "string" && high.intensity_note.includes("moderate"));

    const low = adaptMovementActivity({ activity: "wall push-ups", intensity: "low" }, ctxWith(brain));
    okDape(low);
    assert.equal(low.intensity, "low");
    assert.equal(low.intensity_note, undefined);
  });

  it("caps adaptations at 4 even when more categories match", () => {
    const result = adaptMovementActivity(
      { activity: "freeze dance" },
      ctxWith(
        profileWith(["locomotor", "balance", "vestibular", "heavy_work", "midline_crossing", "fine_motor"]),
      ),
    );
    const adaptations = okDape(result);
    assert.equal(adaptations.length, 4);
    // Profile order = goal priority: the first four categories survive.
    assert.deepEqual(
      adaptations.map((a) => a.for_category),
      ["locomotor", "balance", "vestibular", "heavy_work"],
    );
  });

  it("skips categories the activity has no variant for, keeping the ones it has", () => {
    const result = adaptMovementActivity(
      { activity: "jump rope" },
      ctxWith(profileWith(["handwriting_prep", "balance"])),
    );
    const adaptations = okDape(result);
    assert.deepEqual(adaptations.map((a) => a.for_category), ["balance"]);
  });
});

describe("adapt_movement_activity honest failures", () => {
  it("requires a non-empty activity", () => {
    for (const activity of [undefined, "", "   ", 42, null, ["jacks"]]) {
      const result = adaptMovementActivity(
        { activity } as Record<string, unknown>,
        ctxWith(),
      );
      assert.ok(typeof result.error === "string" && result.error.includes("activity is required"));
    }
  });

  it("refuses invalid environment and intensity values", () => {
    const env = adaptMovementActivity({ activity: "stretching", environment: "pool" }, ctxWith());
    assert.ok(typeof env.error === "string" && env.error.includes("environment"));
    const intensity = adaptMovementActivity(
      { activity: "stretching", intensity: "extreme" },
      ctxWith(),
    );
    assert.ok(typeof intensity.error === "string" && intensity.error.includes("intensity"));
  });

  it("lists the supported activities for an unknown one", () => {
    const result = adaptMovementActivity({ activity: "underwater basket weaving" }, ctxWith());
    assert.ok(typeof result.error === "string");
    assert.ok((result.error as string).includes("supported:"));
    assert.ok((result.error as string).includes("jumping jacks"));
    assert.ok((result.error as string).includes("stretching"));
  });

  it("refuses to adapt blind when the active profile has no category detail", () => {
    const expected =
      "access profile lacks category detail — ask the educator to review the DAPE plan; not adapting blind";
    // Empty, unrecognised, and malformed category lists all read as "no detail".
    const brains = [
      profileWith([]),
      profileWith(["mobility", "endurance", "sensory"]),
      { dape_profile: { active: true, categories: "balance" } },
      { dape_profile: { active: true, categories: [null, 7, "not-an-object", { id: 42 }] } },
    ];
    for (const brain of brains) {
      const result = adaptMovementActivity({ activity: "jumping jacks" }, ctxWith(brain));
      assert.equal(result.error, expected);
      assert.equal(result.adaptations, undefined);
      assert.equal(result.variant, undefined, "no silent fall-back to the standard track");
    }
  });

  it("refuses (with alternatives) when no variant of the activity fits, instead of going standard", () => {
    const result = adaptMovementActivity(
      { activity: "relay race" },
      ctxWith(profileWith(["handwriting_prep"])),
    );
    assert.ok(typeof result.error === "string" && result.error.includes("no authored adaptation"));
    assert.ok((result.error as string).includes("handwriting_prep"));
    assert.ok((result.error as string).includes("stretching"), "suggests an activity that does fit");
    assert.equal(result.variant, undefined);
    assert.equal(result.track, undefined);
  });

  it("never throws on hostile args or brains", () => {
    const hostile: Array<[Record<string, unknown>, Record<string, unknown> | undefined]> = [
      [{ activity: {} }, undefined],
      [{ activity: "yoga", environment: 3 }, undefined],
      [{ activity: "yoga" }, { dape_profile: "yes" }],
      [{ activity: "yoga" }, { dape_profile: ["active"] }],
      [{ activity: "yoga" }, { dape_profile: { active: "true", categories: null } }],
    ];
    for (const [args, brain] of hostile) {
      assert.doesNotThrow(() => adaptMovementActivity(args, ctxWith(brain)));
    }
  });
});

describe("adapt_movement_activity nearest match", () => {
  it("matches by keyword when the name is not exact", () => {
    const cases: Array<[string, string]> = [
      ["star jumps please", "Jumping Jacks"],
      ["throwing and catching", "Ball Toss"],
      ["relay races", "Relay Race"],
      ["a quick stretch", "Stretching"],
      ["HOPSCOTCH", "Hopscotch"],
    ];
    for (const [input, expected] of cases) {
      const result = adaptMovementActivity({ activity: input }, ctxWith());
      assert.equal(result.activity, expected, `"${input}" should match ${expected}`);
    }
  });

  it("does not match keywords inside longer words", () => {
    // "shopping" contains "hop" but is not a hop; honest error, not hopscotch.
    const result = adaptMovementActivity({ activity: "shopping" }, ctxWith());
    assert.ok(typeof result.error === "string" && result.error.includes("supported:"));
  });
});

describe("adapt_movement_activity safety invariants", () => {
  it("always emits the three universal safety notes, tailored to the environment", () => {
    const plain = adaptMovementActivity({ activity: "stretching" }, ctxWith());
    const classroom = adaptMovementActivity(
      { activity: "stretching", environment: "classroom" },
      ctxWith(),
    );
    const outdoor = adaptMovementActivity(
      { activity: "stretching", environment: "outdoor" },
      ctxWith(profileWith(["balance"])),
    );
    for (const result of [plain, classroom, outdoor]) {
      const notes = result.safety_notes as string[];
      assert.equal(notes.length, 3);
      assert.match(notes[1], /stop right away/i);
      assert.match(notes[2], /water/i);
      assert.ok(notes.every((n) => n.length <= 200));
    }
    assert.match((plain.safety_notes as string[])[0], /arm-span/i);
    assert.match((classroom.safety_notes as string[])[0], /desks/i);
    assert.match((outdoor.safety_notes as string[])[0], /ground/i);
  });

  it("carries no condition names or clinical vocabulary in module or output", () => {
    const source = readFileSync(
      fileURLToPath(new URL("../src/agent/domain/movement-adaptation.ts", import.meta.url)),
      "utf8",
    );
    assert.ok(!CLINICAL.test(source), "clinical vocabulary in the module source");
    const allCategories = Object.keys(DAPE_CATEGORY_LABELS);
    for (const entry of MOVEMENT_ADAPTATION_TABLE) {
      for (const brain of [undefined, profileWith(allCategories)]) {
        const result = adaptMovementActivity({ activity: entry.name }, ctxWith(brain));
        assert.ok(!CLINICAL.test(JSON.stringify(result)), `clinical language for ${entry.id}`);
      }
    }
  });

  it("never echoes profile goal text or labels into the output", () => {
    const brain = {
      dape_profile: {
        active: true,
        source: "goal",
        categories: [
          {
            id: "balance",
            label: "Balance (per neurologist letter)",
            goalCount: 2,
            sampleGoal: "improve gait stability; learner has spastic quadriplegia per Dr. Vance",
          },
        ],
        totalMotorGoals: 2,
      },
    };
    const result = adaptMovementActivity({ activity: "line walk" }, ctxWith(brain));
    okDape(result);
    const rendered = JSON.stringify(result);
    for (const leaked of ["gait", "spastic", "quadriplegia", "Vance", "neurologist"]) {
      assert.ok(!rendered.includes(leaked), `profile text "${leaked}" leaked into the output`);
    }
  });

  it("is deterministic: identical input yields an identical payload", () => {
    const args = { activity: "animal walks", environment: "gym", intensity: "moderate" };
    const brain = profileWith(["heavy_work", "vestibular"]);
    assert.deepEqual(
      adaptMovementActivity(args, ctxWith(brain)),
      adaptMovementActivity(args, ctxWith(brain)),
    );
  });
});

describe("adapt_movement_activity authored-table invariants", () => {
  it("keeps 10-14 well-formed entries with unique ids and bounded strings", () => {
    assert.ok(MOVEMENT_ADAPTATION_TABLE.length >= 10 && MOVEMENT_ADAPTATION_TABLE.length <= 14);
    const ids = new Set(MOVEMENT_ADAPTATION_TABLE.map((e) => e.id));
    assert.equal(ids.size, MOVEMENT_ADAPTATION_TABLE.length);
    for (const entry of MOVEMENT_ADAPTATION_TABLE) {
      assert.ok(entry.base.length > 0 && entry.base.length <= 200, `${entry.id} base bounds`);
      assert.ok(entry.keywords.length >= 3, `${entry.id} needs match keywords`);
      const variants = Object.entries(entry.variants);
      assert.ok(variants.length >= 4 && variants.length <= 8, `${entry.id} variant count`);
      for (const [cat, v] of variants) {
        assert.ok(cat in DAPE_CATEGORY_LABELS, `${entry.id} unknown category ${cat}`);
        assert.ok(v!.variant.length > 0 && v!.variant.length <= 200, `${entry.id}/${cat} variant bounds`);
        assert.ok(v!.rationale.length > 0 && v!.rationale.length <= 200, `${entry.id}/${cat} rationale bounds`);
        assert.notEqual(v!.variant, entry.base, `${entry.id}/${cat} adapted variant equals base`);
      }
    }
  });

  it("covers every scorer category with at least two activities", () => {
    for (const cat of Object.keys(DAPE_CATEGORY_LABELS)) {
      const covering = MOVEMENT_ADAPTATION_TABLE.filter(
        (e) => (e.variants as Record<string, unknown>)[cat] !== undefined,
      );
      assert.ok(covering.length >= 2, `category ${cat} covered by ${covering.length} activities`);
    }
  });
});
