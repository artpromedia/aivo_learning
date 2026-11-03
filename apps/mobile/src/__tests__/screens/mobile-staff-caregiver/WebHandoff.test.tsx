import * as React from "react";
import { render, screen } from "@testing-library/react-native";

const mockApp = {
  currentUser: { userId: "teacher-1" },
  role: "teacher",
  intent: { params: { path: "/teacher/review-queue?learner=learner-1" }, query: {}, learnerContext: undefined },
  goBack: jest.fn(),
  canGoBack: true,
  navigate: jest.fn(),
};

jest.mock("@mobile/AppContext", () => ({ useApp: () => mockApp }));
jest.mock("@mobile/i18n", () => ({
  useTranslations: (namespace: string) => (key: string) => `${namespace}.${key}`,
  useLocale: () => ({ locale: "en", layoutDirection: "ltr" }),
}));

import { WebHandoff } from "@mobile/screens/WebHandoff";

describe("WebHandoff", () => {
  it("shows a validated handoff as a browser launch, not completion", () => {
    render(<WebHandoff />);
    expect(screen.getByTestId("web-handoff")).toBeTruthy();
    expect(screen.getByText("mobile.pages.webHandoff.open")).toBeTruthy();
    expect(screen.queryByText("mobile.pages.webHandoff.opened")).toBeNull();
  });

  it("does not offer a launch for an unsupported destination", () => {
    mockApp.intent.params.path = "/admin/users";
    const view = render(<WebHandoff />);
    expect(screen.getByText("mobile.pages.webHandoff.unavailable")).toBeTruthy();
    expect(screen.getByRole("button", { name: "mobile.pages.webHandoff.open" }).props.accessibilityState?.disabled).toBe(true);
    view.unmount();
    mockApp.intent.params.path = "/teacher/review-queue?learner=learner-1";
  });
});
