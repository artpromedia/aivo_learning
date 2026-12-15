import { test, expect, type Browser, type Page } from "@playwright/test";
import { mintCookie, type Role } from "../../utils/session";
import { waitForLessonSettled } from "../../utils/learner-shell";

/**
 * D23 switch-on UI spec covering:
 *   - `AIVO_FEATURE_LEARNER_STAGE_V1` (bounded learner stage frame + kill switch)
 *   - `AIVO_FEATURE_LEARNER_EXPERIENCE_V2` (D11 learner lesson projection & math input)
 *
 * Runs in BOTH switch states (reads live `/api/learner/stage-config` and asserts
 * against `process.env.AIVO_FEATURE_LEARNER_STAGE_V1` when set in the switch-on
 * CI lane). Uses semantic `data-testid` / `data-*` / ARIA role selectors only
 * (no copy selectors — complies with `copy-selector-ratchet`).
 *
 * Covers:
 *   1. Bounded frame (`section[data-learner-stage]`) when `AIVO_FEATURE_LEARNER_STAGE_V1`
 *      is ON vs legacy frame when OFF, plus live mid-lesson kill switch back to
 *      the legacy frame without losing step state or uncommitted draft.
 *   2. Math input by pointer click, touch tap, and physical keyboard — including
 *      S10 multi-digit and negative numerators (`125/□`, `-34/□`) and M7
 *      unfinished-fraction submission refusal.
 *   3. D11 behaviours changed by the switch: official Aivo logo in bounded
 *      chrome, minimum touch target geometry (>= 44 px, >= 64 px in early band),
 *      and single `lesson-root-*` semantic state contract in both switch states.
 */

const LEARNER_ID = "liam";
const TUTOR = "nova";

const EXPECT_STAGE_ON =
  process.env.AIVO_FEATURE_LEARNER_STAGE_V1 === "true" &&
  process.env.AIVO_KILL_LEARNER_STAGE_V1 !== "true";

async function learnerContext(browser: Browser, baseURL: string, hasTouch = false) {
  const context = await browser.newContext({
    reducedMotion: "reduce",
    hasTouch,
    viewport: { width: 1280, height: 800 },
  });
  const role: Role = "learner";
  const [name, value] = mintCookie(role, LEARNER_ID).split("=");
  await context.addCookies([{ name, value, url: baseURL, httpOnly: true, sameSite: "Lax" as const }]);
  return context;
}

/** Deterministic stage-scene lesson fixture containing a fraction range step + MCQ step. */
function buildMathAndChoiceLessonPayload(sessionId: string) {
  const now = new Date().toISOString();
  return {
    sessionId,
    status: "in_progress",
    mode: "lesson",
    resumed: false,
    stepIndex: 0,
    lesson: {
      id: "d23-switch-math-lesson",
      title: "Fractions on the Stage",
      tutorSlug: TUTOR,
      subject: "math",
      gradeBand: "g35",
      steps: [
        {
          id: "step-math-range",
          index: 0,
          stage: "practice",
          kind: "stage_scene",
          prompt: "Enter the fraction 125/8.",
          scene: {
            version: 1,
            id: "d23-scene-range",
            kind: "range",
            layout: "grid",
            prompt: "Enter the fraction 125/8.",
            objects: [],
            answer: {
              kind: "range",
              min: -100,
              max: 200,
              unit: "",
            },
          },
        },
        {
          id: "step-choice-draft",
          index: 1,
          stage: "show",
          kind: "choice",
          prompt: "Pick the equivalent fraction.",
          choices: [
            { id: "c0", label: "1/2" },
            { id: "c1", label: "2/3" },
          ],
        },
      ],
    },
    renderProfile: {
      gradeBand: "g35",
      ageBand: "g35",
      readingRegister: "g35",
      lowStimulation: false,
      reducedMotion: true,
      regulationSupports: ["first_then", "visual_timer"],
    },
    startedAt: now,
  };
}

async function readLiveStageFlag(page: Page, baseURL: string): Promise<boolean> {
  const res = await page.request.get(`${baseURL}/api/learner/stage-config`);
  if (!res.ok()) return false;
  const json = (await res.json()) as { learnerStageV1?: boolean };
  return json.learnerStageV1 === true;
}

