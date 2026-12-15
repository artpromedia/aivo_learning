import * as React from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { prepareResolverErrorAction } from "@/lib/lesson-shell/useLessonSession";

jest.mock("expo-audio", () => ({ createAudioPlayer: jest.fn() }));
// The stage first asks the K2 eligibility route (TutorStage's K stage
// switch). These suites exercise the lesson shell, so the service answers
// "not a K learner" at once: a thenable settles inside render's act(), so the
// lesson shell is what the first synchronous assertion sees.
jest.mock("@/lib/api/k-lessons", () => ({
  getKLessonEligibility: jest.fn(() => ({
    then: (onSettled: (res: unknown) => void) => onSettled({ status: "success", data: { eligible: false } }),
  })),
}));

const mockWindow = { width: 360, height: 640, scale: 1, fontScale: 1 };
jest.mock("react-native/Libraries/Utilities/useWindowDimensions", () => ({
  __esModule: true,
  default: () => mockWindow,
}));

/**
 * TutorStage, Aivo redesign W2 recomposition contract tests
 * (docs/design-implementation/specs/w2-spec.md §3/§4/§7/§8), on the SAME
 * shared machine fields web's LessonShellClient consumes:
 *
 *   1. Session chip (W2 §8): "saved" is the resting truth; offline comes
 *      from the hook's REAL online mirror; saving/complete from the real
 *      machine status; NO chip before a session exists (loading).
 *   2. Stage roadmap (W2 §4.3): phone top bar for Standard; NONE for
 *      Low-Verbal on narrow and for Non-Verbal, all via the shared
 *      lessonShellPresentation contract, driven by the REAL learner read.
 *   3. The consolidated Support control (W2 §4.7): FAB → sheet; the hint
 *      entry calls the shared hook's stuck() (the REAL server ladder); the
 *      final rung opens the real tutor chat (review, never reveal).
 *   4. Feedback retry card (W2 §4.6): server copy + "Try a hint" wired to
 *      the same ladder.
 *   5. Primary CTAs are VIOLET (gradient primary, W6 §1), never
 *      tutor-colored.
 *   6. Pre-Symbolic (W2 §3): profile 5 REPLACES the shell, the tile speaks
 *      through the real speech seam and logs a real session event; Help
 *      logs stage_help_request; no chip, no roadmap, no Support FAB.
 */

const mockSetScreen = jest.fn();
const mockNavigate = jest.fn();
const mockFocusExit = jest.fn(async () => {});

jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({
    scenario: "populated",
    setScreen: mockSetScreen,
    navigate: mockNavigate,
    currentUser: { userId: "l-1", role: "learner" },
    stageTutor: "nova",
  }),
  useRouteIntent: () => null,
}));

jest.mock("@mobile/speak", () => ({ speak: jest.fn(), stopSpeaking: jest.fn() }));

// The synced learner profile provider (adult-configured methods): inert here;
// the response-method sheet's adult routing is covered by lesson-chrome tests.
// Theme/a11y come from the real tier map so shared chrome (BackToHome) renders.
jest.mock("@mobile/learnerProfile", () => {
  const { TIERS, a11yFor } = jest.requireActual("@mobile/tierTheme");
  return {
    useLearnerProfile: () => ({
      tierId: "early", setTierId: jest.fn(), level: 1, setLevel: jest.fn(),
      scanning: false, setScanning: jest.fn(), audioFirst: false, setAudioFirst: jest.fn(),
      scanDelayMs: 1500, setScanDelayMs: jest.fn(),
      theme: TIERS.early, a11y: a11yFor(1),
    }),
  };
});

// The durable shell-event send seam (D1 emergency help), asserted, not run.
jest.mock("@/lib/api/lesson-shell", () => ({
  sendLessonShellEventDurable: jest.fn(async () => ({ status: "success", data: { accepted: true } })),
}));

// Focus + Why-this-lesson chrome are production invariants with their own
// providers/reads, inert here so this suite pins the W2 composition only.
jest.mock("@mobile/focus/useProtectedSession", () => ({
  useProtectedSession: () => ({ complete: jest.fn(async () => {}), exit: mockFocusExit }),
}));
jest.mock("@mobile/components/FocusSessionChrome", () => ({
  FocusStatusChip: () => null,
  FocusDegradedBanner: () => null,
}));
jest.mock("@mobile/components/WhyLessonChip", () => ({ WhyLessonChip: () => null }));
jest.mock("@mobile/components/TeachingPlanChip", () => ({ TeachingPlanChip: () => null }));

// Durable offline plumbing: quiet fakes (their behavior is covered by the
// outbox suites); an empty queue keeps the honest offline signal at
// "online". `mockQueuedOps` lets a test seed what the outbox holds.
let mockQueuedOps: Array<{ id: string; lastFailure?: "network" | "server" | "client" }> = [];
jest.mock("@mobile/lib/offline", () => ({
  outbox: {
    size: jest.fn(async () => mockQueuedOps.length),
    list: jest.fn(async () => mockQueuedOps),
    remove: jest.fn(async () => true),
    networkFailureCount: jest.fn(async () => mockQueuedOps.filter((o) => o.lastFailure === "network").length),
  },
  flushOutbox: jest.fn(async () => {}),
  lessonCache: { put: jest.fn(async () => {}) },
  startOutboxAutoFlush: jest.fn(),
  currentDurableAccount: jest.fn(() => "acct-test"),
  syncMobileReserveEnvelopes: jest.fn(async () => {}),
}));
jest.mock("@/lib/offline/offlineOutbox", () => ({
  queueExplainerEvent: jest.fn(async () => {}),
  queueLessonShellCompletion: jest.fn(async () => {}),
  lessonShellCompletionOpId: (sessionId: string) => `lessonshell-complete:${sessionId}`,
  pendingLessonShellCompletion: jest.fn(async () => "sess-before-kill"),
  setAsideLessonShellCompletion: jest.fn(async () => true),
}));

let mockLearner: Record<string, unknown> = {};
jest.mock("@/lib/api", () => {
  const ok = <T,>(data: T) => Promise.resolve({ status: "success" as const, data });
  return {
    getLearner: jest.fn(() => ok(mockLearner)),
    listTutorsForLearner: jest.fn(() => ok([])),
  };
});

// The SHARED lesson-session machine, mocked per test with an honest view
// shape; every assertion below is about how the shell RENDERS real machine
// state, so the fixtures name that state explicitly.
let mockView: Record<string, unknown> = {};
// The options the stage hands the machine (P04: its durable completion
// intent store), captured so the wiring can be asserted.
let mockSessionOptions: Partial<Parameters<typeof import("@/lib/lesson-shell/useLessonSession").useLessonSession>[0]> = {};
jest.mock("@/lib/lesson-shell/useLessonSession", () => ({
  prepareResolverErrorAction: (code: string | null, refusal?: { retryable: boolean } | null) => {
    // Mirrors the shared rule: a refusal the server says will repeat is never offered a retry.
    if (code === "lesson_generation_unavailable") return refusal && !refusal.retryable ? "back" : "retry";
    return [
      "assignment_not_found",
      "objective_unconfirmed",
      "not_in_cohort",
      "holiday_item_not_found",
      "holiday_plan_not_active",
      "content_quarantined",
    ].includes(code ?? "") ? "back" : null;
  },
  useLessonSession: (options: Parameters<typeof import("@/lib/lesson-shell/useLessonSession").useLessonSession>[0]) => {
    mockSessionOptions = options;
    return { engagement: { snapshot: { status: "idle", pendingCount: 0, droppedCount: 0 }, appState: jest.fn() }, ...mockView };
  },
}));

