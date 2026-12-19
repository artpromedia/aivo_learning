import * as React from "react";
import { Modal, StyleSheet } from "react-native";
import { render, screen, fireEvent, act } from "@testing-library/react-native";

/**
 * Mobile agent experience (Design: AIVO Learner Shell spec §2 — typed action
 * states + confirm-first offers), web-shell parity on the SAME hook fields:
 *
 *   1. AgentOfferSheet renders BOTH offers from the shared
 *      learner.lesson.agent.* catalog (the same keys web's BreakOfferDialog /
 *      EndEarlyDialog read) and routes accept / keep-going to the right
 *      callbacks — the agent only ASKS, nothing auto-executes.
 *   2. "Keep going" is the non-interrupting default: hardware back
 *      (Modal onRequestClose) and the scrim both decline.
 *   3. Both offer buttons sit on the 56px floor.
 *   4. The sheet hosts its own inline ScanControlBar (the Modal window
 *      occludes the app-root bar — the SwitchScan hoist pattern, spec §10).
 *   5. AgentStatusLine shows the approved status sentence for an applied
 *      action ~4s then clears; `say` maps to no sentence (the bubble carries
 *      the full text); it is never a spinner.
 *   6. AgentSayBubble renders the tutor emoji + "{tutor} says:" prefix and
 *      the COMPLETE utterance; activating it reads the line aloud.
 */

jest.mock("@mobile/learnerProfile", () => ({
  useLearnerProfile: () => ({
    scanning: true,
    audioFirst: false,
    scanDelayMs: 60_000, // effectively frozen — assertions never race the timer
  }),
}));
jest.mock("@mobile/speak", () => ({ speak: jest.fn(), stopSpeaking: jest.fn() }));

import type { TutorShellIdentity } from "@aivo/lesson-shell";
import { SwitchScanProvider } from "@mobile/components/SwitchScan";
import {
  AgentOfferSheet,
  AgentSayBubble,
  AgentStatusLine,
  AGENT_STATUS_VISIBLE_MS,
} from "@mobile/components/lessonShell";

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

const noop = () => {};

test("break offer renders the shared-catalog copy and routes accept/keep to the right callbacks", () => {
  const onAccept = jest.fn();
  const onKeepGoing = jest.fn();
  render(<AgentOfferSheet offer="break" onAccept={onAccept} onKeepGoing={onKeepGoing} />);
  expect(screen.getByText("Want a quick break?")).toBeTruthy();
  fireEvent.press(screen.getByTestId("agent-offer-accept"));
  expect(onAccept).toHaveBeenCalledTimes(1);
  expect(onKeepGoing).not.toHaveBeenCalled();
  expect(screen.getByText("Yes, break")).toBeTruthy();
  fireEvent.press(screen.getByTestId("agent-offer-keep"));
  expect(onKeepGoing).toHaveBeenCalledTimes(1);
  expect(screen.getByText("Keep going")).toBeTruthy();
});

test("end-early offer renders title + honest body and 'Finish up' confirms", () => {
  const onAccept = jest.fn();
  const onKeepGoing = jest.fn();
  render(<AgentOfferSheet offer="endEarly" onAccept={onAccept} onKeepGoing={onKeepGoing} />);
  expect(screen.getByText("Finish for today?")).toBeTruthy();
  expect(screen.getByText(/everything you did today is safe/)).toBeTruthy();
  expect(screen.getByText("Finish up")).toBeTruthy();
  fireEvent.press(screen.getByTestId("agent-offer-accept"));
  expect(onAccept).toHaveBeenCalledTimes(1);
  fireEvent.press(screen.getByTestId("agent-offer-keep"));
  expect(onKeepGoing).toHaveBeenCalledTimes(1);
});

test("hardware back (Modal onRequestClose) and the scrim = keep going, never accept", () => {
  const onAccept = jest.fn();
  const onKeepGoing = jest.fn();
  render(<AgentOfferSheet offer="break" onAccept={onAccept} onKeepGoing={onKeepGoing} />);
  const modal = screen.UNSAFE_getByType(Modal);
  act(() => { modal.props.onRequestClose(); });
  expect(onKeepGoing).toHaveBeenCalledTimes(1);
  // The scrim lives inside its accessible ScanTarget wrapper — query past it
  // (the same includeHiddenElements pattern the lesson-chrome tests use).
  fireEvent.press(screen.getByTestId("agent-offer-scrim", { includeHiddenElements: true }));
  expect(onKeepGoing).toHaveBeenCalledTimes(2);
  expect(onAccept).not.toHaveBeenCalled();
});

test("both offer buttons sit on the 56px floor (spec §2 target sizes)", () => {
  render(<AgentOfferSheet offer="break" onAccept={noop} onKeepGoing={noop} />);
  for (const id of ["agent-offer-accept", "agent-offer-keep"]) {
    const style = StyleSheet.flatten(screen.getByTestId(id).props.style);
    expect(style.minHeight).toBeGreaterThanOrEqual(56);
  }
});

test("the offer sheet hosts its own ScanControlBar (Move/Select operable inside the Modal)", () => {
  render(
    <SwitchScanProvider>
      <AgentOfferSheet offer="break" onAccept={noop} onKeepGoing={noop} />
    </SwitchScanProvider>,
  );
  // The sheet is a Modal from the first frame, so BOTH bars are in the tree:
  // the root one and the in-modal hoist — all driving the one shared cycle.
  expect(screen.getAllByText(/Scanning ·/)).toHaveLength(2);
});

test("AgentStatusLine shows the approved sentence for an applied action, then clears after ~4s", () => {
  jest.useFakeTimers();
  try {
    render(<AgentStatusLine status={{ kind: "advance", appliedAt: Date.now() }} />);
    expect(screen.getByText("Preparing the next step")).toBeTruthy();
    act(() => { jest.advanceTimersByTime(AGENT_STATUS_VISIBLE_MS + 50); });
    expect(screen.queryByText("Preparing the next step")).toBeNull();
  } finally {
    jest.useRealTimers();
  }
});

test("AgentStatusLine renders nothing for null and for `say` (the bubble carries the full text)", () => {
  const { rerender } = render(<AgentStatusLine status={null} />);
  expect(screen.getByTestId("agent-status-line").props.children).toBeFalsy();
  rerender(<AgentStatusLine status={{ kind: "say", appliedAt: Date.now() }} />);
  expect(screen.getByTestId("agent-status-line").props.children).toBeFalsy();
});

test("AgentSayBubble renders tutor emoji + prefix + the COMPLETE utterance; activating reads it aloud", () => {
  const onSpeak = jest.fn();
  const line = "Try counting the blue blocks first, then the red ones.";
  render(<AgentSayBubble text={line} tutor={tutor} onSpeak={onSpeak} />);
  expect(screen.getByText("🔢 Coach says:")).toBeTruthy();
  expect(screen.getByText(line)).toBeTruthy();
  fireEvent.press(screen.getByText(line));
  expect(onSpeak).toHaveBeenCalledWith(line);
});

test("AgentSayBubble renders nothing without an utterance (no dead chrome)", () => {
  render(<AgentSayBubble text={null} tutor={tutor} />);
  expect(screen.getByTestId("agent-say-bubble").props.children).toBeFalsy();
  expect(screen.queryByText(/says:/)).toBeNull();
});
