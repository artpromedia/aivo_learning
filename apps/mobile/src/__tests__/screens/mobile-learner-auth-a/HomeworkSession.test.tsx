import { fireEvent, waitFor } from "@testing-library/react-native";
import { expectEmojiFree, renderMobileScreen } from "./testSupport";

const mockStartHomeworkSession = jest.fn();
const mockPatchHomeworkSessionState = jest.fn(async () => ({ status: "success", data: {} }));
const mockListHomeworkItemEvents = jest.fn(async () => ({ status: "success", data: [] }));
const mockRecordHomeworkItemEvent = jest.fn(async () => ({ status: "success", data: {} }));
jest.mock("@mobile/shared", () => ({
  api: {
    startHomeworkSession: (...args: unknown[]) => mockStartHomeworkSession(...args),
    patchHomeworkSessionState: (...args: unknown[]) => mockPatchHomeworkSessionState(...args),
    listHomeworkItemEvents: (...args: unknown[]) => mockListHomeworkItemEvents(...args),
    recordHomeworkItemEvent: (...args: unknown[]) => mockRecordHomeworkItemEvent(...args),
  },
}));
jest.mock("@/lib/api", () => {
  const actual = jest.requireActual("@/lib/api");
  return {
    ...actual,
    patchHomeworkSessionState: (...args: unknown[]) => mockPatchHomeworkSessionState(...args),
    listHomeworkItemEvents: (...args: unknown[]) => mockListHomeworkItemEvents(...args),
    recordHomeworkItemEvent: (...args: unknown[]) => mockRecordHomeworkItemEvent(...args),
  };
});

test("HomeworkSession renders a truthful session state without emoji", () => {
  const { toJSON } = renderMobileScreen("../../../screens/HomeworkSession", "HomeworkSession");
  expectEmojiFree(toJSON());
});

test("unconfirmed session start returns to question review without rendering a workspace", async () => {
  const navigate = jest.fn();
  mockStartHomeworkSession.mockResolvedValue({
    status: "error",
    error: {
      code: "SVC_409",
      details: {
        code: "unconfirmed_question",
        question: { questionIndex: 1, questionId: "server-question-2", questionRevision: 3 },
      },
    },
  });
  const assignment = {
    id: "homework-1",
    subject: "math",
    status: "READY",
    problemCount: 2,
    createdAt: "2026-08-25T00:00:00Z",
  };
  const useData = (_fetcher: unknown, _deps: unknown, empty: unknown) =>
    Array.isArray(empty)
      ? { status: "success", data: [assignment], reload: jest.fn() }
      : { status: "success", data: { id: "learner-1" }, reload: jest.fn() };
  const serialized = JSON.stringify([{
    itemNumber: "1",
    questionIndex: 0,
    questionId: "server-question-1",
    questionRevision: 2,
  }]);
  const { queryByTestId } = renderMobileScreen(
    "../../../screens/HomeworkSession",
    "HomeworkSession",
    {},
    {
      navigate,
      useData,
      routeParams: { assignmentId: "homework-1", confirmedItems: serialized },
    },
  );

  await waitFor(() => expect(navigate).toHaveBeenCalledWith(
    "homework",
    expect.objectContaining({
      intent: expect.objectContaining({
        query: expect.objectContaining({
          assignmentId: "homework-1",
          highlightItemIndex: "1",
        }),
      }),
    }),
  ));
  expect(mockStartHomeworkSession).toHaveBeenCalledWith("learner-1", "homework-1");
  expect(queryByTestId("homework-session-problems")).toBeNull();
});

test("B7 (RT-16): start failure never renders raw error.message and hides supportRef behind Tell a grown-up", async () => {
  mockStartHomeworkSession.mockResolvedValue({
    status: "error",
    error: {
      code: "SVC_503",
      message: 'Could not reach "learning-svc" at 10.0.0.4:4001',
      ref: "ERR-98765",
    },
  });
  const assignment = {
    id: "homework-err",
    subject: "math",
    status: "READY",
    problemCount: 1,
    createdAt: "2026-08-25T00:00:00Z",
  };
  const useData = (_fetcher: unknown, _deps: unknown, empty: unknown) =>
    Array.isArray(empty)
      ? { status: "success", data: [assignment], reload: jest.fn() }
      : { status: "success", data: { id: "learner-1" }, reload: jest.fn() };

  const ui = renderMobileScreen(
    "../../../screens/HomeworkSession",
    "HomeworkSession",
    {},
    {
      useData,
      routeParams: { assignmentId: "homework-err" },
      translations: {
        "mobile.recovery.supportRef": "Support ref: {ref}",
      },
    },
  );

  await waitFor(() => expect(ui.getByTestId("homework-start-tell-grownup")).toBeTruthy());
  expect(ui.queryByText(/learning-svc/i)).toBeNull();
  expect(ui.queryByText(/10\.0\.0\.4/)).toBeNull();
  expect(ui.queryByText(/ERR-98765/)).toBeNull();

  // Support reference is only shown after tapping "Tell a grown-up".
  fireEvent.press(ui.getByTestId("homework-start-tell-grownup"));
  expect(await ui.findByText(/ERR-98765/)).toBeTruthy();
}, 15_000);

test("B7 (RT-16): unmounting within 300ms of typing flushes the pending homework draft", async () => {
  mockPatchHomeworkSessionState.mockClear();
  mockStartHomeworkSession.mockResolvedValue({
    status: "success",
    data: {
      sessionId: "sess-draft-1",
      assignmentId: "homework-draft",
      subject: "math",
      adaptedProblems: [{ problemNumber: 1, text: "What is 6 + 7?" }],
      messages: [],
    },
  });
  const assignment = {
    id: "homework-draft",
    subject: "math",
    status: "READY",
    problemCount: 1,
    createdAt: "2026-08-25T00:00:00Z",
  };
  const useData = (_fetcher: unknown, _deps: unknown, empty: unknown) =>
    Array.isArray(empty)
      ? { status: "success", data: [assignment], reload: jest.fn() }
      : { status: "success", data: { id: "learner-1" }, reload: jest.fn() };

  const ui = renderMobileScreen(
    "../../../screens/HomeworkSession",
    "HomeworkSession",
    {},
    { useData, routeParams: { assignmentId: "homework-draft" } },
  );

  const input = await ui.findByTestId("homework-typed-answer");
  fireEvent.changeText(input, "13");
  // Debounce is 300ms: immediately after typing, patch has not fired yet.
  expect(mockPatchHomeworkSessionState).not.toHaveBeenCalled();

  // Unmounting before 300ms must flush the pending draft rather than dropping it.
  ui.unmount();
  await waitFor(() => expect(mockPatchHomeworkSessionState).toHaveBeenCalledTimes(1));
  expect(mockPatchHomeworkSessionState).toHaveBeenCalledWith(
    "sess-draft-1",
    expect.objectContaining({
      drafts: expect.objectContaining({
        "1": expect.objectContaining({ answerText: "13" }),
      }),
    }),
  );
}, 15_000);
