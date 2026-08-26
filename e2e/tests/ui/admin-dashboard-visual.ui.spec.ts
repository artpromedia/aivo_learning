import { test, expect, type BrowserContext } from "@playwright/test";
import { mintTenantCookie, type Role } from "../../utils/session";

/**
 * UNMASKED dashboard goldens (redesign Phase 17, doc 16). Unlike the shell
 * matrix (which masks `main`), these pin the DASHBOARD CONTENT itself: the
 * three role compositions and the degraded source states, at the design
 * ladder widths plus RTL. In this harness admin-svc is unconfigured, so
 * every card deterministically renders its `not_configured` state word —
 * exactly the trust/degraded frame set from the wireframes.
 *
 * Masked: ONLY the nondeterministic timestamps — the snapshot chip's clock
 * ([role=status]) and the per-card provenance rows ([data-provenance]),
 * which carry request read-times. The content under test is never masked.
 *
 * Gated behind E2E_VISUAL=1 (same policy as the shell matrix): goldens are
 * renderer-dependent; the first CI run generates them with
 * `--update-snapshots`.
 */

const visual = process.env.E2E_VISUAL === "1";
const TENANT = "tenant-demo";

const ROLES: { role: Role; slug: string }[] = [
  { role: "district_admin", slug: "district" },
  { role: "school_admin", slug: "school" },
  { role: "sped_lead", slug: "sped" },
];

const WIDTHS = [
  { width: 1440, height: 900 },
  { width: 1100, height: 800 },
  { width: 800, height: 1000 },
  { width: 390, height: 844 },
];

async function signInScoped(
  context: BrowserContext,
  baseURL: string,
  role: Role,
  locale?: string,
): Promise<void> {
  const [name, value] = mintTenantCookie(role, TENANT).split("=");
  const cookies = [{ name, value, url: baseURL, httpOnly: true, sameSite: "Lax" as const }];
  if (locale) {
    cookies.push({ name: "aivo_locale", value: locale, url: baseURL, httpOnly: false, sameSite: "Lax" as const });
  }
  await context.addCookies(cookies);
}

test.describe("dashboard content goldens (unmasked, degraded-state truth)", () => {
  test.skip(!visual, "set E2E_VISUAL=1 where the goldens were produced");

  for (const { role, slug } of ROLES) {
    for (const vp of WIDTHS) {
      test(`dashboard:${slug} @ ${vp.width}`, async ({ browser, baseURL }) => {
        const context = await browser.newContext({
          viewport: { width: vp.width, height: vp.height },
          reducedMotion: "reduce",
        });
        await signInScoped(context, baseURL!, role);
        const page = await context.newPage();
        await page.goto("/admin");
        await page.getByRole("button", { name: "Refresh" }).waitFor();
        await expect(page).toHaveScreenshot(`admin-dashboard-${slug}-${vp.width}.png`, {
mask: [
            page.locator("[role=status]"),
            page.locator("[data-provenance]"),
            // Per-request correlation id — a fresh value on every render.
            page.locator("[data-support-reference]"),
          ],
          fullPage: true,
          animations: "disabled",
          // Sub-0.1% tolerance: the masked clock strings vary in glyph width
          // between runs, which can shift a wrapped line by a pixel. Real
          // layout regressions move thousands of pixels, not hundreds.
          maxDiffPixels: 1500,
        });
        await context.close();
      });
    }
  }

  test("dashboard:district RTL (Arabic)", async ({ browser, baseURL }) => {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      reducedMotion: "reduce",
    });
    await signInScoped(context, baseURL!, "district_admin", "ar");
    const page = await context.newPage();
    await page.goto("/admin");
    await page.getByRole("main").waitFor();
    await expect(page).toHaveScreenshot("admin-dashboard-district-rtl.png", {
mask: [
        page.locator("[role=status]"),
        page.locator("[data-provenance]"),
        // Per-request correlation id — a fresh value on every render.
        page.locator("[data-support-reference]"),
      ],
      fullPage: true,
      animations: "disabled",
      maxDiffPixels: 1500,
    });
    await context.close();
  });
});
