import { renderBatch4Screen } from "./batch-4-test-utils";

test("TeacherQuizzes renders the quiz workspace", () => {
  expect(renderBatch4Screen("TeacherQuizzes")).toBeTruthy();
});
