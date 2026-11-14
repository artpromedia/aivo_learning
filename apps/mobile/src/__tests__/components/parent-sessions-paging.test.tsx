import * as React from "react";
import { AccessibilityInfo } from "react-native";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import type { Session } from "@mobile/shared";

/**
 * The native parent Sessions "older sessions" control and the deep-link seek
 * (lib/olderSessions.ts), against a fake family-svc that implements the
 * paging contract — and against an older one that ignores the parameters.
 */

type Page = { limit?: number; before?: string; beforeId?: string } | undefined;
type Opts = { strict?: boolean } | undefined;
type Res = { status: "success"; data: Session[] } | { status: "error"; error: { code: string; message: string } };

const mockNavigate = jest.fn();
const mockLearner = { id: "learner-42", firstName: "Ari" };
let mockIntent: { params: Record<string, string> } | null = null;
let mockActive = mockLearner;
let mockPermitted = true;

jest.mock("@mobile/AppContext", () => ({
  useRouteIntent: () => mockIntent,
  useApp: () => ({ navigate: mockNavigate, setScreen: jest.fn(), scenario: "populated" }),
  useSessionUserId: () => "parent-1",
}));

jest.mock("@mobile/components/LearnerPicker", () => ({
  LearnerSwitcher: () => null,
  // Pass-through on purpose: the zero-request proof must not lean on the gate
  // hiding the list.
  ScopeGate: ({ children }: { children: React.ReactNode }) => children,
  useGuardianLearners: () => ({
    scope: "caregiver",
    list: [mockLearner, { id: "learner-77", firstName: "Bo" }],
    active: mockActive,
    activeId: mockActive.id,
    setActiveLearnerId: jest.fn(),
    mustChoose: false,
    noAccess: false,
    loading: false,
    permitted: mockPermitted,
    can: () => mockPermitted,
  }),
}));

const mockListSessions = jest.fn<Promise<Res>, [string, Page, Opts?]>();
const mockSuccess = (data: unknown) => Promise.resolve({ status: "success" as const, data });

jest.mock("@mobile/shared", () => {
  const actual = jest.requireActual("@mobile/shared");
  return {
    ...actual,
    api: {
      ...actual.api,
      listSessions: (...args: [string, Page, Opts?]) => mockListSessions(...args),
      listLessonRuns: jest.fn(() => mockSuccess([])),
      getMasteryMap: jest.fn(() => mockSuccess(undefined)),
      listHomework: jest.fn(() => mockSuccess([])),
      getIEPForLearner: jest.fn(() => mockSuccess(undefined)),
      listReports: jest.fn(() => mockSuccess([])),
      getNotificationPreferences: jest.fn(() => mockSuccess(undefined)),
    },
  };
});

import { ParentSessions } from "@mobile/screens/ParentSessions";
import { SEEK_PAGE_BOUND, mergeOlderPage } from "@mobile/lib/olderSessions";

const DAY = 86_400_000;
const T0 = Date.UTC(2026, 9, 1, 15, 0, 0, 0);
/** `n` sessions, newest first (the server's total order). */
function rows(n: number): Session[] {
  return Array.from({ length: n }, (_, i) => ({
    id: `00000000-0000-4000-8000-${String(1000 - i).padStart(12, "0")}`,
    learnerId: mockLearner.id,
    title: `Lesson ${i}`,
    kind: "ai_lesson" as const,
    tutorId: "nova" as const,
    startsAt: new Date(T0 - i * DAY).toISOString(),
    endsAt: i % 2 ? new Date(T0 - i * DAY + 25 * 60_000).toISOString() : null,
    focus: "math",
  }));
}

/** family-svc with paging: limit + (before, beforeId) strictly-older cursor. */
function pagingBackend(all: Session[]) {
  return (_id: string, page: Page): Promise<Res> => {
    const limit = page?.limit ?? 20;
    let list = all;
    if (page?.before !== undefined) {
      const at = Date.parse(page.before);
      list = all.filter((r) => Date.parse(r.startsAt) < at || (Date.parse(r.startsAt) === at && r.id < page.beforeId!));
    }
    return Promise.resolve({ status: "success", data: list.slice(0, limit) });
  };
}
/** A family-svc from before paging: ignores every parameter. */
const olderBackend = (all: Session[]) => (): Promise<Res> => Promise.resolve({ status: "success", data: all.slice(0, 20) });

const shownIds = () => screen.queryAllByTestId(/^sessions-row-/).map((n) => String(n.props.testID).slice("sessions-row-".length));

