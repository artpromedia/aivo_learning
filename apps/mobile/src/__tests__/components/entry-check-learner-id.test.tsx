import * as React from "react";
import { render, screen, waitFor } from "@testing-library/react-native";

/**
 * Regression: after a real PIN learner sign-in, `activeLearnerId` is null —
 * the learner's id lives on the authenticated session (currentUser.userId).
 * The screen must build `/learners/<id>/entry-check/…` from THAT, never from
 * the adult pick (which produced `learners//entry-check/…` → 308 → 404).
 */

const mockGet = jest.fn();

jest.mock("@/lib/api/entry-check", () => ({
  getEntryCheck: (...a: unknown[]) => mockGet(...a),
  entryCheckAccessCheck: jest.fn(() => Promise.resolve({ status: "success", data: {} })),
  postEntryCheckAttempt: jest.fn(() => Promise.resolve({ status: "success", data: {} })),
  completeEntryCheck: jest.fn(() => Promise.resolve({ status: "success", data: {} })),
  pauseEntryCheck: jest.fn(() => Promise.resolve({ status: "success", data: {} })),
  resumeEntryCheck: jest.fn(() => Promise.resolve({ status: "success", data: {} })),
  skipEntryCheck: jest.fn(() => Promise.resolve({ status: "success", data: {} })),
}));

jest.mock("@mobile/lib/entryCheckAudio", () => {
  const actual = jest.requireActual("@mobile/lib/entryCheckOffsets");
  return {
    runSoundCheck: jest.fn(() => Promise.resolve(null)),
    scheduleTimingTask: jest.fn(() => null),
    releaseEntryCheckAudio: jest.fn(),
    now: () => 5000,
    offsetsForTaps: actual.offsetsForTaps,
    medianOffsetMs: actual.medianOffsetMs,
  };
});

// PIN learner session: role "learner", currentUser.userId IS the learner id,
// activeLearnerId unset.
jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({
    role: "learner",
    currentUser: { userId: "pin-learner-1", role: "learner" },
    activeLearnerId: null,
    navigate: jest.fn(),
    goBack: jest.fn(() => true),
  }),
  useLearnerApiId: () => "pin-learner-1",
  useRouteIntent: (screen: string) =>
    screen === "entry-check"
      ? { v: 1, canonicalPath: "/learner/entry-check/s1", role: "learner", screen: "entry-check",
          params: { sessionId: "s1" }, query: {}, fragment: null, subview: null, mode: null,
          learnerContext: null, parentDestination: "home", source: "nav", receivedAt: "2026-10-16T00:00:00.000Z" }
      : null,
}));

import { EntryCheck } from "@mobile/screens/EntryCheck";

beforeEach(() => {
  jest.clearAllMocks();
  mockGet.mockResolvedValue({
    status: "success",
    data: { session: { id: "s1", learnerId: "pin-learner-1", domain: "lingua", status: "active", bound: 1 },
            scoredCount: 0, bound: 1, position: 0, currentTask: null, attempts: [] },
  });
});

test("PIN learner session resolves the learner id from currentUser, not activeLearnerId", async () => {
  render(<EntryCheck />);
  await waitFor(() => expect(mockGet).toHaveBeenCalledWith("pin-learner-1", "s1"), { timeout: 8000 });
});
