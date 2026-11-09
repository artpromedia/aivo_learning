import { expectEmojiFree, renderMobileScreen } from "./testSupport";

test("InviteGate renders an invitation state without emoji", () => {
  const { toJSON } = renderMobileScreen("../../../screens/InviteGate", "InviteGate");
  expectEmojiFree(toJSON());
});
