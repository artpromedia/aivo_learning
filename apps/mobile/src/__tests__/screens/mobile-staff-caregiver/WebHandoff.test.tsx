import * as React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { AppState, Linking, type AppStateStatus } from "react-native";
import { api } from "@mobile/shared";

const mockApp = {
  currentUser: { userId: "teacher-1" },
  role: "teacher",
  intent: { params: { path: "/teacher/review-queue?learner=learner-1" }, query: {}, learnerContext: undefined },
  goBack: jest.fn(),
  canGoBack: true,
  navigate: jest.fn(),
};

jest.mock("@mobile/AppContext", () => ({ useApp: () => mockApp }));
jest.mock("@mobile/shared", () => ({ api: { createWebHandoff: jest.fn(), getWebHandoff: jest.fn() } }));
jest.mock("@mobile/i18n", () => ({
  useTranslations: (namespace: string) => (key: string, values?: Record<string, string>) => `${namespace}.${key}${values?.time ? " " + values.time : ""}`,
  useLocale: () => ({ locale: "en", layoutDirection: "ltr" }),
}));

import { WebHandoff } from "@mobile/screens/WebHandoff";

const create = jest.mocked(api.createWebHandoff);
const get = jest.mocked(api.getWebHandoff);
const id = "00000000-0000-4000-8000-000000000001";
const pending = { id, destination: "/teacher/review-queue?learner=learner-1", status: "pending" as const,
  issuedAt: "2026-10-01T10:00:00.000Z", expiresAt: "2026-10-01T10:30:00.000Z", completedAt: null };
const completed = { ...pending, status: "completed" as const, completedAt: "2026-10-01T10:01:00.000Z" };
let foreground: (state: AppStateStatus) => void;
beforeEach(() => {
  jest.clearAllMocks();
  create.mockReset().mockResolvedValue({ status: "success", data: pending });
  get.mockReset().mockResolvedValue({ status: "success", data: pending });
  jest.spyOn(Linking, "openURL").mockResolvedValue(undefined);
  jest.spyOn(AppState, "addEventListener").mockImplementation((_event, listener) => {
    foreground = listener;
    return { remove: jest.fn() };
  });
  mockApp.intent.params.path = "/teacher/review-queue?learner=learner-1";
});
afterEach(() => jest.restoreAllMocks());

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

  it("creates a pending receipt before opening with the UUID callback, never confirms from browser success", async () => {
    render(<WebHandoff />);
    fireEvent.press(screen.getByRole("button", { name: "mobile.pages.webHandoff.open" }));
    expect(await screen.findByText("mobile.pages.webHandoff.pending")).toBeTruthy();
    await waitFor(() => expect(Linking.openURL).toHaveBeenCalledWith(`https://aivolearning.com/teacher/review-queue?learner=learner-1&handoff=${id}`));
    expect(create).toHaveBeenCalledWith(pending.destination);
    expect(screen.queryByText(/mobile.pages.webHandoff.confirmed/)).toBeNull();
  });

  it("confirms only after the server reports completed and displays its timestamp", async () => {
    get.mockResolvedValue({ status: "success", data: completed });
    render(<WebHandoff />);
    fireEvent.press(screen.getByRole("button", { name: "mobile.pages.webHandoff.open" }));
    fireEvent.press(await screen.findByRole("button", { name: "mobile.pages.webHandoff.checkAgain" }));
    expect(await screen.findByText(`mobile.pages.webHandoff.confirmed ${new Date(completed.completedAt).toLocaleString()}`)).toBeTruthy();
    expect(get).toHaveBeenCalledWith(id);
  });

  it.each([{ status: "error" as const, error: { code: "NETWORK", message: "" } }, { status: "success" as const }])("opens the plain destination when creation fails or has no data: %j", async (failure) => {
    create.mockResolvedValue(failure);
    render(<WebHandoff />);
    fireEvent.press(screen.getByRole("button", { name: "mobile.pages.webHandoff.open" }));
    expect(await screen.findByText("mobile.pages.webHandoff.confirmationUnavailable")).toBeTruthy();
    await waitFor(() => expect(Linking.openURL).toHaveBeenCalledWith("https://aivolearning.com" + pending.destination));
    expect(screen.queryByText("mobile.pages.webHandoff.pending")).toBeNull();
    expect(screen.queryByText(/mobile.pages.webHandoff.confirmed/)).toBeNull();
    create.mockResolvedValue({ status: "success", data: pending });
    fireEvent.press(await screen.findByRole("button", { name: "mobile.pages.webHandoff.confirmationRetry" }));
    expect(await screen.findByText("mobile.pages.webHandoff.pending")).toBeTruthy();
    expect(create).toHaveBeenCalledTimes(2);
  });

  it.each([{ status: "error" as const, error: { code: "NETWORK", message: "" } }, { status: "success" as const }])("shows unavailable on a failed or empty read and retries: %j", async (failure) => {
    get.mockResolvedValueOnce(failure).mockResolvedValueOnce({ status: "success", data: completed });
    render(<WebHandoff />);
    fireEvent.press(screen.getByRole("button", { name: "mobile.pages.webHandoff.open" }));
    fireEvent.press(await screen.findByRole("button", { name: "mobile.pages.webHandoff.checkAgain" }));
    expect(await screen.findByText("mobile.pages.webHandoff.confirmationUnavailable")).toBeTruthy();
    expect(screen.queryByText("mobile.pages.webHandoff.pending")).toBeNull();
    expect(screen.queryByText(/mobile.pages.webHandoff.confirmed/)).toBeNull();
    fireEvent.press(screen.getByRole("button", { name: "mobile.pages.webHandoff.confirmationRetry" }));
    expect(await screen.findByText(/mobile.pages.webHandoff.confirmed/)).toBeTruthy();
    expect(get).toHaveBeenCalledTimes(2);
  });

  it("renders expired only from the server and allows a new browser handoff", async () => {
    get.mockResolvedValue({ status: "success", data: { ...pending, status: "expired" } });
    render(<WebHandoff />);
    fireEvent.press(screen.getByRole("button", { name: "mobile.pages.webHandoff.open" }));
    fireEvent.press(await screen.findByRole("button", { name: "mobile.pages.webHandoff.checkAgain" }));
    expect(await screen.findByText("mobile.pages.webHandoff.expired")).toBeTruthy();
    expect(screen.queryByText(/mobile.pages.webHandoff.confirmed/)).toBeNull();
    expect(screen.getByRole("button", { name: "mobile.pages.webHandoff.open" }).props.accessibilityState?.disabled).toBe(false);
  });

  it("refreshes a pending receipt on foreground without extra taps", async () => {
    get.mockResolvedValue({ status: "success", data: completed });
    render(<WebHandoff />);
    fireEvent.press(screen.getByRole("button", { name: "mobile.pages.webHandoff.open" }));
    await screen.findByText("mobile.pages.webHandoff.pending");
    await act(async () => foreground("active"));
    expect(await screen.findByText(/mobile.pages.webHandoff.confirmed/)).toBeTruthy();
    expect(get).toHaveBeenCalledTimes(1);
    await act(async () => foreground("active"));
    expect(get).toHaveBeenCalledTimes(1);
  });
});
