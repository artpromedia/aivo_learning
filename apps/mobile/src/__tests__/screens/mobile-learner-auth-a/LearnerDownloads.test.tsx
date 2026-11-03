import { expectEmojiFree, renderMobileScreen } from "./testSupport";

test("LearnerDownloads renders a foundation catalog surface without emoji", () => {
  const screen = renderMobileScreen("../../../screens/LearnerDownloads", "LearnerDownloads", {}, {
    translations: {
      "mobileLearnerAuthA.learnerDownloads.title": "Downloads",
      "learningExperience.offline.appOnly": "Offline packages are unavailable in this app.",
    },
  });

  expect(screen.getByTestId("learner-downloads-root")).toBeTruthy();
  expect(screen.getByText("Downloads")).toBeTruthy();
  expectEmojiFree(screen.toJSON());
});
