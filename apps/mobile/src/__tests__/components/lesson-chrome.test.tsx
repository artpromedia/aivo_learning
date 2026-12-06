import * as React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react-native";

/**
 * W2 lesson chrome + redesign D1 (boards 2b/2c), mirroring web's
 * SupportTray/ResponseMethodSwitcher semantics on the SAME shared
 * presentation contract:
 *
 *   1. The consolidated Support sheet is a native Modal whose window occludes
 *      the app-root scan bar, it must host its OWN Move/Select bar so a
 *      switch user can operate it (SwitchScan hoist pattern, spec §10). Same
 *      for the response-method sheet and the phone chat sheet.
 *   2. RULE 6: the sheet carries the supports in the D1 fixed order and never
 *      filters ANY of them, in ANY mode. The shared contract's
 *      supportRepresentation record changes only how each item is DRAWN
 *      (full = emoji+label+sub · compact = emoji+label · iconic = bigger
 *      icon, label STILL rendered). Labels are always the whole localized
 *      string, the old first-word compaction broke CJK and is gone.
 *   3. The pinned emergency-help row exists in every mode, same words, never
 *      gated; "repeat" replays this step through the real speak seam.
 *   4. The hint entry drives the REAL server ladder seam (onHint), and the
 *      ladder's final rung reviews the attempt with the tutor (onAskTutor), 
 *      never an answer.
 *   5. The response-method sheet (board 2c) lists all eight methods, opens on
 *      the current one, and reports an unsaved choice honestly.
 *   6. The phone top-bar roadmap renders all six stages with state-bearing
 *      accessibility labels and names the current stage.
 */

// Learner profile: scanning ON so SwitchScanProvider arms the scan cycle
// (the same enable path the device preference drives in production).
jest.mock("@mobile/learnerProfile", () => ({
  useLearnerProfile: () => ({
    scanning: true,
    audioFirst: false,
    scanDelayMs: 60_000, // effectively frozen, assertions never race the timer
  }),
}));
jest.mock("@mobile/speak", () => ({ speak: jest.fn(), stopSpeaking: jest.fn() }));
// LessonChat's transport, never called here (no send in these tests).
const mockTutorTurn = jest.fn();
jest.mock("@mobile/shared", () => ({ api: { tutorTurn: (...args: unknown[]) => mockTutorTurn(...args) } }));

import type { TutorShellIdentity } from "@aivo/lesson-shell";
import en from "@messages/en.json";
import { lessonShellPresentation, type LearnerPresentationMode } from "@/components/home/contract";
import {
  _resetLearnerAnalytics,
  configureLearnerAnalytics,
  learnerAnalyticsQueueSnapshot,
} from "@/lib/learner-analytics";
import { SwitchScanProvider } from "@mobile/components/SwitchScan";
import { ResponseMethodSheet, StageRoadmap, SupportSheet } from "@mobile/components/lessonShellW2";
import { LessonChat } from "@mobile/components/LessonChat";

/**
 * The exact string the mobile i18n shim renders for a key: the EN catalog
 * value, or the namespaced key itself while a new key awaits the central
 * fragment merge. Assertions written through this helper hold in BOTH
 * states, and tighten to real copy automatically once the merge lands.
 */
function msg(path: string): string {
  let cur: unknown = en;
  for (const part of path.split(".")) {
    cur = cur && typeof cur === "object" ? (cur as Record<string, unknown>)[part] : undefined;
  }
  return typeof cur === "string" ? cur : path;
}

const tutor: TutorShellIdentity = {
  slug: "nova" as never,
  name: "Nova",
  emoji: "🔢",
  subject: "Math",
  color: "#7C3AED",
  tint: "#F5F3FF",
  border: "#DDD6FE",
  promise: "We figure it out together",
  shell: "default",
};

const noop = () => {};

