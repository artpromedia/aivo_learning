import { test, expect, type BrowserContext, type Page } from "@playwright/test";
import { mintCookie, type Role } from "../../utils/session";
import { UI_LEARNER } from "../../utils/ui-login";
import { waitForSettledLearnerShell } from "../../utils/learner-shell";

/**
 * Aivo redesign W2 visual matrix — the adaptive lesson shell.
 *
 * Captures the REAL lesson shell (prepared session for the seeded learner)
 * at the four W2 reference viewports. References from the prototype live in
 * e2e/visual-references/aivo-redesign/references/w2. Gated on E2E_VISUAL=1
 * like the other redesign goldens (linux-chromium).
 */

const visual = process.env.E2E_VISUAL === "1";

const VIEWPORTS = [
  { width: 1440, height: 900 },
  { width: 1194, height: 834 },
  { width: 834, height: 1100 },
  { width: 390, height: 844 },
];

/**
 * The three flagship workbenches captured at the W2 reference width, each as
 * a learner really entitled to it: liam (Free) owns Nova and Sage; Echo is a
 * paid tutor liam's plan truthfully locks (that lock IS his W1 story), so the
 * Echo workbench captures through zoe, the seeded Premium learner.
 */
const WORKBENCHES = [
  { tutorSlug: "nova", learnerId: "liam", learnerName: UI_LEARNER.name },
  { tutorSlug: "sage", learnerId: "liam", learnerName: UI_LEARNER.name },
  { tutorSlug: "echo", learnerId: "zoe", learnerName: "Zoe" },
] as const;

type EngagementEventsContractVersion =
  typeof import("../../../services/learning-svc/src/routes/lesson-engagement-events").ENGAGEMENT_EVENTS_CONTRACT;
type EngagementEventsSuccessResponse = {
  contractVersion: EngagementEventsContractVersion;
  results: Array<{ clientEventId: string; status: "recorded" }>;
};

async function fulfillEngagementEvents(page: Page): Promise<void> {
  await page.route(
    "**/api/bff/learning/api/learning/lesson-shell/*/engagement-events",
    async (route) => {
      const request = route.request().postDataJSON() as {
        events: Array<{ clientEventId: string }>;
      };
      const response = {
        contractVersion: "lesson-engagement-events.v1",
        results: request.events.map(({ clientEventId }) => ({
          clientEventId,
          status: "recorded" as const,
        })),
      } satisfies EngagementEventsSuccessResponse;
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(response),
      });
    },
  );
}

test.beforeAll(async ({ request, baseURL }) => {
  if (!visual) return;
  // Idempotent: prepare resumes the existing in_progress session per tutor.
  for (const { tutorSlug, learnerId } of WORKBENCHES) {
    const [name, value] = mintCookie("learner", learnerId).split("=");
    await request.post(`${baseURL}/api/lesson-shell/prepare`, {
      headers: { cookie: `${name}=${value}`, "content-type": "application/json" },
      data: { learnerId, tutorSlug, mode: "lesson" },
    });
  }
});

async function signInAsLearner(
  context: BrowserContext,
  baseURL: string,
  learnerId: string,
  learnerName: string,
): Promise<void> {
  const role: Role = "learner";
  const [name, value] = mintCookie(role, learnerId, learnerName).split("=");
  await context.addCookies([
    { name, value, url: baseURL, httpOnly: true, sameSite: "Lax" as const },
  ]);
}

