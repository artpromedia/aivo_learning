import { renderBatch4Screen } from "./batch-4-test-utils";

test("CaregiverHome renders its learner-scoped surface", () => {
  expect(renderBatch4Screen("CaregiverHome")).toBeTruthy();
});
