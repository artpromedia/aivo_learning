import { expectEmojiFree, renderMobileScreen } from "./testSupport";

test("LearnerHome renders a truthful home state without emoji", () => {
  const { toJSON } = renderMobileScreen("../../../screens/LearnerHome", "LearnerHome");
  expectEmojiFree(toJSON());
});
