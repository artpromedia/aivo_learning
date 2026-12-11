import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

/**
 * WS13 — automated accessibility checks for the PUBLIC marketing pages.
 *
 * The /accessibility page publishes real commitments (full keyboard operation,
 * visible focus, reduced-motion support, 320px/400%-zoom reflow). These specs
 * are the automated slice of that evidence, run against the same apps/web
 * build this harness boots:
 *
 *   • axe-core WCAG 2.x A/AA scan of every public marketing page
 *   • keyboard-only navigation: skip-to-content is the first Tab stop and
 *     lands in the content region; every primary-nav link is reachable by Tab
 *   • visible focus indicator on keyboard focus (the global focus-ring rule)
 *   • prefers-reduced-motion renders the page with animations disabled
 *   • 320px reflow with no horizontal scrollbar (WCAG 1.4.10)
 *   • zoom via viewport scaling (200%/400% equivalents of a 1280px desktop)
 *
 * Automated checks complement — never replace — the manual AT evidence in
 * packages/accessibility-evidence (NVDA/JAWS/VoiceOver/TalkBack/switch).
 */

const PAGES = ["/", "/pricing", "/accessibility", "/trust", "/security"] as const;

// Soft-skip when the app is not reachable (team-seats convention): the local
// webServer normally boots apps/web, but a run pointed elsewhere — or a harness
// without the server — must skip honestly instead of failing on connect errors.
let appUp = false;
test.beforeAll(async ({ request }) => {
  try {
    appUp = (await request.get("/api/health")).ok();
  } catch {
    appUp = false;
  }
});
test.beforeEach(() => {
  test.skip(!appUp, "apps/web not reachable (webServer not booted / E2E_BASE_URL down)");
});

/** Computed outline of the currently focused element — the visible focus ring. */
async function focusedOutline(page: Page): Promise<{ style: string; width: number }> {
  return page.evaluate(() => {
    const el = document.activeElement as HTMLElement;
    const cs = getComputedStyle(el);
    return { style: cs.outlineStyle, width: parseFloat(cs.outlineWidth) };
  });
}

/** href of the focused element when it is a link inside the header nav, else null. */
async function focusedHeaderNavHref(page: Page): Promise<string | null> {
  return page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    return el && el.tagName === "A" && el.closest("header nav") ? el.getAttribute("href") : null;
  });
}

test.describe("axe-core scan — WCAG 2.x A/AA", () => {
  for (const path of PAGES) {
    test(`${path} has no axe violations`, async ({ page }) => {
      await page.goto(path);
      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
        .analyze();
      // Map to a readable shape so a failure names the rule and the nodes.
      const violations = results.violations.map((v) => ({
        id: v.id,
        impact: v.impact,
        nodes: v.nodes.map((n) => n.target.join(" ")),
      }));
      expect(violations).toEqual([]);
    });
  }
});

test.describe("keyboard-only navigation", () => {
  test("skip-to-content is the first Tab stop and lands in the content region", async ({ page }) => {
    await page.goto("/");
    await page.keyboard.press("Tab");
    const skip = page.getByRole("link", { name: /skip to content/i });
    // The sr-only link becomes VISIBLE on keyboard focus — that visibility is
    // itself the focus indicator for the first Tab stop.
    await expect(skip).toBeFocused();
    await expect(skip).toBeVisible();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/#main$/);
    expect(await page.locator("main#main").count()).toBe(1);
  });

  test("every primary-nav entry is reachable by Tab alone", async ({ page }) => {
    await page.goto("/");
    // The public shell's navigation: each group is a disclosure button
    // (aria-expanded, aria-controls) and any direct entry is a link.
    const nav = page.locator('header nav[aria-label="Main navigation"]');
    const entries = nav.locator("#public-nav > a[href], #public-nav button[data-group]");
    const allEntries = await entries.all();
    const expectedIndices: number[] = [];
    for (const [index, entry] of allEntries.entries()) {
      if (await entry.isVisible()) expectedIndices.push(index);
    }
    const expectedCount = expectedIndices.length;
    expect(expectedCount).toBeGreaterThanOrEqual(4);

    const reached = new Set<number>();
    // Tab through the header; bounded so a keyboard trap fails loudly instead
    // of hanging.
    for (let presses = 0; presses < 40 && reached.size < expectedCount; presses++) {
      await page.keyboard.press("Tab");
      const index = await entries.evaluateAll((els) => els.findIndex((el) => el === document.activeElement));
      if (expectedIndices.includes(index)) reached.add(index);
    }
    expect(reached.size).toBe(expectedCount);

    // A menu opened from the keyboard exposes its links to Tab.
    const group = nav.locator("button[data-group]").first();
    await group.focus();
    await page.keyboard.press("Enter");
    await expect(group).toHaveAttribute("aria-expanded", "true");
    const panelId = await group.getAttribute("aria-controls");
    expect(panelId).toBeTruthy();
    const panelReached = new Set<string>();
    for (let presses = 0; presses < 30; presses++) {
      await page.keyboard.press("Tab");
      const href = await page.evaluate((id) => {
        const panel = document.getElementById(id);
        const focused = document.activeElement;
        return focused instanceof HTMLAnchorElement && panel?.contains(focused)
          ? focused.getAttribute("href")
          : null;
      }, panelId!);
      if (href) panelReached.add(href);
    }
    expect(panelReached.size).toBeGreaterThanOrEqual(3);
  });

  test("keyboard focus draws the visible focus ring on nav links", async ({ page }) => {
    await page.goto("/");
    // Tab until a header nav link holds focus, then read its computed outline —
    // the global `:focus-visible` rule must paint a real ring.
    let focusedHref: string | null = null;
    for (let presses = 0; presses < 40 && !focusedHref; presses++) {
      await page.keyboard.press("Tab");
      focusedHref = await focusedHeaderNavHref(page);
    }
    expect(focusedHref).not.toBeNull();
    const outline = await focusedOutline(page);
    expect(outline.style).not.toBe("none");
    expect(outline.width).toBeGreaterThan(0);
  });
});

