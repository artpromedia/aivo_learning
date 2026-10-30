import * as React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { TeachingPlanChip } from "@mobile/components/TeachingPlanChip";
import { readAgentLearningPlan } from "@/lib/api/learner-plan";

let mockSource: { lessonSessionId: string; sessionRoute: string; agentSessionId: string; negotiatedLevel: string | null } | null;
jest.mock("@/lib/lesson-shell/teachingPlan", () => ({ useTeachingPlanSource: () => mockSource }));
jest.mock("@/lib/api/learner-plan", () => ({
  readAgentLearningPlan: jest.fn(),
  planResponseMethods: (plan: { stages: Array<{ responseMethodOptions: string[] }> }) => plan.stages.flatMap((stage) => stage.responseMethodOptions),
}));
jest.mock("@mobile/i18n", () => ({ useTranslations: () => (key: string) => key }));

const read = readAgentLearningPlan as jest.Mock;
const plan = { planId: "plan-1", planVersion: 1, goal: "Compare fractions", whyThis: "Learn with pictures", stages: [{ responseMethodOptions: ["selection"] }], status: "active" };

beforeEach(() => {
  mockSource = { lessonSessionId: "s1", sessionRoute: "/sessions", agentSessionId: "a1", negotiatedLevel: "symbolic" };
  read.mockReset();
});

test("ready plan expands to server goal, why and answer methods", async () => {
  read.mockResolvedValue({ kind: "ready", plan });
  render(<TeachingPlanChip sessionId="s1" />);
  await screen.findByText("chip");
  const chip = screen.getByTestId("teaching-plan-chip");
  expect(StyleSheet.flatten(chip.props.style).minHeight).toBeGreaterThanOrEqual(44);
  await act(async () => fireEvent.press(chip));
  expect(screen.getByText("Compare fractions")).toBeTruthy();
  expect(screen.getByText("Learn with pictures")).toBeTruthy();
  expect(screen.getByText("methods.selection")).toBeTruthy();
  expect(read).toHaveBeenCalledWith("/sessions", "a1");
});

test("loading and none render nothing", async () => {
  let resolve!: (value: unknown) => void;
  read.mockReturnValue(new Promise((r) => { resolve = r; }));
  const result = render(<TeachingPlanChip sessionId="s1" />);
  expect(result.toJSON()).toBeNull();
  await act(async () => resolve({ kind: "none" }));
  expect(result.toJSON()).toBeNull();
});

test("unavailable is retryable and recovers", async () => {
  read.mockResolvedValueOnce({ kind: "unavailable", offline: false }).mockResolvedValueOnce({ kind: "unavailable", offline: false }).mockResolvedValueOnce({ kind: "ready", plan });
  render(<TeachingPlanChip sessionId="s1" />);
  await screen.findByText("chip");
  fireEvent.press(screen.getByText("chip"));
  await screen.findByText("unavailable");
  expect(screen.getByTestId("teaching-plan-problem").props.accessibilityLiveRegion).toBe("polite");
  const retry = screen.getByRole("button", { name: "retry" });
  expect(StyleSheet.flatten(retry.props.style).minHeight).toBeGreaterThanOrEqual(44);
  await waitFor(() => expect(retry.props.accessibilityState.busy).toBe(false));
  fireEvent.press(retry);
  await screen.findByText("Compare fractions");
});

test("pre-symbolic and missing sources stay hidden", async () => {
  mockSource!.negotiatedLevel = "pre_symbolic";
  const result = render(<TeachingPlanChip sessionId="s1" />);
  expect(result.toJSON()).toBeNull();
  expect(read).not.toHaveBeenCalled();
  mockSource = null;
  result.rerender(<TeachingPlanChip sessionId="s1" />);
  expect(result.toJSON()).toBeNull();
});

test("a rejected read is unavailable and can be retried", async () => {
  read.mockRejectedValue(new Error("network"));
  render(<TeachingPlanChip sessionId="s1" />);
  await screen.findByText("chip");
  await act(async () => fireEvent.press(screen.getByText("chip")));
  expect(screen.getByText("unavailable")).toBeTruthy();
  expect(screen.getByText("retry")).toBeTruthy();
});

test("refresh keeps the confirmed plan when offline and marks newer versions", async () => {
  read.mockResolvedValueOnce({ kind: "ready", plan }).mockResolvedValueOnce({ kind: "unavailable", offline: true }).mockResolvedValueOnce({ kind: "ready", plan: { ...plan, planVersion: 2 } });
  render(<TeachingPlanChip sessionId="s1" />);
  await screen.findByText("chip");
  fireEvent.press(screen.getByText("chip"));
  await screen.findByText("offline");
  expect(screen.getByText("Compare fractions")).toBeTruthy();
  fireEvent.press(screen.getByText("retry"));
  await screen.findByTestId("teaching-plan-updated");
});

test("a stale session response cannot expose another session's plan", async () => {
  let resolve!: (value: unknown) => void;
  read.mockReturnValueOnce(new Promise((r) => { resolve = r; })).mockResolvedValueOnce({ kind: "none" });
  const result = render(<TeachingPlanChip sessionId="s1" />);
  mockSource = { lessonSessionId: "s2", sessionRoute: "/sessions", agentSessionId: "a2", negotiatedLevel: null };
  result.rerender(<TeachingPlanChip sessionId="s2" />);
  await act(async () => resolve({ kind: "ready", plan }));
  expect(result.toJSON()).toBeNull();
});
