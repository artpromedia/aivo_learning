/**
 * SceneSpec v1 — the canonical, runtime-validated contract for a Learner
 * Stage scene. This is the *only* shape the Stage renders and the only
 * shape the Scene Author agent may emit (Session 4 enforces it at the
 * boundary: schema-validate → one auto-repair retry → vetted seed
 * fallback).
 *
 * It unifies the two dialects proven in the design handoff
 * (`design_handoff_learner_stage/`):
 *
 *   - SPECS.md §2 — the hero `manipulate` scene: generator-style
 *     `manipulatives` groups + a `container` with N slots, a `choice`
 *     answer, scaffolds and a celebration;
 *   - the AllTutors topic dialect (`AivoStageAllTutors.dc.html`) —
 *     explicit `sources` items with categories, `zones` with capacity
 *     (`variant: bin | ring | tile`), and the copy block
 *     `prompt / greet / nudge / oops / win`.
 *
 * Primitive values align with `StepKind` in
 * `packages/lesson-shell/src/types.ts` (see
 * `SCENE_PRIMITIVE_TO_STEP_KIND`); step kinds were extended only where the
 * designs demand (`manipulate`, `ink`, `move`, `pads`).
 *
 * Correctness is ALWAYS decided by deterministic engine code evaluating
 * `answer` — never by a model, never ad hoc in a component (GROUNDRULES).
 */
import { z } from "zod";
import { novaMathActivitySchema } from "./nova-math.js";
import {
  mathWorkbenchSchema,
  proofGraphSchema,
  validProofGraph,
} from "./math-workbench.js";
import { p7ActivitySchemas, pixelProgramSchema, pixelProgramPasses, pixelTestCaseSchema, validateP7Activity } from "./p7-activities.js";

/**
 * Canonical tutor slugs — mirrors `TutorKey` in
 * `@aivo/billing-entitlements` / `packages/lesson-shell/src/registry.ts`.
 * Kept literal here so the content contract stays dependency-light; the
 * scene-spec tests assert this list matches the shell registry.
 */
export const SCENE_TUTORS = [
  "nova",
  "sage",
  "spark",
  "chrono",
  "pixel",
  "echo",
  "harmony",
  "atlas",
  "cadence",
  "vigor",
  "lingua",
  "forge",
  "compass",
  "muse",
] as const;
export type SceneTutor = (typeof SCENE_TUTORS)[number];

/** Grade bands with distinct Stage registers (SPECS §5). */
export const SCENE_BANDS = ["k5", "6-8", "9-12"] as const;
export type SceneBand = (typeof SCENE_BANDS)[number];

/**
 * Stage primitives. `manipulate` covers the AllTutors `place` family
 * (ring / bin / tile variants); `pads` is the rhythm-pad echo; `checkin`
 * is the feelings card (never wrong); `ink` is the open canvas; `code` is
 * the Pixel code-grid / debug primitive.
 */
export const SCENE_PRIMITIVES = [
  "manipulate",
  "order",
  "pads",
  "move",
  "speak",
  "checkin",
  "ink",
  "code",
] as const;
export type ScenePrimitive = (typeof SCENE_PRIMITIVES)[number];

/**
 * How each primitive surfaces as a lesson step. `code` renders through
 * Pixel's code-grid renderer but rides the `order` step contract (plan
 * steps in sequence), matching the shell's existing Pixel lessons.
 */
export const SCENE_PRIMITIVE_TO_STEP_KIND: Record<ScenePrimitive, string> = {
  manipulate: "manipulate",
  order: "order",
  pads: "pads",
  move: "move",
  speak: "speak",
  checkin: "checkin",
  ink: "ink",
  code: "order",
};

/**
 * BCP-47 language tag ("es", "es-ES", "ar", "zh-Hant"). Shape-checked only:
 * the tag registry is not vendored into the content contract, so the schema
 * rejects obvious junk and leaves resolution to the platform voice/locale
 * layer.
 */
const bcp47Schema = z
  .string()
  .regex(
    /^[A-Za-z]{2,3}(-[A-Za-z0-9]{2,8})*$/,
    'must be a BCP-47 language tag (e.g. "es", "es-ES")',
  );

/** Generator-style manipulative group (SPECS §2 hero dialect). */
export const sceneManipulativeGroupSchema = z
  .object({
    /** Sprite family key resolved by the theme pack (e.g. "astronaut"). */
    sprite: z.string().min(1),
    /** Addend group id ("a", "b", …) — drives group chips + ring colors. */
    group: z.string().min(1),
    count: z.number().int().min(1).max(12),
  })
  .strict();
export type SceneManipulativeGroup = z.infer<
  typeof sceneManipulativeGroupSchema
>;

/** Explicit source item (AllTutors dialect `src`). */
export const sceneSourceSchema = z
  .object({
    /** Learner-visible label — an emoji sprite or a word. */
    label: z.string().min(1),
    /** Category the item belongs to; zones accept by category. */
    category: z.string().min(1),
    /** Render as a text tile rather than an emoji sprite. */
    text: z.boolean().optional(),
    /** Pre-placed into this zone index at scene start (Make-10 style). */
    prePlaced: z.number().int().min(0).optional(),
    /**
     * BCP-47 tag when this item is TARGET-LANGUAGE content (Lingua: the
     * Spanish word chips). Per-source, not per-scene: the Lingua locale
     * design marks the word chips `lang="es"` while the zone labels and the
     * surrounding UI stay in the learner's UI locale. The Stage renders the
     * chip with this `lang` attribute and speaks it with the scene's
     * `targetVoice` — target-language words keep their own script and their
     * own voice whatever the UI locale is.
     */
    lang: bcp47Schema.optional(),
  })
  .strict();
