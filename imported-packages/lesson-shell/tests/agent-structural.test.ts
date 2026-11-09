/**
 * Agent structural actions — switch_modality pure engine (GAP TAP-12;
 * design: AIVO Learner Shell spec §2 — agent actions structurally real).
 *
 * Pins the honesty contract:
 *  1. candidates are CONSERVATIVE — they derive only from authored assets
 *     (visual / readAloud|prompt / simplePrompt) and the render flags already
 *     in force; a modality with no authored variant is never offered, and
 *     kinesthetic is never offered at all (no template carries one, and the
 *     engine never generates);
 *  2. `applySwitchModality` re-presents the SAME step — the returned copy
 *     differs from the input ONLY in `presentation` (identity, choices,
 *     answers, scoring and hints all deep-equal);
 *  3. every refusal path is honest and typed (no_step / unknown_modality /
 *     already_presented / no_variant) — never a pretended application;
 *  4. the engine is pure and deterministic: same inputs, same outputs, and
 *     the input lesson is never mutated.
 */
import { describe, expect, it } from "vitest";
import {
  applySwitchModality,
  describeModalityCandidates,
  STEP_MODALITIES,
  type StepModality,
} from "../src/agent-structural.js";
import { NOVA_TEMPLATES } from "../src/templates/nova.js";
import type { Lesson, RenderProfile, Step } from "../src/types.js";

const lesson: Lesson = NOVA_TEMPLATES[0].lesson;

/** Real authored guided step: visual + differing simplePrompt + speakable prompt. */
const guided = lesson.steps.find((s): s is Step => s.kind === "guided")!;
const guidedIndex = lesson.steps.indexOf(guided);
/** Real authored checkin: differing simplePrompt, speakable prompt, NO visual. */
const checkin = lesson.steps.find((s): s is Step => s.kind === "checkin")!;

/** Full render profile with every flag off (absent flags never add variants). */
function rp(overrides: Partial<RenderProfile> = {}): RenderProfile {
  return {
    readAloudAuto: false,
    chunking: false,
    reducedChoices: false,
    largeText: false,
    visualsFirst: false,
    simplifiedCopy: false,
    breakReminders: false,
    confidenceGoal: false,
    voiceSupport: false,
    extraWaitTime: false,
    reducedMotion: false,
    highContrast: false,
    switchScan: false,
    supports: [],
    brainLine: "",
    ...overrides,
  };
}

function lessonWith(step: Step): { lesson: Lesson; index: number } {
  return { lesson: { ...lesson, steps: [...lesson.steps, step] }, index: lesson.steps.length };
}

const modalities = (step: Step, profile?: RenderProfile | null) =>
  describeModalityCandidates(step, profile).map((c) => c.modality);

describe("describeModalityCandidates — conservative on authored assets", () => {
  it("offers exactly the authored variants on a fully-authored step (and never kinesthetic)", () => {
    const candidates = describeModalityCandidates(guided, rp());
    expect(candidates).toEqual([
      { modality: "visual", means: "visuals_first" },
      { modality: "auditory", means: "auto_read_aloud" },
      { modality: "reading", means: "simplified_text" },
    ]);
    expect(modalities(guided, rp())).not.toContain("kinesthetic");
  });

  it("no authored visual asset → no visual candidate", () => {
    expect(checkin.visual).toBeUndefined();
    expect(modalities(checkin, rp())).not.toContain("visual");
  });

  it("renderProfile.readAloudAuto already on → no auditory candidate (the flag already serves it)", () => {
    expect(modalities(guided, rp({ readAloudAuto: true }))).not.toContain("auditory");
  });

  it("renderProfile.visualsFirst already on → no visual candidate", () => {
    expect(modalities(guided, rp({ visualsFirst: true }))).not.toContain("visual");
  });

  it("renderProfile.simplifiedCopy already on → no reading candidate", () => {
    expect(modalities(guided, rp({ simplifiedCopy: true }))).not.toContain("reading");
  });

  it("simplePrompt identical to the prompt → no reading candidate (not a real variant)", () => {
    const identical: Step = { ...guided, id: "x-identical", simplePrompt: guided.prompt };
    expect(modalities(identical, rp())).not.toContain("reading");
    // Whitespace-only differences are not a variant either.
    const padded: Step = { ...guided, id: "x-padded", simplePrompt: `  ${guided.prompt}  ` };
    expect(modalities(padded, rp())).not.toContain("reading");
  });

  it("an already-presented modality is not offered again", () => {
    const presented: Step = {
      ...guided,
      presentation: { modality: "visual", visualsFirst: true },
    };
    expect(modalities(presented, rp())).not.toContain("visual");
  });

  it("non-presentable kinds (welcome/intake and stage-rendered steps) → empty", () => {
    const welcome = lesson.steps.find((s) => s.kind === "welcome")!;
    expect(describeModalityCandidates(welcome, rp())).toEqual([]);
    for (const kind of ["intake", "manipulate", "ink"] as const) {
      const step: Step = { ...guided, id: `x-${kind}`, kind };
      expect(describeModalityCandidates(step, rp()), kind).toEqual([]);
    }
  });

  it("a blank prompt with no readAloud script → no auditory candidate", () => {
    const silent: Step = { ...checkin, id: "x-silent", prompt: "   ", readAloud: undefined };
    expect(modalities(silent, rp())).not.toContain("auditory");
  });
});

