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
jest.mock("@mobile/i18n", () => ({
  useTranslations: () => (key: string, vals?: Record<string, unknown>) => (vals ? `${key}${JSON.stringify(vals)}` : key),
}));
jest.mock("@/lib/api/learner-interests", () => ({
  ...jest.requireActual("@/lib/api/learner-interests"),
  getLearnerInterests: jest.fn(),
  actOnLearnerInterest: jest.fn(),
}));
import { actOnLearnerInterest, getLearnerInterests } from "@/lib/api/learner-interests";

const read = readAgentLearningPlan as jest.Mock;
const getInterests = getLearnerInterests as jest.Mock;
const actOn = actOnLearnerInterest as jest.Mock;
const interests = (state: "active" | "paused" | "stopped") => ({
  status: "success",
  data: {
    learnerId: "L1",
    interests: [{ slug: "nature", state, pausedUntil: null, active: state === "active", reasonCode: "self_pick" }],
    scored: [],
    topTheme: state === "active" ? { slug: "nature", label: "Nature", reasonCode: "self_pick" } : null,
  },
});
const plan = { planId: "plan-1", planVersion: 1, goal: "Compare fractions", whyThis: "Learn with pictures", stages: [{ responseMethodOptions: ["selection"] }], status: "active" };

beforeEach(() => {
  mockSource = { lessonSessionId: "s1", sessionRoute: "/sessions", agentSessionId: "a1", negotiatedLevel: "symbolic" };
  read.mockReset();
  getInterests.mockReset();
  actOn.mockReset();
  getInterests.mockResolvedValue({ status: "error", error: { code: "SVC_403", message: "learner only" } });
});

async function openReady() {
  read.mockResolvedValue({ kind: "ready", plan });
  const result = render(<TeachingPlanChip sessionId="s1" />);
  await screen.findByText("chip");
  await act(async () => fireEvent.press(screen.getByTestId("teaching-plan-chip")));
  return result;
}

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