export type SceneSource = z.infer<typeof sceneSourceSchema>;

/** Drop zone / bin / tile slot (AllTutors dialect `slots`). */
export const sceneZoneSchema = z
  .object({
    /** Category this zone accepts; `"*"` accepts any item. */
    accepts: z.string().min(1),
    /** Items the zone holds (bins); defaults to 1 (slots). */
    capacity: z.number().int().min(1).optional(),
    /** Bin face emoji (aria-hidden decoration). */
    emoji: z.string().optional(),
    /** Learner-visible zone label ("Triangles", "rhymes with cat"). */
    label: z.string().optional(),
    /** Small ordinal sublabel for tile rows ("first", "next", "last"). */
    sublabel: z.string().optional(),
    /** Render as a bin (stacked fill) rather than a single slot. */
    bin: z.boolean().optional(),
  })
  .strict();
export type SceneZone = z.infer<typeof sceneZoneSchema>;

/** Container panel for the hero manipulate scene (SPECS §2). */
export const sceneContainerSchema = z
  .object({
    /** Container art key resolved by the theme pack ("cargo-bay"). */
    art: z.string().min(1),
    /** Learner-visible label override; theme provides the default. */
    label: z.string().optional(),
    /** Number of single-capacity drop zones to lay out. */
    slots: z.number().int().min(1).max(12),
  })
  .strict();
export type SceneContainer = z.infer<typeof sceneContainerSchema>;

/**
 * The deterministic success rule. Engine code — never a model — evaluates
 * it (GROUNDRULES; Session 4 §3).
 */
/** Accepted input notation is an authoring decision, independent of display locale. */
export const numericGrammarSchema = z
  .object({
    version: z.literal("numeric/v1"),
    decimal: z.enum([".", ",", "٫"]),
    grouping: z.enum([",", ".", "٬", "space"]).optional(),
    fraction: z.boolean().optional(),
    exponent: z.boolean().optional(),
    percent: z.boolean().optional(),
    canonicalUnit: z.string().min(1).max(32).optional(),
    units: z
      .array(
        z
          .object({
            label: z.string().min(1).max(32),
            multiplier: z.number().finite().positive(),
          })
          .strict(),
      )
      .min(1)
      .max(16)
      .optional(),
  })
  .strict();

export const sceneAnswerSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("assign"), accepted: z.record(z.string().min(1).max(64), z.array(z.union([z.string().max(160), z.number().finite()])).min(1).max(100)).refine(v => Object.keys(v).length > 0 && Object.keys(v).length <= 40) }).strict(),
  z.object({ kind: z.literal("path"), from: z.string().min(1).max(64), to: z.string().min(1).max(64), maxSteps: z.number().int().min(0).max(2000).optional(), mustVisit: z.array(z.string().min(1).max(64)).max(12).optional() }).strict(),
  z.object({ kind: z.literal("program"), solution: pixelProgramSchema.optional(), hiddenTests: z.array(pixelTestCaseSchema).max(20).optional() }).strict(),
  /** Pick the correct option (number pad or choice chips). */
  z
    .object({
      kind: z.literal("choice"),
      options: z.array(z.union([z.number(), z.string()])).min(2),
      correct: z.union([z.number(), z.string()]),
      /** Question shown with the choices ("How many altogether?"). */
      question: z.string().optional(),
      /**
       * Option-index subset served under the reducedChoices render flag
       * (design §5: MCQs drop to 2 options). Must keep the correct option.
       */
      reduced: z.array(z.number().int().min(0)).optional(),
    })
    .strict(),
  /** Enter/say the target count (tap counter, numeric entry). */
  z
    .object({
      kind: z.literal("count"),
      target: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
      numericGrammar: numericGrammarSchema.optional(),
    })
    .strict(),
  /** Complete when every source rests in a zone that accepts it. */
  z.object({ kind: z.literal("placement") }).strict(),
  /** Echo the pad pattern back in order (rhythm scenes). */
  z
    .object({
      kind: z.literal("echo"),
      /** Pad indexes, in order, the learner must play back. */
      pattern: z.array(z.number().int().min(0)).min(1),
    })
    .strict(),
  /** Land within tolerance of a target value (angle tool). */
  z
    .object({
      kind: z.literal("range"),
      target: z.number().finite(),
      tolerance: z.number().finite().min(0),
      numericGrammar: numericGrammarSchema.optional(),
    })
    .strict(),
  /** Match every named value exactly (grapher m/b, coordinate x/y/area…). */
  z
    .object({
      kind: z.literal("values"),
      expected: z.record(z.string(), z.number()),
      equivalence: z.literal("fraction").optional(),
      proofGraph: proofGraphSchema.optional(),
      /** Stored learner configuration used only for server-authorized reveal. */
      solution: z.unknown().optional(),
    })
    .strict(),
  /** Place an exact accepted sequence of authored item ids. */
  z
    .object({
      kind: z.literal("sequence"),
      accept: z.array(z.array(z.string().min(1)).min(1)).min(1),
    })
    .strict(),
  /** Assign each authored dimension to one of its accepted values. */
  z
    .object({
      kind: z.literal("assignments"),
      accept: z.record(z.string(), z.array(z.string().min(1)).min(1)).refine(
        (accept) => Object.keys(accept).length > 0,
        "assignments answer needs at least one key",
      ),
      allowExtra: z.boolean().optional(),
    })
    .strict(),
  /** Deterministic simulation of the learner's plan reaches the goal. */
  z.object({ kind: z.literal("goal") }).strict(),
  /** Unscored: every answer advances (checkin, ink, open speak). */
  z.object({ kind: z.literal("none") }).strict(),
]);
export type SceneAnswer = z.infer<typeof sceneAnswerSchema>;

