import { expectEmojiFree, renderMobileScreen } from "./testSupport";

test("Complete renders a truthful reward state without emoji", () => {
  const screen = renderMobileScreen("../../../screens/Complete", "Complete");
  expect(screen.getByTestId("learner-session-complete")).toBeTruthy();
  expectEmojiFree(screen.toJSON());
});
