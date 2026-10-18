import * as React from "react";
import { render, screen, waitFor, fireEvent } from "@testing-library/react-native";

/**
 * EntryCheck auditory parity (D01 P2b): the sound check yields
 * calibratedLatencyMs → server returns the auditory task set; a failed or
 * skipped check reports "failed"/"declined" (an access barrier, never a
 * wrong answer) and the visual set is offered; timing submits carry the
 * calibrated latency as deviceLatencyMs.
 */

const mockGet = jest.fn();
const mockAccessCheck = jest.fn();
const mockPostAttempt = jest.fn();
const mockRunSoundCheck = jest.fn();
const mockSchedule = jest.fn();
const mockComplete = jest.fn();

jest.mock("@/lib/api/entry-check", () => ({
  getEntryCheck: (...a: unknown[]) => mockGet(...a),
  entryCheckAccessCheck: (...a: unknown[]) => mockAccessCheck(...a),
  postEntryCheckAttempt: (...a: unknown[]) => mockPostAttempt(...a),
  completeEntryCheck: (...a: unknown[]) => mockComplete(...a),
  pauseEntryCheck: jest.fn(() => Promise.resolve({ status: "success", data: {} })),
  resumeEntryCheck: jest.fn(() => Promise.resolve({ status: "success", data: {} })),
  skipEntryCheck: jest.fn(() => Promise.resolve({ status: "success", data: {} })),
}));

jest.mock("@mobile/lib/entryCheckAudio", () => {
  const actual = jest.requireActual("@mobile/lib/entryCheckOffsets");
  return {
    runSoundCheck: (...a: unknown[]) => mockRunSoundCheck(...a),
    scheduleTimingTask: (...a: unknown[]) => mockSchedule(...a),
    releaseEntryCheckAudio: jest.fn(),
    now: () => 5000,
    offsetsForTaps: actual.offsetsForTaps,
    medianOffsetMs: actual.medianOffsetMs,
  };
});

jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({ activeLearnerId: "l1", navigate: jest.fn(), goBack: jest.fn(() => true) }),
  useLearnerApiId: () => "l1",
  useRouteIntent: (screen: string) =>
    screen === "entry-check"
      ? { v: 1, canonicalPath: "/learner/entry-check/s1", role: "learner", screen: "entry-check",
          params: { sessionId: "s1" }, query: {}, fragment: null, subview: null, mode: null,
          learnerContext: null, parentDestination: "home", source: "nav", receivedAt: "2026-10-16T00:00:00.000Z" }
      : null,
}));

import { EntryCheck } from "@mobile/screens/EntryCheck";

const session = (over: Record<string, unknown> = {}) => ({
  id: "s1", learnerId: "l1", domain: "lingua", policyVersion: "p1", constructs: ["rhythm_timing"],
  status: "access_setup", taskSet: null, accessBarriers: [], bound: 3, position: 0,
  createdAt: null, completedAt: null, ...over,
});
const envelope = (sess: Record<string, unknown>, currentTask: unknown = null) => ({
  status: "success",
  data: { session: sess, scoredCount: 0, bound: 3, position: 0, inconclusiveRetriesLeft: null,
          currentTask, attempts: [], evidence: [] },
});
const timingTask = (modality: string) => ({ taskId: "t1", kind: "timing", modality, bpm: 80, leadInBeats: 2, tapBeats: 3 });

beforeEach(() => {
  jest.clearAllMocks();
  mockGet.mockReset().mockResolvedValue(envelope(session()));
  mockComplete.mockReset().mockResolvedValue({ status: "success", data: {} });
});

test("a tap after the final scheduled beat immediately updates the count and enables submission", async () => {
  mockGet.mockResolvedValue(envelope(
    session({ status: "active", taskSet: "visual" }), timingTask("visual_pulse")));
  mockSchedule.mockReturnValue({
    beatTimes: [1000, 1750, 2500, 3250, 4000],
    stop: jest.fn(),
    playbackFailed: () => false,
  });
  render(<EntryCheck />);
  fireEvent.press(await screen.findByText("Play the beat"));
  expect(screen.getByText("That's my rhythm")).toBeDisabled();
  fireEvent(screen.getByTestId("timing-tap"), "pressIn");
  expect(screen.getByText("TAP (1)")).toBeTruthy();
  expect(screen.getByText("That's my rhythm")).toBeEnabled();
});

