import { expectEmojiFree, renderMobileScreen } from "./testSupport";

test("Badges renders a loading state without emoji", () => {
  const screen = renderMobileScreen("../../../screens/Badges", "Badges");
  expect(screen.getByTestId("badges-root")).toBeTruthy();
  expect(screen.getByTestId("badges-loading")).toBeTruthy();
  expectEmojiFree(screen.toJSON());
});
