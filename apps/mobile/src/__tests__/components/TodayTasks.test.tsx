import * as React from "react";
import { StyleSheet } from "react-native";
import { act, fireEvent, render } from "@testing-library/react-native";
import { createTodayLaunch } from "@aivo/stage-runtime/learner/today";
import { TodayTasks } from "@mobile/components/learner-stage/TodayTasks";
import { todayFixture } from "./TodayTasks.fixture";
import * as ReactNative from "react-native";

jest.mock("@mobile/i18n", () => ({
  useTranslations: () => (key: string, params?: Record<string, unknown>) =>
    params && "a" in params && "b" in params ? `${params.a} × ${params.b}` : key,
  useLocale: () => ({ locale: "en" }),
}));
const props = () => ({ vm: todayFixture, choices: {}, onActivate: jest.fn(), onRefresh: jest.fn(), onChoose: jest.fn(), onRetrySync: jest.fn(), onNavigate: jest.fn() });

test("native short landscape keeps the primary compact with one Continue label", () => {
  const previous = ReactNative.Dimensions.get("window");
  ReactNative.Dimensions.set({ window: { width: 1024, height: 768, scale: 1, fontScale: 1 } });
  try {
    const view = render(<TodayTasks {...props()} />);
    expect(StyleSheet.flatten(view.getByTestId("today-primary").props.style).flexDirection).toBe("row");
    expect(view.getAllByText("resume")).toHaveLength(1);
    expect(view.getByTestId("today-more")).toBeTruthy();
    expect(StyleSheet.flatten(view.getByTestId("today-start-resume-nova").props.style).minHeight).toBeGreaterThanOrEqual(64);
  } finally { act(() => { ReactNative.Dimensions.set({ window: previous }); }); }
});

test("native shows two picture cards, a civil date and preserves further tasks in disclosure", async () => {
  const task = todayFixture.additional[0];
  const view = render(<TodayTasks {...props()} vm={{ ...todayFixture, availability: "partial", additional: [task, { ...task, id: "second", title: "Second task" }, { ...task, id: "third", title: "Third task" }] }} />);
  expect(view.getByText("Monday, November 16")).toBeTruthy();
  expect(view.getByText(todayFixture.primary!.title)).toBeTruthy();
  expect(view.getByText("Second task")).toBeTruthy();
  expect(view.queryByText("Third task")).toBeNull();
  await act(async () => fireEvent.press(view.getByTestId("today-more")));
  expect(view.getByText("Third task")).toBeTruthy();
  view.rerender(<TodayTasks {...props()} vm={{ ...todayFixture, civilDay: null }} />);
  expect(view.queryByText("Monday, November 16")).toBeNull();
});

test("native preserves cache provenance during measured refresh and never calls it empty", () => {
  const view = render(<TodayTasks {...props()} vm={{ ...todayFixture, availability: "cached" }} pending />);
  expect(view.getByText("cached pending")).toBeTruthy();
  view.rerender(<TodayTasks {...props()} vm={{ ...todayFixture, primary: null, availability: "cached" }} />);
  expect(view.getByText("unavailable")).toBeTruthy();
});

