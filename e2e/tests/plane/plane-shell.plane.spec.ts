import { test, expect, type BrowserContext, type Page } from "@playwright/test";
import { mintPlaneSession, PLANE_SESSION_COOKIE, type PlaneRole } from "../../utils/plane-session";

/**
 * Control-plane shell journeys + the plane half of the visual fixture matrix
 * (admin design docs 11 + 16; defect D4's acceptance).
 *
 *   ANAV-plane   the navigation ladder (F13): a grouped left rail with
 *                labelled, collapsible groups ≥1024; the same rail as icons
 *                (accessible names kept) 834–1023; below 834 the rail moves
 *                behind a labeled Menu button (drawer). The active console
 *                carries aria-current="page" at every width, and the red
 *                internal band and the environment chip stay visible at
 *                EVERY width (they are how an operator knows which surface
 *                and environment they are on).
 *   RBAC-nav     a role's navigation carries only its consoles: Customer Care
 *                never sees Impersonation; Engineering sees no manage-only
 *                console it lacks.
 *   Visual       plane shell fixtures ×{1440-rail, 1100-rail, 800-drawer}, gated
 *                E2E_VISUAL=1 like the customer matrix; principal content
 *                is UNMASKED (certification item 6) — only read-time chips mask.
 */

const visual = process.env.E2E_VISUAL === "1";

async function signInAs(context: BrowserContext, baseURL: string, role: PlaneRole): Promise<void> {
  await context.addCookies([
    {
      name: PLANE_SESSION_COOKIE,
      value: mintPlaneSession(role),
      url: baseURL,
      httpOnly: true,
      sameSite: "Strict" as const,
    },
  ]);
}

const BANNER = "AIVO INTERNAL CONTROL PLANE";

const WIDTHS = [
  { width: 1440, height: 900, mode: "rail" as const },
  { width: 1100, height: 800, mode: "rail" as const },
  { width: 800, height: 1000, mode: "drawer" as const },
];

/** The navigation ladder adds the icon-rail band (834–1023) to the golden widths. */
const NAV_WIDTHS = [
  WIDTHS[0],
  WIDTHS[1],
  { width: 900, height: 800, mode: "icon-rail" as const },
  WIDTHS[2],
];

/**
 * The environment chip, selected by the attribute both shells put on it and
 * checked against the environment ids, not against its translated copy (the
 * fixtures harness renders "fixtures"; a degraded dev server "development").
 */
const ENV_IDS = /^(production|staging|sandbox|fixtures|development)$/;
const envChip = (page: Page) => page.locator("[data-env]").first();
async function expectEnvChipVisible(page: Page): Promise<void> {
  await expect(envChip(page)).toBeVisible();
  await expect(envChip(page)).toHaveAttribute("data-env", ENV_IDS);
}

test.describe("ANAV-plane — the control plane's navigation ladder", () => {
  for (const vp of NAV_WIDTHS) {
    test(`operator @ ${vp.width}px gets ${vp.mode} navigation; env chip never collapses and internal band is absent`, async ({ browser, baseURL }) => {
      const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
      await signInAs(context, baseURL!, "PLATFORM_ADMIN");
      const page = await context.newPage();
      await page.goto("/platform");

      // D18 choice 14: no red internal band; the environment chip stays visible at every width.
      await expect(page.getByText(BANNER)).toHaveCount(0);
      await expectEnvChipVisible(page);

      if (vp.mode !== "drawer") {
        // Grouped left rail: exactly one console is current — the overview —
        // and it is a real link with an accessible name at both rail widths.
        const rail = page.getByRole("navigation", { name: "Navigation" });
        await expect(rail).toBeVisible();
        const current = rail.locator('a[aria-current="page"]');
        await expect(current).toHaveCount(1);
        await expect(current).toHaveAccessibleName("Overview");
        await expect(current).toHaveAttribute("href", "/platform");

        const commandGroup = rail.getByRole("button", { name: "Command Center", exact: true });
        if (vp.mode === "rail") {
          // Full rail: group headers are labelled toggles that expose state.
          await expect(commandGroup).toBeVisible();
          await expect(commandGroup).toHaveAttribute("aria-expanded", "true");
        } else {
          // Icon rail: no visible group headers, but every console link keeps
          // its name (sr-only label + tooltip title) and stays in the viewport.
          await expect(commandGroup).toBeHidden();
          await expect(current).toHaveAttribute("title", "Overview");
        }

        // Keyboard: a rail link is focusable and Enter navigates; the new
        // console becomes the single aria-current link.
        const tenants = rail.getByRole("link", { name: "Tenants & districts", exact: true });
        await tenants.focus();
        await expect(tenants).toBeFocused();
        await page.keyboard.press("Enter");
        await page.waitForURL("**/platform/tenants**");
        await expect(tenants).toHaveAttribute("aria-current", "page");
        await expect(rail.locator('a[aria-current="page"]')).toHaveCount(1);
        await expect(page.getByRole("button", { name: "Menu", exact: true })).toHaveCount(0);
      } else {
        // Drawer mode (<834): the rail is not rendered visibly; nav sits
        // behind the labeled Menu button; Esc restores.
        await expect(page.getByRole("navigation", { name: "Navigation" })).toBeHidden();
        // exact: the topbar operator menu also matches /Menu/ loosely.
        const menu = page.getByRole("button", { name: "Menu", exact: true });
        await expect(menu).toBeVisible();
        await menu.click();
        const drawer = page.getByRole("dialog", { name: "Navigation" });
        await expect(drawer).toBeVisible();
        const box = await drawer.boundingBox();
        expect(box?.height, "drawer overlay must cover the full viewport").toBe(vp.height);
        // The drawer carries the same current-console marker as the rail.
        const current = drawer.locator('a[aria-current="page"]');
        await expect(current).toHaveCount(1);
        await expect(current).toHaveAccessibleName("Overview");
        await expect(drawer.getByRole("link", { name: "System health" })).toBeInViewport();
        await page.keyboard.press("Escape");
        await expect(drawer).not.toBeVisible();
        // The environment chip survives with the drawer closed; no red internal band.
        await expect(page.getByText(BANNER)).toHaveCount(0);
        await expectEnvChipVisible(page);
      }

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow, "plane chrome must not scroll horizontally").toBeLessThanOrEqual(1);
      await context.close();
    });
  }
});

