import * as React from "react";
import { render, screen, fireEvent } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { resolveLearnerOutcome, type LearnerRegister } from "@/lib/lesson-shell/learnerOutcome";
import { LearnerNextStepNative } from "@mobile/components/LearnerNextStepNative";
import { LessonPhaseStripNative } from "@mobile/components/LessonPhaseStripNative";

jest.mock("@mobile/features/activation-v2/accessibility/a11y", () => ({ useReducedMotion: () => true }));

test.each(["prek", "k2", "g38", "g912"] as LearnerRegister[])("%s next steps announce the outcome and wire only available actions", (register) => {
  const outcome = resolveLearnerOutcome({ register, prekLevel: "not_observed" });
  const onAction = jest.fn();
  const read = jest.fn();
  render(<LearnerNextStepNative outcome={outcome} availableActions={["try_another_play"]} onAction={onAction} onReadAloud={read} />);
  expect(screen.getByRole("header").props.accessibilityLiveRegion).toBe("polite");
  expect(screen.queryByTestId("learner-action-end_activity")).toBeNull();
  const button = screen.getByTestId("learner-action-try_another_play");
  if (register === "prek" || register === "k2") expect(StyleSheet.flatten(button.props.style).minHeight).toBeGreaterThanOrEqual(64);
  fireEvent.press(button);
  expect(onAction).toHaveBeenCalledWith("try_another_play");
  fireEvent.press(screen.getByLabelText("Hear it"));
  expect(read).toHaveBeenCalledWith(expect.any(String));
  expect(screen.getByRole("header").props.maxFontSizeMultiplier).toBeUndefined();
});
test.each([
  {}, { prepareStatus: "baseline_required" as const }, { sync: "offline" as const },
  { lessonGoal: { role: "bridge" as const, goal: "Energy", warmUp: null } },
  { step: { purpose: "teaching" as const } },
  { prepareStatus: "placement_deferred" as const }, { prekLevel: "not_observed" as const },
])("renders each service outcome without an unsupported button: %j", (input) => {
  const outcome = resolveLearnerOutcome(input);
  render(<LearnerNextStepNative outcome={outcome} availableActions={[]} onAction={jest.fn()} />);
  expect(screen.getByRole("header")).toBeTruthy();
  expect(screen.queryAllByRole("button")).toHaveLength(0);
});
test.each([
  ["independent", "valid", true, "This one counts toward your goal"],
  ["supported", "valid", false, "Practice with help — keep going"],
  ["independent", "access_barrier", false, "Your support isn't working"],
] as const)("phase evidence: %s %s", (independence, validity, countsTowardMastery, expected) => {
  render(<LessonPhaseStripNative step={{ purpose: "independent_check" }} answer={{ independence, validity, countsTowardMastery }} />);
  expect(screen.getByTestId("lesson-evidence-line-native").props.children).toContain(expected);
});
test("unscored evidence and duplicate bridge copy remain absent", () => {
  render(<LessonPhaseStripNative step={{ purpose: "teaching", objectiveRole: "bridge" }} lessonGoal={{ role: "bridge", goal: "Energy", warmUp: null }} answer={{ validity: "unscored" }} bridgeShown />);
  expect(screen.queryByTestId("lesson-evidence-line-native")).toBeNull();
  expect(screen.queryByText(/warm-up|grade/i)).toBeNull();
});