/** Speech-card payload (Echo/Lingua speak scenes). */
export const sceneSpeechSchema = z
  .object({
    /** Target word ("sun"). */
    word: z.string().min(1),
    /** Target sound, learner-facing ("sss"). */
    sound: z.string().optional(),
    /** Sound chips shown under the word (["s","u","n"]). */
    chips: z.array(z.string().min(1)).optional(),
    /** Mouth-shape hint copy. */
    hint: z.string().optional(),
    /** Model-line synth frequencies (design prototype parity). */
    freqs: z.array(z.number()).optional(),
  })
  .strict();
export type SceneSpeech = z.infer<typeof sceneSpeechSchema>;

/** Code-grid payload (Pixel `code` scenes). */
export const sceneCodeSchema = z
  .object({
    /** Pre-seeded plan for debug scenes ("u","d","l","r" steps). */
    seed: z.array(z.enum(["u", "d", "l", "r"])).optional(),
    /**
     * Board geometry (design `grid: {w,h,start,goal}`; origin top-left,
     * start/goal as [col,row]). Absent = the renderer's default board.
     */
    grid: z
      .object({
        w: z.number().int().min(2).max(10),
        h: z.number().int().min(2).max(10),
        start: z.tuple([z.number().int().min(0), z.number().int().min(0)]),
        goal: z.tuple([z.number().int().min(0), z.number().int().min(0)]),
      })
      .strict()
      .optional(),
  })
  .strict();
export type SceneCode = z.infer<typeof sceneCodeSchema>;

/** Rhythm-pad voice (Cadence `pads` scenes): emoji face, name, tone. */
export const scenePadSchema = z
  .object({
    emoji: z.string().min(1),
    label: z.string().min(1),
    /** Tone frequency in Hz (sound-off mode lights the pad instead). */
    freq: z.number().min(20).max(8000),
  })
  .strict();
export type ScenePad = z.infer<typeof scenePadSchema>;

/** Check-in card (checkin scenes): emoji face + learner-facing label. */
export const sceneCardSchema = z
  .object({
    emoji: z.string().min(1),
    label: z.string().min(1),
  })
  .strict();
export type SceneCard = z.infer<typeof sceneCardSchema>;

const literacyActivityFields = {
  lang: bcp47Schema.optional(),
  describe: z.string().optional(),
};

const literacyTokenSchema = z.object({ id: z.string().min(1), text: z.string().min(1) }).strict();
const literacyOptionSchema = z.object({ id: z.string().min(1), text: z.string().min(1) }).strict();

/**
 * Flagship band-interface payloads (Session 3 §3; the Curriculum design
 * file's six specialized interfaces). Each is a deterministic config the
 * component renders and the scene `answer` evaluates against.
 */
