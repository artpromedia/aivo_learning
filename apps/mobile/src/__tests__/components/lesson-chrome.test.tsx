import * as React from "react";
import { render, screen, fireEvent } from "@testing-library/react-native";

/**
 * W2 lesson chrome (docs/design-implementation/specs/w2-spec.md §4.3/§4.7,
 * mirroring web's SupportTray/LessonRoadmap semantics on the SAME shared
 * presentation contract):
 *
 *   1. The consolidated Support sheet is a native Modal whose window occludes
 *      the app-root scan bar — it must host its OWN Move/Select bar so a
 *      switch user can operate it (SwitchScan hoist pattern, spec §10). Same
 *      for the phone chat sheet.
 *   2. The sheet carries the W2 §4.7 supports in the prototype's fixed order
 *      and never filters any of them (rule 6). The SHARED
 *      lessonShellPresentation contract changes only how they are drawn:
 *      Standard shows full labels + subs; Non-Verbal keeps every item and
 *      collapses labels to their first word.
 *   3. The hint entry drives the REAL server ladder seam (onHint), and the
 *      ladder's final rung reviews the attempt with the tutor (onAskTutor) —
 *      never an answer.
 *   4. The phone top-bar roadmap renders all six stages with state-bearing
 *      accessibility labels and names the current stage.
 */

// Learner profile: scanning ON so SwitchScanProvider arms the scan cycle
// (the same enable path the device preference drives in production).
jest.mock("@mobile/learnerProfile", () => ({
  useLearnerProfile: () => ({
    scanning: true,
    audioFirst: false,
    scanDelayMs: 60_000, // effectively frozen — assertions never race the timer
  }),
}));
jest.mock("@mobile/speak", () => ({ speak: jest.fn(), stopSpeaking: jest.fn() }));
// LessonChat's transport — never called here (no send in these tests).
jest.mock("@mobile/shared", () => ({ api: { tutorTurn: jest.fn() } }));

import type { TutorShellIdentity } from "@aivo/lesson-shell";
import { lessonShellPresentation } from "@/components/home/contract";
import { SwitchScanProvider } from "@mobile/components/SwitchScan";
import { StageRoadmap, SupportSheet } from "@mobile/components/lessonShellW2";
import { LessonChat } from "@mobile/components/LessonChat";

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

function renderSheet(overrides: Partial<React.ComponentProps<typeof SupportSheet>> = {}) {
  const handlers = {
    onClose: jest.fn(),
    onReadAloud: jest.fn(),
    onAnotherWay: jest.fn(),
    onHint: jest.fn(),
    onAskTutor: jest.fn(),
    onBreak: jest.fn(),
    onAacInput: jest.fn(),
    onSaveExit: jest.fn(),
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

test("the Support sheet hosts its own ScanControlBar (Move/Select operable in the Modal)", () => {
  renderSheet();
  // The sheet is a Modal from the first frame, so BOTH bars are in the tree:
  // the root one and the in-modal hoist — all driving the one shared cycle.
  expect(screen.getAllByText(/Scanning ·/)).toHaveLength(2);
  expect(screen.getAllByLabelText("Select highlighted").length).toBe(2);
});

test("Standard profile: the W2 §4.7 supports in prototype order, full labels + subs", () => {
  const handlers = renderSheet();
  const ids = screen
    .getAllByTestId(/^support-item-/, Q)
    .map((node) => node.props.testID.replace("support-item-", ""));
  // Prototype order, filtered by the shared contract (no scratchpad surface
  // exists in the mobile lesson — omitted exactly as on web).
  expect(ids).toEqual(["read_aloud", "show_differently", "hint", "ask_tutor", "break", "aac_input", "save_exit"]);
  // Full labels + subs render for Standard.
  expect(screen.getByText("Show me differently", Q)).toBeTruthy();
  expect(screen.getByText("New way to see it", Q)).toBeTruthy();
  expect(screen.getByText("Ask Nova", Q)).toBeTruthy();
  // Each item routes to its real handler.
  fireEvent.press(screen.getByTestId("support-item-read_aloud", Q));
  expect(handlers.onReadAloud).toHaveBeenCalledTimes(1);
  fireEvent.press(screen.getByTestId("support-item-save_exit", Q));
  expect(handlers.onSaveExit).toHaveBeenCalledTimes(1);
});

test("Non-Verbal profile: rule 6 keeps every support present; labels compact to first word", () => {
  renderSheet({ presentation: lessonShellPresentation("non_verbal", "g35", { narrow: true, sideNavCapable: false }) });
  const ids = screen
    .getAllByTestId(/^support-item-/, Q)
    .map((node) => node.props.testID.replace("support-item-", ""));
  // show_differently and ask_tutor used to be REMOVED for this profile. The
  // contract now re-presents them instead: nothing is ever filtered out.
  expect(ids).toEqual(["read_aloud", "show_differently", "hint", "ask_tutor", "break", "aac_input", "save_exit"]);
  // First-word labels, subs hidden.
  expect(screen.getByText("Read", Q)).toBeTruthy();
  expect(screen.queryByText("Read aloud", Q)).toBeNull();
  expect(screen.queryByText("Hear the question", Q)).toBeNull();
  expect(screen.getByText("Take", Q)).toBeTruthy();
});

test("the hint entry drives the real server ladder, and the final rung reviews with the tutor", () => {
  // Rung 1 of 3: the SERVER revealed one hint — "Next hint" advances (onHint).
  let handlers = renderSheet({ revealedHints: ["Look at the shading."], hintsTotal: 3 });
  expect(screen.getByText("Hint 1 of 3", Q)).toBeTruthy();
  expect(screen.getByText("Look at the shading.", Q)).toBeTruthy();
  fireEvent.press(screen.getByTestId("support-hint-next", Q));
  expect(handlers.onHint).toHaveBeenCalledTimes(1);
  expect(screen.queryByTestId("support-hint-review", Q)).toBeNull();

  // Final rung: review the attempt together — chat, never an answer.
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

test("phone top-bar roadmap: six stages with state-bearing labels + the current stage named", () => {
  render(<StageRoadmap variant="top" stageIndex={1} tutor={tutor} />);
  expect(screen.getByTestId("lesson-roadmap-top")).toBeTruthy();
  // Done/current/upcoming states are announced, never color-only.
  expect(screen.getByLabelText("Get Ready: done", Q)).toBeTruthy();
  expect(screen.getByLabelText("Learn: current stage", Q)).toBeTruthy();
  expect(screen.getByLabelText("Practice: coming up", Q)).toBeTruthy();
  // The trailing label names the current stage.
  expect(screen.getByText("Learn")).toBeTruthy();
});

test("tablet side rail: 'My lesson' header, the six long stage names, and the stage footer", () => {
  render(<StageRoadmap variant="side" stageIndex={3} tutor={tutor} />);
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
      />
    </SwitchScanProvider>,
  );
  // The chat sheet renders as a Modal from the first frame, so BOTH bars are
  // in the tree: the root one and the in-modal hoist.
  expect(screen.getAllByText(/Scanning ·/)).toHaveLength(2);
});
