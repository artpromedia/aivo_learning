import * as React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react-native";

/**
 * REGRESSION (P0 — AIVO-P0-05): mobile onboarding must not advance past a
 * FAILED baseline finalization.
 *
 * The defect: Baseline.tsx's `finish` awaited finalizeAdaptiveBaseline and then
 * threw the Result away —
 *
 *     await finalizeAdaptiveBaseline(learnerId, sid);
 *     setPhase("done");
 *     onComplete();
 *
 * so a finalize that 4xx'd, 5xx'd, or never reached assessment-svc still called
 * onComplete(). Onboarding moved on to brain review, and a parent could review
 * and approve a Brain Clone built on a baseline that was never finalized and a
 * learning profile that was never written. The learner's answers were persisted
 * item-by-item, so nothing looked broken — the run simply had no result.
 *
 * These tests pin the contract at the seam that matters: onComplete is the
 * "advance onboarding" signal, so the assertions are about whether it fires.
 */

const learnerId = "l-ada";

// jest.mock is hoisted above the module body, so the factory must create its
// own mocks rather than close over outer consts (same pattern as the other
// component suites here).
jest.mock("@/lib/api/baseline-new", () => ({
  startAdaptiveBaseline: jest.fn(),
  respondAdaptiveBaseline: jest.fn(),
  finalizeAdaptiveBaseline: jest.fn(),
}));

import { Baseline } from "@mobile/screens/Baseline";
import * as baselineApi from "@/lib/api/baseline-new";

const startMock = baselineApi.startAdaptiveBaseline as unknown as jest.Mock;
const respondMock = baselineApi.respondAdaptiveBaseline as unknown as jest.Mock;
const finalizeMock = baselineApi.finalizeAdaptiveBaseline as unknown as jest.Mock;

const ITEM = {
  servedActivityId: "served-1",
  prompt: "Which one is bigger?",
  choices: [
    { id: "c1", label: "The elephant" },
    { id: "c2", label: "The mouse" },
  ],
  surface: "choice",
  modalities: ["touch"],
  lightReading: true,
};

/** Serve exactly one item, then report the run finished so `finish` runs. */
function arrangeOneItemRun() {
  startMock.mockResolvedValue({
    status: "success",
    data: { sessionId: "sess-1", bank: { bankId: "b", bankVersion: "v1" }, item: ITEM, done: false },
  });
  respondMock.mockResolvedValue({
    status: "success",
    data: { item: null, done: true, itemsAnswered: 1, phase: "done" },
  });
}

/** Drive the screen from the intro card through answering the single item. */
async function playThroughToFinalize() {
  fireEvent.press(screen.getByText(/Start .*discovery/i));
  await waitFor(() => expect(screen.getByText(ITEM.prompt)).toBeTruthy());
  fireEvent.press(screen.getByText("The elephant"));
}

beforeEach(() => {
  jest.clearAllMocks();
  arrangeOneItemRun();
});

describe("mobile baseline finalization gate", () => {
  it("does NOT advance onboarding when finalize fails", async () => {
    finalizeMock.mockResolvedValue({
      status: "error",
      error: { code: "SERVICE_UNREACHABLE", message: "nope", ref: "AIVO-BFF-503" },
    });
    const onComplete = jest.fn();

    render(<Baseline learnerId={learnerId} name="Ada" onComplete={onComplete} />);
    await playThroughToFinalize();

    await waitFor(() => expect(finalizeMock).toHaveBeenCalledTimes(1));
    // THE regression: onComplete must never fire on a failed finalize.
    await waitFor(() => expect(screen.getByText(/couldn.t build the learning profile/i)).toBeTruthy());
    expect(onComplete).not.toHaveBeenCalled();
  });

  it("shows an honest, retryable error — and retry re-finalizes the SAME session", async () => {
    finalizeMock
      .mockResolvedValueOnce({ status: "error", error: { code: "SERVICE_UNREACHABLE", message: "nope" } })
      .mockResolvedValueOnce({
        status: "success",
        data: { learnerId, thetaPlacement: 0.4, subjectThetas: null, itemsAdministered: 1 },
      });
    const onComplete = jest.fn();

    render(<Baseline learnerId={learnerId} name="Ada" onComplete={onComplete} />);
    await playThroughToFinalize();

    await waitFor(() => expect(screen.getByText(/couldn.t build the learning profile/i)).toBeTruthy());
    expect(onComplete).not.toHaveBeenCalled();

    fireEvent.press(screen.getByText("Try again"));

    // Retry finalizes the SAME session id — the answers are already persisted
    // server-side, so recovery must not restart the whole discovery.
    await waitFor(() => expect(finalizeMock).toHaveBeenCalledTimes(2));
    expect(finalizeMock.mock.calls[1][1]).toBe("sess-1");
    await waitFor(() => expect(onComplete).toHaveBeenCalledTimes(1));
  });

  it("offers no way forward from the finalize error (no 'continue for now')", async () => {
    finalizeMock.mockResolvedValue({ status: "error", error: { code: "SERVICE_UNREACHABLE", message: "nope" } });
    const onComplete = jest.fn();

    render(<Baseline learnerId={learnerId} name="Ada" onComplete={onComplete} />);
    await playThroughToFinalize();

    await waitFor(() => expect(screen.getByText(/couldn.t build the learning profile/i)).toBeTruthy());
    // The generic start-failure card offers "Continue for now" (nothing was
    // recorded, so that is honest). After a failed FINALIZE it must not, or the
    // parent walks into brain review on an unfinalized baseline.
    expect(screen.queryByText("Continue for now")).toBeNull();
    expect(onComplete).not.toHaveBeenCalled();
  });

  it("advances exactly once when finalize succeeds", async () => {
    finalizeMock.mockResolvedValue({
      status: "success",
      data: { learnerId, thetaPlacement: 0.4, subjectThetas: null, itemsAdministered: 1 },
    });
    const onComplete = jest.fn();

    render(<Baseline learnerId={learnerId} name="Ada" onComplete={onComplete} />);
    await playThroughToFinalize();

    await waitFor(() => expect(onComplete).toHaveBeenCalledTimes(1));
    expect(screen.queryByText(/couldn.t build the learning profile/i)).toBeNull();
  });
});
