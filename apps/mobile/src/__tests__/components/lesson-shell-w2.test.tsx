import * as React from "react";
import { render, screen, waitFor, fireEvent } from "@testing-library/react-native";

/**
 * TutorStage — Aivo redesign W2 recomposition contract tests
 * (docs/design-implementation/specs/w2-spec.md §3/§4/§7/§8), on the SAME
 * shared machine fields web's LessonShellClient consumes:
 *
 *   1. Session chip (W2 §8): "saved" is the resting truth; offline comes
 *      from the hook's REAL online mirror; saving/complete from the real
 *      machine status; NO chip before a session exists (loading).
 *   2. Stage roadmap (W2 §4.3): phone top bar for Standard; NONE for
 *      Low-Verbal on narrow and for Non-Verbal — all via the shared
 *      lessonShellPresentation contract, driven by the REAL learner read.
 *   3. The consolidated Support control (W2 §4.7): FAB → sheet; the hint
 *      entry calls the shared hook's stuck() (the REAL server ladder); the
 *      final rung opens the real tutor chat (review, never reveal).
 *   4. Feedback retry card (W2 §4.6): server copy + "Try a hint" wired to
 *      the same ladder.
 *   5. Primary CTAs are VIOLET (gradient primary, W6 §1) — never
 *      tutor-colored.
 *   6. Pre-Symbolic (W2 §3): profile 5 REPLACES the shell — the tile speaks
 *      through the real speech seam and logs a real session event; Help
 *      logs stage_help_request; no chip, no roadmap, no Support FAB.
 */

const mockSetScreen = jest.fn();

jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({
    scenario: "populated",
    setScreen: mockSetScreen,
    currentUser: { userId: "l-1", role: "learner" },
    stageTutor: "nova",
  }),
  useRouteIntent: () => null,
}));

jest.mock("@mobile/speak", () => ({ speak: jest.fn(), stopSpeaking: jest.fn() }));

// Focus + Why-this-lesson chrome are production invariants with their own
// providers/reads — inert here so this suite pins the W2 composition only.
jest.mock("@mobile/focus/useProtectedSession", () => ({
  useProtectedSession: () => ({ complete: jest.fn(async () => {}), exit: jest.fn(async () => {}) }),
}));
jest.mock("@mobile/components/FocusSessionChrome", () => ({
  FocusStatusChip: () => null,
  FocusDegradedBanner: () => null,
}));
jest.mock("@mobile/components/WhyLessonChip", () => ({ WhyLessonChip: () => null }));

// Durable offline plumbing: quiet fakes (their behavior is covered by the
// outbox suites); size 0 keeps the honest offline signal at "online".
jest.mock("@mobile/lib/offline", () => ({
  outbox: { size: jest.fn(async () => 0) },
  flushOutbox: jest.fn(async () => {}),
  lessonCache: { put: jest.fn(async () => {}) },
  startOutboxAutoFlush: jest.fn(),
}));
jest.mock("@/lib/offline/offlineOutbox", () => ({
  queueExplainerEvent: jest.fn(async () => {}),
  queueLessonShellCompletion: jest.fn(async () => {}),
}));

let mockLearner: Record<string, unknown> = {};
jest.mock("@/lib/api", () => {
  const ok = <T,>(data: T) => Promise.resolve({ status: "success" as const, data });
  return {
    getLearner: jest.fn(() => ok(mockLearner)),
    listTutorsForLearner: jest.fn(() => ok([])),
  };
});

// The SHARED lesson-session machine — mocked per test with an honest view
// shape; every assertion below is about how the shell RENDERS real machine
// state, so the fixtures name that state explicitly.
let mockView: Record<string, unknown> = {};
jest.mock("@/lib/lesson-shell/useLessonSession", () => ({
  useLessonSession: () => mockView,
}));

import { GRADIENT_CTA } from "@mobile/theme";
import { TutorStage } from "@mobile/screens/TutorStage";