import en from "@messages/en.json";
import { C, GRADIENT_CTA } from "@mobile/theme";
import { TutorStage } from "@mobile/screens/TutorStage";
import { LocaleProvider } from "@mobile/i18n";
import { _resetPresentationResolutionState } from "@mobile/presentationResolution";
import { sendLessonShellEventDurable } from "@/lib/api/lesson-shell";
import { pendingLessonShellCompletion, queueLessonShellCompletion, setAsideLessonShellCompletion } from "@/lib/offline/offlineOutbox";
import { outbox } from "@mobile/lib/offline";

/**
 * The exact string the mobile i18n shim renders for a key: the EN catalog
 * value, or the namespaced key itself while a new key awaits the central
 * fragment merge. Assertions written through this helper hold in BOTH states.
 */
function msg(path: string): string {
  let cur: unknown = en;
  for (const part of path.split(".")) {
    cur = cur && typeof cur === "object" ? (cur as Record<string, unknown>)[part] : undefined;
  }
  return typeof cur === "string" ? cur : path;
}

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
  // Every step carries its stage, as the lesson contract requires: the
  // first-then strip names the current stage and the next one.
  steps: [
    { id: "st-1", stage: "ready" },
    { id: "st-2", stage: "learn" },
    STEP,
    { id: "st-4", stage: "show" },
  ],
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
    supportPending: null,
    supportNotice: null,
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
    finishArmed: false,
    completionSync: null,
    usage: null,
    resume: null,
    summary: null,
    breakNudge: false,
    online: true,
    error: null,
    errorCode: null,
    responseMethod: null,
    responseMethodSaved: true,
    languageState: null,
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
    exitAndSave: jest.fn(async () => ({ state: "confirmed" })),
    setResponseMethod: jest.fn(async () => {}),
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
    setAsideCompletion: jest.fn(),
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
  mockWindow.width = 360;
  mockSetScreen.mockClear();
  mockFocusExit.mockClear();
  (sendLessonShellEventDurable as jest.Mock).mockClear();
  mockQueuedOps = [];
  mockLearner = learnerAt(1);
  mockView = viewAt();
  // The D0 resolution keeps a module-level per-learner envelope memory so a
  // slow read degrades to cached_safe; between tests that memory would leak
  // one fixture's profile into the next.
  _resetPresentationResolutionState();
});

/**
 * Mount the stage with the profile read SETTLED before the first in-step
 * render, the production order (prepare always outlasts the profile read).
 * The D0 mode lock latches the mode of the first render a live step is on,
 * so mode-dependent composition assertions must let the read land while the
 * machine is still loading, exactly as it does on device. Returns the
 * in-step view for handler assertions.
 */
async function renderSettled(view: Record<string, unknown> = {}, opts: { tablet?: boolean } = {}) {
  mockWindow.width = opts.tablet ? 1100 : 360;
  mockView = viewAt({ status: "loading", step: null, lesson: null, tutor: null, sessionId: null });
  render(<TutorStage />);
  await waitFor(() => expect(screen.getByText(/is getting your lesson ready/, Q)).toBeTruthy(), WAIT);
  // Flush the profile read + envelope hydration while no step is active.
  await act(async () => {});
  await act(async () => {});
  const settled = viewAt(view);
  mockView = settled;
  screen.rerender(<TutorStage />);
  return settled;
}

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
  await renderSettled();
  await waitFor(() => expect(screen.getByTestId("lesson-roadmap-top", Q)).toBeTruthy(), WAIT);
});

test("roadmap per the shared contract: none for Low-Verbal on narrow, none for Non-Verbal", async () => {
  mockLearner = learnerAt(3);
  await renderSettled();
  await waitFor(() => expect(screen.getByTestId("lesson-support-open", Q)).toBeTruthy(), WAIT);
  expect(screen.queryByTestId("lesson-roadmap-top", Q)).toBeNull();
  expect(screen.queryByTestId("lesson-roadmap-side", Q)).toBeNull();

  screen.unmount();
  _resetPresentationResolutionState();
  mockLearner = learnerAt(4);
  await renderSettled();
  await waitFor(() => expect(screen.getByTestId("lesson-support-open", Q)).toBeTruthy(), WAIT);
  expect(screen.queryByTestId("lesson-roadmap-top", Q)).toBeNull();
  expect(screen.queryByTestId("lesson-roadmap-side", Q)).toBeNull();
});

