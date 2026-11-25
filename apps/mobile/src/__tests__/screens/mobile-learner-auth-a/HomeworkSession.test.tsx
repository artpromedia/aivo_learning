import { waitFor } from "@testing-library/react-native";
import { expectEmojiFree, renderMobileScreen } from "./testSupport";

const mockStartHomeworkSession = jest.fn();
jest.mock("@mobile/shared", () => ({
  api: {
    startHomeworkSession: (...args: unknown[]) => mockStartHomeworkSession(...args),
  },
}));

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
