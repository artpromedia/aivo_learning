import * as React from "react";
import { render, screen, waitFor, fireEvent } from "@testing-library/react-native";

/**
 * D0 safe_unknown on the learner home (board 1c) · rendering contracts:
 *
 *   1. A FAILED profile read with no cached envelope renders the dedicated
 *      safe_unknown home: banner, ONE big CTA, the 2x2 always-on support
 *      grid · and NEVER the standard composition (the retired `: 1`
 *      fallback's rendering).
 *   2. A fresh cached envelope carries the learner to cached_safe: their own
 *      cached profile's composition renders, but recommendation/interest
 *      content stays suppressed (identity integrity unconfirmed).
 *   3. A STALE envelope is not evidence: safe_unknown again.
 *   4. A successful read persists the fresh envelope to the device store
 *      (that persistence is what makes the next failure cached_safe).
 */

const mockNavigate = jest.fn();
const mockLogout = jest.fn(async () => {});

jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({
    navigate: mockNavigate,
    logout: mockLogout,
    scenario: "populated",
    currentUser: { userId: "l-1", role: "learner" },
  }),
  useRouteIntent: () => null,
  useSessionUserId: () => "l-1",
}));

jest.mock("@mobile/speak", () => ({ speak: jest.fn(), stopSpeaking: jest.fn() }));

// In-memory SecureStore adapter so the envelope cache is seedable + observable.
jest.mock("@mobile/lib/secureStorage", () => {
  const map = new Map<string, string>();
  return {
    __storeMap: map,
    secureKeyValueStore: {
      getItem: async (key: string) => map.get(key) ?? null,
      setItem: async (key: string, value: string) => {
        map.set(key, value);
      },
      removeItem: async (key: string) => {
        map.delete(key);
      },
    },
  };
});

let mockLearnerResult: () => Promise<unknown>;
let mockRuns: unknown[] = [];

jest.mock("@/lib/api", () => {
  const ok = <T,>(data: T) => Promise.resolve({ status: "success" as const, data });
  return {
    getLearner: jest.fn(() => mockLearnerResult()),
    listLessonRuns: jest.fn(() => ok(mockRuns)),
    listHomework: jest.fn(() => ok([])),
    getLearnerRewards: jest.fn(() => ok(undefined)),
  };
});

import { LearnerHome } from "@mobile/screens/LearnerHome";
import { _resetPresentationResolutionState } from "@mobile/presentationResolution";
import {
  envelopeFromProfile,
  learnerPresentationCacheKey,
  LEARNER_PRESENTATION_ENVELOPE_MAX_AGE_MS,
  type LearnerPresentationProfile,
} from "@aivo/learner-ui/presentation";

const storeMap = (jest.requireMock("@mobile/lib/secureStorage") as { __storeMap: Map<string, string> })
  .__storeMap;

const WAIT = { timeout: 4000 };

const failed = () =>
  Promise.resolve({ status: "error" as const, error: { code: "SVC_503", message: "down", ref: "AIVO-503" } });
const okLearner = (functioningLevel: number, gradeBand = "3-5") =>
  Promise.resolve({
    status: "success" as const,
    data: {
      id: "l-1", firstName: "Jay", lastName: "R", age: 9, gradeBand, functioningLevel,
      status: "active", streakDays: 3, hasIep: false, guardianIds: [],
    },
  });

const run = (id: string, tutorId: string, status: string, title: string) => ({
  id, learnerId: "l-1", tutorId, subject: "math", title, status,
  ...(status === "in_progress" ? { startedAt: "2026-08-24T10:00:00Z" } : {}),
});

function seedEnvelope(profile: LearnerPresentationProfile, ageMs = 60_000) {
  storeMap.set(
    learnerPresentationCacheKey("l-1"),
    JSON.stringify(
      envelopeFromProfile({ profile, ageBand: "g35", nowIso: new Date(Date.now() - ageMs).toISOString() }),
    ),
  );
}