/** Opens the drawer (the full role-filtered console list) below the 834px rail breakpoint. */
async function openNavDrawer(context: BrowserContext) {
  const page = await context.newPage();
  await page.goto("/platform");
  await page.getByRole("button", { name: "Menu", exact: true }).click();
  const drawer = page.getByRole("dialog", { name: "Navigation" });
  await expect(drawer).toBeVisible();
  return { page, drawer };
}

test.describe("role-filtered navigation (doc 03 matrix, server-side)", () => {
  test("Customer Care never receives the Impersonation console", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ viewport: { width: 800, height: 900 } });
    await signInAs(context, baseURL!, "CUSTOMER_CARE");
    const { page, drawer } = await openNavDrawer(context);
    // Presence is asserted in the NAV (the dashboard body now carries its own
    // role-scoped links, e.g. "Open support →" — same console, different job).
    await expect(drawer.getByRole("link", { name: "Support", exact: true })).toBeVisible();
    // Server-filtered before render: the href never reaches the browser —
    // asserted page-wide, so the dashboard cannot leak it either.
    await expect(page.getByRole("link", { name: "Impersonation" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Global billing" })).toHaveCount(0);
    await context.close();
  });

  test("Engineering reads the ops consoles and holds no billing/tenancy nav", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ viewport: { width: 800, height: 900 } });
    await signInAs(context, baseURL!, "ENGINEERING");
    const { page, drawer } = await openNavDrawer(context);
    await expect(drawer.getByRole("link", { name: "System health", exact: true })).toBeVisible();
    await expect(drawer.getByRole("link", { name: "Feature flags", exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "Impersonation" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Global billing" })).toHaveCount(0);
    await context.close();
  });

  test("SECURITY signs in as itself and reaches its own console set", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ viewport: { width: 800, height: 900 } });
    await signInAs(context, baseURL!, "SECURITY");
    const { page, drawer } = await openNavDrawer(context);
    await expect(page.getByText(BANNER)).toHaveCount(0);
    await expect(drawer.getByRole("link", { name: "Security ops", exact: true })).toBeVisible();
    await expect(drawer.getByRole("link", { name: "Impersonation", exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "Global billing" })).toHaveCount(0);
    await context.close();
  });
});

test.describe("plane visual fixture matrix (doc 16)", () => {
  test.skip(!visual, "set E2E_VISUAL=1 where the goldens were produced");

  for (const vp of WIDTHS) {
    test(`plane shell @ ${vp.width}`, async ({ browser, baseURL }) => {
      const context = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
        reducedMotion: "reduce",
      });
      await signInAs(context, baseURL!, "PLATFORM_ADMIN");
      const page = await context.newPage();
      await page.goto("/platform");
      await envChip(page).waitFor();
      await expect(page.getByText(BANNER)).toHaveCount(0);
      if (vp.mode === "drawer") {
        // exact: the topbar operator menu also matches /Menu/ loosely.
        await page.getByRole("button", { name: "Menu", exact: true }).click();
        await page.getByRole("dialog", { name: "Navigation" }).waitFor();
      }
      // Release certification (Prompt 6, item 6): principal content is never
      // masked — only the nondeterministic read-time/provenance chips, the
      // same masks the plane-overview goldens use.
      await expect(page).toHaveScreenshot(`plane-shell-${vp.width}.png`, {
        mask: [
          page.locator('[data-e2e="read-at"]'),
          page.locator('[data-e2e="provenance"]'),
          page.locator('[data-e2e="age"]'),
        ],
        fullPage: false,
        animations: "disabled",
        maxDiffPixels: 1500,
      });
      await context.close();
    });
  }
});

test.describe("skip link (G-094)", () => {
  test("the first Tab stop is Skip to content, and Enter moves focus to the console main", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    await signInAs(context, baseURL!, "PLATFORM_ADMIN");
    const page = await context.newPage();
    await page.goto("/platform");
    await page.keyboard.press("Tab");
    const skip = page.getByRole("link", { name: /skip to (main )?content/i });
    await expect(skip).toBeFocused();
    await expect(skip).toBeVisible();
    await page.keyboard.press("Enter");
    await expect(page.locator("main#platform-main")).toBeFocused();
    await context.close();
  });
});
