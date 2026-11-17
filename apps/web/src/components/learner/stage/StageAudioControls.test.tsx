// @vitest-environment jsdom
import * as React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { createStageAudio, createStageCapture, type CaptureSignal, type MediaPort, type PlaybackSignal } from "@aivo/stage-runtime/learner";
import messages from "../../../../messages/en.json";
import { StageAudioButton, StageAudioStatus, StageCaption, StageSpeechCapture } from "./StageAudioControls";
import { CompanionGuidance } from "./CompanionGuidance";

const stage = { sessionId: "s", problemId: "p", revision: 1 };
const guidance = { cueId: "c", segment: { id: "c", locale: "en", text: "Tap the red apple", captionText: "Tap the red apple", source: "tts" as const }, availability: "manual" as const, a11yLabel: "Listen: Tap the red apple" };
function port(capture = true) {
  const listeners = new Set<(signal: PlaybackSignal | CaptureSignal) => void>();
  const begin = vi.fn(async () => undefined);
  const media: MediaPort = { capabilities: () => ({ playback: true, boundaries: true, authoredMedia: true, capture, voices: null }), play: vi.fn(), stop: vi.fn(), beginCapture: begin, stopCapture: vi.fn(async () => undefined), cancelCapture: vi.fn(), subscribe: (listener) => { listeners.add(listener); return () => listeners.delete(listener); } };
  return { media, begin, emit: (signal: PlaybackSignal | CaptureSignal) => act(() => { listeners.forEach((listener) => listener(signal)); }) };
}
const clock = { now: () => 0, random: () => 0, setTimeout: () => 0, clearTimeout: () => undefined };
const wrap = (node: React.ReactNode) => render(<NextIntlClientProvider locale="en" messages={{ stageAudio: messages.stageAudio }}>{node}</NextIntlClientProvider>);

describe("stage audio controls", () => {
  afterEach(cleanup);
  it("speaker beside the prompt reaches playing on confirmed start, highlights confirmed boundaries, stops in place", async () => {
    const p = port(); const audio = createStageAudio({ port: p.media, clock });
    wrap(<><StageAudioButton audio={audio} stage={stage} guidance={guidance} /><StageCaption audio={audio} text="Tap the red apple" /><StageAudioStatus audio={audio} /></>);
    const button = screen.getByRole("button", { name: "Listen: Tap the red apple" });
    await act(async () => { fireEvent.click(button); });
    const playbackId = (p.media.play as ReturnType<typeof vi.fn>).mock.calls[0][1] as string;
    p.emit({ type: "AUDIO_STARTED", playbackId });
    expect(screen.getByRole("button", { name: "Stop listening" }).getAttribute("aria-pressed")).toBe("true");
    p.emit({ type: "AUDIO_CUE", playbackId, charStart: 4 });
    expect(screen.getByText("the").tagName).toBe("MARK");
    p.emit({ type: "AUDIO_ENDED", playbackId });
    expect(screen.getByRole("button", { name: "Listen: Tap the red apple" })).toBeTruthy();
  });
  it("restricted guidance renders a disabled control that never names the content", () => {
    const p = port(); const audio = createStageAudio({ port: p.media, clock });
    wrap(<StageAudioButton audio={audio} stage={stage} guidance={{ ...guidance, availability: "restricted" }} />);
    expect((screen.getByRole("button", { name: "Listening isn't available for this question." }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryByText(/apple/)).toBeNull();
  });
  it("Record asks for the microphone only on press; unavailable keeps the tap/type alternative with one status", async () => {
    const p = port(); const capture = createStageCapture({ port: p.media, clock, newCommandId: () => "cmd" });
    const policy = { kind: "enabled" as const, purpose: "assessed-speech" as const, locale: "en", policyVersion: "v" };
    wrap(<StageSpeechCapture capture={capture} stage={stage} policy={policy} surfaceId="say" onEvidence={vi.fn()} />);
    expect(p.begin).not.toHaveBeenCalled();
    const record = await screen.findByRole("button", { name: "Record" });
    await act(async () => { fireEvent.click(record); });
    expect(p.begin).toHaveBeenCalledTimes(1);
    const captureId = (p.begin.mock.calls[0] as unknown[])[1] as string;
    p.emit({ type: "CAPTURE_STATE", stage, captureId, state: "recording" });
    expect(screen.getByTestId("stage-recording-indicator").textContent).toContain("Recording");
    expect(screen.getByRole("button", { name: "Stop" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeTruthy();
    p.emit({ type: "CAPTURE_STATE", stage, captureId, state: "unavailable", reason: "permission-denied" });
    expect(screen.getAllByRole("status")).toHaveLength(1);
    expect(screen.getByRole("status").textContent).toContain("The microphone is turned off for Aivo. You can tap or type your answer instead.");
  });
  it("disabled policy shows the honest unavailable state without a microphone request", async () => {
    const p = port(); const capture = createStageCapture({ port: p.media, clock, newCommandId: () => "cmd" });
    wrap(<StageSpeechCapture capture={capture} stage={stage} policy={{ kind: "disabled", reason: "no-consent" }} surfaceId="say" onEvidence={vi.fn()} />);
    expect((await screen.findByRole("button", { name: "Record" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByRole("status").textContent).toContain("Recording isn't turned on for you.");
    expect(p.begin).not.toHaveBeenCalled();
  });
  it("companion offers only allowed explicit actions", () => {
    const onBreak = vi.fn();
    wrap(<CompanionGuidance text="Listen, look, then choose your answer." allowedActions={["submit", "replay", "break"]} onRepeat={vi.fn()} onShow={vi.fn()} onBreak={onBreak} />);
    expect(screen.getByRole("button", { name: "Hear it again" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Show me" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Take a break" }));
  });
});
