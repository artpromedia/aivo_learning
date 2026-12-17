import * as React from "react";
import { render, screen, waitFor, fireEvent } from "@testing-library/react-native";

/**
 * Tutor discovery — Aivo redesign W1 §7.3 contract tests:
 *
 *   1. "Continue with…" renders the REAL in-progress run and deep-links that
 *      run's tutor stage.
 *   2. Section presence follows the shared presentation contract: Standard
 *      profile gets intent chips + the open catalog; Supported collapses the
 *      catalog behind "Show all tutors"; the ?all=1 route intent always opens
 *      it.
 *   3. Tutor cards use the real entitlement state — a locked tutor routes to
 *      the preview surface (which hosts the ask-my-grown-up flow), never a
 *      silent no-op.
 *   4. A failed roster read renders the truthful recovery card and Try again
 *      REALLY re-issues the read — never a fabricated catalog.
 */

const mockNavigate = jest.fn();
let mockIntent: unknown = null;

jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({
    navigate: mockNavigate,
    scenario: "populated",
    currentUser: { userId: "l-1", role: "learner" },
  }),
  useRouteIntent: (screenId: string) =>
    mockIntent && (mockIntent as { screen: string }).screen === screenId ? mockIntent : null,
  useSessionUserId: () => "actor-1",
  useLearnerApiId: () => "l-1",
}));

jest.mock("@mobile/speak", () => ({ speak: jest.fn(), stopSpeaking: jest.fn() }));

let mockLearner: Record<string, unknown> = {};
let mockLessonServing: unknown = undefined;
let mockTutors: () => Promise<unknown> = async () => ({ status: "success", data: [] });
let mockRuns: unknown[] = [];
const mockReadiness = jest.fn();

jest.mock("@/lib/api", () => {
  const ok = <T,>(data: T) => Promise.resolve({ status: "success" as const, data });
  return {
    getLearner: jest.fn(() => ok(mockLearner)),
    listTutorsForLearner: jest.fn(() => mockTutors()),
    listLessonRuns: jest.fn(() => ok(mockRuns)),
    getLearnerUsage: jest.fn(() => ok({ usageLimited: false })),
  };
});

// The backend-authoritative shell registry read (same wrapper web uses).
jest.mock("@/lib/api/lesson-shell", () => ({
  listLessonShellTutors: jest.fn(() =>
    Promise.resolve({
      status: "success" as const,
      // Registry order deliberately differs from the entitlement list order
      // so the ordering assertion below proves the registry is authoritative.
      data: {
        tutors: [{ slug: "sage" }, { slug: "nova" }, { slug: "cadence" }],
        homework: { slug: "homework" },
        ...(mockLessonServing ? { lessonServing: mockLessonServing } : {}),
      },
    }),
  ),
}));
jest.mock("@/lib/api/tutor-readiness", () => ({
  getTutorReadiness: (id: string) => mockReadiness(id),
  effectiveReadiness: (row: { readiness?: string; readinessV2?: { state: string } }) =>
    row.readinessV2?.state ?? (row.readiness === "ready" || row.readiness === "practice_only" ? row.readiness : "unavailable"),
}));

import { Tutors } from "@mobile/screens/Tutors";

test("a V2 baseline gate mounts the shared outcome and routes to the existing baseline screen", async () => {
  mockReadiness.mockResolvedValue({ status: "ok", rows: [{ tutorSlug: "nova", readiness: "none", readinessV2: { state: "locked", reasons: ["baseline_required"], objective: null } }] });
  render(<Tutors />);
  const action = await screen.findByTestId("learner-action-baseline");
  fireEvent.press(action);
  expect(mockNavigate).toHaveBeenCalledWith("baseline");
});

const WAIT = { timeout: 4000 };

const learnerAt = (functioningLevel: number, gradeBand = "3-5") => ({
  id: "l-1", firstName: "Jay", lastName: "R", age: 9, gradeBand, functioningLevel,
  status: "active", streakDays: 3, hasIep: false, guardianIds: [],
});