test("the chip reports only a confirmed current-step representation and available hint", async () => {
  read.mockResolvedValue({ kind: "ready", plan });
  const representations = { status: "applied", offers: { offers: [{ kind: "plain_example", available: true }] }, applied: { kind: "nature_example" } } as never;
  const view = render(<TeachingPlanChip sessionId="s1" representations={representations} />);
  await screen.findByText("chip");
  await act(async () => { fireEvent.press(screen.getByTestId("teaching-plan-chip")); });
  expect(screen.getByText('stepUses{"kind":"nature"}')).toBeTruthy();
  expect(screen.getByText("stepHint")).toBeTruthy();
  view.rerender(<TeachingPlanChip sessionId="s1" representations={{ status: "applied", offers: null, applied: { kind: "simplify_words" } } as never} />);
  expect(screen.getByText('stepUses{"kind":"simplifyWords"}')).toBeTruthy();
  view.rerender(<TeachingPlanChip sessionId="s1" representations={{ status: "stale", offers: null }} />);
  expect(screen.queryByTestId("teaching-plan-step-representation")).toBeNull();
  expect(screen.queryByText("stepHint")).toBeNull();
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

test("no theme control without a usable learner theme (403, unreadable, none usable)", async () => {
  await openReady();
  expect(screen.queryByTestId("teaching-plan-theme")).toBeNull();
  expect(getInterests).toHaveBeenCalled();
});

test("server-refetched paused or stopped themes are not locally re-enabled or auto-resubmitted", async () => {
  getInterests.mockResolvedValue(interests("stopped"));
  const first = await openReady();
  expect(screen.queryByTestId("teaching-plan-theme")).toBeNull();
  expect(actOn).not.toHaveBeenCalled();
  first.unmount();

  getInterests.mockResolvedValue(interests("paused"));
  await openReady();
  expect(screen.queryByTestId("teaching-plan-theme")).toBeNull();
  expect(actOn).not.toHaveBeenCalled();
});

test("stop stays a request until family-svc confirms, then says new lessons only and offers undo", async () => {
  getInterests.mockResolvedValue(interests("active"));
  let resolveAct!: (value: unknown) => void;
  actOn.mockReturnValueOnce(new Promise((r) => { resolveAct = r; }));
  await openReady();
  expect(screen.getByText('heading{"label":"Nature"}')).toBeTruthy();
  const stop = screen.getByTestId("teaching-plan-theme-stop");
  expect(StyleSheet.flatten(stop.props.style).minHeight).toBeGreaterThanOrEqual(44);
  await act(async () => { fireEvent.press(stop); });
  expect(actOn).toHaveBeenCalledWith("nature", "stop");
  expect(screen.getByText("pending")).toBeTruthy();
  expect(screen.getByTestId("teaching-plan-theme-stop").props.accessibilityState).toEqual({ busy: true, disabled: true });
  expect(screen.queryByTestId("teaching-plan-theme-saved")).toBeNull();
  expect(screen.getByTestId("teaching-plan-theme-status").props.accessibilityLiveRegion).toBe("polite");
  await act(async () => resolveAct(interests("stopped")));
  expect(screen.getByText('stoppedSaved{"label":"Nature"}')).toBeTruthy();
  expect(screen.getByText("thisLessonNote")).toBeTruthy();
  expect(screen.queryByTestId("teaching-plan-theme-stop")).toBeNull();
  actOn.mockResolvedValueOnce(interests("active"));
  await act(async () => { fireEvent.press(screen.getByTestId("teaching-plan-theme-undo")); });
  expect(actOn).toHaveBeenLastCalledWith("nature", "use");
  expect(screen.getByText('restoredSaved{"label":"Nature"}')).toBeTruthy();
  expect(screen.queryByText("thisLessonNote")).toBeNull();
});

test("failed, thrown or contradicted actions say nothing changed; a confirmed pause says until tomorrow", async () => {
  getInterests.mockResolvedValue(interests("active"));
  await openReady();
  actOn.mockResolvedValueOnce({ status: "error", error: { code: "NETWORK", message: "x" } });
  await act(async () => { fireEvent.press(screen.getByTestId("teaching-plan-theme-not-today")); });
  expect(screen.getByTestId("teaching-plan-theme-failed")).toBeTruthy();
  actOn.mockRejectedValueOnce(new Error("socket"));
  await act(async () => { fireEvent.press(screen.getByTestId("teaching-plan-theme-not-today")); });
  expect(screen.getByTestId("teaching-plan-theme-failed")).toBeTruthy();
  actOn.mockResolvedValueOnce(interests("active"));
  await act(async () => { fireEvent.press(screen.getByTestId("teaching-plan-theme-not-today")); });
  expect(screen.getByTestId("teaching-plan-theme-failed")).toBeTruthy();
  expect(screen.queryByTestId("teaching-plan-theme-saved")).toBeNull();
  actOn.mockResolvedValueOnce(interests("paused"));
  await act(async () => { fireEvent.press(screen.getByTestId("teaching-plan-theme-not-today")); });
  expect(screen.getByText('pausedSaved{"label":"Nature"}')).toBeTruthy();
  expect(actOn).toHaveBeenLastCalledWith("nature", "not_today");
});

test("a late theme answer for one learner's run never lands on a sibling's run", async () => {
  getInterests.mockResolvedValue(interests("active"));
  let resolveAct!: (value: unknown) => void;
  actOn.mockReturnValueOnce(new Promise((r) => { resolveAct = r; }));
  const result = await openReady();
  await act(async () => { fireEvent.press(screen.getByTestId("teaching-plan-theme-stop")); });
  getInterests.mockResolvedValue({ status: "error", error: { code: "SVC_403", message: "x" } });
  mockSource = { lessonSessionId: "s2", sessionRoute: "/sessions", agentSessionId: "a2", negotiatedLevel: null };
  result.rerender(<TeachingPlanChip sessionId="s2" />);
  await screen.findByText("chip");
  await act(async () => fireEvent.press(screen.getByTestId("teaching-plan-chip")));
  await act(async () => resolveAct(interests("stopped")));
  expect(screen.queryByTestId("teaching-plan-theme")).toBeNull();
  expect(screen.queryByTestId("teaching-plan-theme-saved")).toBeNull();
});
