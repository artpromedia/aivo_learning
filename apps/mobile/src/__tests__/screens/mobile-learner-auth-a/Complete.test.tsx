import { expectEmojiFree, renderMobileScreen } from "./testSupport";
import { act, waitFor } from "@testing-library/react-native";
import { getLearnerStageEnabled } from "@/lib/api/learner-stage";
import { lastLessonRewards } from "@mobile/lib/lastLessonRewards";

jest.mock("@/lib/api/learner-stage", () => ({ getLearnerStageEnabled: jest.fn() }));
jest.mock("@mobile/lib/lastLessonRewards", () => ({ lastLessonRewards: jest.fn(() => null), lastLessonCompletion: jest.fn(() => null) }));
beforeEach(() => { jest.clearAllMocks(); });

test("Complete renders a truthful reward state without emoji for the legacy cohort", async () => {
  jest.mocked(getLearnerStageEnabled).mockResolvedValue(false);
  const screen = renderMobileScreen("../../../screens/Complete", "Complete");
  await waitFor(() => expect(screen.getByTestId("learner-session-complete")).toBeTruthy());
  expectEmojiFree(screen.toJSON());
});

test("flag-on legacy deep links route to Today without reading a module reward snapshot", async () => {
  let settle!: (enabled: boolean) => void;
  jest.mocked(getLearnerStageEnabled).mockImplementation(() => new Promise((resolve) => { settle = resolve; }));
  const screen = renderMobileScreen("../../../screens/Complete", "Complete");
  expect(screen.queryByTestId("learner-session-complete")).toBeNull();
  expect(lastLessonRewards).not.toHaveBeenCalled();
  const context = require("@mobile/AppContext").useApp();
  await act(async () => settle(true));
  await waitFor(() => expect(context.navigate).toHaveBeenCalledWith("home"));
  expect(lastLessonRewards).not.toHaveBeenCalled();
  expect(screen.queryByTestId("learner-session-complete")).toBeNull();
});
