/**
 * All-Tutors Agentic Program — critique_artwork_composition executor tests.
 *
 * The critic must be deterministic over the typed descriptor, honest about
 * missing/invalid input and the absent vision path, bounded for the turn
 * prompt, and composition-only: no emotional or psychological inference
 * vocabulary anywhere in the payload, and the learner's goal is never
 * restated or rewritten.
 *
 * Imported directly (not via src/agent/tools.js) so this suite does not
 * depend on sibling domain modules still being written.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  critiqueArtworkComposition,
  CRITIQUE_ARTWORK_COMPOSITION_SCHEMA,
} from "../src/agent/domain/artwork-critique.js";
import type { DomainToolContext } from "../src/agent/tools.js";
import type { LessonObservation } from "../src/agent/orchestrator.js";

function ctx(): DomainToolContext {
  const observation: LessonObservation = {
    beatIndex: 3,
    totalBeats: 8,
    beatKind: "guided",
    beatKinds: ["welcome", "goal", "micro", "guided", "guided", "check", "check", "celebrate"],
    prompt: "Draw a picture that shows a place you know well.",
    learnerResponse: "",
    isCorrect: false,
    skillId: "arts.visual.3.comp",
  };
  return { learnerId: "22222222-2222-4222-8222-222222222222", observation };
}

type Choice = { id: string; label: string };
type Composition = {
  element_count: number;
  color_variety: string;
  distinct_colors: number;
  colors_named: string[];
  balance: string;
  focal_point: string;
  contrast: string;
  techniques_acknowledged: string[];
};

const RICH_DESCRIPTOR = {
  elements: [
    { type: "shape", color: "red", size: "large", x: 0.2, y: 0.3 },
    { type: "figure", color: "navy", size: "small", x: 0.8, y: 0.5 },
    { type: "line", color: "yellow", x: 0.5, y: 0.5 },
    { type: "color_area", color: "light-blue", size: "medium", x: 0.7, y: 0.2 },
  ],
  palette: ["red", "navy", "yellow", "light blue"],
  technique_tags: ["shading", "outline"],
  goal: "a boat on the sea at sunset",
};

// Emotional/psychological inference vocabulary the payload must never carry —
// the tool speaks about composition and technique, never the learner's state.
const EMOTION_DENYLIST =
  /\b(sad|sadness|angry|anger|mad|depressed|depression|anxious|anxiety|trauma|disorder|scared|afraid|fear|upset|lonely|grief|distress|mental|therapy|diagnosis|emotion|emotional|feel|feels|feeling|feelings|mood|happy|unhappy)\b/i;

describe("critique_artwork_composition schema", () => {
  it("advertises an object schema scoped to the typed descriptor", () => {
    assert.equal(
      (CRITIQUE_ARTWORK_COMPOSITION_SCHEMA.parameters as { type: string }).type,
      "object",
    );
    assert.equal(CRITIQUE_ARTWORK_COMPOSITION_SCHEMA.parameters.additionalProperties, false);
    assert.match(CRITIQUE_ARTWORK_COMPOSITION_SCHEMA.description, /typed descriptor/i);
    assert.match(CRITIQUE_ARTWORK_COMPOSITION_SCHEMA.description, /image data is refused/i);
    assert.match(CRITIQUE_ARTWORK_COMPOSITION_SCHEMA.description, /never mood/i);
  });
});

describe("critique_artwork_composition happy path", () => {
  it("scores variety, balance, focal point, contrast, and echoes known techniques", () => {
    const result = critiqueArtworkComposition(RICH_DESCRIPTOR, ctx());
    assert.equal(result.error, undefined);

    const comp = result.composition as Composition;
    assert.equal(comp.element_count, 4);
    assert.equal(comp.distinct_colors, 4, "light-blue and 'light blue' normalize to one color");
    assert.equal(comp.color_variety, "rich");
    assert.equal(comp.balance, "balanced", "one left-third vs two right-third elements");
    assert.equal(comp.focal_point, "present");
    assert.equal(comp.contrast, "present", "yellow (light) + navy (dark)");
    assert.deepEqual(comp.techniques_acknowledged, ["shading", "outline"]);

    const strengths = result.strengths as string[];
    assert.ok(strengths.length >= 1 && strengths.length <= 3);
    assert.ok(
      strengths.some((s) => s.includes("4 different colors") && s.includes("red")),
      "color strength names the learner's actual colors",
    );
    assert.ok(
      strengths.some((s) => s.includes("light yellow") && s.includes("dark navy")),
      "contrast strength names the actual light/dark pair",
    );

    const ideas = result.growth_ideas as string[];
    assert.ok(ideas.length >= 1 && ideas.length <= 2);

    const choices = result.creative_choices as Choice[];
    assert.equal(choices.length, 3, "exactly three typed next-step options");
    assert.equal(new Set(choices.map((c) => c.id)).size, 3);
    for (const c of choices) {
      assert.ok(typeof c.id === "string" && c.id.length > 0);
      assert.ok(typeof c.label === "string" && c.label.length > 0);
    }

    assert.equal(result.note, "feedback describes composition and technique only");
  });

  it("detects a weighted layout and aims the growth idea at the emptier side", () => {
    const result = critiqueArtworkComposition(
      {
        elements: [
          { type: "figure", color: "yellow", size: "large", x: 0.9 },
          { type: "shape", color: "black", size: "small", x: 0.8 },
          { type: "shape", color: "red", x: 0.75 },
        ],
      },
      ctx(),
    );
    const comp = result.composition as Composition;
    assert.equal(comp.balance, "right-weighted");
    const ideas = result.growth_ideas as string[];
    assert.ok(ideas.some((g) => g.includes("left side")), "suggests the emptier side");
    const choices = result.creative_choices as Choice[];
    assert.ok(choices.some((c) => c.id === "balance-layout"));
  });

  it("drives creative choices from the actual gaps when everything is missing", () => {
    const result = critiqueArtworkComposition(
      { elements: [{ type: "line" }, { type: "line" }] },
      ctx(),
    );
    const comp = result.composition as Composition;
    assert.equal(comp.color_variety, "limited");
    assert.equal(comp.balance, "unknown", "no position data — never fabricated");
    assert.equal(comp.focal_point, "absent");
    assert.equal(comp.contrast, "absent");

    const choices = result.creative_choices as Choice[];
    assert.deepEqual(
      choices.map((c) => c.id),
      ["add-contrast", "vary-size", "add-color"],
      "gap-driven options come before the fixed fill order",
    );
    assert.equal((result.growth_ideas as string[]).length, 2, "growth ideas cap at 2");

    const strengths = result.strengths as string[];
    assert.ok(
      strengths.some((s) => s.includes("2 elements")),
      "even a sparse canvas gets a strength tied to what is actually there",
    );
  });

  it("is deterministic: identical descriptor yields an identical payload", () => {
    const a = critiqueArtworkComposition(RICH_DESCRIPTOR, ctx());
    const b = critiqueArtworkComposition(RICH_DESCRIPTOR, ctx());
    assert.deepEqual(a, b);
  });
});

describe("critique_artwork_composition image refusal", () => {
  const IMAGE_ERROR =
    "image analysis unavailable — no approved vision path; use the draw surface's typed descriptor";

  it("refuses image_base64 at the top level, even alongside a valid descriptor", () => {
    const result = critiqueArtworkComposition(
      { ...RICH_DESCRIPTOR, image_base64: "iVBORw0KGgo=" },
      ctx(),
    );
    assert.equal(result.error, IMAGE_ERROR);
  });

  it("refuses a long string under any image-ish key", () => {
    const result = critiqueArtworkComposition(
      { ...RICH_DESCRIPTOR, photo_of_drawing: "x".repeat(300) },
      ctx(),
    );
    assert.equal(result.error, IMAGE_ERROR);
  });

  it("refuses image payloads nested inside elements", () => {
    const result = critiqueArtworkComposition(
      { elements: [{ type: "shape", picture_data: "y".repeat(250) }] },
      ctx(),
    );
    assert.equal(result.error, IMAGE_ERROR);
  });

  it("does not misfire on a short benign string under an image-ish key", () => {
    const result = critiqueArtworkComposition(
      { ...RICH_DESCRIPTOR, picture_title: "my boat" },
      ctx(),
    );
    assert.equal(result.error, undefined);
  });
});

describe("critique_artwork_composition honest failures", () => {
  it("refuses an empty elements array, pointing at the draw-surface descriptor", () => {
    const result = critiqueArtworkComposition({ elements: [] }, ctx());
    assert.ok(
      typeof result.error === "string" &&
        result.error.includes("draw surface") &&
        result.error.includes("elements"),
    );
  });

  it("refuses missing or non-array elements", () => {
    for (const args of [{}, { elements: "circle" }, { elements: 3 }]) {
      const result = critiqueArtworkComposition(args as Record<string, unknown>, ctx());
      assert.ok(typeof result.error === "string" && result.error.includes("elements"));
    }
  });

  it("refuses malformed element entries with the failing index", () => {
    const cases: Array<[Record<string, unknown>, RegExp]> = [
      [{ elements: [{ type: "sticker" }] }, /elements\[0\]\.type/],
      [{ elements: [{ type: "shape" }, { type: "line", x: 1.5 }] }, /elements\[1\]\.x/],
      [{ elements: [{ type: "shape", y: Number.NaN }] }, /elements\[0\]\.y/],
      [{ elements: [{ type: "shape", size: "huge" }] }, /elements\[0\]\.size/],
      [{ elements: [{ type: "shape", color: 7 }] }, /elements\[0\]\.color/],
      [{ elements: ["circle"] }, /elements\[0\]/],
    ];
    for (const [args, expected] of cases) {
      const result = critiqueArtworkComposition(args, ctx());
      assert.ok(typeof result.error === "string", JSON.stringify(args));
      assert.match(result.error as string, expected);
    }
  });

  it("refuses non-string palette entries, technique tags, and goal", () => {
    const base = { elements: [{ type: "shape" }] };
    assert.match(
      critiqueArtworkComposition({ ...base, palette: "red" }, ctx()).error as string,
      /palette/,
    );
    assert.match(
      critiqueArtworkComposition({ ...base, palette: ["red", 5] }, ctx()).error as string,
      /palette/,
    );
    assert.match(
      critiqueArtworkComposition({ ...base, technique_tags: [{}] }, ctx()).error as string,
      /technique_tags/,
    );
    assert.match(
      critiqueArtworkComposition({ ...base, goal: 42 }, ctx()).error as string,
      /goal/,
    );
  });

  it("never throws on hostile input", () => {
    const hostile = [
      {},
      { elements: null },
      { elements: [null] },
      { elements: [{ type: null }] },
      { elements: [{ type: "shape", x: "left" }] },
      { elements: [{ type: "shape" }], palette: [null], technique_tags: 9, goal: [] },
    ];
    for (const args of hostile) {
      assert.doesNotThrow(() =>
        critiqueArtworkComposition(args as Record<string, unknown>, ctx()),
      );
    }
  });
});

describe("critique_artwork_composition output bounding", () => {
  it("silently critiques the first 40 elements of an oversize canvas", () => {
    const elements = Array.from({ length: 45 }, (_, i) => ({
      type: "shape",
      color: i % 2 === 0 ? "red" : "blue",
      x: (i % 10) / 10,
    }));
    const result = critiqueArtworkComposition({ elements }, ctx());
    assert.equal(result.error, undefined);
    assert.equal((result.composition as Composition).element_count, 40);
  });

  it("caps named colors at 6 and technique echoes at 8", () => {
    const result = critiqueArtworkComposition(
      {
        elements: [{ type: "shape", color: "red" }],
        palette: [
          "orange", "green", "blue", "purple", "teal", "coral", "olive", "lime",
        ],
        technique_tags: [
          "shading", "outline", "pattern", "collage", "hatching", "blending",
          "stippling", "tracing", "layering",
        ],
      },
      ctx(),
    );
    const comp = result.composition as Composition;
    assert.equal(comp.distinct_colors, 9);
    assert.equal(comp.colors_named.length, 6);
    assert.equal(comp.techniques_acknowledged.length, 8);
  });

  it("keeps every learner-facing string within 200 chars and every list within its cap", () => {
    const result = critiqueArtworkComposition(
      { ...RICH_DESCRIPTOR, goal: "g".repeat(150) },
      ctx(),
    );
    const strengths = result.strengths as string[];
    const ideas = result.growth_ideas as string[];
    const choices = result.creative_choices as Choice[];
    assert.ok(strengths.length <= 3 && strengths.every((s) => s.length <= 200));
    assert.ok(ideas.length <= 2 && ideas.every((g) => g.length <= 200));
    assert.equal(choices.length, 3);
    assert.ok(choices.every((c) => c.label.length <= 200));
  });
});

describe("critique_artwork_composition safety invariants", () => {
  it("never emits emotional or psychological inference vocabulary", () => {
    const payloads = [
      critiqueArtworkComposition(RICH_DESCRIPTOR, ctx()),
      critiqueArtworkComposition({ elements: [{ type: "line" }] }, ctx()),
      // Free-text inputs carrying denylisted words must not leak through:
      // the goal is never restated, unknown tags and unknown color names
      // are never echoed.
      critiqueArtworkComposition(
        {
          elements: [
            { type: "figure", color: "depressed gray", size: "large", x: 0.1 },
            { type: "shape", color: "black", x: 0.9 },
          ],
          technique_tags: ["sad strokes", "shading"],
          goal: "a sad rainy day because I feel lonely",
        },
        ctx(),
      ),
    ];
    for (const payload of payloads) {
      assert.equal(payload.error, undefined);
      assert.doesNotMatch(JSON.stringify(payload), EMOTION_DENYLIST);
    }
  });

  it("drops unrecognized technique tags instead of echoing free text", () => {
    const result = critiqueArtworkComposition(
      { elements: [{ type: "shape" }], technique_tags: ["sad strokes", "shading"] },
      ctx(),
    );
    const comp = result.composition as Composition;
    assert.deepEqual(comp.techniques_acknowledged, ["shading"]);
    assert.ok((result.strengths as string[]).some((s) => s.includes("shading")));
  });

  it("acknowledges the learner's goal without restating or rewriting it", () => {
    const goal = "a boat on the sea at sunset";
    const result = critiqueArtworkComposition({ ...RICH_DESCRIPTOR, goal }, ctx());
    const serialized = JSON.stringify(result);
    assert.ok(!serialized.includes(goal), "the goal text itself is never echoed back");
    assert.ok(!serialized.includes("sunset"), "no fragment of the goal is repurposed");
    assert.ok(
      (result.strengths as string[]).some((s) => s.includes("your own goal")),
      "ownership of the goal is acknowledged",
    );
  });

  it("phrases every growth idea as an optional invitation", () => {
    const descriptors = [
      RICH_DESCRIPTOR,
      { elements: [{ type: "line" }, { type: "line" }] },
      { elements: [{ type: "shape", color: "red", x: 0.1 }, { type: "shape", color: "blue", x: 0.2 }, { type: "figure", color: "green", x: 0.9 }, { type: "figure", color: "teal", x: 0.05 }] },
    ];
    for (const d of descriptors) {
      const ideas = critiqueArtworkComposition(d, ctx()).growth_ideas as string[];
      assert.ok(ideas.length >= 1);
      assert.ok(ideas.every((g) => g.startsWith("You could try")), JSON.stringify(ideas));
    }
  });
});
