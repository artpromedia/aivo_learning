import * as React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";

/**
 * B16 — Parent Continuity draft screen for family_to_school_link /
 * school_change. Before this change both kinds rendered a hard
 * "school lookup unavailable" block; now the screen searches the
 * destination directory and renders every typed state honestly:
 *   idle → loading → empty | error | forbidden | unavailable | success,
 * selects a destination (+ optional school), and only then creates the draft
 * with the chosen destinationTenantId / destinationSchoolId, previews it
 * (so the destination's admins see the invitation), and navigates to the
 * detail screen. The `unavailable` copy appears ONLY when the service
 * refuses / is unreachable — never for "no results".
 */

const mockNavigate = jest.fn();
let mockKind = "family_to_school_link";

const mockDraft = {
  transition: { id: "transition-9", version: 1, kind: "family_to_school_link", status: "drafted", learnerId: "learner-1" },
  decisions: [],
  receipts: [],
};

jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({ navigate: mockNavigate, role: "parent", scenario: "populated" }),
  useRouteIntent: () => ({ params: { learnerId: "learner-1" }, query: { kind: mockKind } }),
}));

jest.mock("@mobile/useData", () => ({
  useData: (_fetcher: unknown, _deps: unknown[], empty: unknown) => ({ status: "success", data: empty, reload: jest.fn() }),
}));

jest.mock("@mobile/i18n", () => ({
  useLocale: () => ({ layoutDirection: "ltr" }),
  useTranslations: (namespace: string) => (key: string, values?: Record<string, unknown>) => {
    const suffix = values ? ` ${Object.values(values).join(" ")}` : "";
    return `${namespace}.${key}${suffix}`;
  },
}));

const mockSearch = jest.fn();
const mockCreate = jest.fn();
const mockPreview = jest.fn();

jest.mock("@mobile/shared", () => {
  const actual = jest.requireActual("@mobile/shared");
  return {
    ...actual,
    api: {
      ...actual.api,
      listContinuityLinks: jest.fn(() => Promise.resolve({ status: "success", data: [] })),
      searchContinuityDestinations: (...args: unknown[]) => mockSearch(...args),
      createContinuityTransition: (...args: unknown[]) => mockCreate(...args),
      previewContinuityTransition: (...args: unknown[]) => mockPreview(...args),
    },
  };
});

import { ParentContinuityDraft } from "@mobile/screens/ParentContinuity";

const success = (data: unknown) => Promise.resolve({ status: "success", data });
const failure = (code: string) => Promise.resolve({ status: "error", error: { code, message: code } });

const DIRECTORY = {
  destinations: [
    {
      tenantId: "tenant-school",
      name: "Harbor Academy",
      kind: "school",
      current: false,
      schools: [{ id: "school-1", name: "Harbor Primary", city: "Harborview", state: "WA" }],
    },
    {
      tenantId: "tenant-district",
      name: "Harbor Unified",
      kind: "district",
      current: false,
      schools: [
        { id: "school-m", name: "Harbor Middle", city: null, state: null },
        { id: "school-h", name: "Harbor High", city: null, state: null },
      ],
    },
  ],
  kind: "family_to_school_link",
  hasMore: false,
  nextCursor: null,
  source: { service: "family-svc", contract: "product-success/v1" },
  asOf: "2026-11-08T00:00:00.000Z",
};

beforeEach(() => {
  mockKind = "family_to_school_link";
  mockNavigate.mockReset();
  mockSearch.mockReset();
  mockCreate.mockReset();
  mockPreview.mockReset();
  mockCreate.mockImplementation(() => success(mockDraft));
  mockPreview.mockImplementation(() => success({ ...mockDraft, preview: {}, previewVersion: 1 }));
});

async function typeQuery(value: string) {
  const input = screen.getByLabelText("continuity.destinations.searchLabel");
  await act(async () => {
    fireEvent.changeText(input, value);
  });
}

test("draft screen is no longer blocked: it renders the destination search in its idle state", async () => {
  render(<ParentContinuityDraft searchDelayMs={0} />);
  expect(await screen.findByText("continuity.destinations.heading")).toBeTruthy();
  expect(screen.getByText("continuity.destinations.idle")).toBeTruthy();
  expect(screen.queryByText(/schoolLookupUnavailable/)).toBeNull();
  expect(screen.getByText("continuity.draft.scopeHeading")).toBeTruthy();
  // One character is below the minimum: nothing is asked of the service.
  await typeQuery("H");
  expect(screen.getByText("continuity.destinations.idle")).toBeTruthy();
  expect(mockSearch).not.toHaveBeenCalled();
});

test("loading state while the directory call is in flight", async () => {
  mockSearch.mockImplementation(() => new Promise(() => {}));
  render(<ParentContinuityDraft searchDelayMs={0} />);
  await screen.findByText("continuity.destinations.heading");
  await typeQuery("Harbor");
  expect(await screen.findByText("continuity.destinations.loading")).toBeTruthy();
  await waitFor(() => expect(mockSearch).toHaveBeenCalledWith({ learnerId: "learner-1", q: "Harbor", kind: "family_to_school_link" }));
});

test("empty state is distinct from unavailable: no results never claims the lookup is down", async () => {
  mockSearch.mockImplementation(() => success({ ...DIRECTORY, destinations: [] }));
  render(<ParentContinuityDraft searchDelayMs={0} />);
  await screen.findByText("continuity.destinations.heading");
  await typeQuery("Nowhere");
  expect(await screen.findByText("continuity.destinations.empty")).toBeTruthy();
  expect(screen.queryByText("continuity.destinations.unavailable")).toBeNull();
});

