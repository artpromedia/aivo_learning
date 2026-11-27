import { expect, test } from "@playwright/test";

function fixture(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`The S15 synthetic family fixture requires ${name}`);
  return value;
}

test("S15: a billing parent can review cancellation and withdraw a request for one child", async ({ page }) => {
  fixture("E2E_BASE_URL");
  fixture("E2E_PARENT_STORAGE_STATE");
  const learner = fixture("E2E_STAGING_LEARNER_ID");
  const sibling = fixture("E2E_S15_SIBLING_ID");
  expect(sibling).not.toBe(learner);
  await page.goto("/parent/billing");
  const row = page.getByRole("row").filter({ has: page.locator(`a[href$="learnerId=${encodeURIComponent(learner)}"]`) });
  const open = row.getByRole("button", { name: "Cancel", exact: true });
  await open.click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("saved progress");
  // Wait until the server's cancellation preview exposes both terminal actions.
  const buttons = dialog.getByRole("button");
  await expect(buttons).toHaveCount(2);
  await buttons.last().focus(); await page.keyboard.press("Tab");
  await expect(buttons.first()).toBeFocused();
  await page.keyboard.press("Shift+Tab"); await expect(buttons.last()).toBeFocused();
  await page.keyboard.press("Escape"); await expect(dialog).toBeHidden();
  await expect(open).toBeFocused();

  await page.goto("/parent/privacy/delete");
  const section = page.getByRole("region", { name: "Delete one learner’s family data" });
  const choose = section.getByRole("combobox", { name: "Choose a learner" });
  await choose.selectOption(learner);
  await section.getByRole("textbox").fill("DELETE");
  await choose.selectOption(sibling);
  await expect(section.getByRole("button", { name: "Request deletion for this learner" })).toBeDisabled();
  await choose.selectOption(learner);
  await section.getByRole("textbox").fill("DELETE");
  const submit = section.getByRole("button", { name: "Request deletion for this learner" });
  const learnerPath = `/api/parent/learners/${encodeURIComponent(learner)}/deletion-request`;
  let requestId: string | undefined;
  try {
    const [submitted] = await Promise.all([
      page.waitForResponse((res) => res.request().method() === "POST" && new URL(res.url()).pathname === learnerPath),
      submit.click(),
    ]);
    expect(submitted.ok()).toBe(true);
    requestId = (await submitted.json()).data.id;
    expect(requestId).toBeTruthy();
    await page.reload();
    const pending = section.getByTestId(`learner-deletion-${requestId}`);
    await expect(pending).toContainText("Waiting for the grace period to end.");
    await expect(pending).toContainText("Erasure can begin");
    const options = await choose.locator("option").evaluateAll((nodes) => nodes.map((node) => (node as HTMLOptionElement).value));
    expect(options).toContain(sibling);
    const [withdrawn] = await Promise.all([
      page.waitForResponse((res) => res.request().method() === "DELETE" && new URL(res.url()).pathname === learnerPath),
      pending.getByRole("button", { name: "Withdraw request" }).click(),
    ]);
    expect(withdrawn.ok()).toBe(true);
    await page.reload();
    await expect(pending).toContainText("The request was withdrawn.");
  } finally {
    // Recover from an earlier UI assertion without leaving a synthetic child
    // scheduled for erasure. Only withdraw the request created by this run.
    if (requestId) {
      const status = await page.request.get(learnerPath);
      expect(status.ok()).toBe(true);
      const current = (await status.json()).data;
      if (current?.id === requestId && current.status === "pending") {
        const withdrawn = await page.request.delete(learnerPath);
        expect(withdrawn.ok()).toBe(true);
      }
    }
  }
});
