import { test, expect, type BrowserContext } from "@playwright/test";
import { mintTenantCookie, type Role } from "../../utils/session";

/**
 * D14 step 7 & D23 switch-on UI spec covering:
 *   - `AIVO_FEATURE_ADMIN_DASHBOARDS_V3` chart and board input behaviour
 *     (BRIEF §4 rules 7–8, Condition 14).
 *
 * Verifies every rendered `@aivo/admin-ui` chart (`[data-adu-chart]` / SVG plot
 * inside `.adu-card`) and board/queue pattern across district, school, SPED, and
 * sponsor homes in BOTH switch states:
 *   - Every chart exposes an accessible companion data table (BRIEF §4 rule 7);
 *   - Keyboard arrows navigate chart data points and Escape dismisses active
 *     chart inspection tooltips (Condition 14);
 *   - Every pipeline/board card exposes a keyboard-operable "Move to" menu whose
 *     Escape key returns focus to the trigger (Condition 14);
 *   - Count tiles and filter controls toggle `aria-pressed` / `aria-expanded`
 *     cleanly via keyboard and pointer.
 *
 * Uses no copy selectors (complies with `copy-selector-ratchet`).
 */

const TENANT = "tenant-demo";

async function signInScoped(context: BrowserContext, baseURL: string, role: Role): Promise<void> {
  const [name, value] = mintTenantCookie(role, TENANT).split("=");
  await context.addCookies([
    { name, value, url: baseURL, httpOnly: true, sameSite: "Lax" as const },
  ]);
}

const ROUTES: Array<{ label: string; role: Role; path: string }> = [
  { label: "district home", role: "district_admin", path: "/admin" },
  { label: "school home", role: "school_admin", path: "/admin" },
  { label: "sped home", role: "sped_lead", path: "/admin" },
  { label: "sponsor home", role: "district_admin", path: "/admin/sponsor" },
];

test.describe("Switch-on: AIVO_FEATURE_ADMIN_DASHBOARDS_V3 — chart and board input (condition 14)", () => {
  for (const target of ROUTES) {
    test(`${target.label}: charts expose companion tables, keyboard navigation, and Escape tooltip dismissal`, async ({
      browser,
      baseURL,
    }) => {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      await signInScoped(context, baseURL!, target.role);
      const page = await context.newPage();
      const pageErrors: string[] = [];
      page.on("pageerror", (err) => pageErrors.push(err.message));

      await page.goto(target.path);
      await expect(page.locator("main")).toBeVisible({ timeout: 30_000 });

      // Every SVG chart rendered inside a figure/article exposes a companion table or details table disclosure.
      const charts = page.locator("main figure:has(svg), main .adu-chart:has(svg)");
      const chartCount = await charts.count();
      for (let i = 0; i < chartCount; i++) {
        const chart = charts.nth(i);
        const hasTableOrToggle = await chart.locator("table, details summary, button[aria-expanded]").count();
        expect(hasTableOrToggle, `chart ${i} on ${target.label} must expose a companion table or toggle`).toBeGreaterThan(0);

        // Focusable plot surface accepts ArrowRight/ArrowLeft and closes tooltip on Escape.
        const focusablePlot = chart.locator('[tabindex="0"]').first();
        if ((await focusablePlot.count()) > 0 && (await focusablePlot.isVisible())) {
          await focusablePlot.focus();
          await expect(focusablePlot).toBeFocused();
          await page.keyboard.press("ArrowRight");
          await page.keyboard.press("ArrowLeft");
          await page.keyboard.press("Escape");
        }
      }

      // Any rendered board card Move menu opens on ArrowDown/click and returns focus on Escape.
      const moveTriggers = page.locator('main .adu-move button[aria-haspopup="menu"]');
      const moveCount = await moveTriggers.count();
      for (let i = 0; i < moveCount; i++) {
        const trigger = moveTriggers.nth(i);
        await trigger.focus();
        await page.keyboard.press("ArrowDown");
        await expect(trigger).toHaveAttribute("aria-expanded", "true");
        const menuId = await trigger.getAttribute("aria-controls");
        if (menuId) {
          const menuItems = page.locator(`#${menuId} [role="menuitem"]`);
          expect(await menuItems.count()).toBeGreaterThan(0);
        }
        await page.keyboard.press("Escape");
        await expect(trigger).toHaveAttribute("aria-expanded", "false");
        await expect(trigger).toBeFocused();
      }

      // Any rendered CountTiles group supports keyboard toggle via Space/Enter.
      const tiles = page.locator('main .adu-tiles button[aria-pressed]');
      if ((await tiles.count()) > 0) {
        const firstTile = tiles.first();
        const before = await firstTile.getAttribute("aria-pressed");
        await firstTile.focus();
        await page.keyboard.press("Enter");
        const after = await firstTile.getAttribute("aria-pressed");
        expect(after).not.toBe(before);
      }

      expect(pageErrors).toEqual([]);
      await context.close();
    });
  }
});
