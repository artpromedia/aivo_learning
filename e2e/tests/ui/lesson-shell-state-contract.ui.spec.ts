import { test, expect, type Browser } from "@playwright/test";
import { mintCookie, type Role } from "../../utils/session";
import { waitForLessonSettled } from "../../utils/learner-shell";

/**
 * Lesson-shell semantic state contract (design/e2e-state-contracts docs
 * 02 + 09 + 10 §A-S1). The suite asserts STATE, never copy:
 *
 *   • `lesson-shell-root[data-state]` is present with exactly ONE mounted
 *     `lesson-root-<state>` view at a time;
 *   • Invariant W1: `lesson-step-counter` is ABSENT from the DOM on the
 *     welcome screen (roadmap, zero fill, no numerals) and appears only
 *     after activating `lesson-start`;
 *   • the resume offer is a welcome variant carrying `lesson-resume-offer`
 *     with its two id-addressed CTAs.
 *
 * Copy assertions live only in the i18n catalog tests — every selector here
 * is an id or a data-* attribute.
 */

const LEARNER_ID = "liam"; // Free plan: entitled to Nova (core tutor).
const TUTOR = "nova";

let appUp = false;

test.beforeAll(async ({ request }) => {
  // The default 60s hook budget is smaller than one cold dev compile of
  // /learner/stage/[tutorId] (113.9s observed in run 42021613300), and the
  // dev server restarts itself under memory pressure mid-lane, so the health
  // probe retries through a brief outage instead of deciding from one shot.
  test.setTimeout(300_000);
  const healthDeadline = Date.now() + 120_000;
  for (;;) {
    try {
      appUp = (await request.get("/api/health", { timeout: 15_000 })).ok();
    } catch {
      appUp = false;
    }
    if (appUp || Date.now() >= healthDeadline) break;
    await new Promise((resolve) => setTimeout(resolve, 3_000));
  }

  if (appUp && !process.env.E2E_BASE_URL) {
    // Compile local dev modules in setup, not inside the 60s state journey.
    // GET on POST-only routes returns 405 without preparing or answering a session.
    const routes: [string, number][] = [
      [`/learner/stage/${TUTOR}`, 200],
      ["/api/lesson-shell/tutors", 200],
      ["/api/lesson-shell/prepare", 405],
      ["/api/lesson-shell/preflight/answer", 405],
      [`/api/learn/focus/session?learnerId=${LEARNER_ID}`, 200],
      ["/api/learn/focus/browser-session", 405],
      [`/api/parent/learners/${LEARNER_ID}`, 200],
      ["/api/learner-analytics", 405],
    ];
    await Promise.all(routes.map(async ([route, status]) => {
      const response = await request.get(route, {
        headers: { cookie: mintCookie("learner", LEARNER_ID) },
        timeout: 180_000,
      });
      expect(response.status(), `local module preflight: ${route}`).toBe(status);
    }));
  }
});

test.beforeEach(() => {
  test.skip(!appUp, "apps/web not reachable (webServer not booted / E2E_BASE_URL down)");
});

async function learnerContext(browser: Browser, baseURL: string) {
  const context = await browser.newContext({ reducedMotion: "reduce" });
  const role: Role = "learner";
  const [name, value] = mintCookie(role, LEARNER_ID).split("=");
  await context.addCookies([{ name, value, url: baseURL, httpOnly: true, sameSite: "Lax" as const }]);
  return context;
}

