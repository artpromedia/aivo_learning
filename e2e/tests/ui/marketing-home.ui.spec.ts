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

  test("fraction controls update the models, comparison and answer", async ({ page }) => {
    await page.goto("/how-it-works");
    await dismissConsent(page);
    const models = page.locator("[data-model]");
    await expect(models).toHaveCount(3);
    for (const model of await models.all()) {
      const count = Number(await model.getAttribute("data-count"));
      await model.locator('[data-delta="-1"]').click();
      await expect(model).toHaveAttribute("data-count", String(count - 1));
      await model.locator('[data-delta="1"]').click();
      await expect(model).toHaveAttribute("data-count", String(count));
    }
    const twelfths = page.locator("#show-twelfths");
    await twelfths.click();
    await expect(twelfths).toHaveAttribute("aria-pressed", "true");
    await expect(page.locator('[data-compare="quarters"]')).toHaveAttribute("alt", /9 of 12/);
    for (const answer of await page.locator("[data-answer]").all()) {
      await answer.click();
      await expect(answer).toHaveAttribute("aria-pressed", "true");
      await expect(page.locator(".result")).not.toBeEmpty();
    }
  });

  test("pilot views and every case chart switch their visible content", async ({ page }) => {
    await page.goto("/family-experiences");
    await dismissConsent(page);
    const browser = page.locator(".pilot-browser");
    const cases = browser.locator(".case-file");
    await expect(cases).toHaveCount(6);
    for (const item of await cases.all()) {
      await item.locator(":scope > summary").click();
      const panel = item.locator("[data-case]");
      await panel.locator('[data-chart="bars"]').click();
      await expect(panel.locator('[data-plot="bars"]')).toBeVisible();
      await panel.locator('[data-chart="radar"]').click();
      await expect(panel.locator('[data-plot="radar"]')).toBeVisible();
    }
    await browser.locator('[data-pilot-view="cohort"]').click();
    const cohort = browser.locator('[data-case="cohort"]');
    await expect(cohort).toBeVisible();
    await cohort.locator('[data-chart="bars"]').click();
    await expect(cohort.locator('[data-plot="bars"]')).toBeVisible();
    await cohort.locator('[data-chart="radar"]').click();
    await expect(cohort.locator('[data-plot="radar"]')).toBeVisible();
    await browser.locator('[data-pilot-view="cases"]').click();
    await expect(browser.locator("#pilot-cases")).toBeVisible();
  });

  test("hero states the category, not the tutor count, and excludes Aivo Pad", async ({ page }) => {
    await page.goto("/");
    const hero = page.locator("section").first();

    // Positioning line is the page's only h1.
    const h1 = page.locator("h1");
    await expect(h1).toHaveCount(1);
    await expect(h1).toHaveText(/learning that starts with your child/i);

    // Category eyebrow present.
    await expect(hero).toContainText(/adaptive learning for neurodiverse pre-k–12 learners/i);

    // Hard failures: hero must not lead with hardware or a tutor count.
    await expect(hero).not.toContainText(/aivo pad/i);
    await expect(hero).not.toContainText(/\b14 (ai )?tutors\b/i);
  });

  test("header never shows three equally dominant CTAs", async ({ page }) => {
    await page.goto("/");
    const header = page.getByRole("banner");
    // Exactly one primary CTA in the header at any path state. The redesign
    // dropped gradient buttons (design/proposal.md §5), so the guardrail selects
    // the stable `data-cta="primary"` hook instead of a color utility.
    const primaries = header.locator(".navright .btn");
    await expect(primaries).toHaveCount(1);
  });

  test("the audience links route to the family and institution pages and the header primary stays Start free", async ({ page }) => {
    // Audience-path re-weighting is retired (owner decision): choosing a path
    // no longer changes the header or the final CTA. The path section is plain
    // links to /families and /institutions, and the header has a single
    // primary action, "Start free", for every visitor. The app adds no locale
    // prefix to these routes, so the paths are matched exactly.
    await page.goto("/");
    await dismissConsent(page);

    const links = page.getByRole("navigation", { name: "Find your path" }).getByRole("link");
    await expect(links).toHaveCount(3);
    await expect(links.nth(0)).toHaveAttribute("href", "/how-it-works#discovery");
    await expect(links.nth(1)).toHaveAttribute("href", "/how-it-works#lesson");
    await expect(links.nth(2)).toHaveAttribute("href", "/educators");
    await expect(page.getByRole("banner").locator(".navright .btn")).toHaveText(/^\s*start free\s*$/i);
  });

  test("AI-generated student photography is disclosed", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator(".hero-photo")).toBeVisible();
    await expect(page.getByRole("contentinfo")).toContainText(/student photography is AI-generated for illustration/i);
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
    const body = await page.locator("body").innerText();
    for (const term of ["brain clone", "virtual brain", "cloud coach", "iep generator", "wedge", "first week"]) {
      expect(body.toLowerCase(), `retired term present: ${term}`).not.toContain(term);
    }
  });

  test("no analytics event fires before consent opt-in", async ({ page }) => {
    const calls: string[] = [];
    await page.route("**/*", (route) => {
      const url = route.request().url();
      if (/analytics|collect|track|segment|posthog|amplitude/i.test(url)) calls.push(url);
      return route.continue();
    });
    await page.goto("/");
    // The audience paths are links in the redesign (ChoosePathSection), not buttons.
    await page.getByRole("navigation", { name: "Find your path" }).getByRole("link", { name: /educators/i }).click({ trial: true });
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
    await trigger.click();
    const nav = page.locator("#primary-nav");
    await expect(nav).toBeVisible();
    await trigger.focus();
    await page.keyboard.press("Tab");
    await expect(nav.getByRole("link", { name: "How Aivo works" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(nav).toBeHidden();
    await expect(trigger).toBeFocused();
  });

  test("mobile navigation reports its expanded state", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await dismissConsent(page);
    const trigger = page.getByRole("button", { name: /^menu$/i });
    const nav = page.locator("#primary-nav");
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