let announce: jest.SpyInstance;
beforeEach(() => {
  mockIntent = null;
  mockActive = mockLearner;
  mockPermitted = true;
  mockNavigate.mockClear();
  mockListSessions.mockReset();
  announce = jest.spyOn(AccessibilityInfo, "announceForAccessibility").mockImplementation(() => {});
});
afterEach(() => announce.mockRestore());

test("20 or fewer rows: no control, and one request for page size + 1", async () => {
  for (const n of [20, 7]) {
    mockListSessions.mockReset();
    mockListSessions.mockImplementation(pagingBackend(rows(n)));
    const view = render(<ParentSessions />);
    await waitFor(() => expect(shownIds()).toHaveLength(n));
    expect(screen.queryByTestId("sessions-older")).toBeNull();
    expect(screen.queryByTestId("sessions-older-end")).toBeNull();
    expect(mockListSessions).toHaveBeenCalledTimes(1);
    expect(mockListSessions).toHaveBeenCalledWith("learner-42", { limit: 21 });
    view.unmount();
  }
});

test("21 back: 20 shown newest first, the control pages with the oldest shown row, then ends", async () => {
  const all = rows(45);
  mockListSessions.mockImplementation(pagingBackend(all));
  render(<ParentSessions />);
  await waitFor(() => expect(shownIds()).toHaveLength(20));
  expect(shownIds()).toEqual(all.slice(0, 20).map((r) => r.id));
  const control = screen.getByTestId("sessions-older");
  expect(control.props.accessibilityRole).toBe("button");
  expect(control.props.accessibilityLabel).toBe("Show older sessions");

  fireEvent.press(control);
  expect(mockListSessions).toHaveBeenLastCalledWith("learner-42", { limit: 21, before: all[19].startsAt, beforeId: all[19].id }, { strict: true });
  await waitFor(() => expect(shownIds()).toHaveLength(40));
  expect(shownIds()).toEqual(all.slice(0, 40).map((r) => r.id));
  expect(announce).toHaveBeenCalledWith("Loading older sessions…");
  expect(announce).toHaveBeenCalledWith("20 older sessions loaded");

  fireEvent.press(screen.getByTestId("sessions-older"));
  expect(mockListSessions).toHaveBeenLastCalledWith("learner-42", { limit: 21, before: all[39].startsAt, beforeId: all[39].id }, { strict: true });
  await waitFor(() => expect(shownIds()).toHaveLength(45));
  expect(shownIds()).toEqual(all.map((r) => r.id));
  expect(screen.queryByTestId("sessions-older")).toBeNull();
  expect(screen.getByTestId("sessions-older-end")).toBeTruthy();
  expect(announce).toHaveBeenLastCalledWith("5 older sessions loaded That’s every session on record.");
});

test("a repeated row on the next page is merged once, in order, and nothing above it moves", async () => {
  const all = rows(50);
  mockListSessions
    .mockImplementationOnce(() => Promise.resolve({ status: "success", data: all.slice(0, 21) }))
    // A session arrived in between and shifted the window: row 19 comes back again.
    .mockImplementationOnce(() => Promise.resolve({ status: "success", data: all.slice(19, 40) }));
  render(<ParentSessions />);
  await waitFor(() => expect(shownIds()).toHaveLength(20));
  fireEvent.press(screen.getByTestId("sessions-older"));
  await waitFor(() => expect(shownIds()).toHaveLength(39));
  expect(shownIds()).toEqual(all.slice(0, 39).map((r) => r.id));
  expect(new Set(shownIds()).size).toBe(39);
  // The page held 21 rows and added 19 new ones: more may exist.
  expect(screen.getByTestId("sessions-older")).toBeTruthy();
});

test("a failed page shows the error and a retry that loads it", async () => {
  const all = rows(30);
  const backend = pagingBackend(all);
  mockListSessions
    .mockImplementationOnce(backend)
    .mockImplementationOnce(() => Promise.resolve({ status: "error", error: { code: "SVC_503", message: "down" } }))
    .mockImplementation(backend);
  render(<ParentSessions />);
  await waitFor(() => expect(shownIds()).toHaveLength(20));
  fireEvent.press(screen.getByTestId("sessions-older"));
  await waitFor(() => expect(screen.getByTestId("sessions-older-error")).toBeTruthy());
  expect(shownIds()).toHaveLength(20);
  const retry = screen.getByTestId("sessions-older");
  expect(retry.props.accessibilityLabel).toBe("Try loading older sessions again");
  expect(announce).toHaveBeenCalledWith("We couldn’t load older sessions.");
  fireEvent.press(retry);
  await waitFor(() => expect(shownIds()).toHaveLength(30));
  expect(screen.queryByTestId("sessions-older-error")).toBeNull();
  expect(screen.getByTestId("sessions-older-end")).toBeTruthy();
});