const WAIT = { timeout: 4000 };
const Q = { includeHiddenElements: true } as const;

const learnerAt = (functioningLevel: number, gradeBand = "3-5") => ({
  id: "l-1", firstName: "Jay", lastName: "R", age: 9, gradeBand, functioningLevel,
  status: "active", streakDays: 3, hasIep: false, guardianIds: [],
});

const TUTOR = {
  slug: "nova", name: "Nova", emoji: "🔢", subject: "Math",
  color: "#7C3AED", tint: "#F5F3FF", border: "#DDD6FE",
  promise: "We take math one small step at a time.", shell: "Math workspace",
};

const STEP = {
  id: "st-3", kind: "mcq", stage: "practice",
  prompt: "Which fraction is bigger?",
  simplePrompt: "Which is bigger — 3/4 or 2/3?",
  hints: ["Read it again.", "What do we know?", "Look closer."],
  choices: [
    { t: "3/4 is bigger", correct: true },
    { t: "2/3 is bigger", correct: false },
  ],
};

const LESSON = {
  title: "Comparing fractions",
  steps: [{ id: "st-1" }, { id: "st-2" }, STEP, { id: "st-4" }],
  already: ["Halves"], byEnd: "Compare fractions", why: "Fair shares",
};

function viewAt(overrides: Record<string, unknown> = {}) {
  return {
    status: "inStep",
    systemState: null,
    stateContext: null,
    tutor: TUTOR,
    lesson: LESSON,
    contentProvenance: null,
    renderProfile: null,
    sessionId: "sess-1",
    stepIndex: 2,
    step: STEP,
    stageIndex: 3,
    phase: "idle",
    feedback: null,
    revealedHints: [],
    anotherWayText: null,
    encouragement: null,
    showMeText: null,
    stars: 0,
    masteryStart: 40,
    masteryEst: 40,
    breaks: 0,
    hintsUsedTotal: 0,
    onBreak: false,
    chatOpen: false,
    awaitingNext: false,
    usage: null,
    resume: null,
    summary: null,
    breakNudge: false,
    online: true,
    error: null,
    explainer: null,
    explainerView: "hidden",
    agentSay: null,
    agentStatus: null,
    agentBreakOffer: false,
    agentEndEarlyOffer: false,
    agentSurface: null,
    start: jest.fn(),
    answer: jest.fn(async () => {}),
    next: jest.fn(),
    stuck: jest.fn(async () => {}),
    anotherWay: jest.fn(async () => {}),
    readAloud: jest.fn(),
    startBreak: jest.fn(async () => {}),
    endBreak: jest.fn(async () => {}),
    exitAndSave: jest.fn(async () => {}),
    acceptAgentBreak: jest.fn(),
    declineAgentBreak: jest.fn(),
    confirmAgentEndEarly: jest.fn(),
    declineAgentEndEarly: jest.fn(),
    dismissAgentSurface: jest.fn(),
    openChat: jest.fn(),
    logChat: jest.fn(),
    voiceFallback: jest.fn(),
    stageEvent: jest.fn(),
    retryCompletion: jest.fn(),
    dismissBreakNudge: jest.fn(),
    beginExplainer: jest.fn(),
    completeExplainer: jest.fn(),
    skipExplainer: jest.fn(),
    replayExplainer: jest.fn(),
    closeExplainer: jest.fn(),
    logExplainerEvent: jest.fn(),
    ...overrides,
  };
}

beforeEach(() => {
  mockSetScreen.mockClear();
  mockLearner = learnerAt(1);
  mockView = viewAt();
});

test("session chip: '✓ Saved' is the resting truth of a real in-step session", async () => {
  render(<TutorStage />);
  await waitFor(() => expect(screen.getByTestId("lesson-session-chip", Q)).toBeTruthy(), WAIT);
  expect(screen.getByText("✓ Saved", Q)).toBeTruthy();
});

