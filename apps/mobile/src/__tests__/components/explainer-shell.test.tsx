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

/* ------------------------------------------------------------------------- */
/* AG2 / EX6: native expo-video playback, WebVTT captions, ±5 s seek,        */
/* error fallback, and offline fallback to storyboard                        */
/* ------------------------------------------------------------------------- */

const READY_MEDIA: LessonExplainerDescriptor["media"] = [
  {
    kind: "mp4",
    renditionId: "11111111-1111-4111-8111-111111111111",
    endpoint:
      "/api/learning/lesson-shell/22222222-2222-4222-8222-222222222222/explainer/media/11111111-1111-4111-8111-111111111111",
    bytes: 204800,
    checksum: "sha256:abc",
    contentType: "video/mp4",
    durationMs: 95_000,
    language: "en",
  },
  {
    kind: "captions",
    renditionId: "33333333-3333-4333-8333-333333333333",
    endpoint:
      "/api/learning/lesson-shell/22222222-2222-4222-8222-222222222222/explainer/media/33333333-3333-4333-8333-333333333333",
    bytes: 512,
    checksum: "sha256:def",
    contentType: "text/vtt",
    language: "en",
  },
];

const SAMPLE_VTT = [
  "WEBVTT",
  "",
  "1",
  "00:00:00.000 --> 00:00:06.000",
  "Server VTT caption one.",
  "",
  "2",
  "00:00:06.000 --> 00:00:14.000",
  "Server VTT caption two.",
  "",
].join("\n");

test("AG2: ready video rendition plays via expo-video with WebVTT captions on by default, ±5 s seek, and no autoplay on offer", async () => {
  const { useVideoPlayer } = require("expo-video") as { useVideoPlayer: jest.Mock };
  const origFetch = global.fetch;
  global.fetch = jest.fn(async () => ({ ok: true, text: async () => SAMPLE_VTT })) as unknown as typeof fetch;

  try {
    const h = handlers();
    const readyDesc = buildDescriptor({
      render: { status: "ready", pending: false, narration: "synthetic_voice" },
      playbackMode: "encoded_video",
      media: READY_MEDIA,
    });

    // Offer state: video player is NOT mounted and nothing autoplays.
    const offerView = render(
      <ExplainerCardNative explainer={readyDesc} view="offer" tutor={tutor} largeText={false} reducedMotion={false} {...h} />,
    );
    expect(useVideoPlayer).not.toHaveBeenCalled();
    expect(speak).not.toHaveBeenCalled();
    offerView.unmount();

    // Playing state (entered after Watch tap): mounts native expo-video with WebVTT captions on.
    const view = render(
      <ExplainerCardNative explainer={readyDesc} view="playing" tutor={tutor} largeText={false} reducedMotion={false} {...h} />,
    );
    expect(screen.getByTestId("explainer-encoded-video")).toBeTruthy();
    expect(screen.getByTestId("explainer-native-video-view")).toBeTruthy();
    expect(speak).not.toHaveBeenCalled();

    // Flush WebVTT fetch.
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });
    expect(screen.getByText(/Server VTT caption one\./)).toBeTruthy();

    // Adjustable seek bar steps by ±5 s.
    const player = useVideoPlayer.mock.results[useVideoPlayer.mock.results.length - 1].value as {
      currentTime: number;
      pause: jest.Mock;
      __emit: (event: string, payload?: unknown) => void;
    };
    const seekBar = screen.getByTestId("explainer-video-seek");
    act(() => {
      fireEvent(seekBar, "accessibilityAction", { nativeEvent: { actionName: "increment" } });
    });
    expect(player.currentTime).toBe(5);
    act(() => {
      fireEvent(seekBar, "accessibilityAction", { nativeEvent: { actionName: "increment" } });
    });
    expect(player.currentTime).toBe(10);
    expect(screen.getByText(/Server VTT caption two\./)).toBeTruthy();

    act(() => {
      fireEvent(seekBar, "accessibilityAction", { nativeEvent: { actionName: "decrement" } });
    });
    expect(player.currentTime).toBe(5);

    // Captions toggle turns captions off and logs event.
    fireEvent.press(screen.getByTestId("explainer-video-captions-toggle"));
    expect(screen.queryByTestId("explainer-video-captions")).toBeNull();
    expect(h.onEvent).toHaveBeenCalledWith("explainer_caption_toggled", { on: false, sizePct: 100 });

    // Persistent skip reports real playhead bucket (5s -> bucket 5) and pauses video.
    fireEvent.press(screen.getByTestId("explainer-skip-persistent"));
    expect(player.pause).toHaveBeenCalled();
    expect(h.onSkip).toHaveBeenCalledWith("playing", 5);

    view.unmount();
  } finally {
    global.fetch = origFetch;
  }
});