export const sceneBandActivitySchema = z.discriminatedUnion("kind", [
  novaMathActivitySchema,
  mathWorkbenchSchema,
  /**
   * Fraction number line: 0..1 cut into `denominator`, find `numerator`/denominator.
   * With `displayDenominator` the fraction to place is
   * `numerator`/`displayDenominator` while the line stays cut into
   * `denominator` parts: an equivalence item ("find 3/4 on a line cut into
   * eighths"). The fraction shown is then never the tick that answers it;
   * the keyed tick lives only in the scene's server-held `answer`.
   */
  z
    .object({
      kind: z.literal("fracline"),
      denominator: z.number().int().min(2).max(12),
      numerator: z.number().int().min(0),
      displayDenominator: z.number().int().min(2).max(12).optional(),
    })
    .strict(),
  /** Angle tool: rotate the ray to the target degrees (± tolerance in answer). */
  z.object({ kind: z.literal("angle"), start: z.number().optional() }).strict(),
  /** Balance algebra: x + leftUnits = rightUnits; remove ones from both sides. */
  z
    .object({
      kind: z.literal("balance"),
      leftUnits: z.number().int().min(1),
      rightUnits: z.number().int().min(1),
    })
    .strict(),
  /** Coordinate plane: given rectangle corners, tap the missing one, then the area. */
  z
    .object({
      kind: z.literal("coordplot"),
      given: z.array(z.tuple([z.number(), z.number()])).min(3),
      missing: z.tuple([z.number(), z.number()]),
    })
    .strict(),
  /** Evidence highlighter: pick the direct-evidence sentence for the claim. */
  z
    .object({
      kind: z.literal("evidence"),
      claim: z.string().min(1),
      sentences: z.array(z.string().min(1)).min(2),
    })
    .strict(),
  /** Function grapher: adjust slope/intercept until the line hits both points. */
  z
    .object({
      kind: z.literal("funcgraph"),
      family: z.enum(["linear", "quadratic"]).optional(),
      points: z
        .array(z.tuple([z.number().finite(), z.number().finite()]))
        .min(2)
        .max(3),
    })
    .strict(),
  z.object({
    kind: z.literal("fairtest"),
    variables: z.array(z.object({
      id: z.string().min(1),
      label: z.string().min(1),
      options: z.array(z.string().min(1)).min(2).max(4),
      control: z.number().int().min(0),
    }).strict()).min(1).max(4),
    testVariable: z.string().min(1),
    outcomeLabel: z.string().min(1),
    unit: z.string().min(1),
    outcomes: z.array(z.object({
      when: z.record(z.string(), z.number().int().min(0)),
      value: z.number().finite(),
    }).strict()),
    claims: z.array(z.string().min(1)).min(2).max(4),
    maxTrials: z.number().int().min(2).max(6).optional(),
  }).strict(),
  z.object({
    kind: z.literal("particles"),
    mode: z.literal("states"),
    meltAt: z.number().finite(),
    boilAt: z.number().finite(),
    min: z.number().finite(),
    max: z.number().finite(),
    step: z.number().positive(),
    start: z.number().finite(),
  }).strict(),
  z.object({
    kind: z.literal("atoms"),
    reactants: z.array(z.object({
      label: z.string().min(1),
      atoms: z.record(z.string(), z.number().int().min(1)),
    }).strict()).min(1),
    products: z.array(z.object({
      label: z.string().min(1),
      atoms: z.record(z.string(), z.number().int().min(1)),
    }).strict()).min(1),
    maxCoef: z.number().int().min(1).max(20),
  }).strict(),
  z.object({
    kind: z.literal("forces"),
    mass: z.number().positive(),
    maxForce: z.number().int().min(1),
    step: z.number().int().min(1),
    ask: z.enum(["dir", "balance", "net", "accel"]),
  }).strict(),
  z.object({
    kind: z.literal("wave"),
    maxAmplitude: z.number().int().min(1),
    maxWavelength: z.number().int().min(1),
  }).strict(),
  z.object({
    kind: z.literal("circuit"),
    layout: z.enum(["series", "parallel"]),
    slots: z.number().int().min(3).max(8),
    palette: z.array(z.enum(["battery", "bulb", "switch", "wire", "gap", "buzzer"])).min(1),
    fixed: z.record(z.string(), z.enum(["battery", "bulb", "switch", "wire", "gap", "buzzer"])).optional(),
  }).strict(),
  z.object({
    kind: z.literal("linkdiagram"),
    mode: z.literal("link"),
    nodes: z.array(z.object({
      id: z.string().min(1),
      label: z.string().min(1),
      glyph: z.string().optional(),
    }).strict()).min(2),
    directed: z.boolean(),
    maxLinks: z.number().int().min(1).max(32),
  }).strict(),
  z.object({
    kind: z.literal("labeldiagram"),
    parts: z.array(z.object({
      id: z.string().min(1),
      hint: z.string().optional(),
    }).strict()).min(1),
    labels: z.array(z.string().min(1)).min(2).max(16),
  }).strict(),
  z.object({
    kind: z.literal("design"),
    metrics: z.array(z.object({
      id: z.string().min(1),
      label: z.string().min(1),
      unit: z.string().min(1),
    }).strict()).min(1),
    criteria: z.array(z.object({
      id: z.string().min(1),
      label: z.string().min(1),
      metric: z.string().min(1),
      min: z.number().finite().optional(),
      max: z.number().finite().optional(),
    }).strict()),
    constraints: z.array(z.object({
      id: z.string().min(1),
      label: z.string().min(1),
      metric: z.string().min(1),
      max: z.number().finite(),
    }).strict()),
    choices: z.array(z.object({
      id: z.string().min(1),
      label: z.string().min(1),
      options: z.array(z.object({
        label: z.string().min(1),
        metrics: z.record(z.string(), z.number().finite()),
      }).strict()).min(2).max(4),
    }).strict()).min(1).max(4),
    weights: z.record(z.string(), z.number().finite()).optional(),
    maxTests: z.number().int().min(1).max(6),
  }).strict(),
  z.object({
    kind: z.literal("lever"),
    positions: z.number().int().min(5).max(9).refine((value) => value % 2 === 1),
    loads: z.array(z.object({
      pos: z.number().int().min(0),
      weight: z.number().int().min(1),
    }).strict()),
    effortMax: z.number().int().min(1),
  }).strict(),
  z.object({
    kind: z.literal("orbit"),
    mode: z.enum(["phases", "seasons", "eclipse"]),
  }).strict(),
  z.object({
    kind: z.literal("punnett"),
    parentA: z.tuple([z.string().length(1), z.string().length(1)]),
    parentB: z.tuple([z.string().length(1), z.string().length(1)]),
    dominant: z.string().length(1),
  }).strict(),
  z.object({
    kind: z.literal("observe"),
    glyph: z.string().min(1),
    zoomLevels: z.array(z.number().int().min(1).max(8)).min(1),
    parts: z.array(z.object({
      id: z.string().min(1),
      hint: z.string().optional(),
    }).strict()).min(1),
    labels: z.array(z.string().min(1)).min(2).max(16),
  }).strict(),
  z
    .object({
      kind: z.literal("compose"),
      ...literacyActivityFields,
      mode: z.enum(["sentence", "expand", "revise", "dictate"]),
      tokens: z.array(literacyTokenSchema).optional(),
      base: z.string().optional(),
      draft: z.array(literacyTokenSchema).optional(),
      dimensions: z
        .array(
          z
            .object({
              id: z.string().min(1),
              label: z.string().min(1),
              feedback: z.string().min(1),
              sentenceId: z.string().min(1),
              options: z.array(literacyOptionSchema).min(1),
            })
            .strict(),
        )
        .optional(),
      board: z
        .array(
          z
            .object({
              id: z.string().min(1),
              label: z.string().min(1),
              glyph: z.string().optional(),
            })
            .strict(),
        )
        .optional(),
    })
    .strict(),
  z
    .object({
      kind: z.literal("organizer"),
      ...literacyActivityFields,
      template: z.enum([
        "story-map",
        "main-idea",
        "structure",
        "venn",
        "summary",
        "synthesis",
        "credibility",
        "research",
        "timeline",
        "categories",
        "paragraph",
        "opinion",
        "story-plan",
        "essay",
        "argument",
        "citation",
      ]),
      layout: z.enum(["columns", "line", "venn", "grid", "outline"]),
      passages: z
        .array(
          z
            .object({
              id: z.string().min(1),
              title: z.string().optional(),
              source: z.string().optional(),
              text: z.string().min(1),
            })
            .strict(),
        )
        .optional(),
      slots: z
        .array(
          z
            .object({
              id: z.string().min(1),
              label: z.string().min(1),
              capacity: z.number().int().min(1).optional(),
              kind: z.enum(["card", "text"]).optional(),
            })
            .strict(),
        )
        .min(1),
      cards: z
        .array(
          z
            .object({
              id: z.string().min(1),
              text: z.string().min(1),
              glyph: z.string().optional(),
            })
            .strict(),
        ),
    })
    .strict(),
  z
    .object({
      kind: z.literal("trace"),
      ...literacyActivityFields,
      glyph: z.string().min(1),
      script: z.enum(["latin", "cjk", "arabic"]),
      direction: z.enum(["ltr", "rtl"]),
      strokes: z
        .array(
          z
            .object({
              id: z.string().min(1),
              label: z.string().min(1),
              path: z
                .array(z.tuple([z.number().min(0).max(100), z.number().min(0).max(100)]))
                .min(2),
            })
            .strict(),
        )
        .min(1),
      showOrder: z.boolean().optional(),
    })
    .strict(),
  z
    .object({
      kind: z.literal("soundbox"),
      ...literacyActivityFields,
      mode: z.enum(["segment", "blend", "syllables", "onset-rime", "chain"]),
      word: z.string().optional(),
      picture: z.string().optional(),
      boxes: z.number().int().min(1).max(8),
      tiles: z.array(z.object({ id: z.string().min(1), text: z.string().min(1), say: z.string().optional() }).strict()),
      chain: z.array(z.string().min(1)).optional(),
    })
    .strict(),
  z
    .object({
      kind: z.literal("reader"),
      ...literacyActivityFields,
      mode: z.enum(["print", "decodable", "hfw", "fluency", "pacing", "culture"]),
      title: z.string().optional(),
      lines: z.array(z.array(literacyTokenSchema)),
      notes: z.array(z.object({ id: z.string().min(1), title: z.string().min(1), body: z.string().min(1) }).strict()).optional(),
      rereads: z.number().int().min(0).optional(),
    })
    .strict(),
  z
    .object({
      kind: z.literal("annotate"),
      ...literacyActivityFields,
      mode: z.enum(["main-idea", "context-clue", "text-features", "theme", "figurative", "claim", "rhetoric", "literary", "evidence"]),
      passages: z
        .array(
          z
            .object({
              id: z.string().min(1),
              title: z.string().optional(),
              source: z.string().optional(),
              sentences: z
                .array(
                  z
                    .object({
                      id: z.string().min(1),
                      text: z.string().min(1),
                      feature: z.enum(["title", "heading", "caption", "label", "body"]).optional(),
                    })
                    .strict(),
                )
                .min(1),
            })
            .strict(),
        )
        .min(1)
        .max(3),
      tags: z.array(z.object({ id: z.string().min(1), label: z.string().min(1) }).strict()).min(1).max(6),
      layers: z.boolean().optional(),
    })
    .strict(),
  z
    .object({
      kind: z.literal("listen"),
      ...literacyActivityFields,
      mode: z.enum(["pick", "minimal-pair", "directions", "match"]),
      say: z.string().min(1),
      options: z.array(z.object({ id: z.string().min(1), label: z.string().min(1), glyph: z.string().optional() }).strict()).min(1),
      speeds: z.boolean().optional(),
      left: z.array(z.object({ id: z.string().min(1), label: z.string().min(1), glyph: z.string().optional() }).strict()).optional(),
    })
    .strict(),
  z
    .object({
      kind: z.literal("rehearse"),
      ...literacyActivityFields,
      mode: z.enum(["mirror", "retell", "present", "interview"]),
      model: z.object({ text: z.string().min(1), sound: z.string().optional(), cue: z.string().optional() }).strict().optional(),
      pictures: z.array(z.object({ id: z.string().min(1), label: z.string().min(1), glyph: z.string().optional() }).strict()).optional(),
      cards: z.array(literacyTokenSchema).optional(),
      checklist: z.array(z.object({ id: z.string().min(1), label: z.string().min(1) }).strict()),
    })
    .strict(),
  z
    .object({
      kind: z.literal("converse"),
      ...literacyActivityFields,
      mode: z.enum(["conversation", "turns"]),
      partner: z.object({ name: z.string().min(1) }).strict(),
      goal: z.string().optional(),
      turns: z.array(z.object({ id: z.string().min(1), line: z.string().min(1), options: z.array(literacyOptionSchema).min(1) }).strict()).min(1),
    })
    .strict(),
  ...p7ActivitySchemas,
]);
export type SceneBandActivity = z.infer<typeof sceneBandActivitySchema>;

