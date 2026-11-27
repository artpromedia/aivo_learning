import { expect, type Page } from "@playwright/test";
import { button, emailEntry, enterWork, type PersonaData, type Work } from "./fixtures";

export async function createSeventhGrader(page: Page, name: string): Promise<{ id: string }> {
  await page.locator("#ln-name").fill(name);
  await page.locator("#ln-zip").fill("94110");
  const now = new Date();
  const schoolYear = now.getUTCFullYear() - Number(now.getUTCMonth() < 7);
  await page.locator("#ln-dob-day").fill("15");
  await page.locator("#ln-dob-month").selectOption("1");
  await page.locator("#ln-dob-year").fill(String(schoolYear - 12));
  await expect(page.getByTestId("grade-suggestion")).toContainText(/(?:grade|grado)\s*7/i);
  await page.getByTestId("grade-confirm").click();
  await button(page, /^No$/i).click();
  const created = page.waitForResponse(r => r.request().method() === "POST" && new URL(r.url()).pathname === "/api/parent/learners");
  await button(page, /add learner and continue|añadir.*continuar|agregar.*continuar/i).click();
  const response = await created;
  expect(response.ok()).toBe(true);
  const { data } = await response.json();
  expect(data.id).toBeTruthy();
  return data;
}

export async function signupAndAssess(page: Page, cfg: PersonaData["p1"]) {
  await page.goto("/");
  await page.getByTestId("lp-trigger").filter({ visible: true }).first().click();
  await page.getByTestId("lp-option-es").click();
  await expect(page.locator("html")).toHaveAttribute("lang", /^es/);
  await emailEntry(page, cfg.signupEmail, cfg.signupPassword, cfg.emailCode, true);
  await page.goto("/onboarding/learner/new");
  const data = await createSeventhGrader(page, "Mateo Synthetic");
  const learner = encodeURIComponent(data.id);
  await page.goto(`/onboarding/baseline-adaptive?learnerId=${learner}&step=consent`);
  await page.getByRole("checkbox").first().check();
  await button(page, /I agree.*continue|acepto.*continuar/i).click();
  await expect(page.getByRole("checkbox").first()).toBeHidden();
  await page.goto(`/assessment/${learner}`);
  const submit = button(page, /^(submit assessment|enviar evaluación)$/i);
  for (let section = 0; section < 18; section++) {
    await expect(submit.or(button(page, /save.*continue|guardar.*continuar/i)).first()).toBeVisible();
    if (await submit.isVisible()) break;
    for (const choice of await button(page, /^(I.m not sure( yet)?|no (estoy segur[oa]|lo sé))$/i).all()) await choice.click();
    for (const choice of await button(page, /^yes.*confirm this is accurate|^sí.*confirmo|^(standard|estándar|soccer|fútbol)$/i).all()) await choice.click();
    for (const field of await page.getByRole("textbox").all()) {
      if (!(await field.inputValue())) await field.fill("Mateo Synthetic: soccer, read aloud, extra time.");
    }
    const heading = page.getByRole("heading", { level: 1 }).first();
    const title = await heading.innerText();
    await button(page, /save.*continue|guardar.*continuar/i).first().click();
    await expect.poll(async () => (await submit.isVisible()) || (await heading.innerText()) !== title).toBe(true);
  }
  await page.getByRole("checkbox").first().check();
  await submit.click();
  const sync = page.getByTestId("role-assessment-sync-status");
  const checkSync = page.getByTestId("role-assessment-check-sync");
  await expect(sync).toBeVisible();
  await expect.poll(async () => {
    if (await checkSync.isVisible() && await checkSync.isEnabled()) await checkSync.click();
    return sync.getAttribute("data-sync-status");
  }, { timeout: 60_000, intervals: [1000, 2500] }).toBe("synced");
  await page.goto(`/parent/learners/${learner}/learning-profile`);
  await expect(page.locator("main")).toContainText(/soccer|fútbol/i);
  await expect(page.locator("main")).toContainText(/standard|estándar/i);
}

export async function discovery(page: Page, id: string, responses: Work[]) {
  expect(responses.length, "synthetic student responses for the pinned, reviewed activities").toBeGreaterThan(1);
  await page.goto(`/discovery-preparation/${encodeURIComponent(id)}`);
  await button(page, /start.*(baseline|discovery)|iniciar.*(descubrimiento|evaluación)/i).click();
  await button(page, /get started|comenzar/i).click();
  await button(page, /^continue$|^continuar$/i).click();
  await button(page, /ready to begin|list[oa] para empezar/i).click();
  for (const answer of responses) {
    await enterWork(page, answer);
    await button(page, /send my work|enviar mi trabajo/i).click();
    await expect(page.getByText(answer.prompt, { exact: true }).first()).toBeHidden();
  }
  await expect(page.getByText(/activities are complete|your work is ready for review|your learning path is ready|terminaste/i).first()).toBeVisible();
}

export async function studioResponse(page: Page, work: Work) {
  await enterWork(page, work);
  const verdict = page.locator('[data-status][role="status"]');
  await button(page, /(check|review) (my )?work|comprobar|revisar mi trabajo/i).click();
  await expect(verdict).toBeVisible();
  return verdict;
}