test("session chip: offline comes from the hook's REAL online mirror, with the continuity banner", async () => {
  mockView = viewAt({ online: false });
  render(<TutorStage />);
  await waitFor(() => expect(screen.getByText("📴 Offline", Q)).toBeTruthy(), WAIT);
  // Offline is NOT a gate: the lesson stays on stage with the banner.
  expect(screen.getByText(/No internet/, Q)).toBeTruthy();
  expect(screen.getByText("Which fraction is bigger?", Q)).toBeTruthy();
});

test("session chip: saving and complete render only from the machine's own status", async () => {
  mockView = viewAt({ status: "saving" });
  render(<TutorStage />);
  await waitFor(() => expect(screen.getByText("Saving…", Q)).toBeTruthy(), WAIT);

  screen.unmount();
  mockView = viewAt({
    status: "complete",
    summary: {
      stars: 3, mins: 12, hintsUsed: 1, masteryFrom: 40, masteryTo: 55,
      flagsUsed: [], nextUp: "Equivalent fractions", homeworkTie: null, confidence: null,
    },
  });
  render(<TutorStage />);
  await waitFor(() => expect(screen.getByText("🎉 Complete", Q)).toBeTruthy(), WAIT);
});

test("no session chip before a session is real (loading state)", async () => {
  mockView = viewAt({ status: "loading", step: null, lesson: null, tutor: null, sessionId: null });
  render(<TutorStage />);
  await waitFor(() => expect(screen.getByText(/is getting your lesson ready/, Q)).toBeTruthy(), WAIT);
  expect(screen.queryByTestId("lesson-session-chip", Q)).toBeNull();
});

test("roadmap per the shared contract: phone top bar for Standard", async () => {
  render(<TutorStage />);
  await waitFor(() => expect(screen.getByTestId("lesson-roadmap-top", Q)).toBeTruthy(), WAIT);
});

test("roadmap per the shared contract: none for Low-Verbal on narrow, none for Non-Verbal", async () => {
  mockLearner = learnerAt(3);
  render(<TutorStage />);
  await waitFor(() => expect(screen.getByTestId("lesson-support-open", Q)).toBeTruthy(), WAIT);
  expect(screen.queryByTestId("lesson-roadmap-top", Q)).toBeNull();
  expect(screen.queryByTestId("lesson-roadmap-side", Q)).toBeNull();

  screen.unmount();
  mockLearner = learnerAt(4);
  render(<TutorStage />);
  await waitFor(() => expect(screen.getByTestId("lesson-support-open", Q)).toBeTruthy(), WAIT);
  expect(screen.queryByTestId("lesson-roadmap-top", Q)).toBeNull();
  expect(screen.queryByTestId("lesson-roadmap-side", Q)).toBeNull();
});

test("tablet: the W2 'My lesson' side rail renders in the rail column", async () => {
  render(<TutorStage tablet />);
  await waitFor(() => expect(screen.getByTestId("lesson-roadmap-side", Q)).toBeTruthy(), WAIT);
  expect(screen.getByText("My lesson", Q)).toBeTruthy();
  expect(screen.queryByTestId("lesson-roadmap-top", Q)).toBeNull();
});

test("support FAB opens the sheet; the hint entry drives the REAL server ladder (stuck)", async () => {
  render(<TutorStage />);
  await waitFor(() => expect(screen.getByTestId("lesson-support-open", Q)).toBeTruthy(), WAIT);
  fireEvent.press(screen.getByTestId("lesson-support-open", Q));
  await waitFor(() => expect(screen.getByTestId("lesson-support-sheet", Q)).toBeTruthy(), WAIT);
  fireEvent.press(screen.getByTestId("support-item-hint", Q));
  expect(mockView.stuck).toHaveBeenCalledTimes(1);
});

