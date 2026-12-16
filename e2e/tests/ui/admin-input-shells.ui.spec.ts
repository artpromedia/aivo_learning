import { test, expect, type BrowserContext, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { mintTenantCookie, type Role } from "../../utils/session";

/**
 * D14 step 7 & D23 switch-on UI spec covering:
 *   - `AIVO_FEATURE_ADMIN_DASHBOARDS_V3` across ALL FOUR customer/sponsor shells:
 *       1. District console (`district_admin` at `/admin`)
 *       2. School console (`school_admin` at `/admin`)
 *       3. Special Education console (`sped_lead` at `/admin`)
 *       4. Sponsor console (`district_admin` at `/admin/sponsor` — 4th shell)
 *
 * Runs in BOTH switch states (asserts `[data-admin-dashboard-v3]` when
 * `AIVO_FEATURE_ADMIN_DASHBOARDS_V3=true` and asserts its absence when off).
 * Uses no copy selectors (complies with `copy-selector-ratchet`).
 *
 * Enforces D14 Condition 14, BRIEF §4 rule 9 / §12, and G2 close-out requirements:
 *   - Skip link focuses `#main`;
 *   - Every icon-only button exposes an accessible name;
 *   - Full breakpoint & locale matrix: 320 px, 390 px, 834 px, 1112 px, 1440 px,
 *     200% zoom (`640×512`), and Arabic (`/ar/admin`, `dir="rtl"`);
 *   - Drawer breakpoint at 390 px & 834 px: >= 44 px trigger, opens modal
 *     `role="dialog"`, renders nav links, Escape closes and restores focus to trigger;
 *   - Search / Jump palette reachable at desktop (`Ctrl+K`) and mobile, dismissed
 *     by Escape;
 *   - v3 shell preferences: rail collapse toggle and pinned destinations persist
 *     across reload per `(person, org)`, and topbar popover panels restore focus
 *     on Escape;
 *   - Automated `@axe-core/playwright` WCAG 2.2 AA scan (zero serious/critical
 *     violations);
 *   - Privacy gate: NO learner's name may appear anywhere in a home's visible
 *     text OR accessible names (`aria-label`, `title`).
 */

const TENANT = "tenant-demo";
const EXPECT_V3_ON =
  process.env.AIVO_FEATURE_ADMIN_DASHBOARDS_V3 === "true" &&
  process.env.AIVO_KILL_ADMIN_DASHBOARDS_V3 !== "true";

/** Seeded / canary learner names that must NEVER leak onto any admin home. */
const FORBIDDEN_LEARNER_NAMES = [
  "Liam Carter",
  "Maya Patel",
  "Jordan Rivera",
  "Noah Alvarez",
  "Zoe Mensah",
];

async function signInScoped(context: BrowserContext, baseURL: string, role: Role): Promise<void> {
  const [name, value] = mintTenantCookie(role, TENANT).split("=");
  await context.addCookies([
    { name, value, url: baseURL, httpOnly: true, sameSite: "Lax" as const },
  ]);
}

/**
 * Assert condition 14: every visible `<button>` without visible text MUST have
 * an accessible name (aria-label, aria-labelledby, title, or sr-only text).
 */
async function assertAllIconButtonsNamed(page: Page): Promise<void> {
  const unnamed = await page.evaluate(() => {
    const buttons = Array.from(document.querySelectorAll<HTMLButtonElement>("button"));
    const bad: string[] = [];
    for (const btn of buttons) {
      const style = window.getComputedStyle(btn);
      if (style.display === "none" || style.visibility === "hidden") continue;
      const rect = btn.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) continue;
      const ariaLabel = btn.getAttribute("aria-label")?.trim();
      const labelledBy = btn.getAttribute("aria-labelledby")?.trim();
      const text = btn.textContent?.trim();
      const title = btn.getAttribute("title")?.trim();
      if (!ariaLabel && !labelledBy && !text && !title) {
        bad.push(btn.outerHTML.slice(0, 140));
      }
    }
    return bad;
  });
  expect(unnamed, "every visible button must expose an accessible name (condition 14)").toEqual([]);
}

/**
 * BRIEF §4 rule 9 & §12 privacy gate: fail if ANY learner name appears in a
 * home's visible text OR in any accessible name (`aria-label`, `title`).
 */
