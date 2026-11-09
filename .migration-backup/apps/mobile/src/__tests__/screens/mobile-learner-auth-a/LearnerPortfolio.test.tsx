import { expectEmojiFree, renderMobileScreen } from "./testSupport";

test("LearnerPortfolio renders a private portfolio surface without emoji", () => {
  const screen = renderMobileScreen("../../../screens/LearnerPortfolio", "LearnerPortfolio");
  expect(screen.getByTestId("learner-portfolio-root")).toBeTruthy();
  expect(screen.getByTestId("portfolio-privacy-note")).toBeTruthy();
  expectEmojiFree(screen.toJSON());
});
