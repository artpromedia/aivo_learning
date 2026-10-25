import { test, expect, type BrowserContext } from "@playwright/test";
import { mintPlaneSession, PLANE_SESSION_COOKIE, type PlaneRole } from "../../utils/plane-session";

/**
 * Control-plane shell journeys + the plane half of the visual fixture matrix
 * (admin design docs 11 + 16; defect D4's acceptance).
 *
 *   ANAV-plane   the navigation ladder: top workflow pills + contextual
 *                console tabs ≥1280; below that the workflow areas move
 *                behind a labeled Menu button (drawer) while the contextual
 *                tabs stay — and the red internal band and the environment
 *                chip stay visible at EVERY width (they are how an operator
 *                knows which surface and environment they are on).
 *   RBAC-nav     a role's navigation carries only its consoles: Customer Care
 *                never sees Impersonation; Engineering sees no manage-only
 *                console it lacks.
 *   Visual       plane shell fixtures ×{1440, 1100-drawer, 800-drawer}, gated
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
  { width: 1440, height: 900, mode: "pills" as const },
  { width: 1100, height: 800, mode: "drawer" as const },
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

      // The contextual console tabs for the active workflow stay at every width.
      const consoles = page.getByRole("navigation", { name: "Command Center consoles" });
      await expect(consoles.getByRole("link", { name: "Overview", exact: true })).toHaveAttribute("aria-current", "page");

      if (vp.mode === "pills") {
        // Top workflow pills: the active area is marked, the others are real
        // links into their first console, and no drawer trigger is shown.
        const pills = page.getByRole("navigation", { name: "Workflow areas" });
        await expect(pills.getByRole("link", { name: "Command" })).toHaveAttribute("aria-current", "true");
        await pills.getByRole("link", { name: "Customers" }).click();
        await page.waitForURL("**/platform/tenants**");
        await expect(
          page.getByRole("navigation", { name: /consoles$/ }).getByRole("link", { name: "Tenants & districts" }),
        ).toHaveAttribute("aria-current", "page");
        await expect(page.getByRole("button", { name: "Menu", exact: true })).toHaveCount(0);
      } else {
        // Drawer mode: nav sits behind the labeled Menu button; Esc restores.
        // exact: the topbar operator menu also matches /Menu/ loosely.
        const menu = page.getByRole("button", { name: "Menu", exact: true });
        await expect(menu).toBeVisible();
        await menu.click();
        const drawer = page.getByRole("dialog", { name: "Navigation" });
        await expect(drawer).toBeVisible();
        const box = await drawer.boundingBox();
        expect(box?.height, "drawer overlay must cover the full viewport").toBe(vp.height);
        await expect(drawer.getByRole("link", { name: "System health" })).toBeInViewport();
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

/** Opens the drawer (the full role-filtered console list) at a tablet width. */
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
    const context = await browser.newContext({ viewport: { width: 1100, height: 900 } });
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
    const context = await browser.newContext({ viewport: { width: 1100, height: 900 } });
    await signInAs(context, baseURL!, "ENGINEERING");
    const { page, drawer } = await openNavDrawer(context);
    await expect(drawer.getByRole("link", { name: "System health", exact: true })).toBeVisible();
    await expect(drawer.getByRole("link", { name: "Feature flags", exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "Impersonation" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Global billing" })).toHaveCount(0);
    await context.close();
  });

  test("SECURITY signs in as itself and reaches its own console set", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ viewport: { width: 1100, height: 900 } });
    await signInAs(context, baseURL!, "SECURITY");
    const { page, drawer } = await openNavDrawer(context);
    await expect(page.getByText(BANNER)).toBeVisible();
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
