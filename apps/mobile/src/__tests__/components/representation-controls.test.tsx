import * as React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { StyleSheet, View } from "react-native";
import { RepresentationControls } from "@mobile/components/RepresentationControls";
import type { RepresentationState } from "@/lib/lesson-shell/representations";

const mockRemove = jest.fn();
const mockPlay = jest.fn();
let mockStatus: ((status: { playing: boolean; isLoaded: boolean; playbackState: string }) => void) | undefined;
jest.mock("expo-audio", () => ({ createAudioPlayer: jest.fn(() => ({ isLoaded: false, play: mockPlay, pause: jest.fn(), remove: mockRemove, addListener: (_: string, callback: typeof mockStatus) => { mockStatus = callback; return { remove: jest.fn() }; } })) }));
jest.mock("@mobile/i18n", () => ({ useTranslations: () => (key: string) => key }));
jest.mock("@mobile/components/lessonShell", () => ({ StepVisualView: ({ step }: { step: { visual: { caption: string } } }) => { const { Text } = jest.requireActual("react-native"); return <Text>{step.visual.caption}</Text>; } }));

const offers = { profile: { status: "current" }, offers: [
  { kind: "nature_example", available: true },
  { kind: "plain_example", available: true },
  { kind: "show_me", available: false, unavailableReason: "theme_paused" },
  { kind: "break", available: false, unavailableReason: "not_supported_for_step" },
] };
const applied = { kind: "nature_example", delivery: { revisionId: "r1", replacementStep: { visual: { type: "scene", emoji: "🌳", caption: "Tree graphic" } }, media: { visual: { kind: "diagram", altDescription: "Tree description" }, narration: { text: "Read this", audioUrl: "https://example.test/audio.mp3" } } } };
const state = (value: object) => value as RepresentationState;
const onRequest = jest.fn();
const onRetry = jest.fn();
beforeEach(() => { jest.clearAllMocks(); mockStatus = undefined; });

test.each([["profile_withdrawn", "authorityWithdrawn", false], ["profile_unavailable", "authorityUnavailable", true]])("shows saved-work refusal %s", async (status, copy, retryable) => {
  render(<RepresentationControls state={state({ status, offers })} onRequest={onRequest} onRetry={onRetry} />);
  expect(screen.getByText(copy)).toBeTruthy();
  expect(screen.queryByRole("button", { name: "nature" })).toBeNull();
  const retry = screen.queryByRole("button", { name: "retry" });
  expect(!!retry).toBe(retryable);
  if (retry) { await act(async () => { fireEvent.press(retry); }); expect(onRetry).toHaveBeenCalledTimes(1); }
});

test("only available offers become accessible buttons; reasons stay text", async () => {
  render(<RepresentationControls state={state({ status: "idle", offers })} onRequest={onRequest} onRetry={onRetry} />);
  const button = screen.getByRole("button", { name: "nature" });
  expect(StyleSheet.flatten(button.props.style).minHeight).toBeGreaterThanOrEqual(44);
  expect(StyleSheet.flatten(button.props.style).minWidth).toBeGreaterThanOrEqual(44);
  expect(screen.getByRole("button", { name: "plain" })).toBeTruthy();
  expect(screen.queryByRole("button", { name: "show" })).toBeNull();
  expect(screen.queryByRole("button", { name: "break" })).toBeNull();
  expect(screen.getByText("show: paused")).toBeTruthy();
  await act(async () => { fireEvent.press(button); });
  expect(onRequest).toHaveBeenCalledWith("nature_example");
});

test("does not offer reserved simplified words in v1 even if advertised", () => {
  const view = render(<RepresentationControls state={state({ status: "idle", offers })} onRequest={onRequest} onRetry={onRetry} />);
  expect(screen.queryByRole("button", { name: "simplifyWords" })).toBeNull();
  const unavailable = { ...offers, offers: [...offers.offers, { kind: "simplify_words", available: false }] };
  view.rerender(<RepresentationControls state={state({ status: "idle", offers: unavailable })} onRequest={onRequest} onRetry={onRetry} />);
  expect(screen.queryByRole("button", { name: "simplifyWords" })).toBeNull();
  const available = { ...offers, offers: [...offers.offers, { kind: "simplify_words", available: true }] };
  view.rerender(<RepresentationControls state={state({ status: "idle", offers: available })} onRequest={onRequest} onRetry={onRetry} />);
  expect(screen.queryByRole("button", { name: "simplifyWords" })).toBeNull();
  expect(onRequest).not.toHaveBeenCalled();
  expect(screen.getByRole("button", { name: "plain" })).toBeTruthy();
});

