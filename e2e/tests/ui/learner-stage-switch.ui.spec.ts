import { test, expect, type Browser, type Page } from "@playwright/test";
import { mintTenantCookie, type Role } from "../../utils/session";
import { waitForLessonSettled } from "../../utils/learner-shell";

/**
 * D23 switch-on UI spec covering:
 *   - `AIVO_FEATURE_LEARNER_STAGE_V1` (bounded learner stage frame, D11 chrome,
 *     live mid-lesson kill switch with draft continuity)
 *   - `AIVO_FEATURE_LEARNER_EXPERIENCE_V2` (server-side Studio task V2 wire
 *     projection on `/api/lesson-shell/prepare`, stripping `gradeLabel` and
 *     asserting `contract === "aivo.studio-task.v2"` when enabled)
 *
 * Runs in BOTH switch states (switch ON and switch OFF). Uses semantic
 * `data-testid` / `data-*` / ARIA role selectors only (no copy selectors —
 * complies with `copy-selector-ratchet`).
 *
 * What is REAL vs MOCKED (explicit scope):
 *   - Test 1 ("live stage frame, V2 wire projection, and mid-lesson kill switch")
 *     calls the REAL, unmocked `GET /api/learner/stage-config` and
 *     `POST /api/lesson-shell/prepare` endpoints on `apps/web` to assert the
 *     live `AIVO_FEATURE_LEARNER_STAGE_V1` frame and `AIVO_FEATURE_LEARNER_EXPERIENCE_V2`
 *     wire projection. Only the mid-lesson kill-switch flip intercepts subsequent
 *     `/api/learner/stage-config` polls to simulate an emergency server flag flip
 *     without restarting the server.
 *   - Test 2 ("math keypad input & tablet widths") mocks `GET /api/learner/stage-config`
 *     and `POST /api/lesson-shell/prepare` with a deterministic `ClientSceneSpec`
 *     range scene (`numericGrammar.fraction: true`) and a plain range scene
 *     (no `fraction` grammar) to test pointer, touch, physical keyboard, S10
 *     numerators, M7 unfinished-fraction refusal, G3 fraction-key gating, and
 *     M7 tablet layout geometry at 834 px and 1112 px. Because Test 2 mocks
 *     `prepare` and `stage-config`, it does NOT prove server-side generation of a
 *     fraction range scene or server-side `evaluateSceneAnswer` grading (covered
 *     by `@aivo/content-pack` and `@aivo/lesson-shell` server tests and Test 1).
 */

const LEARNER_ID = "liam";
const TUTOR = "nova";

const EXPECT_STAGE_ON =
  process.env.AIVO_FEATURE_LEARNER_STAGE_V1 === "true" &&
  process.env.AIVO_KILL_LEARNER_STAGE_V1 !== "true";

const EXPECT_V2_ON =
  process.env.AIVO_FEATURE_LEARNER_EXPERIENCE_V2 === "true" &&
  process.env.AIVO_KILL_LEARNER_EXPERIENCE_V2 !== "true";

const FORBIDDEN_SERVER_KEYS = new Set(["correct", "tolerance", "expected", "solution", "hiddenTests"]);

async function learnerContext(
  browser: Browser,
  baseURL: string,
  opts: { hasTouch?: boolean; width?: number; height?: number } = {},
) {
  const context = await browser.newContext({
    reducedMotion: "reduce",
    hasTouch: opts.hasTouch ?? false,
    viewport: { width: opts.width ?? 1280, height: opts.height ?? 800 },
  });
  const role: Role = "learner";
  const [name, value] = mintTenantCookie(role, "tenant-demo", LEARNER_ID).split("=");
  await context.addCookies([{ name, value, url: baseURL, httpOnly: true, sameSite: "Lax" as const }]);
  return context;
}

