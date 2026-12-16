import { test, expect, type BrowserContext } from "@playwright/test";
import { mintTenantCookie, type Role } from "../../utils/session";

/**
 * D14 step 7 & D23 switch-on UI spec covering:
 *   - `AIVO_FEATURE_ADMIN_DASHBOARDS_V3` chart, board, tile, and pattern input
 *     behaviour (BRIEF §4 rules 7–8, Condition 14).
 *
 * Runs in BOTH switch states:
 *   - When `AIVO_FEATURE_ADMIN_DASHBOARDS_V3=true` (and kill switch off),
 *     asserts `[data-admin-dashboard-v3]` is mounted.
 *   - When off, asserts `[data-admin-dashboard-v3]` is absent while verifying
 *     the legacy home still renders real headings/controls (never passes on an
 *     empty page).
 *
 * Non-empty guarantee (G2.3): every route asserts a minimum non-zero rendered
 * content & interactive surface count before walking charts, Move-to menus,
 * count tiles, and responsive tables at 390 px.
 *
 * Uses no copy selectors (complies with `copy-selector-ratchet`).
 */

const TENANT = "tenant-demo";
const EXPECT_V3_ON =
  process.env.AIVO_FEATURE_ADMIN_DASHBOARDS_V3 === "true" &&
  process.env.AIVO_KILL_ADMIN_DASHBOARDS_V3 !== "true";

async function signInScoped(context: BrowserContext, baseURL: string, role: Role): Promise<void> {
  const [name, value] = mintTenantCookie(role, TENANT).split("=");
  await context.addCookies([
    { name, value, url: baseURL, httpOnly: true, sameSite: "Lax" as const },
  ]);
}

const ROUTES: Array<{
  label: string;
  role: Role;
  path: string;
  v3Scope: "district" | "school" | "sponsor";
  minInteractiveControls: number;
}> = [
  { label: "district home", role: "district_admin", path: "/admin", v3Scope: "district", minInteractiveControls: 2 },
  { label: "school home", role: "school_admin", path: "/admin", v3Scope: "school", minInteractiveControls: 2 },
  { label: "sped home", role: "sped_lead", path: "/admin", v3Scope: "school", minInteractiveControls: 2 },
  { label: "sponsor home", role: "district_admin", path: "/admin/sponsor", v3Scope: "sponsor", minInteractiveControls: 1 },
];

test.describe("Switch-on: AIVO_FEATURE_ADMIN_DASHBOARDS_V3 — charts, boards, tiles, and patterns (both states)", () => {
  for (const target of ROUTES) {
    test(`${target.label}: asserts switch state, non-empty home, chart tables & keyboard nav, board menus, and count tiles`, async ({
      browser,
      baseURL,
    }) => {
      test.setTimeout(120_000);
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      await signInScoped(context, baseURL!, target.role);
      const page = await context.newPage();
      const pageErrors: string[] = [];
      page.on("pageerror", (err) => pageErrors.push(err.message));

      await page.goto(target.path);
      const main = page.locator("main");
      await expect(main).toBeVisible({ timeout: 30_000 });

      // Assert switch state explicitly (never silent about whether V3 is ON or OFF).
      // Note: AdminLayout mounts ConsoleFrame for district/school/sped only after orgAdminContext()
      // verifies the org against admin-svc; sponsor mounts V3 ConsoleFrame by segment even standalone.
      const v3Frame = page.locator(`[data-admin-dashboard-v3="${target.v3Scope}"]`);
      const expectV3ForRoute =
        EXPECT_V3_ON && (target.v3Scope === "sponsor" || Boolean(process.env.ADMIN_SVC_URL));
      if (expectV3ForRoute) {
        await expect(v3Frame, `V3 ON must mount [data-admin-dashboard-v3="${target.v3Scope}"]`).toBeVisible();
      } else {
        await expect(v3Frame, `V3 frame (${target.v3Scope}) must stay unmounted when flag off or org context unverified`).toHaveCount(0);
      }

      // Non-empty guarantee: wait for client hydration & async settle, then fail if <main> is empty.
      await expect(
        main.locator("h1, h2").first(),
        `${target.label} must render at least one heading inside <main>`,
      ).toBeVisible({ timeout: 20_000 });
      await expect(
        main.locator("a:visible, button:visible, summary:visible").first(),
        `${target.label} must settle with interactive controls inside <main>`,
      ).toBeVisible({ timeout: 20_000 });
      const interactiveCount = await main.locator("a:visible, button:visible, summary:visible").count();
      expect(
        interactiveCount,
        `${target.label} must render at least ${target.minInteractiveControls} interactive controls`,
      ).toBeGreaterThanOrEqual(target.minInteractiveControls);

      // Every SVG chart rendered inside a figure/article exposes a companion table or table disclosure.
      const charts = main.locator("figure:has(svg), .adu-chart:has(svg)");
      const chartCount = await charts.count();
      for (let i = 0; i < chartCount; i++) {
        const chart = charts.nth(i);
        const hasTableOrToggle = await chart.locator("table, details summary, button[aria-expanded]").count();
        expect(hasTableOrToggle, `chart ${i} on ${target.label} must expose a companion table or toggle`).toBeGreaterThan(0);

        const focusablePlot = chart.locator('[tabindex="0"]').first();
        if ((await focusablePlot.count()) > 0 && (await focusablePlot.isVisible())) {
          await focusablePlot.focus();
          await expect(focusablePlot).toBeFocused();
          await page.keyboard.press("ArrowRight");
          await page.keyboard.press("ArrowLeft");
          await page.keyboard.press("Escape");
        }
      }

      // Any rendered board card Move menu opens on ArrowDown and returns focus on Escape.
      const moveTriggers = main.locator('.adu-move button[aria-haspopup="menu"]');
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

      // Any rendered CountTiles group supports keyboard toggle via Enter.
      const tiles = main.locator('.adu-tiles button[aria-pressed]');
      if ((await tiles.count()) > 0) {
        const firstTile = tiles.first();
        const before = await firstTile.getAttribute("aria-pressed");
        await firstTile.focus();
        await page.keyboard.press("Enter");
        const after = await firstTile.getAttribute("aria-pressed");
        expect(after).not.toBe(before);
      }

      // Phone 390px reflow check: tables/queues/cards must not trigger document horizontal scroll.
      await page.setViewportSize({ width: 390, height: 844 });
      const overflowPx = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflowPx, `${target.label} zero horizontal overflow at 390px`).toBeLessThanOrEqual(2);

      expect(pageErrors).toEqual([]);
      await context.close();
    });
  }
});