test("native uses the identical exact destination and repeat-tap command", async () => {
  const navigate = jest.fn();
  let settle!: () => void;
  const record = jest.fn(() => new Promise<void>((done) => { settle = done; }));
  const launch = createTodayLaunch({ commandId: () => "command-fixture", navigate, record });
  const view = render(<TodayTasks {...props()} onActivate={(task) => { launch.activate(task, todayFixture); }} />);
  for (let i = 0; i < 20; i += 1) await act(async () => {
    fireEvent.press(view.getByTestId("today-start-resume-nova"));
    await new Promise((done) => setTimeout(done, 10));
  });
  expect(navigate).toHaveBeenCalledTimes(1);
  expect(navigate.mock.calls[0][0]).toBe("/learner/stage/nova?resume=session-nova-exact");
  expect(record).toHaveBeenCalledWith("plan-today-fixture", "resume-nova", "command-fixture");
  expect(record).toHaveBeenCalledTimes(1);
  settle();
});
test("native keeps school work accessible and honors the selected 96dp minimum", async () => {
  const input = props();
  const view = render(<TodayTasks {...input} minimumTarget={96} pictureFirst />);
  expect(StyleSheet.flatten(view.getByTestId("today-start-resume-nova").props.style).minHeight).toBe(96);
  expect(view.queryByTestId("today-start-assignment-1")).toBeNull();
  await act(async () => fireEvent.press(view.getByTestId("today-more")));
  expect(view.getByTestId("today-more").props.accessibilityState.expanded).toBe(true);
  await act(async () => fireEvent.press(view.getByTestId("today-start-assignment-1")));
  expect(input.onActivate).toHaveBeenCalledWith(todayFixture.additional[0]);
  await act(async () => fireEvent.press(view.getByTestId("today-work")));
  expect(input.onNavigate).toHaveBeenCalledWith("/learner/work");
});
test("native picture-first Today opens Help and Break without expanding More", async () => {
  const input = props();
  const openUrl = jest.spyOn(ReactNative.Linking, "openURL").mockResolvedValue(undefined);
  try {
    const view = render(<TodayTasks {...input} minimumTarget={96} pictureFirst />);
    const help = view.getByTestId("today-help-direct");
    const takeBreak = view.getByTestId("today-break");
    expect(StyleSheet.flatten(help.props.style).minHeight).toBe(96);
    expect(StyleSheet.flatten(takeBreak.props.style).minHeight).toBe(96);
    expect(view.queryByTestId("today-work")).toBeNull();
    await act(async () => fireEvent.press(help));
    expect(view.getByTestId("parental-gate-modal")).toBeTruthy();
    expect(openUrl).not.toHaveBeenCalled();
    const qNode = view.getByTestId("parental-gate-question");
    const qText = Array.isArray(qNode.props.children) ? qNode.props.children.join("") : String(qNode.props.children);
    const match = qText.match(/(\d+)\s*[×x*]\s*(\d+)/);
    fireEvent.changeText(view.getByTestId("parental-gate-input"), String(Number(match![1]) * Number(match![2])));
    await act(async () => fireEvent.press(view.getByTestId("parental-gate-submit")));
    expect(openUrl).toHaveBeenCalledWith("https://help.aivolearning.com");
    await act(async () => fireEvent.press(takeBreak));
    expect(input.onNavigate).toHaveBeenCalledWith("/learner/calm");
    expect(input.onActivate).not.toHaveBeenCalled();
  } finally {
    openUrl.mockRestore();
  }
});
test("native empty/error recovery and cached state never offer an unverified offline start", async () => {
  const input = props();
  const view = render(<TodayTasks {...input} vm={{ ...todayFixture, primary: null, additional: [] }} />);
  expect(view.getByText("empty")).toBeTruthy();
  view.rerender(<TodayTasks {...input} vm={null} failure="unavailable" />);
  const retry = view.getByTestId("today-refresh");
  await act(async () => fireEvent.press(view.getByTestId("today-refresh")));
  expect(input.onRefresh).toHaveBeenCalledTimes(1);
  view.rerender(<TodayTasks {...input} vm={null} loading />);
  expect(view.getByTestId("today-refresh")).toBe(retry);
  view.rerender(<TodayTasks {...input} />);
  expect(view.getByTestId("today-start-resume-nova")).toBe(retry);
  view.rerender(<TodayTasks {...input} vm={{ ...todayFixture, availability: "cached" }} />);
  expect(view.getByTestId("today-start-resume-nova").props.accessibilityState.disabled).toBe(true);
});

test("cached Today starts the verified offline lesson without activating a stale plan item", async () => {
  const input = props();
  const offlineReserve = { title: "Personalized reserve lesson", href: "/learner/studio/offline-reserve%3Areserve-1", remainingCount: 3 };
  const view = render(<TodayTasks {...input} offlineReserve={offlineReserve} />);
  expect(view.getByTestId("today-offline-reserve-depth-3")).toBeTruthy();
  expect(view.queryByTestId("today-start-offline-reserve")).toBeNull();
  view.rerender(<TodayTasks {...input} vm={{ ...todayFixture, availability: "cached" }} offlineReserve={offlineReserve} />);

  expect(view.getByText(offlineReserve.title)).toBeTruthy();
  const start = view.getByTestId("today-start-offline-reserve");
  expect(start.props.accessibilityState.disabled).toBe(false);
  await act(async () => { fireEvent.press(start); });
  expect(input.onNavigate).toHaveBeenCalledWith(offlineReserve.href);
  expect(input.onActivate).not.toHaveBeenCalled();

  view.rerender(<TodayTasks {...input} vm={null} failure="permission" offlineReserve={offlineReserve} />);
  expect(view.queryByTestId("today-start-offline-reserve")).toBeNull();
});