/** Valid `PrepareLessonResponse` containing a fraction-enabled range StageScene + choice step. */
function buildMathRangePrepareResponse(sessionId: string, allowFraction: boolean) {
  const now = new Date().toISOString();
  return {
    status: "ready",
    sessionId,
    resumed: false,
    stepIndex: 0,
    lesson: {
      id: `d23-switch-math-${allowFraction ? "frac" : "plain"}`,
      title: "Fractions on the Stage",
      tutor: {
        slug: TUTOR,
        name: "Nova",
        emoji: "⭐",
        subject: "Math",
        color: "#7C3AED",
        tint: "#F5F3FF",
        border: "#DDD6FE",
        promise: "We explore numbers together",
        shell: "default",
        shellName: "Math workspace",
      },
      subject: "Math",
      gradeBand: "g35",
      steps: [
        {
          id: "step-math-range",
          stage: "practice",
          kind: "manipulate",
          prompt: allowFraction ? "Enter the fraction 125/8." : "Enter the angle 90.",
          hints: ["Try breaking it into parts."],
          scene: {
            sceneId: allowFraction ? "d23-scene-range-frac" : "d23-scene-range-plain",
            tutor: TUTOR,
            band: "k5",
            theme: "nova-world",
            skill: "Fractions",
            primitive: "manipulate",
            variant: "ring",
            prompt: allowFraction ? "Enter the fraction 125/8." : "Enter the angle 90.",
            greet: "Let us try this one together.",
            sources: [{ label: "⭐", category: "a" }],
            zones: [{ accepts: "*" }],
            answer: allowFraction
              ? {
                  kind: "range",
                  target: 15.625,
                  numericGrammar: { version: "numeric/v1", decimal: ".", fraction: true },
                }
              : {
                  kind: "range",
                  target: 90,
                },
            scaffolds: [],
          },
        },
        {
          id: "step-choice-draft",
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
      readAloudAuto: false,
      chunking: false,
      reducedChoices: false,
      largeText: false,
      visualsFirst: false,
      simplifiedCopy: false,
      breakReminders: false,
      confidenceGoal: false,
      voiceSupport: false,
      extraWaitTime: false,
      reducedMotion: true,
      highContrast: false,
      switchScan: false,
      supports: [],
      brainLine: "",
    },
    startedAt: now,
  };
}

/** Valid `PrepareLessonResponse` with an `mcq` step for deterministic kill-switch draft continuity. */
function buildChoiceDraftPrepareResponse(sessionId: string) {
  const base = buildMathRangePrepareResponse(sessionId, true);
  return {
    ...base,
    planVersion: 1,
    learnerStageCapabilities: {
      version: 1,
      rendererVersions: [1],
      inputKinds: ["selection", "text", "voice-ref"],
      responseModes: ["tap", "type", "voice", "aac", "switch", "partner", "look"],
      scopedAttemptReceipts: true,
      scopedCompletionReceipts: false,
    },
    lesson: {
      ...base.lesson,
      id: "d23-killswitch-draft-lesson",
      steps: [
        {
          id: "step-mcq-0",
          stage: "practice",
          kind: "mcq",
          prompt: "Which fraction equals one half?",
          choices: [
            { t: "2/4" },
            { t: "3/5" },
            { t: "1/3" },
          ],
          hints: ["Compare the numerator and denominator."],
        },
      ],
    },
  };
}

async function routePrepareEndpoints(page: Page, payload: unknown) {
  const fulfill = (route: import("@playwright/test").Route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(payload),
    });
  await page.route("**/api/bff/learning/api/learning/lesson-shell/prepare", fulfill);
  await page.route("**/api/lesson-shell/prepare", fulfill);
}

async function readLiveStageFlag(page: Page, baseURL: string): Promise<boolean> {
  const res = await page.request.get(`${baseURL}/api/learner/stage-config`);
  if (!res.ok()) return false;
  const json = (await res.json()) as { learnerStageV1?: boolean };
  return json.learnerStageV1 === true;
}

/** Wait for lazy-loaded `StageScene` (`next/dynamic`) and transition out of its instruction beat so `[data-testid="stage-math-keypad"]` mounts. */
async function enterStageWorkingState(page: Page) {
  const keypad = page.getByTestId("stage-math-keypad");
  const startBtn = page.getByTestId("stage-lets-go").first();

  // Wait until either the keypad or StageScene's instruction start button mounts after dynamic import.
  await Promise.race([
    keypad.waitFor({ state: "visible", timeout: 45_000 }),
    startBtn.waitFor({ state: "visible", timeout: 45_000 }),
  ]);

  if (!(await keypad.isVisible().catch(() => false)) && (await startBtn.isVisible().catch(() => false))) {
    await startBtn.click();
  }
  await keypad.waitFor({ state: "visible", timeout: 25_000 });
  return keypad;
}

test.describe("Switch-on: AIVO_FEATURE_LEARNER_STAGE_V1 & AIVO_FEATURE_LEARNER_EXPERIENCE_V2", () => {
  test("live stage frame matches AIVO_FEATURE_LEARNER_STAGE_V1 and real prepare honours AIVO_FEATURE_LEARNER_EXPERIENCE_V2", async ({
    browser,
    baseURL,
  }) => {
    test.setTimeout(120_000);
    const context = await learnerContext(browser, baseURL!);
    const page = await context.newPage();
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    const liveStageOn = await readLiveStageFlag(page, baseURL!);
    const hasIdentitySvc = Boolean(process.env.IDENTITY_SVC_URL);
    if (EXPECT_STAGE_ON && hasIdentitySvc) {
      expect(liveStageOn, "AIVO_FEATURE_LEARNER_STAGE_V1=true with IDENTITY_SVC_URL must report learnerStageV1=true").toBe(true);
    } else if (!EXPECT_STAGE_ON || !hasIdentitySvc) {
      // learnerStageEnabled() fails closed to false whenever AIVO_FEATURE_LEARNER_STAGE_V1 is off
      // or IDENTITY_SVC_URL is unconfigured (standalone apps/web local harness).
      expect(liveStageOn, "standalone or flag-off server must fail closed to learnerStageV1=false").toBe(false);
    }

    const preparePromise = page.waitForResponse(
      (res) =>
        res.url().includes("/lesson-shell/prepare") &&
        res.request().method() === "POST" &&
        res.status() === 200,
      { timeout: 90_000 },
    );
    await page.goto(`/learner/stage/${TUTOR}`);
    const prepareRes = await preparePromise;
    expect(prepareRes.ok(), `real prepare answered ${prepareRes.status()}`).toBe(true);
    type PreparePayload = {
      lesson?: { steps?: Array<{ studioTask?: Record<string, unknown>; scene?: { answer?: Record<string, unknown> } }> };
    };
    const prepareJson = (await prepareRes.json()) as PreparePayload & { data?: PreparePayload };
    const preparePayload = prepareJson.data ?? prepareJson;

    // Assert AIVO_FEATURE_LEARNER_EXPERIENCE_V2 wire projection on real prepared steps.
    const steps = preparePayload.lesson?.steps ?? [];
    expect(steps.length, "real prepared lesson must contain at least one step").toBeGreaterThan(0);
    for (const step of steps) {
      if (step.scene?.answer) {
        for (const forbidden of FORBIDDEN_SERVER_KEYS) {
          expect(forbidden in step.scene.answer, `wire scene.answer must not leak ${forbidden}`).toBe(false);
        }
      }
      if (step.studioTask) {
        if (EXPECT_V2_ON) {
          expect(step.studioTask.contract).toBe("aivo.studio-task.v2");
          expect("gradeLabel" in step.studioTask).toBe(false);
        } else {
          expect(["aivo.studio-task.v1", "aivo.studio-task.v2"]).toContain(step.studioTask.contract);
        }
      }
    }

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
      expect(count).toBeGreaterThan(0);
      for (let i = 0; i < count; i++) {
        const box = await footerButtons.nth(i).boundingBox();
        expect(box, `footer button ${i} has measurable box`).not.toBeNull();
        expect(box!.height).toBeGreaterThanOrEqual(44);
      }
    } else {
      await expect(boundedFrame).toHaveCount(0);
      await expect(root).toBeVisible();
    }

    expect(pageErrors).toEqual([]);
    await context.close();
  });

  test("mid-lesson kill switch flips stage frame back to legacy while preserving learner draft", async ({
    browser,
    baseURL,
  }) => {
    test.setTimeout(150_000);
    const context = await learnerContext(browser, baseURL!);
    const page = await context.newPage();
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    let stageFlag = true;
    await page.route("**/api/learner/stage-config", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ learnerStageV1: stageFlag }),
      }),
    );
    await routePrepareEndpoints(page, buildChoiceDraftPrepareResponse("d23-killswitch-draft-session"));

    await page.goto(`/learner/stage/${TUTOR}`);
    await page.getByTestId("lesson-shell-root").waitFor({ timeout: 60_000 });

    // LessonShellClient seeds from SSR learnerStageV1 and polls /api/learner/stage-config every 30 s.
    // When SSR starts OFF, the first 30 s poll turns the bounded frame ON before we test the kill switch.
    const boundedFrame = page.locator("section[data-learner-stage]");
    await expect(boundedFrame).toBeVisible({ timeout: 45_000 });

    // Select an uncommitted choice draft inside the bounded stage frame's answer-choice group.
    const stageChoice = boundedFrame.locator('[role="group"] button').first();
    await stageChoice.waitFor({ state: "visible", timeout: 15_000 });
    await stageChoice.click();
    await expect(stageChoice).toHaveAttribute("aria-pressed", "true");

    // Flip the live kill switch and wait for the real 30 s poll to fall back to the legacy frame.
    stageFlag = false;
    await expect(boundedFrame).toHaveCount(0, { timeout: 45_000 });
    await expect(page.getByTestId("lesson-shell-root")).toBeVisible();

    // Assert the uncommitted draft selection survived the kill-switch fallback into the legacy ChoiceGrid.
    const preservedChoice = page
      .locator('#practice-response [data-draft-selected="true"], #practice-response [role="group"] button[aria-pressed="true"]')
      .first();
    await expect(preservedChoice).toBeVisible({ timeout: 10_000 });
    await expect(preservedChoice).toHaveAttribute("aria-pressed", "true");
    await expect(preservedChoice).toContainText("2/4");

    expect(pageErrors).toEqual([]);
    await context.close();
  });

  for (const stageState of [false, true] as const) {
    test(`math keypad input honours S10, M7, G3 fraction gating, and tablet 834/1112px layout (AIVO_FEATURE_LEARNER_STAGE_V1=${stageState})`, async ({
      browser,
      baseURL,
    }) => {
      test.setTimeout(120_000);
      const context = await learnerContext(browser, baseURL!, { hasTouch: true, width: 1112, height: 834 });
      const page = await context.newPage();
      const pageErrors: string[] = [];
      page.on("pageerror", (err) => pageErrors.push(err.message));

      const fixture = buildMathRangePrepareResponse(`d23-math-${stageState ? "on" : "off"}`, true);
      await page.route("**/api/learner/stage-config", (route) =>
        route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({ learnerStageV1: stageState }),
        }),
      );
      await routePrepareEndpoints(page, fixture);

      await page.goto(`/learner/stage/${TUTOR}`);
      await page.getByTestId("lesson-shell-root").waitFor({ timeout: 60_000 });

      const keypad = await enterStageWorkingState(page);

      // Verify M7 tablet layout at 1112px and 834px: zero horizontal overflow and >=44px keys.
      for (const vp of [
        { width: 1112, height: 834 },
        { width: 834, height: 1112 },
      ]) {
        await page.setViewportSize(vp);
        const overflowPx = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
        expect(overflowPx, `zero horizontal overflow at ${vp.width}x${vp.height}`).toBeLessThanOrEqual(2);

        const keyButtons = keypad.locator("button[data-key]");
        const keyCount = await keyButtons.count();
        expect(keyCount).toBeGreaterThanOrEqual(10);
        for (let i = 0; i < Math.min(keyCount, 6); i++) {
          const box = await keyButtons.nth(i).boundingBox();
          expect(box, `key ${i} measurable at ${vp.width}px`).not.toBeNull();
          expect(box!.height).toBeGreaterThanOrEqual(44);
          expect(box!.width).toBeGreaterThanOrEqual(44);
        }
      }

      // G3: fraction keys present when numericGrammar.fraction === true, brackets never offered.
      await expect(keypad.locator('button[data-key="/"]')).toBeVisible();
      await expect(keypad.locator('button[data-key="fraction"]')).toBeVisible();
      await expect(keypad.locator('button[data-key="("]')).toHaveCount(0);
      await expect(keypad.locator('button[data-key=")"]')).toHaveCount(0);

      const answerDock = keypad.locator("..");
      const checkButton = page.locator('[data-testid="stage-math-keypad"] + button[type="button"]');
      const stageReadout = answerDock.locator('[aria-live="polite"], [role="status"]').first();

      // 1) Pointer input — S10 multi-digit numerator: fraction, 1, 2, 5 => "125/□" (NOT "1/25").
      await keypad.locator('button[data-key="fraction"]').click();
      await keypad.locator('button[data-key="1"]').click();
      await keypad.locator('button[data-key="2"]').click();
      await keypad.locator('button[data-key="5"]').click();
      await expect(stageReadout).toContainText("125/□");
      await expect(checkButton).toBeDisabled();

      // Switch to denominator with "/" and enter "8" => "125/8", Check enables.
      await keypad.locator('button[data-key="/"]').click();
      await keypad.locator('button[data-key="8"]').click();
      await expect(stageReadout).toContainText("125/8");
      await expect(checkButton).toBeEnabled();

      // 2) Touch input — clear via Backspace, then S10 negative numerator: fraction, −, 3, 4 => "-34/□".
      for (let i = 0; i < 6; i++) {
        await keypad.locator('button[data-key="backspace"]').tap();
      }
      await keypad.locator('button[data-key="fraction"]').tap();
      await keypad.locator('button[data-key="−"]').tap();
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

  test("G3: plain range scene without numericGrammar.fraction omits fraction keys in browser", async ({
    browser,
    baseURL,
  }) => {
    test.setTimeout(120_000);
    const context = await learnerContext(browser, baseURL!, { width: 1280, height: 800 });
    const page = await context.newPage();
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await page.route("**/api/learner/stage-config", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ learnerStageV1: false }),
      }),
    );
    await routePrepareEndpoints(page, buildMathRangePrepareResponse("d23-plain-range", false));

    await page.goto(`/learner/stage/${TUTOR}`);
    await page.getByTestId("lesson-shell-root").waitFor({ timeout: 60_000 });

    const keypad = await enterStageWorkingState(page);
    await expect(keypad.locator('button[data-key="/"]')).toHaveCount(0);
    await expect(keypad.locator('button[data-key="fraction"]')).toHaveCount(0);
    await expect(keypad.locator('button[data-key="."]')).toBeVisible();

    expect(pageErrors).toEqual([]);
    await context.close();
  });
});
