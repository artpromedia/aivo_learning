import * as React from "react";
import { act, render, screen, fireEvent } from "@testing-library/react-native";

/**
 * Personalized Lesson Explainer — native gate behaviour (ADR 0017).
 *
 * Renders the production ExplainerCardNative with a storyboard composed by
 * the same deterministic composer the server runs, and pins the design §30
 * acceptance rows on the native surface:
 *
 *   1. offer: Watch + Skip both present; nothing plays until the Watch tap
 *      (expo-speech untouched); the shown event fires exactly once;
 *   2. skip is one tap — a neutral, first-class path;
 *   3. playing: captions render by default from the narration cues; the
 *      player exposes the a11y player label; exit stops narration
 *      (unmount → stopSpeaking);
 *   4. completed: approved settled line + key ideas + watch again;
 *   5. settled: the one quiet reopen line;
 *   6. fallback: approved failure line + transcript reader — the lesson
 *      start path (owned by the WelcomeCard below) is never blocked.
 */

jest.mock("@mobile/speak", () => ({ speak: jest.fn(), stopSpeaking: jest.fn() }));

import { speak, stopSpeaking } from "@mobile/speak";
import {
  composeExplainerScript,
  deriveExplainerProfile,
  EXPLAINER_SCHEMA_VERSION,
  type LessonExplainerDescriptor,
} from "@aivo/lesson-media";
import type { TutorShellIdentity } from "@aivo/lesson-shell";
import { ExplainerCardNative } from "@mobile/components/explainerShell";

const tutor: TutorShellIdentity = {
  slug: "nova" as never,
  name: "Nova",
  emoji: "🔢",
  subject: "Math",
  color: "#7C3AED",
  tint: "#F5F3FF",
  border: "#DDD6FE",
  promise: "We figure it out together",
  shell: "default",
};

function buildDescriptor(overrides: Partial<LessonExplainerDescriptor> = {}): LessonExplainerDescriptor {
  const profile = deriveExplainerProfile({
    renderProfile: {
      readAloudAuto: false,
      chunking: false,
      reducedChoices: false,
      largeText: false,
      visualsFirst: false,
      simplifiedCopy: false,
      confidenceGoal: false,
      extraWaitTime: false,
    },
    pacing: "moderate",
    locale: "en",
    tutorSlug: "nova",
  });
  const script = composeExplainerScript({
    lesson: {
      title: "Comparing fractions",
      objective: "Tell which of two fractions is bigger.",
      why: "Sharing fairly means knowing which piece is bigger.",
      already: ["Sharing fairly"],
      byEnd: "By the end, you'll be able to tell which fraction is bigger.",
      skillCode: "3.NF.d",
      nextUp: "Adding fractions",
      steps: [
        { id: "s1", stage: "ready", kind: "welcome", prompt: "", hints: [] },
        {
          id: "s2",
          stage: "learn",
          kind: "teach",
          prompt: "A fraction has two numbers.",
          chunks: ["The bottom number tells how many equal pieces."],
          visual: { type: "bars", bars: [{ den: 2, fill: 1, label: "one half" }] },
          hints: [],
        },
        {
          id: "s3",
          stage: "guided",
          kind: "guided",
          prompt: "Which is bigger — one half or one fourth?",
          choices: [{ t: "One half", correct: true }, { t: "One fourth" }],
          hints: ["More pieces means smaller pieces!"],
          feedbackRight: "One half wins!",
        },
      ],
    },
    profile,
    tutor: { slug: "nova", name: "Nova", emoji: "🔢" },
    lessonTemplateId: "tpl-1",
    lessonVersion: 1,
    lessonContentHash: "sha256:test",
  });
  return {
    schemaVersion: EXPLAINER_SCHEMA_VERSION,
    explainerId: "asset-1",
    status: "ready",
    lessonTemplateId: "tpl-1",
    lessonVersion: 1,
    contentHash: "sha256:test",
    durationSec: Math.round(script.totalDurationMs / 1000),
    script,
    transcript: script.transcript,
    keyIdeas: script.keyIdeas,
    posterKind: "tutor",
    profileHash: "fp-1",
    canSkip: true,
    playback: { state: "not_started", progressMs: null, completedAt: null, skippedAt: null },
    source: "deterministic",
    ...overrides,
  };
}

