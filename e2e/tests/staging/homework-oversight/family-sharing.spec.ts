import { expect, test } from "@playwright/test";

function required(name: string) {
  const value = process.env[name];
  if (!value) throw new Error(`The synthetic homework oversight fixture requires ${name}`);
  return value;
}

// Dedicated synthetic worksheet with at least one delivered hint. Both personas
// already have authenticated sessions; all homework reads and writes use the UI.
test("a parent reviews a worksheet and controls the linked teacher's access", async ({ browser }, info) => {
  test.skip(
    info.project.name === "staging-homework-oversight-chromium" &&
      !process.env.E2E_HOMEWORK_PARENT_STORAGE_STATE && !process.env.E2E_HOMEWORK_TEACHER_STORAGE_STATE,
    "Supply the disposable homework parent and teacher sessions to run this staging project.",
  );
  const baseURL = required("E2E_BASE_URL");
  const target = new URL(baseURL);
  if (!/^https?:$/.test(target.protocol) ||
      !["staging.aivolearning.com", "localhost", "127.0.0.1", "[::1]"].includes(target.hostname)) {
    throw new Error("Homework sharing writes require the Aivo staging host or loopback.");
  }
  const learner = encodeURIComponent(required("E2E_HOMEWORK_LEARNER_ID"));
  const assignment = required("E2E_HOMEWORK_ASSIGNMENT_ID");
  const hintText = required("E2E_HOMEWORK_HINT_TEXT");
  const parentState = required("E2E_HOMEWORK_PARENT_STORAGE_STATE");
  const teacherState = required("E2E_HOMEWORK_TEACHER_STORAGE_STATE");
  const parentContext = await browser.newContext({ baseURL, storageState: parentState });
  const teacherContext = await browser.newContext({ baseURL, storageState: teacherState });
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
    await expect(parent).toHaveURL(url => url.origin === target.origin);
    await parentRow.getByRole("button", { name: review }).click();
    await expect(parentRow.getByTestId("homework-minute-balance")).toBeVisible();
    await expect(share).toBeVisible();
    // The synthetic fixture starts private; do not change an existing grant.
    await teacher.goto(`/teacher/students/${learner}/work`);
    await expect(teacher).toHaveURL(url => url.origin === target.origin);
    await expect(teacher.getByRole("heading", { name: review })).toBeVisible();
    await expect(teacherRow).toHaveCount(0);
    fixtureWasPrivate = true;
    await share.click();
    await expect(revoke).toBeVisible();
    await teacher.reload();
    await teacherRow.getByRole("button", { name: review }).click();
    await expect(teacherRow.getByRole("heading", { name: /Help given|Ayuda recibida/ })).toBeVisible();
    await expect(teacherRow.getByRole("listitem").filter({ hasText: hintText })).toBeVisible();
    await expect(teacherRow.getByTestId("homework-minute-balance")).toHaveCount(0);
    await revoke.click();
    await expect(share).toBeVisible();
    await teacher.reload();
    await expect(teacher.getByRole("heading", { name: review })).toBeVisible();
    await expect(teacherRow).toHaveCount(0);
  } finally {
    // Restore even if an assertion following the write failed.
    try {
      if (fixtureWasPrivate && await revoke.isVisible()) { await revoke.click(); await expect(share).toBeVisible(); }
    } finally {
      await Promise.all([teacherContext.close(), parentContext.close()]);
    }
  }
});
