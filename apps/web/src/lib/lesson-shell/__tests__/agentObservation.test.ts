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
  type AgentShellEffects,
  type AgentShellSnapshot,
} from "../useLessonSession";
import type { AgentTurnDecision } from "../../api/lesson-shell";
import { NOVA_TEMPLATES } from "../../../../../../packages/lesson-shell/src/templates/nova.js";
import type { Step } from "@aivo/lesson-shell";

const lesson = NOVA_TEMPLATES[0].lesson;
const base = {
  stepIndex: 2,
  totalSteps: lesson.steps.length,
  response: { choiceIndex: 1 },
  isCorrect: true,
  attemptsOnBeat: 1,
  hintsUsed: 0,
  recentMissStreak: 0,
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

  it("builds the typed observation from real shell state", () => {
    const idx = lesson.steps.indexOf(guided);
    const obs = buildAgentObservation({ ...base, step: guided, stepIndex: idx });
    expect(obs).not.toBeNull();
    expect(obs).toMatchObject({
      beatIndex: idx,
      totalBeats: lesson.steps.length,
      beatKind: "guided",
      prompt: guided.prompt,
      isCorrect: true,
      attemptsOnBeat: 1,
      hintsUsed: 0,
      recentMissStreak: 0,
      secondsOnBeat: 12,
    });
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
  const fx: AgentShellEffects = {
    say: (t) => calls.push(`say:${t}`),
    revealScaffold: (t) => calls.push(`scaffold:${t}`),
    offerBreak: () => calls.push("offerBreak"),
    offerEndEarly: () => calls.push("offerEndEarly"),
    tapNext: () => calls.push("tapNext"),
    ...overrides,
  };
  return { calls, fx };
}

function ctx(partial: Partial<AgentShellSnapshot>): AgentShellSnapshot {
  return {
    step: guidedStep,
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

describe("applyAgentActionThroughShell — unchanged action mappings", () => {
  it("keeps switch_modality and present_surface acknowledged applied:false (server-plan-driven)", () => {
    for (const kind of ["switch_modality", "present_surface"]) {
      const { calls, fx } = recorder();
      const result = applyAgentActionThroughShell(
        decisionFor({ kind, modality: "visual", surface: "whiteboard" }),
        ctx({ hasPendingAdvance: true, lastVerdict: { result: "incorrect", engineAppliedReplacementSteps: false } }),
        fx,
      );
      expect(result).toEqual({ applied: false, reason: "server_plan_only" });
      expect(calls).toEqual([]);
    }
  });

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