test("AG2: native video error falls back immediately to storyboard player", () => {
  const { useVideoPlayer } = require("expo-video") as { useVideoPlayer: jest.Mock };
  const h = handlers();
  const readyDesc = buildDescriptor({
    render: { status: "ready", pending: false, narration: "synthetic_voice" },
    playbackMode: "encoded_video",
    media: READY_MEDIA,
  });

  render(
    <ExplainerCardNative explainer={readyDesc} view="playing" tutor={tutor} largeText={false} reducedMotion={false} {...h} />,
  );
  expect(screen.getByTestId("explainer-encoded-video")).toBeTruthy();

  const player = useVideoPlayer.mock.results[useVideoPlayer.mock.results.length - 1].value as {
    __emit: (event: string, payload?: unknown) => void;
  };
  act(() => {
    player.__emit("statusChange", { status: "error", error: { message: "decode failed" } });
  });

  expect(screen.queryByTestId("explainer-encoded-video")).toBeNull();
  expect(h.onEvent).toHaveBeenCalledWith("explainer_fallback_used", {
    fallbackKind: "storyboard_client_tts",
    cause: "video_error",
  });
  expect(screen.getByText(/Scene 1 of/)).toBeTruthy();
});

test("AG2: offline device skips remote video and falls back to storyboard player", () => {
  const { useNetworkState } = require("expo-network") as { useNetworkState: jest.Mock };
  const { useVideoPlayer } = require("expo-video") as { useVideoPlayer: jest.Mock };
  useNetworkState.mockReturnValue({ isConnected: false, isInternetReachable: false });

  try {
    const h = handlers();
    const readyDesc = buildDescriptor({
      render: { status: "ready", pending: false, narration: "synthetic_voice" },
      playbackMode: "encoded_video",
      media: READY_MEDIA,
    });

    render(
      <ExplainerCardNative explainer={readyDesc} view="playing" tutor={tutor} largeText={false} reducedMotion={false} {...h} />,
    );
    expect(screen.queryByTestId("explainer-encoded-video")).toBeNull();
    expect(useVideoPlayer).not.toHaveBeenCalled();
    expect(h.onEvent).toHaveBeenCalledWith("explainer_fallback_used", {
      fallbackKind: "storyboard_client_tts",
      cause: "offline",
    });
    expect(screen.getByText(/Scene 1 of/)).toBeTruthy();
  } finally {
    useNetworkState.mockReturnValue({ isConnected: true, isInternetReachable: true });
  }
});

