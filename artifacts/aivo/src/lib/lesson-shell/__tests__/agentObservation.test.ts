/**
 * Phase 9 — agent observation mapping + action application (useLessonSession
 * pure helpers).
 *
 * The shared hook observes ONLY guided/check beats and builds every field
 * from real shell state. These tests pin the step→beat mapping and the
 * out-of-range guards against a real authored template, so a hook change
 * cannot silently start observing teach/reflect beats or send a cursor the
 * server would reject. The applier tests (TAP-12) pin the honest mapping of
 * accepted actions onto EXISTING shell mechanics — especially that advance
 * and remediate can never overrule the deterministic verdict.
 */
import { describe, expect, it } from "vitest";
import {
  agentBeatKindFor,
  applyAgentActionThroughShell,
  buildAgentObservation,
  isAgentSurfaceRenderable,
  surfaceRequiresCaptureConsent,
  type AgentShellEffects,
  type AgentShellSnapshot,
} from "../useLessonSession";
import type { AgentTurnDecision } from "../../api/lesson-shell";
import { NOVA_TEMPLATES } from "../../../../../../packages/lesson-shell/src/templates/nova.js";
import type { ClientStep, RenderProfile, Step } from "@aivo/lesson-shell";

const lesson = NOVA_TEMPLATES[0].lesson;
/** The durable-verdict receipt (A06): what the observation carries INSTEAD of a verdict. */
const receipt = {
  kind: "lesson_shell_step" as const,
  lessonSessionId: "sess-1",
  stepId: "s-guided",
  clientEventId: "evt-1:verdict",
};
const base = {
  stepIndex: 2,
  totalSteps: lesson.steps.length,
  response: { choiceIndex: 1 },
  receipt,
  secondsOnBeat: 12,
};

describe("agentBeatKindFor", () => {
  it("maps isCheck steps to check and guided steps to guided", () => {
    const guided = lesson.steps.find((s) => s.kind === "guided" && !s.isCheck);
    const check = lesson.steps.find((s) => s.isCheck);
    expect(guided && agentBeatKindFor(guided)).toBe("guided");
    expect(check && agentBeatKindFor(check)).toBe("check");
  });

  it("returns null for every other step kind (deterministic-only beats)", () => {
    for (const step of lesson.steps) {
      if (step.isCheck || step.kind === "guided") continue;
      expect(agentBeatKindFor(step)).toBeNull();
    }
  });
});

