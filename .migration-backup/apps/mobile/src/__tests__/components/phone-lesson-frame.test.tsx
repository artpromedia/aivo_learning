import * as React from "react";
import { AccessibilityInfo, Pressable, ScrollView, StyleSheet, Text } from "react-native";
import { act, fireEvent, render, screen, within } from "@testing-library/react-native";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";

/**
 * Small-phone lesson reachability (mobile E2E P06): on the small-iPhone lane,
 * lesson-choice-0 overlapped the floating Support FAB at rest. The docked
 * footer keeps Support outside the lesson column and reserves the safe-area
 * inset; without Support, the column retains its 96pt end space. When a step
 * is scored, the frame scrolls to the end, animated or not per the OS
 * reduce-motion setting.
 */
import {
  FAB_EDGE_GAP,
  PHONE_COLUMN_PADDING,
  PHONE_COLUMN_MIN_END_SPACE,
  PhoneLessonFrame,
  phoneColumnEndSpace,
} from "@mobile/components/PhoneLessonFrame";

const scrollToEnd = ScrollView.prototype.scrollToEnd as unknown as jest.Mock;

function insets(bottom: number) {
  return { top: 0, left: 0, right: 0, bottom };
}

function Stage({ awaitingNext, bottom = 0, withFab = true }: { awaitingNext: boolean; bottom?: number; withFab?: boolean }) {
  return (
    <SafeAreaInsetsContext.Provider value={insets(bottom)}>
      <PhoneLessonFrame
        revealEnd={awaitingNext}
        fab={withFab ? <Pressable testID="lesson-support-open"><Text>Support</Text></Pressable> : null}
      >
        <Text>Prompt</Text>
        {awaitingNext ? (
          <Pressable testID="lesson-next">
            <Text>Next</Text>
          </Pressable>
        ) : null}
      </PhoneLessonFrame>
    </SafeAreaInsetsContext.Provider>
  );
}

const endSpaceOf = () =>
  StyleSheet.flatten(screen.getByTestId("lesson-phone-column").props.contentContainerStyle).paddingBottom as number;

beforeEach(() => {
  scrollToEnd.mockClear();
  jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(false);
});

afterEach(() => jest.restoreAllMocks());

test("end space reserves only the column padding with a docked FAB", () => {
  expect(phoneColumnEndSpace(true)).toBe(PHONE_COLUMN_PADDING);
  expect(phoneColumnEndSpace(false)).toBe(PHONE_COLUMN_MIN_END_SPACE);
});

test("the Support footer is outside the lesson column and reserves the safe-area inset", async () => {
  render(<Stage awaitingNext={false} bottom={34} />);
  await act(async () => {});
  const slotStyle = StyleSheet.flatten(screen.getByTestId("lesson-support-fab-slot").props.style);
  expect(slotStyle.position).toBeUndefined();
  expect(slotStyle.paddingBottom).toBe(34 + FAB_EDGE_GAP);
  expect(endSpaceOf()).toBe(PHONE_COLUMN_PADDING);
  expect(within(screen.getByTestId("lesson-phone-column")).queryByTestId("lesson-support-open")).toBeNull();
});

test("without a FAB the column keeps its old end space", async () => {
  render(<Stage awaitingNext={false} withFab={false} />);
  await act(async () => {});
  expect(screen.queryByTestId("lesson-support-fab-slot")).toBeNull();
  expect(endSpaceOf()).toBe(PHONE_COLUMN_MIN_END_SPACE);
});

test("arming Next scrolls the column to its end (animated), once the new content lays out", async () => {
  const { rerender } = render(<Stage awaitingNext={false} />);
  await act(async () => {});
  expect(scrollToEnd).not.toHaveBeenCalled();
  rerender(<Stage awaitingNext />);
  expect(scrollToEnd).toHaveBeenCalledWith({ animated: true });
  // The Next button's own layout grows the content: reveal again, once.
  fireEvent(screen.getByTestId("lesson-phone-column"), "contentSizeChange", 360, 1200);
  expect(scrollToEnd).toHaveBeenCalledTimes(2);
  fireEvent(screen.getByTestId("lesson-phone-column"), "contentSizeChange", 360, 1210);
  expect(scrollToEnd).toHaveBeenCalledTimes(2);
  // Staying armed never re-scrolls under the learner.
  rerender(<Stage awaitingNext />);
  expect(scrollToEnd).toHaveBeenCalledTimes(2);
  expect(screen.getByTestId("lesson-next")).toBeTruthy();
});

test("under the OS reduce-motion setting the reveal jumps instead of animating", async () => {
  jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(true);
  const { rerender } = render(<Stage awaitingNext={false} />);
  await act(async () => {});
  rerender(<Stage awaitingNext />);
  expect(scrollToEnd).toHaveBeenCalledWith({ animated: false });
});

test("a step that disarms and re-arms reveals again (every scored step)", async () => {
  const { rerender } = render(<Stage awaitingNext />);
  await act(async () => {});
  expect(scrollToEnd).not.toHaveBeenCalled(); // mounting armed is not an edge
  rerender(<Stage awaitingNext={false} />);
  rerender(<Stage awaitingNext />);
  expect(scrollToEnd).toHaveBeenCalledTimes(1);
});
