import { expectEmojiFree, renderMobileScreen } from "./testSupport";

test("IepCreate renders the create flow without emoji", () => {
  const { toJSON } = renderMobileScreen("../../../screens/IepCreate", "IepCreate");
  expectEmojiFree(toJSON());
});