const SHEET_ORDER = [
  "read_aloud",
  "show_differently",
  "hint",
  "scratchpad",
  "ask_tutor",
  "break",
  "repeat",
  "aac_input",
  "save_exit",
] as const;

function renderSheet(overrides: Partial<React.ComponentProps<typeof SupportSheet>> = {}) {
  const handlers = {
    onClose: jest.fn(),
    onReadAloud: jest.fn(),
    onAnotherWay: jest.fn(),
    onHint: jest.fn(),
    onScratchpad: jest.fn(),
    onAskTutor: jest.fn(),
    onBreak: jest.fn(),
    onRepeat: jest.fn(),
    onAacInput: jest.fn(),
    onSaveExit: jest.fn(),
    onEmergencyAssist: jest.fn(),
  };
  render(
    <SwitchScanProvider>
      <SupportSheet
        tutor={tutor}
        presentation={lessonShellPresentation("standard", "g35", { narrow: true, sideNavCapable: false })}
        revealedHints={[]}
        hintsTotal={3}
        {...handlers}
        {...overrides}
      />
    </SwitchScanProvider>,
  );
  return handlers;
}

const Q = { includeHiddenElements: true } as const;

const sheetIds = () =>
  screen
    .getAllByTestId(/^support-item-/, Q)
    .map((node) => node.props.testID.replace("support-item-", ""));

test("the Support sheet hosts its own ScanControlBar (Move/Select operable in the Modal)", () => {
  renderSheet();
  // The sheet is a Modal from the first frame, so BOTH bars are in the tree:
  // the root one and the in-modal hoist, all driving the one shared cycle.
  expect(screen.getAllByText(/Scanning ·/)).toHaveLength(2);
  expect(screen.getAllByLabelText("Select highlighted").length).toBe(2);
});

test("Standard profile: the D1 supports in fixed order, full labels + subs, plus the pinned emergency row", () => {
  const handlers = renderSheet();
  expect(sheetIds()).toEqual([...SHEET_ORDER, "emergency_help"]);
  // Full representation renders label AND sub-line.
  expect(screen.getByText("Show me differently", Q)).toBeTruthy();
  expect(screen.getByText("New way to see it", Q)).toBeTruthy();
  expect(screen.getByText("Ask Nova", Q)).toBeTruthy();
  expect(screen.getByText("Scratchpad", Q)).toBeTruthy();
  expect(screen.getByText(msg("learner.lesson.support.repeat"), Q)).toBeTruthy();
  // The pinned emergency row: never gated, its own approved words.
  expect(screen.getByText(msg("learner.focus.emergency"), Q)).toBeTruthy();
  // Each item routes to its real handler.
  fireEvent.press(screen.getByTestId("support-item-read_aloud", Q));
  expect(handlers.onReadAloud).toHaveBeenCalledTimes(1);
  fireEvent.press(screen.getByTestId("support-item-scratchpad", Q));
  expect(handlers.onScratchpad).toHaveBeenCalledTimes(1);
  fireEvent.press(screen.getByTestId("support-item-repeat", Q));
  expect(handlers.onRepeat).toHaveBeenCalledTimes(1);
  fireEvent.press(screen.getByTestId("support-item-save_exit", Q));
  expect(handlers.onSaveExit).toHaveBeenCalledTimes(1);
  fireEvent.press(screen.getByTestId("support-item-emergency_help", Q));
  expect(handlers.onEmergencyAssist).toHaveBeenCalledTimes(1);
});

