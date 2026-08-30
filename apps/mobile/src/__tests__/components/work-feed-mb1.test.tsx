import * as React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react-native";

/**
 * "My work" on native (design handoff D10, board 4b · screen id "work"):
 *
 *   1. THE DUAL-STATUS RULE, verbatim: the source submission chip renders
 *      ONLY when sourceStatus is non-null; a null offers the honest
 *      "check in {provider}" outlink instead, and the AIVO practice chip is
 *      always a separate chip.
 *   2. REAL DUE DATES ONLY: a due chip exists only where the server sent
 *      dueAt (synced classwork); past due reads calm, never as an alarm.
 *   3. PROVENANCE: AIVO-native rows carry the Aivo chip with the WORD as its
 *      accessible name, synced rows the provider chip.
 *   4. Rows navigate to the REAL destinations: homework-session, the
 *      classwork item detail, and the quiz take surface, each with its id.
 *   5. A source that is off or unreachable never blanks the page.
 */

const mockNavigate = jest.fn();

jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({
    navigate: mockNavigate,
    scenario: "populated",
    currentUser: { userId: "l-1", role: "learner" },
  }),
  useSessionUserId: () => "l-1",
}));

jest.mock("@mobile/learnerProfile", () => ({
  useLearnerProfile: () => ({
    tierId: "early",
    setTierId: jest.fn(),
    level: 2,
    setLevel: jest.fn(),
    presentationMode: "supported",
    setPresentationMode: jest.fn(),
    scanning: false,
    setScanning: jest.fn(),
    audioFirst: false,
    setAudioFirst: jest.fn(),
    scanDelayMs: 1500,
    setScanDelayMs: jest.fn(),
    theme: { text: "#1C1733", textMuted: "#5C5470", card: "#FFFFFF", cardBorder: "#ECE7F6", bg: "#FFFFFF" },
    a11y: { hitTarget: 48, reduceMotion: false, showSecondary: true, showTertiary: true },
  }),
}));

let mockFeedImpl: (tab: string) => Promise<unknown>;
jest.mock("@/lib/api/learner-work", () => {
  const actual = jest.requireActual("@/lib/api/learner-work");
  return {
    ...actual,
    getLearnerWork: jest.fn((_learnerId: string, tab: string) => mockFeedImpl(tab)),
  };
});

import { LearnerMyWork } from "@mobile/screens/LearnerMyWork";
import { getLearnerWork } from "@/lib/api/learner-work";

const WAIT = { timeout: 4000 };

type Row = Record<string, unknown>;

const classworkRow = (over: Row = {}): Row => ({
  key: "classwork-cw-1",
  source: "classwork",
  title: "Fractions worksheet",
  context: "Math 5",
  provider: "google_classroom",
  href: "/learner/classwork/cw-1",
  dueAt: null,
  sourceStatus: null,
  practiceStatus: null,
  progress: "ready",
  alternateUrl: null,
  removedAtSource: false,
  questionCount: null,
  ...over,
});

const homeworkRow = (over: Row = {}): Row => ({
  key: "homework-hw-1",
  source: "aivo_homework",
  title: null,
  context: "math",
  provider: null,
  href: "/learner/homework/hw-1",
  dueAt: null,
  sourceStatus: null,
  practiceStatus: null,
  progress: "ready",
  alternateUrl: null,
  removedAtSource: false,
  questionCount: null,
  ...over,
});

const quizRow = (over: Row = {}): Row => ({
  key: "quiz-q-1",
  source: "quiz",
  title: "Quick check",
  context: "math",
  provider: null,
  href: "/quiz/q-1",
  dueAt: null,
  sourceStatus: null,
  practiceStatus: null,
  progress: "new",
  alternateUrl: null,
  removedAtSource: false,
  questionCount: 5,
  ...over,
});

const feed = (
  rows: Row[],
  sources: Row = { classwork: "ok", homework: "ok", quizzes: "ok" },
  tab = "today",
) => Promise.resolve({ status: "success" as const, data: { tab, rows, sources } });

beforeEach(() => {
  mockNavigate.mockClear();
  (getLearnerWork as jest.Mock).mockClear();
  mockFeedImpl = () => feed([]);
});

test("dual status: source chip ONLY from a non-null sourceStatus; null offers the classroom outlink", async () => {
  mockFeedImpl = () =>
    feed([
      classworkRow({ sourceStatus: "TURNED_IN", practiceStatus: "COMPLETE" }),
      classworkRow({
        key: "classwork-cw-2",
        href: "/learner/classwork/cw-2",
        title: "Reading log",
        sourceStatus: null,
        alternateUrl: "https://classroom.google.com/c/x",
      }),
    ]);
  render(<LearnerMyWork />);
  await waitFor(() => expect(screen.getByTestId("work-feed-list")).toBeTruthy(), WAIT);

  // Exactly one source chip (the granted row), exactly one outlink (the
  // ungranted row): never both on one row, never an invented chip.
  expect(screen.getAllByTestId("work-source-chip")).toHaveLength(1);
  expect(screen.getAllByTestId("work-check-in-source")).toHaveLength(1);
  expect(screen.getByText(/Check in Google Classroom/)).toBeTruthy();
  // The practice chip is separate from the source chip, never merged.
  expect(screen.getAllByTestId("work-practice-chip")).toHaveLength(1);
});

