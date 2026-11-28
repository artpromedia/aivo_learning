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
 *
 * GL-F11 (design pack D02) added a SECOND axis, checked before the envelope:
 * the learner's support presentation. A pre-symbolic learner gets LearnerHome
 * (one picture-first cause-and-effect action) however servable their plan is,
 * and so does a learner whose mode has not resolved yet — a read that has not
 * landed is not evidence that a learner needs less support. The envelope tests
 * below therefore declare a KNOWN, text-capable profile, so each one still
 * proves exactly what it did before; the presentation axis is pinned
 * separately in its own block.
 */

let mockEnvelope: unknown = null;
let mockUser: { userId: string; role: string; tenantId: string } | undefined;
let mockOffline = false;
const mockPeekReserve = jest.fn();

jest.mock("expo-network", () => ({ useNetworkState: () => ({ isConnected: !mockOffline }) }));
jest.mock("@/hooks/useLearnerStageFlag", () => ({ useLearnerStageFlag: () => false }));
jest.mock("@mobile/lib/offline", () => ({
  peekOfflineMobileReserveEnvelope: (...args: unknown[]) => mockPeekReserve(...args),
}));
jest.mock("@mobile/components/today/TodayTasksEntry", () => ({
  TodayTasksEntry: ({ offline }: { offline: boolean }) => require("react").createElement(
    require("react-native").Text, { testID: "stub-learner-stage-today" }, String(offline),
  ),
}));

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
  useApp: () => ({ role: "learner", navigate: jest.fn(), currentUser: mockUser }),
}));

/**
 * The learner's presentation, which the gate reads to decide composition.
 * `safe_unknown` is what the real hook returns with no profile resolved, so
 * that is the DEFAULT here too — a test must opt in to a known profile, the
 * same way the product must.
 */
let mockProfile: { presentationMode: string; hitTarget: number; motionBudget: number } = {
  presentationMode: "safe_unknown",
  hitTarget: 72,
  motionBudget: 0,
};

jest.mock("@mobile/learnerProfile", () => ({
  useLearnerProfile: () => ({
    presentationMode: mockProfile.presentationMode,
    a11y: { hitTarget: mockProfile.hitTarget, motionBudget: mockProfile.motionBudget },
  }),
}));

/** A learner who reads text: the envelope tests are about the envelope. */
const textCapable = () => {
  mockProfile = { presentationMode: "standard", hitTarget: 48, motionBudget: 3 };
};

beforeEach(() => {
  textCapable();
  mockUser = undefined;
  mockOffline = false;
  mockPeekReserve.mockReset();
});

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

test("a cold offline launch reaches Today with a reserve for the signed-in learner and tenant", async () => {
  mockOffline = true;
  mockUser = { userId: "learner-restored", tenantId: "tenant-restored", role: "learner" };
  mockPeekReserve.mockResolvedValue({ envelopeId: "saved-lesson" });
  mockEnvelope = { state: "unavailable", data: null, reason: "endpoint-missing" };
  render(<TodayGate />);
  expect(await screen.findByTestId("stub-learner-stage-today")).toHaveTextContent("true");
  expect(mockPeekReserve).toHaveBeenCalledWith("learner-restored", "tenant-restored");
});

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

test("older Today payload stays readable and workload additions remain optional", async () => {
  mockEnvelope = { state: "live", data: planVM([planItem()]), asOf: "2026-08-27T00:00:00Z" };
  render(<TodayGate />);
  await waitFor(() => expect(screen.getByTestId("today-plan-root")).toBeTruthy(), WAIT);
  expect(screen.getByText("Next step with Sage")).toBeTruthy();
  expect(screen.queryByText("Today's plan may be incomplete")).toBeNull();
});

