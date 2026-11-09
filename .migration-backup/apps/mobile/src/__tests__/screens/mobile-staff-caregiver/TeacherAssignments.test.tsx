import { renderBatch4Screen } from "./batch-4-test-utils";

test("TeacherAssignments renders the assignments workspace", () => {
  expect(renderBatch4Screen("TeacherAssignments")).toBeTruthy();
});