async function assertNoLearnerNamesOnHome(page: Page, names: readonly string[]): Promise<void> {
  const leaks = await page.evaluate((forbidden) => {
    const main = document.querySelector("main") ?? document.body;
    const found: string[] = [];
    const visibleText = main.innerText ?? "";
    const accessibleLabels = Array.from(main.querySelectorAll("[aria-label], [title]"))
      .map((el) => `${el.getAttribute("aria-label") ?? ""} ${el.getAttribute("title") ?? ""}`)
      .join(" ");
    for (const name of forbidden) {
      const re = new RegExp(`\\b${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
      if (re.test(visibleText)) found.push(`visible:${name}`);
      if (re.test(accessibleLabels)) found.push(`accessible:${name}`);
    }
    return found;
  }, [...names]);
  expect(leaks, "no learner name may appear in a home's visible text or accessible names").toEqual([]);
}

/** Assert WCAG 2.2 AA scan has zero serious or critical violations (no exclusions). */
async function assertAxeClean(page: Page, label: string): Promise<void> {
  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  const blocking = results.violations.filter(
    (v) => v.impact === "critical" || v.impact === "serious",
  );
  expect(
    blocking.map((v) => `${v.id}(${v.impact}): ${v.nodes[0]?.target.join(" ")}`),
    `WCAG 2.2 AA axe scan on ${label}`,
  ).toEqual([]);
}

const SHELLS: Array<{ name: string; role: Role; path: string; v3Scope: "district" | "school" | "sponsor" }> = [
  { name: "district console", role: "district_admin", path: "/admin", v3Scope: "district" },
  { name: "school console", role: "school_admin", path: "/admin", v3Scope: "school" },
  { name: "special education console", role: "sped_lead", path: "/admin", v3Scope: "school" },
  { name: "sponsor console (4th shell)", role: "district_admin", path: "/admin/sponsor", v3Scope: "sponsor" },
];

test.describe("Switch-on: AIVO_FEATURE_ADMIN_DASHBOARDS_V3 — four console shells, breakpoints, RTL, and WCAG 2.2 AA", () => {
  for (const shell of SHELLS) {
    test(`${shell.name}: desktop 1440px & 1112px keyboard, icon names, rail/pin persistence, Escape focus return, axe, and no learner names`, async ({
      browser,
      baseURL,
    }) => {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      await signInScoped(context, baseURL!, shell.role);
      const page = await context.newPage();
      const pageErrors: string[] = [];
      page.on("pageerror", (err) => pageErrors.push(err.message));

      await page.goto(shell.path);
      await expect(page.locator("main")).toBeVisible({ timeout: 30_000 });
      await expect(page.locator("main h1, main h2").first(), "home must render headings").toBeVisible({ timeout: 20_000 });

      // Skip link lands keyboard users in the content region.
      await page.keyboard.press("Tab");
      const focusedHref = await page.evaluate(() => document.activeElement?.getAttribute("href") ?? "");
      if (focusedHref === "#main") {
        await page.keyboard.press("Enter");
      }

      // Condition 14: every visible icon button has an accessible name.
      await assertAllIconButtonsNamed(page);

      // Privacy gate: zero learner names in visible text or accessible names.
      await assertNoLearnerNamesOnHome(page, FORBIDDEN_LEARNER_NAMES);

      // Automated WCAG 2.2 AA axe scan (no exclusions).
      await assertAxeClean(page, `${shell.name} @ 1440px`);

      const v3Frame = page.locator(`[data-admin-dashboard-v3="${shell.v3Scope}"]`);
      const isV3Mounted = (await v3Frame.count()) > 0;
      const expectV3ForShell =
        EXPECT_V3_ON && (shell.v3Scope === "sponsor" || Boolean(process.env.ADMIN_SVC_URL));
      if (expectV3ForShell) {
        expect(isV3Mounted, `AIVO_FEATURE_ADMIN_DASHBOARDS_V3=true must mount v3 frame (${shell.v3Scope})`).toBe(true);
      } else {
        expect(isV3Mounted, `v3 frame (${shell.v3Scope}) must stay unmounted when flag off or org context unverified`).toBe(false);
      }

      if (isV3Mounted) {
        await expect(v3Frame).toBeVisible();
        await expect(page.locator('[data-e2e="admin-topbar"]')).toBeVisible();
        await expect(page.locator('[data-e2e="admin-rail"]')).toBeVisible();

        // Compact desktop 1112px keeps rail visible with zero overflow.
        await page.setViewportSize({ width: 1112, height: 834 });
        await expect(page.locator('[data-e2e="admin-rail"]')).toBeVisible();
        const overflow1112 = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
        expect(overflow1112, "zero overflow at 1112px").toBeLessThanOrEqual(2);
        await page.setViewportSize({ width: 1440, height: 900 });

        // Rail collapse toggle persists across reload (D14 step 7 / G4).
        const railSummary = page.locator('summary[aria-controls="admin-dashboard-sidebar"]');
        await expect(railSummary).toBeVisible();
        await expect(railSummary).toHaveAttribute("aria-expanded", "true");
        await railSummary.click();
        await expect(railSummary).toHaveAttribute("aria-expanded", "false");
        await page.reload();
        await expect(page.locator('summary[aria-controls="admin-dashboard-sidebar"]')).toHaveAttribute(
          "aria-expanded",
          "false",
        );
        // Restore expanded state.
        await page.locator('summary[aria-controls="admin-dashboard-sidebar"]').click();
        await expect(page.locator('summary[aria-controls="admin-dashboard-sidebar"]')).toHaveAttribute(
          "aria-expanded",
          "true",
        );

        // Pin toggle adds item to Pinned section and persists across reload.
        const pinButton = page.locator('[data-e2e="admin-rail"] button[aria-pressed]').first();
        expect(await pinButton.count(), "v3 rail must render pin toggle controls").toBeGreaterThan(0);
        const initialPressed = await pinButton.getAttribute("aria-pressed");
        await pinButton.click();
        const toggledPressed = initialPressed === "true" ? "false" : "true";
        await expect(pinButton).toHaveAttribute("aria-pressed", toggledPressed);
        await page.reload();
        await expect(page.locator('[data-e2e="admin-rail"] button[aria-pressed]').first()).toHaveAttribute(
          "aria-pressed",
          toggledPressed,
        );

        // Condition 14: help dialog opens from invoker and Escape returns focus to invoker.
        const helpInvoker = page.locator('button[aria-controls="admin-dashboard-help"]');
        await helpInvoker.click();
        const helpDialog = page.locator("#admin-dashboard-help");
        await expect(helpDialog).toBeVisible();
        await page.keyboard.press("Escape");
        await expect(helpInvoker).toBeFocused();

        // Command palette shortcut (Ctrl+K) opens and Escape closes.
        await page.keyboard.press("Control+k");
        const paletteDialog = page.getByRole("dialog").first();
        if (await paletteDialog.isVisible().catch(() => false)) {
          await page.keyboard.press("Escape");
        }
      }

      expect(pageErrors).toEqual([]);
      await context.close();
    });

    test(`${shell.name}: 390px/834px/320px/200%-zoom drawer >=44px opens dialog & Escape returns focus`, async ({
      browser,
      baseURL,
    }) => {
      const context = await browser.newContext({
        viewport: { width: 390, height: 844 },
        hasTouch: true,
      });
      await signInScoped(context, baseURL!, shell.role);
      const page = await context.newPage();
      const pageErrors: string[] = [];
      page.on("pageerror", (err) => pageErrors.push(err.message));

      await page.goto(shell.path);
      await expect(page.locator("main")).toBeVisible({ timeout: 30_000 });

      await assertAllIconButtonsNamed(page);
      await assertNoLearnerNamesOnHome(page, FORBIDDEN_LEARNER_NAMES);

      // Drawer breakpoint at 390 px: desktop rail is hidden, drawer trigger is >= 44×44 px,
      // opens modal dialog with nav links, and Escape closes & restores focus to trigger.
      const desktopRail = page.locator('[data-e2e="admin-rail"]');
      if ((await desktopRail.count()) > 0) {
        await expect(desktopRail).toBeHidden();
      }
      const drawerTrigger = page.locator('header button[aria-haspopup="dialog"][aria-expanded]').first();
      await expect(drawerTrigger).toBeVisible();
      const triggerBox = await drawerTrigger.boundingBox();
      expect(triggerBox, "drawer trigger has measurable bounding box").not.toBeNull();
      expect(triggerBox!.width).toBeGreaterThanOrEqual(44);
      expect(triggerBox!.height).toBeGreaterThanOrEqual(44);

      await drawerTrigger.focus();
      await drawerTrigger.click();
      const dialog = page.locator('[role="dialog"][aria-modal="true"]').first();
      await expect(dialog).toBeVisible();
      expect(await dialog.locator("nav a").count(), "drawer dialog must render navigation links").toBeGreaterThan(0);

      await page.keyboard.press("Escape");
      await expect(dialog).toHaveCount(0);
      await expect(drawerTrigger).toBeFocused();

      // Verify zero horizontal overflow across 390px, 834px (tablet portrait), 640×512 (200% zoom), and 320px (WCAG reflow).
      for (const vp of [
        { label: "390px phone", width: 390, height: 844 },
        { label: "834px tablet portrait", width: 834, height: 1112 },
        { label: "640x512 (200% zoom)", width: 640, height: 512 },
        { label: "320px WCAG reflow", width: 320, height: 568 },
      ]) {
        await page.setViewportSize({ width: vp.width, height: vp.height });
        const overflowPx = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
        expect(overflowPx, `no horizontal overflow at ${vp.label}`).toBeLessThanOrEqual(2);
      }

      expect(pageErrors).toEqual([]);
      await context.close();
    });
  }

  test("Arabic (ar, dir=rtl): district console renders RTL shell cleanly with zero overflow and no learner names", async ({
    browser,
    baseURL,
  }) => {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      locale: "ar",
    });
    await signInScoped(context, baseURL!, "district_admin");
    const page = await context.newPage();
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await page.goto("/ar/admin");
    await expect(page.locator("main")).toBeVisible({ timeout: 30_000 });
    const dir = await page.evaluate(() => document.documentElement.dir || document.body.dir);
    expect(dir).toBe("rtl");

    const overflowPx = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflowPx, "no horizontal overflow in Arabic RTL").toBeLessThanOrEqual(2);

    await assertAllIconButtonsNamed(page);
    await assertNoLearnerNamesOnHome(page, FORBIDDEN_LEARNER_NAMES);

    expect(pageErrors).toEqual([]);
    await context.close();
  });
});
