import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

/**
 * Landing pricing + app-download experience — real-browser guardrails.
 *
 * Each test asserts a rule from docs/design/landing-pricing-and-app-download.md
 * that a well-meaning future edit could break silently:
 *   • the homepage price teaser shows the paid figure per learner, never a
 *     presumptive badge, and links to /pricing;
 *   • /pricing and /families/pricing render the SAME family experience with
 *     plan-intent CTAs, no annual control unless served, and no sibling card;
 *   • numeric savings appear only when the served policy grants them, and
 *     both routes agree;
 *   • store actions render on the homepage band, footer, mobile drawer and
 *     sign-in page exactly for the stores configured in the environment the
 *     server under test runs with (Playwright's webServer inherits
 *     process.env, so the spec and the server see the same values), and never
 *     on /signout; a click emits one privacy-safe analytics event;
 *   • axe, keyboard focus, 200% zoom, RTL and reduced motion hold on the
 *     family pricing and sign-in surfaces.
 */

const VIEWPORTS = [
  { name: "desktop-1440", width: 1440, height: 900 },
  { name: "mobile-390", width: 390, height: 844 },
] as const;

const APPLE_ENV = process.env.AIVO_APP_STORE_URL?.trim() || "";
const GOOGLE_ENV = process.env.AIVO_PLAY_STORE_URL?.trim() || "";
const CONFIGURED: Array<{ store: "apple" | "google"; url: string }> = [
  ...(APPLE_ENV ? [{ store: "apple" as const, url: APPLE_ENV }] : []),
  ...(GOOGLE_ENV ? [{ store: "google" as const, url: GOOGLE_ENV }] : []),
];

async function dismissConsent(page: Page) {
  const banner = page.getByRole("complementary", { name: /cookie/i });
  if (await banner.isVisible().catch(() => false)) {
    await banner.getByRole("button", { name: /essential only/i }).click();
  }
}

async function planCtaHrefs(page: Page): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  for (const id of ["free", "pro", "premium"]) {
    const a = page.getByTestId(`plan-cta-${id}`);
    if (await a.count()) out[id] = (await a.getAttribute("href")) ?? "";
  }
  return out;
}

// The three-column families summary (`home-family-summary`) was replaced by a
// single price-teaser band (design/proposal.md §4 "Price teaser";
// audit/findings.md F20). Its CTAs, the "one plan per learner" lead and the
// compact savings ladder are gone with it; the guardrails that still apply are
// asserted against the teaser.
test.describe("homepage pricing link", () => {
  test("links to current family pricing without static figures or an estimator", async ({ page }) => {
    await page.goto("/");
    await dismissConsent(page);
    const teaser = page.locator(".bandend");
    await expect(teaser).toBeVisible();
    if (/\$\d/.test(await teaser.innerText())) {
      // Served catalog: the paid figure is per learner, never per household.
      await expect(teaser).toContainText(/\$\d[\d.,]*\/learner\/mo/i);
    } else {
      // Degraded catalog: no figures at all, only the route to pricing.
      await expect(teaser).not.toContainText(/\$\d/);
    }
    await expect(teaser).not.toContainText(/most families choose|family plan\b|sibling/i);

    const seePricing = teaser.getByRole("link", { name: /compare family plans/i });
    await expect(seePricing).toHaveAttribute("href", "/pricing");

    // The full interactive estimator never lives on the homepage.
    await expect(page.getByTestId("household-estimator")).toHaveCount(0);
  });
});

