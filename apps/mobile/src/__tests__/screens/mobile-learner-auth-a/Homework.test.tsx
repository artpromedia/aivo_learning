import { expectEmojiFree, renderMobileScreen } from "./testSupport";

test("Homework renders a truthful assignment state without emoji", () => {
  const screen = renderMobileScreen("../../../screens/Homework", "Homework");
  expect(screen.getByTestId("homework-root")).toBeTruthy();
  expectEmojiFree(screen.toJSON());
});