test("rule 6 across EVERY mode: every item present with its representation, nothing ever missing", () => {
  // The representation ladder: full modes keep sub-lines; compact and iconic
  // drop the sub-line but ALWAYS render the whole label.
  const expectations: Array<{ mode: LearnerPresentationMode; subs: boolean }> = [
    { mode: "standard", subs: true },
    { mode: "supported", subs: true },
    { mode: "low_verbal", subs: false }, // compact
    { mode: "non_verbal", subs: false }, // iconic, used to be FILTERED; never again
    { mode: "pre_symbolic", subs: false }, // iconic (the shell replaces itself, the record still covers it)
    { mode: "safe_unknown", subs: false }, // full representation…
  ];
  for (const { mode, subs } of expectations) {
    renderSheet({
      presentation: lessonShellPresentation(mode, "g35", { narrow: true, sideNavCapable: false }),
    });
    expect(sheetIds()).toEqual([...SHEET_ORDER, "emergency_help"]);
    // The WHOLE localized label renders in every representation (no
    // first-word splitting, it broke CJK and one-word locales).
    expect(screen.getByText("Read aloud", Q)).toBeTruthy();
    expect(screen.getByText("Show me differently", Q)).toBeTruthy();
    expect(screen.getByText("Take a break", Q)).toBeTruthy();
    expect(screen.queryByText("Read", { ...Q, exact: true })).toBeNull();
    expect(screen.queryByText("Take", { ...Q, exact: true })).toBeNull();
    // Emergency help is pinned at every mode, same words.
    expect(screen.getByTestId("support-item-emergency_help", Q)).toBeTruthy();
    if (mode === "safe_unknown") {
      // safe_unknown draws FULL representation (most supported, never least).
      expect(screen.getByText("Hear the question", Q)).toBeTruthy();
    } else if (subs) {
      expect(screen.getByText("Hear the question", Q)).toBeTruthy();
    } else {
      expect(screen.queryByText("Hear the question", Q)).toBeNull();
    }
    screen.unmount();
  }
});

test("support presses land on the learner-analytics plane with canonical snake_case ids", () => {
  configureLearnerAnalytics({ surface: "mobile", store: null, autoFlushMs: 0 });
  try {
    renderSheet();
    fireEvent.press(screen.getByTestId("support-item-show_differently", Q));
    fireEvent.press(screen.getByTestId("support-item-emergency_help", Q));
    const events = learnerAnalyticsQueueSnapshot();
    const names = events.map((e) => e.name);
    expect(names).toContain("support_opened");
    const used = events.filter((e) => e.name === "support_used");
    expect(used.map((e) => e.props?.id)).toEqual(["show_differently", "emergency_help"]);
    expect(used[0]?.props?.representation).toBe("full");
  } finally {
    _resetLearnerAnalytics();
  }
});

test("the hint entry drives the real server ladder, and the final rung reviews with the tutor", () => {
  // Rung 1 of 3: the SERVER revealed one hint, "Next hint" advances (onHint).
  let handlers = renderSheet({ revealedHints: ["Look at the shading."], hintsTotal: 3 });
  expect(screen.getByText("Hint 1 of 3", Q)).toBeTruthy();
  expect(screen.getByText("Look at the shading.", Q)).toBeTruthy();
  fireEvent.press(screen.getByTestId("support-hint-next", Q));
  expect(handlers.onHint).toHaveBeenCalledTimes(1);
  expect(screen.queryByTestId("support-hint-review", Q)).toBeNull();

  // Final rung: review the attempt together, chat, never an answer.
  screen.unmount();
  handlers = renderSheet({ revealedHints: ["h1", "h2", "h3"], hintsTotal: 3 });
  expect(screen.getByText("Review my attempt with Nova", Q)).toBeTruthy();
  fireEvent.press(screen.getByTestId("support-hint-review", Q));
  expect(handlers.onAskTutor).toHaveBeenCalledTimes(1);
});

test("the support-item Hint press reaches the same ladder seam", () => {
  const handlers = renderSheet();
  fireEvent.press(screen.getByTestId("support-item-hint", Q));
  expect(handlers.onHint).toHaveBeenCalledTimes(1);
});