test.describe("family pricing — shared experience on both routes", () => {
  for (const path of ["/families/pricing", "/pricing"] as const) {
    test(`${path} renders the shared family experience with plan-intent CTAs`, async ({ page }) => {
      await page.goto(path);
      await dismissConsent(page);
      const degraded = page.getByTestId("family-pricing-degraded");
      if (await degraded.count()) {
        // Deliberate degraded state: copy + safe CTAs, no figures anywhere.
        await expect(degraded).toContainText(/temporarily unavailable/i);
        await expect(degraded.getByRole("link", { name: /ask us about plans/i })).toHaveAttribute("href", "/contact");
        await expect(degraded).not.toContainText(/\$\d/);
        return;
      }
      const exp = page.getByTestId("family-pricing");
      await expect(exp).toBeVisible();
      await expect(page.getByTestId("family-plan-cards")).toHaveCount(1);
      const hrefs = await planCtaHrefs(page);
      expect(Object.keys(hrefs).sort()).toEqual(["free", "premium", "pro"]);
      for (const [id, href] of Object.entries(hrefs)) expect(href).toMatch(new RegExp(`/signup\\?plan=${id}$`));
      await expect(exp).toContainText(/every plan covers exactly one learner/i);
      await expect(exp).not.toContainText(/most popular|most chosen|family plan\b|sibling/i);
      // Annual control exists only when annual checkout is served; the default is off.
      if (await page.getByRole("group", { name: /billing interval/i }).count()) {
        await expect(page.getByRole("group", { name: /billing interval/i }).first().getByRole("button", { pressed: true })).toHaveCount(1);
      } else {
        await expect(exp).toContainText(/annual pricing appears when annual checkout is available/i);
      }
      // The savings ladder, estimator and examples come and go together.
      const ladder = await page.getByTestId("household-savings").count();
      expect(await page.getByTestId("household-estimator").count()).toBe(ladder);
      expect(await page.getByTestId("mixed-plan-examples").count()).toBe(ladder);
      if (ladder) {
        await expect(page.getByRole("status")).toContainText(/\$\d/);
        await expect(exp).toContainText(/list price — household savings apply automatically/i);
      } else {
        await expect(exp).not.toContainText(/save \d+%/);
      }
    });
  }

  test("/pricing and /families/pricing agree on every commercial fact", async ({ page }) => {
    await page.goto("/families/pricing");
    const a = { hrefs: await planCtaHrefs(page), ladder: await page.getByTestId("household-savings").count(), focus: await page.getByTestId("focus-addon").count(), prices: await page.getByTestId("family-plan-cards").innerText().catch(() => "") };
    await page.goto("/pricing");
    const b = { hrefs: await planCtaHrefs(page), ladder: await page.getByTestId("household-savings").count(), focus: await page.getByTestId("focus-addon").count(), prices: await page.getByTestId("family-plan-cards").innerText().catch(() => "") };
    expect(b.hrefs).toEqual(a.hrefs);
    expect(b.ladder).toBe(a.ladder);
    expect(b.focus).toBe(a.focus);
    expect(b.prices).toBe(a.prices);
    // The approved navigation routes schools to their separate contact path.
    await page.goto("/pricing?for=schools");
    await expect(page.getByRole("link", { name: /discuss a school pilot/i }).last()).toHaveAttribute("href", "/institutions/discovery");
    await expect(page.locator("main")).not.toContainText(/\$\d/);
  });

  test("plan CTAs are keyboard reachable with a visible focus ring", async ({ page }) => {
    await page.goto("/families/pricing");
    await dismissConsent(page);
    const target = page.getByTestId("plan-cta-pro");
    test.skip((await target.count()) === 0, "degraded state — no plan CTA rendered");
    await target.scrollIntoViewIfNeeded();
    // Walk Tab from the first plan card until the Pro CTA owns focus (bounded).
    await page.getByTestId("family-plan-cards").locator("a").first().focus();
    let focused = false;
    for (let i = 0; i < 40 && !focused; i++) {
      focused = await target.evaluate((el) => el === document.activeElement);
      if (!focused) await page.keyboard.press("Tab");
    }
    expect(focused).toBe(true);
    const ring = await target.evaluate((el) => {
      const s = getComputedStyle(el);
      return { outline: s.outlineStyle, shadow: s.boxShadow };
    });
    expect(ring.outline !== "none" || (ring.shadow && ring.shadow !== "none")).toBe(true);
  });

  test("200% zoom (640px) and RTL reflow without horizontal scroll", async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 640, height: 800 } });
    const page = await ctx.newPage();
    await page.goto("/families/pricing");
    await dismissConsent(page);
    const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(await overflow()).toBeLessThanOrEqual(1);
    await page.evaluate(() => document.documentElement.setAttribute("dir", "rtl"));
    expect(await overflow()).toBeLessThanOrEqual(1);
    await ctx.close();
  });

  test("the approved pricing page reflows at 320px", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await page.goto("/pricing");
    await expect(page.getByTestId("family-plan-cards").or(page.getByTestId("family-pricing-degraded"))).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
  });

  test.describe("reduced motion", () => {
    test.use({ contextOptions: { reducedMotion: "reduce" } });
    test("family pricing renders fully with animations disabled", async ({ page }) => {
      await page.goto("/families/pricing");
      await expect(page.getByTestId("family-plan-cards").or(page.getByTestId("family-pricing-degraded"))).toBeVisible();
      const longest = await page.evaluate(() =>
        Math.max(0, ...document.getAnimations().map((a) => Number(a.effect?.getComputedTiming().duration ?? 0))),
      );
      expect(longest).toBeLessThanOrEqual(1);
    });
  });

  for (const vp of VIEWPORTS) {
    test(`axe clean on /families/pricing at ${vp.name}`, async ({ browser }) => {
      const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
      const page = await ctx.newPage();
      await page.goto("/families/pricing");
      await dismissConsent(page);
      const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
      expect(results.violations).toEqual([]);
      await ctx.close();
    });
  }
});

