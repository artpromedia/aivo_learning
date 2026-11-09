import { renderBatch4Screen } from "./batch-4-test-utils";

test("TeacherSyllabus renders the curriculum workspace", () => {
  expect(renderBatch4Screen("TeacherSyllabus")).toBeTruthy();
});
