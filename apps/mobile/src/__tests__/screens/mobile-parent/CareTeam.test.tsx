import * as React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";

const mockUseData = jest.fn();
const mockSetScreen = jest.fn();
const mockRevokeTeamMember = jest.fn();

jest.mock("@mobile/shared", () => {
  const actual = jest.requireActual("@mobile/shared");
  return {
    ...actual,
    api: { ...actual.api, revokeTeamMember: (...args: unknown[]) => mockRevokeTeamMember(...args) },
  };
});

jest.mock("@mobile/useData", () => ({
  useData: (...args: unknown[]) => mockUseData(...args),
  present: (data: unknown) => Promise.resolve({ status: "success", data }),
}));
jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({
    detail: { kind: "learner", id: "learner-1", title: "Maya R." },
    setScreen: mockSetScreen,
    navigate: jest.fn(),
  }),
  useLearnerApiId: () => "learner-1",
}));
jest.mock("@mobile/i18n", () => ({
  useLocale: () => ({ locale: "en", layoutDirection: "ltr" }),
  useTranslations: (namespace: string) => (key: string, params?: { count?: number }) =>
    key.toLowerCase().includes("unavailable")
      ? "Unavailable"
      : key.toLowerCase().includes("retry")
        ? "Retry"
        : params?.count === undefined
          ? `${namespace}.${key}`
          : `${namespace}.${key}:${params.count}`,
}));

import { CareTeam } from "@mobile/screens/CareTeam";

const reload = jest.fn();

beforeEach(() => {
  const reads = [
    { status: "success", data: { id: "learner-1", firstName: "Maya", lastName: "R." }, reload },
    { status: "success", data: [], reload },
    { status: "error", error: { code: "SERVICE_UNREACHABLE" }, reload },
    { status: "success", data: null, reload },
    { status: "success", data: null, reload },
  ];
  let index = 0;
  mockUseData.mockImplementation(() => reads[index++]);
  reload.mockClear();
  mockSetScreen.mockClear();
});

test("contribution-read failures are unavailable and retryable", () => {
  render(<CareTeam />);

  expect(screen.getByTestId("care-team-root")).toBeTruthy();
  expect(screen.getAllByText("Unavailable").length).toBeGreaterThan(0);
  expect(screen.getByText("Retry")).toBeTruthy();
});

/**
 * Remove revokes a seat; the row stays in the list the service returns, as
 * "Access removed". So a parent who removes a teacher and invites the same
 * address again has two cards for it: the old one and the new invitation.
 * The device flow care-team-invitation-access.yaml reads exactly this screen.
 */
describe("a seat removed earlier, and the same address invited again", () => {
  const ADDRESS = "ms.alvarez@school.example";
  const seats = [
    { id: "seat-old", name: "ms.alvarez", email: ADDRESS, teamRole: "teacher", status: "revoked" },
    { id: "seat-new", name: "ms.alvarez", email: ADDRESS, teamRole: "teacher", status: "invited" },
    { id: "seat-primary", name: "Member", email: "", teamRole: "parent", status: "accepted", isPrimary: true },
  ];

  beforeEach(() => {
    const reads = [
      { status: "success", data: { id: "learner-1", firstName: "Maya", lastName: "R." }, reload },
      { status: "success", data: seats, reload },
      { status: "success", data: new Map(), reload },
      { status: "success", data: null, reload },
      { status: "success", data: null, reload },
    ];
    let index = 0;
    // Five reads per render, in the screen's order; a re-render reads them again.
    mockUseData.mockImplementation(() => reads[index++ % reads.length]);
    mockRevokeTeamMember.mockReset();
    mockRevokeTeamMember.mockResolvedValue({ status: "success", data: { revoked: true } });
  });

  test("the header counts the people on the team now, not the removed seat", () => {
    render(<CareTeam />);

    // The invited teacher and the primary parent. The removed seat is listed
    // below as history, and the web Team page does not count it either.
    expect(screen.getByTestId("care-team-people-count").props.children).toBe("mobile.pages.careTeam.peopleCount:2");
    expect(screen.getByTestId("care-team-seat-seat-old-status-revoked")).toBeTruthy();
  });

  test("the address names both cards; only the invited one can be removed, and removing it leaves the older card", async () => {
    render(<CareTeam />);

    expect(screen.getAllByTestId(`care-team-seat-email-${ADDRESS}`)).toHaveLength(2);
    expect(screen.getByTestId("care-team-seat-seat-new-status-invited")).toBeTruthy();
    expect(screen.getByTestId("care-team-seat-seat-new-remove")).toBeTruthy();
    expect(screen.queryByTestId("care-team-seat-seat-old-remove")).toBeNull();

    fireEvent.press(screen.getByTestId("care-team-seat-seat-new-remove"));

    await waitFor(() => expect(screen.queryByTestId("care-team-seat-seat-new")).toBeNull());
    expect(mockRevokeTeamMember).toHaveBeenCalledWith("learner-1", "seat-new");
    // The address is still on screen, on the card of the earlier removal: a
    // check that the address is gone can never pass here.
    expect(screen.getAllByTestId(`care-team-seat-email-${ADDRESS}`)).toHaveLength(1);
    expect(screen.getByTestId("care-team-seat-seat-old")).toBeTruthy();
    expect(screen.getByTestId("care-team-people-count").props.children).toBe("mobile.pages.careTeam.peopleCount:1");
  });
});
