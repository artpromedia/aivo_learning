import { test, expect, type BrowserContext } from "@playwright/test";
import { mintCookie, type Role } from "../../utils/session";

/**
 * Visual-regression fixture matrix — the customer-app half of doc 16's named
 * set: customer shells × {district, school, SPED} × {1280, 820, 390}. Each
 * fixture screenshots the shell AND its principal content: release
 * certification (Prompt 6, item 6) forbids masking the principal
 * application content, so the goldens pin the real dashboard alongside the
 * chrome. Only genuinely nondeterministic elements are masked — the
 * `[role=status]` snapshot clock and `[data-provenance]` read-times — the
 * same two masks the unmasked dashboard-content goldens use.
 *
 * Gated behind E2E_VISUAL=1: screenshot goldens are platform-renderer
 * dependent, so the matrix runs where the goldens were produced (CI's linux
 * chromium) and self-skips elsewhere. First CI run generates the goldens
 * (`--update-snapshots`), after which any regression fails the suite.
 *
 * The platform-admin half of the matrix runs in ITS OWN harness
 * (playwright.plane.config.ts, `pnpm e2e:plane` — two platform-admin dev
 * servers) with the same no-principal-masking rule.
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
        // The rail is the navigation on wide shells; below the drawer breakpoint
        // the only visible navigation affordance is the drawer trigger.
        await page
          .getByRole("navigation", { name: "Main navigation" })
          .or(page.getByRole("button", { name: "Open navigation" }))
          .filter({ visible: true })
          .first()
          .waitFor();
        // The dashboard content is part of the golden — wait for the main
        // region and the network to settle so the captured state (loaded or
        // an honest unavailable card) is the stable one.
        await page.getByRole("main").waitFor();
        await page.waitForLoadState("networkidle");
        await expect(page).toHaveScreenshot(`admin-shell-${shell.slug}-${vp.width}.png`, {
          mask: [
            page.locator("[role=status]"),
            page.locator("[data-provenance]"),
            // Per-request correlation id — a fresh value on every render.
            page.locator("[data-support-reference]"),
          ],
          fullPage: false,
          animations: "disabled",
          maxDiffPixels: 1500,
        });
        await context.close();
      });
    }
  }
});
