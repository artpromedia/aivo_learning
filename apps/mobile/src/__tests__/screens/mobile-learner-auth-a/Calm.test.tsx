import { expectEmojiFree, renderMobileScreen } from "./testSupport";

test("Calm tools render without emoji", () => {
  const { toJSON } = renderMobileScreen("../../../screens/Calm", "Calm");
  expectEmojiFree(toJSON());
});