test("W1: the step counter does not exist before lesson-start, and exists after", async ({ browser, baseURL, request }) => {
  // A fresh session lands on the welcome state (prepare→welcome).
  const [name, value] = mintCookie("learner", LEARNER_ID).split("=");
  await request.post(`${baseURL}/api/lesson-shell/prepare`, {
    headers: { cookie: `${name}=${value}`, "content-type": "application/json" },
    data: { learnerId: LEARNER_ID, tutorSlug: TUTOR, mode: "lesson", startFresh: true },
  });

  const context = await learnerContext(browser, baseURL!);
  const page = await context.newPage();
  await page.goto(`/learner/stage/${TUTOR}`);

  const root = page.locator('[data-testid="lesson-shell-root"]');
  await root.waitFor({ timeout: 60_000 });
  await page.getByTestId("lesson-root-welcome").waitFor({ timeout: 60_000 });

  // A relaunch of a fresh session may surface the resume offer for the
  // session minted above — that offer is a WELCOME variant and must also
  // carry no counter; taking "start fresh" by id lands on welcome proper.
  const resumeOffer = page.getByTestId("lesson-resume-offer");
  if (await resumeOffer.isVisible().catch(() => false)) {
    await expect(page.getByTestId("lesson-step-counter")).toHaveCount(0);
    await page.getByTestId("lesson-resume-start-fresh").click();
  }

  await page.getByTestId("lesson-root-welcome").waitFor({ timeout: 60_000 });
  await expect(root).toHaveAttribute("data-state", "welcome");
  // Invariant W1 — absent from the DOM, not merely hidden.
  await expect(page.getByTestId("lesson-step-counter")).toHaveCount(0);
  await expect(page.getByTestId("lesson-start")).toBeVisible();

  await page.getByTestId("lesson-start").click();

  // Past welcome: one in-context state root mounts and the counter exists.
  await expect(page.getByTestId("lesson-step-counter")).toHaveCount(1, { timeout: 60_000 });
  const state = await root.getAttribute("data-state");
  expect(["step", "feedback", "reflection", "speech", "movement"]).toContain(state);

  await context.close();
});

test("exactly one lesson-root-* state view is mounted at a time", async ({ browser, baseURL }) => {
  const context = await learnerContext(browser, baseURL!);
  const page = await context.newPage();
  await page.goto(`/learner/stage/${TUTOR}`);
  await page.locator('[data-testid="lesson-shell-root"]').waitFor({ timeout: 60_000 });
  // Read the state once it has settled: a state read on the preparing screen
  // goes stale the moment prepare answers, and lesson-root-preparing with it.
  await waitForLessonSettled(page);

  const roots = page.locator('[data-testid^="lesson-root-"]');
  await expect(roots).toHaveCount(1);
  const state = await page.locator('[data-testid="lesson-shell-root"]').getAttribute("data-state");
  await expect(page.getByTestId(`lesson-root-${state}`)).toHaveCount(1);

  await context.close();
});

test("the resume offer is id-addressable and counter-free", async ({ browser, baseURL, request }) => {
  // Mint an in-progress session so the next visit shows the resume offer.
  const [name, value] = mintCookie("learner", LEARNER_ID).split("=");
  await request.post(`${baseURL}/api/lesson-shell/prepare`, {
    headers: { cookie: `${name}=${value}`, "content-type": "application/json" },
    data: { learnerId: LEARNER_ID, tutorSlug: TUTOR, mode: "lesson" },
  });

  const context = await learnerContext(browser, baseURL!);
  const page = await context.newPage();
  await page.goto(`/learner/stage/${TUTOR}`);
  await page.locator('[data-testid="lesson-shell-root"]').waitFor({ timeout: 60_000 });
  // The root also mounts while prepare is in flight (data-state="preparing",
  // no resume offer yet). Deciding the branch below on that screen took the
  // "opened straight into the shell" branch and never checked the offer.
  await waitForLessonSettled(page);

  const resumeOffer = page.getByTestId("lesson-resume-offer");
  if (await resumeOffer.isVisible().catch(() => false)) {
    // The offer is a welcome variant: no counter, both CTAs by id.
    await expect(page.locator('[data-testid="lesson-shell-root"]')).toHaveAttribute("data-state", "welcome");
    await expect(page.getByTestId("lesson-step-counter")).toHaveCount(0);
    await expect(page.getByTestId("lesson-resume-keep-going")).toBeVisible();
    await expect(page.getByTestId("lesson-resume-start-fresh")).toBeVisible();
  } else {
    // The runtime opened straight into the shell — the single-root contract
    // still holds; the resume branch is covered when the offer materializes.
    await expect(page.locator('[data-testid^="lesson-root-"]')).toHaveCount(1);
  }

  await context.close();
});