test("the loading state is one busy element, and a second press sends nothing", async () => {
  const all = rows(30);
  let release: (r: Res) => void = () => {};
  mockListSessions
    .mockImplementationOnce(pagingBackend(all))
    .mockImplementationOnce(() => new Promise<Res>((r) => { release = r; }));
  render(<ParentSessions />);
  await waitFor(() => expect(shownIds()).toHaveLength(20));
  fireEvent.press(screen.getByTestId("sessions-older"));
  const busy = await screen.findByTestId("sessions-older-loading");
  expect(busy.props.accessibilityState).toEqual(expect.objectContaining({ busy: true, disabled: true }));
  expect(busy.props.accessibilityLabel).toBe("Loading older sessions…");
  expect(busy.findAll((n) => n.type === ("ActivityIndicator" as never))).toHaveLength(1);
  fireEvent.press(busy);
  expect(mockListSessions).toHaveBeenCalledTimes(2);
  await act(async () => release({ status: "success", data: all.slice(20) }));
  await waitFor(() => expect(shownIds()).toHaveLength(30));
});

test("under reduced motion the loading control is busy with no spinner", async () => {
  const original = AccessibilityInfo.isReduceMotionEnabled;
  AccessibilityInfo.isReduceMotionEnabled = jest.fn(() => Promise.resolve(true));
  const all = rows(30);
  let release: (r: Res) => void = () => {};
  mockListSessions
    .mockImplementationOnce(pagingBackend(all))
    .mockImplementationOnce(() => new Promise<Res>((r) => { release = r; }));
  render(<ParentSessions />);
  await waitFor(() => expect(shownIds()).toHaveLength(20));
  fireEvent.press(screen.getByTestId("sessions-older"));
  const busy = await screen.findByTestId("sessions-older-loading");
  expect(busy.props.accessibilityState).toEqual(expect.objectContaining({ busy: true, disabled: true }));
  expect(busy.findAll((n) => n.type === ("ActivityIndicator" as never))).toHaveLength(0);
  await act(async () => release({ status: "success", data: all.slice(20) }));
  await waitFor(() => expect(screen.getByTestId("sessions-older-end")).toBeTruthy());
  AccessibilityInfo.isReduceMotionEnabled = original;
});

test("an empty older page ends the list", async () => {
  const all = rows(21);
  mockListSessions
    .mockImplementationOnce(pagingBackend(all))
    .mockImplementationOnce(() => Promise.resolve({ status: "success", data: [] }));
  render(<ParentSessions />);
  await waitFor(() => expect(shownIds()).toHaveLength(20));
  fireEvent.press(screen.getByTestId("sessions-older"));
  await waitFor(() => expect(screen.getByTestId("sessions-older-end")).toBeTruthy());
  expect(screen.queryByTestId("sessions-older")).toBeNull();
  expect(shownIds()).toHaveLength(20);
});

test("a backend that honours limit but not the cursor ends after one page with nothing new", async () => {
  const all = rows(21);
  mockListSessions.mockImplementation(() => Promise.resolve({ status: "success", data: all }));
  render(<ParentSessions />);
  await waitFor(() => expect(shownIds()).toHaveLength(20));
  fireEvent.press(screen.getByTestId("sessions-older"));
  await waitFor(() => expect(screen.getByTestId("sessions-older-end")).toBeTruthy());
  expect(mockListSessions).toHaveBeenCalledTimes(2);
  expect(shownIds()).toHaveLength(20);
});

test("an older backend (ignores the parameters, answers 20) shows no control and makes no second request", async () => {
  mockListSessions.mockImplementation(olderBackend(rows(60)));
  render(<ParentSessions />);
  await waitFor(() => expect(shownIds()).toHaveLength(20));
  expect(screen.queryByTestId("sessions-older")).toBeNull();
  await act(async () => { await new Promise((r) => setTimeout(r, 30)); });
  expect(mockListSessions).toHaveBeenCalledTimes(1);
});

