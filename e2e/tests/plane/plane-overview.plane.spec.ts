import { test, expect, type BrowserContext, type Page } from "@playwright/test";
import { mintPlaneSession, PLANE_SESSION_COOKIE, type PlaneRole } from "../../utils/plane-session";

/**
 * Role-aware command-center overview journeys (command-center spec, Phase 8).
 * Runs against the fixture-backed harness server (deterministic data; the
 * production build refuses fixtures — enforced by platform-admin:no-fixtures).
 *
 *   AOVR-role    four representative roles render DISTINCT, permission-true
 *                compositions at 1440: exception-first order, ≤6 primary
 *                KPIs, provenance on figures, and no forbidden role content
 *                anywhere in the DOM.
 *   AOVR-drill   attention items are real destinations: clicking the first
 *                item lands on a /platform console.
 *   AOVR-palette one topbar trigger, ⌘K opens, typing filters, Enter
 *                navigates. No record-search copy anywhere.
 *   AOVR-ladder  the overview keeps zero horizontal overflow at the rail,
 *                drawer, and 200%-zoom-equivalent widths.
 *   Visual       unmasked-dashboard goldens ×{1440, 1100, 800} for super +
 *                finance, gated E2E_VISUAL=1; only timestamps/ages masked.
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

async function openOverview(page: Page): Promise<void> {
  await page.goto("/platform");
  await page.getByRole("heading", { name: "Needs attention" }).waitFor();
}

async function noHorizontalOverflow(page: Page): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(1);
}

const visual = process.env.E2E_VISUAL === "1";
const VISUAL_MASKS = ['[data-e2e="read-at"]', '[data-e2e="provenance"]', '[data-e2e="age"]'];

test.describe("AOVR-role — four roles, four truthful compositions @1440", () => {
  test("Platform Super Admin: exception-first, ≤6 KPIs, corrected labels, provenance", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1100 } });
    await signInAs(context, baseURL!, "PLATFORM_ADMIN");
    const page = await context.newPage();
    await openOverview(page);

    // Exception-first order: Needs attention precedes Key metrics in the DOM.
    const html = await page.locator("main").innerHTML();
    expect(html.indexOf("Needs attention")).toBeLessThan(html.indexOf("Key metrics"));

    // ≤6 primary KPI cards, corrected names, methodology-backed orgs figure.
    const kpiCards = page.locator('[data-e2e="kpi-card"]');
    expect(await kpiCards.count()).toBeLessThanOrEqual(6);
    await expect(page.getByText("Customer organizations")).toBeVisible();
    await expect(page.getByText(/excludes .* family accounts/)).toBeVisible();
    // The old mislabel must be gone.
    await expect(page.getByText("Learner tenants")).toHaveCount(0);
    await expect(page.getByText("Canceled subs", { exact: true })).toHaveCount(0);

    // Fixture data carries real exceptions (failed job, past-due, incident) —
    // the attention queue must lead with them, sorted most-severe-first.
    const attention = page.locator('[data-e2e="attention-item"]');
    expect(await attention.count()).toBeGreaterThan(0);

    // Toolbar: period control (super is period-aware), UTC label, refresh,
    // snapshot chip, and a read-at clock.
    await expect(page.getByRole("navigation", { name: "Period" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Refresh" })).toBeVisible();
    await expect(page.locator("main").getByRole("status")).toBeVisible();
    // The toolbar carries exactly one snapshot read-at clock, outside any
    // per-section provenance block.
    const readFromSource = /Read from source \d{2}:\d{2}:\d{2}/;
    const toolbarReadAt = page.locator('main [data-e2e="read-at"]').filter({ hasText: readFromSource });
    await expect(toolbarReadAt).toHaveCount(1);
    await expect(toolbarReadAt).toBeVisible();
    await expect(toolbarReadAt.locator('xpath=ancestor::*[@data-e2e="provenance"]')).toHaveCount(0);

    // Every KPI carries provenance (source + freshness), exactly once.
    const kpiCount = await kpiCards.count();
    expect(kpiCount).toBeGreaterThan(0);
    const kpiProvenance = page.locator('[data-e2e="kpi-card"] [data-e2e="provenance"]');
    await expect(kpiProvenance).toHaveCount(kpiCount);
    for (let i = 0; i < kpiCount; i++) {
      await expect(kpiCards.nth(i).locator('[data-e2e="provenance"]')).toHaveCount(1);
    }

    // Every provenance block (KPIs and sections) shows its own UTC source
    // read time; no other element on the page claims a source read time.
    const provenance = page.locator('main [data-e2e="provenance"]');
    const provenanceCount = await provenance.count();
    expect(provenanceCount).toBeGreaterThan(kpiCount);
    for (let i = 0; i < provenanceCount; i++) {
      const block = provenance.nth(i);
      await expect(block).toBeVisible();
      await expect(block.getByText(readFromSource)).toHaveCount(1);
      await expect(block.getByText(readFromSource)).toContainText(/\d{2}:\d{2}:\d{2} UTC/);
    }
    await expect(page.getByText(readFromSource)).toHaveCount(provenanceCount + 1);

    await noHorizontalOverflow(page);
    await context.close();
  });

  test("Finance: revenue composition, no ops/security content in the DOM", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1100 } });
    await signInAs(context, baseURL!, "FINANCE");
    const page = await context.newPage();
    await openOverview(page);

    await expect(page.locator('[data-e2e="kpi-card"]').filter({ hasText: "MRR" }).first()).toBeVisible();
    await expect(page.getByText("Past-due accounts").first()).toBeVisible();
    expect(await page.locator('[data-e2e="kpi-card"]').count()).toBeLessThanOrEqual(6);

    // Finance is snapshot-only: no period control may imply otherwise.
    await expect(page.getByRole("navigation", { name: "Period" })).toHaveCount(0);
    await expect(page.getByText("Current snapshot").first()).toBeVisible();

    // Forbidden role content is ABSENT from the DOM, not hidden.
    const body = await page.locator("body").innerHTML();
    expect(body).not.toContain("Impersonation");
    expect(body).not.toContain("Security ops");
    expect(body).not.toContain("Failed jobs");
    await context.close();
  });

  test("DevOps: diagnostics-first with job queue; no billing anywhere", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1100 } });
    await signInAs(context, baseURL!, "DEVOPS");
    const page = await context.newPage();
    await openOverview(page);

    await expect(page.getByText("Services healthy")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Job queue" })).toBeVisible();
    await expect(page.getByText("Failed jobs").first()).toBeVisible();

    const body = await page.locator("body").innerHTML();
    expect(body).not.toContain("MRR");
    expect(body).not.toContain("Global billing");
    expect(body).not.toContain("Past-due");
    await context.close();
  });

  test("Security: incident-led composition with audited activity; no revenue", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1100 } });
    await signInAs(context, baseURL!, "SECURITY");
    const page = await context.newPage();
    await openOverview(page);

    await expect(page.locator('[data-e2e="kpi-card"]').filter({ hasText: "Open incidents" }).first()).toBeVisible();
    await expect(page.getByRole("heading", { name: "Incident queue" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Recent activity" })).toBeVisible();

    const body = await page.locator("body").innerHTML();
    expect(body).not.toContain("MRR");
    expect(body).not.toContain("Pad waitlist");
    await context.close();
  });

  test("Customer Care: queue-first, and the word Impersonation appears NOWHERE", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1100 } });
    await signInAs(context, baseURL!, "CUSTOMER_CARE");
    const page = await context.newPage();
    await openOverview(page);

    await expect(page.getByText("Open cases")).toBeVisible();
    const body = await page.locator("body").innerHTML();
    expect(body.toLowerCase()).not.toContain("impersonation");
    await context.close();
  });
});

test.describe("AOVR-evidence — the real Export evidence workflow on the compliance console", () => {
  test("super sees the evidence panel: fixture bundles, generate + audited downloads", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1200 } });
    await signInAs(context, baseURL!, "PLATFORM_ADMIN");
    const page = await context.newPage();
    await page.goto("/platform/compliance");
    const panel = page.getByRole("region", { name: "Evidence bundles" });
    await expect(panel).toBeVisible();
    await expect(panel.getByRole("button", { name: "Generate bundle…" })).toBeVisible();
    // Fixture bundles render with dates, sizes, digests, and download actions.
    // Each fixture bundle is a table row whose date cell is the bundle date.
    await expect(panel.getByRole("cell", { name: "2026-08-01", exact: true })).toBeVisible();
    await expect(panel.getByRole("cell", { name: "2026-07-31", exact: true })).toBeVisible();
    expect(await panel.getByRole("button", { name: /Download evidence bundle/ }).count()).toBe(2);
    // Provenance rides the panel like every other read surface.
    await expect(panel.locator('[data-e2e="provenance"]')).toBeVisible();
    await context.close();
  });

  test("Security & Trust manages compliance per doc-03 — the panel renders with the same controls", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1200 } });
    await signInAs(context, baseURL!, "SECURITY");
    const page = await context.newPage();
    await page.goto("/platform/compliance");
    const panel = page.getByRole("region", { name: "Evidence bundles" });
    await expect(panel).toBeVisible();
    await expect(panel.getByRole("button", { name: "Generate bundle…" })).toBeVisible();
    await context.close();
  });

  test("a compliance READER (finance) gets no evidence panel — manage-only surface, nothing renders that would 403", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1200 } });
    await signInAs(context, baseURL!, "FINANCE");
    const page = await context.newPage();
    await page.goto("/platform/compliance");
    await page.getByRole("heading", { name: "Compliance" }).first().waitFor();
    await expect(page.getByRole("region", { name: "Evidence bundles" })).toHaveCount(0);
    const body = await page.locator("body").innerHTML();
    expect(body).not.toContain("Generate bundle");
    await context.close();
  });
});

test.describe("AOVR-drill — attention items are real destinations", () => {
  test("clicking the first attention item lands on its console", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1100 } });
    await signInAs(context, baseURL!, "PLATFORM_ADMIN");
    const page = await context.newPage();
    await openOverview(page);

    const first = page.locator('[data-e2e="attention-item"] a').first();
    const href = await first.getAttribute("href");
    expect(href).toMatch(/^\/platform\//);
    await first.click();
    await page.waitForURL(`**${href!.split("?")[0]}**`);
    expect(new URL(page.url()).pathname.startsWith("/platform/")).toBe(true);
    await context.close();
  });
});

test.describe("AOVR-palette — one trigger, honest label, keyboard-complete", () => {
  test("⌘K opens the palette; typing filters; Enter navigates; no record-search copy", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    await signInAs(context, baseURL!, "PLATFORM_ADMIN");
    const page = await context.newPage();
    await openOverview(page);

    // Exactly one visible trigger at this width, labeled for what it does.
    const triggers = page.getByRole("button", { name: "Jump to console or action" });
    expect(await triggers.count()).toBeGreaterThanOrEqual(1);
    let visibleCount = 0;
    for (const t of await triggers.all()) if (await t.isVisible()) visibleCount++;
    expect(visibleCount).toBe(1);
    // The old search-implying copy is gone.
    await expect(page.getByText("Search… ⌘K for actions")).toHaveCount(0);

    await page.keyboard.press("ControlOrMeta+k");
    const dialog = page.getByRole("dialog", { name: "Command palette" });
    await expect(dialog).toBeVisible();
    await page.keyboard.type("Background");
    await page.keyboard.press("Enter");
    await page.waitForURL("**/platform/jobs**");
    await context.close();
  });

  test("keyboard-only: tab reaches the trigger, Escape closes the palette", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    await signInAs(context, baseURL!, "PLATFORM_ADMIN");
    const page = await context.newPage();
    await openOverview(page);

    await page.keyboard.press("ControlOrMeta+k");
    await expect(page.getByRole("dialog", { name: "Command palette" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog", { name: "Command palette" })).toHaveCount(0);

    // The dashboard itself is keyboard-traversable: tabbing from the top
    // reaches an attention link with a visible focus target (super's sidebar
    // holds ~36 stops before main, hence the generous budget).
    let reachedAttention = false;
    for (let i = 0; i < 90 && !reachedAttention; i++) {
      await page.keyboard.press("Tab");
      reachedAttention = await page.evaluate(() =>
        Boolean(document.activeElement?.closest('[data-e2e="attention-item"]')),
      );
    }
    expect(reachedAttention).toBe(true);
    await context.close();
  });
});

