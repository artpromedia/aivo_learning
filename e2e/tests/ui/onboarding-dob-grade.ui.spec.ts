import { expect, test, type Browser, type Page } from "@playwright/test";
import { mintCookie } from "../../utils/session";

/**
 * Add a learner with a date of birth, in a real browser against the real BFF
 * (dev server on PGlite). Contract: docs/onboarding/dob-grade-wire-contract.md.
 *
 * Dates are computed from the current school year (starts 1 August), so the
 * expected grade is a fixed fact on any day the suite runs: a child born on
 * 15 January N+6 years before the school year's start year is in Grade N+1
 * under California's 1 September cutoff. Each test mints its own parent id so
 * the learners it creates touch no other spec's roster.
 */
function schoolYearStart(today = new Date()): number {
  return today.getUTCMonth() + 1 >= 8 ? today.getUTCFullYear() : today.getUTCFullYear() - 1;
}
const Y = schoolYearStart();

async function openAddLearner(browser: Browser, baseURL: string, label: string): Promise<Page> {
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: "reduce" });
  const parentId = `e2e-dob-ui-${label}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const [name, value] = mintCookie("parent", parentId).split("=");
  await context.addCookies([
    { name, value, url: baseURL, httpOnly: true, sameSite: "Lax" },
    { name: "aivo_locale", value: "en", url: baseURL, sameSite: "Lax" },
  ]);
  const page = await context.newPage();
  await page.goto("/onboarding/learner/new");
  await expect(page.locator("#ln-name")).toBeVisible();
  return page;
}

async function fillLearner(page: Page, { name, day, month, year }: { name: string; day: string; month: string; year: string }) {
  await page.locator("#ln-name").fill(name);
  await page.locator("#ln-zip").fill("94110");
  await page.locator("#ln-dob-day").fill(day);
  await page.locator("#ln-dob-month").selectOption(month);
  await page.locator("#ln-dob-year").fill(year);
}

const cta = (page: Page) => page.getByRole("button", { name: "Add learner and continue" });

async function finish(page: Page, name: string) {
  await page.getByRole("button", { name: "No", exact: true }).click();
  await expect(cta(page)).toBeEnabled();
  const created = page.waitForResponse((r) => r.url().endsWith("/api/parent/learners") && r.request().method() === "POST");
  await cta(page).click();
  const res = await created;
  expect(res.status()).toBe(200);
  const district = page.getByTestId("district-not-sure");
  if (await district.isVisible().catch(() => false)) await district.click();
  await expect(page.getByRole("heading", { name: new RegExp(`${name} is added`) })).toBeVisible();
  return ((await res.json()) as { data: { gradeLevel: string; gradeSource: string } }).data;
}

test.describe("add learner: date of birth and grade suggestion", () => {
  test("a confirmed suggestion saves the suggested grade", async ({ browser, baseURL }) => {
    const page = await openAddLearner(browser, baseURL!, "confirm");
    await expect(cta(page)).toBeDisabled();
    await fillLearner(page, { name: "Mila", day: "15", month: "1", year: String(Y - 6) });
    const suggestion = page.getByTestId("grade-suggestion");
    await expect(suggestion).toContainText("Grade 1");
    await expect(suggestion).toContainText(`${Y}-${String((Y + 1) % 100).padStart(2, "0")}`);
    await page.getByTestId("grade-confirm").click();
    const learner = await finish(page, "Mila");
    expect(learner).toMatchObject({ gradeLevel: "Grade 1", gradeSource: "suggested_confirmed" });
  });

  test("Grade 7 and Grade 10 suggestions confirm to the exact grade", async ({ browser, baseURL }) => {
    for (const [grade, born] of [["7", Y - 12], ["10", Y - 15]] as const) {
      const page = await openAddLearner(browser, baseURL!, `g${grade}`);
      await fillLearner(page, { name: `Kid${grade}`, day: "15", month: "1", year: String(born) });
      await expect(page.getByTestId("grade-suggestion")).toContainText(`Grade ${grade}`);
      await page.getByTestId("grade-confirm").click();
      const learner = await finish(page, `Kid${grade}`);
      expect(learner.gradeLevel).toBe(`Grade ${grade}`);
      await page.context().close();
    }
  });

  test("a changed grade is kept, with a gentle note when it is far from the suggestion", async ({ browser, baseURL }) => {
    const page = await openAddLearner(browser, baseURL!, "change");
    await fillLearner(page, { name: "Theo", day: "15", month: "1", year: String(Y - 6) });
    await expect(page.getByTestId("grade-suggestion")).toContainText("Grade 1");
    await page.getByTestId("grade-change").click();
    await page.getByTestId("exact-grade-4").click();
    await expect(page.getByTestId("grade-far-note")).toBeVisible();
    const learner = await finish(page, "Theo");
    expect(learner).toMatchObject({ gradeLevel: "Grade 4", gradeSource: "parent_override" });
  });

  test("a birthday near the cutoff offers both grades", async ({ browser, baseURL }) => {
    const page = await openAddLearner(browser, baseURL!, "near");
    await fillLearner(page, { name: "Ana", day: "30", month: "8", year: String(Y - 6) });
    // Near the cutoff the suggestion offers both grades instead of one to
    // confirm (DobGradeFields nearCutoff branch), by id, never copy.
    await expect(page.getByTestId("grade-suggestion")).toBeVisible();
    await expect(page.getByTestId("grade-confirm")).toHaveCount(0);
    await expect(page.locator('[data-testid^="suggested-grade-"]')).toHaveCount(2);
    await page.getByTestId("suggested-grade-K").click();
    const learner = await finish(page, "Ana");
    expect(learner).toMatchObject({ gradeLevel: "K", gradeSource: "parent_selected" });
  });

  test("an impossible date is refused before anything is sent", async ({ browser, baseURL }) => {
    const page = await openAddLearner(browser, baseURL!, "invalid");
    let suggested = 0;
    page.on("request", (r) => {
      if (r.url().includes("/grade-suggestion")) suggested++;
    });
    await fillLearner(page, { name: "Zed", day: "31", month: "2", year: String(Y - 6) });
    // The date error is the field's own described-by message, by id, and it
    // is the "not a real day in the past" line (data-reason), not another
    // of the field's messages (required, too young, too old).
    await expect(page.locator("#ln-dob-error")).toBeVisible();
    await expect(page.locator("#ln-dob-error")).toHaveAttribute("data-reason", "invalid");
    await expect(page.locator("#ln-dob-day")).toHaveAttribute("aria-invalid", "true");
    await expect(page.locator("#ln-dob-day")).toHaveAttribute("aria-describedby", /\bln-dob-error\b/);
    await expect(cta(page)).toBeDisabled();
    expect(suggested).toBe(0);
  });
});
