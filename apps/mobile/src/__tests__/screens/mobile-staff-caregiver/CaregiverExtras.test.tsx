import * as React from "react";
import { render, screen } from "@testing-library/react-native";
import { mockUseData, readError, readLoading, readSuccess, resetTestState } from "./test-utils";
import { CaregiverAssignments, CaregiverGoals } from "@mobile/screens/CaregiverExtras";

jest.mock("@mobile/useData", () => ({
  useData: (...args: unknown[]) => require("./test-utils").mockUseData(...args),
}));
jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({ ...require("./test-utils").mockAppState, role: "parent", currentUser: { userId: "parent-1" } }),
  useRouteIntent: () => null,
}));
jest.mock("@mobile/components/LearnerPicker", () => ({
  useGuardianLearners: () => ({
    scope: "parent",
    list: [{ id: "learner-1", firstName: "Maya" }],
    active: { id: "learner-1", firstName: "Maya" },
    activeId: "learner-1",
    setActiveLearnerId: jest.fn(),
    mustChoose: false,
    noAccess: false,
    loading: false,
    permitted: true,
    can: () => true,
  }),
  LearnerSwitcher: () => null,
  ScopeGate: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
jest.mock("@mobile/i18n", () => ({
  useTranslations: (namespace: string) => (key: string) => `${namespace}.${key}`,
  useLocale: () => ({ locale: "en", layoutDirection: "ltr" }),
}));
jest.mock("@mobile/shared", () => ({ api: new Proxy({}, { get: () => jest.fn() }) }));

describe("CaregiverExtras", () => {
  beforeEach(resetTestState);

  it("renders synthetic assignments and reports read failures as unavailable", () => {
    mockUseData
      .mockReturnValueOnce(readSuccess({ skills: [] }))
      .mockReturnValueOnce(readSuccess([]))
      .mockReturnValueOnce(readSuccess([]))
      .mockReturnValueOnce(readSuccess({ channels: {} }))
      .mockReturnValueOnce(readSuccess([{ id: "assignment-1", title: "Read together", subject: "Literacy" }]));
    const view = render(<CaregiverAssignments />);
    expect(screen.getByText("Read together")).toBeTruthy();

    mockUseData
      .mockReturnValueOnce(readSuccess({ skills: [] }))
      .mockReturnValueOnce(readSuccess([]))
      .mockReturnValueOnce(readSuccess([]))
      .mockReturnValueOnce(readSuccess({ channels: {} }))
      .mockReturnValueOnce(readError());
    view.rerender(<CaregiverAssignments />);
    expect(screen.getByText("mobileFoundation.unavailableTitle")).toBeTruthy();
  });

  it("shows a confirmed empty goals state and loading for an unresolved IEP read", () => {
    mockUseData
      .mockReturnValueOnce(readSuccess({ skills: [] }))
      .mockReturnValueOnce(readSuccess([]))
      .mockReturnValueOnce(readSuccess([]))
      .mockReturnValueOnce(readSuccess({ channels: {} }))
      .mockReturnValueOnce(readSuccess({ goals: [] }))
      .mockReturnValueOnce(readSuccess(null));
    const view = render(<CaregiverGoals />);
    expect(screen.getByText("mobileFoundation.emptyTitle")).toBeTruthy();

    mockUseData
      .mockReturnValueOnce(readSuccess({ skills: [] }))
      .mockReturnValueOnce(readSuccess([]))
      .mockReturnValueOnce(readSuccess([]))
      .mockReturnValueOnce(readSuccess({ channels: {} }))
      .mockReturnValueOnce(readLoading())
      .mockReturnValueOnce(readSuccess(null));
    view.rerender(<CaregiverGoals />);
    expect(screen.getByText("mobileFoundation.loadingTitle")).toBeTruthy();
  });
});
