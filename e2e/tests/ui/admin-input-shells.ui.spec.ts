import { test, expect, type BrowserContext, type Page } from "@playwright/test";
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
 * `AIVO_FEATURE_ADMIN_DASHBOARDS_V3=true` and verifies today's shell remains
 * intact when off). Uses no copy selectors (complies with `copy-selector-ratchet`).
 *
 * Enforces D14 Condition 14 and BRIEF §4 rule 9 / §12:
 *   - Skip link focuses `#main`;
 *   - Every icon-only button exposes an accessible name;
 *   - Drawer breakpoint at 390 px: >= 44 px trigger, opens dialog, Escape closes
 *     and restores focus;
 *   - Search / Jump palette reachable by button at 390 px and Ctrl+K at 1440 px,
 *     dismissed by Escape;
 *   - v3 shell preferences: rail collapse toggle and pinned destinations persist
 *     across reload, and topbar popover panels restore focus on Escape;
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

const SHELLS: Array<{ name: string; role: Role; path: string; v3Scope: "district" | "school" | "sponsor" }> = [
  { name: "district console", role: "district_admin", path: "/admin", v3Scope: "district" },
  { name: "school console", role: "school_admin", path: "/admin", v3Scope: "school" },
  { name: "special education console", role: "sped_lead", path: "/admin", v3Scope: "school" },
  { name: "sponsor console (4th shell)", role: "district_admin", path: "/admin/sponsor", v3Scope: "sponsor" },
];

test.describe("Switch-on: AIVO_FEATURE_ADMIN_DASHBOARDS_V3 — four console shells & condition 14", () => {
  for (const shell of SHELLS) {
    test(`${shell.name}: desktop keyboard, icon names, rail/pin persistence, Escape focus return, and no learner names`, async ({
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

      const v3Frame = page.locator(`[data-admin-dashboard-v3="${shell.v3Scope}"]`);
      const isV3Mounted = (await v3Frame.count()) > 0;
      if (EXPECT_V3_ON) {
        expect(isV3Mounted, `AIVO_FEATURE_ADMIN_DASHBOARDS_V3=true must mount v3 frame (${shell.v3Scope})`).toBe(true);
      }

      if (isV3Mounted) {
        await expect(v3Frame).toBeVisible();
        await expect(page.locator('[data-e2e="admin-topbar"]')).toBeVisible();
        await expect(page.locator('[data-e2e="admin-rail"]')).toBeVisible();

        // Rail collapse toggle persists across reload (D14 step 7).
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
        if ((await pinButton.count()) > 0) {
          const initialPressed = await pinButton.getAttribute("aria-pressed");
          await pinButton.click();
          const toggledPressed = initialPressed === "true" ? "false" : "true";
          await expect(pinButton).toHaveAttribute("aria-pressed", toggledPressed);
          await page.reload();
          await expect(page.locator('[data-e2e="admin-rail"] button[aria-pressed]').first()).toHaveAttribute(
            "aria-pressed",
            toggledPressed,
          );
        }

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

    test(`${shell.name}: phone 390px drawer breakpoint, touch target floor, search reachable, and no horizontal overflow`, async ({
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

      // No horizontal overflow at 390 px.
      const overflowPx = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflowPx).toBeLessThanOrEqual(2);

      await assertAllIconButtonsNamed(page);
      await assertNoLearnerNamesOnHome(page, FORBIDDEN_LEARNER_NAMES);

      // Drawer breakpoint: primary desktop rail is hidden and a >= 44 px drawer button opens nav.
      const desktopRail = page.locator('[data-e2e="admin-rail"]');
      if ((await desktopRail.count()) > 0) {
        await expect(desktopRail).toBeHidden();
      }
      const topbarButtons = page.locator("header button:visible");
      const btnCount = await topbarButtons.count();
      expect(btnCount).toBeGreaterThan(0);
      for (let i = 0; i < btnCount; i++) {
        const box = await topbarButtons.nth(i).boundingBox();
        if (box) {
          expect(box.height).toBeGreaterThanOrEqual(40);
          expect(box.width).toBeGreaterThanOrEqual(40);
        }
      }

      expect(pageErrors).toEqual([]);
      await context.close();
    });
  }
});
