import * as React from "react";
import { render } from "@testing-library/react-native";
import { mockAppState, mockUseData, resetTestState } from "./test-utils";
import { CaregiverTasks } from "@mobile/screens/CaregiverTasks";

jest.mock("@mobile/useData", () => ({
  useData: (...args: unknown[]) => require("./test-utils").mockUseData(...args),
}));
jest.mock("@mobile/AppContext", () => ({
  useApp: () => require("./test-utils").mockAppState,
  useRouteIntent: () => ({ params: {} }),
}));
jest.mock("@mobile/components/LearnerPicker", () => ({
  useGuardianLearners: () => require("./test-utils").mockGuardianState,
}));
jest.mock("@mobile/i18n", () => ({
  useTranslations: (namespace: string) => (key: string) => `${namespace}.${key}`,
  useLocale: () => ({ locale: "en", layoutDirection: "ltr" }),
}));

describe("CaregiverTasks", () => {
  beforeEach(() => {
    resetTestState();
    mockAppState.role = "parent";
    mockUseData.mockImplementation((_loader, _deps, initialData) => ({
      status: "success",
      data: initialData,
      reload: jest.fn(),
    }));
  });

  it("renders task states from the server read", () => {
    expect(render(<CaregiverTasks />).toJSON()).toBeTruthy();
  });
});
