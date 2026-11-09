import { test, expect, type Browser } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import path from "node:path";
import { mintCookie, type Role } from "../../utils/session";
import { UI_LEARNER } from "../../utils/ui-login";
import { waitForSettledLearnerShell } from "../../utils/learner-shell";

/**
 * Aivo redesign W3 — the Homework Helper capture/intake journey.
 *
 * Evidence scope note (recorded in the implementation report): the
 * one-problem WORKSPACE opens over a real tutor-svc session, and tutor-svc
 * does not run in the self-contained e2e topology — the workspace's
 * behavior is pinned by its jsdom suites, and its browser evidence runs in
 * the service topology. What CAN be truthfully exercised here end to end:
 *
 *   • the capture-choice screen (real option grid over the shared
 *     presentation contract, subject chips, typed path);
 *   • the typed intake → REAL local subject detection → the subject-check
 *     card → the subject tutor's shell in homework mode;
 *   • axe WCAG A/AA on both the capture screen and the subject-check state;
 *   • goldens at the W3 reference widths (E2E_VISUAL=1-gated).
 */

const visual = process.env.E2E_VISUAL === "1";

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

async function learnerContext(browser: Browser, baseURL: string) {
  const context = await browser.newContext({ reducedMotion: "reduce" });
  const role: Role = "learner";
  const [name, value] = mintCookie(role, UI_LEARNER.id, UI_LEARNER.name).split("=");
  await context.addCookies([{ name, value, url: baseURL, httpOnly: true, sameSite: "Lax" as const }]);
  return context;
}

async function settleImages(page: import("@playwright/test").Page) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    const waits = Array.from(document.images).map((img) =>
      img.complete ? img.decode().catch(() => {}) : new Promise((done) => { img.onload = img.onerror = done; }),
    );
    const bgUrls = new Set<string>();
    for (const el of Array.from(document.querySelectorAll("*"))) {
      const bg = getComputedStyle(el).backgroundImage;
      for (const m of bg.matchAll(/url\("?([^")]+)"?\)/g)) bgUrls.add(m[1]);
    }
    for (const url of bgUrls) {
      waits.push(
        new Promise((done) => {
          const probe = new Image();
          probe.onload = probe.onerror = () => done(undefined);
          probe.src = url;
          if (probe.complete) done(undefined);
        }),
      );
    }
    await Promise.all(waits);
  });
}

test("capture screen: option grid renders with named, focusable controls", async ({ browser, baseURL }) => {
  const context = await learnerContext(browser, baseURL!);
  const page = await context.newPage();
  await page.goto("/learner/homework");
  await waitForSettledLearnerShell(page, UI_LEARNER.name);
  await page.getByRole("heading", { level: 2 }).first().waitFor({ timeout: 45_000 });
  // The real capture options — photo/gallery/PDF always; typed for liam's profile.
  await expect(page.getByRole("button", { name: /take a photo/i })).toBeVisible();
  await expect(page.getByRole("button", { name: /gallery/i })).toBeVisible();
  await expect(page.getByRole("button", { name: /pdf/i })).toBeVisible();
  // Subject chips are the real local intake.
  await expect(page.getByRole("button", { name: /math/i }).first()).toBeVisible();
  await context.close();
});

test("typed intake → real subject detection → homework mode hand-off", async ({ browser, baseURL }) => {
  const context = await learnerContext(browser, baseURL!);
  const page = await context.newPage();
  await page.goto("/learner/homework");
  await waitForSettledLearnerShell(page, UI_LEARNER.name);
  const input = page.getByRole("textbox").first();
  await input.waitFor({ timeout: 45_000 });
  await input.fill("Circle the bigger fraction: 1/3 or 1/4");
  await input.press("Enter");
  // REAL detection: the local intake routes fractions → Nova. The confirm
  // lives inside the detected card (role=status) — the composer's send
  // arrow shares the same accessible name, so scope into the card.
  const card = page.getByRole("status").filter({ hasText: /nova/i }).first();
  await card.waitFor({ timeout: 30_000 });
  const confirm = card.getByRole("button", { name: /looks right/i }).first();
  await confirm.click();
  // Dev-mode first compile of the stage route can be slow; wait on the URL
  // committing rather than the full load.
  await page.waitForURL(/\/learner\/stage\/nova\?mode=homework/, { timeout: 90_000, waitUntil: "commit" });
  await context.close();
});

test.describe("axe-core scan — homework capture", () => {
  for (const label of ["capture", "subject-check"] as const) {
    test(`${label} state has no serious/critical axe violations`, async ({ browser, baseURL }) => {
      const context = await learnerContext(browser, baseURL!);
      const page = await context.newPage();
      await page.goto("/learner/homework");
      await waitForSettledLearnerShell(page, UI_LEARNER.name);
      await page.getByRole("heading", { level: 2 }).first().waitFor({ timeout: 45_000 });
      if (label === "subject-check") {
        const input = page.getByRole("textbox").first();
        await input.fill("Circle the bigger fraction: 1/3 or 1/4");
        await input.press("Enter");
        await page.getByRole("button", { name: /looks right|start/i }).first().waitFor({ timeout: 30_000 });
      }
      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
        .analyze();
      const serious = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
      expect(serious.map((v) => `${v.id}: ${v.nodes.length} node(s) — ${v.help}`)).toEqual([]);
      await context.close();
    });
  }
});

test.describe("W3 capture goldens", () => {
  test.skip(!visual, "set E2E_VISUAL=1 where the goldens were produced");
  for (const vp of [
    { width: 1440, height: 900 },
    { width: 390, height: 844 },
  ]) {
    test(`capture choice @ ${vp.width}`, async ({ browser, baseURL }) => {
      const context = await browser.newContext({ viewport: vp, reducedMotion: "reduce" });
      const role: Role = "learner";
      const [name, value] = mintCookie(role, UI_LEARNER.id, UI_LEARNER.name).split("=");
      await context.addCookies([{ name, value, url: baseURL!, httpOnly: true, sameSite: "Lax" as const }]);
      const page = await context.newPage();
      await page.goto("/learner/homework");
      await waitForSettledLearnerShell(page, UI_LEARNER.name);
      await page.getByRole("heading", { level: 2 }).first().waitFor({ timeout: 45_000 });
      await settleImages(page);
      await page.waitForTimeout(400);
      await page.addStyleTag({ content: "nextjs-portal { display: none !important; }" });
      if (process.env.W3_CAPTURE_DIR) {
        await page.screenshot({
          path: path.join(process.env.W3_CAPTURE_DIR, `w3-capture-${vp.width}.png`),
          fullPage: true,
          mask: [page.locator("[data-visual-mask]"), page.locator("nextjs-portal")],
        });
      }
      await expect(page).toHaveScreenshot(`w3-capture-${vp.width}.png`, {
        fullPage: true,
        animations: "disabled",
        // nextjs-portal is the DEV overlay (issue pill) — never app UI.
        mask: [page.locator("[data-visual-mask]"), page.locator("nextjs-portal")],
        maxDiffPixelRatio: vp.width < 700 ? 0.005 : 0.003,
      });
      await context.close();
    });
  }
});