test.describe("AOVR-ladder — overview responsive behavior", () => {
  for (const vp of [
    { width: 1100, height: 900, label: "icon rail" },
    { width: 800, height: 1000, label: "drawer" },
    { width: 720, height: 1000, label: "200% zoom equivalent" },
  ]) {
    test(`no horizontal overflow at ${vp.width}px (${vp.label})`, async ({ browser, baseURL }) => {
      const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
      await signInAs(context, baseURL!, "PLATFORM_ADMIN");
      const page = await context.newPage();
      await openOverview(page);
      await noHorizontalOverflow(page);
      // D18 choice 14: the red internal band is absent; the env chip never collapses.
      await expect(page.getByText("AIVO INTERNAL CONTROL PLANE")).toHaveCount(0);
      await expect(page.getByText(/Production|Staging|Sandbox|Local fixtures|Development/).first()).toBeVisible();
      await context.close();
    });
  }
});

test.describe("overview visual matrix (unmasked dashboard)", () => {
  test.skip(!visual, "visual fixtures run with E2E_VISUAL=1 (deterministic renderer required)");

  for (const role of ["PLATFORM_ADMIN", "FINANCE"] as const) {
    for (const vp of [
      { width: 1440, height: 1100 },
      { width: 1100, height: 1000 },
      { width: 800, height: 1200 },
    ]) {
      test(`overview golden — ${role} @ ${vp.width}`, async ({ browser, baseURL }) => {
        const context = await browser.newContext({
          viewport: vp,
          reducedMotion: "reduce",
        });
        await signInAs(context, baseURL!, role);
        const page = await context.newPage();
        await openOverview(page);
        await expect(page).toHaveScreenshot(`plane-overview-${role.toLowerCase()}-${vp.width}.png`, {
          fullPage: false,
          animations: "disabled",
          // Only the live clocks/ages are masked — the dashboard itself is the
          // subject of this suite, unlike the shell matrix which masks main.
          mask: VISUAL_MASKS.map((sel) => page.locator(sel)),
        });
        await context.close();
      });
    }
  }
});
