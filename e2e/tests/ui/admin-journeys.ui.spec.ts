import { test, expect, type BrowserContext, type Page } from "@playwright/test";
import { mintCookie, type Role } from "../../utils/session";

/**
 * Admin journey suite (admin design docs 13 + 16) — the browser half of the
 * acceptance map, runnable in the apps/web-only harness.
 *
 *   ANAV-01   admin navigation never disappears: for each admin role and each
 *             breakpoint in the design ladder, /admin renders a visible
 *             navigation landmark with real links or a modal drawer.
 *   SPL-06    a SPED lead deep-linking a district-only console gets an
 *             explained denial — and no data.
 *   SRE-05/   the platform/customer boundary: a control-plane role holds NO
 *   SUP-05    ordinary access to the customer admin app; the layouts reject it
 *             before any console renders.
 *   DA-nav    the district admin's new data & integration consoles (exports,
 *             SSO, SCIM) are reachable from chrome, not deep-link-only.
 *
 * Sessions are MINTED (harness convention — see utils/session.ts): these
 * journeys assert the admin chrome and its role gates, not the login form,
 * which has its own UI journey. Backend data calls may 503 in this harness;
 * the shell, nav and gates render regardless, which is exactly what ANAV-01
 * and the denial journeys measure.
 */

const SESSION_COOKIE = "aivo_session";

async function signInAs(context: BrowserContext, baseURL: string, role: Role): Promise<void> {
  const [name, value] = mintCookie(role).split("=");
  await context.addCookies([
    { name, value, url: baseURL, httpOnly: true, sameSite: "Lax" as const },
  ]);
}

/** The visible navigation landmark(s) on the current viewport. */
function visibleNav(page: Page) {
  return page.getByRole("navigation", { name: "Main navigation" });
}

async function expectVisibleChromeControlsFit(page: Page) {
  const failures = await page.evaluate(() => {
    const topbar = document.querySelector("header[data-e2e='admin-topbar']");
    const navs = [...document.querySelectorAll("nav[aria-label='Main navigation']")].filter(
      (nav) => nav.getClientRects().length > 0,
    );
    const roots = [topbar, ...navs].filter((root): root is Element => Boolean(root));
    return roots.flatMap((root) =>
      [...root.querySelectorAll<HTMLElement>("a, button")]
        .filter((element) => element.getClientRects().length > 0)
        .flatMap((element) => {
          const rect = element.getBoundingClientRect();
          const styles = getComputedStyle(element);
          const issues = [];
          if (rect.left < 0 || rect.right > window.innerWidth) issues.push("outside viewport");
          if (element.scrollWidth > element.clientWidth + 1 && styles.textOverflow !== "ellipsis") {
            issues.push("content clipped");
          }
          return issues.length
            ? [{ tag: element.tagName, text: element.innerText, rect: [rect.left, rect.right], issues }]
            : [];
        }),
    );
  });
  expect(failures, "visible topbar and navigation controls fit without clipping").toEqual([]);
}

/** Design ladder: drawer <834px, icon rail ≥834px, full sidebar ≥1280px. */
const WIDTHS = [
  { width: 320, height: 720, mode: "drawer" as const },
  { width: 390, height: 844, mode: "drawer" as const },
  { width: 768, height: 1024, mode: "drawer" as const },
  { width: 834, height: 1112, mode: "rail" as const },
  { width: 1024, height: 768, mode: "rail" as const },
  { width: 1280, height: 800, mode: "sidebar" as const },
  { width: 1440, height: 900, mode: "sidebar" as const },
];

const ADMIN_ROLES: Role[] = ["district_admin", "school_admin", "sped_lead"];

