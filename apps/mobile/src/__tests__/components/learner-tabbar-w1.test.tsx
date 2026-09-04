import * as React from "react";
import { render, screen, fireEvent } from "@testing-library/react-native";

/**
 * Learner tab bar, Aivo redesign W1 §6. The bar derives from the ONE nav
 * registry: four labeled tabs (Home / Stages / My work / Rewards after the
 * W1 tab swap, where rewards took phone tab 4) plus the PINNED Calm
 * regulation control rendered from its own registry row (id "calm"), not
 * from any hand-maintained list.
 *
 * Slot 3 is "work" rather than "homework" since design handoff D10: synced
 * classwork and AIVO homework are one destination now, so the tab that used
 * to open homework alone opens the merged list.
 */

const mockNavigate = jest.fn();

jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({
    navigate: mockNavigate,
    activeTab: "home",
    scenario: "populated",
    currentUser: { userId: "l-1", role: "learner" },
  }),
}));

jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

import { LearnerTabBar } from "@mobile/components/navchrome";
import { phoneTabs, nativeDestinations } from "@aivo/nav-registry";

beforeEach(() => mockNavigate.mockClear());

test("the four labeled tabs are the registry's phone tabs — Rewards holds slot 4, Calm none", () => {
  const tabs = phoneTabs("learner", "native").map((d) => d.id);
  expect(tabs).toEqual(["home", "tutors", "work", "rewards"]);
  // Calm is registry-owned but NOT a numbered tab (the pinned control).
  const calm = nativeDestinations("learner").find((d) => d.id === "calm");
  expect(calm?.phoneTab).toBeNull();

  render(<LearnerTabBar />);
  for (const d of phoneTabs("learner", "native")) {
    expect(screen.getByTestId(`nav-tab-${d.mobileScreen}`)).toBeTruthy();
  }
  // No More tab on the learner bar (W1 §6: exactly four items + Calm).
  expect(screen.queryByTestId("nav-tab-more")).toBeNull();
});

test("the pinned Calm control renders from the registry row and navigates to its screen", () => {
  render(<LearnerTabBar />);
  const calm = screen.getByTestId("learner-tab-calm");
  fireEvent.press(calm);
  expect(mockNavigate).toHaveBeenCalledWith("calm");
});

test("tapping a labeled tab navigates to its registry screen id", () => {
  render(<LearnerTabBar />);
  fireEvent.press(screen.getByTestId("nav-tab-tutors"));
  expect(mockNavigate).toHaveBeenCalledWith("tutors");
});
