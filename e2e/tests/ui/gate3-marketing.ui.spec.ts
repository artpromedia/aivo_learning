import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test, type Page } from "@playwright/test";

// Run from e2e with the local ui-chromium project. Public pages require no
// accounts. Allow only read requests to the local app.
test.use({ locale: "en-GB", serviceWorkers: "block" });

// Compile the pages these journeys navigate to before any journey starts. On a
// cold CI dev server the first compile of /trust/evidence outlasted the
// navigation wait (run 48588596951). Only "the server answered" is asserted.
test.beforeAll(async ({ request }) => {
  test.setTimeout(600_000);
  for (const route of ["/", "/family-experiences", "/trust/evidence", "/trust/ai-governance", "/trust/subprocessors"]) {
    const res = await request.get(route, { timeout: 180_000 });
    expect(res.status(), `compile warm-up ${route}`).toBeLessThan(500);
  }
});

test.beforeEach(async ({ page, baseURL }) => {
  if (!baseURL || !["localhost", "127.0.0.1", "[::1]"].includes(new URL(baseURL).hostname)) {
    throw new Error("The Gate 3 smoke suite requires a loopback E2E_BASE_URL.");
  }
  const { origin } = new URL(baseURL);
  await page.route("**/*", (route) => {
    const request = route.request();
    return new URL(request.url()).origin === origin && ["GET", "HEAD"].includes(request.method())
      ? route.continue()
      : route.abort();
  });
  const essential = page.locator("[data-consent-choice]").first();
  await page.addLocatorHandler(essential, async () => essential.click());
});

// The approved wording for which model serves learners is the claims registry's
// model-disclosure record. This journey used to require the sentence "Aivo
// EduCore Model", from copy that said Aivo runs its own models in production.
// The record rules that out, the trust pages moved to the record on
// 2026-12-13, and the baseline is re-recorded here to the record itself: the
// pages must print it in full and must not name EduCore.
const modelDisclosure = (
  JSON.parse(
    readFileSync(resolve(__dirname, "../../../packages/public-claims-registry/src/records.json"), "utf8"),
  ) as { records: { claimId: string; publicText: string }[] }
).records.find((record) => record.claimId === "model-disclosure")?.publicText;

const averages = ["45.3", "63.1", "−2.05", "−0.78", "50.6%", "88.9%", "−1.72", "−0.58"];

async function checkCohort(page: Page) {
  const main = page.getByRole("main");
  await expect(main.locator("#pilot-averages")).toContainText("47 learners");
  await expect(main.locator("article dd bdi")).toHaveText(averages);
  await expect(main.locator("#pilot-weeks tbody tr")).toHaveCount(4);
  const method = main.locator("#reporting-method");
  await expect(method).toContainText("no comparison group");
  await expect(method).toContainText("Live speech assessment was unavailable");
}

