import * as React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import type { Notification } from "@mobile/shared";

const mockNavigate = jest.fn();
const mockLearner = { id: "learner-42", firstName: "Ari" };
const mockRows: Notification[] = [];
const mockMarkNotificationRead = jest.fn((..._args: unknown[]) =>
  Promise.resolve({ status: "success" as const, data: undefined }),
);
const mockSuccess = (data: unknown) => Promise.resolve({ status: "success" as const, data });
const notification = (id: string, destination: unknown, read = false) =>
  ({
    id,
    text: `Update ${id}`,
    at: "2026-08-01T10:00:00.000Z",
    read,
    destination,
  }) as Notification;

jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({ navigate: mockNavigate, role: "parent", scenario: "populated" }),
  useSessionUserId: () => "parent-1",
}));

jest.mock("@mobile/components/LearnerPicker", () => ({
  LearnerSwitcher: () => null,
  ScopeGate: ({ children }: { children: React.ReactNode }) => children,
  useGuardianLearners: () => ({
    scope: "parent",
    list: [mockLearner],
    active: mockLearner,
    activeId: mockLearner.id,
    setActiveLearnerId: jest.fn(),
    mustChoose: false,
    noAccess: false,
    loading: false,
    permitted: true,
    can: () => true,
  }),
}));

jest.mock("@mobile/components/home/HomeKit", () => ({
  AllTasksList: () => null,
  PriorityInbox: () => null,
}));

jest.mock("@mobile/shared", () => {
  const actual = jest.requireActual("@mobile/shared");
  return {
    ...actual,
    api: {
      ...actual.api,
      listRecommendations: jest.fn(() => mockSuccess([])),
      listParentTasks: jest.fn(() => mockSuccess(null)),
      listNotifications: jest.fn(() => mockSuccess(mockRows)),
      getMasteryMap: jest.fn(() => mockSuccess(undefined)),
      listHomework: jest.fn(() => mockSuccess([])),
      getIEPForLearner: jest.fn(() => mockSuccess(undefined)),
      listSessions: jest.fn(() => mockSuccess([])),
      listReports: jest.fn(() => mockSuccess([])),
      getNotificationPreferences: jest.fn(() => mockSuccess(undefined)),
      markNotificationRead: (...args: unknown[]) => mockMarkNotificationRead(...args),
    },
  };
});

import { ParentNotifications } from "@mobile/screens/ParentNotifications";

beforeEach(() => {
  mockNavigate.mockClear();
  mockMarkNotificationRead.mockClear();
  mockRows.splice(0);
});

test("non-navigable unread rows expose only mark-read and never navigate", async () => {
  const destination = {
    v: 1,
    kind: "none",
    path: null,
    learnerId: null,
    resourceId: null,
    reason: "no_link",
  };
  mockRows.push(notification("info-1", destination), notification("info-read", destination, true));
  render(<ParentNotifications />);

  const row = await screen.findByTestId("notif-row-info-1-mark-read");
  expect(screen.queryByTestId("notif-row-info-1-open")).toBeNull();
  expect(screen.getByTestId("notif-row-info-1-unread")).toBeTruthy();
  expect(screen.getByTestId("notif-row-info-1-notice")).toBeTruthy();
  expect(screen.queryByTestId("notif-row-info-read-unread")).toBeNull();
  expect(screen.getByTestId("notif-row-info-read-notice")).toBeTruthy();
  expect(screen.getAllByText("Unread")).toHaveLength(1);
  fireEvent.press(row);

  await waitFor(() => expect(mockMarkNotificationRead).toHaveBeenCalledWith(["info-1"]));
  expect(mockNavigate).not.toHaveBeenCalled();
});

test("navigable rows retain their open control, mark unread, and navigate", async () => {
  mockRows.push(notification("thread-1", {
    v: 1,
    kind: "thread",
    path: "/parent/messages?threadId=thread-1",
    learnerId: null,
    resourceId: "thread-1",
  }));
  render(<ParentNotifications />);

  const row = await screen.findByTestId("notif-row-thread-1-open");
  expect(screen.queryByTestId("notif-row-thread-1-mark-read")).toBeNull();
  expect(screen.getByTestId("notif-row-thread-1-unread")).toBeTruthy();
  expect(screen.getAllByText("Unread")).toHaveLength(1);
  fireEvent.press(row);

  await waitFor(() => expect(mockMarkNotificationRead).toHaveBeenCalledWith(["thread-1"]));
  expect(mockNavigate).toHaveBeenCalledWith(
    "messages",
    expect.objectContaining({
      intent: expect.objectContaining({
        canonicalPath: "/parent/messages",
        query: { threadId: "thread-1" },
      }),
    }),
  );
});
