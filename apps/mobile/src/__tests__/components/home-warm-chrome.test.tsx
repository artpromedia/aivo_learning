import * as React from "react";
import { StyleSheet } from "react-native";
import { fireEvent, render } from "@testing-library/react-native";
import { NATIVE_TOKENS } from "@aivo/design-tokens";
import { PrimaryActionCard, PriorityInbox } from "@mobile/components/home/HomeKit";

jest.mock("@mobile/i18n", () => ({ useTranslations: () => (key: string) => key, useLocale: () => ({ locale: "en" }) }));

it("uses the warm pill, focus ring and registered type without changing the primary action", () => {
  const onAct = jest.fn();
  const { getByRole, getByText } = render(<PrimaryActionCard workspace title="Today" ctaLabel="Open" onAct={onAct} />);
  const button = getByRole("button", { name: "Open" });
  expect(StyleSheet.flatten(button.props.style)).toMatchObject({
    borderRadius: NATIVE_TOKENS.radiusWarm.action,
    backgroundColor: NATIVE_TOKENS.colorWarm.actionBg,
    minHeight: 48,
  });
  expect(StyleSheet.flatten(getByText("Open").props.style)).toMatchObject({
    color: NATIVE_TOKENS.colorWarm.actionFg,
    fontFamily: NATIVE_TOKENS.fontWarm.bodyBold,
  });
  fireEvent(button, "focus");
  expect(StyleSheet.flatten(getByRole("button", { name: "Open" }).props.style).outlineColor).toBe(NATIVE_TOKENS.colorWarm.primaryLight);
  fireEvent.press(button);
  expect(onAct).toHaveBeenCalledTimes(1);
});

it("distinguishes a filter that lost its results from an empty inbox", () => {
  const first = { id: "first", category: "due" as const, title: "First task", taskKind: "assignment", actionLabel: "Open" };
  const second = { ...first, id: "second", title: "Second task", taskKind: "review" };
  const view = render(<PriorityInbox tasks={[first, second]} visibleCount={1} onOpenTask={jest.fn()} />);
  fireEvent.press(view.getByText("showAllReturnedTasks"));
  fireEvent.press(view.getByText("assignment"));
  view.rerender(<PriorityInbox tasks={[second]} visibleCount={1} onOpenTask={jest.fn()} />);
  expect(view.getByText("tasksReturned")).toBeTruthy();
  expect(view.queryByText("nothingNeedsAttention")).toBeNull();
  fireEvent.press(view.getByText("allTaskKinds"));
  expect(view.getByText("Second task")).toBeTruthy();
});
