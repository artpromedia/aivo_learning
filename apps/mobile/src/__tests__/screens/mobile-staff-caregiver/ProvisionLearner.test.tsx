import * as React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { ProvisionLearner } from "@mobile/screens/ProvisionLearner";

jest.mock("@mobile/AppContext", () => ({ useApp: () => ({ setScreen: jest.fn() }) }));
jest.mock("@mobile/i18n", () => ({
  useTranslations: (namespace: string) => (key: string) => `${namespace}.${key}`,
  useLocale: () => ({ locale: "en", layoutDirection: "ltr" }),
}));
jest.mock("@mobile/shared", () => ({
  api: {
    previewCurriculum: jest.fn().mockResolvedValue({ status: "success", data: null }),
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

    fireEvent.changeText(screen.getByLabelText("mobile.pages.provisionLearner.learnerName"), "Maya Chen");
    fireEvent.changeText(screen.getByLabelText("mobile.pages.provisionLearner.guardianEmail"), "parent@example.test");
    fireEvent.press(screen.getByText("mobile.pages.provisionLearner.provisionLearner"));
    await waitFor(() => expect(screen.getByText("mobile.pages.provisionLearner.provisionFailed")).toBeTruthy());
  });
});