test("a workload conflict hides remaining minutes but keeps today's obligations and plan", async () => {
  mockEnvelope = {
    state: "live",
    data: {
      ...planVM([planItem()]),
      workload: {
        availableMinutes: 20,
        completedMinutes: 0,
        remainingMinutes: 10,
        recommendedIds: ["i1"],
        requiredIds: ["required-1"],
        deferred: [{ id: "later", reason: "time_budget" }],
        conflict: {
          kind: "adult_reprioritization_required",
          requiredKnownMinutes: 35,
          unknownRequiredDurations: 1,
        },
      },
      requiredWork: [{
        id: "required-1",
        title: "Read chapter",
        minutes: 15,
        dueAt: "2026-08-27T09:00:00.000Z",
        requiredToday: true,
        href: null,
      }],
      deferredItems: [planItem({ id: "later", title: "Extra practice" })],
      optionalItems: [],
    },
    asOf: "2026-08-27T00:00:00Z",
  };
  render(<TodayGate />);
  await waitFor(() => expect(screen.getByTestId("today-plan-root")).toBeTruthy(), WAIT);

  expect(screen.queryByText("About 10 minutes left today")).toBeNull();
  expect(screen.getByText("A grown-up will help choose what comes first")).toBeTruthy();
  expect(screen.getByText("Needed today")).toBeTruthy();
  expect(screen.getByText("Read chapter")).toBeTruthy();
  expect(screen.getByTestId("plan-list")).toBeTruthy();
  expect(screen.getByText("Can wait")).toBeTruthy();
  expect(screen.getByText("Saved for another day so today stays manageable")).toBeTruthy();
  expect(screen.queryByText("35")).toBeNull();
});

test("a degraded envelope with items is still servable (honest fallback banner, not a hard fail)", async () => {
  mockEnvelope = { state: "degraded", data: planVM([planItem()]), reason: "fallback-policy" };
  render(<TodayGate />);
  await waitFor(() => expect(screen.getByTestId("today-plan-root")).toBeTruthy(), WAIT);
});

// ── GL-F11: the presentation axis ────────────────────────────────────────────

test("REGRESSION: a pre-symbolic learner gets LearnerHome even with a servable plan", () => {
  // The pre-fix gate consulted nothing about support needs, so this learner
  // was handed the same text-forward card list as everyone else.
  mockProfile = { presentationMode: "pre_symbolic", hitTarget: 96, motionBudget: 0 };
  mockEnvelope = { state: "live", data: planVM([planItem()]), asOf: "2026-08-27T00:00:00Z" };
  render(<TodayGate />);
  expect(screen.getByTestId("stub-learner-home")).toBeTruthy();
  expect(screen.queryByTestId("today-plan-root")).toBeNull();
});

test("REGRESSION: an UNRESOLVED presentation gets LearnerHome, not the card list", async () => {
  // safe_unknown is the honest floor: a presentation read that has not landed
  // is not evidence that a learner needs less support. It must not resolve to
  // the least-supported composition while the read is outstanding.
  mockProfile = { presentationMode: "safe_unknown", hitTarget: 72, motionBudget: 0 };
  mockEnvelope = { state: "live", data: planVM([planItem()]), asOf: "2026-08-27T00:00:00Z" };
  render(<TodayGate />);
  expect(screen.getByTestId("stub-learner-home")).toBeTruthy();
  // And it stays that way — not a flash of home followed by the plan.
  await new Promise((r) => setTimeout(r, 50));
  expect(screen.queryByTestId("today-plan-root")).toBeNull();
});

test("an unresolved presentation does not even wait on the plan read", () => {
  // Composition is decided first, so a learner who is not shown the card list
  // never sits behind the plan request.
  mockProfile = { presentationMode: "safe_unknown", hitTarget: 72, motionBudget: 0 };
  mockEnvelope = new Promise(() => {}); // never resolves
  render(<TodayGate />);
  expect(screen.getByTestId("stub-learner-home")).toBeTruthy();
  expect(screen.queryByTestId("today-skeleton", { includeHiddenElements: true })).toBeNull();
});

test("REGRESSION: the plan CTA uses the learner's OWN hit target, not a fixed 44/48", async () => {
  // The cards hardcoded TARGET.min while tierTheme has carried the 48→96px
  // table all along, so a learner who needs a 96px target got 48px on the
  // surface that is meant to be their day.
  mockProfile = { presentationMode: "low_verbal", hitTarget: 96, motionBudget: 0 };
  mockEnvelope = { state: "live", data: planVM([planItem()]), asOf: "2026-08-27T00:00:00Z" };
  render(<TodayGate />);
  await waitFor(() => expect(screen.getByTestId("today-plan-root")).toBeTruthy(), WAIT);
  const cta = screen.getByTestId("plan-cta-build");
  const flat = [cta.props.style, ...(cta.findAll?.(() => true) ?? []).map((n) => n.props?.style)]
    .flat(Infinity)
    .filter(Boolean) as Array<{ minHeight?: number }>;
  expect(flat.some((style) => style?.minHeight === 96)).toBe(true);
});
