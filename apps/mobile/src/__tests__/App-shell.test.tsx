import * as React from "react";
import { render, screen } from "@testing-library/react-native";
import { LearnerAppLayout } from "@mobile/components/LearnerAppLayout";
import { TutorStage } from "@mobile/screens/TutorStage";

const mockStageMounts = { count: 0 };
const theme = {
  id: "early",
  nameKey: "theme",
  bandKey: "band",
  dark: false,
  bg: "#fff",
  surface: "#fff",
  card: "#fff",
  cardBorder: "#ddd",
  text: "#111",
  textMuted: "#666",
  accent: "#7357c8",
  radius: 16,
  pace: 1,
} as const;

jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({ canGoBack: false }),
}));
jest.mock("@mobile/components/NavChromeBits", () => ({
  NavGuardDialog: () => null,
  BackButton: () => null,
}));
jest.mock("@mobile/components/FocusSessionChrome", () => ({ FocusBlockedCard: () => null }));
jest.mock("@mobile/components/LearnerHeader", () => ({ LearnerHeader: () => null }));
jest.mock("@mobile/components/navchrome", () => {
  const { Text } = jest.requireActual("react-native");
  return {
    NavRail: () => <Text testID="nav-rail">rail</Text>,
    LearnerTabBar: () => <Text testID="learner-tab-bar">tabs</Text>,
  };
});
jest.mock("@mobile/components/ErrorBoundary", () => ({
  ErrorBoundary: ({ children }: { children: React.ReactNode }) => children,
}));

jest.mock("@mobile/screens/TutorStage", () => {
  const React = jest.requireActual("react");
  const { Text } = jest.requireActual("react-native");
  return {
    TutorStage: () => {
      React.useEffect(() => {
        mockStageMounts.count += 1;
        return () => {};
      }, []);
      return <Text testID="tutor-stage-instance">stage</Text>;
    },
  };
});

test("lesson stage stays mounted while width and navigation slots change", () => {
  let width = 700;
  const body = <TutorStage />;
  const layout = (showNav: boolean) => (
    <LearnerAppLayout
      tablet={width >= 820}
      showNav={showNav}
      lessonMode
      theme={theme}
      screen="stage"
      body={body}
      contentMaxWidth={760}
    />
  );
  const view = render(layout(true));

  expect(screen.getByTestId("auth-signed-in-shell")).toBeTruthy();
  expect(screen.queryByTestId("nav-rail")).toBeNull();
  expect(screen.queryByTestId("learner-tab-bar")).toBeNull();

  width = 900;
  view.rerender(layout(true));
  expect(screen.getByTestId("nav-rail")).toBeTruthy();
  expect(screen.getByTestId("tutor-stage-instance")).toBeTruthy();

  view.rerender(layout(false));
  expect(screen.queryByTestId("nav-rail")).toBeNull();
  expect(screen.getByTestId("tutor-stage-instance")).toBeTruthy();
  expect(mockStageMounts.count).toBe(1);
});

test("non-lesson shell keeps its scroll test id and learner navigation slots", () => {
  const view = render(
    <LearnerAppLayout
      tablet={false}
      showNav
      lessonMode={false}
      theme={theme}
      screen="home"
      body={<React.Fragment />}
      contentMaxWidth={1040}
    />,
  );

  expect(screen.getByTestId("shell-body-learner")).toBeTruthy();
  expect(screen.getByTestId("learner-tab-bar")).toBeTruthy();

  view.rerender(
    <LearnerAppLayout
      tablet
      showNav
      lessonMode={false}
      theme={theme}
      screen="home"
      body={<React.Fragment />}
      contentMaxWidth={1040}
    />,
  );

  expect(screen.getByTestId("shell-body-learner")).toBeTruthy();
  expect(screen.getByTestId("nav-rail")).toBeTruthy();
  expect(screen.queryByTestId("learner-tab-bar")).toBeNull();
});
