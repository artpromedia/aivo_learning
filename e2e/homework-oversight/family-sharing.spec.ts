import { expect, test } from "@playwright/test";

function required(name: string) {
  const value = process.env[name];
  if (!value) throw new Error(`The synthetic homework oversight fixture requires ${name}`);
  return value;
}

// Dedicated synthetic worksheet with at least one delivered hint. Both personas
// already have authenticated sessions; all homework reads and writes use the UI.
test("a parent reviews a worksheet and controls the linked teacher's access", async ({ browser }) => {
  const baseURL = required("E2E_BASE_URL");
  const learner = required("E2E_HOMEWORK_LEARNER_ID");
  const assignment = required("E2E_HOMEWORK_ASSIGNMENT_ID");
  const parentContext = await browser.newContext({ baseURL, storageState: required("E2E_HOMEWORK_PARENT_STORAGE_STATE") });
  const teacherContext = await browser.newContext({ baseURL, storageState: required("E2E_HOMEWORK_TEACHER_STORAGE_STATE") });
  const parent = await parentContext.newPage();
  const teacher = await teacherContext.newPage();
  const parentRow = parent.getByTestId(`parent-uploaded-homework-${assignment}`);
  const teacherRow = teacher.getByTestId(`teacher-uploaded-homework-${assignment}`);
  const review = /^(Review homework|Revisar tarea)$/;
  const share = parentRow.getByRole("button", { name: /Share this worksheet|Compartir esta tarea/i });
  const revoke = parentRow.getByRole("button", { name: /Stop sharing|Dejar de compartir/i });
  let fixtureWasPrivate = false;
  try {
    await parent.goto(`/parent/learners/${learner}/homework`);
    await parentRow.getByRole("button", { name: review }).click();
    await expect(parentRow.getByText(/Homework Helper minutes left|Minutos disponibles/)).toBeVisible();
    await expect(share).toBeVisible();
    // The synthetic fixture starts private; do not change an existing grant.
    await teacher.goto(`/teacher/students/${learner}/work`);
    await expect(teacher.getByRole("heading", { name: review })).toBeVisible();
    await expect(teacherRow).toHaveCount(0);
    fixtureWasPrivate = true;
    await share.click();
    await expect(revoke).toBeVisible();
    await teacher.reload();
    await teacherRow.getByRole("button", { name: review }).click();
    await expect(teacherRow.getByRole("heading", { name: /Help given|Ayuda recibida/ })).toBeVisible();
    await expect(teacherRow.getByRole("listitem").filter({ hasText: required("E2E_HOMEWORK_HINT_TEXT") })).toBeVisible();
    await expect(teacherRow.getByText(/Homework Helper minutes left|Minutos disponibles/)).toHaveCount(0);
    await revoke.click();
    await expect(share).toBeVisible();
    await teacher.reload();
    await expect(teacher.getByRole("heading", { name: review })).toBeVisible();
    await expect(teacherRow).toHaveCount(0);
  } finally {
    // Restore even if an assertion following the write failed.
    if (fixtureWasPrivate && await revoke.isVisible()) { await revoke.click(); await expect(share).toBeVisible(); }
    await teacherContext.close();
    await parentContext.close();
  }
});