test("sound check, timing and choice submissions finish only after server-confirmed completion", async () => {
  const active = session({ status: "active", taskSet: "auditory" });
  const choiceTask = {
    taskId: "n1", kind: "choice", modality: "visual", pulse: [1, 1, 2],
    options: [{ id: "a", pattern: ["q", "q", "h"] }, { id: "b", pattern: ["h", "q", "q"] }],
  };
  let resolveNextTask!: (value: ReturnType<typeof envelope>) => void;
  const nextTask = new Promise<ReturnType<typeof envelope>>((resolve) => { resolveNextTask = resolve; });
  let resolveComplete!: (value: ReturnType<typeof envelope>) => void;
  const completion = new Promise<ReturnType<typeof envelope>>((resolve) => { resolveComplete = resolve; });
  mockGet
    .mockResolvedValueOnce(envelope(session()))
    .mockReturnValueOnce(nextTask)
    .mockResolvedValueOnce(envelope(active));
  mockRunSoundCheck.mockResolvedValue(42);
  mockAccessCheck.mockResolvedValue(envelope(active, timingTask("auditory")));
  mockSchedule.mockReturnValue({
    beatTimes: [1000, 1750, 2500, 3250, 4000], stop: jest.fn(), playbackFailed: () => false,
  });
  mockPostAttempt.mockResolvedValue({ status: "success", data: { result: "valid" } });
  mockComplete.mockReturnValue(completion);
  render(<EntryCheck />);

  fireEvent.press(await screen.findByTestId("sound-check-play"));
  fireEvent.press(await screen.findByTestId("entry-check-timing-start"));
  const tap = await screen.findByTestId("timing-tap");
  for (let i = 0; i < 4; i++) fireEvent(tap, "pressIn");
  expect(screen.getByText("TAP (4)")).toBeTruthy();
  fireEvent.press(screen.getByTestId("entry-check-timing-submit"));
  await waitFor(() => expect(mockGet).toHaveBeenCalledTimes(2));
  expect(screen.getByTestId("entry-check-timing-start")).toBeDisabled();
  expect(screen.queryByTestId("entry-check-progress")).toBeNull();
  expect(screen.queryByTestId("entry-check-done")).toBeNull();
  expect(mockPostAttempt).toHaveBeenNthCalledWith(1, "l1", "s1", expect.objectContaining({
    taskId: "t1", deviceLatencyMs: 42, tapOffsetsMs: [1000, 1000, 1000, 1000],
  }));

  resolveNextTask(envelope(active, choiceTask));
  fireEvent.press(await screen.findByTestId("choice-a"));
  fireEvent.press(screen.getByTestId("entry-check-choice-submit"));
  await waitFor(() => expect(mockPostAttempt).toHaveBeenNthCalledWith(
    2, "l1", "s1", expect.objectContaining({ taskId: "n1", choiceId: "a" }),
  ));
  const finish = await screen.findByTestId("entry-check-finish");
  await waitFor(() => expect(finish).toBeEnabled());
  fireEvent.press(finish);
  await waitFor(() => expect(mockComplete).toHaveBeenCalledWith("l1", "s1"));
  expect(screen.queryByTestId("entry-check-done")).toBeNull();
  resolveComplete(envelope(session({ status: "completed" })));
  expect(await screen.findByTestId("entry-check-completed")).toBeTruthy();
  expect(screen.queryByTestId("entry-check-skipped")).toBeNull();
});

test("sound check ok → access-check reports 'ok' with median latency, server picks auditory set", async () => {
  mockRunSoundCheck.mockResolvedValue(87);
  mockAccessCheck.mockResolvedValue(envelope(
    session({ status: "active", taskSet: "auditory", position: 1 }), timingTask("auditory")));
  render(<EntryCheck />);
  const play = await screen.findByText("Play the clicks");
  fireEvent.press(play);
  await waitFor(() => expect(mockRunSoundCheck).toHaveBeenCalled(), { timeout: 8000 });
  await waitFor(() => expect(mockAccessCheck).toHaveBeenCalledWith("l1", "s1", "ok", 87), { timeout: 8000 });
  await waitFor(() => expect(screen.getByTestId("task-t1")).toBeTruthy());
});

test("sound check failure → 'failed' → visual set offered (access barrier, no task)", async () => {
  mockRunSoundCheck.mockResolvedValue(null);
  mockAccessCheck.mockResolvedValue(envelope(
    session({ status: "active", taskSet: "visual", accessBarriers: ["audio_unavailable"], position: 1 }),
    timingTask("visual_pulse")));
  render(<EntryCheck />);
  fireEvent.press(await screen.findByText("Play the clicks"));
  await waitFor(() => expect(mockAccessCheck).toHaveBeenCalledWith("l1", "s1", "failed", undefined));
});

test("skip sound → 'declined' → visual set offered", async () => {
  mockAccessCheck.mockResolvedValue(envelope(
    session({ status: "active", taskSet: "visual", accessBarriers: ["audio_unavailable"], position: 1 }),
    timingTask("visual_pulse")));
  render(<EntryCheck />);
  fireEvent.press(await screen.findByText("Skip sound"));
  await waitFor(() => expect(mockAccessCheck).toHaveBeenCalledWith("l1", "s1", "declined", undefined));
});