/**
 * P5 science payloads are separate from the legacy bandActivity wire union.
 * Genetics has multiple modes under one kind, so this is a strict Zod union.
 */
export const sceneScienceActivitySchema = z.union([
  z
    .object({
      kind: z.literal("scilab"),
      model: z.enum([
        "ideal-gas",
        "reaction-rate",
        "equilibrium-shift",
        "titration",
        "solution-concentration",
        "logistic-population",
        "selection",
        "diffusion",
        "photosynthesis-respiration",
        "homeostasis",
        "energy-pyramid",
        "motion",
        "projectile",
        "energy-conservation",
        "collision-1d",
        "circuit",
        "wave",
        "coulomb-field",
        "nuclear-decay",
        "climate-energy-balance",
        "carbon-cycle",
        "orbit",
        "stellar-lifecycle",
        "plate-spreading",
      ]),
      inputs: z
        .array(
          z
            .object({
              key: z.string().min(1).max(32),
              min: z.number().finite(),
              max: z.number().finite(),
              step: z.number().finite().positive().max(1_000_000),
              initial: z.number().finite(),
              locked: z.boolean().optional(),
            })
            .strict()
            .superRefine((input, ctx) => {
              if (input.min > input.max)
                ctx.addIssue({
                  code: z.ZodIssueCode.custom,
                  message: "input min must not exceed max",
                });
              if (input.initial < input.min || input.initial > input.max)
                ctx.addIssue({
                  code: z.ZodIssueCode.custom,
                  message: "input initial must be in bounds",
                });
            }),
        )
        .max(16)
        .optional(),
      responseKeys: z.array(z.string().min(1).max(32)).max(16).optional(),
      outputKey: z.string().min(1).max(32),
      target: z
        .object({
          output: z.string().min(1).max(32),
          unit: z.string().min(1).max(32),
        })
        .strict()
        .optional(),
      trialsMax: z.number().int().min(1).max(8),
      question: z.enum(["set", "predict"]).optional(),
      modelNote: z.literal(true).optional(),
    })
    .strict(),
  z
    .object({
      kind: z.literal("atom"),
      maxZ: z.number().int().min(1).max(36),
      start: z
        .object({
          p: z.number().int().min(0).max(36),
          n: z.number().int().min(0).max(60),
          e: z.number().int().min(0).max(36),
        })
        .strict()
        .optional(),
      modelNote: z.literal(true).optional(),
    })
    .strict(),
  z
    .object({
      kind: z.literal("periodic"),
      trend: z.enum(["radius", "electronegativity", "ionization"]).optional(),
      highlight: z
        .object({
          period: z.number().int().min(1).max(7).optional(),
          group: z.number().int().min(1).max(18).optional(),
        })
        .strict()
        .optional(),
      modelNote: z.literal(true).optional(),
    })
    .strict(),
  z
    .object({
      kind: z.literal("bonding"),
      central: z
        .string()
        .regex(/^[A-Z][a-z]?$/)
        .max(2),
      ligands: z
        .array(
          z
            .string()
            .regex(/^[A-Z][a-z]?$/)
            .max(2),
        )
        .min(1)
        .max(6),
      valenceShown: z.boolean().optional(),
      modelNote: z.literal(true).optional(),
    })
    .strict(),
  z
    .object({
      kind: z.literal("balance-eq"),
      reactants: z.array(z.string().min(1).max(64)).min(1).max(8),
      products: z.array(z.string().min(1).max(64)).min(1).max(8),
      modelNote: z.literal(true).optional(),
    })
    .strict(),
  z
    .object({
      kind: z.literal("stoich"),
      start: z
        .object({
          value: z.number().finite().positive(),
          unit: z.string().min(1).max(32),
          formula: z.string().min(1).max(64).optional(),
        })
        .strict(),
      targetFormula: z.string().min(1).max(64),
      targetUnit: z.string().min(1).max(32),
      factors: z
        .array(
          z
            .object({
              id: z.string().min(1).max(32),
              numerator: z
                .object({
                  value: z.number().finite().positive(),
                  unit: z.string().min(1).max(32),
                  formula: z.string().min(1).max(64).optional(),
                })
                .strict(),
              denominator: z
                .object({
                  value: z.number().finite().positive(),
                  unit: z.string().min(1).max(32),
                  formula: z.string().min(1).max(64).optional(),
                })
                .strict(),
              distractor: z.boolean().optional(),
            })
            .strict(),
        )
        .min(1)
        .max(8),
      modelNote: z.literal(true).optional(),
    })
    .strict(),
  z
    .object({
      kind: z.literal("genetics"),
      mode: z.literal("punnett"),
      parents: z.tuple([z.string().min(1).max(12), z.string().min(1).max(12)]),
      traits: z
        .array(
          z
            .object({
              gene: z.string().min(1).max(16),
              dominantLabel: z.string().min(1).max(48),
              recessiveLabel: z.string().min(1).max(48),
            })
            .strict(),
        )
        .min(1)
        .max(2),
      modelNote: z.literal(true).optional(),
    })
    .strict(),
  z
    .object({
      kind: z.literal("genetics"),
      mode: z.literal("pedigree"),
      individuals: z
        .array(
          z
            .object({
              id: z.string().min(1).max(16),
              gen: z.number().int().min(1).max(8),
              sex: z.enum(["female", "male", "unknown"]),
              affected: z.boolean(),
              parents: z.array(z.string().min(1).max(16)).max(2).optional(),
            })
            .strict(),
        )
        .min(2)
        .max(40),
      options: z.array(z.string().min(1).max(48)).min(2).max(8),
      modelNote: z.literal(true).optional(),
    })
    .strict(),
  z
    .object({
      kind: z.literal("genetics"),
      mode: z.literal("codon"),
      template: z
        .string()
        .regex(/^[ACGT]+$/)
        .min(3)
        .max(90)
        .refine(
          (sequence) => sequence.length % 3 === 0,
          "template length must be a multiple of 3",
        ),
      modelNote: z.literal(true).optional(),
    })
    .strict(),
  z
    .object({
      kind: z.literal("vectors"),
      mass: z.number().finite().positive().max(100_000),
      forces: z
        .array(
          z
            .object({
              label: z.string().min(1).max(32),
              magnitude: z.number().finite().min(0).max(100_000),
              angleDeg: z.number().finite().min(-360).max(360),
            })
            .strict(),
        )
        .max(16)
        .optional(),
      mode: z.enum(["free-body", "components"]),
      modelNote: z.literal(true).optional(),
    })
    .strict(),
  z
    .object({
      kind: z.literal("datasets"),
      chart: z.enum(["line", "scatter", "bar"]),
      columns: z
        .array(
          z
            .object({
              key: z.string().min(1).max(32),
              labelKey: z.string().min(1).max(64).optional(),
              label: z.string().min(1).max(80),
              unit: z.string().max(32).optional(),
            })
            .strict(),
        )
        .min(2)
        .max(6),
      rows: z.array(z.array(z.number().finite()).min(2).max(6)).min(2).max(40),
      claims: z.array(z.string().min(1).max(160)).min(2).max(8),
      logScale: z.boolean().optional(),
      modelNote: z.literal(true).optional(),
    })
    .strict()
    .superRefine((dataset, ctx) => {
      dataset.rows.forEach((row, rowIndex) => {
        if (row.length !== dataset.columns.length)
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["rows", rowIndex],
            message: "row width must match the number of columns",
          });
      });
    }),
]);
export type SceneScienceActivity = z.infer<typeof sceneScienceActivitySchema>;