test.describe("aivo redesign W2 lesson shell", () => {
  test.skip(!visual, "set E2E_VISUAL=1 where the goldens were produced");

  for (const vp of VIEWPORTS) {
    test(`nova shell @ ${vp.width}x${vp.height}`, async ({ browser, baseURL }) => {
      const context = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
        reducedMotion: "reduce",
      });
      await signInAsLearner(context, baseURL!, UI_LEARNER.id, UI_LEARNER.name);
      const page = await context.newPage();
      await fulfillEngagementEvents(page);
      await page.goto("/learner/stage/nova");
      // Resume gate may offer keep-going — take it (real resume flow), by
      // stable id (semantic state contract), never translated copy.
      const keepGoing = page.getByTestId("lesson-resume-keep-going");
      try {
        await keepGoing.waitFor({ timeout: 8_000 });
        await keepGoing.click();
      } catch {
        // No resume gate — the session opened directly.
      }
      // Settled: the shell's constant semantic root is the readiness signal.
      await page.locator('[data-testid="lesson-shell-root"]').waitFor({ timeout: 60_000 });
      await waitForSettledLearnerShell(page, UI_LEARNER.name, "lesson");
      await expect(page.getByTestId("lesson-engagement-status")).toHaveText("Synced", {
        timeout: 60_000,
      });
      await expect(page.getByRole("button", { name: "Why this lesson?" })).toBeVisible({
        timeout: 60_000,
      });
      await page.evaluate(async () => {
        await document.fonts.ready;
        // Deterministic pixels: every image fully loaded + decoded — <img>
        // elements AND CSS background-image urls (TutorAvatar paints its PNG
        // as a background, which document.images never covers).
        const waits = Array.from(document.images).map((img) =>
          img.complete ? img.decode().catch(() => {}) : new Promise((done) => { img.onload = img.onerror = done; }),
        );
        const bgUrls = new Set<string>();
        for (const el of document.querySelectorAll("*")) {
          const bg = getComputedStyle(el).backgroundImage;
          for (const m of bg.matchAll(/url\("?([^")]+)"?\)/g)) bgUrls.add(m[1]);
        }
        for (const url of bgUrls) {
          waits.push(
            new Promise((done) => {
              const probe = new Image();
              probe.onload = probe.onerror = done;
              probe.src = url;
              if (probe.complete) done(undefined);
            }),
          );
        }
        await Promise.all(waits);
      });
      await expect(page).toHaveScreenshot(`w2-nova-shell-${vp.width}.png`, {
        fullPage: true,
        animations: "disabled",
        mask: [page.locator("[data-visual-mask]")],
        maxDiffPixelRatio: 0.003,
      });
      await context.close();
    });
  }

  // The three flagship workbenches differ below the shared shell chrome —
  // Nova's bars/number line, Sage's passage and reading controls, Echo's
  // mouth cue and speech controls. One capture each at the reference width.
  for (const { tutorSlug, learnerId, learnerName } of WORKBENCHES.filter((w) => w.tutorSlug !== "nova")) {
    test(`${tutorSlug} workbench @ 1440x900`, async ({ browser, baseURL }) => {
      const context = await browser.newContext({
        viewport: { width: 1440, height: 900 },
        reducedMotion: "reduce",
      });
      await signInAsLearner(context, baseURL!, learnerId, learnerName);
      const page = await context.newPage();
      await fulfillEngagementEvents(page);
      await page.goto(`/learner/stage/${tutorSlug}`);
      const keepGoing = page.getByTestId("lesson-resume-keep-going");
      try {
        await keepGoing.waitFor({ timeout: 8_000 });
        await keepGoing.click();
      } catch {
        // No resume gate — the session opened directly.
      }
      await page.locator('[data-testid="lesson-shell-root"]').waitFor({ timeout: 60_000 });
      await waitForSettledLearnerShell(page, learnerName, "lesson");
      await expect(page.getByTestId("lesson-engagement-status")).toHaveText("Synced", {
        timeout: 60_000,
      });
      await expect(page.getByRole("button", { name: "Why this lesson?" })).toBeVisible({
        timeout: 60_000,
      });
      await page.evaluate(async () => {
        await document.fonts.ready;
        // Deterministic pixels: every image fully loaded + decoded — <img>
        // elements AND CSS background-image urls (TutorAvatar paints its PNG
        // as a background, which document.images never covers).
        const waits = Array.from(document.images).map((img) =>
          img.complete ? img.decode().catch(() => {}) : new Promise((done) => { img.onload = img.onerror = done; }),
        );
        const bgUrls = new Set<string>();
        for (const el of document.querySelectorAll("*")) {
          const bg = getComputedStyle(el).backgroundImage;
          for (const m of bg.matchAll(/url\("?([^")]+)"?\)/g)) bgUrls.add(m[1]);
        }
        for (const url of bgUrls) {
          waits.push(
            new Promise((done) => {
              const probe = new Image();
              probe.onload = probe.onerror = done;
              probe.src = url;
              if (probe.complete) done(undefined);
            }),
          );
        }
        await Promise.all(waits);
      });
      await expect(page).toHaveScreenshot(`w2-${tutorSlug}-shell-1440.png`, {
        fullPage: true,
        animations: "disabled",
        mask: [page.locator("[data-visual-mask]")],
        maxDiffPixelRatio: 0.003,
      });
      await context.close();
    });
  }
});