test("timing submit carries the calibrated latency as deviceLatencyMs", async () => {
  mockRunSoundCheck.mockResolvedValue(42);
  const task = timingTask("auditory");
  mockAccessCheck.mockResolvedValue(envelope(session({ status: "active", taskSet: "auditory", position: 1 }), task));
  mockSchedule.mockImplementation((opts: { leadInBeats: number }, onBeat: (i: number, tap: boolean) => void) => {
    let i = 0;
    const iv = setInterval(() => onBeat(i, i++ >= opts.leadInBeats), 10);
    return { beatTimes: [1000, 1750, 2500, 3250, 4000], stop: () => clearInterval(iv), playbackFailed: () => false };
  });
  mockPostAttempt.mockResolvedValue({ status: "success", data: { result: "valid", opportunityExhausted: false, replayed: false } });
  render(<EntryCheck />);
  fireEvent.press(await screen.findByText("Play the clicks"));
  await waitFor(() => expect(mockAccessCheck).toHaveBeenCalled(), { timeout: 8000 });
  await waitFor(() => screen.getByTestId("task-t1"), { timeout: 8000 });
  fireEvent.press(screen.getByText("Play the beat"));
  const tapBtn = await screen.findByTestId("timing-tap");
  fireEvent(tapBtn, "pressIn");
  await waitFor(() => screen.getByText("TAP (1)"), { timeout: 8000 });
  fireEvent.press(screen.getByText("That's my rhythm"));
  await waitFor(() =>
    expect(mockPostAttempt).toHaveBeenCalledWith("l1", "s1", expect.objectContaining({
      taskId: "t1",
      deviceLatencyMs: 42,
      tapOffsetsMs: expect.any(Array),
    })),
  { timeout: 8000 });
}, 15000);

test("a failed auditory beat submits playbackFailed instead of tap offsets", async () => {
  mockRunSoundCheck.mockResolvedValue(42);
  const task = timingTask("auditory");
  mockAccessCheck.mockResolvedValue(envelope(session({ status: "active", taskSet: "auditory", position: 1 }), task));
  let failed = false;
  mockSchedule.mockImplementation((opts: { leadInBeats: number }, onBeat: (i: number, tap: boolean) => void) => {
    let i = 0;
    const iv = setInterval(() => { if (i === 3) failed = true; onBeat(i, i++ >= opts.leadInBeats); }, 10);
    return { beatTimes: [1000, 1750, 2500, 3250, 4000], stop: () => clearInterval(iv), playbackFailed: () => failed };
  });
  mockPostAttempt.mockResolvedValue({ status: "success", data: { result: "valid", opportunityExhausted: false, replayed: false } });
  render(<EntryCheck />);
  fireEvent.press(await screen.findByText("Play the clicks"));
  await waitFor(() => screen.getByTestId("task-t1"), { timeout: 8000 });
  fireEvent.press(screen.getByText("Play the beat"));
  const tapBtn = await screen.findByTestId("timing-tap");
  fireEvent(tapBtn, "pressIn");
  await waitFor(() => screen.getByText("TAP (1)"), { timeout: 8000 });
  await waitFor(() => expect(failed).toBe(true));
  fireEvent.press(screen.getByText("That's my rhythm"));
  await waitFor(() =>
    expect(mockPostAttempt).toHaveBeenCalledWith("l1", "s1", expect.objectContaining({
      taskId: "t1",
      playbackFailed: true,
    })),
  { timeout: 8000 });
}, 15000);

test("taps are recorded on onPressIn, not onPress", async () => {
  mockRunSoundCheck.mockResolvedValue(30);
  mockAccessCheck.mockResolvedValue(envelope(session({ status: "active", taskSet: "auditory", position: 1 }), timingTask("auditory")));
  mockSchedule.mockImplementation((opts: { leadInBeats: number }, onBeat: (i: number, tap: boolean) => void) => {
    let i = 0;
    const iv = setInterval(() => onBeat(i, i++ >= opts.leadInBeats), 10);
    return { beatTimes: [1000, 1750, 2500, 3250, 4000], stop: () => clearInterval(iv), playbackFailed: () => false };
  });
  render(<EntryCheck />);
  fireEvent.press(await screen.findByText("Play the clicks"));
  await waitFor(() => screen.getByTestId("task-t1"), { timeout: 8000 });
  fireEvent.press(screen.getByText("Play the beat"));
  const tapBtn = await screen.findByTestId("timing-tap");
  // onPressIn records the tap even when the press never completes
  fireEvent(tapBtn, "pressIn");
  await waitFor(() => screen.getByText("TAP (1)"), { timeout: 8000 });
}, 15000);
