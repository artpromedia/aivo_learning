import * as React from "react";
import { render, screen, waitFor, fireEvent } from "@testing-library/react-native";

/**
 * Learner home — Aivo redesign W1 (§7.1/§7.2) contract tests:
 *
 *   1. The mission card resolves from REAL lesson runs (shared resolver) and
 *      its CTA deep-links the EXACT run's tutor stage — never a generic
 *      catalog. The saved chip renders only for an in-progress run.
 *   2. The homework card renders ONLY when open homework exists — completed
 *      work never manufactures a banner.
 *   3. "Made for you" cards come from real READY runs and carry the tutor's
 *      registry promise as the why line (never an invented claim).
 *   4. The journey strip is Standard-profile only; an absent/zero star
 *      balance renders NO star pill (unavailable is never rendered as zero).
 *   5. Non-Verbal (level 4): AAC strip present, journey hidden, CTA = "Go".
 *   6. Pre-Symbolic (level 5): the bespoke home replaces the composition —
 *      giant CTA to the exact run + Help/Break, no mission card.
 */

const mockNavigate = jest.fn();

jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({
    navigate: mockNavigate,
    scenario: "populated",
    currentUser: { userId: "l-1", role: "learner" },
  }),
  useRouteIntent: () => null,
  useSessionUserId: () => "l-1",
}));

jest.mock("@mobile/speak", () => ({ speak: jest.fn(), stopSpeaking: jest.fn() }));

let mockLearner: Record<string, unknown> = {};
let mockRuns: unknown[] = [];
let mockHomework: unknown[] = [];
let mockRewards: unknown = undefined;

jest.mock("@/lib/api", () => {
  const ok = <T,>(data: T) => Promise.resolve({ status: "success" as const, data });
  return {
    getLearner: jest.fn(() => ok(mockLearner)),
    listLessonRuns: jest.fn(() => ok(mockRuns)),
    listHomework: jest.fn(() => ok(mockHomework)),
    getLearnerRewards: jest.fn(() => ok(mockRewards)),
  };
});

import { LearnerHome } from "@mobile/screens/LearnerHome";

const WAIT = { timeout: 4000 };

const learnerAt = (functioningLevel: number, gradeBand = "3-5") => ({
  id: "l-1", firstName: "Jay", lastName: "R", age: 9, gradeBand, functioningLevel,
  status: "active", streakDays: 3, hasIep: false, guardianIds: [],
});

const run = (id: string, tutorId: string, status: string, title: string, extra: Record<string, unknown> = {}) => ({
  id, learnerId: "l-1", tutorId, subject: "math", title, status, ...extra,
});

beforeEach(() => {
  mockNavigate.mockClear();
  mockLearner = learnerAt(1);
  mockRuns = [];
  mockHomework = [];
  mockRewards = undefined;
});

test("mission CTA deep-links the EXACT in-progress run's tutor stage (never a catalog)", async () => {
  mockRuns = [
    run("r-done", "sage", "completed", "Equal parts", { completedAt: "2026-08-20T10:00:00Z" }),
    run("r-now", "nova", "in_progress", "Comparing fractions", { startedAt: "2026-08-24T10:00:00Z" }),
    run("r-next", "spark", "ready", "Sink or float?"),
  ];
  render(<LearnerHome />);
  await waitFor(() => expect(screen.getByTestId("home-mission-cta")).toBeTruthy(), WAIT);
  // Resume state: the saved chip is real (in-progress run exists).
  expect(screen.getByTestId("home-saved-chip")).toBeTruthy();
  // The run title renders (mission card; the journey trail repeats it).
  expect(screen.getAllByText(/Comparing fractions/).length).toBeGreaterThan(0);

  fireEvent.press(screen.getByTestId("home-mission-cta"));
  expect(mockNavigate).toHaveBeenCalledWith(
    "stage",
    expect.objectContaining({
      stageTutor: "nova",
      intent: expect.objectContaining({ canonicalPath: "/learner/stage/nova", screen: "stage" }),
    }),
  );
});

test("no run at all → tutor-chooser mission (no saved chip, CTA goes to discovery)", async () => {
  mockRuns = [];
  render(<LearnerHome />);
  await waitFor(() => expect(screen.getByTestId("home-mission-cta")).toBeTruthy(), WAIT);
  expect(screen.queryByTestId("home-saved-chip")).toBeNull();
  fireEvent.press(screen.getByTestId("home-mission-cta"));
  expect(mockNavigate).toHaveBeenCalledWith("tutors", expect.anything());
});