/**
 * SceneSpec v1. Field names follow SPECS §2 — the 3+2 astronaut scene in
 * `scenes/fixtures/` round-trips through this schema byte-for-byte.
 */
export const sceneSpecSchema = z
  .object({
    sceneId: z.string().min(1),
    tutor: z.enum(SCENE_TUTORS),
    band: z.enum(SCENE_BANDS),
    /** Theme pack key ("space" | "ocean" | "dinosaurs" | world keys). */
    theme: z.string().min(1),
    /** Standards / skill code — adult-facing, never shown raw to learners. */
    skill: z.string().min(1),
    /** Authoring title (adult-facing). */
    title: z.string().optional(),
    primitive: z.enum(SCENE_PRIMITIVES),
    /** Manipulate layout variant (AllTutors: ring | bin | tile). */
    variant: z.enum(["ring", "bin", "tile"]).optional(),
    /**
     * Voice locale for this scene's target-language content — a
     * region-qualified BCP-47 tag ("es-ES"), because voice selection wants a
     * region where markup only wants the language. Every source carrying
     * `lang` is spoken with THIS voice, never the UI-locale voice (Lingua
     * locale design: "target-language words are always spoken with the
     * target-language voice"). Absent = nothing on this scene is
     * target-language.
     */
    targetVoice: bcp47Schema.optional(),

    // ---- copy block (design-approved child-facing language) ----
    prompt: z.string().min(1),
    greet: z.string().optional(),
    nudge: z.string().optional(),
    oops: z.string().optional(),
    win: z.string().optional(),
    /** Alternate representation for the stuck/solve-together ladders. */
    another: z.string().optional(),

    // ---- elements ----
    manipulatives: z.array(sceneManipulativeGroupSchema).optional(),
    container: sceneContainerSchema.optional(),
    sources: z.array(sceneSourceSchema).optional(),
    zones: z.array(sceneZoneSchema).optional(),
    speech: sceneSpeechSchema.optional(),
    code: sceneCodeSchema.optional(),
    /** Pad voices for `pads` scenes (index order = echo-pattern indexes). */
    pads: z.array(scenePadSchema).min(2).max(6).optional(),
    /** Card set for `checkin` scenes (all cards are right answers). */
    cards: z.array(sceneCardSchema).min(2).max(6).optional(),
    bandActivity: sceneBandActivitySchema.optional(),
    scienceActivity: sceneScienceActivitySchema.optional(),

    answer: sceneAnswerSchema,
    /** Scaffold keys, in arrival order ("ten-frame", "count-on"). */
    scaffolds: z.array(z.string().min(1)).default([]),
    /** Celebration key resolved by the theme pack ("stars"). */
    celebration: z.string().optional(),
  })
  .strict()
  .superRefine((scene, ctx) => {
    const activity = scene.bandActivity;
    if (activity && ["timeline", "casefile", "classify", "mapgrid", "datachart", "flow", "program", "algoviz"].includes(activity.kind)) {
      validateP7Activity(activity as import("./p7-activities.js").P7Activity, message => ctx.addIssue({ code: z.ZodIssueCode.custom, message, path: ["bandActivity"] }));
    }
    if (scene.answer.kind === "program" && (activity?.kind !== "program" || (!activity.world && !activity.tests?.length && !scene.answer.hiddenTests?.length))) ctx.addIssue({ code: z.ZodIssueCode.custom, message: "program answer needs a program activity with world or tests" });
    if (scene.answer.kind === "program" && (!scene.answer.solution || activity?.kind !== "program" || !pixelProgramPasses(activity, scene.answer.solution, scene.answer.hiddenTests))) ctx.addIssue({ code: z.ZodIssueCode.custom, message: "program answer needs a solution that passes every test and world goal", path: ["answer", "solution"] });
    if (scene.answer.kind === "path") {
      const rule = scene.answer;
      if (activity?.kind !== "flow" || ![rule.from, rule.to, ...(rule.mustVisit ?? [])].every(id => activity.nodes.some(n => n.id === id))) ctx.addIssue({ code: z.ZodIssueCode.custom, message: "path answer requires flow nodes" });
    }
    if (scene.answer.kind === "assign") {
      const keys = activity?.kind === "timeline" ? [...activity.events.map(e => e.id), ...(activity.links ? activity.events.slice(1).map((_, i) => `link:${i}`) : [])] : activity?.kind === "classify" ? activity.items.map(i => i.id) : activity?.kind === "flow" && activity.task !== "path" ? ["pick"] : activity && "questions" in activity ? activity.questions?.map(q => q.id) ?? [] : [];
      if (!Object.keys(scene.answer.accepted).every(k => keys.includes(k))) ctx.addIssue({ code: z.ZodIssueCode.custom, message: "assign keys must reference activity ids" });
    }
    const issue = (message: string) =>
      ctx.addIssue({ code: z.ZodIssueCode.custom, message });

    if (scene.bandActivity && scene.scienceActivity) {
      issue("scene cannot have both bandActivity and scienceActivity payloads");
    }

    if (
      scene.answer.kind === "values" &&
      scene.answer.proofGraph &&
      !validProofGraph(scene.answer.proofGraph)
    )
      issue("proofGraph must be acyclic with unique nodes and reachable goals");
    if (
      scene.bandActivity?.kind === "funcgraph" &&
      scene.bandActivity.family === "quadratic" &&
      scene.bandActivity.points.length !== 3
    )
      issue("quadratic grapher requires three target points");
    if (scene.bandActivity?.kind === "mathlab") {
      const model = scene.bandActivity.model;
      if (model.mode === "probability" && model.favourable > model.outcomes)
        issue("favourable outcomes cannot exceed sample space");
      if (
        model.mode === "equation" &&
        model.leftCoefficient === model.rightCoefficient
      )
        issue("equation workbench needs one finite solution");
      if (model.mode === "proof") {
        const graph =
          scene.answer.kind === "values" ? scene.answer.proofGraph : undefined;
        const ids = new Set(model.cards.map((card) => card.id));
        if (
          !graph ||
          ids.size !== model.cards.length ||
          graph.nodes.some((node) => !ids.has(node.id)) ||
          graph.nodes.length !== ids.size
        )
          issue("proof cards must match the server proof graph");
      }
    }

    if (
      (scene.primitive === "manipulate" || scene.primitive === "order") &&
      !scene.bandActivity &&
      !scene.scienceActivity
    ) {
      const hero = (scene.manipulatives?.length ?? 0) > 0 && !!scene.container;
      const explicit =
        (scene.sources?.length ?? 0) > 0 && (scene.zones?.length ?? 0) > 0;
      if (!hero && !explicit) {
        issue(
          `${scene.primitive} scenes need manipulatives + container (hero dialect), sources + zones (topic dialect), or a bandActivity payload`,
        );
      }
      if (hero && scene.container) {
        const total = (scene.manipulatives ?? []).reduce(
          (sum, g) => sum + g.count,
          0,
        );
        if (total > scene.container.slots) {
          issue(
            `container has ${scene.container.slots} slots but ${total} manipulatives`,
          );
        }
      }
      if (explicit && scene.zones) {
        const capacity = scene.zones.reduce(
          (sum, zn) => sum + (zn.capacity ?? 1),
          0,
        );
        const placeable = (scene.sources ?? []).filter((s) => {
          if (s.category === "x") return false; // distractors never need a home
          return scene.zones!.some(
            (zn) => zn.accepts === "*" || zn.accepts === s.category,
          );
        }).length;
        if (placeable > capacity) {
          issue(
            `zones hold ${capacity} items but ${placeable} sources must be placed`,
          );
        }
      }
    }
    if (scene.answer.kind === "choice") {
      const { options, correct } = scene.answer;
      if (!options.some((o) => o === correct)) {
        issue("choice answer: correct value must be one of options");
      }
    }
    if (scene.answer.kind === "placement") {
      const hasTargets =
        ((scene.sources?.length ?? 0) > 0 && (scene.zones?.length ?? 0) > 0) ||
        ((scene.manipulatives?.length ?? 0) > 0 && !!scene.container);
      if (!hasTargets)
        issue(
          "placement answer needs sources + zones (or manipulatives + container)",
        );
    }
    if (scene.primitive === "speak" && !scene.speech) {
      issue("speak scenes need a speech block");
    }
    if (
      scene.primitive === "pads" &&
      scene.answer.kind !== "echo" &&
      scene.answer.kind !== "none"
    ) {
      issue(
        "pads scenes are answered by echoing the pattern (answer.kind 'echo') or unscored",
      );
    }
    if (scene.answer.kind === "goal" && scene.primitive !== "code") {
      issue("goal answers belong to code scenes");
    }
  });

export type SceneSpec = z.infer<typeof sceneSpecSchema>;
/** Authoring input type (before defaults are applied). */
export type SceneSpecInput = z.input<typeof sceneSpecSchema>;

/** Result shape shared by the boundary validator (Session 4). */
export interface SceneSpecValidation {
  ok: boolean;
  scene: SceneSpec | null;
  /** Human-readable issues (path: message), empty when ok. */
  issues: string[];
}

/**
 * Validate an untrusted candidate (agent output, seed file, fixture).
 * Never throws — the Session-4 boundary turns `ok: false` into one
 * auto-repair retry, then the vetted-seed fallback.
 */
export function validateSceneSpec(candidate: unknown): SceneSpecValidation {
  const parsed = sceneSpecSchema.safeParse(candidate);
  if (parsed.success) return { ok: true, scene: parsed.data, issues: [] };
  return {
    ok: false,
    scene: null,
    issues: parsed.error.issues.map(
      (i) => `${i.path.join(".") || "(root)"}: ${i.message}`,
    ),
  };
}
