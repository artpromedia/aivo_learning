import { test, expect, type BrowserContext, type Page } from "@playwright/test";
import { mintCookie, type Role } from "../../utils/session";

/**
 * Admin journey suite (admin design docs 13 + 16) — the browser half of the
 * acceptance map, runnable in the apps/web-only harness.
 *
 *   ANAV-01   admin navigation never disappears: for each admin role and each
 *             breakpoint in the design ladder, /admin renders a visible
 *             navigation landmark with real links; under 768px the four tabs +
 *             More sheet expose everything else.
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
  return page.getByRole("navigation", { name: "Main navigation" }).locator("visible=true");
}

/** Design ladder (doc 11): phone, phablet, tablet, rail, desktop, wide. */
const WIDTHS = [
  { width: 320, height: 720, mode: "tabs" as const },
  { width: 390, height: 844, mode: "tabs" as const },
  { width: 768, height: 1024, mode: "rail" as const },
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
        await expect(nav, "a navigation landmark must be visible").toBeVisible();
        const links = nav.getByRole("link");
        expect(await links.count(), "navigation must carry real links").toBeGreaterThan(0);

        if (vp.mode === "tabs") {
          // Four labeled tabs + More; the sheet exposes everything else, so
          // nothing authorized is deep-link-only at phone widths.
          const more = nav.getByRole("button", { name: "More" });
          await expect(more).toBeVisible();
          await more.click();
          const sheet = page.getByRole("dialog", { name: "More" });
          await expect(sheet).toBeVisible();
          expect(await sheet.getByRole("link").count()).toBeGreaterThan(0);
          // Esc closes and the page is usable again.
          await page.keyboard.press("Escape");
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
    await expect(page.getByRole("heading", { name: "Single sign-on" })).toBeVisible();
    await expect(page.getByRole("button", { name: /try again|retry/i })).toBeVisible();
    await expect(page.getByRole("button", { name: "Enforce SSO" })).toHaveCount(0);
    await context.close();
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