test.describe("prefers-reduced-motion", () => {
  test.use({ contextOptions: { reducedMotion: "reduce" } });

  for (const path of PAGES) {
    test(`${path} renders without script errors under reduced motion`, async ({ page }) => {
      const pageErrors: Error[] = [];
      page.on("pageerror", (err) => pageErrors.push(err));
      await page.goto(path);
      await expect(page.locator("main")).toBeVisible();
      expect(pageErrors).toEqual([]);
    });
  }

  test("decorative animations are actually disabled under reduced motion", async ({ page }) => {
    await page.goto("/");
    // The global kill switch (globals.css @media prefers-reduced-motion) clamps
    // every animation to ~0ms. Sweep the WHOLE page for an effectively-running
    // animation instead of anchoring on one hand-picked class — the anchored
    // version went stale the first time the homepage was recomposed.
    const running = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>("*")]
        .filter((el) => {
          const cs = getComputedStyle(el);
          if (cs.animationName === "none") return false;
          const first = cs.animationDuration.split(",")[0].trim();
          const ms = parseFloat(first) * (first.endsWith("ms") ? 1 : 1000);
          return ms > 100;
        })
        .map((el) => `${el.tagName.toLowerCase()}.${String(el.className)}`),
    );
    expect(running).toEqual([]);
  });
});

test.describe("320px reflow (WCAG 1.4.10)", () => {
  test.use({ viewport: { width: 320, height: 720 } });

  for (const path of PAGES) {
    test(`${path} has no horizontal scrollbar at 320px`, async ({ page }) => {
      await page.goto(path);
      const widths = await page.evaluate(() => ({
        docScroll: document.documentElement.scrollWidth,
        docClient: document.documentElement.clientWidth,
        bodyScroll: document.body.scrollWidth,
      }));
      // +1 tolerates sub-pixel rounding, never a real overflow.
      expect(widths.docScroll, `${path} document overflows`).toBeLessThanOrEqual(widths.docClient + 1);
      expect(widths.bodyScroll, `${path} body overflows`).toBeLessThanOrEqual(widths.docClient + 1);
    });
  }
});

test.describe("zoom via viewport scaling (WCAG 1.4.4 / 1.4.10)", () => {
  // Browser zoom shrinks the CSS viewport: a 1280px desktop at 200%/400% zoom
  // lays out at 640px/320px. Emulating those widths asserts the same reflow.
  for (const { zoom, width } of [
    { zoom: "200%", width: 640 },
    { zoom: "400%", width: 320 },
  ]) {
    test(`content reflows and stays usable at ${zoom} zoom equivalent`, async ({ browser }) => {
      const context = await browser.newContext({ viewport: { width, height: 720 } });
      const page = await context.newPage();
      await page.goto("/");
      await expect(page.locator("h1").first()).toBeVisible();
      const widths = await page.evaluate(() => ({
        docScroll: document.documentElement.scrollWidth,
        docClient: document.documentElement.clientWidth,
      }));
      expect(widths.docScroll).toBeLessThanOrEqual(widths.docClient + 1);
      await context.close();
    });
  }
});
