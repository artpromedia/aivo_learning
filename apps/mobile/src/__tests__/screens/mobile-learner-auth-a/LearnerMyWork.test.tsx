import { fireEvent } from "@testing-library/react-native";
import { expectEmojiFree, renderMobileScreen } from "./testSupport";

test("LearnerMyWork renders a truthful feed state without emoji", () => {
  const screen = renderMobileScreen("../../../screens/LearnerMyWork", "LearnerMyWork");
  expect(screen.getByTestId("work-feed-root")).toBeTruthy();
  expect(screen.getByTestId("work-tab-today")).toBeTruthy();
  expectEmojiFree(screen.toJSON());
});

const feedTranslations = {
  "learner.work.emptyTitle": "No work",
  "learner.work.emptyBody": "You are all caught up",
  "learner.work.emptyDoneTitle": "No completed work",
  "learner.work.emptyDoneBody": "Completed work appears here",
  "learner.work.notConnectedTitle": "Classroom not connected",
  "learner.work.notConnectedBody": "Connect a classroom to see its work",
  "learner.work.homeworkUnavailable": "Homework feed unavailable",
  "learner.work.classworkUnavailable": "Classwork feed unavailable",
  "learner.work.quizzesUnavailable": "Quizzes feed unavailable",
  "mobileFoundation.unavailableTitle": "Unavailable",
  "mobileFoundation.unavailableBody": "Work could not be confirmed",
  "mobileFoundation.retry": "Retry",
};

function renderEmptyFeed(sources: Record<string, string>, reload = jest.fn()) {
  const screen = renderMobileScreen(
    "../../../screens/LearnerMyWork",
    "LearnerMyWork",
    {},
    {
      translations: feedTranslations,
      useData: () => ({
        status: "success",
        data: { tab: "today", rows: [], sources },
        reload,
      }),
    },
  );
  return { screen, reload };
}

test("empty rows with an unavailable source show Unavailable and retry, not empty copy", () => {
  const { screen, reload } = renderEmptyFeed({
    classwork: "ok",
    homework: "unavailable",
    quizzes: "ok",
  });

  expect(screen.getByTestId("work-feed-source-unavailable")).toBeTruthy();
  expect(screen.getByText("Unavailable")).toBeTruthy();
  expect(screen.getByText("Homework feed unavailable")).toBeTruthy();
  expect(screen.queryByText("No work")).toBeNull();
  expect(screen.queryByText("You are all caught up")).toBeNull();

  fireEvent.press(screen.getByTestId("work-feed-retry"));
  expect(reload).toHaveBeenCalledTimes(1);
});

test("empty rows from healthy sources show confirmed-empty copy", () => {
  const { screen } = renderEmptyFeed({
    classwork: "ok",
    homework: "ok",
    quizzes: "ok",
  });

  expect(screen.getByText("No work")).toBeTruthy();
  expect(screen.getByText("You are all caught up")).toBeTruthy();
  expect(screen.getByTestId("work-feed-empty")).toBeTruthy();
  expect(screen.queryByText("Unavailable")).toBeNull();
});

test("unconnected classwork keeps its not-connected card when other sources are healthy", () => {
  const { screen } = renderEmptyFeed({
    classwork: "not_connected",
    homework: "ok",
    quizzes: "ok",
  });

  expect(screen.getByText("Classroom not connected")).toBeTruthy();
  expect(screen.getByText("Connect a classroom to see its work")).toBeTruthy();
  expect(screen.queryByText("No work")).toBeNull();
  expect(screen.queryByText("Unavailable")).toBeNull();
});

test("a pending feed exposes the loading state without claiming it is empty", () => {
  const screen = renderMobileScreen(
    "../../../screens/LearnerMyWork",
    "LearnerMyWork",
    {},
    { useData: () => ({ status: "loading" }) },
  );
  expect(screen.getByTestId("work-feed-loading")).toBeTruthy();
  expect(screen.queryByTestId("work-feed-empty")).toBeNull();
});

test("a failed feed read offers the same retry control as a source failure", () => {
  const reload = jest.fn();
  const screen = renderMobileScreen(
    "../../../screens/LearnerMyWork",
    "LearnerMyWork",
    {},
    { useData: () => ({ status: "error", reload }) },
  );
  expect(screen.getByTestId("work-feed-unavailable")).toBeTruthy();
  expect(screen.queryByTestId("work-feed-empty")).toBeNull();
  fireEvent.press(screen.getByTestId("work-feed-retry"));
  expect(reload).toHaveBeenCalledTimes(1);
});