test("ignores unknown offer kinds", () => {
  const future = { ...offers, offers: [...offers.offers, { kind: "future_kind", available: true }] };
  render(<RepresentationControls state={state({ status: "idle", offers: future })} onRequest={onRequest} onRetry={onRetry} />);
  expect(screen.getAllByRole("button")).toHaveLength(2);
});

test("pending is busy, never applied; unavailable and empty states have no offers", () => {
  const view = render(<RepresentationControls state={state({ status: "pending", offers })} onRequest={onRequest} onRetry={onRetry} />);
  expect(screen.getByText("making")).toBeTruthy();
  expect(screen.queryByText("applied")).toBeNull();
  expect(screen.getByTestId("representation-status").props.accessibilityLiveRegion).toBe("polite");
  expect(screen.getByRole("button", { name: "nature" }).props.accessibilityState).toEqual({ busy: true, disabled: true });
  view.rerender(<RepresentationControls state={state({ status: "unavailable", offers, requested: true })} onRequest={onRequest} onRetry={onRetry} />);
  expect(screen.getByText("unavailable")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "nature" })).toBeNull();
  view.rerender(<RepresentationControls state={state({ status: "idle", offers: null })} onRequest={onRequest} onRetry={onRetry} />);
  expect(view.toJSON()).toBeNull();
});

test("failed requests show server alternatives and retry", async () => {
  render(<RepresentationControls state={state({ status: "failed", offers, failure: { code: "media_failed", retryable: true, alternatives: ["plain_example"] } })} onRequest={onRequest} onRetry={onRetry} />);
  expect(screen.getByText("mediaFailed")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "nature" })).toBeNull();
  await act(async () => { fireEvent.press(screen.getByRole("button", { name: "plain" })); fireEvent.press(screen.getByRole("button", { name: "retry" })); });
  expect(onRequest).toHaveBeenCalledWith("plain_example");
  expect(onRetry).toHaveBeenCalledTimes(1);
});

test.each(["diagram", "scene"])("%s uses step visual and narration; audio failure can retry", async (kind) => {
  const delivery = { ...applied.delivery, media: { ...applied.delivery.media, visual: { kind, altDescription: "Tree description" } } };
  render(<RepresentationControls state={state({ status: "applied", offers, applied: { ...applied, delivery } })} onRequest={onRequest} onRetry={onRetry} />);
  expect(screen.getByText("Tree description")).toBeTruthy();
  expect(screen.getByText("Tree graphic")).toBeTruthy();
  expect(screen.getByText("Read this")).toBeTruthy();
  await act(async () => { fireEvent.press(screen.getByRole("button", { name: "playAudio" })); });
  await act(async () => { mockStatus?.({ playing: false, isLoaded: false, playbackState: "failed" }); });
  expect(screen.getByText("audioFailed")).toBeTruthy();
  await act(async () => { fireEvent.press(screen.getByRole("button", { name: "retryAudio" })); });
  expect(mockPlay).toHaveBeenCalledTimes(2);
  expect(screen.queryByText("audioFailed")).toBeNull();
});

test("image has its description and a scope change releases playback and clears old content", async () => {
  const delivery = { ...applied.delivery, media: { ...applied.delivery.media, visual: { kind: "image", url: "https://example.test/image.png", altDescription: "Picture" } } };
  const view = render(<View><RepresentationControls key="learner1/session1/step1" state={state({ status: "applied", offers, applied: { ...applied, delivery } })} onRequest={onRequest} onRetry={onRetry} /></View>);
  expect(screen.getByLabelText("Picture")).toBeTruthy();
  await act(async () => { fireEvent.press(screen.getByRole("button", { name: "playAudio" })); });
  view.rerender(<View><RepresentationControls key="learner2/session2/step1" state={state({ status: "idle", offers: null })} onRequest={onRequest} onRetry={onRetry} /></View>);
  expect(mockRemove).toHaveBeenCalled();
  expect(screen.queryByText("Read this")).toBeNull();
  expect(screen.queryByRole("button", { name: "nature" })).toBeNull();
});

test("audio that never loads is recoverable", async () => {
  jest.useFakeTimers();
  try {
    render(<RepresentationControls state={state({ status: "applied", offers, applied })} onRequest={onRequest} onRetry={onRetry} />);
    await act(async () => { fireEvent.press(screen.getByRole("button", { name: "playAudio" })); });
    await act(async () => { jest.advanceTimersByTime(10000); });
    expect(screen.getByText("audioFailed")).toBeTruthy();
    expect(screen.getByRole("button", { name: "retryAudio" })).toBeTruthy();
  } finally { jest.useRealTimers(); }
});
