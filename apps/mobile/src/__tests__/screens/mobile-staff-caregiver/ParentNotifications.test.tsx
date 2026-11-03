import { renderBatch4Screen } from "./batch-4-test-utils";

test("ParentNotifications renders from confirmed reads", () => {
  expect(renderBatch4Screen("ParentNotifications")).toBeTruthy();
});
