import { test, expect } from "@playwright/test";

/**
 * End-to-end smoke of the public help surface. Verifies the Definition-of-Done
 * navigation/article/search/support/SEO behaviors against a running instance.
 */

test.describe("navigation", () => {
  test("homepage shows the hero, search, and category cards", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toContainText(/can we help/i);
    await expect(page.getByRole("combobox").first()).toBeVisible();
    // Featured category cards are real links.
    await expect(page.getByRole("link", { name: /Getting Started/i }).first()).toBeVisible();
  });

  test("every featured category card opens a populated page", async ({ page }) => {
    for (const slug of ["getting-started", "ai-tutors", "families-care-teams", "schools-districts", "privacy-data", "billing-plans"]) {
      await page.goto(`/${slug}`);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      // At least one article link present (populated, not a stub).
      await expect(page.locator('a[href^="/articles/"]').first()).toBeVisible();
    }
  });

  test("breadcrumbs and an article render fully", async ({ page }) => {
    await page.goto("/articles/add-a-learner");
    await expect(page.getByRole("heading", { level: 1 })).toContainText(/Adding a learner/i);
    await expect(page.getByRole("navigation", { name: /breadcrumb/i })).toBeVisible();
    await expect(page.getByText(/Was this article helpful/i)).toBeVisible();
  });
});

test.describe("search", () => {
  test("opens the matching article from search and restores the query on Back", async ({ page }) => {
    test.setTimeout(90_000); // Local Next.js also compiles the article on first navigation.
    await page.goto("/");
    // The redesigned home also has a role filter (a select); name the search field.
    const search = page.getByRole("main").locator('input[name="q"][role="combobox"]');
    await search.pressSequentially("add a learner");
    await expect(page.getByRole("option", { name: "Adding a learner", exact: true })).toBeVisible();
    await search.press("Enter");
    await expect(page).toHaveURL((url) => url.pathname === "/search" && url.searchParams.get("q") === "add a learner");
    const result = page.locator('main a[href="/articles/add-a-learner"]');
    await expect(result).toBeVisible();
    await result.click();
    await expect(page).toHaveURL(/\/articles\/add-a-learner$/, { timeout: 30_000 });
    await expect(page.getByRole("heading", { level: 1 })).toContainText(/adding a learner/i);
    await expect(page.getByRole("navigation", { name: /breadcrumb/i })).toBeVisible();
    await page.goBack();
    await expect(result).toBeVisible();
    await expect(search).toHaveValue("add a learner");
  });

  test("synonym query works (cancel plan → cancellation)", async ({ page }) => {
    await page.goto("/search?q=cancel%20plan");
    await expect(page.locator('a[href="/articles/cancellation"]')).toBeVisible();
  });

  test("no-result query shows recovery + contact", async ({ page }) => {
    await page.goto("/search?q=zzqxwvk");
    await expect(page.getByText(/No results/i)).toBeVisible();
    await expect(page.getByRole("link", { name: /Contact Support/i }).first()).toBeVisible();
  });
});

test.describe("support", () => {
  test("invalid submission shows field errors; valid one creates a request", async ({ page }) => {
    await page.goto("/contact");
    await page.getByRole("button", { name: /Send request/i }).click();
    // Native required validation or our field errors block submission (still on /contact).
    await expect(page).toHaveURL(/\/contact$/);

    await page.getByLabel(/Your name/i).fill("E2E Tester");
    await page.getByLabel(/Email/i).fill("e2e@example.com");
    await page.getByLabel(/Subject/i).fill("Smoke test request");
    await page.getByLabel(/How can we help/i).fill("This is an end-to-end smoke test submission.");
    await page.getByRole("checkbox").check();
    await page.getByRole("button", { name: /Send request/i }).click();
    await expect(page).toHaveURL(/\/contact\/success/);
    await expect(page.getByText(/AIVO-HC-/)).toBeVisible();
  });
});

test.describe("SEO + errors", () => {
  test("sitemap lists articles and robots disallows admin", async ({ request }) => {
    const sitemap = await (await request.get("/sitemap.xml")).text();
    expect(sitemap).toContain("/articles/add-a-learner");
    const robots = await (await request.get("/robots.txt")).text();
    expect(robots).toMatch(/Disallow:.*\/admin/);
  });

  test("unknown page returns a branded 404", async ({ page }) => {
    const res = await page.goto("/this-page-does-not-exist");
    expect(res?.status()).toBe(404);
    await expect(page.getByText(/couldn't find/i)).toBeVisible();
  });

  test("a renamed article slug permanently redirects", async ({ page }) => {
    await page.goto("/articles/pro-plan");
    await expect(page).toHaveURL(/\/articles\/aivo-pro$/);
  });
});