test.describe("ANAV-01 — admin navigation at every width", () => {
  for (const role of ADMIN_ROLES) {
    for (const vp of WIDTHS) {
      test(`${role} @ ${vp.width}px sees ${vp.mode} navigation`, async ({ browser, baseURL }) => {
        const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
        await signInAs(context, baseURL!, role);
        const page = await context.newPage();
        await page.goto("/admin");

        // The role landed on its console, not a denial.
        await expect(page.getByRole("heading", { name: "You don’t have access to this area" })).toHaveCount(0);

        const nav = visibleNav(page).first();
        if (vp.mode === "drawer") {
          await expect(page.locator('[data-e2e="admin-rail"]')).toBeHidden();
          const trigger = page.getByRole("button", { name: "Open navigation" });
          await expect(trigger).toBeVisible();
          await expect(trigger).toHaveAttribute("aria-expanded", "false");
          await trigger.click();
          const dialog = page.getByRole("dialog", { name: "Navigation" });
          await expect(dialog).toBeVisible();
          await expect(dialog).toHaveAttribute("aria-modal", "true");
          await expect(trigger).toHaveAttribute("aria-expanded", "true");
          const nav = dialog.getByRole("navigation", { name: "Main navigation" });
          await expect(nav).toBeVisible();
          const links = nav.getByRole("link");
          expect(await links.count(), "navigation must carry real links").toBeGreaterThan(0);
          const current = nav.locator('a[aria-current="page"]');
          await expect(current).toHaveCount(1);
          await expect(current).toHaveAttribute("href", "/admin");
          const close = dialog.getByRole("button", { name: "Close navigation" });
          await expect(close).toBeVisible();
          expect(await page.evaluate(() => document.querySelectorAll("[inert]").length)).toBeGreaterThan(0);
          await expect
            .poll(() => page.evaluate(() => document.body.style.overflow))
            .toBe("hidden");
          for (let i = 0; i < 10; i += 1) {
            await page.keyboard.press("Tab");
            expect(await dialog.evaluate((el) => el.contains(document.activeElement))).toBe(true);
          }
          await expectVisibleChromeControlsFit(page);
          await page.keyboard.press("Escape");
          await expect(dialog).toHaveCount(0);
          await expect(trigger).toBeFocused();
          await expect(trigger).toHaveAttribute("aria-expanded", "false");
          expect(await page.evaluate(() => document.querySelectorAll("[inert]").length)).toBe(0);
          expect(await page.evaluate(() => document.body.style.overflow)).not.toBe("hidden");
          await trigger.click();
          await expect(dialog).toBeVisible();
          await dialog.getByRole("button", { name: "Close navigation" }).click();
          await expect(dialog).toHaveCount(0);
          await expect(trigger).toBeFocused();
        } else {
          await expect(nav, "a navigation landmark must be visible").toBeVisible();
          const links = nav.getByRole("link");
          expect(await links.count(), "navigation must carry real links").toBeGreaterThan(0);
          const current = nav.locator('a[aria-current="page"]');
          await expect(current).toHaveCount(1);
          await expect(current).toHaveAttribute("href", "/admin");
          await expect(page.getByRole("button", { name: "Open navigation" })).toBeHidden();
          for (const link of await links.all()) await expect(link).toHaveAccessibleName(/.+/);

          if (vp.width === 834) {
            const fontSizes = await links.locator("span").evaluateAll((elements) =>
              elements.map((element) => Number.parseFloat(getComputedStyle(element).fontSize)),
            );
            expect(fontSizes.every((fontSize) => fontSize >= 12)).toBe(true);
          }

          await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
          await page.keyboard.press("Tab");
          await expect(page.locator('a[href="#main"]')).toBeFocused();
          let reachedNav = false;
          for (let i = 0; i < 80; i += 1) {
            await page.keyboard.press("Tab");
            const state = await page.evaluate(() => {
              const active = document.activeElement;
              return {
                navLink: active instanceof HTMLElement && active.matches('[data-e2e="admin-nav-link"]'),
                inMain: active instanceof HTMLElement && Boolean(active.closest("main")),
              };
            });
            if (state.navLink) {
              reachedNav = true;
              break;
            }
            expect(state.inMain, "the first navigation link precedes main content in focus order").toBe(false);
          }
          expect(reachedNav, "a navigation link is reachable by keyboard").toBe(true);
          await expectVisibleChromeControlsFit(page);
        }

        // No horizontal scroll of the chrome (doc 11): the document is never
        // wider than the viewport at any ladder width. Measured on the SETTLED
        // chrome: topbar controls resolve their labels from client data after
        // hydration, so measuring mid-flight reads the narrower pre-hydration
        // widths and passes over a real overflow — which is how a 320px one
        // reached main.
        await page.waitForLoadState("networkidle").catch(() => {});
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
        expect(overflow, "chrome must not scroll horizontally").toBeLessThanOrEqual(1);

        await context.close();
      });
    }
  }
});

