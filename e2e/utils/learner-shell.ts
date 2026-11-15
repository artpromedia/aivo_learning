import { expect, test, type Page } from "@playwright/test";

type LearnerShellNavigation = "app" | "lesson";

export async function waitForSettledLearnerShell(
  page: Page,
  learnerName: string,
  navigation: LearnerShellNavigation = "app",
): Promise<void> {
  const initials = learnerName
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => Array.from(part)[0])
    .join("")
    .toUpperCase();
  const accountHeader = page.getByRole("banner").first();

  await expect(accountHeader.locator(`[data-initials="${initials}"]`)).toBeVisible({
    timeout: 60_000,
  });
  await expect(accountHeader).toContainText(learnerName, { timeout: 60_000 });

  const appNavigation = page.getByRole("navigation", {
    name: /^(Learner navigation|Main navigation)$/i,
  });
  if (navigation === "lesson") {
    await expect(page.getByTestId("lesson-shell-root")).toBeVisible({ timeout: 60_000 });
    await expect(appNavigation).toHaveCount(0);
  } else {
    await expect(appNavigation).toBeVisible({ timeout: 60_000 });
    const viewport = page.viewportSize();
    if (viewport) {
      const expectSideRail = viewport.width >= 1100;
      await expect
        .poll(
          async () => {
            const bounds = await appNavigation.boundingBox();
            if (!bounds) return false;
            return expectSideRail
              ? bounds.width < 120 && bounds.height >= viewport.height * 0.9
              : bounds.width >= viewport.width * 0.9 && bounds.height < 140;
          },
          { timeout: 60_000 },
        )
        .toBe(true);
    }
  }

  // Settled past the safe-unknown first paint (LearnerHomeV2 board 1c), by id.
  await expect(page.getByTestId("safe-unknown-banner")).toHaveCount(0, {
    timeout: 60_000,
  });
}

/**
 * Lesson-shell states in which the learner can act on the lesson: the shell
 * renders the step (or the welcome step, which IS step 0) and mounts the one
 * Support control. Mirrors the in-step branch of `deriveLessonShellUiState`
 * in packages/ui-state-contracts/src/lessonShell.ts.
 */
export const LESSON_READY_STATES = ["welcome", "step", "feedback", "reflection", "speech", "movement"] as const;

/**
 * States that never become ready on their own: waiting on them only burns
 * the budget, so the open fails at once and names the state.
 */
const LESSON_STUCK_STATES = new Set([
  "baseline-required",
  "profile-missing",
  "service-unavailable",
  "error-terminal",
  "subscription-needed",
  "weekly-limit-reached",
  "empty-curriculum",
  "learner-inactive",
  "completed",
]);

/** Used when the helper runs outside a Playwright test (no test budget to sit under). */
export const LESSON_READY_FALLBACK_TIMEOUT_MS = 120_000;
/** Left of the test budget for the navigation, the context and the spec's own assertions. */
export const LESSON_WAIT_MARGIN_MS = 15_000;

/**
 * The longest a lesson wait may take inside a test whose budget is
 * `testTimeoutMs`, so that a slow lesson fails with the helper's own message
 * (which names the last lesson state) and not with Playwright's generic test
 * timeout. A requested wait longer than that bound is cut to it; with no test
 * budget (outside a test, or a test with timeout 0) the request or the
 * fallback stands. E2E run 43708297835: a 120 s wait inside a 60 s test.
 */
export function lessonWaitTimeout(
  testTimeoutMs: number | undefined,
  requested: number | undefined,
  fallback: number = LESSON_READY_FALLBACK_TIMEOUT_MS,
): number {
  if (!testTimeoutMs) return requested ?? fallback;
  const bound = Math.max(testTimeoutMs - LESSON_WAIT_MARGIN_MS, Math.floor(testTimeoutMs / 2));
  return Math.min(requested ?? bound, bound);
}

/** The running test's budget, or undefined outside a Playwright test. */
function runningTestTimeout(): number | undefined {
  try {
    return test.info().timeout;
  } catch {
    return undefined;
  }
}

