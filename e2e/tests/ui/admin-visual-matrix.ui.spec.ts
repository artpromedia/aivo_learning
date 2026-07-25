import { test, expect, type BrowserContext } from "@playwright/test";
import { mintCookie, type Role } from "../../utils/session";

/**
 * Visual-regression fixture matrix — the customer-app half of doc 16's named
 * set: customer shells × {district, school, SPED} × {1280, 820, 390}. Each
 * fixture screenshots the ADMIN CHROME (shell + navigation) with the content
 * region masked, so the goldens pin layout and chrome without churning on
 * data-dependent pixels.
 *
 * Gated behind E2E_VISUAL=1: screenshot goldens are platform-renderer
 * dependent, so the matrix runs where the goldens were produced (CI's linux
 * chromium) and self-skips elsewhere. First CI run generates the goldens
 * (`--update-snapshots`), after which any chrome regression fails the suite.
 *
 * The platform-admin half of the matrix (plane shell × {1440, 1024-rail,
 * drawer, break-glass}) needs the platform-admin app booted, which this
 * harness does not do — it belongs to that app's own harness and is tracked
 * in doc 16's definition of done.
 */

const visual = process.env.E2E_VISUAL === "1";

const SHELLS: { role: Role; slug: string }[] = [
  { role: "district_admin", slug: "district" },
  { role: "school_admin", slug: "school" },
  { role: "sped_lead", slug: "sped" },
];

const WIDTHS = [
  { width: 1280, height: 800 },
  { width: 820, height: 1180 },
  { width: 390, height: 844 },
];

async function signInAs(context: BrowserContext, baseURL: string, role: Role): Promise<void> {
  const [name, value] = mintCookie(role).split("=");
  await context.addCookies([
    { name, value, url: baseURL, httpOnly: true, sameSite: "Lax" as const },
  ]);
}

test.describe("admin visual fixture matrix (doc 16, customer shells)", () => {
  test.skip(!visual, "set E2E_VISUAL=1 where the goldens were produced");

  for (const shell of SHELLS) {
    for (const vp of WIDTHS) {
      test(`shell:${shell.slug} @ ${vp.width}`, async ({ browser, baseURL }) => {
        const context = await browser.newContext({
          viewport: { width: vp.width, height: vp.height },
          reducedMotion: "reduce",
        });
        await signInAs(context, baseURL!, shell.role);
        const page = await context.newPage();
        await page.goto("/admin");
        // Chrome must be settled; content may still be loading — it is masked.
        await page.getByRole("navigation", { name: "Main navigation" }).locator("visible=true").first().waitFor();
        await expect(page).toHaveScreenshot(`admin-shell-${shell.slug}-${vp.width}.png`, {
          mask: [page.locator("main")],
          fullPage: false,
          animations: "disabled",
        });
        await context.close();
      });
    }
  }
});
