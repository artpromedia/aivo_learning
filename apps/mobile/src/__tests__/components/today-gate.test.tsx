import * as React from "react";
import { render, screen, waitFor } from "@testing-library/react-native";

/**
 * Today gate (MOBILE-PARITY-01, LEARNER-TODAY-01) — the native twin of web
 * TodayGate. Proves the honest three-way split:
 *   · loading  → the skeleton, never a blank screen;
 *   · NOT servable (unavailable / empty items / not-run) → the EXISTING
 *     LearnerHome, completely unchanged (stubbed here so the assertion is
 *     about WHICH component rendered, not LearnerHome's own internals —
 *     those are covered by learner-home-w1.test.tsx);
 *   · servable (live/partial/degraded WITH items) → the Today plan screen.
 */

let mockEnvelope: unknown = null;

jest.mock("@/lib/api/adaptive-plan", () => ({
  fetchTodayPlan: jest.fn(() => Promise.resolve(mockEnvelope)),
}));

// LearnerHome itself is exercised by learner-home-w1.test.tsx; stub it here
// so this suite proves ONLY the gate's routing decision.
jest.mock("@mobile/screens/LearnerHome", () => {
  const RN = jest.requireActual("react-native") as typeof import("react-native");
  return { LearnerHome: () => <RN.Text testID="stub-learner-home">stub</RN.Text> };
});

jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({ role: "learner", navigate: jest.fn() }),
}));

import { TodayGate } from "@mobile/components/today/TodayGate";

const tutor = { id: "sage", name: "Sage", emoji: "🦉", color: "#7C3AED", tint: "#EDE9FE", subjectLabel: "Reading" };

const planItem = (over: Record<string, unknown> = {}) => ({
  id: "i1",
  kind: "build",
  tutor,
  title: "Next step with Sage",
  estMinutes: 8,
  modes: ["type"],
  required: false,
  itemState: "ready",
  whyThis: null,
  href: "/learner/stage/sage",
  ...over,
});

const planVM = (items: unknown[]) => ({
  greetingName: "Ama",
  ageBand: "older",
  estMinutesTotal: 12,
  items,
  planId: "p1",
  sourceState: "live",
});

const WAIT = { timeout: 4000 };

test("loading renders the skeleton, never a blank screen", async () => {
  mockEnvelope = new Promise(() => {}); // never resolves
  render(<TodayGate />);
  // The skeleton is accessibility-hidden (decorative shimmer), same
  // includeHiddenElements pattern as lesson-chrome/lesson-shell-w2 tests.
  expect(screen.getByTestId("today-skeleton", { includeHiddenElements: true })).toBeTruthy();
});

test("unavailable envelope falls back to the EXISTING LearnerHome, unchanged", async () => {
  mockEnvelope = { state: "unavailable", data: null, reason: "endpoint-missing" };
  render(<TodayGate />);
  await waitFor(() => expect(screen.getByTestId("stub-learner-home")).toBeTruthy(), WAIT);
  expect(screen.queryByTestId("today-plan-root")).toBeNull();
});

test("a live envelope with zero items ALSO falls back — never a blank plan", async () => {
  mockEnvelope = { state: "live", data: planVM([]), asOf: "2026-08-27T00:00:00Z" };
  render(<TodayGate />);
  await waitFor(() => expect(screen.getByTestId("stub-learner-home")).toBeTruthy(), WAIT);
});

test("a live envelope with items renders the Today plan, not the fallback home", async () => {
  mockEnvelope = { state: "live", data: planVM([planItem()]), asOf: "2026-08-27T00:00:00Z" };
  render(<TodayGate />);
  await waitFor(() => expect(screen.getByTestId("today-plan-root")).toBeTruthy(), WAIT);
  expect(screen.queryByTestId("stub-learner-home")).toBeNull();
  expect(screen.getByTestId("plan-card-build")).toBeTruthy();
});

test("a degraded envelope with items is still servable (honest fallback banner, not a hard fail)", async () => {
  mockEnvelope = { state: "degraded", data: planVM([planItem()]), reason: "fallback-policy" };
  render(<TodayGate />);
  await waitFor(() => expect(screen.getByTestId("today-plan-root")).toBeTruthy(), WAIT);
});
