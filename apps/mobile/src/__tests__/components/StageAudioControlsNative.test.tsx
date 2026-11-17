import * as React from "react";
import { act, fireEvent, render } from "@testing-library/react-native";
import { createStageAudio, createStageCapture, type CaptureSignal, type MediaPort, type PlaybackSignal } from "../../../../../packages/stage-runtime/src/learner/index";
import { StageAudioButtonNative, StageSpeechCaptureNative } from "@mobile/components/learner-stage/StageAudioControlsNative";

const preferences = { theme: "light" as const, band: "early" as const, reducedMotion: true, quiet: true, soundEnabled: false, hapticsEnabled: false, dir: "ltr" as const };
const stage = { sessionId: "s", problemId: "p", revision: 1 };
const guidance = { cueId: "c", segment: { id: "c", locale: "en", text: "Tap the cat", captionText: "Tap the cat", source: "tts" as const }, availability: "manual" as const, a11yLabel: "Listen: Tap the cat" };
const clock = { now: () => 0, random: () => 0, setTimeout: () => 0, clearTimeout: () => undefined };
function port() {
  const listeners = new Set<(signal: PlaybackSignal | CaptureSignal) => void>();
  const media: MediaPort = { capabilities: () => ({ playback: true, boundaries: true, authoredMedia: true, capture: false, voices: null }), play: jest.fn(), stop: jest.fn(), beginCapture: jest.fn(async () => undefined), stopCapture: jest.fn(async () => undefined), cancelCapture: jest.fn(), subscribe: (listener) => { listeners.add(listener); return () => { listeners.delete(listener); }; } };
  return { media, emit: (signal: PlaybackSignal | CaptureSignal) => act(() => { listeners.forEach((listener) => listener(signal)); }) };
}
test("native speaker plays through the owner and reflects the confirmed engine start", async () => {
  const p = port(); const audio = createStageAudio({ port: p.media, clock });
  const result = render(<StageAudioButtonNative audio={audio} stage={stage} guidance={guidance} preferences={preferences} minimumTarget={64} />);
  await act(async () => { await fireEvent.press(result.getByRole("button", { name: "Listen: Tap the cat" })); });
  const playbackId = (p.media.play as jest.Mock).mock.calls[0][1];
  p.emit({ type: "AUDIO_STARTED", playbackId });
  expect(result.getByRole("button", { name: "Stop listening" })).toBeTruthy();
});
test("default build: capture is honestly unavailable and never requests the microphone", () => {
  const p = port(); const capture = createStageCapture({ port: p.media, clock, newCommandId: () => "cmd" });
  const result = render(<StageSpeechCaptureNative capture={capture} stage={stage} policy={{ kind: "disabled", reason: "unsupported" }} surfaceId="say" preferences={preferences} style={{}} onEvidence={jest.fn()} />);
  expect(result.getByText(/Recording isn't available here\. You can tap or type your answer instead/)).toBeTruthy();
  expect(p.media.beginCapture).not.toHaveBeenCalled();
});
test("Today retains its replay action ID while using the shared audio owner", async () => {
  const p = port(); const audio = createStageAudio({ port: p.media, clock });
  const result = render(<StageAudioButtonNative actionId="today-replay" audio={audio} stage={stage} guidance={guidance} preferences={preferences} />);
  await act(async () => { await fireEvent.press(result.getByTestId("today-replay")); });
  expect(p.media.play).toHaveBeenCalledTimes(1);
});
