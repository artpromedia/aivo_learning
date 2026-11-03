import { expectEmojiFree, renderMobileScreen } from "./testSupport";

test("IepImport renders the import flow without emoji", () => {
  const screen = renderMobileScreen("../../../screens/IepImport", "IepImport");
  expect(screen.getByTestId("iep-import-root")).toBeTruthy();
  expectEmojiFree(screen.toJSON());
});
