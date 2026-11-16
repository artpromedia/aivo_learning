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
  test("hero states the category, not the tutor count, and excludes Aivo Pad", async ({ page }) => {
    await page.goto("/");
    const hero = page.locator("section").first();

    // Positioning line is the page's only h1.
    const h1 = page.locator("h1");
    await expect(h1).toHaveCount(1);
    await expect(h1).toHaveText(/every learner understood/i);

    // Category eyebrow present.
    await expect(hero).toContainText(/sensory-aware adaptive learning and learner support/i);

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
    const primaries = header.locator('[data-cta="primary"]');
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

    const links = page.getByTestId("home-band-audience").getByRole("link");
    await expect(links).toHaveCount(2);

    const expected = ["/families", "/institutions"];
    for (const [i, path] of expected.entries()) {
      await links.nth(i).click();
      await page.waitForURL((url) => url.pathname === path);
      expect(new URL(page.url()).pathname).toBe(path);
      await page.goBack();
      await page.waitForURL((url) => url.pathname === "/");

      const primaries = page.getByRole("banner").locator('[data-cta="primary"]');
      await expect(primaries).toHaveCount(1);
      await expect(primaries).toHaveText(/^\s*start free\s*$/i);
    }
  });

  test("every synthetic example carries its label", async ({ page }) => {
    await page.goto("/");
    // Any card showing fabricated learner data must be badged. The six-section
    // redesign (design/proposal.md §4) renders one synthetic card, the hero
    // proof card; the labeled-example band is no longer mounted. Rather than
    // pin a magic number, assert that EVERY synthetic card is labelled.
    //
    // A synthetic card is a product-frame card (`border` + `rounded-*`) that
    // either carries a badge or shows a learner avatar (fictional learner data:
    // marketing pages never show a real learner). It is labelled when the card
    // itself contains the badge. Anchored to the badge LABEL: a bare
    // /synthetic/i also matches prose (the hero caption says "a synthetic
    // learner"), which would let a removed badge pass.
    const badges = page.getByText(/^synthetic example$/i);
    expect(await badges.count()).toBeGreaterThanOrEqual(1);
    const { examples, labelled } = await page.evaluate(() => {
      const CARD = '[class~="border"][class*="rounded-"]';
      const isBadge = (el: Element) => /^synthetic example$/i.test(el.textContent?.trim() ?? "");
      const cards = new Set<Element>();
      for (const span of document.querySelectorAll("span")) {
        // parentElement: the badge chip is itself bordered and rounded.
        const card = isBadge(span) ? span.parentElement?.closest(CARD) : null;
        if (card) cards.add(card);
      }
      for (const img of document.querySelectorAll("img")) {
        const src = decodeURIComponent(img.currentSrc || img.getAttribute("src") || "");
        const card = /\/assets\/avatar-/.test(src) ? img.closest(CARD) : null;
        if (card) cards.add(card);
      }
      const isLabelled = (card: Element) => [...card.querySelectorAll("span")].some(isBadge);
      return { examples: cards.size, labelled: [...cards].filter(isLabelled).length };
    });
    expect(examples, "no synthetic example found on the homepage").toBeGreaterThanOrEqual(1);
    expect(labelled, "a synthetic example is missing its label").toBe(examples);
  });

  test("no assurance renders as complete while flags sit at defaults", async ({ page }) => {
    await page.goto("/");
    const trust = page.getByRole("heading", { name: /trust commitments/i }).locator("..");
    await expect(trust).toContainText(/in progress/i);
    await expect(trust).toContainText(/planned/i);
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
    await page.getByRole("link", { name: /schools & institutions|schools and institutions/i }).first().click({ trial: true });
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

  test("mobile drawer traps focus, closes on Escape, and restores focus", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await dismissConsent(page);

    const trigger = page.getByRole("button", { name: /open menu/i });
    await trigger.click();

    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();

    // Focus starts inside and stays inside across a full cycle.
    for (let i = 0; i < 40; i++) {
      await page.keyboard.press("Tab");
      const insideDialog = await dialog.evaluate(
        (el, ) => el.contains(document.activeElement),
      );
      expect(insideDialog, `focus escaped the drawer after ${i + 1} tabs`).toBe(true);
    }

    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
    await expect(trigger).toBeFocused();
  });

  test("body scroll is locked while the drawer is open", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await dismissConsent(page);
    // On a cold dev server a click can land before React hydrates the
    // trigger, and then the drawer never opens (run 40362632791 saw body
    // overflow stay "visible" for 15 s on both attempts). Open it the way the
    // focus-trap test does, retrying the click until the dialog is really
    // open; the scroll-lock assertion itself is unchanged.
    const dialog = page.getByRole("dialog");
    await expect(async () => {
      if (!(await dialog.isVisible())) await page.getByRole("button", { name: /open menu/i }).click();
      await expect(dialog).toBeVisible({ timeout: 2_000 });
    }).toPass({ timeout: 30_000 });
    await expect(page.locator("body")).toHaveCSS("overflow", "hidden");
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
