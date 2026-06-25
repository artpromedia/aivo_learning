import { test, expect } from "@playwright/test";

/**
 * Visual-regression baselines for the core surfaces. First run (or
 * `--update-snapshots`) records the baselines committed under e2e/__screenshots__;
 * subsequent runs fail on unexpected visual diffs. Animations are disabled and a
 * fixed viewport is used for determinism.
 */
test.use({ viewport: { width: 1280, height: 900 } });

const PAGES = [
  { name: "home", path: "/" },
  { name: "category-getting-started", path: "/getting-started" },
  { name: "article-add-a-learner", path: "/articles/add-a-learner" },
  { name: "billing-plans", path: "/billing-plans" },
  { name: "contact", path: "/contact" },
];

for (const p of PAGES) {
  test(`visual: ${p.name}`, async ({ page }) => {
    await page.goto(p.path, { waitUntil: "networkidle" });
    // Dismiss the consent banner so it doesn't overlay the snapshot.
    await page.evaluate(() => { document.cookie = "aivo_help_consent=denied; path=/"; });
    await page.reload({ waitUntil: "networkidle" });
    await expect(page).toHaveScreenshot(`${p.name}.png`, {
      fullPage: true,
      animations: "disabled",
      maxDiffPixelRatio: 0.02,
    });
  });
}