describe("applySwitchModality — re-presentation of the SAME step", () => {
  const stripPresentation = ({ presentation: _p, ...rest }: Step) => rest;

  it.each([
    ["visual", { modality: "visual", visualsFirst: true }],
    ["auditory", { modality: "auditory", autoReadAloud: true }],
    ["reading", { modality: "reading", simplifiedText: true }],
  ] as const)("%s: the returned step differs ONLY in presentation", (modality, presentation) => {
    const result = applySwitchModality(lesson, guidedIndex, modality, rp());
    if (!result.ok) throw new Error(`expected ok, got ${result.reason}`);
    expect(result.modality).toBe(modality);
    expect(result.step.presentation).toEqual(presentation);
    // Deep-compare everything BUT presentation: id, kind, stage, prompt,
    // choices, answer, scoring fields, hints — the contract is untouched.
    expect(stripPresentation(result.step)).toEqual(stripPresentation(guided));
    // It is a copy — the lesson's own step object is never mutated.
    expect(result.step).not.toBe(guided);
    expect(lesson.steps[guidedIndex].presentation).toBeUndefined();
  });

  it("refuses no_step for a cursor with no step", () => {
    expect(applySwitchModality(lesson, lesson.steps.length, "visual", rp())).toEqual({
      ok: false,
      reason: "no_step",
    });
    expect(applySwitchModality(lesson, -1, "visual", rp())).toEqual({ ok: false, reason: "no_step" });
  });

  it("refuses unknown_modality outside the closed vocabulary", () => {
    expect(applySwitchModality(lesson, guidedIndex, "smell" as StepModality, rp())).toEqual({
      ok: false,
      reason: "unknown_modality",
    });
  });

  it("refuses already_presented when the step is already in that modality", () => {
    const presented: Step = { ...guided, presentation: { modality: "reading", simplifiedText: true } };
    const { lesson: withStep, index } = lessonWith(presented);
    expect(applySwitchModality(withStep, index, "reading", rp())).toEqual({
      ok: false,
      reason: "already_presented",
    });
  });

  it("refuses no_variant when no authored asset backs the modality", () => {
    // kinesthetic: never offered, on ANY step — no template authors one.
    for (let i = 0; i < lesson.steps.length; i++) {
      expect(applySwitchModality(lesson, i, "kinesthetic", rp()), lesson.steps[i].id).toEqual({
        ok: false,
        reason: "no_variant",
      });
    }
    // visual on a step with no authored visual asset.
    const checkinIndex = lesson.steps.indexOf(checkin);
    expect(applySwitchModality(lesson, checkinIndex, "visual", rp())).toEqual({
      ok: false,
      reason: "no_variant",
    });
    // auditory when the readAloudAuto flag already serves it.
    expect(applySwitchModality(lesson, guidedIndex, "auditory", rp({ readAloudAuto: true }))).toEqual({
      ok: false,
      reason: "no_variant",
    });
  });

  it("is deterministic and never mutates its inputs", () => {
    const before = JSON.stringify(lesson);
    const profile = rp();
    for (const modality of STEP_MODALITIES) {
      const a = applySwitchModality(lesson, guidedIndex, modality, profile);
      const b = applySwitchModality(lesson, guidedIndex, modality, profile);
      expect(a).toEqual(b);
    }
    expect(JSON.stringify(lesson)).toBe(before);
    expect(profile).toEqual(rp());
  });
});
