/**
 * Web-local explainer runtime — pure-glue tests (ADR 0017).
 *
 * The heavy lifting (composer, schema, ledger) is `@aivo/lesson-media` and
 * carries its own suite; these tests pin the local runtime's glue:
 * compose→descriptor round-trip, flag gating, ledger advancement and the
 * settled-state non-regression on the persisted block.
 */
import { describe, expect, it } from "vitest";
import type { Lesson, RenderProfile, TutorAdaptationProfile } from "@aivo/lesson-shell";
import {
  applyLocalExplainerEvent,
  composeLocalExplainer,
  localExplainerDescriptor,
  localExplainersEnabled,
} from "./explainer";

const lesson: Lesson = {
  title: "Comparing fractions",
  objective: "Tell which of two fractions is bigger.",
  why: "Sharing fairly means knowing which piece is bigger.",
  already: ["Sharing fairly"],
  byEnd: "By the end, you'll be able to tell which fraction is bigger.",
  skillCode: "3.NF.d",
  nextUp: "Adding fractions",
  homeworkTie: null,
  steps: [
    { id: "s1", stage: "ready", kind: "welcome", prompt: "", hints: [] } as never,
    {
      id: "s2",
      stage: "learn",
      kind: "teach",
      prompt: "A fraction has two numbers.",
      chunks: ["The bottom number tells how many equal pieces."],
      hints: [],
    } as never,
    {
      id: "s3",
      stage: "guided",
      kind: "guided",
      prompt: "Which is bigger — one half or one fourth?",
      choices: [
        { t: "One half", correct: true },
        { t: "One fourth" },
      ],
      hints: ["More pieces means smaller pieces!"],
    } as never,
    { id: "s4", stage: "reflect", kind: "reflect", prompt: "How did that feel?", hints: [] } as never,
  ],
};

const renderProfile: RenderProfile = {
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

function sessionData() {
  return {
    lesson,
    renderProfile,
    adaptation: { pacing: "moderate" } as TutorAdaptationProfile,
    templateId: "tpl-local-1",
    lessonVersion: 2,
  };
}

const tutor = { slug: "nova" as never, name: "Nova", emoji: "🔢" };

describe("localExplainersEnabled", () => {
  it("is off by default, on with the flag, and the kill switch wins", () => {
    expect(localExplainersEnabled({})).toBe(false);
    expect(localExplainersEnabled({ AIVO_FEATURE_LESSON_EXPLAINERS: "true" })).toBe(true);
    expect(
      localExplainersEnabled({ AIVO_FEATURE_LESSON_EXPLAINERS: "true", AIVO_KILL_LESSON_EXPLAINERS: "1" }),
    ).toBe(false);
  });
});

describe("composeLocalExplainer → localExplainerDescriptor", () => {
  it("round-trips a schema-valid ready descriptor with the server ledger", () => {
    const data = composeLocalExplainer({ sessionData: sessionData(), tutor });
    expect(data).not.toBeNull();
    const descriptor = localExplainerDescriptor(data!);
    expect(descriptor).not.toBeNull();
    expect(descriptor!.status).toBe("ready");
    expect(descriptor!.canSkip).toBe(true);
    expect(descriptor!.playback.state).toBe("not_started");
    expect(descriptor!.script!.lessonTitle).toBe("Comparing fractions");
    expect(descriptor!.durationSec).toBe(Math.round(descriptor!.script!.totalDurationMs / 1000));
    expect(descriptor!.contentHash.startsWith("sha256:")).toBe(true);
    // No learner identity anywhere near the identity fields.
    expect(descriptor!.profileHash).not.toContain("learner");
  });

  it("returns null (attach nothing) when the lesson cannot compose", () => {
    const broken = sessionData();
    broken.lesson = { ...lesson, steps: lesson.steps.filter((s) => s.kind !== "teach") };
    expect(composeLocalExplainer({ sessionData: broken, tutor })).toBeNull();
  });
});

describe("applyLocalExplainerEvent", () => {
  it("advances the ledger and never regresses a settled state", () => {
    const data = composeLocalExplainer({ sessionData: sessionData(), tutor })!;
    const now = new Date("2026-08-08T12:00:00Z");
    const playing = applyLocalExplainerEvent(data, "explainer_played", 0, now);
    expect(playing.ledger.state).toBe("in_progress");
    const done = applyLocalExplainerEvent(playing, "explainer_completed", null, now);
    expect(done.ledger.state).toBe("completed");
    // Replay/skip after completion never regress.
    const afterReplay = applyLocalExplainerEvent(done, "explainer_replayed", null, now);
    expect(afterReplay.ledger.state).toBe("completed");
    const afterSkip = applyLocalExplainerEvent(afterReplay, "explainer_skipped", null, now);
    expect(afterSkip.ledger.state).toBe("completed");
    // Unknown event types are ignored, not errors.
    expect(applyLocalExplainerEvent(done, "explainer_caption_toggled", null, now)).toBe(done);
  });
});