test("the ladder's final rung opens the real tutor chat — review, never reveal", async () => {
  mockView = viewAt({ revealedHints: ["Read it again.", "What do we know?", "Look closer."] });
  render(<TutorStage />);
  await waitFor(() => expect(screen.getByTestId("lesson-support-open", Q)).toBeTruthy(), WAIT);
  fireEvent.press(screen.getByTestId("lesson-support-open", Q));
  await waitFor(() => expect(screen.getByTestId("support-hint-review", Q)).toBeTruthy(), WAIT);
  fireEvent.press(screen.getByTestId("support-hint-review", Q));
  expect(mockView.openChat).toHaveBeenCalledWith(true);
});

test("retry feedback (W2 §4.6): the SERVER's copy + 'Try a hint' wired to the same ladder", async () => {
  mockView = viewAt({ phase: "wrong", feedback: "Look at how much of each bar is filled." });
  render(<TutorStage />);
  await waitFor(() => expect(screen.getByTestId("feedback-retry", Q)).toBeTruthy(), WAIT);
  expect(screen.getByText("Good thinking — not there yet", Q)).toBeTruthy();
  expect(screen.getByText("Look at how much of each bar is filled.", Q)).toBeTruthy();
  fireEvent.press(screen.getByTestId("feedback-try-hint", Q));
  expect(mockView.stuck).toHaveBeenCalledTimes(1);
});

test("ok feedback (W2 §4.6): strengths-based title + server body, no retry action", async () => {
  mockView = viewAt({ phase: "right", feedback: "You compared how much is filled.", awaitingNext: true });
  render(<TutorStage />);
  await waitFor(() => expect(screen.getByTestId("feedback-ok", Q)).toBeTruthy(), WAIT);
  expect(screen.getByText("You reasoned it out!", Q)).toBeTruthy();
  expect(screen.queryByTestId("feedback-try-hint", Q)).toBeNull();
});

test("primary CTAs are VIOLET gradient (W6 §1) — never tutor-colored", async () => {
  mockView = viewAt({
    step: { id: "st-1", kind: "welcome", stage: "ready", prompt: "", hints: [] },
    stepIndex: 0,
    stageIndex: 0,
  });
  render(<TutorStage />);
  await waitFor(() => expect(screen.getByTestId("lesson-start", Q)).toBeTruthy(), WAIT);
  const gradients = screen.getAllByTestId("primary-cta-gradient", Q);
  expect(gradients.length).toBeGreaterThan(0);
  for (const g of gradients) {
    expect(g.props.colors).toEqual(GRADIENT_CTA);
  }
});

test("Pre-Symbolic (W2 §3): the bespoke screen replaces the shell; the tile speaks + logs a REAL event", async () => {
  mockLearner = learnerAt(5);
  render(<TutorStage />);
  await waitFor(() => expect(screen.getByTestId("lesson-presym-root", Q)).toBeTruthy(), WAIT);
  // The whole shell is replaced: no chip, no roadmap, no Support control.
  expect(screen.queryByTestId("lesson-session-chip", Q)).toBeNull();
  expect(screen.queryByTestId("lesson-roadmap-top", Q)).toBeNull();
  expect(screen.queryByTestId("lesson-support-open", Q)).toBeNull();

  // Tap → the word speaks through the shell's real speech seam AND lands in
  // the durable session event log.
  fireEvent.press(screen.getByTestId("presym-tile", Q));
  expect(mockView.readAloud).toHaveBeenCalledWith("More!");
  expect(mockView.stageEvent).toHaveBeenCalledWith(
    "presym_cause_effect",
    expect.objectContaining({ presym: true, word: "More!", taps: 1 }),
  );

  // Help is a real support: logged + spoken, never a dead control.
  fireEvent.press(screen.getByTestId("presym-help", Q));
  expect(mockView.stageEvent).toHaveBeenCalledWith("stage_help_request", { presym: true });

  // Break runs the real break flow.
  fireEvent.press(screen.getByTestId("presym-break", Q));
  expect(mockView.startBreak).toHaveBeenCalledTimes(1);
});
