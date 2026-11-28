/**
 * LJ WS6: what a learner lands on after opening a lesson, classified from the
 * rendered page only (no API shortcut, no answer key).
 *
 * Outcomes:
 *   - scored_lesson / practice_lesson: a playable lesson whose root says how
 *     it is scored;
 *   - lesson: a playable lesson with no scoring marker yet;
 *   - not_ready: an honest "not ready yet" state;
 *   - retry_loop: an error with a retry control that still fails after
 *     MAX_RETRIES presses (STU-01: the Studio refusal whose Retry never works);
 *   - refused: a refusal with no retry control (the server said no retry can
 *     serve: `lesson_generation_unavailable` with `retryable: false`, which
 *     packages/lesson-studio readLessonError maps to
 *     `show_unavailable_keep_saved_work`). Honest, but its child-facing copy
 *     and ready-tutor offer are STU-06 (web lane).
 *
 * Markers this module expects (CONTRACT for the web lane, see the WS6 handoff):
 *   - `data-lesson-scoring="scored" | "practice"` on the served lesson root
 *     (lesson shell and Studio host). Not rendered yet: a lesson without it
 *     classifies as `lesson`, which the subject matrix reports as a failure.
 *   - `data-servable-state="not_ready"` on the honest not-ready panel (Today
 *     tile, lesson shell gate, Studio refusal). Until it exists, the existing
 *     empty-grade gate (`lesson-gate-pick-another-tutor`) also counts.
 * Markers that exist today: `data-playable-lesson="true"` (lesson shell),
 * `studio-envelope-host` and `[data-step-stage][data-step-kind]` (Studio),
 * `section.aivo-served-status[data-status]` (Studio status screen).
 */
import { expect, type Locator, type Page } from "@playwright/test";

export type Landing = "scored_lesson" | "practice_lesson" | "lesson" | "not_ready" | "retry_loop" | "refused";

export const MAX_RETRIES = 2;
export const SETTLE_TIMEOUT_MS = 90_000;

export const SELECTORS = {
  lesson: '[data-playable-lesson="true"], [data-testid="studio-envelope-host"], [data-step-stage][data-step-kind]',
  scoring: "[data-lesson-scoring]",
  notReady: '[data-servable-state="not_ready"], [data-testid="lesson-gate-pick-another-tutor"]',
  studioError: 'section.aivo-served-status[data-status="error"]',
} as const;

const RETRY_NAME = /^(try again|retry|reintentar|volver a intentar|intentar de nuevo)$/i;

type Seen = "lesson" | "not_ready" | "error" | "pending";

function retryControl(page: Page): Locator {
  // Today's own refresh controls are not a lesson landing; only a retry on the
  // opened lesson or Studio screen counts.
  return page.locator("main").getByRole("button", { name: RETRY_NAME }).first();
}

async function visible(locator: Locator): Promise<boolean> {
  return (await locator.count()) > 0 && locator.first().isVisible();
}

async function seen(page: Page): Promise<Seen> {
  if (await visible(page.locator(SELECTORS.lesson))) return "lesson";
  if (await visible(page.locator(SELECTORS.notReady))) return "not_ready";
  if ((await visible(page.locator(SELECTORS.studioError))) || (await visible(retryControl(page)))) return "error";
  return "pending";
}

async function settle(page: Page, timeout: number): Promise<Exclude<Seen, "pending">> {
  let last: Seen = "pending";
  await expect
    .poll(async () => (last = await seen(page)), {
      message: "the opened lesson never showed a lesson, a not-ready state or an error",
      timeout,
      intervals: [500, 1_000, 2_000],
    })
    .not.toBe("pending");
  return last as Exclude<Seen, "pending">;
}

/** Classify the current landing, pressing a visible retry at most MAX_RETRIES times. */
export async function classifyLanding(page: Page, timeout = SETTLE_TIMEOUT_MS): Promise<Landing> {
  for (let attempt = 0; ; attempt++) {
    const state = await settle(page, timeout);
    if (state === "not_ready") return "not_ready";
    if (state === "lesson") {
      const marker = page.locator(SELECTORS.scoring).first();
      const scoring = (await marker.count()) ? await marker.getAttribute("data-lesson-scoring") : null;
      return scoring === "scored" ? "scored_lesson" : scoring === "practice" ? "practice_lesson" : "lesson";
    }
    const retry = retryControl(page);
    if (!(await visible(retry))) return "refused";
    if (attempt >= MAX_RETRIES) return "retry_loop";
    await retry.click();
  }
}

/** Why an outcome breaks the journey; null when it is acceptable. */
export function landingProblem(outcome: Landing, requireScored: boolean): string | null {
  // A non-lesson landing on a Studio route means Today linked a Studio target
  // that prepare could not serve; callers check that with studioTargetProblem.
  switch (outcome) {
    case "not_ready":
    case "refused":
    case "scored_lesson":
      return null;
    case "retry_loop":
      return `an error with a retry that still fails after ${MAX_RETRIES} presses (STU-01)`;
    case "practice_lesson":
      return requireScored ? "an unscored practice lesson, not a scored lesson (SUB-01, SUB-03)" : null;
    case "lesson":
      return requireScored
        ? "a lesson whose root carries no data-lesson-scoring marker, so scoring cannot be shown"
        : null;
  }
}

const LESSON_OUTCOMES: readonly Landing[] = ["scored_lesson", "practice_lesson", "lesson"];

/**
 * STU-01: Today may link /learner/studio/<id> only when prepare serves it
 * (today-source omits Studio targets prepare cannot serve). Any other landing
 * on a Studio route is a Studio link Today should not have offered.
 */
export function studioTargetProblem(pathname: string, outcome: Landing): string | null {
  if (!/^\/learner\/studio\//.test(pathname) || LESSON_OUTCOMES.includes(outcome)) return null;
  return `Today linked a Studio target that did not serve (${outcome}); it must keep the lesson-shell target`;
}

/** A Studio refusal body must say it cannot be retried when no retry can serve. */
export function refusalProblem(status: number, body: unknown): string | null {
  if (status < 400 || !body || typeof body !== "object") return null;
  const { code, error, reason, retryable } = body as Record<string, unknown>;
  if ((code ?? error) !== "lesson_generation_unavailable") return null;
  if (reason === "authored_only_no_studio_equivalent" && retryable !== false) {
    return "authored_only_no_studio_equivalent was sent as retryable";
  }
  return null;
}