/**
 * Opens `/learner/stage/<tutor>` and returns only once the lesson is READY:
 * `lesson-shell-root[data-state]` is one of LESSON_READY_STATES and the
 * resume offer is not on screen. The root mounts while the lesson is still
 * `preparing` ("Nova is getting your lesson ready…", no Support control),
 * so waiting for the root alone lets a spec act on the preparing screen
 * (E2E run 43692037348: the keyboard walk tabbed 60 times past a shell that
 * had no Support control yet). The resume offer is taken by id whenever it
 * appears, not only within a fixed first window: a slow prepare can raise
 * it after any fixed wait has passed. Semantic state contract (design/
 * e2e-state-contracts doc 02/09): ids and data-state only, never copy.
 *
 * The wait, navigation included, sits below the running test's budget
 * (lessonWaitTimeout), so a lesson that never becomes ready fails here with
 * the last lesson state. A spec whose first test meets a cold dev server
 * raises its own test timeout (test.describe.configure) rather than relying
 * on a longer wait here.
 */
export async function openLessonReady(
  page: Page,
  tutorSlug: string,
  { timeout: requested, resume = "keep-going" }: { timeout?: number; resume?: "keep-going" | "start-fresh" } = {},
): Promise<string> {
  const timeout = lessonWaitTimeout(runningTestTimeout(), requested);
  const deadline = Date.now() + timeout;
  let last = "absent";
  const notReady = () =>
    new Error(`/learner/stage/${tutorSlug} was not ready within ${timeout} ms; last lesson state: ${last}`);
  try {
    await page.goto(`/learner/stage/${tutorSlug}`, { timeout });
  } catch (err) {
    last = `navigation failed (${err instanceof Error ? err.message.split("\n")[0] : String(err)})`;
    throw notReady();
  }
  const root = page.getByTestId("lesson-shell-root");
  const resumeOffer = page.getByTestId("lesson-resume-offer");
  const resumeChoice = page.getByTestId(
    resume === "keep-going" ? "lesson-resume-keep-going" : "lesson-resume-start-fresh",
  );
  const ready: readonly string[] = LESSON_READY_STATES;
  for (;;) {
    const state = await root.getAttribute("data-state", { timeout: 1_000 }).catch(() => null);
    last = state ?? "absent";
    if (state && LESSON_STUCK_STATES.has(state)) {
      throw new Error(`/learner/stage/${tutorSlug} settled in lesson state "${state}", which is not a ready lesson`);
    }
    if (await resumeOffer.isVisible().catch(() => false)) {
      last = `${last} (resume offer)`;
      await resumeChoice.click({ timeout: 5_000 }).catch(() => undefined);
    } else if (state && ready.includes(state)) {
      return state;
    }
    if (Date.now() >= deadline) throw notReady();
    await page.waitForTimeout(250);
  }
}

/**
 * Waits until the lesson shell has LEFT its preparing state: the root mounts
 * with `data-state="preparing"` before prepare answers, so a spec that reads
 * the state (or checks for the resume offer) straight after the root appears
 * reads the preparing screen and takes whatever branch "nothing yet" falls
 * into. Returns the settled state, whatever it is (a gate, the resume offer's
 * welcome variant, or an in-step state); use openLessonReady to require a
 * ready lesson. Semantic state contract: data-state only, never copy. The
 * wait sits below the running test's budget, like openLessonReady's.
 */
export async function waitForLessonSettled(
  page: Page,
  { timeout: requested }: { timeout?: number } = {},
): Promise<string> {
  const timeout = lessonWaitTimeout(runningTestTimeout(), requested, 60_000);
  const deadline = Date.now() + timeout;
  const root = page.getByTestId("lesson-shell-root");
  let last = "absent";
  for (;;) {
    const state = await root.getAttribute("data-state", { timeout: 1_000 }).catch(() => null);
    last = state ?? "absent";
    if (state && state !== "preparing" && /^[a-z-]+$/.test(state)) return state;
    if (Date.now() >= deadline) {
      throw new Error(`the lesson shell did not leave its preparing state within ${timeout} ms; last lesson state: ${last}`);
    }
    await page.waitForTimeout(250);
  }
}
