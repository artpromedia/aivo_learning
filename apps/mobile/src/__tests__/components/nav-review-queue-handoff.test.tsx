import * as React from "react";
import { fireEvent, render } from "@testing-library/react-native";
import { nativeDestinations } from "@aivo/nav-registry";

const mockNavigate = jest.fn();
let mockIntent: unknown = null;

jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({
    role: "teacher",
    activeTab: "home",
    intent: mockIntent,
    currentUser: { userId: "teacher-1", role: "teacher", firstName: "Pat", lastName: "Lee" },
    navigate: mockNavigate,
    goBack: jest.fn(),
    canGoBack: false,
  }),
}));

jest.mock("@mobile/navigation/navBadges", () => ({
  useNavBadge: () => null,
}));

jest.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 0, left: 0 }),
  SafeAreaInsetsContext: require("react").createContext({ top: 0, right: 0, bottom: 0, left: 0 }),
}));

import { NavSheet } from "@mobile/components/navchrome";
import { WebHandoff } from "@mobile/screens/WebHandoff";

describe("B15 (RT-38): Teacher Review queue label & web-handoff intent", () => {
  beforeEach(() => {
    mockNavigate.mockClear();
    mockIntent = null;
  });

  it("renders 'Review queue' in the teacher More sheet and passes canonicalPath intent to web-handoff", () => {
    const dest = nativeDestinations("teacher").find((d) => d.nativeLabelKey === "mobile.nav.reviewQueue");
    expect(dest).toBeTruthy();

    const ui = render(<NavSheet role="teacher" open onClose={jest.fn()} />);
    const row = ui.getByText("Review queue");
    expect(row).toBeTruthy();
    expect(ui.queryByText(/Unavailable/i)).toBeNull();

    fireEvent.press(row);
    expect(mockNavigate).toHaveBeenCalledWith("web-handoff", {
      intent: expect.objectContaining({
        canonicalPath: dest!.route,
        role: "teacher",
        screen: "web-handoff",
      }),
    });
  });

  it("knows every web-handoff destination in the nav registry", () => {
    // navchrome.tsx writes each web-handoff path out for the route-intent
    // audit; a new registry row must be added there too or it gets no intent.
    const roles = ["learner", "parent", "teacher", "therapist", "caregiver"] as const;
    const routes = roles.flatMap((r) => nativeDestinations(r).filter((d) => d.mobileScreen === "web-handoff").map((d) => d.route));
    expect([...new Set(routes)]).toEqual(["/teacher/review-queue"]);
  });

  it("WebHandoff handles null intent safely without crashing", () => {
    mockIntent = null;
    const ui = render(<WebHandoff />);
    const btn = ui.getByLabelText("Open in browser");
    expect(btn.props.accessibilityState?.disabled ?? btn.props.disabled).toBe(true);
  });
});
