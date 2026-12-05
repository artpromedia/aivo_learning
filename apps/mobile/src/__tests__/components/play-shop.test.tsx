import * as React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react-native";

jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({
    setScreen: jest.fn(),
    setStageTutor: jest.fn(),
    role: "learner",
    scenario: "populated",
    currentUser: { userId: "learner-1", role: "learner" },
  }),
  useSessionUserId: () => "learner-1",
}));

const mockPurchase = jest.fn();

jest.mock("@mobile/shared", () => {
  const actual = jest.requireActual("@mobile/shared");
  const ok = (data: unknown) => Promise.resolve({ status: "success", data });
  return {
    ...actual,
    api: {
      ...actual.api,
      getEngagementState: () => ok({ currency: { coins: 42 }, xp: 120, streakDays: 5 }),
      listQuestWorlds: () => ok([{ key: "nova-1", tutorKey: "nova", name: "Math Woods", description: "Explore numbers", chapters: 3 }]),
      listChallenges: () =>
        ok([
          { id: "ch-1", title: "Fraction Sprint", challengeType: "DAILY", subject: "Math", status: "IN_PROGRESS" },
        ]),
      purchaseShopItem: (...args: unknown[]) => mockPurchase(...args),
    },
  };
});

import { Play } from "@mobile/screens/Play";

describe("B6 (RT-15): Play screen removes broken shop, leaderboard, streak and localizes enums", () => {
  beforeEach(() => {
    mockPurchase.mockClear();
  });

  it("shows coin balance and quests, hides shop and sibling leaderboard/streak, and localizes challenge enums", async () => {
    render(<Play />);

    // Coin balance is visible
    expect(await screen.findByText("42")).toBeTruthy();

    // No shop tab or leaderboard/stars tab
    expect(screen.queryByTestId("play-tab-shop")).toBeNull();
    expect(screen.queryByTestId("play-tab-leaderboard")).toBeNull();
    expect(screen.queryByText(/day streak/i)).toBeNull();
    expect(screen.queryByText(/\bXP\b/)).toBeNull();

    // Switch to Challenges and verify raw enums are NOT shown
    fireEvent.press(screen.getByTestId("play-tab-challenges"));
    await waitFor(() => expect(screen.getByText("Fraction Sprint")).toBeTruthy());
    expect(screen.queryByText(/IN_PROGRESS/)).toBeNull();
    expect(screen.queryByText(/DAILY/)).toBeNull();
    expect(screen.getByText("Daily · Math · In progress")).toBeTruthy();
    expect(mockPurchase).not.toHaveBeenCalled();
  });
});
