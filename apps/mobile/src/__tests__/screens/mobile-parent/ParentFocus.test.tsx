import * as React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";

const mockUseData = jest.fn();
const mockRequestFocusRelease = jest.fn();
const mockListFocusReleases = jest.fn();
const mockLearner = { id: "learner-1", firstName: "Maya", lastName: "R." };

jest.mock("@mobile/shared", () => {
  const actual = jest.requireActual("@mobile/shared");
  return {
    ...actual,
    api: {
      ...actual.api,
      requestFocusRelease: (...args: unknown[]) => mockRequestFocusRelease(...args),
      listFocusReleases: (...args: unknown[]) => mockListFocusReleases(...args),
    },
  };
});
jest.mock("@mobile/useData", () => ({ useData: (...args: unknown[]) => mockUseData(...args) }));
jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({ setScreen: jest.fn(), role: "parent" }),
  useRouteIntent: () => null,
  useSessionTenantId: () => "tenant-1",
}));
jest.mock("@mobile/components/LearnerPicker", () => ({
  useGuardianLearners: () => ({
    list: [mockLearner],
    active: mockLearner,
    setActiveLearnerId: jest.fn(),
    loading: false,
  }),
}));
jest.mock("@mobile/i18n", () => ({
  useLocale: () => ({ layoutDirection: "ltr", locale: "en" }),
  useTranslations: (namespace: string) => (key: string, params?: Record<string, string>) => {
    if (namespace === "mobileParent" && key === "common.unavailable") return "Unavailable";
    if (namespace === "mobileFoundation" && key === "retry") return "Retry";
    if (namespace === "mobileFoundation" && key === "offline") return "Offline";
    const suffix = params ? `(${Object.entries(params).map(([k, v]) => `${k}=${v}`).join(",")})` : "";
    return `${namespace}.${key}${suffix}`;
  },
}));

import { ParentFocus } from "@mobile/screens/ParentFocus";

const reload = jest.fn();

beforeEach(() => {
  reload.mockClear();
  mockUseData.mockReset();
  mockRequestFocusRelease.mockReset();
  mockListFocusReleases.mockReset();
  mockListFocusReleases.mockResolvedValue({ status: "success", data: [] });
  const reads = [
    {
      status: "success",
      data: { resolution: { granted: false, source: "none", status: "not_purchased", reconciliationDelayed: false } },
      reload,
    },
    { status: "error", error: { code: "NETWORK_ERROR" }, reload },
    { status: "success", data: [], reload },
    { status: "error", error: { code: "SERVICE_UNREACHABLE" }, reload },
  ];
  let index = 0;
  mockUseData.mockImplementation(() => reads[index++]);
});

test("session and pairing read failures do not render false empty states and remain retryable", () => {
  render(<ParentFocus />);

  expect(screen.queryByText("parent.focus.session.noneActive")).toBeNull();
  expect(screen.queryByText("parent.focus.pairing.mintCta")).toBeNull();
  expect(screen.getAllByText("Retry")).toHaveLength(2);
  expect(screen.getByText("Offline")).toBeTruthy();
});

test("releasing a device session asks for confirmation naming the learner and device before sending the request (F15)", async () => {
  mockRequestFocusRelease.mockResolvedValue({
    status: "success",
    data: { id: "rel-1", deviceId: "dev-1", state: "platform_release_verified" },
  });

  const activeSession = {
    id: "sess-1",
    deviceId: "dev-1",
    learnerId: "learner-1",
    sessionType: "tutor_lesson",
    verifiedCapability: "aivoos_verified",
    requestedCapability: "aivoos_verified",
    state: "active",
    startedAt: new Date(Date.now() - 60_000).toISOString(),
    localDeadline: new Date(Date.now() + 20 * 60_000).toISOString(),
  };
  const reads = [
    {
      status: "success",
      data: { resolution: { granted: true, source: "store_addon", status: "active", reconciliationDelayed: false } },
      reload,
    },
    { status: "success", data: { active: [activeSession], history: [] }, reload },
    {
      status: "success",
      data: [
        {
          id: "dev-1",
          name: "Maya's Aivo Pad",
          platform: "android",
          managementMode: "aivo_pad",
          capability: "aivoos_verified",
          capabilityStatus: "verified",
          lastFocusTestPassed: true,
          lastFocusTestAt: new Date().toISOString(),
        },
      ],
      reload,
    },
    { status: "success", data: [], reload },
  ];
  mockUseData.mockReset();
  mockUseData.mockImplementation((loader: () => unknown) => {
    const src = String(loader);
    if (src.includes("getFocusEntitlement")) return reads[0];
    if (src.includes("listFocusSessions")) return reads[1];
    if (src.includes("listFocusDevices")) return reads[2];
    return reads[3];
  });

  const view = render(<ParentFocus />);

  // Pressing the release CTA opens confirmation and does NOT send the request yet.
  fireEvent.press(screen.getByText("parent.focus.release.requestCta"));
  expect(mockRequestFocusRelease).not.toHaveBeenCalled();

  const dialog = await screen.findByTestId("parent-focus-release-confirm-modal");
  expect(dialog).toBeTruthy();
  expect(
    screen.getByText("parent.focus.release.deviceBody(learner=Maya R.,device=Maya's Aivo Pad)"),
  ).toBeTruthy();

  // Canceling keeps the session untouched.
  fireEvent.press(screen.getByTestId("parent-focus-release-cancel"));
  expect(mockRequestFocusRelease).not.toHaveBeenCalled();

  // Opening again and confirming sends the single remote release request.
  fireEvent.press(screen.getByText("parent.focus.release.requestCta"));
  fireEvent.press(await screen.findByTestId("parent-focus-release-confirm"));
  await waitFor(() =>
    expect(mockRequestFocusRelease).toHaveBeenCalledWith("learner-1", "dev-1"),
  );
  view.unmount();
});
