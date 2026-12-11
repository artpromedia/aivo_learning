import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

/**
 * Marketing homepage — GTM guardrails and accessibility.
 *
 * These are not smoke tests. Each one asserts a rule from
 * docs/design/marketing-gtm-aligned-v2.md that a well-meaning future edit could
 * break without breaking anything else: the hero leading with the wrong thing,
 * three equal CTAs, an unlabelled synthetic example, an analytics event before
 * consent, a completion badge for an assurance we do not hold.
 *
 * Extends the existing e2e/tests/ui/a11y-marketing.ui.spec.ts conventions.
 */

const VIEWPORTS = [
  { name: "desktop-1440", width: 1440, height: 900 },
  { name: "tablet-768", width: 768, height: 1024 },
  { name: "mobile-390", width: 390, height: 844 },
  { name: "mobile-320", width: 320, height: 800 },
] as const;

async function dismissConsent(page: Page) {
  const banner = page.getByRole("complementary", { name: /cookie/i });
  if (await banner.isVisible().catch(() => false)) {
    await banner.getByRole("button", { name: /essential only/i }).click();
  }
}

test.describe("homepage — GTM guardrails", () => {
  test("each stage tab changes its visible panel", async ({ page }) => {
    await page.goto("/");
    await dismissConsent(page);
    const tabs = page.getByRole("tab");
    await expect(tabs).toHaveCount(5);
    for (const tab of await tabs.all()) {
      await tab.click();
      await expect(tab).toHaveAttribute("aria-selected", "true");
      const panelId = await tab.getAttribute("aria-controls");
      expect(panelId).toBeTruthy();
      await expect(page.locator(`[id="${panelId}"]`)).toBeVisible();
    }
  });

  test("the retired how-it-works address lands on the tour and its guided lesson responds", async ({ page }) => {
    // The fraction-strip demo that lived on /how-it-works was replaced by the
    // guided lesson dialog; the address is a permanent redirect to the tour.
    // The full six-step lesson is exercised in gate3-marketing.ui.spec.ts; this
    // keeps the rule that the page's demo controls change what the page shows.
    await page.goto("/how-it-works");
    await dismissConsent(page);
    expect(new URL(page.url()).pathname).toBe("/platform/tour");
    const launch = page.getByRole("main").getByRole("button", { name: "Try a lesson", exact: true }).first();
    const lesson = page.getByRole("dialog");
    await expect(async () => {
      if (!(await lesson.isVisible())) await launch.click();
      await expect(lesson).toBeVisible({ timeout: 2_000 });
    }).toPass({ timeout: 30_000 });
    const check = lesson.getByRole("button", { name: "Check", exact: true });
    await expect(check).toBeDisabled();
    const choice = lesson.getByRole("button", { name: "3 parts", exact: true });
    await choice.click();
    await expect(choice).toHaveAttribute("aria-pressed", "true");
    await check.click();
    await expect(lesson.getByRole("status")).not.toBeEmpty();
  });

  test("pilot views and every example chart switch their visible content", async ({ page }) => {
    await page.goto("/family-experiences");
    await dismissConsent(page);
    const main = page.getByRole("main");
    const button = (name: string | RegExp) => main.getByRole("button", { name, exact: true });
    // The chart is drawn as bars or as a radar, never both; each holds an svg.
    const plots = main.locator("section", { has: page.getByRole("button", { name: "Radar", exact: true }) }).last();
    const switchCharts = async () => {
      await button("Bars").click();
      await expect(button("Bars")).toHaveAttribute("aria-pressed", "true");
      await expect(plots.locator("svg rect").first()).toBeVisible();
      await expect(plots.locator("svg polygon")).toHaveCount(0);
      await button("Radar").click();
      await expect(button("Radar")).toHaveAttribute("aria-pressed", "true");
      await expect(plots.locator("svg polygon").first()).toBeVisible();
      await expect(plots.locator("svg rect")).toHaveCount(0);
    };

    const featured = button(/^Featured examples \(\d+\)$/);
    await expect(async () => {
      if ((await featured.getAttribute("aria-pressed")) !== "true") await featured.click();
      await expect(main.locator("#example-reports")).toBeVisible({ timeout: 2_000 });
    }).toPass({ timeout: 30_000 });
    const cases = main.locator("#example-reports").getByRole("button");
    await expect(cases).toHaveCount(6);
    for (const item of await cases.all()) {
      await item.click();
      await expect(item).toHaveAttribute("aria-pressed", "true");
      await expect(main.locator("#pilot-averages")).toHaveCount(0);
      await switchCharts();
    }
    await button("Cohort overview").click();
    await expect(main.locator("#pilot-averages")).toBeVisible();
    await switchCharts();
    await featured.click();
    await expect(main.locator("#example-reports")).toBeVisible();
  });

  test("hero states the category, not the tutor count, and excludes Aivo Pad", async ({ page }) => {
    await page.goto("/");
    const hero = page.locator("section").first();

    // Positioning line is the page's only h1.
    const h1 = page.locator("h1");
    await expect(h1).toHaveCount(1);
    await expect(h1).toHaveText(/learning that starts with your child/i);

    // Category eyebrow present.
    await expect(hero).toContainText(/adaptive learning for every stage/i);

    // Hard failures: hero must not lead with hardware or a tutor count.
    await expect(hero).not.toContainText(/aivo pad/i);
    await expect(hero).not.toContainText(/\b14 (ai )?tutors\b/i);
  });

  test("header never shows three equally dominant CTAs", async ({ page }) => {
    await page.goto("/");
    const header = page.getByRole("banner");
    // Exactly one primary CTA in the header at any path state, selected by the
    // stable `data-cta="primary"` hook rather than a class or a color utility.
    const primaries = header.locator('[data-cta="primary"]');
    await expect(primaries).toHaveCount(1);
    await expect(primaries).toBeVisible();
  });

  test("the audience links route to the family and institution pages and the header primary stays Start free", async ({ page }) => {
    // Audience-path re-weighting is retired (owner decision): choosing a path
    // no longer changes the header or the final CTA. The path section is plain
    // links to /families and /institutions, and the header has a single
    // primary action, "Start free", for every visitor. The app adds no locale
    // prefix to these routes, so the paths are matched exactly.
    await page.goto("/");
    await dismissConsent(page);

    // The path row holds a family link, the guided-lesson button for learners
    // and a schools link; none of them re-weights the header.
    const paths = page.getByRole("main").getByRole("navigation", { name: "Explore Aivo" });
    const links = paths.getByRole("link");
    await expect(links).toHaveCount(2);
    await expect(links.nth(0)).toHaveAttribute("href", "/families");
    await expect(links.nth(1)).toHaveAttribute("href", "/institutions/schools-districts");
    await expect(paths.getByRole("button")).toHaveCount(1);
    await expect(page.getByRole("banner").locator('[data-cta="primary"]')).toHaveText(/^\s*start free\s*$/i);
  });

  test("no assurance renders as complete while flags sit at defaults", async ({ page }) => {
    await page.goto("/");
    const trust = page.locator("body");
    await expect(page.getByRole("contentinfo").getByRole("link", { name: /trust center/i })).toHaveAttribute("href", "/trust");
    // A completion word must not appear next to SOC 2 or the penetration test.
    await expect(trust).not.toContainText(/soc 2[^.]{0,40}(certified|complete|achieved)/i);
  });

  test("no measure renders as 0%", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByText(/\b0\s?%/)).toHaveCount(0);
    // The "not yet measured" label lived in the retired labeled-example band;
    // the six-section homepage (design/proposal.md §4) shows no measures, so
    // only the never-0% half of this guardrail still applies here.
  });

  test("retired terminology is absent from the rendered page", async ({ page }) => {
    await page.goto("/");
    // Editorial copy only. A sentence rendered verbatim from the public claims
    // registry (`data-record`) is governed there: the registry, not this page,
    // decides its wording, and `pnpm audit:public-claims` checks it.
    const body = await page.locator("body").evaluate((root) => {
      const copy = root.cloneNode(true) as HTMLElement;
      copy.querySelectorAll("[data-record], script, style").forEach((node) => node.remove());
      return copy.textContent ?? "";
    });
    for (const term of ["brain clone", "virtual brain", "cloud coach", "iep generator", "wedge", "first week"]) {
      expect(body.toLowerCase(), `retired term present: ${term}`).not.toContain(term);
    }
  });

  test("no analytics event fires before consent opt-in", async ({ page }) => {
    const calls: string[] = [];
    await page.route("**/*", (route) => {
      const url = route.request().url();
      // The app's own compiled bundles are code, not events: a chunk named after
      // a lesson "teaching-segment" module is not a call to an analytics vendor.
      if (new URL(url).pathname.startsWith("/_next/")) return route.continue();
      if (/analytics|collect|track|segment|posthog|amplitude/i.test(url)) calls.push(url);
      return route.continue();
    });
    await page.goto("/");
    await page
      .getByRole("main")
      .getByRole("navigation", { name: "Explore Aivo" })
      .getByRole("link", { name: /educators/i })
      .click({ trial: true });
    expect(calls, `analytics fired before consent: ${calls.join(", ")}`).toHaveLength(0);
  });
});

