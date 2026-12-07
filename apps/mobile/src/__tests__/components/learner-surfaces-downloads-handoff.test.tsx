import * as React from "react";
import { Platform } from "react-native";
import { render, screen, fireEvent, waitFor } from "@testing-library/react-native";

const mockNavigate = jest.fn();
let mockRole: "learner" | "teacher" = "learner";
let mockIntent: unknown = null;

jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({
    role: mockRole,
    scenario: "populated",
    intent: mockIntent,
    currentUser: { userId: "learner-uuid-999", role: mockRole },
    navigate: mockNavigate,
    goBack: jest.fn(),
    canGoBack: false,
    setScreen: jest.fn(),
  }),
  useSessionUserId: () => "learner-uuid-999",
  useLearnerApiId: () => "learner-uuid-999",
}));

jest.mock("@mobile/shared", () => {
  const actual = jest.requireActual("@mobile/shared");
  const ok = (data: unknown) => Promise.resolve({ status: "success", data });
  return {
    ...actual,
    api: {
      ...actual.api,
      getLearnerSurfaces: () =>
        ok({
          state: "ready",
          attemptId: "att-1",
          taskVersion: 1,
          task: { taskId: "task-1" },
          problem: "Place 1/2",
          ticks: ["0", "1/2", "1"],
          inputMethods: [{ icon: "✏️", label: "Touch" }],
        }),
    },
  };
});

jest.mock("@mobile/lib/learning-experience/capabilities", () => ({
  useLearningExperienceAvailability: () => true,
}));

jest.mock("@mobile/lib/learning-experience/api", () => ({
  getOfflineCatalog: jest.fn(async () => ({
    ok: true,
    data: {
      packages: [
        {
          packageId: "pkg-1",
          packageKey: "pkg-1",
          version: 1,
          title: "Fractions pack",
          objectives: [],
          languages: ["en"],
          accessModes: ["practice"],
          totalBytes: 2_097_152,
          worksOffline: ["practice"],
          notAvailableOffline: [],
          localFeedback: "practice_only",
        },
      ],
    },
  })),
  getOfflineManifestKeys: jest.fn(async () => ({ ok: true, data: { keys: [] } })),
  createOfflineGrant: jest.fn(async () => ({ ok: true, data: {} })),
  markOfflineGrantReady: jest.fn(async () => ({ ok: true, data: {} })),
  contactOfflineGrant: jest.fn(async () => ({ ok: true, data: { status: "ready" } })),
  reconcileOfflineGrant: jest.fn(async () => ({ ok: true, data: {} })),
  removeOfflineGrant: jest.fn(async () => ({ ok: true, data: {} })),
  completeOfflineSession: jest.fn(async () => ({ ok: true, data: {} })),
}));

jest.mock("@mobile/lib/offline", () => ({
  currentDurableAccount: () => "account-1",
}));

jest.mock("@mobile/lib/learning-experience/persistence", () => {
  const now = Date.now();
  const record = {
    accountId: "account-1",
    packageId: "pkg-1",
    version: "1",
    grantStatus: "ready",
    lastAuthorizedAt: new Date(now).toISOString(),
    status: { state: "ready" },
    manifest: {
      packageId: "pkg-1",
      notAfter: new Date(now + 86_400_000).toISOString(),
      serverTime: new Date(now).toISOString(),
      policy: { maxOfflineHours: 168, rollbackToleranceSeconds: 300 },
      languages: ["en"],
      objectives: [{ label: "Fractions" }],
    },
  };
  return {
    getOrCreateOfflineDeviceId: jest.fn(async () => "device-1"),
    offlinePackageStore: {
      list: jest.fn(async () => [record]),
      get: jest.fn(async () => record),
      put: jest.fn(async () => undefined),
      save: jest.fn(async () => undefined),
      remove: jest.fn(async () => undefined),
    },
    offlineOperationStore: {
      list: jest.fn(async () => []),
    },
  };
});

jest.mock("@mobile/lib/learning-experience/offlinePackages", () => {
  const actual = jest.requireActual("@mobile/lib/learning-experience/offlinePackages");
  return {
    ...actual,
    offlinePackageDownloadsAvailable: () => true,
  };
});

jest.mock("expo-web-browser", () => ({
  openBrowserAsync: jest.fn(async () => ({ type: "opened" })),
  getCustomTabsSupportingBrowsersAsync: jest.fn(async () => ({ preferredBrowserPackage: "com.android.chrome" })),
}));

import { LearnerSurfaces } from "@mobile/screens/LearnerSurfaces";
import { LearnerDownloadsLifecycle } from "@mobile/screens/LearnerDownloads";
import { WebHandoff } from "@mobile/screens/WebHandoff";

describe("B8 (RT-17, RT-18, RT-19): child-safe LearnerSurfaces, LearnerDownloads, and WebHandoff", () => {
  beforeEach(() => {
    mockRole = "learner";
    mockIntent = null;
    mockNavigate.mockClear();
    Platform.OS = "ios";
  });

  it("RT-17: LearnerSurfaces renders no /api/ path and no learner id", async () => {
    const ui = render(<LearnerSurfaces />);
    await waitFor(() => expect(screen.getByText(/notebook/i)).toBeTruthy());
    const serialized = JSON.stringify(ui.toJSON());
    expect(serialized).not.toContain("/api/");
    expect(serialized).not.toContain("learner-uuid-999");
  });

  it("RT-18: LearnerDownloads ready package shows formatted size, 'Saved for later', and no 'Try again'", async () => {
    render(<LearnerDownloadsLifecycle verifier={jest.fn(async () => true)} />);
    await waitFor(() => expect(screen.getByText("Saved for later")).toBeTruthy(), { timeout: 1500 });

    expect(screen.getByText("Fractions pack")).toBeTruthy();
    expect(screen.getByText(/2 MB/)).toBeTruthy();
    expect(screen.queryByText(/2097152/)).toBeNull();
    expect(screen.queryByText(/Available in the Aivo app/i)).toBeNull();
    expect(screen.queryByText(/Try again/i)).toBeNull();
  });

  it("RT-19: WebHandoff in learner role shows child-safe card with Back to Today and no learner id", () => {
    mockRole = "learner";
    mockIntent = {
      canonicalPath: "/learner/enrichment/solar-system",
      role: "learner",
      screen: "web-handoff",
      params: { learnerId: "learner-uuid-999" },
      query: { learner: "learner-uuid-999" },
      fragment: null,
      source: "internal_link",
      receivedAt: Date.now(),
    };
    const ui = render(<WebHandoff />);
    expect(screen.getByTestId("web-handoff-learner")).toBeTruthy();
    expect(screen.getAllByText(/This one is on the computer\. Ask a grown-up\./i).length).toBeGreaterThan(0);
    expect(JSON.stringify(ui.toJSON())).not.toContain("learner-uuid-999");

    fireEvent.press(screen.getByTestId("web-handoff-learner-home"));
    expect(mockNavigate).toHaveBeenCalledWith("home", { mode: "reset" });
  });
});
