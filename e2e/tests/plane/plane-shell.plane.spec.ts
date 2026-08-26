import { test, expect, type BrowserContext } from "@playwright/test";
import { mintPlaneSession, PLANE_SESSION_COOKIE, type PlaneRole } from "../../utils/plane-session";

/**
 * Control-plane shell journeys + the plane half of the visual fixture matrix
 * (admin design docs 11 + 16; defect D4's acceptance).
 *
 *   ANAV-plane   the navigation ladder: full 264px sidebar ≥1280, 76px icon
 *                rail 1024–1279, drawer behind a labeled Menu button below —
 *                while the red internal band and the environment chip stay
 *                visible at EVERY width (they are how an operator knows which
 *                surface and environment they are on).
 *   RBAC-nav     a role's sidebar carries only its consoles: Customer Care
 *                never sees Impersonation; Engineering sees no manage-only
 *                console it lacks.
 *   Visual       plane shell fixtures ×{1440, 1100-rail, 800-drawer}, gated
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
  { width: 1440, height: 900, mode: "sidebar" as const },
  { width: 1100, height: 800, mode: "rail" as const },
  { width: 800, height: 1000, mode: "drawer" as const },
];

test.describe("ANAV-plane — the control plane's navigation ladder", () => {
  for (const vp of WIDTHS) {
    test(`operator @ ${vp.width}px gets ${vp.mode} navigation; banner + env chip never collapse`, async ({ browser, baseURL }) => {
      const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
      await signInAs(context, baseURL!, "PLATFORM_ADMIN");
      const page = await context.newPage();
      await page.goto("/platform");

      // The internal band and environment chip are pinned at every width.
      await expect(page.getByText(BANNER)).toBeVisible();
      await expect(page.getByText(/Production|Staging|Sandbox/).first()).toBeVisible();

      if (vp.mode === "sidebar") {
        // Full sidebar: the link is wide enough to carry its visible label.
        const link = page.getByRole("link", { name: "Tenants & districts" });
        await expect(link).toBeVisible();
        const box = await link.boundingBox();
        expect(box && box.width, "sidebar links carry visible labels").toBeGreaterThan(150);
      } else if (vp.mode === "rail") {
        // Icon rail: same accessible name, but the link fits the 76px rail —
        // the label is sr-only (Playwright counts clipped text as visible, so
        // geometry is the honest assertion of rail mode).
        const rail = page.getByRole("link", { name: "Tenants & districts" });
        await expect(rail).toBeVisible();
        const box = await rail.boundingBox();
        expect(box && box.width, "rail links are icon-sized").toBeLessThan(90);
      } else {
        // Drawer mode: nav sits behind the labeled Menu button; Esc restores.
        // exact: the topbar operator menu also matches /Menu/ loosely.
        const menu = page.getByRole("button", { name: "Menu", exact: true });
        await expect(menu).toBeVisible();
        await menu.click();
        const drawer = page.getByRole("dialog", { name: "Navigation" });
        await expect(drawer).toBeVisible();
        await expect(drawer.getByRole("link", { name: "Tenants & districts" })).toBeVisible();
        await page.keyboard.press("Escape");
        await expect(drawer).not.toBeVisible();
        // The band survives even with the drawer closed at phone-ish widths.
        await expect(page.getByText(BANNER)).toBeVisible();
      }

      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow, "plane chrome must not scroll horizontally").toBeLessThanOrEqual(1);
      await context.close();
    });
  }
});

test.describe("role-filtered navigation (doc 03 matrix, server-side)", () => {
  test("Customer Care never receives the Impersonation console", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await signInAs(context, baseURL!, "CUSTOMER_CARE");
    const page = await context.newPage();
    await page.goto("/platform");
    // Presence is asserted in the NAV (the dashboard body now carries its own
    // role-scoped links, e.g. "Open support →" — same console, different job).
    await expect(page.locator("aside").getByRole("link", { name: "Support", exact: true })).toBeVisible();
    // Server-filtered before render: the href never reaches the browser —
    // asserted page-wide, so the dashboard cannot leak it either.
    await expect(page.getByRole("link", { name: "Impersonation" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Global billing" })).toHaveCount(0);
    await context.close();
  });

  test("Engineering reads the ops consoles and holds no billing/tenancy nav", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await signInAs(context, baseURL!, "ENGINEERING");
    const page = await context.newPage();
    await page.goto("/platform");
    await expect(page.locator("aside").getByRole("link", { name: "System health", exact: true })).toBeVisible();
    await expect(page.locator("aside").getByRole("link", { name: "Feature flags", exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "Impersonation" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Global billing" })).toHaveCount(0);
    await context.close();
  });

  test("SECURITY signs in as itself and reaches its own console set", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await signInAs(context, baseURL!, "SECURITY");
    const page = await context.newPage();
    await page.goto("/platform");
    await expect(page.getByText(BANNER)).toBeVisible();
    await expect(page.locator("aside").getByRole("link", { name: "Security ops", exact: true })).toBeVisible();
    await expect(page.locator("aside").getByRole("link", { name: "Impersonation", exact: true })).toBeVisible();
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
      await page.getByText(BANNER).waitFor();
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
