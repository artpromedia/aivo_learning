import * as React from "react";
import { AccessibilityInfo, Pressable, ScrollView, StyleSheet, Text } from "react-native";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";

/**
 * Small-phone lesson reachability (mobile E2E P06). Nightly 35815707186's
 * small-phone-api30 lane (accessibility font) showed a scored step whose
 * Next button [47,1499][1033,1637] was partly overlapped by the floating
 * Support FAB [713,1605][1038,1752] at the end of a column that ended with a
 * fixed 96pt of space — a real visual overlap. (The E2E step that FAILED
 * there was the flow's centring reveal of that end-of-column Next, a harness
 * selector/scroll defect fixed in the flow; Maestro saw Next 100% visible.)
 * The phone lesson frame fixes the overlap itself:
 *   1. sizes the column's end space from the FAB's MEASURED footprint (inset
 *      + edge gap + height) plus a clearance gap, so scrolled to the end the
 *      last control is fully above the FAB — at any inset and any font scale;
 *   2. scrolls to the end when the advance control arms, animated or not per
 *      the OS reduce-motion setting.
 */
import {
  FAB_CLEARANCE,
  FAB_EDGE_GAP,
  FAB_HEIGHT_ESTIMATE,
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

const fabBottomOf = () => StyleSheet.flatten(screen.getByTestId("lesson-support-fab-slot").props.style).bottom as number;

const layoutFab = (height: number) =>
  fireEvent(screen.getByTestId("lesson-support-fab-slot"), "layout", {
    nativeEvent: { layout: { x: 0, y: 0, width: 160, height } },
  });

beforeEach(() => {
  scrollToEnd.mockClear();
  jest.spyOn(AccessibilityInfo, "isReduceMotionEnabled").mockResolvedValue(false);
});

afterEach(() => jest.restoreAllMocks());

test("end space: never below the old floor, and always clears the FAB footprint plus a gap", () => {
  expect(phoneColumnEndSpace(0, null)).toBe(PHONE_COLUMN_MIN_END_SPACE);
  // The default-font FAB at no inset still fits the old 96pt floor.
  expect(phoneColumnEndSpace(0, FAB_HEIGHT_ESTIMATE)).toBe(Math.max(96, FAB_EDGE_GAP + FAB_HEIGHT_ESTIMATE + FAB_CLEARANCE));
  // A home-indicator inset or a large-font FAB grows it past the fixed 96.
  expect(phoneColumnEndSpace(34, 56)).toBe(34 + FAB_EDGE_GAP + 56 + FAB_CLEARANCE);
  expect(phoneColumnEndSpace(0, 90)).toBe(FAB_EDGE_GAP + 90 + FAB_CLEARANCE);
  for (const [inset, h] of [[0, 56], [34, 56], [0, 90], [34, 90], [48, 120]]) {
    const end = phoneColumnEndSpace(inset, h);
    // Scrolled to the end, the last control's bottom edge sits `end` above
    // the viewport bottom; the FAB's top edge sits inset + gap + h above it.
    expect(end - (inset + FAB_EDGE_GAP + h)).toBeGreaterThanOrEqual(FAB_CLEARANCE);
  }
});

test("the rendered column ends clear of the MEASURED FAB, at the device's safe-area inset", async () => {
  render(<Stage awaitingNext={false} bottom={34} />);
  await act(async () => {});
  expect(fabBottomOf()).toBe(34 + FAB_EDGE_GAP);
  expect(endSpaceOf()).toBe(phoneColumnEndSpace(34, FAB_HEIGHT_ESTIMATE));
  // Large Dynamic Type / font scale: the pill measures taller.
  layoutFab(92);
  expect(endSpaceOf()).toBe(34 + FAB_EDGE_GAP + 92 + FAB_CLEARANCE);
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