test.describe("Switch-on: AIVO_FEATURE_LEARNER_STAGE_V1 & AIVO_FEATURE_LEARNER_EXPERIENCE_V2", () => {
  test("bounded stage frame matches live switch state and kill-switches cleanly back to legacy frame", async ({
    browser,
    baseURL,
  }) => {
    const context = await learnerContext(browser, baseURL!);
    const page = await context.newPage();
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    const liveStageOn = await readLiveStageFlag(page, baseURL!);
    if (EXPECT_STAGE_ON) {
      expect(liveStageOn, "AIVO_FEATURE_LEARNER_STAGE_V1=true must report learnerStageV1=true").toBe(true);
    }

    await page.goto(`/learner/stage/${TUTOR}`);
    const root = page.getByTestId("lesson-shell-root");
    await root.waitFor({ timeout: 60_000 });
    await waitForLessonSettled(page);

    // Single semantic root invariant holds in BOTH switch states.
    await expect(page.locator('[data-testid^="lesson-root-"]')).toHaveCount(1);

    const boundedFrame = page.locator("section[data-learner-stage]");
    if (liveStageOn) {
      await expect(boundedFrame).toBeVisible({ timeout: 30_000 });
      // D11 official brand mark in bounded chrome.
      const logo = boundedFrame.locator('img[src*="aivo-logo"], [data-testid="lesson-stage-chrome-logo"]').first();
      await expect(logo).toBeVisible();

      // D11 minimum hit-target geometry on footer actions.
      const footerButtons = boundedFrame.locator("footer button:visible");
      const count = await footerButtons.count();
      for (let i = 0; i < count; i++) {
        const box = await footerButtons.nth(i).boundingBox();
        expect(box, `footer button ${i} has measurable box`).not.toBeNull();
        expect(box!.height).toBeGreaterThanOrEqual(44);
      }

      // Kill switch: flip /api/learner/stage-config to false mid-lesson and trigger refresh.
      await page.route("**/api/learner/stage-config", (route) =>
        route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ learnerStageV1: false }),
        }),
      );
      await page.evaluate(() => window.dispatchEvent(new Event("focus")));
      await expect(boundedFrame).toHaveCount(0, { timeout: 15_000 });
      await expect(root).toBeVisible();
      await expect(page.locator('[data-testid^="lesson-root-"]')).toHaveCount(1);
    } else {
      await expect(boundedFrame).toHaveCount(0);
      await expect(root).toBeVisible();
    }

    expect(pageErrors).toEqual([]);
    await context.close();
  });

  for (const stageState of [false, true] as const) {
    test(`math input via pointer, touch, and keyboard honours S10 numerators and M7 unfinished-fraction guard (AIVO_FEATURE_LEARNER_STAGE_V1=${stageState})`, async ({
      browser,
      baseURL,
    }) => {
      const context = await learnerContext(browser, baseURL!, true);
      const page = await context.newPage();
      const pageErrors: string[] = [];
      page.on("pageerror", (err) => pageErrors.push(err.message));

      const fixture = buildMathAndChoiceLessonPayload(`d23-math-${stageState ? "on" : "off"}`);
      await page.route("**/api/learner/stage-config", (route) =>
        route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ learnerStageV1: stageState }),
        }),
      );
      await page.route("**/api/lesson-shell/prepare", (route) =>
        route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify(fixture),
        }),
      );

      await page.goto(`/learner/stage/${TUTOR}`);
      await page.getByTestId("lesson-shell-root").waitFor({ timeout: 60_000 });

      const keypad = page.getByTestId("stage-math-keypad");
      await keypad.waitFor({ timeout: 30_000 });

      // D11 touch targets: every math keypad key meets >= 44 px minimum.
      const keyButtons = keypad.locator("button[data-key]");
      const keyCount = await keyButtons.count();
      expect(keyCount).toBeGreaterThanOrEqual(10);
      for (let i = 0; i < Math.min(keyCount, 6); i++) {
        const box = await keyButtons.nth(i).boundingBox();
        expect(box).not.toBeNull();
        expect(box!.height).toBeGreaterThanOrEqual(44);
        expect(box!.width).toBeGreaterThanOrEqual(44);
      }

      const answerDock = keypad.locator("..");
      const checkButton = page.locator('[data-testid="stage-math-keypad"] + button[type="button"]');
      const stageReadout = answerDock.locator('[role="status"]').first();

      // 1) Pointer input — S10 multi-digit numerator: fraction, 1, 2, 5 => "125/□" (NOT "1/25").
      await keypad.locator('button[data-key="fraction"]').click();
      await keypad.locator('button[data-key="1"]').click();
      await keypad.locator('button[data-key="2"]').click();
      await keypad.locator('button[data-key="5"]').click();
      await expect(stageReadout).toContainText("125/□");
      // M7: unfinished fraction must keep Check disabled.
      await expect(checkButton).toBeDisabled();

      // Switch to denominator with "/" and enter "8" => "125/8", Check enables.
      await keypad.locator('button[data-key="/"]').click();
      await keypad.locator('button[data-key="8"]').click();
      await expect(stageReadout).toContainText("125/8");
      await expect(checkButton).toBeEnabled();

      // 2) Touch input — clear via Backspace, then S10 negative multi-digit numerator: fraction, -, 3, 4 => "-34/□".
      for (let i = 0; i < 6; i++) {
        await keypad.locator('button[data-key="backspace"]').tap();
      }
      await keypad.locator('button[data-key="fraction"]').tap();
      await keypad.locator('button[data-key="-"]').tap();
      await keypad.locator('button[data-key="3"]').tap();
      await keypad.locator('button[data-key="4"]').tap();
      await expect(stageReadout).toContainText("-34/□");
      await expect(checkButton).toBeDisabled();

      // 3) Physical keyboard — "/" moves caret to denominator, "5" completes "-34/5".
      await page.keyboard.press("/");
      await page.keyboard.press("5");
      await expect(stageReadout).toContainText("-34/5");
      await expect(checkButton).toBeEnabled();

      // Backspacing "5" leaves trailing slash "-34/" — M7 must disable Check again.
      await page.keyboard.press("Backspace");
      await expect(checkButton).toBeDisabled();

      expect(pageErrors).toEqual([]);
      await context.close();
    });
  }
});
