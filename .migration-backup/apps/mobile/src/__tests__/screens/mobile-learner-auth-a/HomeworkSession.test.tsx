import { expectEmojiFree, renderMobileScreen } from "./testSupport";

test("HomeworkSession renders a truthful session state without emoji", () => {
  const { toJSON } = renderMobileScreen("../../../screens/HomeworkSession", "HomeworkSession");
  expectEmojiFree(toJSON());
});