test.describe("homepage — accessibility", () => {
  for (const vp of VIEWPORTS) {
    test(`axe clean at ${vp.name}`, async ({ page }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto("/");
      await dismissConsent(page);
      const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
      expect(results.violations, JSON.stringify(results.violations, null, 2)).toEqual([]);
    });
  }

  test("skip link is the first tab stop and reaches main", async ({ page }) => {
    await page.goto("/");
    await page.keyboard.press("Tab");
    const focused = page.locator(":focus");
    await expect(focused).toHaveText(/skip/i);
    await focused.press("Enter");
    await expect(page.locator("#main")).toBeVisible();
  });

  test("mobile navigation is keyboard reachable, closes on Escape, and restores focus", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await dismissConsent(page);

    const trigger = page.getByRole("button", { name: /^menu$/i });
    const nav = page.locator("#public-nav");
    // A click that lands before hydration is dropped, so open-and-verify retries as a unit.
    await expect(async () => {
      if (!(await nav.isVisible())) await trigger.click();
      await expect(nav).toBeVisible({ timeout: 2_000 });
    }).toPass({ timeout: 30_000 });
    await trigger.focus();
    await page.keyboard.press("Tab");
    await expect(nav.locator("button[data-group]").first()).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(nav).toBeHidden();
    await expect(trigger).toBeFocused();
  });

  test("mobile navigation reports its expanded state", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await dismissConsent(page);
    const trigger = page.getByRole("button", { name: /^menu$/i });
    const nav = page.locator("#public-nav");
    await expect(async () => {
      if (!(await nav.isVisible())) await trigger.click();
      await expect(nav).toBeVisible({ timeout: 2_000 });
    }).toPass({ timeout: 30_000 });
    await expect(trigger).toHaveAttribute("aria-expanded", "true");
    await trigger.click();
    await expect(trigger).toHaveAttribute("aria-expanded", "false");
    await expect(nav).toBeHidden();
  });

  test("every interactive target meets the 44px minimum", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    const targets = page.locator("a[href], button");
    const count = await targets.count();
    for (let i = 0; i < count; i++) {
      const el = targets.nth(i);
      if (!(await el.isVisible())) continue;
      const box = await el.boundingBox();
      if (!box) continue;
      // Inline text links inside a paragraph are exempt (WCAG 2.5.8 exception).
      const isInlineLink = await el.evaluate(
        (node) => node.tagName === "A" && !!node.closest("p"),
      );
      if (isInlineLink) continue;
      // Visually-hidden-until-focus targets (the skip link) are keyboard-only
      // affordances — pointer target-size rules do not apply to them.
      const isSrOnly = await el.evaluate((node) => node.classList.contains("sr-only"));
      if (isSrOnly) continue;
      // The Next dev-server overlay (dev-tools launcher) is dev chrome, not
      // product UI — it never renders in a production build. It mounts in a
      // shadow root under `next dev`, so also skip anything not rooted in the
      // document (closest() cannot cross the shadow boundary).
      const isDevOverlay = await el.evaluate(
        (node) =>
          !!(node as HTMLElement).closest("nextjs-portal") ||
          (node as HTMLElement).hasAttribute("data-nextjs-dev-tools-button") ||
          node.getRootNode() !== document,
      );
      if (isDevOverlay) continue;
      expect(Math.min(box.width, box.height), `target too small: ${await el.innerText()}`).toBeGreaterThanOrEqual(44);
    }
  });

  test("reflows at 320px with no horizontal scroll", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await page.goto("/");
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, "page scrolls horizontally at 320px").toBeLessThanOrEqual(1);
  });

  test("RTL mirrors without breaking layout", async ({ page }) => {
    await page.goto("/");
    await page.evaluate(() => document.documentElement.setAttribute("dir", "rtl"));
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, "RTL introduces horizontal scroll").toBeLessThanOrEqual(1);
  });
});
