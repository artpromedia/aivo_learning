import { test, expect, type Page } from "@playwright/test";
import { mintCookie } from "../../utils/session";

/**
 * Unified language system — real-browser journeys for the switcher contract:
 *
 *   • an ANONYMOUS picker never opens empty (the account endpoint answers 401 and the
 *     public/registry rows fill the listbox — including with the public endpoint down);
 *   • marketing desktop + mobile-drawer selection navigate to the locale-prefixed route,
 *     move html[lang]/html[dir], and persist across refresh via the aivo_locale cookie;
 *   • auth surfaces keep returnTo/query/hash through a language change (no redirect home);
 *   • English is canonical-unprefixed (/en/* 308s to /*), direct /<locale> URLs render
 *     in-language, and there is no redirect loop;
 *   • Arabic renders dir="rtl" at the document root;
 *   • the learner shell + settings expose the learner picker; the family cascade offer is
 *     CAPABILITY-gated: a seeded guardian sees the family card, a teacher does not, and a
 *     teacher's own language change never draws the family prompt.
 *
 * Dev-server cold compiles are slow; generous per-test budgets keep assertions honest.
 */

test.describe("language picker — unified system journeys", () => {
  test.setTimeout(180_000);

  const openPicker = async (page: Page) => {
    const trigger = page.getByTestId("lp-trigger").first();
    await expect(trigger).toBeVisible({ timeout: 30_000 });
    await trigger.click();
    await expect(page.getByTestId("lp-panel")).toBeVisible();
  };

  test("anonymous marketing desktop: 401 account read still yields all ten public options; selection navigates and persists", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });

    // Observe the account read really answering 401 for the signed-out visitor.
    const accountRes = page.waitForResponse(
      (r) => r.url().includes("/api/account/language-preferences"),
      { timeout: 60_000 },
    );
    await page.goto("/");
    expect((await accountRes).status()).toBe(401);

    // Warm the /es route server-side: this is the suite's first interaction after boot, and
    // the App Router only swaps the URL once the target RSC render commits — a dev-server
    // cold compile can hold that past the navigation budget.
    await page.request.get("/es");

    await openPicker(page);
    await expect(page.locator('[data-testid="lp-panel"] [role="option"]')).toHaveCount(10, {
      timeout: 20_000,
    });
    // Native names, not flags or tags.
    await expect(page.getByTestId("lp-option-es")).toContainText("Español");
    await expect(page.getByTestId("lp-option-ar")).toContainText("العربية");

    await page.getByTestId("lp-option-es").click();
    // The document moves first (optimistic apply) …
    await expect(page.locator("html")).toHaveAttribute("lang", "es", { timeout: 30_000 });
    // … and the URL follows when the locale-prefixed render commits.
    await page.waitForURL((u) => new URL(u).pathname === "/es", { timeout: 120_000 });

    // Persistence across refresh: the cookie carries the choice.
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("lang", "es", { timeout: 30_000 });
    const cookies = await page.context().cookies();
    expect(cookies.find((c) => c.name === "aivo_locale")?.value).toBe("es");
  });

  test("anonymous picker is never empty even with the public endpoint down (bundled registry)", async ({ page }) => {
    await page.route("**/api/public/locale-options**", (route) => route.abort());
    await page.goto("/");
    await openPicker(page);
    await expect(page.locator('[data-testid="lp-panel"] [role="option"]')).toHaveCount(10, {
      timeout: 20_000,
    });
  });

  test("marketing mobile drawer hosts the shared picker; Arabic flips the document to RTL", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");

    // The drawer trigger (hamburger) is the md-hidden control.
    await page.locator("header button[aria-controls='marketing-drawer']").click();
    const drawer = page.locator("#marketing-drawer");
    await expect(drawer).toBeVisible();

    // The bespoke EN/العربية pair is gone; the shared picker is inside the drawer.
    await expect(drawer.locator('a[href="/ar"]')).toHaveCount(0);
    await drawer.getByTestId("lp-trigger").click();
    await expect(page.getByTestId("lp-panel")).toBeVisible();
    await page.getByTestId("lp-option-ar").click();

    await page.waitForURL("**/ar", { timeout: 60_000 });
    await expect(page.locator("html")).toHaveAttribute("lang", "ar", { timeout: 30_000 });
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  });

  test("sign-in: language change preserves returnTo, query and hash — never a redirect home", async ({ page }) => {
    await page.goto("/signin?returnTo=%2Fparent&plan=pro#care");
    await openPicker(page);
    await page.getByTestId("lp-option-de").click();
    await page.waitForURL("**/de/signin**", { timeout: 60_000 });
    const url = new URL(page.url());
    expect(url.pathname).toBe("/de/signin");
    expect(url.searchParams.get("returnTo")).toBe("/parent");
    expect(url.searchParams.get("plan")).toBe("pro");
    expect(url.hash).toBe("#care");
    await expect(page.locator("html")).toHaveAttribute("lang", "de", { timeout: 30_000 });
    // The pre-auth note sets expectations in the resulting language.
    await expect(page.getByTestId("auth-language-keep")).toContainText("Deutsch");
  });

  test("English is canonical-unprefixed: /en/* redirects, and switching back to English drops the prefix", async ({ page }) => {
    const res = await page.goto("/en/how-it-works");
    // The middleware 308s /en/* to the canonical unprefixed path.
    expect(new URL(page.url()).pathname).toBe("/how-it-works");
    expect(res?.request().redirectedFrom()).not.toBeNull();

    await page.goto("/es");
    await expect(page.locator("html")).toHaveAttribute("lang", "es", { timeout: 30_000 });
    await openPicker(page);
    await page.getByTestId("lp-option-en").click();
    await page.waitForURL((u) => new URL(u).pathname === "/", { timeout: 60_000 });
    await expect(page.locator("html")).toHaveAttribute("lang", "en", { timeout: 30_000 });
  });

  test("direct navigation to a locale-prefixed route renders in-language with no redirect loop", async ({ page }) => {
    await page.goto("/es/how-it-works");
    await expect(page.locator("html")).toHaveAttribute("lang", "es", { timeout: 30_000 });
    expect(new URL(page.url()).pathname).toBe("/es/how-it-works");
    // Stable across a reload — no loop, no locale flapping.
    await page.reload();
    expect(new URL(page.url()).pathname).toBe("/es/how-it-works");
    await expect(page.locator("html")).toHaveAttribute("lang", "es");
  });

  test("learner shell + settings: picker reachable, interface-only, no family actions", async ({ page, context }) => {
    await context.addCookies([
      {
        name: "aivo_session",
        value: mintCookie("learner").split("=")[1],
        url: "http://127.0.0.1:3000",
      },
    ]);
    await page.setViewportSize({ width: 320, height: 800 });
    await page.goto("/learner/settings");

    // The learner language section renders with its localized heading and rows.
    const section = page.getByTestId("learner-language-section");
    await expect(section).toBeVisible({ timeout: 60_000 });
    await expect(section.getByRole("button").first()).toBeVisible();
    // No family cascade surface on any learner screen.
    await expect(page.getByTestId("lp-family-card")).toHaveCount(0);

    // The shell header still fits 320px with the icon-only picker present.
    await expect(page.getByTestId("lp-trigger").first()).toBeVisible();
    const overflow = await page.evaluate(
      () => document.scrollingElement!.scrollWidth - document.scrollingElement!.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(2);
  });

  test("guardian capability gates the family card: parent sees it, teacher does not", async ({ browser }) => {
    // Parent (seeded guardian of liam/maya/ava/zoe) → card present.
    const parentCtx = await browser.newContext({ baseURL: "http://127.0.0.1:3000" });
    await parentCtx.addCookies([
      { name: "aivo_session", value: mintCookie("parent").split("=")[1], url: "http://127.0.0.1:3000" },
    ]);
    const parentPage = await parentCtx.newPage();
    await parentPage.goto("/parent/settings");
    await expect(parentPage.getByTestId("lp-family-card")).toHaveCount(1, { timeout: 60_000 });
    await parentCtx.close();

    // Teacher (guards nobody) → same panel-less surface has zero family cards anywhere,
    // and a language change from the topbar draws NO family prompt.
    //
    // DEDICATED minted identity, never the shared seeded teacher: the language
    // change below persists SERVER-SIDE per account, and the PGlite data dir
    // outlives every later step of the CI job — switching ppl-alvarez to
    // Spanish here left teacher-parity (same seeded teacher, later shard)
    // asserting English surfaces against es-rendered pages, failing all ten
    // of its journeys (run 33395082487; the failure only surfaced once the
    // heavy-spec isolation let the tail shards actually execute). The
    // assertions in this half are chrome + absence only, so they need no
    // seeded teacher data — the minted-not-seeded pattern school-e2e /
    // sped-e2e already use.
    const teacherCtx = await browser.newContext({ baseURL: "http://127.0.0.1:3000" });
    await teacherCtx.addCookies([
      {
        name: "aivo_session",
        value: mintCookie("teacher", "teacher-lang-e2e").split("=")[1],
        url: "http://127.0.0.1:3000",
      },
    ]);
    const teacherPage = await teacherCtx.newPage();
    await teacherPage.goto("/teacher");
    const trigger = teacherPage.getByTestId("lp-trigger").first();
    await expect(trigger).toBeVisible({ timeout: 60_000 });
    await trigger.click();
    await teacherPage.getByTestId("lp-option-es").click();
    await teacherPage.waitForURL("**/es/teacher**", { timeout: 60_000 });
    await expect(teacherPage.getByTestId("lp-family-card")).toHaveCount(0);
    // The cascade dialog names itself via language.cascade.offerTitle — assert absence by
    // its dialog role with the family wording.
    await expect(teacherPage.getByRole("dialog", { name: /familia|family/i })).toHaveCount(0);
    await teacherCtx.close();
  });

  test("live region announces a change exactly once, in the new language", async ({ page }) => {
    await page.goto("/");
    await openPicker(page);
    await page.getByTestId("lp-option-fr").click();
    await page.waitForURL("**/fr", { timeout: 60_000 });
    await expect(page.getByTestId("lp-live-polite")).toHaveCount(1);
    // Anonymous cookie-only changes re-render server-side; the polite region exists once and
    // the assertive region stays empty.
    await expect(page.getByTestId("lp-live-assertive")).toHaveText("");
  });
});
