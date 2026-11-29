import { test, expect, type Browser, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import path from "node:path";
import { mintCookie, type Role } from "../../utils/session";
import { UI_LEARNER } from "../../utils/ui-login";
import { waitForSettledLearnerShell } from "../../utils/learner-shell";

/**
 * Aivo redesign W3 — the Homework Helper capture/intake journey.
 *
 * The self-contained web lane exercises capture and draft recovery when
 * tutor-svc is absent, plus the local subject-chip intake and hand-off.
 * The real typed upload and workspace are covered in the service topology
 * by e2e/homework-helper/typed-entry-guided.spec.ts.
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

async function openMathSubjectCheck(page: Page) {
  await page.getByRole("button", { name: "Math", exact: true }).click();
  const confirm = page
    .getByRole("status")
    .filter({ hasText: /\bNova\b/i })
    .getByRole("button", { name: /looks right/i });
  await expect(confirm).toBeVisible({ timeout: 30_000 });
  return confirm;
}

async function settleImages(page: Page) {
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

test("capture without tutor service keeps PDF and offers to retry the typed draft", async ({ browser, baseURL }) => {
  const context = await learnerContext(browser, baseURL!);
  const page = await context.newPage();
  await page.goto("/learner/homework");
  await waitForSettledLearnerShell(page, UI_LEARNER.name);
  await expect(page.getByTestId("hw-photo-unavailable")).toContainText("Photo reading is off right now");
  const options = page.getByRole("group", { name: "Ways to add your homework" });
  await expect(options.getByRole("button", { name: /take a photo|gallery/i })).toHaveCount(0);
  const pdf = options.getByRole("button", { name: /upload a pdf/i });
  await expect(pdf).toBeVisible();
  await pdf.focus();
  await expect(pdf).toBeFocused();

  await options.getByRole("button", { name: /type it in/i }).press("Enter");
  const input = page.getByRole("textbox", { name: /tell me about your homework/i });
  await expect(input).toBeFocused();
  const draft = "Circle the bigger fraction: 1/3 or 1/4";
  await input.fill(draft);
  const [upload] = await Promise.all([
    page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === "/api/bff/tutor/api/tutors/homework/upload" &&
        response.request().method() === "POST",
    ),
    input.press("Enter"),
  ]);
  expect(upload.status()).toBe(503);
  expect(upload.request().postDataJSON()).toMatchObject({ learnerId: UI_LEARNER.id, textInput: draft });
  const retry = page.getByTestId("hw-typed-error");
  await expect(retry).toContainText("Your words are still here");
  await expect(retry.getByRole("button", { name: "Try again" })).toBeEnabled();
  await expect(input).toHaveValue(draft);
  await context.close();
});

test("Math subject check hands off the confirmed intake to Nova in homework mode", async ({ browser, baseURL }) => {
  test.setTimeout(120_000);
  const context = await learnerContext(browser, baseURL!);
  const page = await context.newPage();
  await page.goto("/learner/homework");
  await waitForSettledLearnerShell(page, UI_LEARNER.name);
  const confirm = await openMathSubjectCheck(page);
  await confirm.click();
  await page.waitForURL(
    (url) =>
      url.pathname === "/learner/stage/nova" &&
      url.searchParams.get("mode") === "homework" &&
      Boolean(url.searchParams.get("intakeId")),
    { timeout: 90_000, waitUntil: "commit" },
  );
  await context.close();
});

test.describe("axe-core scan — homework capture", () => {
  for (const label of ["capture", "subject-check"] as const) {
    test(`${label} state has no serious/critical axe violations`, async ({ browser, baseURL }) => {
      const context = await learnerContext(browser, baseURL!);
      const page = await context.newPage();
      await page.goto("/learner/homework");
      await waitForSettledLearnerShell(page, UI_LEARNER.name);
      await expect(page.getByTestId("hw-photo-unavailable")).toBeVisible();
      if (label === "subject-check") await openMathSubjectCheck(page);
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
