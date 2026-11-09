import { renderBatch4Screen } from "./batch-4-test-utils";

test("TeacherImplementation renders the implementation inbox", () => {
  expect(renderBatch4Screen("TeacherImplementation")).toBeTruthy();
});
