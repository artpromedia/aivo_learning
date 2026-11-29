/**
 * E2E-02 / CC-1, parent side: the parent's homework tab for one child
 * (LearnerDetail → Homework → HomeworkHelperStatus) says what the Homework
 * Helper cannot do for the child right now and what the parent can do.
 *
 * Through the real read: useData → getParentHomeworkHelpers → the shared BFF
 * transport → fetch, stubbed with the `children[].helper` blocks tutor-svc
 * serves (services/tutor-svc/tests/cc1-homework-help-unavailable.test.ts).
 * The copy is the real English mobile catalog.
 */
import * as React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";

jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({ scenario: "populated" }),
}));

import { HomeworkHelperStatus } from "@mobile/components/HomeworkHelperStatus";

const response = (status: number, body: unknown) => ({
  status,
  ok: status >= 200 && status < 300,
  json: async () => body,
  clone() {
    return this;
  },
});

const child = (photoReading: "available" | "unavailable", helperChat: Record<string, unknown>) => ({
  children: [
    { learnerId: "other-child", learnerName: "Sam", helper: { contract: "homework-help-availability/1", typedEntry: true, photoReading: "available", photoReadingReason: null, helperChat: { contract: "homework-help-availability/1", state: "available", reason: null, nextStep: null, servedBy: "owned" } }, assignments: [] },
    {
      learnerId: "learner-1",
      learnerName: "Maya",
      helper: {
        contract: "homework-help-availability/1",
        typedEntry: true,
        photoReading,
        photoReadingReason: photoReading === "available" ? null : "model_not_served",
        helperChat: { contract: "homework-help-availability/1", ...helperChat },
      },
      assignments: [],
    },
  ],
});

const realFetch = global.fetch;
const fetchMock = jest.fn();
beforeEach(() => {
  fetchMock.mockReset();
  global.fetch = fetchMock as unknown as typeof fetch;
});
afterAll(() => {
  global.fetch = realFetch;
});

function renderStatus() {
  const onOpenPrivacy = jest.fn();
  render(<HomeworkHelperStatus parentId="parent-1" learnerId="learner-1" learnerName="Maya" onOpenPrivacy={onOpenPrivacy} />);
  return onOpenPrivacy;
}

test("no consent: photo reading is off, chat needs the parent's permission, and Privacy is one tap away", async () => {
  fetchMock.mockResolvedValue(
    response(200, child("unavailable", { state: "unavailable", reason: "guardian_consent_required", nextStep: "ask_grown_up", servedBy: null })),
  );
  const onOpenPrivacy = renderStatus();
  expect((await screen.findByTestId("learner-detail-helper-photo-off")).props.children).toBe(
    "Photo reading is off right now. Maya can type homework or upload a PDF that has text.",
  );
  expect(screen.getByTestId("learner-detail-helper-typed-on").props.children).toBe("Maya can always type homework.");
  expect(screen.getByTestId("learner-detail-helper-chat-needs-permission").props.children).toBe(
    "Chat help needs your permission. In Privacy, choose “Allow partner AI” for Maya.",
  );
  const open = screen.getByTestId("learner-detail-helper-open-privacy");
  expect(open.props.accessibilityRole).toBe("button");
  expect(screen.getByText("Open Privacy")).toBeTruthy();
  fireEvent.press(open);
  expect(onOpenPrivacy).toHaveBeenCalledTimes(1);
  expect(screen.queryByTestId("learner-detail-helper-all-on")).toBeNull();
  // The signed-in parent's own list, through the tutor BFF.
  expect(String(fetchMock.mock.calls[0]?.[0])).toContain("/api/bff/tutor/api/tutors/homework/parent/parent-1");
});

test("chat off for now (keep working): says so, with no Privacy route", async () => {
  fetchMock.mockResolvedValue(
    response(200, child("unavailable", { state: "unavailable", reason: "hosted_window_closed", nextStep: "keep_working", servedBy: null })),
  );
  renderStatus();
  expect((await screen.findByTestId("learner-detail-helper-chat-off")).props.children).toBe(
    "Chat help is off for now. Maya can still work through the steps.",
  );
  expect(screen.queryByTestId("learner-detail-helper-open-privacy")).toBeNull();
});

test("a transient chat problem says it may work if the child tries again", async () => {
  fetchMock.mockResolvedValue(
    response(200, child("available", { state: "unavailable", reason: "backup_unavailable", nextStep: "try_again", servedBy: null })),
  );
  renderStatus();
  expect(await screen.findByTestId("learner-detail-helper-chat-try-again")).toBeTruthy();
  expect(screen.queryByTestId("learner-detail-helper-photo-off")).toBeNull();
});

test("everything on is said plainly, and only then", async () => {
  fetchMock.mockResolvedValue(response(200, child("available", { state: "available", reason: null, nextStep: null, servedBy: "hosted_backup" })));
  renderStatus();
  expect((await screen.findByTestId("learner-detail-helper-all-on")).props.children).toBe(
    "Typed homework, photo reading and chat help are on for Maya.",
  );
});

test("a failed read, or a list without this child, says it could not check and offers a retry; never 'all on'", async () => {
  fetchMock.mockResolvedValueOnce(response(404, { status: "error", error: { code: "NOT_FOUND", message: "Not found" } }));
  fetchMock.mockResolvedValueOnce(response(200, { children: [] }));
  renderStatus();
  expect((await screen.findByTestId("learner-detail-helper-load-failed")).props.children).toBe(
    "We couldn't check Homework Helper for Maya right now.",
  );
  expect(screen.queryByTestId("learner-detail-helper-all-on")).toBeNull();
  const retry = screen.getByTestId("learner-detail-helper-retry");
  expect(retry.props.accessibilityRole).toBe("button");
  fireEvent.press(retry);
  expect(await screen.findByTestId("learner-detail-helper-load-failed")).toBeTruthy();
  expect(fetchMock).toHaveBeenCalledTimes(2);
});