function handlers() {
  return {
    onBegin: jest.fn(),
    onComplete: jest.fn(),
    onSkip: jest.fn(),
    onReplay: jest.fn(),
    onEvent: jest.fn(),
  };
}

afterEach(() => {
  jest.clearAllMocks();
  jest.useRealTimers();
});

test("offer: Watch + Skip present; NOTHING plays before the Watch tap; shown fires once", () => {
  const h = handlers();
  render(
    <ExplainerCardNative
      explainer={buildDescriptor()}
      view="offer"
      tutor={tutor}
      largeText={false}
      reducedMotion={false}
      {...h}
    />,
  );
  expect(screen.getByText(/Watch preview/)).toBeTruthy();
  expect(screen.getByText("Skip for now")).toBeTruthy();
  expect(screen.getByText("A quick look before we start")).toBeTruthy();
  expect(speak).not.toHaveBeenCalled();
  expect(h.onEvent).toHaveBeenCalledWith("explainer_shown", { status: "ready" });
  expect(h.onEvent).toHaveBeenCalledTimes(1);

  fireEvent.press(screen.getByText(/Watch preview/));
  expect(h.onBegin).toHaveBeenCalledTimes(1);
  fireEvent.press(screen.getByText("Skip for now"));
  expect(h.onSkip).toHaveBeenCalledWith("offer");
});

test("playing: captions default on (first cue visible); unmount stops narration", () => {
  jest.useFakeTimers();
  const h = handlers();
  const view = render(
    <ExplainerCardNative
      explainer={buildDescriptor()}
      view="playing"
      tutor={tutor}
      largeText={false}
      reducedMotion={false}
      {...h}
    />,
  );
  act(() => {
    jest.advanceTimersByTime(300);
  });
  expect(screen.getByText(/Hi, it's Nova!/)).toBeTruthy();
  // The narration path is the platform TTS — an explicit learner action
  // (the Watch tap that mounted this view) started it, never autoplay-on-offer.
  expect(speak).toHaveBeenCalled();
  view.unmount();
  expect(stopSpeaking).toHaveBeenCalled();
});

test("completed: approved line + key ideas + watch again", () => {
  const h = handlers();
  render(
    <ExplainerCardNative
      explainer={buildDescriptor()}
      view="completed"
      tutor={tutor}
      largeText={false}
      reducedMotion={false}
      {...h}
    />,
  );
  expect(screen.getByText("You're ready. Let's try it together!")).toBeTruthy();
  expect(screen.getByText("Key ideas")).toBeTruthy();
  fireEvent.press(screen.getByText(/Watch again/));
  expect(h.onReplay).toHaveBeenCalledWith("full");
});

test("settled: exactly the quiet reopen line — no guilt styling, no extra copy", () => {
  const h = handlers();
  render(
    <ExplainerCardNative
      explainer={buildDescriptor()}
      view="settled"
      tutor={tutor}
      largeText={false}
      reducedMotion={false}
      {...h}
    />,
  );
  expect(screen.getByText("Preview available anytime")).toBeTruthy();
  expect(screen.queryByText(/Watch preview/)).toBeNull();
  fireEvent.press(screen.getByText("Open preview"));
  expect(h.onReplay).toHaveBeenCalledWith("full");
});

test("fallback (status ≠ ready): approved failure line + transcript reader", () => {
  const h = handlers();
  render(
    <ExplainerCardNative
      explainer={buildDescriptor({ status: "failed_final", script: undefined })}
      view="offer"
      tutor={tutor}
      largeText={false}
      reducedMotion={false}
      {...h}
    />,
  );
  expect(screen.getByText("Your preview isn't ready, but your lesson is.")).toBeTruthy();
  fireEvent.press(screen.getByText("Read the preview"));
  expect(h.onEvent).toHaveBeenCalledWith("explainer_fallback_used", { fallbackKind: "transcript", cause: "failed" });
  expect(screen.getByText(/You're ready\. Let's try it together!/)).toBeTruthy();
});

test("hidden: renders nothing at all (flag-off parity)", () => {
  const h = handlers();
  const view = render(
    <ExplainerCardNative
      explainer={buildDescriptor()}
      view="hidden"
      tutor={tutor}
      largeText={false}
      reducedMotion={false}
      {...h}
    />,
  );
  expect(view.toJSON()).toBeNull();
});