test("error state offers a retry that re-asks the directory", async () => {
  mockSearch.mockImplementationOnce(() => failure("SVC_400")).mockImplementationOnce(() => success(DIRECTORY));
  render(<ParentContinuityDraft searchDelayMs={0} />);
  await screen.findByText("continuity.destinations.heading");
  await typeQuery("Harbor");
  expect(await screen.findByText("continuity.destinations.error")).toBeTruthy();
  await act(async () => {
    fireEvent.press(screen.getByText("continuity.destinations.retry"));
  });
  expect(await screen.findByText("Harbor Academy")).toBeTruthy();
  expect(mockSearch).toHaveBeenCalledTimes(2);
});

test("forbidden state when the service refuses this caller", async () => {
  mockSearch.mockImplementation(() => failure("SVC_403"));
  render(<ParentContinuityDraft searchDelayMs={0} />);
  await screen.findByText("continuity.destinations.heading");
  await typeQuery("Harbor");
  expect(await screen.findByText("continuity.destinations.forbidden")).toBeTruthy();
});

test("unavailable state ONLY when the service is unreachable, and the draft cannot be created", async () => {
  mockSearch.mockImplementation(() => failure("CONTINUITY_UNAVAILABLE"));
  render(<ParentContinuityDraft searchDelayMs={0} />);
  await screen.findByText("continuity.destinations.heading");
  await typeQuery("Harbor");
  expect(await screen.findByText("continuity.destinations.unavailable")).toBeTruthy();
  expect(screen.getByText("continuity.states.unavailable")).toBeTruthy();
  await act(async () => {
    fireEvent.press(screen.getByText("continuity.actions.createDraft"));
  });
  expect(mockCreate).not.toHaveBeenCalled();
});

test("success: choosing a school tenant drafts with its ids, previews, and navigates to the detail screen", async () => {
  mockSearch.mockImplementation(() => success(DIRECTORY));
  render(<ParentContinuityDraft searchDelayMs={0} />);
  await screen.findByText("continuity.destinations.heading");
  await typeQuery("Harbor");
  expect(await screen.findByText("Harbor Academy")).toBeTruthy();
  expect(screen.getByText("Harbor Unified")).toBeTruthy();
  await act(async () => {
    fireEvent.press(screen.getByText("Harbor Academy"));
  });
  expect(await screen.findByText("continuity.destinations.selected")).toBeTruthy();
  expect(screen.getByText("continuity.destinations.inboxNote")).toBeTruthy();
  await act(async () => {
    fireEvent.press(screen.getByText("continuity.actions.createDraft"));
  });
  await waitFor(() => expect(mockCreate).toHaveBeenCalledTimes(1));
  const input = mockCreate.mock.calls[0][0] as Record<string, unknown>;
  expect(input.kind).toBe("family_to_school_link");
  expect(input.learnerId).toBe("learner-1");
  expect(input.destinationTenantId).toBe("tenant-school");
  expect(input.destinationSchoolId).toBe("school-1");
  expect((input.request as { scope: string[] }).scope).toEqual(["profile_basics", "progress_summary", "mastery_estimates", "accommodations_active"]);
  expect(typeof input.idempotencyKey).toBe("string");
  await waitFor(() => expect(mockPreview).toHaveBeenCalledWith("transition-9", 1));
  await waitFor(() => expect(mockNavigate).toHaveBeenCalledTimes(1));
  expect(mockNavigate.mock.calls[0][0]).toBe("parent-continuity-detail");
  expect(mockNavigate.mock.calls[0][1].intent.params).toEqual({ learnerId: "learner-1", transitionId: "transition-9" });
});

test("school_change to the current district requires a school before the draft is sent", async () => {
  mockKind = "school_change";
  mockSearch.mockImplementation(() => success({
    ...DIRECTORY,
    kind: "school_change",
    destinations: [{ ...DIRECTORY.destinations[1], current: true }],
  }));
  render(<ParentContinuityDraft searchDelayMs={0} />);
  await screen.findByText("continuity.destinations.heading");
  await typeQuery("Harbor");
  expect(await screen.findByText("Harbor Unified")).toBeTruthy();
  await act(async () => {
    fireEvent.press(screen.getByText("Harbor Unified"));
  });
  expect(await screen.findByText("continuity.destinations.schoolRequired")).toBeTruthy();
  await act(async () => {
    fireEvent.press(screen.getByText("continuity.actions.createDraft"));
  });
  expect(mockCreate).not.toHaveBeenCalled();
  await act(async () => {
    fireEvent.press(screen.getByText("Harbor Middle"));
  });
  expect(screen.queryByText("continuity.destinations.schoolRequired")).toBeNull();
  await act(async () => {
    fireEvent.press(screen.getByText("continuity.actions.createDraft"));
  });
  await waitFor(() => expect(mockCreate).toHaveBeenCalledTimes(1));
  const input = mockCreate.mock.calls[0][0] as Record<string, unknown>;
  expect(input.kind).toBe("school_change");
  expect(input.destinationTenantId).toBe("tenant-district");
  expect(input.destinationSchoolId).toBe("school-m");
  expect((input.request as { toSchoolId: string }).toSchoolId).toBe("school-m");
});
