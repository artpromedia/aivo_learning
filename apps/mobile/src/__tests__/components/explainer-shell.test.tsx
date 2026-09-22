import * as React from "react";
import { act, render, screen, fireEvent } from "@testing-library/react-native";

/**
 * Personalized Lesson Explainer, native gate behaviour (ADR 0017).
 *
 * Renders the production ExplainerCardNative with a storyboard composed by
 * the same deterministic composer the server runs, and pins the design §30
 * acceptance rows on the native surface:
 *
 *   1. offer: Watch + Skip both present; nothing plays until the Watch tap
 *      (expo-speech untouched); the shown event fires exactly once;
 *   2. skip is one tap, a neutral, first-class path;
 *   3. playing: captions render by default from the narration cues; the
 *      player exposes the a11y player label; exit stops narration
 *      (unmount → stopSpeaking);
 *   4. completed: approved settled line + key ideas + watch again;
 *   5. settled: the one quiet reopen line;
 *   6. fallback: approved failure line + transcript reader: the lesson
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
import { ExplainerCardNative, SceneViewNative } from "@mobile/components/explainerShell";
import type { ExplainerScene } from "@aivo/lesson-media";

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
  // The narration path is the platform TTS, an explicit learner action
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

test("settled: exactly the quiet reopen line, no guilt styling, no extra copy", () => {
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

/* ------------------------------------------------------------------------- */
/* D7 parity (board 2g): persistent skip, transcript rail, scene chips,      */
/* reduced-motion cuts                                                       */
/* ------------------------------------------------------------------------- */

test("playing: the persistent skip lives in the player chrome, one tap, reports 'playing'", () => {
  jest.useFakeTimers();
  const h = handlers();
  render(
    <ExplainerCardNative
      explainer={buildDescriptor()}
      view="playing"
      tutor={tutor}
      largeText={false}
      reducedMotion={false}
      {...h}
    />,
  );
  const skip = screen.getByTestId("explainer-skip-persistent");
  expect(screen.getByText(/Skip to lesson/)).toBeTruthy();
  fireEvent.press(skip);
  // One tap, no dialog, and the state it reports is the state it was in
  // (nothing watched yet → playhead bucket 0).
  expect(h.onSkip).toHaveBeenCalledTimes(1);
  expect(h.onSkip).toHaveBeenCalledWith("playing", 0);
});

test("C03: an in-player skip reports the REAL playhead bucket, never a constant 0", () => {
  jest.useFakeTimers();
  const h = handlers();
  const d = buildDescriptor();
  expect(d.script!.totalDurationMs).toBeGreaterThan(20_000);
  render(
    <ExplainerCardNative explainer={d} view="playing" tutor={tutor} largeText={false} reducedMotion={false} {...h} />,
  );
  act(() => {
    jest.advanceTimersByTime(12_000);
  });
  fireEvent.press(screen.getByTestId("explainer-skip-persistent"));
  expect(h.onSkip).toHaveBeenCalledTimes(1);
  expect(h.onSkip).toHaveBeenCalledWith("playing", 10);
});

test("paused: the same persistent skip reports 'paused'", () => {
  jest.useFakeTimers();
  const h = handlers();
  render(
    <ExplainerCardNative
      explainer={buildDescriptor()}
      view="playing"
      tutor={tutor}
      largeText={false}
      reducedMotion={false}
      {...h}
    />,
  );
  // Pause via the play/pause control, then skip.
  fireEvent.press(screen.getAllByLabelText("Pause")[0]);
  fireEvent.press(screen.getByTestId("explainer-skip-persistent"));
  expect(h.onSkip).toHaveBeenCalledWith("paused", 0);
});

test("playing: transcript opens as real text with the current line marked", () => {
  jest.useFakeTimers();
  const h = handlers();
  const descriptor = buildDescriptor();
  render(
    <ExplainerCardNative
      explainer={descriptor}
      view="playing"
      tutor={tutor}
      largeText={false}
      reducedMotion={false}
      {...h}
    />,
  );
  fireEvent.press(screen.getByText("Transcript"));
  // Real text: one block per scene, and the playhead's line is marked.
  const active = screen.getByTestId("explainer-transcript-active");
  expect(active).toBeTruthy();
  expect(active.props.accessibilityState?.selected).toBe(true);
  const lines = screen.getAllByTestId(/explainer-transcript-(active|line)/);
  expect(lines).toHaveLength(descriptor.script!.scenes.length);
});