test.describe("district admin reaches the new consoles from chrome (DA-04/05/07)", () => {
  test("exports, SSO and SCIM are in the sidebar at desktop width", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await signInAs(context, baseURL!, "district_admin");
    const page = await context.newPage();
    await page.goto("/admin");
    const nav = visibleNav(page).first();
    for (const label of ["Reports & exports", "Single sign-on", "SCIM provisioning"]) {
      await expect(nav.getByRole("link", { name: label })).toBeVisible();
    }
    await context.close();
  });

  test("the SSO console renders its honest unavailable state, never fake config", async ({ browser, baseURL }) => {
    // In this harness identity-svc's org-SSO surface is unreachable — the
    // console must say so and offer retry, not render an editable form over
    // invented state (design rule: no mock success).
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    await signInAs(context, baseURL!, "district_admin");
    const page = await context.newPage();
    await page.goto("/admin/district/sso");
    await expect(page.getByRole("heading", { level: 1, name: "Single sign-on" })).toBeVisible();
    await expect(page.getByRole("button", { name: /try again|retry/i })).toBeVisible();
    await expect(page.getByRole("button", { name: "Enforce SSO" })).toHaveCount(0);
    await context.close();
  });

  test("the rostering cards fit the phone viewport", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    try {
      await signInAs(context, baseURL!, "district_admin");
      const page = await context.newPage();
      await page.route("**/api/integrations", (route) => route.fulfill({
        json: {
          status: "success",
          data: {
            rostering: [{
              id: "test-roster",
              name: "District student information system",
              detail: "Roster synchronization, single sign-on and automatic learner provisioning",
              mark: "S",
              connected: true,
            }],
          },
        },
      }));
      await page.goto("/admin/district/integrations");
      await expect(page.getByText("District student information system")).toBeVisible();
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
    } finally {
      await context.close();
    }
  });
});

test.describe("SPL-06 — forbidden console renders an explained denial, no data", () => {
  test("sped_lead deep-linking the district learners console is refused", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    await signInAs(context, baseURL!, "sped_lead");
    const page = await context.newPage();
    await page.goto("/admin/district/learners");
    await expect(page.getByRole("heading", { name: "You don’t have access to this console" })).toBeVisible();
    // No silent redirect and no data leak: the URL held, and no learner grid rendered.
    expect(page.url()).toContain("/admin/district/learners");
    await expect(page.getByRole("table")).toHaveCount(0);
    await context.close();
  });

  test("school_admin deep-linking district settings is refused the same way", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    await signInAs(context, baseURL!, "school_admin");
    const page = await context.newPage();
    await page.goto("/admin/district/settings");
    await expect(page.getByRole("heading", { name: "You don’t have access to this console" })).toBeVisible();
    await context.close();
  });
});

test.describe("SRE-05 / SUP-05 — no ordinary platform access to the customer app", () => {
  for (const path of ["/admin", "/admin/district/learners", "/admin/settings"]) {
    test(`platform_admin at ${path} is rejected at the layout`, async ({ browser, baseURL }) => {
      const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
      await signInAs(context, baseURL!, "platform_admin");
      const page = await context.newPage();
      await page.goto(path);
      // RoleDenied (the /admin layout) or PermissionDenied (inner gates) —
      // either way: an explained refusal, and never the admin shell.
      await expect(
        page
          .getByRole("heading", { name: "You don’t have access to this area" })
          .or(page.getByRole("heading", { name: "You don’t have access to this console" }))
          .first(),
      ).toBeVisible();
      await expect(visibleNav(page)).toHaveCount(0);
      await context.close();
    });
  }
});
