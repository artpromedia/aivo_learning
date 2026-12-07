/**
 * PR3-P1-07 rendered acceptance: the caregiver reports surface uses the
 * canonical grants resolver — two ACCEPTED grants render the explicit
 * LearnerSwitcher with NO silent first-grant pin; reads start only after an
 * explicit pick; switching re-keys the reads; a denied reports permission
 * never fires the reports read.
 */
import * as React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react-native";

const L1 = "learner-ana";
const L2 = "learner-ben";

jest.mock("@mobile/auth", () => ({
  signIn: jest.fn(async () => ({ ok: false })),
  verifyMfa: jest.fn(async () => ({ ok: false })),
  pinLogin: jest.fn(async () => ({ ok: false })),
  signOut: jest.fn(async () => undefined),
  acceptInviteWithPassword: jest.fn(async () => ({ ok: false })),
  setActiveRole: jest.fn(),
  currentActiveRole: jest.fn(() => "caregiver"),
  accessTokenExpiresAt: () => null,
  ensureFreshToken: jest.fn(async () => "ok"),
  restoreSession: jest.fn(async () => ({
    userId: "cg-1",
    role: "caregiver",
    tenantId: "tenant-1",
    firstName: "Cora",
    availableRoles: ["caregiver"],
  })),
}));

// Grants + effective permissions: the canonical caregiver scope reads.
const mockGrantPermissions: Record<string, string[]> = {
  [L1]: ["caregiver.reports.view", "caregiver.progress.view"],
  [L2]: ["caregiver.reports.view"],
};
jest.mock("@mobile/caregiverScope", () => ({
  listCaregiverLearners: jest.fn(async () => ({
    status: "success",
    data: [
      { learnerId: "learner-ana", status: "accepted" },
      { learnerId: "learner-ben", status: "accepted" },
    ],
  })),
  getCaregiverEffective: jest.fn(async (learnerId: string) => ({
    status: "success",
    data: { learnerId, permissions: mockGrantPermissions[learnerId] ?? [] },
  })),
  hasPermission: (eff: { permissions?: string[] } | undefined, key: string) =>
    Boolean(eff?.permissions?.includes(key)),
}));

const mockListReports = jest.fn(async (learnerId: string) => ({
  status: "success",
  data: [
    {
      id: `rep-${learnerId}`,
      learnerId,
      title: `Progress report for ${learnerId === L1 ? "Ana" : "Ben"}`,
      date: "2026-07-01",
      type: "progress",
    },
  ],
}));

jest.mock("@mobile/shared", () => {
  const actual = jest.requireActual("@mobile/shared");
  const success = (data: unknown) => Promise.resolve({ status: "success", data });
  return {
    ...actual,
    api: {
      ...actual.api,
      getLearner: jest.fn(async (id: string) =>
        success({ id, firstName: id === "learner-ana" ? "Ana" : "Ben", name: id })),
      listReports: (id: string) => mockListReports(id),
      getMasteryMap: jest.fn(() => success(undefined)),
      listHomework: jest.fn(() => success([])),
      getIEPForLearner: jest.fn(() => success(undefined)),
      listSessions: jest.fn(() => success([])),
      getNotificationPreferences: jest.fn(() => success(undefined)),
    },
  };
});

import { AppProvider } from "@mobile/AppContext";
import { RoleReports } from "@mobile/screens/RoleReports";

function renderCaregiverReports() {
  return render(
    <AppProvider>
      <RoleReports />
    </AppProvider>,
  );
}

describe("caregiver RoleReports — canonical multi-grant selection", () => {
  beforeEach(() => {
    mockListReports.mockClear();
  });

  it("two grants: renders the switcher + choose state, never pins the first grant", async () => {
    renderCaregiverReports();
    // Both grant chips appear (explicit selection affordance).
    await waitFor(() => expect(screen.getByText("Ana")).toBeTruthy());
    expect(screen.getByText("Ben")).toBeTruthy();
    // Must-choose state — no implicit first-grant reads.
    expect(screen.getByText(/choose a learner/i)).toBeTruthy();
    expect(mockListReports).not.toHaveBeenCalled();
  });

  it("explicit pick keys the reads to the chosen learner; switching re-keys them", async () => {
    renderCaregiverReports();
    await waitFor(() => expect(screen.getByText("Ben")).toBeTruthy());

    fireEvent.press(screen.getByText("Ben"));
    await waitFor(() => expect(mockListReports).toHaveBeenCalledWith(L2));
    await waitFor(() => expect(screen.getByText(/Progress report for Ben/)).toBeTruthy());
    expect(mockListReports).not.toHaveBeenCalledWith(L1);

    fireEvent.press(screen.getByText("Ana"));
    await waitFor(() => expect(mockListReports).toHaveBeenCalledWith(L1));
    await waitFor(() => expect(screen.getByText(/Progress report for Ana/)).toBeTruthy());
  });

  it("a learner without reports permission never fires the reports read", async () => {
    mockGrantPermissions[L2] = ["caregiver.progress.view"]; // reports revoked
    try {
      renderCaregiverReports();
      await waitFor(() => expect(screen.getByText("Ben")).toBeTruthy());
      fireEvent.press(screen.getByText("Ben"));
      // Permission surface renders the denial (ScopeGate not-shared state)...
      await waitFor(() => expect(screen.getByText(/not shared|Not shared/i)).toBeTruthy());
      // ...and the gated read was never made for the denied learner.
      expect(mockListReports).not.toHaveBeenCalledWith(L2);
    } finally {
      mockGrantPermissions[L2] = ["caregiver.reports.view"];
    }
  });
});