test.describe("store actions (App Store / Google Play)", () => {
  const stores = CONFIGURED.map((c) => c.store).sort();

  test(`homepage band + footer expose exactly the configured stores (${stores.join(",") || "none"})`, async ({ page }) => {
    await page.goto("/");
    await dismissConsent(page);
    const band = page.getByTestId("app-download-section");
    const footer = page.getByTestId("footer-app-links");
    if (CONFIGURED.length === 0) {
      await expect(band).toHaveCount(0);
      await expect(footer).toHaveCount(0);
      await expect(page.locator("[data-app-download-surface]")).toHaveCount(0);
      return;
    }
    for (const scope of [band, footer]) {
      await expect(scope).toHaveCount(1);
      const anchors = scope.locator("a[data-store]");
      expect((await anchors.evaluateAll((els) => els.map((e) => e.getAttribute("data-store")))).sort()).toEqual(stores);
      for (const c of CONFIGURED) {
        const a = scope.locator(`a[data-store="${c.store}"]`);
        await expect(a).toHaveAttribute("href", c.url.replace(/#.*$/, ""));
        await expect(a).toHaveAttribute("target", "_blank");
        await expect(a).toHaveAttribute("rel", /noopener/);
        await expect(a).toHaveAttribute("aria-label", c.store === "apple" ? /app store/i : /google play/i);
      }
    }
  });

  test("mobile drawer carries the Get the app group only when a store is configured", async ({ browser }) => {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await ctx.newPage();
    await page.goto("/");
    await dismissConsent(page);
    // The trigger is server-rendered before React attaches its handler; a click that
    // lands pre-hydration is silently dropped, so open-and-verify is retried as a unit.
    const panel = page.locator("#primary-nav");
    await expect(async () => {
      await page.getByRole("button", { name: /menu/i }).first().click();
      await expect(panel).toBeVisible({ timeout: 2_000 });
    }).toPass({ timeout: 30_000 });
    const group = page.getByTestId("drawer-app-links");
    if (CONFIGURED.length === 0) {
      await expect(group).toHaveCount(0);
    } else {
      await expect(group).toBeVisible();
      expect(await group.locator("a[data-store]").count()).toBe(CONFIGURED.length);
      for (const a of await group.locator("a").all()) {
        const box = await a.boundingBox();
        expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
      }
    }
    await ctx.close();
  });

  test("sign-in shows the same stores; sign-out never does; the auth layout stays stable", async ({ page }) => {
    await page.goto("/signin");
    const prompt = page.getByTestId("auth-app-prompt");
    if (CONFIGURED.length === 0) {
      await expect(prompt).toHaveCount(0);
    } else {
      await expect(prompt).toBeVisible();
      await expect(prompt).toContainText(/prefer the aivo app\?/i);
      expect(await prompt.locator("a[data-store]").count()).toBe(CONFIGURED.length);
      // The prompt sits BELOW the card, never above it.
      const cardBottom = await page.locator("form, [class*='shadow-auth']").first().evaluate((el) => el.getBoundingClientRect().bottom);
      const promptTop = await prompt.evaluate((el) => el.getBoundingClientRect().top);
      expect(promptTop).toBeGreaterThanOrEqual(cardBottom - 1);
    }
    await expect(page.getByTestId("auth-language-control")).toBeVisible();
    // Sign-out replaces its document once cleanup finishes. Observe that document
    // through pagehide so a fast redirect cannot turn this into a check of /signin.
    const signoutProbeKey = "e2e:signout-app-prompt";
    await page.addInitScript(({ origin, key }) => {
      if (location.origin !== origin || location.pathname !== "/signout") return;
      const selector = '[data-testid="auth-app-prompt"]';
      let seen = false;
      const inspect = (records: MutationRecord[]) => {
        for (const record of records) {
          for (const node of record.addedNodes) {
            if (node instanceof Element && (node.matches(selector) || node.querySelector(selector))) seen = true;
          }
        }
      };
      const observer = new MutationObserver(inspect);
      observer.observe(document, { childList: true, subtree: true });
      window.addEventListener("pagehide", () => {
        inspect(observer.takeRecords());
        observer.disconnect();
        sessionStorage.setItem(key, seen || document.querySelector(selector) ? "shown" : "absent");
      }, { once: true });
    }, { origin: new URL(page.url()).origin, key: signoutProbeKey });
    await page.goto("/signout", { waitUntil: "commit" });
    await page.waitForURL(/\/signin(?:[/?#]|$)/);
    expect(await page.evaluate((key) => sessionStorage.getItem(key), signoutProbeKey)).toBe("absent");
    await expect(prompt).toHaveCount(CONFIGURED.length === 0 ? 0 : 1);
    await page.goto("/verify-email");
    await expect(page.getByTestId("auth-language-control")).toBeVisible();
    await expect(page.getByTestId("auth-app-prompt")).toHaveCount(0);
  });

  test("a store click emits exactly one privacy-safe analytics event and never a dead click", async ({ page }) => {
    test.skip(CONFIGURED.length === 0, "no store configured in this environment");
    await page.addInitScript(() => {
      (window as unknown as { __events: unknown[] }).__events = [];
      (window as unknown as { aivoAnalytics: { track: (p: unknown) => void } }).aivoAnalytics = {
        track: (p) => (window as unknown as { __events: unknown[] }).__events.push(p),
      };
      try {
        window.localStorage.setItem("aivo.marketing.consent", "analytics");
      } catch {
        /* storage blocked */
      }
    });
    await page.goto("/");
    const a = page.getByTestId("app-download-section").locator("a[data-store]").first();
    const store = await a.getAttribute("data-store");
    // Cancel the navigation at the document level so the click stays on this page.
    await page.evaluate(() => document.addEventListener("click", (e) => e.preventDefault(), true));
    await a.click();
    const events = await page.evaluate(() => (window as unknown as { __events: Record<string, unknown>[] }).__events);
    const clicks = events.filter((e) => e.name === "app_download_click");
    expect(clicks).toHaveLength(1);
    expect(clicks[0]).toMatchObject({ store, surface: "homepage_final_cta" });
    expect(typeof clicks[0].locale).toBe("string");
    expect(Object.keys(clicks[0]).filter((k) => !["name", "store", "surface", "locale", "ts", "campaign", "partner"].includes(k))).toEqual([]);
    expect(JSON.stringify(clicks[0])).not.toMatch(/https?:|token|returnTo|@/);
  });

  for (const vp of VIEWPORTS) {
    test(`axe clean on /signin (whole page, app prompt included) at ${vp.name}`, async ({ browser }) => {
      const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
      const page = await ctx.newPage();
      await page.goto("/signin");
      await expect(page.getByTestId("auth-app-prompt")).toHaveCount(CONFIGURED.length === 0 ? 0 : 1);
      const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
      expect(results.violations).toEqual([]);
      await ctx.close();
    });
  }
});