test("a deep link to a session on the second page pages back to it and shows only that row", async () => {
  const all = rows(45);
  mockIntent = { params: { sessionId: all[33].id } };
  mockListSessions.mockImplementation(pagingBackend(all));
  render(<ParentSessions />);
  await waitFor(() => expect(shownIds()).toEqual([all[33].id]));
  expect(mockListSessions).toHaveBeenCalledTimes(2);
  expect(mockListSessions).toHaveBeenNthCalledWith(2, "learner-42", { limit: 21, before: all[19].startsAt, beforeId: all[19].id }, { strict: true });
  expect(screen.queryByTestId("sessions-seek-searching")).toBeNull();
  fireEvent.press(screen.getByTestId(`sessions-row-${all[33].id}`));
  expect(mockNavigate).toHaveBeenCalledWith("session-review", expect.objectContaining({
    intent: expect.objectContaining({ params: { learnerId: "learner-42", sessionId: all[33].id } }),
  }));
});

test("a deep link stops at the bound and says so; the control keeps looking", async () => {
  const all = rows(300);
  mockIntent = { params: { sessionId: "00000000-0000-4000-8000-ffffffffffff" } };
  mockListSessions.mockImplementation(pagingBackend(all));
  render(<ParentSessions />);
  await waitFor(() => expect(screen.getByTestId("sessions-seek-bounded")).toBeTruthy());
  expect(mockListSessions).toHaveBeenCalledTimes(1 + SEEK_PAGE_BOUND);
  expect(screen.getByText("This session isn’t among the 120 most recent sessions. Tap “Show older sessions” to keep looking.")).toBeTruthy();
  await act(async () => { await new Promise((r) => setTimeout(r, 30)); });
  expect(mockListSessions).toHaveBeenCalledTimes(1 + SEEK_PAGE_BOUND);
  expect(shownIds()).toHaveLength(0);

  fireEvent.press(screen.getByTestId("sessions-older"));
  await waitFor(() => expect(screen.getByTestId("sessions-seek-bounded")).toBeTruthy());
  await waitFor(() => expect(mockListSessions).toHaveBeenCalledTimes(1 + 2 * SEEK_PAGE_BOUND));
});

test("a deep link to a session that is not there ends on the honest missing state", async () => {
  const all = rows(30);
  mockIntent = { params: { sessionId: "00000000-0000-4000-8000-ffffffffffff" } };
  mockListSessions.mockImplementation(pagingBackend(all));
  render(<ParentSessions />);
  await waitFor(() => expect(screen.getByTestId("sessions-seek-missing")).toBeTruthy());
  expect(screen.getByText("We couldn’t find this session among the sessions on record.")).toBeTruthy();
  expect(mockListSessions).toHaveBeenCalledTimes(2);
});

test("a deep link against an older backend ends at once, with no paging loop", async () => {
  mockIntent = { params: { sessionId: "00000000-0000-4000-8000-ffffffffffff" } };
  mockListSessions.mockImplementation(olderBackend(rows(60)));
  render(<ParentSessions />);
  await waitFor(() => expect(screen.getByTestId("sessions-seek-missing")).toBeTruthy());
  await act(async () => { await new Promise((r) => setTimeout(r, 30)); });
  expect(mockListSessions).toHaveBeenCalledTimes(1);
});

test("a caregiver without the schedule permission makes zero session requests, deep link or not", async () => {
  mockPermitted = false;
  for (const intent of [null, { params: { sessionId: rows(1)[0].id } }]) {
    mockIntent = intent;
    mockListSessions.mockImplementation(pagingBackend(rows(45)));
    const view = render(<ParentSessions />);
    await act(async () => { await new Promise((r) => setTimeout(r, 30)); });
    expect(mockListSessions).not.toHaveBeenCalled();
    expect(screen.queryByTestId("sessions-older")).toBeNull();
    view.unmount();
  }
});

test("a session with a null end shows its start time only: no range, no Invalid Date", async () => {
  const [open, done] = rows(2);
  mockListSessions.mockImplementation(() => Promise.resolve({ status: "success", data: [open, done] }));
  render(<ParentSessions />);
  await waitFor(() => expect(shownIds()).toHaveLength(2));
  const meta = (id: string) => {
    const texts = screen.getByTestId(`sessions-row-${id}`).findAll((n) => typeof n.props.children !== "undefined" && n.type === "Text" as never);
    return texts.map((n) => [].concat(n.props.children).join("")).join(" ");
  };
  expect(open.endsAt).toBeNull();
  expect(meta(open.id)).not.toMatch(/–|Invalid Date|NaN|1970/);
  expect(meta(done.id)).toMatch(/–/);
});

