import { expectEmojiFree, renderMobileScreen } from "./testSupport";

test("LearnerBaseline renders its learner session state without emoji", () => {
  const { toJSON } = renderMobileScreen("../../../screens/LearnerBaseline", "LearnerBaseline");
  expectEmojiFree(toJSON());
});
