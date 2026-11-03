import { renderBatch4Screen } from "./batch-4-test-utils";

test("ParentHome renders the parent dashboard", () => {
  expect(renderBatch4Screen("ParentHome")).toBeTruthy();
});