describe("buildAgentObservation", () => {
  const guided = lesson.steps.find((s): s is Step => s.kind === "guided" && !s.isCheck)!;

  it("builds the typed observation from real shell state, carrying the receipt and no verdict", () => {
    const idx = lesson.steps.indexOf(guided);
    const obs = buildAgentObservation({ ...base, step: guided, stepIndex: idx });
    expect(obs).not.toBeNull();
    expect(obs).toEqual({
      beatIndex: idx,
      totalBeats: lesson.steps.length,
      beatKind: "guided",
      prompt: guided.prompt,
      learnerResponse: JSON.stringify({ choiceIndex: 1 }),
      secondsOnBeat: 12,
      receipt,
    });
    // The server rejects any of these outright (client_scored_observation_rejected).
    for (const key of ["isCorrect", "correct", "score", "hintsUsed", "scaffoldsUsed", "attemptsOnBeat", "recentMissStreak", "expectedAnswer"]) {
      expect(obs, key).not.toHaveProperty(key);
    }
  });

  it("keeps text/transcript responses readable and serializes the rest", () => {
    const text = buildAgentObservation({ ...base, step: guided, response: { text: "sixths" } });
    expect(text?.learnerResponse).toBe("sixths");
    const voice = buildAgentObservation({ ...base, step: guided, response: { transcript: "six" } });
    expect(voice?.learnerResponse).toBe("six");
    const tap = buildAgentObservation({ ...base, step: guided, response: { choiceIndex: 2 } });
    expect(tap?.learnerResponse).toBe(JSON.stringify({ choiceIndex: 2 }));
  });

  it("returns null for non-observable beats (never invents a beatKind)", () => {
    const teach = lesson.steps.find((s) => s.kind === "teach" || s.kind === "welcome")!;
    expect(buildAgentObservation({ ...base, step: teach })).toBeNull();
  });

  it("returns null for a cursor the server would reject", () => {
    expect(buildAgentObservation({ ...base, step: guided, stepIndex: -1 })).toBeNull();
    expect(
      buildAgentObservation({ ...base, step: guided, stepIndex: lesson.steps.length, totalSteps: lesson.steps.length }),
    ).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// TAP-12 — accepted-action application through existing shell mechanics
// ---------------------------------------------------------------------------

const guidedStep = lesson.steps.find((s): s is Step => s.kind === "guided" && !s.isCheck)!;
const checkStep = lesson.steps.find((s): s is Step => Boolean(s.isCheck))!;
const teachStep = lesson.steps.find((s): s is Step => s.kind !== "guided" && !s.isCheck)!;

function decisionFor(action: Record<string, unknown> | null): AgentTurnDecision {
  return {
    kind: action ? "action" : "deterministic",
    action: (action as AgentTurnDecision["action"]) ?? null,
    effect: null,
    reason: null,
    rung: "policy",
    seq: 7,
    latencyMs: 42,
  };
}

/** Effect recorder: every triggered shell mechanic lands in `calls`, in order. */
function recorder(overrides: Partial<AgentShellEffects> = {}) {
  const calls: string[] = [];
  const presentedSteps: ClientStep[] = [];
  const presentedSurfaces: Array<{ surfaceType: string; spec: Record<string, unknown> }> = [];
  const fx: AgentShellEffects = {
    say: (t) => calls.push(`say:${t}`),
    revealScaffold: (t) => calls.push(`scaffold:${t}`),
    offerBreak: () => calls.push("offerBreak"),
    offerEndEarly: () => calls.push("offerEndEarly"),
    tapNext: () => calls.push("tapNext"),
    applyStepPresentation: (s) => {
      presentedSteps.push(s);
      calls.push(`presentStep:${s.id}`);
    },
    presentSurface: (s) => {
      presentedSurfaces.push(s);
      calls.push(`presentSurface:${s.surfaceType}`);
    },
    ...overrides,
  };
  return { calls, fx, presentedSteps, presentedSurfaces };
}

const guidedIndex = lesson.steps.indexOf(guidedStep);

function ctx(partial: Partial<AgentShellSnapshot>): AgentShellSnapshot {
  return {
    step: guidedStep,
    lesson,
    stepIndex: guidedIndex,
    renderProfile: null,
    captureConsent: false,
    lastVerdict: null,
    hasPendingAdvance: false,
    breakOfferDeclinedForStep: false,
    ...partial,
  };
}

describe("applyAgentActionThroughShell — remediate", () => {
  const remediate = { kind: "remediate", focus: "Compare the denominators first", approach: "re_explain" };

  it("acknowledges applied:true when the verdict carried the engine's replacementSteps (structural reteach already in effect)", () => {
    const { calls, fx } = recorder();
    // A failed check is exactly the state the engine's RETEACH branch fires
    // on: result "support" + replacementSteps applied by the answer path.
    const result = applyAgentActionThroughShell(
      decisionFor(remediate),
      ctx({
        step: checkStep,
        lastVerdict: { result: "support", engineAppliedReplacementSteps: true },
        hasPendingAdvance: true,
      }),
      fx,
    );
    expect(result.applied).toBe(true);
    expect(result.note).toMatch(/replacementSteps/);
    // No parallel mechanics fire: the structure already changed and the
    // learner's own Next tap walks into the reteach sequence.
    expect(calls).toEqual([]);
  });

  it("degrades to the scaffold surface with applied:'partial' when no replacementSteps came (wrong #1 retry)", () => {
    const { calls, fx } = recorder();
    const result = applyAgentActionThroughShell(
      decisionFor(remediate),
      ctx({ step: guidedStep, lastVerdict: { result: "incorrect", engineAppliedReplacementSteps: false } }),
      fx,
    );
    expect(result.applied).toBe("partial");
    expect(result.note).toMatch(/scaffold/);
    expect(calls).toEqual(["scaffold:Compare the denominators first"]);
  });

  it("refuses with guard_verdict when the verdict recorded no miss (machine authority)", () => {
    for (const lastVerdict of [
      { result: "correct" as const, engineAppliedReplacementSteps: false },
      // Gentle scoring never judges wrongness — remediation must not either.
      { result: "accepted" as const, engineAppliedReplacementSteps: false },
      null,
    ]) {
      const { calls, fx } = recorder();
      const result = applyAgentActionThroughShell(
        decisionFor(remediate),
        ctx({ step: checkStep, lastVerdict }),
        fx,
      );
      expect(result).toEqual({ applied: false, reason: "guard_verdict" });
      expect(calls).toEqual([]);
    }
  });

  it("refuses outside guided/check beats (a late decision cannot chase the learner onto a teach step)", () => {
    const { calls, fx } = recorder();
    const result = applyAgentActionThroughShell(
      decisionFor(remediate),
      ctx({ step: teachStep, lastVerdict: { result: "incorrect", engineAppliedReplacementSteps: false } }),
      fx,
    );
    expect(result).toEqual({ applied: false, reason: "guard_verdict" });
    expect(calls).toEqual([]);
  });

  it("never fakes an application when the action carries no focus text", () => {
    const { calls, fx } = recorder();
    const result = applyAgentActionThroughShell(
      decisionFor({ kind: "remediate", focus: "   " }),
      ctx({ step: guidedStep, lastVerdict: { result: "incorrect", engineAppliedReplacementSteps: false } }),
      fx,
    );
    expect(result).toEqual({ applied: false, reason: "no_reteach_text" });
    expect(calls).toEqual([]);
  });
});

describe("applyAgentActionThroughShell — advance", () => {
  it("auto-taps the EXISTING next transition when the deterministic verdict already authorized it", () => {
    const { calls, fx } = recorder();
    const result = applyAgentActionThroughShell(
      decisionFor({ kind: "advance", encouragement: "Nice work — keep going!" }),
      ctx({
        step: checkStep,
        lastVerdict: { result: "correct", engineAppliedReplacementSteps: false },
        hasPendingAdvance: true,
      }),
      fx,
    );
    expect(result).toEqual({ applied: true });
    // Encouragement lands AFTER the tap so the coach line survives the
    // advance reset and shows on the new step.
    expect(calls).toEqual(["tapNext", "say:Nice work — keep going!"]);
  });

  it("refuses with guard_verdict when the verdict does not permit advancing", () => {
    const { calls, fx } = recorder();
    const result = applyAgentActionThroughShell(
      decisionFor({ kind: "advance" }),
      ctx({
        step: checkStep,
        lastVerdict: { result: "incorrect", engineAppliedReplacementSteps: false },
        hasPendingAdvance: false,
      }),
      fx,
    );
    expect(result).toEqual({ applied: false, reason: "guard_verdict" });
    expect(calls).toEqual([]);
  });

  it("refuses when the pending advance was already consumed (stale decision after the learner's own tap)", () => {
    const { calls, fx } = recorder();
    const result = applyAgentActionThroughShell(
      decisionFor({ kind: "advance" }),
      ctx({ step: guidedStep, lastVerdict: null, hasPendingAdvance: false }),
      fx,
    );
    expect(result).toEqual({ applied: false, reason: "guard_verdict" });
    expect(calls).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// TAP-12 — switch_modality through the structural engine (spec §2)
// ---------------------------------------------------------------------------

const rpAllOff: RenderProfile = {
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
};

describe("applyAgentActionThroughShell — switch_modality (structural engine)", () => {
  it("applies a REAL authored variant: the re-presented step swaps in, differing only in presentation", () => {
    const { calls, fx, presentedSteps } = recorder();
    const result = applyAgentActionThroughShell(
      decisionFor({ kind: "switch_modality", modality: "reading" }),
      ctx({}),
      fx,
    );
    expect(result.applied).toBe(true);
    expect(result.note).toMatch(/simplified_text/);
    expect(calls).toEqual([`presentStep:${guidedStep.id}`]);
    // The swapped step is the SAME step re-presented: identity, choices,
    // answer, scoring and hints untouched — only `presentation` differs.
    const presented = presentedSteps[0];
    const { presentation, ...rest } = presented;
    const { presentation: _orig, ...origRest } = guidedStep;
    expect(presentation).toEqual({ modality: "reading", simplifiedText: true });
    expect(rest).toEqual(origRest);
  });

  it("applies the visual variant only where a visual is authored (visuals_first means)", () => {
    const { fx, presentedSteps } = recorder();
    const result = applyAgentActionThroughShell(
      decisionFor({ kind: "switch_modality", modality: "visual" }),
      ctx({}),
      fx,
    );
    expect(result.applied).toBe(true);
    expect(result.note).toMatch(/visuals_first/);
    expect(presentedSteps[0].presentation).toEqual({ modality: "visual", visualsFirst: true });
  });

  it("refuses kinesthetic honestly — no template authors a manipulative variant (no_variant)", () => {
    const { calls, fx } = recorder();
    expect(
      applyAgentActionThroughShell(decisionFor({ kind: "switch_modality", modality: "kinesthetic" }), ctx({}), fx),
    ).toEqual({ applied: false, reason: "no_variant" });
    expect(calls).toEqual([]);
  });

  it("refuses no_variant when a render flag already serves the modality (readAloudAuto → auditory)", () => {
    const { calls, fx } = recorder();
    expect(
      applyAgentActionThroughShell(
        decisionFor({ kind: "switch_modality", modality: "auditory" }),
        ctx({ renderProfile: { ...rpAllOff, readAloudAuto: true } }),
        fx,
      ),
    ).toEqual({ applied: false, reason: "no_variant" });
    expect(calls).toEqual([]);
  });

  it("passes the engine's other refusals through: already_presented / unknown_modality / no_step", () => {
    const presentedLesson = {
      ...lesson,
      steps: lesson.steps.map((s, i) =>
        i === guidedIndex ? { ...s, presentation: { modality: "reading" as const, simplifiedText: true } } : s,
      ),
    };
    const { calls, fx } = recorder();
    expect(
      applyAgentActionThroughShell(
        decisionFor({ kind: "switch_modality", modality: "reading" }),
        ctx({ lesson: presentedLesson }),
        fx,
      ),
    ).toEqual({ applied: false, reason: "already_presented" });
    expect(
      applyAgentActionThroughShell(decisionFor({ kind: "switch_modality", modality: "smell" }), ctx({}), fx),
    ).toEqual({ applied: false, reason: "unknown_modality" });
    expect(
      applyAgentActionThroughShell(
        decisionFor({ kind: "switch_modality", modality: "visual" }),
        ctx({ stepIndex: lesson.steps.length }),
        fx,
      ),
    ).toEqual({ applied: false, reason: "no_step" });
    expect(calls).toEqual([]);
  });

  it("refuses honestly when the presentation mechanic is not wired (shell_unavailable)", () => {
    const { calls, fx } = recorder({ applyStepPresentation: null });
    expect(
      applyAgentActionThroughShell(decisionFor({ kind: "switch_modality", modality: "reading" }), ctx({}), fx),
    ).toEqual({ applied: false, reason: "shell_unavailable" });
    expect(
      applyAgentActionThroughShell(
        decisionFor({ kind: "switch_modality", modality: "reading" }),
        ctx({ lesson: null }),
        recorder().fx,
      ),
    ).toEqual({ applied: false, reason: "shell_unavailable" });
    expect(calls).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// TAP-12 — present_surface through the existing surface renderer path
// ---------------------------------------------------------------------------

describe("applyAgentActionThroughShell — present_surface", () => {
  const choiceSpec = {
    prompt: "Pick the bigger fraction",
    choices: [
      { id: "a", label: "2/4" },
      { id: "b", label: "3/4", correct: true },
    ],
  };

  it("applies a renderable surface: the slot mount carries {surfaceType, spec}", () => {
    const { calls, fx, presentedSurfaces } = recorder();
    const result = applyAgentActionThroughShell(
      decisionFor({ kind: "present_surface", surface_type: "choice_grid", spec: choiceSpec }),
      ctx({}),
      fx,
    );
    expect(result).toEqual({ applied: true });
    expect(calls).toEqual(["presentSurface:choice_grid"]);
    expect(presentedSurfaces[0]).toEqual({ surfaceType: "choice_grid", spec: choiceSpec });
  });

  it("refuses a capture-type surface without recorded consent BEFORE mounting (consent_required)", () => {
    const { calls, fx } = recorder();
    const result = applyAgentActionThroughShell(
      decisionFor({ kind: "present_surface", surface_type: "voice_response", spec: { prompt: "Say it" } }),
      ctx({ captureConsent: false }),
      fx,
    );
    expect(result).toEqual({ applied: false, reason: "consent_required" });
    // Never mount-then-block: NOTHING fired.
    expect(calls).toEqual([]);
  });

  it("mounts the capture-type surface when a real consent is recorded", () => {
    const { calls, fx } = recorder();
    const result = applyAgentActionThroughShell(
      decisionFor({ kind: "present_surface", surface_type: "voice_response", spec: { prompt: "Say it" } }),
      ctx({ captureConsent: true }),
      fx,
    );
    expect(result).toEqual({ applied: true });
    expect(calls).toEqual(["presentSurface:voice_response"]);
  });

  it("acknowledges an unrenderable type as partial with NO mount (the current step is the alternate)", () => {
    for (const surfaceType of ["graph", "hologram_projector"]) {
      const { calls, fx } = recorder();
      const result = applyAgentActionThroughShell(
        decisionFor({ kind: "present_surface", surface_type: surfaceType, spec: { prompt: "Look" } }),
        ctx({}),
        fx,
      );
      expect(result.applied).toBe("partial");
      expect(result.reason).toBe("surface_unrenderable");
      expect(result.note).toMatch(/nothing mounted/);
      expect(calls, surfaceType).toEqual([]);
    }
  });

  it("a spec the adapter's validation rejects never mounts either (unsafe markup → partial, no mount)", () => {
    const { calls, fx } = recorder();
    const result = applyAgentActionThroughShell(
      decisionFor({
        kind: "present_surface",
        surface_type: "choice_grid",
        spec: { ...choiceSpec, prompt: "<script>alert(1)</script>" },
      }),
      ctx({}),
      fx,
    );
    expect(result.applied).toBe("partial");
    expect(result.reason).toBe("surface_unrenderable");
    expect(calls).toEqual([]);
  });

  it("refuses honestly when the slot is not wired (shell_unavailable)", () => {
    const { calls, fx } = recorder({ presentSurface: null });
    expect(
      applyAgentActionThroughShell(
        decisionFor({ kind: "present_surface", surface_type: "choice_grid", spec: choiceSpec }),
        ctx({}),
        fx,
      ),
    ).toEqual({ applied: false, reason: "shell_unavailable" });
    expect(calls).toEqual([]);
  });
});

describe("present_surface guards (pure)", () => {
  it("derives capture consent need from the type name (mic/camera/upload tokens)", () => {
    expect(surfaceRequiresCaptureConsent("voice_response")).toBe(true);
    expect(surfaceRequiresCaptureConsent("photo_upload")).toBe(true);
    expect(surfaceRequiresCaptureConsent("camera_check")).toBe(true);
    expect(surfaceRequiresCaptureConsent("audio_recording")).toBe(true);
    expect(surfaceRequiresCaptureConsent("choice_grid")).toBe(false);
    expect(surfaceRequiresCaptureConsent("number_line")).toBe(false);
    expect(surfaceRequiresCaptureConsent("scratchpad")).toBe(false);
  });

  it("renderability agrees with the beat adapter's direct-render set", () => {
    expect(isAgentSurfaceRenderable("choice_grid", { prompt: "Pick" })).toBe(true);
    expect(isAgentSurfaceRenderable("number_line", { prompt: "Place it" })).toBe(true);
    // Supported by the adapter but NOT direct-render → honest no.
    expect(isAgentSurfaceRenderable("graph", { prompt: "Read the graph" })).toBe(false);
    expect(isAgentSurfaceRenderable("hologram_projector", {})).toBe(false);
  });
});

describe("applyAgentActionThroughShell — unchanged action mappings", () => {
  it("still applies say / insert_scaffold directly, and PRESENTS offer_break / end_early confirm-first", () => {
    const { calls, fx } = recorder();
    expect(applyAgentActionThroughShell(decisionFor({ kind: "say", text: "You spotted the pattern." }), ctx({}), fx)).toEqual({ applied: true });
    expect(applyAgentActionThroughShell(decisionFor({ kind: "insert_scaffold", scaffold: "Try a number line." }), ctx({}), fx)).toEqual({ applied: true });
    // Confirm-first (spec §2): the OFFER is the applied action — the honest
    // note records that the real break/exit runs only on learner confirm.
    const breakResult = applyAgentActionThroughShell(decisionFor({ kind: "offer_break" }), ctx({}), fx);
    expect(breakResult.applied).toBe(true);
    expect(breakResult.note).toMatch(/confirmation/);
    const endResult = applyAgentActionThroughShell(decisionFor({ kind: "end_early" }), ctx({}), fx);
    expect(endResult.applied).toBe(true);
    expect(endResult.note).toMatch(/confirm/);
    expect(calls).toEqual([
      "say:You spotted the pattern.",
      "scaffold:Try a number line.",
      "offerBreak",
      "offerEndEarly",
    ]);
  });

  it("never starts a break or exits directly — only the offer surfaces fire", () => {
    const { calls, fx } = recorder();
    applyAgentActionThroughShell(decisionFor({ kind: "offer_break" }), ctx({}), fx);
    applyAgentActionThroughShell(decisionFor({ kind: "end_early" }), ctx({}), fx);
    expect(calls).not.toContain("startBreak");
    expect(calls).not.toContain("exitAndSave");
    expect(calls).toEqual(["offerBreak", "offerEndEarly"]);
  });

  it("honors a decline: no re-offer of a break on the same step (learner_declined)", () => {
    const { calls, fx } = recorder();
    const result = applyAgentActionThroughShell(
      decisionFor({ kind: "offer_break" }),
      ctx({ breakOfferDeclinedForStep: true }),
      fx,
    );
    expect(result).toEqual({ applied: false, reason: "learner_declined" });
    expect(calls).toEqual([]);
  });

  it("refuses honestly when the offer surfaces are not wired (shell_unavailable)", () => {
    const { calls, fx } = recorder({ offerBreak: null, offerEndEarly: null });
    expect(applyAgentActionThroughShell(decisionFor({ kind: "offer_break" }), ctx({}), fx)).toEqual({
      applied: false,
      reason: "shell_unavailable",
    });
    expect(applyAgentActionThroughShell(decisionFor({ kind: "end_early" }), ctx({}), fx)).toEqual({
      applied: false,
      reason: "shell_unavailable",
    });
    expect(calls).toEqual([]);
  });

  it("acknowledges a deterministic turn as not applied", () => {
    const { fx } = recorder();
    expect(applyAgentActionThroughShell(decisionFor(null), ctx({}), fx)).toEqual({
      applied: false,
      reason: "deterministic_turn",
    });
  });
});