test("AG2 P1: pausing native video then going offline keeps storyboard paused and silent at the same position", () => {
  const { useNetworkState } = require("expo-network") as { useNetworkState: jest.Mock };
  useNetworkState.mockReturnValue({ isConnected: true, isInternetReachable: true });

  const h = handlers();
  const readyDesc = buildDescriptor({
    render: { status: "ready", pending: false, narration: "synthetic_voice" },
    playbackMode: "encoded_video",
    media: READY_MEDIA,
  });

  const view = render(
    <ExplainerCardNative explainer={readyDesc} view="playing" tutor={tutor} largeText={false} reducedMotion={false} {...h} />,
  );
  // Advance playhead to 10s then pause.
  const seekBar = screen.getByTestId("explainer-video-seek");
  act(() => {
    fireEvent(seekBar, "accessibilityAction", { nativeEvent: { actionName: "increment" } });
    fireEvent(seekBar, "accessibilityAction", { nativeEvent: { actionName: "increment" } });
  });
  fireEvent.press(screen.getByTestId("explainer-video-play-toggle"));
  expect(h.onEvent).toHaveBeenCalledWith("explainer_paused", { positionBucket: 10 });

  // Network drops -> falls back to storyboard; must remain PAUSED and silent.
  useNetworkState.mockReturnValue({ isConnected: false, isInternetReachable: false });
  view.rerender(
    <ExplainerCardNative explainer={readyDesc} view="playing" tutor={tutor} largeText={false} reducedMotion={false} {...h} />,
  );
  expect(screen.queryByTestId("explainer-encoded-video")).toBeNull();
  expect(speak).not.toHaveBeenCalled();
  expect(screen.getByText("Paused, take your time")).toBeTruthy();
  // Skip reports paused at the preserved 10s bucket.
  fireEvent.press(screen.getByTestId("explainer-skip-persistent"));
  expect(h.onSkip).toHaveBeenCalledWith("paused", 10);

  useNetworkState.mockReturnValue({ isConnected: true, isInternetReachable: true });
  view.unmount();
});

test("AG2 P1: pausing offline storyboard then reconnecting keeps native video paused without restarting audio", () => {
  const { useNetworkState } = require("expo-network") as { useNetworkState: jest.Mock };
  const { useVideoPlayer } = require("expo-video") as { useVideoPlayer: jest.Mock };
  useNetworkState.mockReturnValue({ isConnected: false, isInternetReachable: false });

  try {
    const h = handlers();
    const readyDesc = buildDescriptor({
      render: { status: "ready", pending: false, narration: "synthetic_voice" },
      playbackMode: "encoded_video",
      media: READY_MEDIA,
    });

    const view = render(
      <ExplainerCardNative explainer={readyDesc} view="playing" tutor={tutor} largeText={false} reducedMotion={false} {...h} />,
    );
    expect(screen.queryByTestId("explainer-encoded-video")).toBeNull();
    // Pause storyboard playback.
    fireEvent.press(screen.getAllByLabelText("Pause")[0]);
    expect(screen.getByText("Paused, take your time")).toBeTruthy();

    // Device reconnects -> switches to native video; must stay paused (player.play never called).
    useNetworkState.mockReturnValue({ isConnected: true, isInternetReachable: true });
    view.rerender(
      <ExplainerCardNative explainer={readyDesc} view="playing" tutor={tutor} largeText={false} reducedMotion={false} {...h} />,
    );
    expect(screen.getByTestId("explainer-encoded-video")).toBeTruthy();
    const player = useVideoPlayer.mock.results[useVideoPlayer.mock.results.length - 1].value as {
      play: jest.Mock;
    };
    expect(player.play).not.toHaveBeenCalled();
    expect(screen.getByText("Paused, take your time")).toBeTruthy();
    view.unmount();
  } finally {
    useNetworkState.mockReturnValue({ isConnected: true, isInternetReachable: true });
  }
});