test("a family can retry, pause and complete all six steps without an account", async ({ page }) => {
  await page.goto("/");
  const launch = page.getByRole("main").getByRole("button", { name: /Try a guided math lesson/i });
  await launch.click();
  const lesson = page.getByRole("dialog", { name: "Share a sandwich with Nova" });
  const button = (name: string) => lesson.getByRole("button", { name, exact: true });
  await expect(button("Check")).toBeDisabled();
  await button("3 parts").click();
  await button("Check").click();
  await expect(lesson.getByRole("status")).toContainText("Try a different choice");
  await button("Hint").click();
  await expect(lesson.getByRole("status")).toContainText("two pieces of the same size");
  await button("I need a break").click();
  await button("Continue lesson").click();
  await expect(button("3 parts")).toHaveAttribute("aria-pressed", "true");
  const steps = [
    ["2 parts"],
    ["Ari", "Kai"],
    ["4 parts"],
    ["Ari", "Kai", "Jo", "Sam"],
    ["¼"],
    ["One fourth is", "one of four", "equal parts."],
  ];
  for (const [i, choices] of steps.entries()) {
    await expect(lesson.locator('[aria-current="step"] b')).toHaveText(String(i + 1));
    for (const choice of choices) await button(choice).click();
    await button("Check").click();
    await button(i === steps.length - 1 ? "Finish" : "Next").click();
  }
  await expect(lesson.getByRole("heading", { name: "You shared a sandwich!" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(lesson).toBeHidden();
  await expect(launch).toBeFocused();
});

test("the family link opens the cohort, six modeled reports and their chart values on mobile", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  const main = page.getByRole("main");
  await main.getByRole("link", { name: "Family experiences", exact: true }).click();
  await expect(page).toHaveURL(/\/family-experiences\/?$/);
  await checkCohort(page);
  const button = (name: string) => main.getByRole("button", { name, exact: true });
  await button("Level of support").click();
  await expect(button("Level of support")).toHaveAttribute("aria-pressed", "true");
  await button("Bars").click();
  await expect(button("Bars")).toHaveAttribute("aria-pressed", "true");
  await button("Radar").click();
  await expect(button("Radar")).toHaveAttribute("aria-pressed", "true");
  await button("Featured examples (6)").click();
  const cases = main.locator("#example-reports").getByRole("button");
  await expect(cases).toHaveCount(6);
  await main.locator("details > summary", { hasText: "Read the chart values" }).click();
  const starts = ["45.2", "35.9", "46.9", "47.1", "45.2", "47"];
  for (const [i, first] of starts.entries()) {
    await cases.nth(i).click();
    await expect(cases.nth(i)).toHaveAttribute("aria-pressed", "true");
    await expect(main.locator("article dd bdi").first()).toHaveText(first);
    await expect(main.locator("details table tbody td:visible")).toHaveCount(10);
    await expect(main).toContainText("Does not show any individual child.");
    await expect(main.locator("#pilot-averages")).toHaveCount(0);
  }
  await button("Cohort overview").click();
  await checkCohort(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("Trust presents the same measured figures, the approved model disclosure and the email service", async ({
  page,
}) => {
  await page.goto("/");
  const main = page.getByRole("main");
  await main.getByRole("link", { name: "Pilot evidence", exact: true }).click();
  await expect(page).toHaveURL(/\/trust\/evidence\/?$/);
  await checkCohort(page);
  await expect(main.locator("#example-reports")).toHaveCount(0);
  await expect(main.getByRole("button", { name: /Featured examples/ })).toHaveCount(0);
  const nav = page.getByRole("navigation", { name: "Main navigation" });
  for (const [label, path] of [
    ["AI governance", "/trust/ai-governance"],
    ["Service providers", "/trust/subprocessors"],
  ] as const) {
    const menu = nav.getByRole("button", { name: "Menu", exact: true });
    if (await menu.isVisible()) await menu.click();
    await nav.getByRole("button", { name: "Trust", exact: true }).click();
    const link = nav.getByRole("link", { name: label, exact: true });
    await expect(link).toHaveAttribute("href", path);
    await link.click();
    await expect(page).toHaveURL((url) => url.pathname.replace(/\/$/, "") === path);
    expect(modelDisclosure, "the claims registry holds the model-disclosure record").toBeTruthy();
    await expect(main).toContainText(modelDisclosure as string);
    await expect(main).not.toContainText(/EduCore/i);
  }
  const providers = main.locator("#subprocessors details");
  await expect(providers).toHaveCount(5);
  await expect(providers.filter({ hasText: "Verified" })).toHaveCount(5);
  await expect(main.locator("#subprocessors")).not.toContainText(/Anthropic|Inactive/i);
  const email = providers.filter({ hasText: "Twilio Inc. (SendGrid)" });
  await expect(email.locator("summary")).toContainText("All Aivo email");
  await email.locator("summary").click();
  await expect(email).toContainText("Email addresses and message content");
});
