import * as React from "react";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import { C, FONT } from "@mobile/theme";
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

jest.mock("@/lib/api/recommendation-approvals", () => ({ listPendingProfileRecommendations: jest.fn(() => Promise.resolve({ status: "success", data: [] })) }));
jest.mock("@mobile/i18n", () => {
  const actual = jest.requireActual("@mobile/i18n");
  return { ...actual, useTranslations: (namespace: string) => namespace === "mobile.pages.parentSuggestions" ? (key: string) => key : actual.useTranslations(namespace) };
});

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

test("suggestion entry uses the warm adult heading and accessible forest control", async () => {
  render(<ParentNotifications />);
  await screen.findByTestId("suggestions-empty");
  const button = screen.getByTestId("notif-suggestions-open");
  expect(StyleSheet.flatten(button.props.style)).toMatchObject({ minHeight: 44, borderRadius: 6 });
  expect(StyleSheet.flatten(within(button).getByText("title").props.style)).toMatchObject({ color: C.ink, fontFamily: FONT.body });
  expect(StyleSheet.flatten(screen.getAllByText("title")[0].props.style)).toMatchObject({ fontFamily: FONT.heading });
  await act(async () => { fireEvent.press(button); });
  expect(mockNavigate).toHaveBeenCalledWith("parent-suggestions");
});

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

test("a real suggestion destination is labelled and routed through the notification resolver", async () => {
  mockRows.push(notification("suggestion", {
    v: 1,
    kind: "learner",
    path: "/parent/learners/learner-42?recommendation=rec-1",
    learnerId: "learner-42",
    resourceId: "learner-42",
  }));
  render(<ParentNotifications />);
  expect(await screen.findByTestId("notif-row-suggestion-suggestion")).toBeTruthy();
  await act(async () => { fireEvent.press(screen.getByTestId("notif-row-suggestion-open")); });
  expect(mockNavigate).toHaveBeenCalledWith("parent-suggestion-detail", expect.objectContaining({ intent: expect.objectContaining({ query: { recommendation: "rec-1" }, learnerContext: "learner-42" }) }));
});