test("AG4: SupportSheet offers too_hard and too_loud alerts and shows deliveredTo", async () => {
  const onAdultAlert = jest.fn(async (reason: "too_hard" | "too_loud") => ({
    delivery: "sent" as const,
    requestId: `req-${reason}`,
    deliveredTo: [{ role: "teacher" as const, name: "Ms. Alvarez" }],
    pending: 0,
    offline: false,
  }));
  renderSheet({ learnerId: "l-1", onAdultAlert });

  fireEvent.press(screen.getByTestId("support-alert-too_hard", Q));
  expect(onAdultAlert).toHaveBeenCalledWith("too_hard");
  await screen.findByText("We told Ms. Alvarez (your teacher).", {}, Q);

  fireEvent.press(screen.getByTestId("support-alert-too_loud", Q));
  expect(onAdultAlert).toHaveBeenCalledWith("too_loud");
  await screen.findByText("We told Ms. Alvarez (your teacher).", {}, Q);
});

// ---------------------------------------------------------------------------
// Response-method sheet (board 2c)
// ---------------------------------------------------------------------------

const METHOD_ORDER = ["tap", "voice", "type", "move", "aac", "switch", "partner", "look"] as const;

function renderMethodSheet(overrides: Partial<React.ComponentProps<typeof ResponseMethodSheet>> = {}) {
  const handlers = {
    onChoose: jest.fn(),
    onAdultChange: jest.fn(),
    onClose: jest.fn(),
  };
  render(
    <SwitchScanProvider>
      <ResponseMethodSheet current={null} {...handlers} {...overrides} />
    </SwitchScanProvider>,
  );
  return handlers;
}

test("the response-method sheet lists all eight methods in board order and hosts its own scan bar", () => {
  renderMethodSheet();
  const ids = screen
    .getAllByTestId(/^method-item-/, Q)
    .map((node) => node.props.testID.replace("method-item-", ""));
  expect(ids).toEqual([...METHOD_ORDER]);
  // The Modal occludes the root scan bar, the sheet re-hosts Move/Select.
  expect(screen.getAllByText(/Scanning ·/)).toHaveLength(2);
});

test("the sheet opens on the CURRENT method and switching is one tap, always allowed", () => {
  const handlers = renderMethodSheet({ current: "aac" });
  // The current method is marked selected, for assistive tech and visually.
  expect(screen.getByTestId("method-item-aac", Q).props.accessibilityState).toMatchObject({ selected: true });
  expect(screen.getByTestId("method-current-aac", Q)).toBeTruthy();
  expect(screen.getByTestId("method-item-tap", Q).props.accessibilityState).toMatchObject({ selected: false });
  // Choosing another method dispatches a request.
  fireEvent.press(screen.getByTestId("method-item-switch", Q));
  expect(handlers.onChoose).toHaveBeenCalledWith("switch");
});

test("an unsaved choice is reported honestly, and silence means simply in force", () => {
  renderMethodSheet({ current: "voice", notSaved: true });
  expect(screen.getByTestId("lesson-method-not-saved", Q)).toBeTruthy();
  screen.unmount();
  renderMethodSheet({ current: "voice", notSaved: false });
  expect(screen.queryByTestId("lesson-method-not-saved", Q)).toBeNull();
});

test("moving away from an adult-configured method still works NOW and routes the permanent change to an adult", () => {
  const handlers = renderMethodSheet({ current: "aac", adultRequired: ["aac", "switch"] });
  // No unprompted note.
  expect(screen.queryByTestId("lesson-method-adult-note", Q)).toBeNull();
  // The switch itself is never blocked (rule 1)…
  fireEvent.press(screen.getByTestId("method-item-tap", Q));
  expect(handlers.onChoose).toHaveBeenCalledWith("tap");
  // …and the adult workflow is offered for making it permanent.
  expect(screen.getByTestId("lesson-method-adult-note", Q)).toBeTruthy();
  fireEvent.press(screen.getByTestId("lesson-method-adult-change", Q));
  expect(handlers.onAdultChange).toHaveBeenCalledTimes(1);
});

