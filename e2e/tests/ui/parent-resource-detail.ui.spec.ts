import { test, expect } from "@playwright/test";
import { roleContext } from "../../utils/session";

/**
 * Journey resource-detail (e2e/journeys/journey-manifest.yaml): a parent opens
 * a guide from the library and reads the WRITTEN article at its slug; saving
 * a guide persists server-side; an unknown slug is a real 404; a learner
 * session never reaches the parent article.
 */

const PARENT = "resource-detail-e2e"; // dedicated id: this journey writes saved_resources
const SLUG = "visual-schedules-that-stick";
const TITLE = "Visual schedules that stick";

let appUp = false;
test.beforeAll(async ({ request }) => {
  try {
    appUp = (await request.get("/api/health")).ok();
  } catch {
    appUp = false;
  }
});
test.beforeEach(() => {
  test.skip(!appUp, "apps/web not reachable (webServer not booted / E2E_BASE_URL down)");
});

test("library → Read guide lands on the written article at its slug, and the back link returns to the library", async ({ browser, baseURL }) => {
  // Local next dev compiles the parent APIs and article route serially on
  // first navigation. Keep the deployed-server assertion budget unchanged.
  const navigationTimeout = process.env.E2E_BASE_URL ? 15_000 : 60_000;
  test.setTimeout(process.env.E2E_BASE_URL ? 60_000 : 180_000);
  const context = await roleContext(browser, baseURL!, "parent", PARENT);
  const page = await context.newPage();
  await page.goto("/parent/resources");
  const card = page.locator("div.shadow-card", { hasText: TITLE });
  await card.getByRole("link", { name: /Read guide/ }).click();

  await expect(page).toHaveURL(new RegExp(`/parent/resources/${SLUG}$`), { timeout: navigationTimeout });
  await expect(page.getByRole("heading", { level: 1, name: TITLE })).toBeVisible();
  const article = page.locator("article");
  await expect(article).toContainText("A visual schedule shows your child the shape of th");
  await expect(article.getByRole("heading", { level: 2 }).first()).toBeVisible();
  await expect(article).toContainText("Key takeaway");

  await page.locator("#main").getByRole("link", { name: "Resources" }).click();
  await expect(page).toHaveURL(/\/parent\/resources$/, { timeout: navigationTimeout });
  await expect(page.getByRole("heading", { level: 1, name: "Resources" })).toBeVisible();
  await context.close();
});

test("saving a guide is a server write: it survives a reload, and removing it does too", async ({ browser, baseURL }) => {
  const context = await roleContext(browser, baseURL!, "parent", PARENT);
  const page = await context.newPage();
  await page.goto("/parent/resources");
  const library = page.getByRole("region", { name: "Library" });
  const save = library.getByRole("button", { name: `Save resource: ${TITLE}` });
  const unsave = library.getByRole("button", { name: `Remove from saved: ${TITLE}` });

  if (await unsave.isVisible().catch(() => false)) {
    await unsave.click();
    await expect(save).toHaveAttribute("aria-pressed", "false");
  }
  await save.click();
  await expect(unsave).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await expect(unsave).toHaveAttribute("aria-pressed", "true");

  await unsave.click();
  await expect(save).toHaveAttribute("aria-pressed", "false");
  await page.reload();
  await expect(save).toHaveAttribute("aria-pressed", "false");
  await context.close();
});

test("an unknown slug is a 404 with a way home, never a blank article", async ({ browser, baseURL }) => {
  const context = await roleContext(browser, baseURL!, "parent", PARENT);
  const page = await context.newPage();
  const response = await page.goto("/parent/resources/no-such-guide-e2e");
  expect(response?.status()).toBe(404);
  await expect(page.locator("article")).toHaveCount(0);
  await expect(page.getByRole("link").filter({ hasText: /home/i }).first()).toBeVisible();
  await context.close();
});

test("a learner session opening a parent article gets the role denial, not the guide", async ({ browser, baseURL }) => {
  const context = await roleContext(browser, baseURL!, "learner");
  const page = await context.newPage();
  await page.goto(`/parent/resources/${SLUG}`);
  await expect(page.getByText("You don’t have access to this area")).toBeVisible();
  await expect(page.getByRole("heading", { name: TITLE })).toHaveCount(0);
  await expect(page.getByText("Key takeaway")).toHaveCount(0);
  await context.close();
});
