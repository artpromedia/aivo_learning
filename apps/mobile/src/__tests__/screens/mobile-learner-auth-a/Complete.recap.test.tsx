import { renderMobileScreen } from "./testSupport";
import { fireEvent, waitFor } from "@testing-library/react-native";
import { getLearnerStageEnabled } from "@/lib/api/learner-stage";
import { lastLessonCompletion, type LessonCompletionRecap } from "@mobile/lib/lastLessonRewards";

jest.mock("@/lib/api/learner-stage", () => ({ getLearnerStageEnabled: jest.fn() }));
jest.mock("@mobile/lib/lastLessonRewards", () => ({ lastLessonRewards: jest.fn(() => null), lastLessonCompletion: jest.fn(() => null) }));

const translations = {
  "mobile.learner.complete.titleLesson": "Lesson complete",
  "mobile.learner.complete.titleLessonNamed": "Lesson complete. Great work, {name}!",
  "mobile.learner.complete.titleHomework": "Homework complete",
  "mobile.learner.complete.titleHomeworkNamed": "Homework complete. Great work, {name}!",
  "mobile.learner.complete.recapMinutes": "{count} minutes of learning",
  "mobile.learner.complete.recapHints": "Used {count} hints",
  "mobile.learner.complete.recapNoHints": "Did it with no hints",
  "mobile.learner.complete.recapGoal": "Worked on: {goal}",
  "mobile.learner.complete.backToToday": "Back to Today",
};

const recap = (over: Partial<LessonCompletionRecap> = {}): LessonCompletionRecap => ({
  mode: "lesson", learnerName: "Maya", stars: 3, mins: 7, hintsUsed: 2, breaks: 0, independent: null, goal: "Add fractions with like denominators", ...over,
});

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(getLearnerStageEnabled).mockResolvedValue(false);
});

async function renderComplete() {
  const screen = renderMobileScreen("../../../screens/Complete", "Complete", {}, { translations });
  await waitFor(() => expect(screen.getByTestId("learner-session-complete")).toBeTruthy());
  return screen;
}

test("RT-01: the lesson celebration uses the real learner name, lesson wording and the real recap", async () => {
  jest.mocked(lastLessonCompletion).mockReturnValue(recap());
  const screen = await renderComplete();
  const text = JSON.stringify(screen.toJSON());
  expect(text).not.toMatch(/Jordan/);
  expect(text).not.toMatch(/money/i);
  expect(screen.getByText("Lesson complete. Great work, Maya!")).toBeTruthy();
  expect(screen.getByText("Worked on: Add fractions with like denominators")).toBeTruthy();
  expect(screen.getByText("7 minutes of learning")).toBeTruthy();
  expect(screen.getByText("Used 2 hints")).toBeTruthy();
});

test("RT-01: homework mode says homework", async () => {
  jest.mocked(lastLessonCompletion).mockReturnValue(recap({ mode: "homework", hintsUsed: 0 }));
  const screen = await renderComplete();
  expect(screen.getByText("Homework complete. Great work, Maya!")).toBeTruthy();
  expect(screen.getByText("Did it with no hints")).toBeTruthy();
});

test("RT-01: with no session summary there is no recap card and no invented lines", async () => {
  jest.mocked(lastLessonCompletion).mockReturnValue(null);
  const screen = await renderComplete();
  expect(screen.queryByTestId("complete-recap")).toBeNull();
  expect(JSON.stringify(screen.toJSON())).not.toMatch(/Jordan|money/i);
  expect(screen.getByText("Lesson complete. Great work, Alex!")).toBeTruthy();
});

test("RT-11: Back to Today is the primary exit and goes home", async () => {
  jest.mocked(lastLessonCompletion).mockReturnValue(recap());
  const screen = await renderComplete();
  fireEvent.press(screen.getByTestId("complete-back-to-today"));
  const context = require("@mobile/AppContext").useApp();
  expect(context.navigate).toHaveBeenCalledWith("home");
});
