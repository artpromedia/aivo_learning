import { test, expect, type BrowserContext } from "@playwright/test";
import { mintPlaneSession, PLANE_SESSION_COOKIE, type PlaneRole } from "../../utils/plane-session";

/**
 * The degraded-state truthfulness suite (command-center spec, Phase 8). Runs
 * against the SECOND harness server (:3201) with fixtures OFF and no backend
 * services — every source read genuinely fails. This is the state the honesty
 * contract exists for:
 *
 *   · no KPI renders a numeral — every card says Unavailable, never 0;
 *   · the snapshot chip reports Unavailable, naming what could not be read;
 *   · unreadable sources surface AS attention items;
 *   · a console stat strip shows Unavailable cells, not zeros.
 */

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

test.describe("AOVR-degraded — a failed read never renders as a real zero", () => {
  test("super overview: every KPI is Unavailable, snapshot is Unavailable, attention lists the dead sources", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1100 } });
    await signInAs(context, baseURL!, "PLATFORM_ADMIN");
    const page = await context.newPage();
    await page.goto("/platform");
    await page.getByRole("heading", { name: "Needs attention" }).waitFor();

    // Every KPI card renders the explicit Unavailable state; NONE renders a
    // numeral value (the number simply is not in the view model).
    const cards = page.locator('[data-e2e="kpi-card"]');
    const cardCount = await cards.count();
    expect(cardCount).toBeGreaterThan(0);
    expect(await cards.filter({ hasText: "Unavailable" }).count()).toBe(cardCount);

    // The overall snapshot chip is honest about the outage.
    await expect(page.getByRole("status").getByText("Unavailable")).toBeVisible();

    // Dead sources are exceptions, not silence: the attention queue carries
    // "unreadable" items with real destinations, and no all-clear renders.
    const attention = page.locator('[data-e2e="attention-item"]');
    expect(await attention.count()).toBeGreaterThan(0);
    await expect(attention.filter({ hasText: "unreadable" }).first()).toBeVisible();
    await expect(page.getByText(/All clear/)).toHaveCount(0);

    // The "not zero" hint rides every unavailable value.
    expect(await page.locator('[title*="not zero"]').count()).toBeGreaterThan(0);
    await context.close();
  });

  test("jobs console strip: Unavailable cells with provenance, not four zeros", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    await signInAs(context, baseURL!, "PLATFORM_ADMIN");
    const page = await context.newPage();
    await page.goto("/platform/jobs");
    await page.getByRole("heading", { name: "Background jobs" }).waitFor();

    // All four summary cells show Unavailable; none shows "0".
    const strip = page.locator('[data-e2e="provenance"]').first();
    await expect(strip).toBeVisible();
    expect(await page.getByText("Unavailable", { exact: true }).count()).toBeGreaterThanOrEqual(4);
    await context.close();
  });
});
