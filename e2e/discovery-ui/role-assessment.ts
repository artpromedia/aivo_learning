/**
 * Answers the role assessment runner (RoleAssessmentRunner) that is on screen
 * and submits it: "I'm not sure" where offered, the given choices, neutral
 * text, every checkbox, then the attestation and "Submit assessment". Shared
 * by the journeys that open the runner at /assessment/:learnerId and at
 * /onboarding/assessment.
 */
import { expect, type Page } from "@playwright/test";

export async function answerRoleAssessment(
  page: Page,
  answerOverrides: Record<string, string> = {},
): Promise<void> {
  await expect(page.getByRole("button", { name: /Save & continue/i }).first()).toBeVisible();

  for (let step = 0; step < 16; step += 1) {
    const submit = page.getByRole("button", { name: "Submit assessment", exact: true });
    if (await submit.isVisible().catch(() => false)) break;

    const unsureButtons = page.getByRole("button", { name: /^I'm not sure(?: yet)?$/i });
    const unsureCount = await unsureButtons.count();
    for (let index = 0; index < unsureCount; index += 1) {
      const button = unsureButtons.nth(index);
      if (await button.isVisible()) await button.click();
    }

    const confirmation = page.getByRole("button", { name: /Yes — I confirm this is accurate/i });
    if (await confirmation.isVisible().catch(() => false)) await confirmation.click();
    for (const label of Object.keys(answerOverrides)) {
      const choice = page.getByRole("button", { name: new RegExp(label, "i") });
      if (await choice.isVisible().catch(() => false)) await choice.click();
    }

    const textboxes = await page.getByRole("textbox").all();
    for (const input of textboxes) {
      if (await input.isVisible() && !(await input.inputValue())) {
        const question = await input.locator("xpath=ancestor::div[.//h3][1]").innerText().catch(() => "");
        await input.fill(
          /academic year/i.test(question) ? "2025-2026" :
          /school or district/i.test(question) ? "Not currently connected" :
          /who leads/i.test(question) ? "Home" :
          "Not specified",
        );
      }
    }
    for (const checkbox of await page.getByRole("checkbox").all()) {
      if (await checkbox.isVisible() && !(await checkbox.isChecked())) await checkbox.check();
    }

    const continueButton = page.getByRole("button", { name: /Save & continue/i }).first();
    const heading = page.getByRole("heading", { level: 1 }).first();
    const headingBefore = await heading.innerText().catch(() => "");
    const sectionSave = page.waitForResponse((response) =>
      response.url().includes("/api/assessments/") &&
      response.request().method() === "PATCH",
    );
    await continueButton.click();
    await sectionSave;
    // The runner advances (setStep) only AFTER the PATCH resolves, so wait for
    // the next section — or the review step's submit — to render before the
    // loop reads the page again; otherwise a slow re-render leaves the loop on
    // the old section and it waits for a Save & continue the review never has.
    await expect
      .poll(async () =>
        (await submit.isVisible().catch(() => false)) ||
        (await heading.innerText().catch(() => headingBefore)) !== headingBefore,
      )
      .toBe(true);
  }

  // The attestation that gates submit is a checkbox (RoleAssessmentRunner
  // AttestationBar); a missing one is a product regression, not a fallback.
  const attestation = page.getByRole("checkbox");
  await expect(attestation.first(), "the attestation checkbox gates submit").toBeVisible();
  const first = attestation.first();
  if (!(await first.isChecked())) await first.check();
  await page.getByRole("button", { name: "Submit assessment", exact: true }).click();
  // The submitted panel, by id: its sync badge renders whatever the sync state.
  await expect(page.getByTestId("role-assessment-sync-status")).toBeVisible();
}
