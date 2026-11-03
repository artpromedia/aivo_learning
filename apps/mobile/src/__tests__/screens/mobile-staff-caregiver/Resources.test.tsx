import * as React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { mockUseData, readError, readLoading, readSuccess, resetTestState } from "./test-utils";
import { Resources } from "@mobile/screens/Resources";

jest.mock("@mobile/useData", () => ({
  useData: (...args: unknown[]) => require("./test-utils").mockUseData(...args),
}));
jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({ role: "parent", setScreen: jest.fn() }),
}));
jest.mock("@mobile/components/LearnerPicker", () => ({
  useGuardianLearners: () => ({
    scope: "parent",
    list: [{ id: "learner-1", firstName: "Maya" }],
    active: { id: "learner-1", firstName: "Maya" },
    can: () => true,
  }),
}));
jest.mock("@mobile/i18n", () => ({
  useTranslations: (namespace: string) => (key: string) => `${namespace}.${key}`,
  useLocale: () => ({ locale: "en" }),
}));
jest.mock("@mobile/shared", () => ({ api: { setResourceSaved: jest.fn() } }));

const mockApi = require("@mobile/shared").api as { setResourceSaved: jest.Mock };

const library = {
  library: [{ key: "reading", title: "Reading together", desc: "Practice one short story.", cat: "learningTips" }],
  recommended: [],
  saved: [],
  categories: { learningTips: "Learning tips" },
  cards: [],
};

describe("Resources", () => {
  beforeEach(() => {
    resetTestState();
    mockApi.setResourceSaved.mockReset();
  });

  it("renders a synthetic library item and exposes save failures", async () => {
    mockUseData
      .mockReturnValueOnce(readSuccess(library))
      .mockReturnValueOnce(readSuccess([]))
      .mockReturnValueOnce(readSuccess(library))
      .mockReturnValueOnce(readSuccess([]));
    mockApi.setResourceSaved.mockResolvedValue({ status: "error", error: { code: "UNAVAILABLE" } });
    render(<Resources />);

    expect(screen.getByText("Reading together")).toBeTruthy();
    fireEvent.press(screen.getByLabelText("mobileStaffCaregiver.resources.save: Reading together"));
    await waitFor(() => expect(mockApi.setResourceSaved).toHaveBeenCalled());
    await waitFor(() => expect(screen.getByText("mobile.states.errorBody")).toBeTruthy());
  });

  it("renders loading, permission, and confirmed-empty states", () => {
    mockUseData.mockReturnValueOnce(readLoading()).mockReturnValueOnce(readSuccess([]));
    const view = render(<Resources />);
    expect(screen.getByText("mobileFoundation.loadingTitle")).toBeTruthy();

    mockUseData.mockReturnValueOnce(readError("FORBIDDEN")).mockReturnValueOnce(readSuccess([]));
    view.rerender(<Resources />);
    expect(screen.getByText("mobileFoundation.permissionTitle")).toBeTruthy();

    mockUseData.mockReturnValueOnce(readSuccess({ ...library, library: [], recommended: [], saved: [] }))
      .mockReturnValueOnce(readSuccess([]));
    view.rerender(<Resources />);
    expect(screen.getByText("mobileFoundation.emptyTitle")).toBeTruthy();
  });
});