const ROSTER = [
  { id: "nova", name: "Nova", subject: "math", emoji: "🔢", color: "", tier: "core", surface: "number_line", unlocked: true },
  { id: "sage", name: "Sage", subject: "ela", emoji: "📚", color: "", tier: "core", surface: "word_match", unlocked: true },
  { id: "cadence", name: "Cadence", subject: "music", emoji: "🎵", color: "", tier: "expansion", unlocked: false, surface: "choice" },
];

const run = (id: string, tutorId: string, status: string, title: string, extra: Record<string, unknown> = {}) => ({
  id, learnerId: "l-1", tutorId, subject: "math", title, status, ...extra,
});

beforeEach(() => {
  mockNavigate.mockClear();
  mockIntent = null;
  mockLearner = learnerAt(1);
  mockLessonServing = undefined;
  mockTutors = async () => ({ status: "success", data: ROSTER });
  mockRuns = [];
  mockReadiness.mockResolvedValue({ status: "ok", rows: [] });
});

test("Continue with… renders the real in-progress run and deep-links its tutor stage", async () => {
  mockRuns = [run("r-now", "nova", "in_progress", "Comparing fractions", { startedAt: "2026-08-24T10:00:00Z" })];
  render(<Tutors />);
  await waitFor(() => expect(screen.getByTestId("tutors-continue")).toBeTruthy(), WAIT);
  expect(screen.getByText(/Math · Comparing fractions/)).toBeTruthy();
  fireEvent.press(screen.getByTestId("tutors-continue"));
  expect(mockNavigate).toHaveBeenCalledWith(
    "stage",
    expect.objectContaining({
      stageTutor: "nova",
      intent: expect.objectContaining({ canonicalPath: "/learner/stage/nova" }),
    }),
  );
});

test("paused lesson serving shows recovery, hides new tutor starts, and preserves Continue", async () => {
  mockLessonServing = { state: "paused", code: "lesson_generation_paused", retryable: true };
  mockRuns = [
    run("r-now", "nova", "in_progress", "Comparing fractions", { startedAt: "2026-08-24T10:00:00Z" }),
    run("r-ready", "sage", "ready", "Main idea"),
  ];
  render(<Tutors />);
  await screen.findByTestId("lesson-serving-paused");
  expect(await screen.findByText("Lessons are paused for now")).toBeTruthy();
  expect(screen.getByText("Your saved work is safe.")).toBeTruthy();
  expect(await screen.findByTestId("tutors-continue")).toBeTruthy();
  expect(screen.queryByTestId("tutors-card-nova")).toBeNull();
  expect(screen.queryByTestId("tutors-card-sage")).toBeNull();
  expect(screen.queryByTestId("tutors-show-all")).toBeNull();
});

test("Standard profile: intent chips show, catalog is open, registry order is authoritative", async () => {
  render(<Tutors />);
  await waitFor(() => expect(screen.getByTestId("tutors-card-nova")).toBeTruthy(), WAIT);
  // Intent chips (Standard + Supported only).
  expect(screen.getByText("Work with numbers")).toBeTruthy();
  // No collapse button — the Standard catalog is open.
  expect(screen.queryByTestId("tutors-show-all")).toBeNull();
  // Registry order (sage before nova) wins over the entitlement list order.
  // Card CONTAINERS only: each card also carries a tutors-card-<id>-unlocked/
  // -locked entitlement-state id on its verb line (tutorCardEntitlementTestId,
  // WS2), which shares the prefix and must not count as a card here.
  const cards = screen
    .getAllByTestId(/^tutors-card-/)
    .filter((c) => !/-(?:unlocked|locked)$|-availability-/.test(String(c.props.testID)));
  expect(cards[0].props.testID).toBe("tutors-card-sage");
  expect(cards[1].props.testID).toBe("tutors-card-nova");
});