test("mergeOlderPage de-duplicates by id and reads more only from an extra row with something new", () => {
  const all = rows(45);
  expect(mergeOlderPage(all.slice(0, 20), all.slice(20, 41))).toEqual({ fresh: all.slice(20, 40), more: true });
  expect(mergeOlderPage(all.slice(0, 20), all.slice(19, 30))).toEqual({ fresh: all.slice(20, 30), more: false });
  expect(mergeOlderPage(all.slice(0, 21), all.slice(0, 21))).toEqual({ fresh: [], more: false });
});

test("an older page that fails to reach family-svc is an error with a retry, not the end of the list", async () => {
  // The first page is read as before; older pages ask for the strict read, so
  // an unreachable service is not degraded to [] (which would read as the end).
  const all = rows(30);
  const backend = pagingBackend(all);
  mockListSessions.mockImplementation((id, page, opts) =>
    page?.before !== undefined && opts?.strict
      ? Promise.resolve({ status: "error", error: { code: "SERVICE_UNREACHABLE", message: "down" } })
      : backend(id, page));
  render(<ParentSessions />);
  await waitFor(() => expect(shownIds()).toHaveLength(20));
  fireEvent.press(screen.getByTestId("sessions-older"));
  await waitFor(() => expect(screen.getByTestId("sessions-older-error")).toBeTruthy());
  expect(screen.queryByTestId("sessions-older-end")).toBeNull();
  expect(screen.getByTestId("sessions-older").props.accessibilityLabel).toBe("Try loading older sessions again");
});

test("a deep-link seek whose older page cannot be read never claims the session is missing", async () => {
  const all = rows(45);
  mockIntent = { params: { sessionId: all[33].id } };
  const backend = pagingBackend(all);
  mockListSessions.mockImplementation((id, page) =>
    page?.before !== undefined ? Promise.resolve({ status: "error", error: { code: "SERVICE_UNREACHABLE", message: "down" } }) : backend(id, page));
  render(<ParentSessions />);
  await waitFor(() => expect(screen.getByTestId("sessions-older-error")).toBeTruthy());
  expect(screen.queryByTestId("sessions-seek-missing")).toBeNull();
  expect(mockListSessions).toHaveBeenCalledTimes(2);
});

test("a rejected older read leaves a retry, not a control stuck loading", async () => {
  const all = rows(30);
  const backend = pagingBackend(all);
  mockListSessions
    .mockImplementationOnce(backend)
    .mockImplementationOnce(() => Promise.reject(new Error("socket closed")))
    .mockImplementation(backend);
  render(<ParentSessions />);
  await waitFor(() => expect(shownIds()).toHaveLength(20));
  fireEvent.press(screen.getByTestId("sessions-older"));
  await waitFor(() => expect(screen.getByTestId("sessions-older-error")).toBeTruthy());
  expect(screen.queryByTestId("sessions-older-loading")).toBeNull();
  fireEvent.press(screen.getByTestId("sessions-older"));
  await waitFor(() => expect(shownIds()).toHaveLength(30));
});

test("an older page of learner A that settles after a switch to learner B is dropped", async () => {
  const a = rows(45);
  const b = rows(45).map((r, i) => ({ ...r, id: `11111111-0000-4000-8000-${String(1000 - i).padStart(12, "0")}`, learnerId: "learner-77" }));
  let release: (r: Res) => void = () => {};
  mockListSessions.mockImplementation((id, page) => {
    if (id === "learner-42" && page?.before !== undefined) return new Promise<Res>((r) => { release = r; });
    return pagingBackend(id === "learner-42" ? a : b)(id, page);
  });
  const view = render(<ParentSessions />);
  await waitFor(() => expect(shownIds()).toEqual(a.slice(0, 20).map((r) => r.id)));
  fireEvent.press(screen.getByTestId("sessions-older"));
  await screen.findByTestId("sessions-older-loading");
  mockActive = { id: "learner-77", firstName: "Bo" };
  view.rerender(<ParentSessions />);
  await waitFor(() => expect(shownIds()).toEqual(b.slice(0, 20).map((r) => r.id)));
  // A's page answers late: none of its rows join B's list, and B's control is idle.
  await act(async () => release({ status: "success", data: a.slice(20, 41) }));
  expect(shownIds()).toEqual(b.slice(0, 20).map((r) => r.id));
  expect(screen.getByTestId("sessions-older").props.accessibilityLabel).toBe("Show older sessions");
  fireEvent.press(screen.getByTestId("sessions-older"));
  expect(mockListSessions).toHaveBeenLastCalledWith("learner-77", { limit: 21, before: b[19].startsAt, beforeId: b[19].id }, { strict: true });
  await waitFor(() => expect(shownIds()).toEqual(b.slice(0, 40).map((r) => r.id)));
});
