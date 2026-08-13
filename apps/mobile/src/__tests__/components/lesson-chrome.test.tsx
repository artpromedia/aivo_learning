import * as React from "react";
import { render, screen, fireEvent } from "@testing-library/react-native";

/**
 * Phase-4 phone lesson chrome (Design: AIVO Learner Shell spec §2/§5/§10).
 *
 * Behavioral coverage for the polish items:
 *   1. ScanControlBar-in-modal: the "⋯" supports sheet and the phone chat
 *      sheet are native Modals whose windows occlude the app-root scan bar —
 *      each must host its OWN Move/Select bar so a switch user can operate
 *      the sheet's contents (spec §10). Both bars drive the ONE shared cycle.
 *   2. The "⋯" sheet carries the described Today's-plan roadmap (the full
 *      list the phone's one-line stage counter summarizes), with the current
 *      stage marked "· here" (spec §2).
 *   3. StageCounter renders the localized "Stage X of Y · <label>" line from
 *      the existing stageOf/stages.* catalog keys.
 *
 * The 48px target-size floor (supportBarStuck / supportBarIconBtn / chat
 * chip / input / sendBtn) is pinned by the source-contract suite
 * (src/__tests__/lesson-chrome.test.ts), matching the repo's style-contract
 * pattern.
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
import { SwitchScanProvider } from "@mobile/components/SwitchScan";
import { PhoneSupportBar, StageCounter } from "@mobile/components/lessonShell";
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

function renderSupportBar(stageIndex = 1) {
  return render(
    <SwitchScanProvider>
      <PhoneSupportBar
        tutor={tutor}
        stageIndex={stageIndex}
        onStuck={noop}
        onReadAloud={noop}
        onBreak={noop}
        onAnotherWay={noop}
        onAskTutor={noop}
        onExit={noop}
      />
    </SwitchScanProvider>,
  );
}

test("the '⋯' supports sheet hosts its own ScanControlBar (Move/Select operable in the Modal)", () => {
  renderSupportBar();
  // Root bar only, before the sheet opens.
  expect(screen.getAllByText(/Scanning ·/)).toHaveLength(1);
  fireEvent.press(screen.getByText("⋯", { includeHiddenElements: true }));
  // Sheet open: a second bar lives INSIDE the Modal window (the root one is
  // occluded on native), both driving the one shared scan cycle.
  expect(screen.getAllByText(/Scanning ·/)).toHaveLength(2);
  expect(screen.getAllByLabelText("Select highlighted").length).toBe(2);
});

test("the '⋯' sheet carries the described Today's-plan roadmap with the current stage marked", () => {
  renderSupportBar(1); // stageIndex 1 = "Learn"
  fireEvent.press(screen.getByText("⋯", { includeHiddenElements: true }));
  expect(screen.getByText("Today's plan")).toBeTruthy();
  // All six canonical stages are described.
  for (const label of ["Ready", "Learn", "Guided", "Practice", "Show", "Reflect"]) {
    expect(screen.getByText(label)).toBeTruthy();
  }
  // The current stage's plan copy carries the "· here" marker; others don't.
  expect(screen.getByText(/Teach card — one idea at a time · here/)).toBeTruthy();
  expect(screen.queryByText(/Welcome \+ feelings check-in · here/)).toBeNull();
});

test("StageCounter renders the one-line 'Stage X of Y · label' summary from the shared catalog", () => {
  render(<StageCounter stageIndex={1} />);
  expect(screen.getByText("Stage 2 of 6 · Learn")).toBeTruthy();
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