beforeEach(() => {
  mockNavigate.mockClear();
  mockLogout.mockClear();
  storeMap.clear();
  _resetPresentationResolutionState();
  mockLearnerResult = failed;
  mockRuns = [
    run("r-now", "nova", "in_progress", "Comparing fractions"),
    run("r-a", "sage", "ready", "Equal parts"),
    run("r-b", "spark", "ready", "Sink or float?"),
  ];
});

test("failed read, no cache: the safe_unknown home renders: banner, one CTA, 2x2 support grid, never standard", async () => {
  render(<LearnerHome />);
  await waitFor(() => expect(screen.getByTestId("home-safe-root")).toBeTruthy(), WAIT);
  expect(screen.getByTestId("home-safe-banner")).toBeTruthy();
  expect(screen.getByTestId("home-safe-cta")).toBeTruthy();
  for (const id of ["home-safe-break", "home-safe-read", "home-safe-need", "home-safe-exit"]) {
    expect(screen.getByTestId(id)).toBeTruthy();
  }
  // NOTHING of the standard composition: no mission card, no recs, no journey.
  expect(screen.queryByTestId("home-mission-card")).toBeNull();
  expect(screen.queryByTestId(/^home-rec-/)).toBeNull();
  expect(screen.queryByTestId("home-journey")).toBeNull();
  // The always-on supports are REAL: break opens the Calm space, exit ends
  // the session, both with honest destinations.
  fireEvent.press(screen.getByTestId("home-safe-break"));
  expect(mockNavigate).toHaveBeenCalledWith("calm");
  fireEvent.press(screen.getByTestId("home-safe-exit"));
  expect(mockLogout).toHaveBeenCalled();
});

test("failed read + FRESH envelope: cached_safe renders the cached profile's home but suppresses recommendation content", async () => {
  seedEnvelope("standard");
  render(<LearnerHome />);
  // The cached standard composition comes back (mission card, journey)…
  await waitFor(() => expect(screen.getByTestId("home-mission-card")).toBeTruthy(), WAIT);
  expect(screen.queryByTestId("home-safe-root")).toBeNull();
  expect(screen.getByTestId("home-journey")).toBeTruthy();
  // …but "Made for you" recommendation cards stay suppressed: identity
  // integrity is not confirmed, so no interest/recommendation content.
  expect(screen.queryByTestId("home-rec-sage")).toBeNull();
  expect(screen.queryByTestId("home-rec-spark")).toBeNull();
});

test("failed read + STALE envelope: not evidence any more, safe_unknown again", async () => {
  seedEnvelope("standard", LEARNER_PRESENTATION_ENVELOPE_MAX_AGE_MS + 60_000);
  render(<LearnerHome />);
  await waitFor(() => expect(screen.getByTestId("home-safe-root")).toBeTruthy(), WAIT);
  expect(screen.queryByTestId("home-mission-card")).toBeNull();
});

test("a successful read renders the known profile AND persists the fresh envelope for the next failure", async () => {
  mockLearnerResult = () => okLearner(1);
  render(<LearnerHome />);
  await waitFor(() => expect(screen.getByTestId("home-mission-card")).toBeTruthy(), WAIT);
  // Known profile: recommendation cards may render again.
  await waitFor(() => expect(screen.getByTestId("home-rec-sage")).toBeTruthy(), WAIT);
  // The envelope landed in the device store (profile + band only, no level).
  await waitFor(() => {
    const raw = storeMap.get(learnerPresentationCacheKey("l-1"));
    expect(raw).toBeTruthy();
    const envelope = JSON.parse(raw!) as Record<string, unknown>;
    expect(envelope.profile).toBe("standard");
    expect(envelope.ageBand).toBe("g35");
    expect(Object.keys(envelope).sort()).toEqual(["ageBand", "cachedAt", "profile", "schemaVersion"]);
  }, WAIT);
});
