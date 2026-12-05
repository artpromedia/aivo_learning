import * as React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { ProvisionLearner } from "@mobile/screens/ProvisionLearner";

jest.mock("@mobile/AppContext", () => ({ useApp: () => ({ setScreen: jest.fn(), registerNavGuard: () => () => {} }) }));
jest.mock("@mobile/i18n", () => ({
  useTranslations: (namespace: string) => (key: string) => `${namespace}.${key}`,
  useLocale: () => ({ locale: "en", layoutDirection: "ltr" }),
}));
jest.mock("@mobile/shared", () => ({
  api: {
    previewCurriculum: jest.fn(() => new Promise(() => {})),
    provisionLearner: jest.fn(),
  },
}));

const mockApi = require("@mobile/shared").api as {
  previewCurriculum: jest.Mock;
  provisionLearner: jest.Mock;
};

describe("ProvisionLearner", () => {
  it("renders the learner and guardian form and reports a failed write", async () => {
    mockApi.provisionLearner.mockResolvedValue({ status: "error", error: { code: "UNAVAILABLE" } });
    render(<ProvisionLearner />);
    expect(screen.getByText("mobile.pages.provisionLearner.title")).toBeTruthy();

    expect(screen.getByTestId("provision-learner-submit").props.accessibilityState.disabled).toBe(true);
    fireEvent.changeText(screen.getByTestId("provision-learner-name"), "Maya Chen");
    fireEvent.changeText(screen.getByTestId("provision-learner-guardian-email"), "invalid-email");
    expect(screen.getByText("mobile.pages.provisionLearner.invalidEmail")).toBeTruthy();
    expect(screen.getByTestId("provision-learner-submit").props.accessibilityState.disabled).toBe(true);
    fireEvent.changeText(screen.getByTestId("provision-learner-guardian-email"), "parent@example.test");
    expect(screen.getByTestId("provision-learner-submit").props.accessibilityState.disabled).toBe(false);
    for (const id of ["provision-learner-name", "provision-learner-guardian-email"]) {
      expect(screen.getByTestId(id).props.value).toBeUndefined();
      expect(screen.getByTestId(id).props.defaultValue).toBe("");
    }
    fireEvent.press(screen.getByTestId("provision-learner-submit"));
    await waitFor(() => expect(screen.getByText("mobile.pages.provisionLearner.provisionFailed")).toBeTruthy());
    expect(mockApi.provisionLearner).toHaveBeenCalledWith(expect.objectContaining({
      name: "Maya Chen",
      guardianEmail: "parent@example.test",
      country: undefined,
    }));
  });

  it("remounts empty native inputs when adding another learner", async () => {
    mockApi.provisionLearner.mockResolvedValue({
      status: "success",
      data: { learner: { id: "synthetic-learner", name: "Maya Chen" } },
    });
    render(<ProvisionLearner />);
    fireEvent.changeText(screen.getByTestId("provision-learner-name"), "Maya Chen");
    fireEvent.changeText(screen.getByTestId("provision-learner-guardian-email"), "parent@example.test");
    fireEvent.press(screen.getByTestId("provision-learner-submit"));
    await waitFor(() => expect(screen.getByText("mobile.pages.provisionLearner.addAnother")).toBeTruthy());
    fireEvent.press(screen.getByText("mobile.pages.provisionLearner.addAnother"));
    for (const id of ["provision-learner-name", "provision-learner-guardian-email"]) {
      expect(screen.getByTestId(id).props.value).toBeUndefined();
      expect(screen.getByTestId(id).props.defaultValue).toBe("");
    }
    expect(screen.getByTestId("provision-learner-submit").props.accessibilityState.disabled).toBe(true);
  });
});
