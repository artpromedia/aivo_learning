import { test, expect, type BrowserContext } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { mintSchoolCookie } from "../../utils/session";

/**
 * School learner directory + shell scope (admin-estate pass, WS6 lane).
 *
 * Runs against apps/web with NO backing services — which is exactly the
 * point: every state these screens can be in must be explicit and honest.
 * With identity-svc unreachable the directory renders its dependency-
 * unavailable state (never an empty roster), the scope bar states scope
 * without offering a switcher it cannot honour, and the jump palette is
 * reachable at every breakpoint with its focus trap working.
 *
 * The session carries the CANONICAL school-scope shape: tenantId and
 * schoolId are DIFFERENT ids (school-scope canonicalization) with the
 * campus in the durable availableSchoolIds set.
 */

const TENANT = "aaaa1111-2222-4333-8444-0000000000aa";
const CAMPUS = "bbbb1111-2222-4333-8444-0000000000bb";

async function signInSchoolAdmin(context: BrowserContext, baseURL: string): Promise<void> {
  const [name, value] = mintSchoolCookie("school_admin", {
    tenantId: TENANT,
    schoolId: CAMPUS,
    availableSchoolIds: [CAMPUS],
  }).split("=");
  await context.addCookies([
    { name, value, url: baseURL, httpOnly: true, sameSite: "Lax" as const },
  ]);
}

test.describe("school learner directory — honest states without services", () => {
  test("the route exists and a failed read is unavailable, never an empty roster", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await signInSchoolAdmin(context, baseURL!);
    const page = await context.newPage();
    await page.goto("/admin/school/learners");

    // The route answers (the palette linked here while it 404-ed).
    await expect(page.getByRole("heading", { name: "Learners" })).toBeVisible();

    // The scope bar is shell furniture above the console.
    await expect(page.getByRole("region", { name: "Scope" })).toBeVisible();

    // identity-svc is unreachable: the directory says WHICH dependency did
    // not answer and offers a retry — the defect this replaces rendered an
    // empty list.
    const unavailable = page.locator('[data-state-id="data.unavailable"]');
    await expect(unavailable.first()).toBeVisible();
    await expect(page.locator('[data-dependency="identity-svc /api/school/learners"]')).toBeVisible();
    await expect(page.getByRole("button", { name: "Retry" })).toBeVisible();
    // No fabricated emptiness.
    await expect(page.locator('[data-state-id^="empty"]')).toHaveCount(0);

    await context.close();
  });

  test("query state lives in the URL and survives navigation", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await signInSchoolAdmin(context, baseURL!);
    const page = await context.newPage();
    await page.goto("/admin/school/learners");

    // Wait for hydration before typing. The search box is a React-controlled
    // input: a value typed before React attaches its handlers never reaches
    // state, and the next re-render resets the box to the (empty) state value,
    // so Search then pushes `?school=` with no `q=` — E2E run 34707282874
    // failed exactly that way, twice, on a slow dev-server compile. The
    // directory names its failed dependency only from the read it performs in
    // an effect, so this text exists only once hydration has happened. (A bare
    // data.unavailable marker is NOT a barrier: the scope bar in the layout
    // server-renders one of its own before the directory.)
    await expect(page.locator('[data-dependency="identity-svc /api/school/learners"]')).toBeVisible();

    await page.getByLabel("Search learners").fill("Imani");
    await page.getByRole("button", { name: "Search", exact: true }).click();
    await expect(page).toHaveURL(/q=Imani/);

    // A view chip is a named query in the URL — a shareable link.
    await page.getByRole("button", { name: "Needs baseline" }).click();
    await expect(page).toHaveURL(/view=needsBaseline/);

    await context.close();
  });

  test("phone (390px): the palette trigger is visible and the core screen has no horizontal scroll", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await signInSchoolAdmin(context, baseURL!);
    const page = await context.newPage();
    await page.goto("/admin/school/learners");

    // The 44×44 icon trigger replaced `hidden … sm:inline-flex` — phones
    // must be able to open command search at all.
    const trigger = page.getByRole("button", { name: "Jump to…" });
    await expect(trigger).toBeVisible();
    const box = await trigger.boundingBox();
    expect(box, "trigger has a box").toBeTruthy();
    expect(box!.width, "≥44px wide").toBeGreaterThanOrEqual(44);
    expect(box!.height, "≥44px tall").toBeGreaterThanOrEqual(44);

    // No horizontal scrolling for the core screen.
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, "no horizontal overflow").toBeLessThanOrEqual(0);

    await context.close();
  });

  test("the palette opens, traps focus, and Escape restores it to the trigger", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await signInSchoolAdmin(context, baseURL!);
    const page = await context.newPage();
    await page.goto("/admin/school/learners");

    const trigger = page.getByRole("button", { name: "Jump to…" });
    await trigger.click();
    const dialog = page.getByRole("dialog", { name: "Jump to a page" });
    await expect(dialog).toBeVisible();

    // Tab is trapped: cycling keeps focus INSIDE the dialog.
    for (let i = 0; i < 12; i += 1) {
      await page.keyboard.press("Tab");
      const inside = await dialog.evaluate((el) => el.contains(document.activeElement));
      expect(inside, `Tab press ${i + 1} stays trapped`).toBe(true);
    }

    // Escape closes and returns focus to the opener.
    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
    await expect(trigger).toBeFocused();

    await context.close();
  });

  test("learner deep links resolve to the detail route (not-found only when the record is)", async ({ browser, baseURL }) => {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await signInSchoolAdmin(context, baseURL!);
    const page = await context.newPage();
    // With identity-svc unreachable the detail read fails — the page must
    // render the honest unavailable state (transport reason code + support
    // reference), never a 404 and never a crash. Whether a Retry appears
    // depends on the failure class (service_url_unset is rightly
    // non-retryable), so the assertions pin the honesty, not the class.
    await page.goto(`/admin/school/learners/some-learner-id?school=${CAMPUS}`);
    await expect(page.locator('[data-state-id="data.unavailable"]:has([data-support-reference^="AIVO-"])')).toBeVisible();
    await expect(page.locator('[data-support-reference^="AIVO-"]')).toBeVisible();
    await context.close();
  });

  for (const [label, width, height] of [
    ["desktop 1440px", 1440, 900],
    ["phone 390px", 390, 844],
  ] as const) {
    test(`axe WCAG 2.2 AA: the learner directory has no serious violations (${label})`, async ({ browser, baseURL }) => {
      const context = await browser.newContext({ viewport: { width, height } });
      await signInSchoolAdmin(context, baseURL!);
      const page = await context.newPage();
      await page.goto("/admin/school/learners");
      await expect(page.getByRole("heading", { name: "Learners" })).toBeVisible();

      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
        .analyze();
      const serious = results.violations.filter(
        (v) => v.impact === "serious" || v.impact === "critical",
      );
      expect(
        serious.map((v) => `${v.id}: ${v.nodes.length} node(s) — ${v.help}`),
        "no serious or critical WCAG violations",
      ).toEqual([]);
      await context.close();
    });
  }
});