test("tablet: the W2 'My lesson' side rail renders in the rail column", async () => {
  await renderSettled({}, { tablet: true });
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

test("support notice is visible and live-support rows expose busy state and ignore presses", async () => {
  mockView = viewAt({
    supportPending: "another_way",
    supportNotice: { control: "another_way", kind: "none_available" },
  });
  render(<TutorStage />);
  await openSupportSheet();
  expect(screen.getByTestId("lesson-support-notice", Q)).toBeTruthy();
  expect(screen.getByTestId("support-item-hint", Q).props.accessibilityState).toEqual({
    disabled: true,
    busy: true,
  });
  expect(screen.getByTestId("support-item-show_differently", Q).props.accessibilityState).toEqual({
    disabled: true,
    busy: true,
  });
  fireEvent.press(screen.getByTestId("support-item-hint", Q));
  fireEvent.press(screen.getByTestId("support-item-show_differently", Q));
  expect(mockView.stuck).not.toHaveBeenCalled();
  expect(mockView.anotherWay).not.toHaveBeenCalled();
});

test("support notice is shown in FeedbackBanner when the sheet is closed", async () => {
  mockView = viewAt({ supportNotice: { control: "hint", kind: "offline" } });
  render(<TutorStage />);
  await waitFor(() => expect(screen.getByTestId("lesson-support-notice", Q)).toBeTruthy(), WAIT);
});

test("bridge work and the first return-to-target step carry learner-safe framing", () => {
  mockView = viewAt({
    step: { ...STEP, objectiveRole: "bridge" },
    lessonGoal: { goal: "Compare fractions", warmUp: null, role: "bridge", supports: [] },
  });
  const first = render(<TutorStage />);
  expect(screen.getByTestId("lesson-bridge-return", Q)).toBeTruthy();
  expect(screen.getByText("Let's build one idea that will help with this.", Q)).toBeTruthy();
  expect(screen.getByText("Then back to: Compare fractions", Q)).toBeTruthy();
  first.unmount();

  const target = { ...STEP, id: "target-step", objectiveRole: "target" };
  mockView = viewAt({
    step: target,
    stepIndex: 3,
    lesson: {
      ...LESSON,
      steps: [...LESSON.steps.slice(0, 2), { ...STEP, objectiveRole: "bridge" }, target, LESSON.steps[3]],
    },
    lessonGoal: { goal: "Compare fractions", warmUp: null, role: "target", supports: [] },
  });
  render(<TutorStage />);
  expect(screen.getByTestId("lesson-bridge-return", Q)).toBeTruthy();
  expect(screen.getByText("Back to: Compare fractions", Q)).toBeTruthy();
});

test.each([
  ["assignment_not_found", "This lesson isn't ready for you yet. Ask your teacher or grown-up to check it.", "Go back"],
  ["objective_unconfirmed", "This lesson isn't ready for you yet. Ask your teacher or grown-up to check it.", "Go back"],
  ["not_in_cohort", "This lesson isn't ready for you yet. Ask your teacher or grown-up to check it.", "Go back"],
  ["holiday_item_not_found", "This plan activity isn't available right now.", "Go back"],
  ["holiday_plan_not_active", "This plan activity isn't available right now.", "Go back"],
  ["lesson_generation_unavailable", "We couldn't get this lesson ready. Your work is saved. Please try again soon.", "Try again"],
  ["content_quarantined", "This activity is being updated. Please pick another one.", "Go back"],
] as const)("renders localized prepare recovery for %s", (code, message, action) => {
  mockView = viewAt({ status: "error", errorCode: code as never });
  const result = render(<TutorStage />);
  expect(screen.getByText(message)).toBeTruthy();
  expect(screen.getByText(action)).toBeTruthy();
  expect(prepareResolverErrorAction(code)).toBe(code === "lesson_generation_unavailable" ? "retry" : "back");
  result.unmount();
});

test("a lesson the server will keep refusing offers Go back and ready tutors, never Try again or a template", () => {
  mockSetScreen.mockClear();
  mockNavigate.mockClear();
  const start = jest.fn();
  mockView = viewAt({
    status: "error",
    lesson: null,
    step: null,
    errorCode: "lesson_generation_unavailable" as never,
    prepareRefusal: {
      retryable: false,
      readyTutors: [{ tutorSlug: "sage", subject: "Reading", nextLessonTitle: "Main idea" }],
    },
    start,
  } as never);
  const result = render(<TutorStage />);
  expect(screen.getByTestId("lesson-prepare-refusal")).toBeTruthy();
  expect(screen.getByText("This lesson isn't ready yet. Your work is saved. Pick something else for now.")).toBeTruthy();
  expect(screen.getByText("You can start one of these now")).toBeTruthy();
  expect(screen.queryByText("Try again")).toBeNull();
  expect(screen.queryByTestId("lesson-root-welcome")).toBeNull();
  expect(screen.queryByTestId("lesson-next")).toBeNull();

  fireEvent.press(screen.getByTestId("lesson-ready-tutor-sage"));
  expect(mockNavigate).toHaveBeenCalledWith(
    "stage",
    expect.objectContaining({ stageTutor: "sage" }),
  );

  fireEvent.press(screen.getByText("Go back"));
  expect(mockSetScreen).toHaveBeenCalledWith("home");
  expect(start).not.toHaveBeenCalled();
  result.unmount();
});

test("a refusal the server calls retryable keeps Try again and never renders a template", () => {
  const start = jest.fn();
  mockView = viewAt({
    status: "error",
    lesson: null,
    step: null,
    errorCode: "lesson_generation_unavailable" as never,
    prepareRefusal: { retryable: true, readyTutors: [] },
    start,
  } as never);
  const result = render(<TutorStage />);
  expect(screen.getByTestId("lesson-prepare-refusal")).toBeTruthy();
  expect(screen.getByText("We couldn't get this lesson ready. Your work is saved. Please try again soon.")).toBeTruthy();
  expect(screen.queryByText("Go back")).toBeNull();
  expect(screen.queryByTestId("lesson-root-welcome")).toBeNull();
  expect(screen.queryByTestId("lesson-next")).toBeNull();

  fireEvent.press(screen.getByText("Try again"));
  expect(start).toHaveBeenCalledTimes(1);
  result.unmount();
});

test.each([
  ["iep_goal_not_found_or_inactive", "tutor-error-iep-goal-inactive", "Go back"],
  ["iep_goal_removed_by_amendment", "tutor-error-iep-goal-removed", "Go back"],
  ["no_iep_version_in_force", "tutor-error-no-iep-in-force", "Go back"],
  ["profile_temporarily_unavailable", "tutor-error-profile-unavailable", "Try again"],
] as const)("renders learner-safe copy for %s without exposing diagnosis, IEP text, or ability level", (code, testId, action) => {
  mockView = viewAt({ status: "error", errorCode: code as never });
  const result = render(<TutorStage />);
  const gate = screen.getByTestId(testId);
  expect(gate).toBeTruthy();
  expect(screen.getByText(action)).toBeTruthy();
  expect(gate).not.toHaveTextContent(/\b(IEP|diagnosis|disability|amendment|grade level|ability level)\b/i);
  result.unmount();
});

test("save and exit only sends one request when pressed repeatedly", async () => {
  mockView = viewAt({ exitAndSave: jest.fn(() => new Promise(() => {})) });
  render(<TutorStage />);
  await openSupportSheet();
  const saveExit = screen.getByTestId("support-item-save_exit", Q);
  fireEvent.press(saveExit);
  fireEvent.press(saveExit);
  expect(mockView.exitAndSave).toHaveBeenCalledTimes(1);
});

test.each(["uncertain", "refused", "rejected"])("save %s stays in the lesson and can be retried", async (outcome) => {
  const save = jest.fn()
    .mockImplementationOnce(() => outcome === "rejected" ? Promise.reject(new Error("network")) : Promise.resolve({ state: outcome }))
    .mockResolvedValueOnce({ state: "confirmed" });
  mockView = viewAt({ onBreak: true, breakSync: "queued", exitAndSave: save });
  render(<TutorStage />);
  expect(screen.getByText("You can return at step 3 of 4.", Q)).toBeTruthy();
  expect(screen.getByText(msg("redteamD03.break.queued"), Q)).toBeTruthy();
  fireEvent.press(screen.getByText("End lesson & save", Q));
  await waitFor(() => expect(screen.getByTestId("lesson-save-unconfirmed", Q)).toBeTruthy(), WAIT);
  expect(screen.getByTestId("lesson-save-unconfirmed", Q).props.accessibilityLiveRegion).toBe("polite");
  expect(mockFocusExit).not.toHaveBeenCalled();
  expect(mockSetScreen).not.toHaveBeenCalled();
  fireEvent.press(screen.getByText("End lesson & save", Q));
  await waitFor(() => expect(mockSetScreen).toHaveBeenCalledWith("home"), WAIT);
  expect(mockFocusExit).toHaveBeenCalledTimes(1);
  expect(save).toHaveBeenCalledTimes(2);
});

test("pre-symbolic break passes return point and sync state and displays save errors", async () => {
  mockLearner = learnerAt(5);
  await renderSettled({ onBreak: true, breakSync: "failed", exitAndSave: jest.fn().mockResolvedValue({ state: "uncertain" }) });
  expect(screen.getByText("You can return at step 3 of 4.", Q)).toBeTruthy();
  expect(screen.getByText(msg("redteamD03.break.failed"), Q)).toBeTruthy();
  fireEvent.press(screen.getByText("End lesson & save", Q));
  await waitFor(() => expect(screen.getByTestId("lesson-save-unconfirmed", Q)).toBeTruthy(), WAIT);
  expect(mockFocusExit).not.toHaveBeenCalled();
  expect(mockSetScreen).not.toHaveBeenCalled();
});

test("support sheet keeps its header fixed, scrolls every item, and leaves the phone footer mounted", async () => {
  render(<TutorStage />);
  await openSupportSheet();

  const sheet = screen.getByTestId("lesson-support-sheet", Q);
  const sheetStyle = StyleSheet.flatten(sheet.props.style);
  expect(typeof sheetStyle.maxHeight).toBe("number");
  expect(sheetStyle.maxHeight).toBeLessThan(mockWindow.height);

  const body = screen.getByTestId("lesson-support-sheet-body", Q);
  expect(screen.getByTestId("lesson-support-close", Q)).toBeTruthy();
  expect(within(body).queryByTestId("lesson-support-close", Q)).toBeNull();
  for (const item of [
    "support-item-read_aloud",
    "support-item-show_differently",
    "support-item-hint",
    "support-item-scratchpad",
    "support-item-ask_tutor",
    "support-item-break",
    "support-item-repeat",
    "support-item-aac_input",
    "support-item-save_exit",
    "support-item-emergency_help",
  ]) {
    expect(within(body).getByTestId(item, Q)).toBeTruthy();
  }
  expect(screen.getByTestId("lesson-support-fab-slot", Q)).toBeTruthy();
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
  // Verbatim pin of learner.lesson.feedbackRetryTitle (em-dash-swept copy).
  expect(screen.getByText("Good thinking, not there yet", Q)).toBeTruthy();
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
  const view = await renderSettled();
  mockView = view;
  await waitFor(() => expect(screen.getByTestId("lesson-presym-root", Q)).toBeTruthy(), WAIT);
  // The whole shell is replaced: no chip, no roadmap, no Support control.
  expect(screen.queryByTestId("lesson-session-chip", Q)).toBeNull();
  expect(screen.queryByTestId("lesson-roadmap-top", Q)).toBeNull();
  expect(screen.queryByTestId("lesson-support-open", Q)).toBeNull();

  // Tap → the LOCALIZED tile word (learner.lesson.presym.tiles.nova, the
  // deliberate D9 change: the word used to be hardcoded English) speaks
  // through the shell's real speech seam AND lands in the durable session
  // event log. The rendered word and the spoken word are ONE string.
  const tileWord = msg("learner.lesson.presym.tiles.nova");
  fireEvent.press(screen.getByTestId("presym-tile", Q));
  expect(mockView.readAloud).toHaveBeenCalledWith(tileWord);
  expect(mockView.stageEvent).toHaveBeenCalledWith(
    "presym_cause_effect",
    expect.objectContaining({ presym: true, word: tileWord, taps: 1 }),
  );

  // Help is a real support: logged + spoken, never a dead control.
  fireEvent.press(screen.getByTestId("presym-help", Q));
  expect(mockView.stageEvent).toHaveBeenCalledWith("stage_help_request", { presym: true });

  // Break runs the real break flow.
  fireEvent.press(screen.getByTestId("presym-break", Q));
  expect(mockView.startBreak).toHaveBeenCalledTimes(1);
});

// ---------------------------------------------------------------------------
// D1: response methods, scratchpad, repeat, emergency, honest language state
// ---------------------------------------------------------------------------

async function openSupportSheet() {
  await waitFor(() => expect(screen.getByTestId("lesson-support-open", Q)).toBeTruthy(), WAIT);
  fireEvent.press(screen.getByTestId("lesson-support-open", Q));
  await waitFor(() => expect(screen.getByTestId("lesson-support-sheet", Q)).toBeTruthy(), WAIT);
}

test("AAC & input opens the response-method sheet IN the lesson, on the current method", async () => {
  mockView = viewAt({ responseMethod: "aac" });
  render(<TutorStage />);
  await openSupportSheet();
  fireEvent.press(screen.getByTestId("support-item-aac_input", Q));
  // The sheet opens over the step: the learner never leaves the lesson (the
  // old row deep-linked to the Settings screen).
  await waitFor(() => expect(screen.getByTestId("lesson-method-sheet", Q)).toBeTruthy(), WAIT);
  expect(mockSetScreen).not.toHaveBeenCalled();
  // Prepare echoed the method on resume, the sheet opens with it selected.
  expect(screen.getByTestId("method-item-aac", Q).props.accessibilityState).toMatchObject({ selected: true });
  // Choosing applies for the session through the shared hook. The SERVER
  // logs the response_method_changed shell event itself; the hook owns the
  // write, so this screen never double-logs it.
  fireEvent.press(screen.getByTestId("method-item-switch", Q));
  expect(mockView.setResponseMethod).toHaveBeenCalledWith("switch");
});

test("representation offers drive step controls and compatible response methods", async () => {
  const request = jest.fn();
  mockView = viewAt({ requestRepresentation: request, retryRepresentation: jest.fn(), representations: { status: "idle", offers: { profile: { status: "current" }, offers: [{ kind: "plain_example", available: true }], responseMethods: [{ method: "tap", compatible: true }, { method: "voice", compatible: false }] } } });
  render(<TutorStage />);
  await act(async () => {});
  await act(async () => { fireEvent.press(screen.getByRole("button", { name: "Unthemed example" })); });
  expect(request).toHaveBeenCalledWith("plain_example");
  await openSupportSheet();
  await act(async () => { fireEvent.press(screen.getByTestId("support-item-aac_input", Q)); });
  expect(screen.getByTestId("method-item-tap", Q)).toBeTruthy();
  expect(screen.queryByTestId("method-item-voice", Q)).toBeNull();
  expect(screen.queryByTestId("method-item-aac", Q)).toBeNull();
  mockView = viewAt({ sessionId: "sess-2", representations: { status: "idle", offers: null } });
  screen.rerender(<TutorStage />);
  expect(screen.queryByRole("button", { name: "Unthemed example" })).toBeNull();
  expect(screen.getByTestId("method-item-voice", Q)).toBeTruthy();
});

test("scratchpad is a REAL in-lesson surface: opens the on-device pad keyed by this session", async () => {
  render(<TutorStage />);
  await openSupportSheet();
  fireEvent.press(screen.getByTestId("support-item-scratchpad", Q));
  await waitFor(() => expect(screen.getByTestId("homework-scratchpad", Q)).toBeTruthy(), WAIT);
  expect(mockSetScreen).not.toHaveBeenCalled();
});

test("repeat replays THIS step through the accommodation-aware speak seam", async () => {
  render(<TutorStage />);
  await openSupportSheet();
  fireEvent.press(screen.getByTestId("support-item-repeat", Q));
  // Prompt only (no separate readAloud script on the fixture): one utterance,
  // exactly what is on screen, nothing added.
  expect(mockView.readAloud).toHaveBeenCalledWith("Which fraction is bigger?", { scope: "stimulus" });
});

test("emergency help: never gated, durable shell event + straight to the Calm Space", async () => {
  render(<TutorStage />);
  await openSupportSheet();
  fireEvent.press(screen.getByTestId("support-item-emergency_help", Q));
  // The shell event rides the durable send seam with a retry-safe id…
  expect(sendLessonShellEventDurable).toHaveBeenCalledWith(
    "sess-1",
    expect.objectContaining({ eventType: "emergency_assist_used", clientEventId: expect.any(String) }),
  );
  // …and the learner lands on the regulation surface, which works offline,
  // told it came from a lesson so it can offer the way back (RT-54).
  expect(mockNavigate).toHaveBeenCalledWith("calm", expect.objectContaining({
    intent: expect.objectContaining({ screen: "calm", query: { from: "lesson" } }),
  }));
});

test("honest language state: the fallback line renders ONLY from a real server-reported fallback", async () => {
  // fallbackApplied true → the line renders, naming the learner's language.
  mockView = viewAt({
    languageState: { requestedLocale: "es", servedLocale: "en", fallbackApplied: true },
  });
  render(<TutorStage />);
  await waitFor(() => expect(screen.getByTestId("lesson-language-fallback", Q)).toBeTruthy(), WAIT);

  // A serve that matched what was asked for says nothing at all.
  screen.unmount();
  mockView = viewAt({
    languageState: { requestedLocale: "en", servedLocale: "en", fallbackApplied: false },
  });
  render(<TutorStage />);
  await waitFor(() => expect(screen.getByTestId("lesson-session-chip", Q)).toBeTruthy(), WAIT);
  expect(screen.queryByTestId("lesson-language-fallback", Q)).toBeNull();

  // No languageState = the server said nothing about language, so neither
  // does the shell (absent server field, absent UI).
  screen.unmount();
  mockView = viewAt({ languageState: null });
  render(<TutorStage />);
  await waitFor(() => expect(screen.getByTestId("lesson-session-chip", Q)).toBeTruthy(), WAIT);
  expect(screen.queryByTestId("lesson-language-fallback", Q)).toBeNull();
});

test("E2E-13: a Sage lesson tells a Spanish reader, in Spanish, that it is taught in English by design", async () => {
  mockView = viewAt({
    tutor: { ...TUTOR, slug: "sage", name: "Sage", subject: "Reading & Writing" },
    languageState: { requestedLocale: "es", servedLocale: "en", fallbackApplied: true },
  });
  render(
    <LocaleProvider initialLocale="es">
      <TutorStage />
    </LocaleProvider>,
  );
  await waitFor(() => expect(screen.getByTestId("lesson-literacy-language", Q)).toBeTruthy(), WAIT);
  expect(screen.getByText(
    "Las lecciones de lectura, escritura y habla se imparten en inglés. Los menús y los botones siguen en Español.",
    Q,
  )).toBeTruthy();
  // The policy, not a temporary fallback: the "right now" line is not shown.
  expect(screen.queryByTestId("lesson-language-fallback", Q)).toBeNull();
});

test("E2E-13: an English reader in a Sage lesson, and a math lesson in Spanish, get no literacy statement", async () => {
  mockView = viewAt({
    tutor: { ...TUTOR, slug: "sage", name: "Sage", subject: "Reading & Writing" },
    languageState: { requestedLocale: "en", servedLocale: "en", fallbackApplied: false },
  });
  render(<TutorStage />);
  await waitFor(() => expect(screen.getByTestId("lesson-session-chip", Q)).toBeTruthy(), WAIT);
  expect(screen.queryByTestId("lesson-literacy-language", Q)).toBeNull();

  screen.unmount();
  mockView = viewAt({ languageState: { requestedLocale: "es", servedLocale: "en", fallbackApplied: true } });
  render(
    <LocaleProvider initialLocale="es">
      <TutorStage />
    </LocaleProvider>,
  );
  await waitFor(() => expect(screen.getByTestId("lesson-language-fallback", Q)).toBeTruthy(), WAIT);
  expect(screen.queryByTestId("lesson-literacy-language", Q)).toBeNull();
});

test("a failed save/answer surfaces as the shared session.error.* code line, never transport prose", async () => {
  mockView = viewAt({ errorCode: "answer" });
  render(<TutorStage />);
  await waitFor(() => expect(screen.getByTestId("lesson-session-error", Q)).toBeTruthy(), WAIT);
  expect(screen.getByText(msg("learner.lesson.session.error.answer"), Q)).toBeTruthy();
});

test("C03: on a native scene renderer the answer-failure line stays off (the renderer owns 'not checked yet'); the band fallback keeps it", async () => {
  // Rhythm pads: RhythmPadsNative renders the sent-but-unverified state
  // itself ("Not checked yet … Send it again"), so the shell must not add a
  // second, contradicting line for the same tap.
  const PADS_STEP = {
    id: "st-9", kind: "pads", stage: "practice",
    prompt: "Echo the beat",
    hints: [],
    scene: {
      sceneId: "cadence-echo-test", tutor: "cadence", band: "k5", theme: "cadence-world", skill: "Rhythm",
      primitive: "pads", prompt: "Listen, then play it back.",
      answer: { kind: "echo", pattern: [0, 1] },
      scaffolds: [],
    },
  };
  mockView = viewAt({ step: PADS_STEP, errorCode: "answer" });
  render(<TutorStage />);
  await waitFor(() => expect(screen.getByText("Listen, then play it back.", Q)).toBeTruthy(), WAIT);
  expect(screen.queryByTestId("lesson-session-error", Q)).toBeNull();
  expect(screen.queryByText(msg("learner.lesson.session.error.answer"), Q)).toBeNull();
  // A lost SAVE is not the renderer's to report: the line stays.
  mockView = viewAt({ step: PADS_STEP, errorCode: "save" });
  screen.rerender(<TutorStage />);
  expect(screen.getByTestId("lesson-session-error", Q)).toBeTruthy();

  // The band fallback card (no native interface yet) has no awaiting
  // state, so a failed answer there still surfaces through the shell.
  const BAND_STEP = {
    id: "st-10", kind: "manipulate", stage: "practice",
    prompt: "Balance the scale",
    hints: [],
    scene: { primitive: "balance", prompt: "Balance it", bandActivity: { kind: "balance" }, answer: { kind: "values" } },
  };
  mockView = viewAt({ step: BAND_STEP, errorCode: "answer" });
  screen.rerender(<TutorStage />);
  expect(screen.getByTestId("lesson-session-error", Q)).toBeTruthy();
});

// ---------------------------------------------------------------------------
// A06: the lesson a learner client receives carries NO answer key. Verdict
// styling follows the PHASE the server set plus the learner's own pick, the
// solve-together highlight follows the SERVER's reveal alone, and the scene
// fallback never submits a key. Every fixture below is the PROJECTED step,
// exactly as the wire delivers it (no `correct`, no `answer`).
// ---------------------------------------------------------------------------

const PROJECTED_MCQ = {
  id: "st-3", kind: "mcq", stage: "practice",
  prompt: "Which fraction is bigger?",
  hints: ["Read it again.", "What do we know?", "Look closer."],
  choices: [{ t: "3/4 is bigger" }, { t: "2/3 is bigger" }, { t: "They are equal" }],
};

const GREEN = { borderColor: C.green };
const AMBER = { borderColor: C.amber };
const DIM = { opacity: 0.55 };

/** What the shell actually submitted, [response, inputMode] per call (the
 *  StepActivity wrapper forwards the optional opts slot as a third arg). */
const submitted = (fn: unknown) => (fn as jest.Mock).mock.calls.map((call) => call.slice(0, 2));

test("A06 choices: right and wrong styling follow the phase + the pick; no id names the right answer", async () => {
  const idle = viewAt({ step: PROJECTED_MCQ });
  mockView = idle;
  render(<TutorStage />);
  await waitFor(() => expect(screen.getByTestId("lesson-choice-0", Q)).toBeTruthy(), WAIT);
  expect(screen.queryByTestId("lesson-choice-correct", Q)).toBeNull();
  expect(screen.getAllByTestId(/^lesson-choice-/, Q)).toHaveLength(3);

  // The learner picks; the client submits the INDEX and nothing else.
  fireEvent.press(screen.getByTestId("lesson-choice-0", Q));
  expect(submitted(idle.answer)).toEqual([[{ choiceIndex: 0 }, "tap"]]);

  // The SERVER says right: only the pick turns green (same mounted step).
  mockView = viewAt({ step: PROJECTED_MCQ, phase: "right", awaitingNext: true, feedback: "You compared the shading." });
  screen.rerender(<TutorStage />);
  expect(screen.getByTestId("lesson-choice-0", Q)).toHaveStyle(GREEN);
  expect(screen.getByTestId("lesson-choice-1", Q)).not.toHaveStyle(GREEN);
  expect(screen.getByTestId("lesson-choice-2", Q)).not.toHaveStyle(GREEN);
  expect(screen.getByTestId("feedback-ok", Q)).toBeTruthy();
  expect(screen.getByTestId("lesson-next", Q)).toBeTruthy();

  // The SERVER says not yet: the pick turns amber, nothing turns green, the
  // retry card shows and there is NO advance control (the flows branch on
  // exactly this pair).
  mockView = viewAt({ step: PROJECTED_MCQ, phase: "wrong", awaitingNext: false, feedback: "Look at the bars again." });
  screen.rerender(<TutorStage />);
  expect(screen.getByTestId("lesson-choice-0", Q)).toHaveStyle(AMBER);
  for (const id of ["lesson-choice-0", "lesson-choice-1", "lesson-choice-2"]) {
    expect(screen.getByTestId(id, Q)).not.toHaveStyle(GREEN);
    expect(screen.getByTestId(id, Q)).not.toHaveStyle(DIM);
  }
  expect(screen.getByTestId("feedback-retry", Q)).toBeTruthy();
  expect(screen.queryByTestId("lesson-next", Q)).toBeNull();
});

test("A06 solve-together: exactly reveal.choiceIndexes highlight, the rest dim; no reveal means nothing", async () => {
  mockView = viewAt({
    step: PROJECTED_MCQ,
    phase: "support",
    awaitingNext: true,
    feedback: "Let's do it together.",
    reveal: { choiceIndexes: [1] },
  });
  render(<TutorStage />);
  await waitFor(() => expect(screen.getByTestId("feedback-support", Q)).toBeTruthy(), WAIT);
  expect(screen.getByTestId("lesson-choice-1", Q)).toHaveStyle(GREEN);
  expect(screen.getByTestId("lesson-choice-1", Q)).not.toHaveStyle(DIM);
  expect(screen.getByTestId("lesson-choice-0", Q)).toHaveStyle(DIM);
  expect(screen.getByTestId("lesson-choice-2", Q)).toHaveStyle(DIM);
  expect(screen.getByTestId("lesson-choice-0", Q)).not.toHaveStyle(GREEN);
  expect(screen.getByTestId("lesson-choice-2", Q)).not.toHaveStyle(GREEN);
  // Solve-together offers the advance control (the flows advance on it).
  expect(screen.getByTestId("lesson-next", Q)).toBeTruthy();

  // A support verdict that revealed nothing (older server, unscored exit):
  // nothing highlights, nothing dims, and nothing is invented client-side.
  screen.unmount();
  mockView = viewAt({ step: PROJECTED_MCQ, phase: "support", awaitingNext: true, feedback: "Together.", reveal: null });
  render(<TutorStage />);
  await waitFor(() => expect(screen.getByTestId("feedback-support", Q)).toBeTruthy(), WAIT);
  for (const id of ["lesson-choice-0", "lesson-choice-1", "lesson-choice-2"]) {
    expect(screen.getByTestId(id, Q)).not.toHaveStyle(GREEN);
    expect(screen.getByTestId(id, Q)).not.toHaveStyle(DIM);
  }
});

test("A06 order: the right order lists reveal.order on solve-together, and nothing without it", async () => {
  const PROJECTED_ORDER = {
    id: "st-5", kind: "order", stage: "practice",
    prompt: "Put the steps in order",
    hints: ["Start with what happens first."],
    items: [{ t: "Mix" }, { t: "Bake" }, { t: "Measure" }],
  };
  mockView = viewAt({ step: PROJECTED_ORDER, stepIndex: 2, phase: "support", awaitingNext: true, feedback: "Together.", reveal: { order: [2, 0, 1] } });
  render(<TutorStage />);
  await waitFor(() => expect(screen.getByTestId("lesson-order-reveal", Q)).toBeTruthy(), WAIT);
  expect(screen.getByTestId("lesson-order-reveal", Q)).toHaveTextContent(`${msg("learner.lesson.orderReveal")}: Measure → Mix → Bake`);

  screen.unmount();
  mockView = viewAt({ step: PROJECTED_ORDER, stepIndex: 2, phase: "support", awaitingNext: true, feedback: "Together.", reveal: null });
  render(<TutorStage />);
  await waitFor(() => expect(screen.getByTestId("feedback-support", Q)).toBeTruthy(), WAIT);
  expect(screen.queryByTestId("lesson-order-reveal", Q)).toBeNull();
});

test("A06 scene fallback (values): never submits a scored answer; Save & exit is the one action", async () => {
  // A band interface whose manipulation needs the full Stage. The fixture
  // deliberately carries a rule the wire never does (C03 strips it), to
  // prove the fallback never reads it even if it were there.
  const BAND_STEP = {
    id: "st-7", kind: "manipulate", stage: "practice",
    prompt: "Balance the scale",
    hints: ["Try the other pan.", "Count the ones."],
    scene: {
      primitive: "evidence", prompt: "Balance it",
      bandActivity: { kind: "evidence" },
      answer: { kind: "values", expected: { x: 3 } },
    },
  };
  const idle = viewAt({ step: BAND_STEP });
  mockView = idle;
  render(<TutorStage />);
  await waitFor(() => expect(screen.getByTestId("lesson-scene-save-exit", Q)).toBeTruthy(), WAIT);
  expect(screen.getByText(msg("learner.lesson.sceneNeedsStage"), Q)).toBeTruthy();
  expect(screen.queryByTestId("lesson-scene-attest", Q)).toBeNull();
  fireEvent.press(screen.getByTestId("lesson-scene-save-exit", Q));
  await waitFor(() => expect(idle.exitAndSave).toHaveBeenCalledTimes(1), WAIT);
  expect(idle.answer).not.toHaveBeenCalled();
});

test("A06 scene fallback (choice): the highlighted option comes from the reveal, not from the scene's own rule", async () => {
  // The scene rule on the wire deliberately DISAGREES with the reveal: a
  // renderer that read the rule would light the wrong chip.
  const CHOICE_SCENE_STEP = {
    id: "st-8", kind: "manipulate", stage: "practice",
    prompt: "Which pan is heavier?",
    hints: ["Look at the ones."],
    scene: {
      primitive: "evidence", prompt: "Which is heavier?",
      bandActivity: { kind: "evidence" },
      answer: { kind: "choice", question: "Pick one", options: [3, 4], correct: 3 },
    },
  };
  mockView = viewAt({
    step: CHOICE_SCENE_STEP, phase: "support", awaitingNext: true, feedback: "Together.",
    reveal: { sceneResponse: { value: 4 } },
  });
  render(<TutorStage />);
  await waitFor(() => expect(screen.getByTestId("lesson-scene-choice-1", Q)).toBeTruthy(), WAIT);
  expect(screen.getByTestId("lesson-scene-choice-1", Q)).toHaveStyle(GREEN);
  expect(screen.getByTestId("lesson-scene-choice-0", Q)).toHaveStyle(DIM);
  expect(screen.getByTestId("lesson-scene-choice-0", Q)).not.toHaveStyle(GREEN);
});

/**
 * P04 — the completion card claims exactly what is true. Nightly
 * 35815707186 left learner-lesson-complete on lesson-root-error-recoverable
 * under copy that promised a device save nobody had made (the queueing
 * effect's SecureStore write threw), with no failure code in the tree.
 */
const COMPLETION_SYNC = {
  sessionId: "sess-1",
  code: "SVC_500",
  reason: "completion_not_saved",
  correlationId: "3f1c9a52-7d7e",
  sqlstate: "23514",
  retryable: true,
  attempts: 1,
  savedOnDevice: false,
  inFlight: false,
};

test("P04 completion retrying: honest copy, NO device claim, diagnostics stamped, retry wired", async () => {
  const view = viewAt({ status: "completeError", errorCode: "save", completionSync: { ...COMPLETION_SYNC, phase: "retrying" } });
  mockView = view;
  render(<TutorStage />);
  await waitFor(() => expect(screen.getByTestId("lesson-complete-sync-retrying", Q)).toBeTruthy(), WAIT);
  expect(screen.getByTestId("lesson-root-error-recoverable", Q)).toBeTruthy();
  expect(screen.getByText(msg("learner.lesson.completeRetryingBody"), Q)).toBeTruthy();
  // Nothing on the device was read back: no "saved on this device" anywhere.
  expect(screen.queryByText(msg("learner.lesson.completeQueuedBody"), Q)).toBeNull();
  expect(screen.queryByText(msg("learner.lesson.states.offlineSub"), Q)).toBeNull();
  // The first actual failure is named in the tree — code + correlation id only.
  expect(screen.getByTestId("lesson-complete-error-code-SVC_500", Q)).toBeTruthy();
  expect(screen.getByTestId("lesson-complete-error-ref-3f1c9a52-7d7e", Q)).toBeTruthy();
  // Never a celebration before the server's summary.
  expect(screen.queryByTestId("lesson-complete-done", Q)).toBeNull();
  fireEvent.press(screen.getByTestId("lesson-complete-retry", Q));
  expect(view.retryCompletion).toHaveBeenCalledTimes(1);
});

test("P04 completion retrying: the machine's own resend shows as in flight", async () => {
  mockView = viewAt({
    status: "completeError",
    errorCode: "save",
    completionSync: { ...COMPLETION_SYNC, phase: "retrying", attempts: 2, inFlight: true },
  });
  render(<TutorStage />);
  await waitFor(() => expect(screen.getByTestId("lesson-complete-retry-inflight", Q)).toBeTruthy(), WAIT);
});

test("P04 completion queued: the device claim appears ONLY from the read-back intent", async () => {
  mockView = viewAt({
    status: "completeError",
    errorCode: "save",
    completionSync: {
      ...COMPLETION_SYNC,
      phase: "queued",
      code: "NETWORK",
      reason: null,
      correlationId: null,
      sqlstate: null,
      savedOnDevice: true,
    },
  });
  render(<TutorStage />);
  await waitFor(() => expect(screen.getByTestId("lesson-complete-sync-queued", Q)).toBeTruthy(), WAIT);
  expect(screen.getByText(msg("learner.lesson.completeQueuedBody"), Q)).toBeTruthy();
  expect(screen.getByTestId("lesson-complete-error-code-NETWORK", Q)).toBeTruthy();
  expect(screen.queryByTestId(/^lesson-complete-error-ref-/, Q)).toBeNull();
  expect(screen.getByTestId("lesson-complete-retry", Q)).toBeTruthy();
});

test("P04 completion refused: no retry loop, one honest way back home", async () => {
  mockView = viewAt({
    status: "completeError",
    errorCode: "save",
    completionSync: { ...COMPLETION_SYNC, phase: "refused", code: "SVC_404", reason: null, sqlstate: null, retryable: false },
  });
  render(<TutorStage />);
  await waitFor(() => expect(screen.getByTestId("lesson-complete-sync-refused", Q)).toBeTruthy(), WAIT);
  expect(screen.getByText(msg("learner.lesson.completeRefusedBody"), Q)).toBeTruthy();
  expect(screen.queryByTestId("lesson-complete-retry", Q)).toBeNull();
  fireEvent.press(screen.getByTestId("lesson-complete-refused-home", Q));
  expect(mockSetScreen).toHaveBeenCalledWith("home");
});

test("P04 finish-armed marker: present only while the server-armed Next finishes the lesson", async () => {
  mockView = viewAt({ phase: "right", feedback: "You compared how much is filled.", awaitingNext: true, finishArmed: true });
  render(<TutorStage />);
  await waitFor(() => expect(screen.getByTestId("lesson-next", Q)).toBeTruthy(), WAIT);
  expect(screen.getByTestId("lesson-finish-armed", Q)).toBeTruthy();
  screen.unmount();
  mockView = viewAt({ phase: "right", feedback: "You compared how much is filled.", awaitingNext: true, finishArmed: false });
  render(<TutorStage />);
  await waitFor(() => expect(screen.getByTestId("lesson-next", Q)).toBeTruthy(), WAIT);
  expect(screen.queryByTestId("lesson-finish-armed", Q)).toBeNull();
});

test("P04 offline signal: an untried write-ahead intent or a server-answered failure is NOT 'No internet'", async () => {
  mockQueuedOps = [{ id: "lessonshell-complete:sess-1" }, { id: "mastery:o1", lastFailure: "server" }];
  render(<TutorStage />);
  await waitFor(() => expect(screen.getByText("✓ Saved", Q)).toBeTruthy(), WAIT);
  await act(async () => {});
  expect(screen.queryByText("📴 Offline", Q)).toBeNull();
  screen.unmount();
  // A delivery that died on the network IS the native offline signal.
  mockQueuedOps = [{ id: "lessonshell-complete:sess-1", lastFailure: "network" }];
  render(<TutorStage />);
  await waitFor(() => expect(screen.getByText("📴 Offline", Q)).toBeTruthy(), WAIT);
});

test("P04 durable intent wiring: owned by this learner + tutor + mode, read back before any device claim, found again after a kill", async () => {
  render(<TutorStage />);
  await waitFor(() => expect(screen.getByTestId("lesson-session-chip", Q)).toBeTruthy(), WAIT);
  const store = mockSessionOptions.completionIntentStore;
  const owner = { learnerId: "l-1", tutorSlug: "nova", mode: "lesson" };

  // Nothing read back → no device claim, whatever the enqueue said.
  expect(await store.record("sess-9")).toBe(false);
  expect(queueLessonShellCompletion).toHaveBeenLastCalledWith(outbox, "sess-9", owner);
  mockQueuedOps = [{ id: "lessonshell-complete:sess-9" }];
  expect(await store.record("sess-9")).toBe(true);

  await store.clear("sess-9");
  expect(outbox.remove).toHaveBeenCalledWith("lessonshell-complete:sess-9");

  expect(await store.pending()).toBe("sess-before-kill");
  expect(pendingLessonShellCompletion).toHaveBeenCalledWith(outbox, owner);

  // P04 review round: the learner's way out sets the intent ASIDE (it keeps
  // replaying), never drops it.
  await store.setAside("sess-9");
  expect(setAsideLessonShellCompletion).toHaveBeenCalledWith(outbox, "sess-9");
});

/**
 * P04 review round — a completion the server cannot land must never lock
 * the learner out: every non-refused phase offers "Try again" AND a way out
 * that sets the intent aside (background replay + the server's
 * unclaimed-completion sweeper finish it), and the server's stage is named
 * in the tree next to the code and correlation id.
 */
test("P04 completion retrying: the learner can leave — the intent is set aside, not dropped, and the stage is named", async () => {
  const view = viewAt({
    status: "completeError",
    errorCode: "save",
    completionSync: { ...COMPLETION_SYNC, phase: "retrying", sqlstate: "40001", stage: "policy_outcome" },
  });
  mockView = view;
  render(<TutorStage />);
  await waitFor(() => expect(screen.getByTestId("lesson-complete-sync-retrying", Q)).toBeTruthy(), WAIT);
  expect(screen.getByTestId("lesson-complete-error-stage-policy_outcome", Q)).toBeTruthy();
  expect(screen.queryByTestId("lesson-complete-error-sqlstate-40001", Q)).toBeNull(); // RT-55
  expect(screen.getByTestId("lesson-complete-retry", Q)).toBeTruthy();
  fireEvent.press(screen.getByTestId("lesson-complete-leave", Q));
  expect(view.setAsideCompletion).toHaveBeenCalledTimes(1);
  expect(mockSetScreen).toHaveBeenCalledWith("home");
  expect(view.retryCompletion).not.toHaveBeenCalled();
});

test("P04 completion deferred (server said resending cannot heal it): honest copy, no offline claim, a way out", async () => {
  const view = viewAt({
    status: "completeError",
    errorCode: "save",
    completionSync: {
      ...COMPLETION_SYNC,
      phase: "deferred",
      retryable: false,
      sqlstate: "23505",
      stage: "engagement",
      column: "shared",
      savedOnDevice: true,
    },
  });
  mockView = view;
  render(<TutorStage />);
  await waitFor(() => expect(screen.getByTestId("lesson-complete-sync-deferred", Q)).toBeTruthy(), WAIT);
  expect(screen.getByText(msg("learner.lesson.completeDeferredBody"), Q)).toBeTruthy();
  expect(screen.queryByText(msg("learner.lesson.completeQueuedBody"), Q)).toBeNull();
  expect(screen.queryByText(msg("learner.lesson.completeRefusedBody"), Q)).toBeNull();
  expect(screen.getByTestId("lesson-complete-error-stage-engagement", Q)).toBeTruthy();
  expect(screen.getByTestId("lesson-complete-error-code-SVC_500", Q)).toBeTruthy();
  expect(screen.queryByTestId("lesson-complete-error-sqlstate-23505", Q)).toBeNull(); // RT-55
  // RT-55: SQLSTATE and column never reach testIDs; phase, code, ref and stage do.
  expect(screen.queryByTestId("lesson-complete-error-column-shared", Q)).toBeNull();
  fireEvent.press(screen.getByTestId("lesson-complete-leave", Q));
  expect(view.setAsideCompletion).toHaveBeenCalledTimes(1);
  expect(mockSetScreen).toHaveBeenCalledWith("home");
});

test("P04 completion queued (offline): the way out is offered too", async () => {
  mockView = viewAt({
    status: "completeError",
    errorCode: "save",
    completionSync: { ...COMPLETION_SYNC, phase: "queued", code: "NETWORK", savedOnDevice: true },
  });
  render(<TutorStage />);
  await waitFor(() => expect(screen.getByTestId("lesson-complete-sync-queued", Q)).toBeTruthy(), WAIT);
  expect(screen.getByTestId("lesson-complete-leave", Q)).toBeTruthy();
});

test("RT-30: the learner-safe session card is translated (es), never the English literal", () => {
  mockView = viewAt({ status: "error", errorCode: "profile_temporarily_unavailable" as never });
  const result = render(<LocaleProvider initialLocale="es"><TutorStage /></LocaleProvider>);
  const gate = screen.getByTestId("tutor-error-profile-unavailable");
  expect(gate).toHaveTextContent(/Una pausa rápida/);
  expect(gate).not.toHaveTextContent(/Taking a quick pause|Your place is saved/);
  result.unmount();
});
