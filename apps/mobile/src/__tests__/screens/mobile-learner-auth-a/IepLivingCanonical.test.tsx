import { expectEmojiFree, renderMobileScreen } from "./testSupport";

test("IepLivingCanonical renders a learner plan surface without emoji", () => {
  const { toJSON } = renderMobileScreen("../../../screens/IepLivingCanonical", "IepLivingCanonical");
  expectEmojiFree(toJSON());
});
