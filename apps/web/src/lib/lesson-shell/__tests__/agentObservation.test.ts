/**
 * Phase 9 — agent observation mapping (useLessonSession pure helpers).
 *
 * The shared hook observes ONLY guided/check beats and builds every field
 * from real shell state. These tests pin the step→beat mapping and the
 * out-of-range guards against a real authored template, so a hook change
 * cannot silently start observing teach/reflect beats or send a cursor the
 * server would reject.
 */
import { describe, expect, it } from "vitest";
import { agentBeatKindFor, buildAgentObservation } from "../useLessonSession";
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