test("AG2 P2: native buffering pause does not overwrite learner play intent or mount fallback paused", () => {
  const { useNetworkState } = require("expo-network") as { useNetworkState: jest.Mock };
  const { useVideoPlayer } = require("expo-video") as { useVideoPlayer: jest.Mock };
  useNetworkState.mockReturnValue({ isConnected: true, isInternetReachable: true });

  try {
    const h = handlers();
    const readyDesc = buildDescriptor({
      render: { status: "ready", pending: false, narration: "synthetic_voice" },
      playbackMode: "encoded_video",
      media: READY_MEDIA,
    });

    const view = render(
      <ExplainerCardNative explainer={readyDesc} view="playing" tutor={tutor} largeText={false} reducedMotion={false} {...h} />,
    );
    const player = useVideoPlayer.mock.results[useVideoPlayer.mock.results.length - 1].value as {
      __emit: (event: string, payload?: unknown) => void;
    };

    // Native decoder stalls while buffering -> emits playingChange(false).
    act(() => {
      player.__emit("playingChange", { isPlaying: false });
    });
    expect(screen.queryByText("Paused, take your time")).toBeNull();
    expect(screen.getByTestId("explainer-video-buffering")).toBeTruthy();

    // Network drops while buffering -> storyboard fallback must mount PLAYING, not paused.
    useNetworkState.mockReturnValue({ isConnected: false, isInternetReachable: false });
    view.rerender(
      <ExplainerCardNative explainer={readyDesc} view="playing" tutor={tutor} largeText={false} reducedMotion={false} {...h} />,
    );
    expect(screen.queryByTestId("explainer-encoded-video")).toBeNull();
    expect(screen.queryByText("Paused, take your time")).toBeNull();
    expect(speak).toHaveBeenCalled();
    view.unmount();
  } finally {
    useNetworkState.mockReturnValue({ isConnected: true, isInternetReachable: true });
  }
});

test("AG2 P2: falling back from a longer video to a shorter storyboard does not fire onComplete on mount", () => {
  const { useVideoPlayer } = require("expo-video") as { useVideoPlayer: jest.Mock };
  const h = handlers();
  const baseDesc = buildDescriptor();
  const longerDurationMs = baseDesc.script!.totalDurationMs + 45_000;
  const readyDesc = buildDescriptor({
    render: { status: "ready", pending: false, narration: "synthetic_voice" },
    playbackMode: "encoded_video",
    media: [
      { ...READY_MEDIA![0], durationMs: longerDurationMs },
      READY_MEDIA![1],
    ],
  });

  const view = render(
    <ExplainerCardNative explainer={readyDesc} view="playing" tutor={tutor} largeText={false} reducedMotion={false} {...h} />,
  );
  const player = useVideoPlayer.mock.results[useVideoPlayer.mock.results.length - 1].value as {
    __emit: (event: string, payload?: unknown) => void;
  };

  // Advance video past the storyboard's totalDurationMs, pause, then hit a video error.
  act(() => {
    player.__emit("timeUpdate", { currentTime: (baseDesc.script!.totalDurationMs + 15_000) / 1000 });
  });
  fireEvent.press(screen.getByTestId("explainer-video-play-toggle"));
  act(() => {
    player.__emit("statusChange", { status: "error", error: { message: "mid-stream error" } });
  });

  // Fallback storyboard mounts paused and strictly below totalDurationMs — must NOT auto-complete.
  expect(screen.queryByTestId("explainer-encoded-video")).toBeNull();
  expect(h.onComplete).not.toHaveBeenCalled();
  expect(screen.getByText("Paused, take your time")).toBeTruthy();
  view.unmount();
});

test("AG2: exposes explainer-video-first-frame only after VideoView emits onFirstFrameRender", () => {
  const h = handlers();
  const readyDesc = buildDescriptor({
    render: { status: "ready", pending: false, narration: "synthetic_voice" },
    playbackMode: "encoded_video",
    media: READY_MEDIA,
  });

  const view = render(
    <ExplainerCardNative explainer={readyDesc} view="playing" tutor={tutor} largeText={false} reducedMotion={false} {...h} />,
  );
  expect(screen.queryByTestId("explainer-video-first-frame")).toBeNull();

  const videoView = screen.getByTestId("explainer-native-video-view");
  act(() => {
    (videoView.props.onFirstFrameRender as () => void)();
  });
  expect(screen.getByTestId("explainer-video-first-frame")).toBeTruthy();
  view.unmount();
});