test("due chips render only from a real server dueAt, and past due stays calm", async () => {
  mockFeedImpl = () =>
    feed([
      classworkRow({ dueAt: "2099-01-05T10:00:00.000Z" }),
      classworkRow({ key: "classwork-cw-2", href: "/learner/classwork/cw-2", dueAt: "2020-01-05T10:00:00.000Z" }),
      homeworkRow(),
      quizRow(),
    ]);
  render(<LearnerMyWork />);
  await waitFor(() => expect(screen.getByTestId("work-feed-list")).toBeTruthy(), WAIT);

  // Two classwork deadlines exist; homework and quizzes have none, so no
  // chip is invented for them.
  expect(screen.getAllByTestId("work-due-chip")).toHaveLength(2);
  // Past due is a calm fact with the door still open, not an alarm.
  expect(screen.getByText(/It is still open for you\./)).toBeTruthy();
});

test("provenance: AIVO rows carry the Aivo chip named by the word, synced rows the provider chip", async () => {
  mockFeedImpl = () => feed([classworkRow(), homeworkRow(), quizRow()]);
  render(<LearnerMyWork />);
  await waitFor(() => expect(screen.getByTestId("work-feed-list")).toBeTruthy(), WAIT);

  expect(screen.getAllByTestId("work-aivo-chip")).toHaveLength(2);
  expect(screen.getAllByLabelText("From AIVO").length).toBeGreaterThanOrEqual(2);
  expect(screen.getAllByLabelText("Google Classroom")).toHaveLength(1);
});

test("rows navigate to the real destinations with their ids", async () => {
  mockFeedImpl = () => feed([classworkRow(), homeworkRow(), quizRow()]);
  render(<LearnerMyWork />);
  await waitFor(() => expect(screen.getByTestId("work-feed-list")).toBeTruthy(), WAIT);

  fireEvent.press(screen.getByTestId("work-open-homework-hw-1"));
  expect(mockNavigate).toHaveBeenCalledWith(
    "homework-session",
    expect.objectContaining({
      intent: expect.objectContaining({
        screen: "homework-session",
        params: { assignmentId: "hw-1" },
        canonicalPath: "/learner/homework/hw-1",
      }),
    }),
  );

  fireEvent.press(screen.getByTestId("work-open-quiz-q-1"));
  expect(mockNavigate).toHaveBeenCalledWith(
    "quizzes",
    expect.objectContaining({
      intent: expect.objectContaining({ screen: "quizzes", params: { id: "q-1" } }),
    }),
  );

  fireEvent.press(screen.getByTestId("work-open-classwork-cw-1"));
  expect(mockNavigate).toHaveBeenCalledWith(
    "classwork-item",
    expect.objectContaining({
      intent: expect.objectContaining({ screen: "classwork-item", params: { itemId: "cw-1" } }),
    }),
  );
});

test("the four tabs are filters over one feed: switching re-reads with the tab", async () => {
  mockFeedImpl = () => feed([homeworkRow()]);
  render(<LearnerMyWork />);
  await waitFor(() => expect(screen.getByTestId("work-feed-list")).toBeTruthy(), WAIT);

  fireEvent.press(screen.getByTestId("work-tab-done"));
  await waitFor(
    () =>
      expect((getLearnerWork as jest.Mock).mock.calls.some((c: unknown[]) => c[1] === "done")).toBe(
        true,
      ),
    WAIT,
  );
});

test("a disconnected classroom is a truthful note beside the rest of the feed, and a truthful empty state alone", async () => {
  mockFeedImpl = () => feed([homeworkRow()], { classwork: "not_connected", homework: "ok", quizzes: "ok" });
  render(<LearnerMyWork />);
  await waitFor(() => expect(screen.getByTestId("work-classwork-not-connected")).toBeTruthy(), WAIT);
  // The rest of the feed still renders.
  expect(screen.getByTestId("work-row-aivo_homework")).toBeTruthy();

  // With nothing else to show, the same fact becomes the empty state.
  mockFeedImpl = () => feed([], { classwork: "not_connected", homework: "ok", quizzes: "ok" });
  fireEvent.press(screen.getByTestId("work-tab-upcoming"));
  await waitFor(
    () => expect(screen.getByText(/When your school connects its classroom/)).toBeTruthy(),
    WAIT,
  );
});

test("intake and quizzes stay one tap away; the trust note is real text", async () => {
  mockFeedImpl = () => feed([homeworkRow()]);
  render(<LearnerMyWork />);
  await waitFor(() => expect(screen.getByTestId("work-feed-list")).toBeTruthy(), WAIT);

  expect(screen.getByTestId("work-trust-note")).toBeTruthy();
  fireEvent.press(screen.getByTestId("work-add-homework"));
  expect(mockNavigate).toHaveBeenCalledWith(
    "homework",
    expect.objectContaining({ intent: expect.objectContaining({ screen: "homework" }) }),
  );
  fireEvent.press(screen.getByTestId("work-open-quizzes"));
  expect(mockNavigate).toHaveBeenCalledWith(
    "quizzes",
    expect.objectContaining({ intent: expect.objectContaining({ screen: "quizzes" }) }),
  );
});
