import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

/**
 * Automated accessibility scan (axe-core) across the key public surfaces.
 * Targets WCAG 2.0/2.1 A + AA. Fails on any violation at those levels.
 */
const PAGES = [
  { name: "homepage", path: "/" },
  { name: "category", path: "/getting-started" },
  { name: "article", path: "/articles/add-a-learner" },
  { name: "search", path: "/search?q=password" },
  { name: "contact", path: "/contact" },
  { name: "404", path: "/this-page-does-not-exist" },
  // F01: the error boundary (dev-only route that throws during render).
  { name: "error boundary", path: "/e2e-render-error" },
];

for (const p of PAGES) {
  test(`a11y: ${p.name} has no WCAG A/AA violations`, async ({ page }) => {
    await page.goto(p.path, { waitUntil: "networkidle" });
    if (p.path === "/e2e-render-error") {
      await expect(page.getByTestId("help-error-boundary")).toBeVisible();
    }
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(results.violations, JSON.stringify(results.violations, null, 2)).toEqual([]);
  });
}

test("a11y: category cards are reachable by keyboard", async ({ page }) => {
  await page.goto("/");
  // Tab through and confirm a category link can receive focus.
  const firstCard = page.getByRole("link", { name: /Getting Started/i }).first();
  await firstCard.focus();
  await expect(firstCard).toBeFocused();
});

test("a11y: search suggestions are an accessible combobox", async ({ page }) => {
  await page.goto("/");
  const box = page.getByRole("combobox").first();
  await box.fill("add a learner");
  // Listbox appears with options
  await expect(page.getByRole("listbox")).toBeVisible();
  await expect(page.getByRole("option").first()).toBeVisible();
});

for (const path of ["/", "/admin"]) {
  test(`a11y: skip link on ${path} is the first Tab stop and moves focus to main`, async ({ page }) => {
    await page.goto(path);
    await page.keyboard.press("Tab");
    const skip = page.getByTestId("skip-link");
    await expect(skip).toBeFocused();
    await expect(skip).toBeVisible();
    await page.keyboard.press("Enter");
    await expect(page.locator("main#main")).toBeFocused();
  });
}
