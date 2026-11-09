import * as React from "react";
import { render, screen } from "@testing-library/react-native";
import { mockUseData, readError, readLoading, readSuccess, resetTestState } from "./test-utils";
import { CaregiverIepAdvisory } from "@mobile/screens/CaregiverIepAdvisory";

jest.mock("@mobile/useData", () => ({
  useData: (...args: unknown[]) => require("./test-utils").mockUseData(...args),
}));
jest.mock("@mobile/i18n", () => ({
  useTranslations: (namespace: string) => (key: string) => `${namespace}.${key}`,
  useLocale: () => ({ locale: "en", layoutDirection: "ltr" }),
}));
jest.mock("@mobile/shared", () => ({ api: new Proxy({}, { get: () => jest.fn() }) }));

describe("CaregiverIepAdvisory", () => {
  beforeEach(resetTestState);

  it("shows the observation form and only exposes acknowledgement for a confirmed IEP version", () => {
    mockUseData.mockReturnValue(readSuccess({ currentVersionId: "version-1", lifecycleState: "active" }));
    render(<CaregiverIepAdvisory learnerId="learner-1" />);

    expect(screen.getByLabelText("iep.caregiverAdvisory.observeTitle")).toBeTruthy();
    expect(screen.getByText("iep.caregiverAdvisory.ackButton")).toBeTruthy();
  });

  it("distinguishes loading and permission failures for the IEP read", () => {
    mockUseData.mockReturnValue(readLoading());
    const view = render(<CaregiverIepAdvisory learnerId="learner-1" />);
    expect(screen.getByText("mobileFoundation.loadingTitle")).toBeTruthy();

    mockUseData.mockReturnValue(readError("FORBIDDEN"));
    view.rerender(<CaregiverIepAdvisory learnerId="learner-1" />);
    expect(screen.getByText("mobileFoundation.permissionTitle")).toBeTruthy();
    expect(screen.queryByText("iep.caregiverAdvisory.ackButton")).toBeNull();
  });
});
