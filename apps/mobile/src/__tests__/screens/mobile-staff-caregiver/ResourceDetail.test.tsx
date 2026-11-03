import * as React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { mockUseData, readError, readLoading, readSuccess, resetTestState } from "./test-utils";
import { ResourceDetail } from "@mobile/screens/ResourceDetail";

const mockApi = {
  setResourceSaved: jest.fn(),
};

jest.mock("@mobile/useData", () => ({
  useData: (...args: unknown[]) => require("./test-utils").mockUseData(...args),
}));
jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({ ...require("./test-utils").mockAppState, role: "parent", canGoBack: false }),
  useRouteIntent: () => ({ params: { slug: "reading" } }),
}));
jest.mock("@mobile/i18n", () => ({
  useTranslations: (namespace: string) => {
    const translate = (key: string) => `${namespace}.${key}`;
    Object.assign(translate, { raw: () => undefined });
    return translate;
  },
  useLocale: () => ({ locale: "en" }),
}));
jest.mock("@mobile/shared", () => ({ api: mockApi }));

const detailData = {
  library: [{ key: "reading", title: "Reading together", desc: "A reading guide.", cat: "learningTips" }],
  recommended: [],
  saved: [],
  categories: { learningTips: "Learning tips" },
  cards: [],
};

describe("ResourceDetail", () => {
  beforeEach(() => {
    resetTestState();
    mockApi.setResourceSaved.mockReset();
  });

  it("renders the matched synthetic article and reports save errors", async () => {
    mockUseData.mockReturnValue(readSuccess(detailData));
    mockApi.setResourceSaved.mockResolvedValue({ status: "error", error: { code: "UNAVAILABLE" } });
    render(<ResourceDetail />);
    expect(screen.getByText("Reading together")).toBeTruthy();

    fireEvent.press(screen.getByLabelText("mobileStaffCaregiver.resources.save: Reading together"));
    await waitFor(() => expect(screen.getByText("mobileFoundation.errorTitle")).toBeTruthy());
  });

  it("distinguishes loading, unavailable, and permission reads", () => {
    mockUseData.mockReturnValue(readLoading());
    const view = render(<ResourceDetail />);
    expect(screen.getByText("mobileFoundation.loadingTitle")).toBeTruthy();

    mockUseData.mockReturnValue(readError());
    view.rerender(<ResourceDetail />);
    expect(screen.getByText("mobileFoundation.unavailableTitle")).toBeTruthy();

    mockUseData.mockReturnValue(readError("FORBIDDEN"));
    view.rerender(<ResourceDetail />);
    expect(screen.getByText("mobileFoundation.permissionTitle")).toBeTruthy();
  });
});
