import { expectEmojiFree, renderMobileScreen } from "./testSupport";

test("FocusDeviceSetup renders a device state without emoji", () => {
  const screen = renderMobileScreen("../../../screens/FocusDeviceSetup", "FocusDeviceSetup");
  expect(screen.getByTestId("focus-device-setup-root")).toBeTruthy();
  expectEmojiFree(screen.toJSON());
});