test("response-method selection does not report a change before acknowledgement", () => {
  configureLearnerAnalytics({ surface: "mobile", store: null, autoFlushMs: 0 });
  try {
    renderMethodSheet({ current: "tap" });
    fireEvent.press(screen.getByTestId("method-item-partner", Q));
    // Re-choosing the method already in force is not a change.
    fireEvent.press(screen.getByTestId("method-item-tap", Q));
    const changed = learnerAnalyticsQueueSnapshot().filter((e) => e.name === "response_method_changed");
    expect(changed).toHaveLength(0);
  } finally {
    _resetLearnerAnalytics();
  }
});

// ---------------------------------------------------------------------------
// Roadmap + chat sheet (unchanged W2 contracts)
// ---------------------------------------------------------------------------

test("phone top-bar roadmap: six stages with state-bearing labels + the current stage named", () => {
  render(<StageRoadmap variant="top" stageIndex={1} tutor={tutor} started />);
  expect(screen.getByTestId("lesson-roadmap-top")).toBeTruthy();
  // Done/current/upcoming states are announced, never color-only.
  expect(screen.getByLabelText("Get Ready: done", Q)).toBeTruthy();
  expect(screen.getByLabelText("Learn: current stage", Q)).toBeTruthy();
  expect(screen.getByLabelText("Practice: coming up", Q)).toBeTruthy();
  // The trailing label names the current stage.
  expect(screen.getByText("Learn")).toBeTruthy();
});

test("tablet side rail: 'My lesson' header, the six long stage names, and the stage footer", () => {
  // `started` (invariant W1): the "Stage n of 6" numeral footer this test
  // asserts exists only after START_LESSON — the welcome rail hides it.
  render(<StageRoadmap variant="side" stageIndex={3} tutor={tutor} started />);
  expect(screen.getByTestId("lesson-roadmap-side")).toBeTruthy();
  expect(screen.getByText("My lesson")).toBeTruthy();
  for (const label of ["Get Ready", "Learn", "Try Together", "Practice", "Show What You Know", "Reflect"]) {
    expect(screen.getByText(label)).toBeTruthy();
  }
  expect(screen.getByText("Stage 4 of 6")).toBeTruthy();
});

test("the phone chat sheet hosts its own ScanControlBar too", () => {
  render(
    <SwitchScanProvider>
      <LessonChat
        variant="sheet"
        tutor={tutor}
        learnerId="learner-1"
        tutorSlug="nova"
        mode="lesson"
        sessionId="sess-1"
        stepId="step-1"
        stepPrompt="What is 1/2 of 4?"
        onClose={noop}
        onLog={noop}
        onDiscoveryFailure={() => false}
      />
    </SwitchScanProvider>,
  );
  // The chat sheet renders as a Modal from the first frame, so BOTH bars are
  // in the tree: the root one and the in-modal hoist.
  expect(screen.getAllByText(/Scanning ·/)).toHaveLength(2);
});

test("routes a Discovery-review tutor turn into the learner hold", async () => {
  const error = { code: "SVC_409", details: { error: "discovery_review_required" } };
  const onDiscoveryFailure = jest.fn(() => true);
  const onClose = jest.fn();
  mockTutorTurn.mockResolvedValueOnce({ status: "error", error });
  render(
    <SwitchScanProvider>
      <LessonChat
        variant="sheet"
        tutor={tutor}
        learnerId="learner-1"
        tutorSlug="nova"
        mode="lesson"
        sessionId="sess-1"
        stepId="step-1"
        stepPrompt="What is 1/2 of 4?"
        onClose={onClose}
        onLog={noop}
        onDiscoveryFailure={onDiscoveryFailure}
      />
    </SwitchScanProvider>,
  );

  fireEvent.press(screen.getByText(msg("learner.lesson.chatExplainAgain")));
  await waitFor(() => expect(onDiscoveryFailure).toHaveBeenCalledWith(error));
  expect(onClose).toHaveBeenCalledTimes(1);
});