test("a locked tutor card routes to the preview surface (ask-my-grown-up lives there)", async () => {
  render(<Tutors />);
  await waitFor(() => expect(screen.getByTestId("tutors-card-cadence")).toBeTruthy(), WAIT);
  fireEvent.press(screen.getByTestId("tutors-card-cadence"));
  expect(mockNavigate).toHaveBeenCalledWith(
    "tutor-preview",
    expect.objectContaining({
      stageTutor: "cadence",
      intent: expect.objectContaining({ canonicalPath: "/learner/stages/cadence", params: { tutorId: "cadence" } }),
    }),
  );
});

test("an unavailable tutor card remains pressable and accessible", async () => {
  mockReadiness.mockResolvedValue({
    status: "ok",
    rows: [{ tutorSlug: "nova", readiness: "none" }],
  });
  render(<Tutors />);
  const card = await screen.findByTestId("tutors-card-nova", undefined, WAIT);
  expect(card.props.accessibilityState?.disabled).not.toBe(true);
  fireEvent.press(card);
  expect(mockNavigate).toHaveBeenCalledWith(
    "tutor-preview",
    expect.objectContaining({ stageTutor: "nova" }),
  );
});

test("Supported profile collapses the catalog behind Show all tutors; tapping expands it", async () => {
  mockLearner = learnerAt(2);
  render(<Tutors />);
  await waitFor(() => expect(screen.getByTestId("tutors-show-all")).toBeTruthy(), WAIT);
  expect(screen.queryByTestId("tutors-card-nova")).toBeNull();
  fireEvent.press(screen.getByTestId("tutors-show-all"));
  await waitFor(() => expect(screen.getByTestId("tutors-card-nova")).toBeTruthy(), WAIT);
});

test("?all=1 route intent always opens the full catalog (collapse bypassed)", async () => {
  mockLearner = learnerAt(2);
  mockIntent = {
    v: 1, canonicalPath: "/learner/stages", role: "learner", screen: "tutors",
    params: {}, query: { all: "1" }, fragment: null, subview: null, mode: null,
    learnerContext: null, parentDestination: "home", source: "universal_link",
    receivedAt: "2026-08-25T00:00:00.000Z",
  };
  render(<Tutors />);
  await waitFor(() => expect(screen.getByTestId("tutors-card-nova")).toBeTruthy(), WAIT);
  expect(screen.queryByTestId("tutors-show-all")).toBeNull();
});

test("a failed roster read renders the truthful recovery card and Try again re-issues the read", async () => {
  let calls = 0;
  mockTutors = async () => {
    calls += 1;
    return calls === 1
      ? { status: "error", error: { code: "SVC_503", message: "down", ref: "AIVO-503" } }
      : { status: "success", data: ROSTER };
  };
  render(<Tutors />);
  await waitFor(() => expect(screen.getByTestId("tutors-registry-down")).toBeTruthy(), WAIT);
  // No fabricated catalog while the registry is down.
  expect(screen.queryByTestId("tutors-card-nova")).toBeNull();
  fireEvent.press(screen.getByTestId("tutors-retry"));
  await waitFor(() => expect(screen.getByTestId("tutors-card-nova")).toBeTruthy(), WAIT);
  expect(calls).toBe(2);
});

test("recCount 0 (Non-Verbal) shows no Made-for-you card even when runs are ready", async () => {
  mockRuns = [run("r-a", "nova", "ready", "Equal shares"), run("r-b", "sage", "ready", "Story time")];
  mockLearner = learnerAt(1);
  const shown = render(<Tutors />);
  // Control: the Standard profile does surface a ready run here.
  await waitFor(() => expect(screen.getByTestId("tutors-made-nova")).toBeTruthy(), WAIT);
  shown.unmount();

  mockLearner = learnerAt(4);
  render(<Tutors />);
  await waitFor(
    () => expect(screen.queryByTestId("tutors-show-all") ?? screen.queryByTestId("tutors-card-nova")).toBeTruthy(),
    WAIT,
  );
  expect(screen.queryByTestId("tutors-made-nova")).toBeNull();
  expect(screen.queryByTestId("tutors-made-sage")).toBeNull();
});