test("homework card renders ONLY for open homework — completed work never banners", async () => {
  mockRuns = [run("r-now", "nova", "in_progress", "Comparing fractions")];
  mockHomework = [
    { id: "hw-done", subject: "math", status: "COMPLETED", problemCount: 3, createdAt: "2026-08-20T10:00:00Z" },
  ];
  render(<LearnerHome />);
  await waitFor(() => expect(screen.getByTestId("home-mission-cta")).toBeTruthy(), WAIT);
  expect(screen.queryByTestId("home-hw-card")).toBeNull();
});

test("open homework renders the card, and Keep going opens THAT assignment's session", async () => {
  mockRuns = [run("r-now", "nova", "in_progress", "Comparing fractions")];
  mockHomework = [
    { id: "hw-1", subject: "math", status: "IN_PROGRESS", problemCount: 4, createdAt: "2026-08-24T10:00:00Z" },
  ];
  render(<LearnerHome />);
  await waitFor(() => expect(screen.getByTestId("home-hw-card")).toBeTruthy(), WAIT);
  fireEvent.press(screen.getByTestId("home-hw-open"));
  expect(mockNavigate).toHaveBeenCalledWith(
    "homework-session",
    expect.objectContaining({
      intent: expect.objectContaining({ canonicalPath: "/learner/homework/hw-1", params: { assignmentId: "hw-1" } }),
    }),
  );
});

test("Made for you = real READY runs with the tutor's registry promise as the why line", async () => {
  mockRuns = [
    run("r-now", "nova", "in_progress", "Comparing fractions"),
    run("r-sage", "sage", "ready", "Reading: The Long Walk"),
  ];
  render(<LearnerHome />);
  await waitFor(() => expect(screen.getByTestId("home-rec-sage")).toBeTruthy(), WAIT);
  // The why line is Sage's canonical registry promise — never invented.
  expect(screen.getByText("Every word you learn is yours to keep.")).toBeTruthy();
  fireEvent.press(screen.getByTestId("home-rec-sage"));
  expect(mockNavigate).toHaveBeenCalledWith(
    "tutor-preview",
    expect.objectContaining({
      intent: expect.objectContaining({ canonicalPath: "/learner/stages/sage", params: { tutorId: "sage" } }),
    }),
  );
});

test("journey strip shows real stars; a zero balance renders NO pill (never a fabricated zero)", async () => {
  mockRuns = [
    run("r-done", "sage", "completed", "Equal parts", { completedAt: "2026-08-20T10:00:00Z" }),
    run("r-now", "nova", "in_progress", "Comparing fractions"),
  ];
  mockRewards = { learnerId: "l-1", stars: 0, currentStreakDays: 0, longestStreakDays: 0, lessonsCompleted: 0, badges: [], milestones: [] };
  render(<LearnerHome />);
  await waitFor(() => expect(screen.getByTestId("home-journey")).toBeTruthy(), WAIT);
  expect(screen.queryByTestId("home-star-pill")).toBeNull();

  mockRewards = { learnerId: "l-1", stars: 12, currentStreakDays: 2, longestStreakDays: 4, lessonsCompleted: 5, badges: [], milestones: [] };
  render(<LearnerHome />);
  await waitFor(() => expect(screen.getByText(/12 stars/)).toBeTruthy(), WAIT);
});

test("Non-Verbal profile (level 4): AAC strip present, journey hidden, CTA label is Go", async () => {
  mockLearner = learnerAt(4);
  mockRuns = [
    run("r-done", "sage", "completed", "Equal parts", { completedAt: "2026-08-20T10:00:00Z" }),
    run("r-now", "nova", "in_progress", "Comparing fractions"),
  ];
  render(<LearnerHome />);
  await waitFor(() => expect(screen.getByTestId("home-aac")).toBeTruthy(), WAIT);
  expect(screen.queryByTestId("home-journey")).toBeNull();
  expect(screen.getByText(/\bGo\b/)).toBeTruthy();
});

test("Pre-Symbolic profile (level 5): bespoke home — giant CTA to the exact run, Help/Break, no mission card", async () => {
  mockLearner = learnerAt(5);
  mockRuns = [run("r-now", "sage", "in_progress", "Story time")];
  render(<LearnerHome />);
  await waitFor(() => expect(screen.getByTestId("home-presym-root")).toBeTruthy(), WAIT);
  expect(screen.queryByTestId("home-mission-card")).toBeNull();
  expect(screen.getByTestId("home-presym-help")).toBeTruthy();
  fireEvent.press(screen.getByTestId("home-presym-break"));
  expect(mockNavigate).toHaveBeenCalledWith("calm");
  fireEvent.press(screen.getByTestId("home-presym-cta"));
  expect(mockNavigate).toHaveBeenCalledWith(
    "stage",
    expect.objectContaining({ stageTutor: "sage" }),
  );
});