test("playing: a scene chip per scene, current marked; a chip press is an exact seek", () => {
  jest.useFakeTimers();
  const h = handlers();
  const descriptor = buildDescriptor();
  const total = descriptor.script!.scenes.length;
  render(
    <ExplainerCardNative
      explainer={descriptor}
      view="playing"
      tutor={tutor}
      largeText={false}
      reducedMotion={false}
      {...h}
    />,
  );
  for (let i = 1; i <= total; i += 1) {
    expect(screen.getByTestId(`explainer-scene-chip-${i}`)).toBeTruthy();
  }
  expect(screen.getByTestId("explainer-scene-chip-1").props.accessibilityState?.selected).toBe(true);
  fireEvent.press(screen.getByTestId(`explainer-scene-chip-${total}`));
  expect(screen.getByText(new RegExp(`Scene ${total} of ${total}`))).toBeTruthy();
  expect(screen.getByTestId(`explainer-scene-chip-${total}`).props.accessibilityState?.selected).toBe(true);
});

test("reduced motion: the status chip renders and captions still appear", () => {
  jest.useFakeTimers();
  const h = handlers();
  render(
    <ExplainerCardNative
      explainer={buildDescriptor()}
      view="playing"
      tutor={tutor}
      largeText={false}
      reducedMotion
      {...h}
    />,
  );
  expect(screen.getByTestId("explainer-reduced-motion-chip")).toBeTruthy();
  expect(screen.getByText("Reduced motion on")).toBeTruthy();
  act(() => {
    jest.advanceTimersByTime(300);
  });
  expect(screen.getByText(/Hi, it's Nova!/)).toBeTruthy();
  // No chip when motion is welcome.
  render(
    <ExplainerCardNative
      explainer={buildDescriptor()}
      view="playing"
      tutor={tutor}
      largeText={false}
      reducedMotion={false}
      {...h}
    />,
  );
  expect(screen.queryAllByText("Reduced motion on")).toHaveLength(0);
});

const STAGED_SCENE: ExplainerScene = {
  id: "sc-staged",
  kind: "concept",
  label: "Steps",
  durationMs: 6000,
  cues: [
    { atMs: 0, durationMs: 1500, text: "one" },
    { atMs: 2000, durationMs: 1500, text: "two" },
    { atMs: 4000, durationMs: 1500, text: "three" },
  ],
  onScreenText: [],
  visual: { type: "chips", items: ["Alpha", "Bravo", "Charlie", "Delta"] },
  motionLevel: "standard",
  accessibilityDescription: "Four idea chips appear one by one.",
  lessonFactRefs: [],
};

test("reduced motion is a cut, not a collapse: reveals stay keyed to the same beats", () => {
  for (const reducedMotion of [true, false]) {
    const early = render(
      <SceneViewNative scene={STAGED_SCENE} localMs={0} reducedMotion={reducedMotion} largeText={false} tutorColor="#7C3AED" />,
    );
    // First beat: exactly the first item, in BOTH motion modes.
    expect(screen.getByText(/Alpha/)).toBeTruthy();
    expect(screen.queryByText(/Bravo/)).toBeNull();
    expect(screen.queryByText(/Charlie/)).toBeNull();
    early.unmount();

    const mid = render(
      <SceneViewNative scene={STAGED_SCENE} localMs={2500} reducedMotion={reducedMotion} largeText={false} tutorColor="#7C3AED" />,
    );
    expect(screen.getByText(/Bravo/)).toBeTruthy();
    expect(screen.queryByText(/Charlie/)).toBeNull();
    mid.unmount();

    // Last beat: the staged group clamps to it, so the extra item is never
    // left invisible forever.
    const late = render(
      <SceneViewNative scene={STAGED_SCENE} localMs={4500} reducedMotion={reducedMotion} largeText={false} tutorColor="#7C3AED" />,
    );
    expect(screen.getByText(/Charlie/)).toBeTruthy();
    expect(screen.getByText(/Delta/)).toBeTruthy();
    late.unmount();
  }
});
