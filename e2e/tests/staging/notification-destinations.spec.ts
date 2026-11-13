import { expect, type Locator, type Page } from "@playwright/test";
import { resolvedId } from "../../utils/fixture-manifest";
import { test } from "../../utils/invitation-fixtures";

const BASE = process.env.E2E_BASE_URL;
const MANIFEST = process.env.JOURNEY_FIXTURE_MANIFEST;
const FIXTURE_AUTH = process.env.FIXTURE_AUTH_TOKEN;
const PARENT_EMAIL = process.env.E2E_STAGING_PARENT_EMAIL;
const PARENT_PASSWORD = process.env.E2E_STAGING_PARENT_PASSWORD;
const REQUIRE_FULL_MATRIX = process.env.E2E_REQUIRE_STAGING_CREDS === "1";

function requireOrSkip(missing: boolean, what: string, how: string) {
  if (missing && REQUIRE_FULL_MATRIX) {
    throw new Error(`E2E_REQUIRE_STAGING_CREDS=1 but ${what} is not configured — set ${how}.`);
  }
  test.skip(missing, `set ${how} to enable this journey`);
}

async function signIn(page: Page, email: string, password: string) {
  await page.goto("/signin/legacy");
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="password"]').fill(password);
  await page.getByRole("button", { name: /sign in/i }).first().click();
  await page.waitForURL((url) => !url.pathname.startsWith("/signin"), { timeout: 30_000 });
}

function notificationRow(page: Page, notificationId: string) {
  return page.locator(`[data-testid="notif-row"][data-notification-id="${notificationId}"]`);
}

/**
 * window.scrollY once layout has stopped moving: two consecutive animation
 * frames agree (bounded to a handful of frames). Used for the departure
 * baseline — a value read while the page is still settling is not a position
 * anyone could be returned to.
 */
async function settledScrollY(page: Page): Promise<number> {
  return page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        let last = window.scrollY;
        let stable = 0;
        let frames = 0;
        const tick = () => {
          frames += 1;
          const now = window.scrollY;
          stable = now === last ? stable + 1 : 0;
          last = now;
          if (stable >= 2 || frames >= 12) resolve(now);
          else window.requestAnimationFrame(tick);
        };
        window.requestAnimationFrame(tick);
      }),
  );
}

type Departure = { top: number; scrollY: number };

/**
 * Record where the activated row sits in the viewport at the instant it is
 * activated: a capture listener on the link itself, so the reading is taken
 * in the same event the inbox takes its own, with no layout between them. A
 * reading taken a step earlier goes stale when a section above the list
 * finishes loading in between (Deploy — Staging run 43343577289: the roster
 * took over a second and the sections above were still loading at the click).
 */
async function recordDepartureOnActivation(open: Locator) {
  await open.evaluate((el) => {
    el.addEventListener(
      "click",
      () => {
        const row = el.closest('[data-testid="notif-row"]');
        if (!row) return;
        (window as unknown as { __inboxDeparture?: Departure }).__inboxDeparture = {
          top: row.getBoundingClientRect().top,
          scrollY: window.scrollY,
        };
      },
      { capture: true, once: true },
    );
  });
}

/**
 * "restored" once the row is back where it was in the viewport at departure,
 * or as near as the document allows (the page cannot scroll past either end);
 * otherwise what was measured, for the failure message. The inbox restores
 * the ROW's position, not a raw scroll offset: the sections above the list can
 * have a different height on return (a loading card became an empty state, a
 * task list became a notice), and a raw offset would then put a different row
 * under the parent's eye.
 */
function returnContextState(row: Element, departureTop: number): string {
  const top = row.getBoundingClientRect().top;
  const max = document.documentElement.scrollHeight - window.innerHeight;
  const restored =
    Math.abs(top - departureTop) <= 8 ||
    (window.scrollY <= 1 && top < departureTop) ||
    (window.scrollY >= max - 1 && top > departureTop);
  return restored
    ? "restored"
    : `row top ${Math.round(top)} (departure ${Math.round(departureTop)}), scrollY ${Math.round(window.scrollY)} of ${Math.round(max)}`;
}

test.describe("notification destinations (real staging browser)", () => {
  requireOrSkip(!BASE, "a deployed target", "E2E_BASE_URL");
  requireOrSkip(!MANIFEST, "the journey fixture manifest", "JOURNEY_FIXTURE_MANIFEST");
  requireOrSkip(!FIXTURE_AUTH, "fixture controller credentials", "FIXTURE_AUTH_TOKEN");
  requireOrSkip(!PARENT_EMAIL || !PARENT_PASSWORD, "staging parent credentials", "E2E_STAGING_PARENT_EMAIL/_PASSWORD");

  test("linked destination opens the exact review, persists read state, and back preserves inbox context", async ({ redactedPage: page }) => {
    const learnerId = resolvedId("learner.alpha", "learnerId")!;
    const sessionId = resolvedId("session.completed_alpha", "sessionId")!;
    const notificationId = resolvedId("notification.destination_rows", "sessionId")!;
    const destination = `/parent/learners/${learnerId}/sessions/${sessionId}`;
    await signIn(page, PARENT_EMAIL!, PARENT_PASSWORD!);
    await page.goto(`/parent/notifications?tab=all&learner=${encodeURIComponent(learnerId)}`);

    const row = notificationRow(page, notificationId);
    await expect(row).toBeVisible({ timeout: 30_000 });
    const open = row.getByTestId("notif-row-open");
    await expect(open).toHaveAttribute("href", destination);
    await page.evaluate(() => window.scrollTo(0, 240));
    // The departure baseline is taken AFTER the target is in view and layout
    // has settled, immediately before activation: Playwright scrolls a
    // partially hidden control into view before clicking, which would silently
    // move the real departure position away from the value recorded here.
    await open.scrollIntoViewIfNeeded();
    const beforeScroll = await settledScrollY(page);
    expect(
      beforeScroll,
      `the inbox must scroll to a meaningful non-zero departure position (fixture notification.destination_rows tops the parent inbox up to 12 rows on a mutating converge); got ${beforeScroll}`,
    ).toBeGreaterThanOrEqual(200);
    await recordDepartureOnActivation(open);
    await open.click();
    await expect(page).toHaveURL(new RegExp(`${sessionId}$`));
    await expect(page.getByTestId("session-review-root")).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId("session-review-completed")).toBeVisible();

    await page.goBack();
    await expect(page).toHaveURL(/\/parent\/notifications\?tab=all&learner=/);
    await expect(page.getByTestId("notif-root")).toBeVisible({ timeout: 30_000 });
    const returned = notificationRow(page, notificationId);
    await expect(returned).toHaveAttribute("data-read", "true");
    // The inbox re-applies its return context once its lists have settled —
    // observed through a bounded poll, never a sleep and never a test-side scroll.
    // The context is the activated row's place in the viewport (see
    // returnContextState), read from the departure recorded at the click.
    const departure = await page.evaluate(
      () => (window as unknown as { __inboxDeparture?: Departure }).__inboxDeparture ?? null,
    );
    expect(
      departure,
      "the departure reading did not survive the round trip: the row was not activated by a click, or the visit to the destination and back reloaded the document",
    ).not.toBeNull();
    await expect
      .poll(() => returned.evaluate(returnContextState, departure!.top), {
        timeout: 10_000,
        message: `inbox return context was not restored (departure scrollY ${departure!.scrollY}, row top ${Math.round(departure!.top)})`,
      })
      .toBe("restored");
    await expect(returned).toBeInViewport();

    await page.reload();
    await expect(page.getByTestId("notif-root")).toBeVisible({ timeout: 30_000 });
    await expect(notificationRow(page, notificationId)).toHaveAttribute("data-read", "true");
    await notificationRow(page, notificationId).getByTestId("notif-row-open").click();
    await expect(page).toHaveURL(new RegExp(`${sessionId}$`));
    await expect(page.getByTestId("session-review-root")).toBeVisible({ timeout: 30_000 });
  });

  test("legacy destination is informational and mark-read is idempotent", async ({ redactedPage: page }) => {
    const legacyId = resolvedId("notification.destination_rows", "legacyId")!;
    await signIn(page, PARENT_EMAIL!, PARENT_PASSWORD!);
    await page.goto("/parent/notifications?tab=all");
    const row = notificationRow(page, legacyId);
    await expect(row).toBeVisible({ timeout: 30_000 });
    await expect(row.getByTestId("notif-row-notice")).toBeVisible();
    await expect(row.getByTestId("notif-row-open")).toHaveCount(0);
    const markRead = row.getByTestId("notif-row-mark-read");
    await markRead.click();
    await expect(row).toHaveAttribute("data-read", "true");
    await expect(row.getByTestId("notif-row-mark-read")).toHaveCount(0);
    const repeat = await page.request.post("/api/bff/comms/api/comms/in-app-notifications/mark-read", {
      data: { ids: [legacyId] },
    });
    expect(repeat.ok()).toBeTruthy();
    await page.reload();
    await expect(notificationRow(page, legacyId)).toHaveAttribute("data-read", "true");
  });

  test("unknown session destinations render an honest not-found surface", async ({ redactedPage: page }) => {
    const learnerId = resolvedId("learner.alpha", "learnerId")!;
    const unknownSessionId = "00000000-0000-4000-8000-00000000e2e0";
    await signIn(page, PARENT_EMAIL!, PARENT_PASSWORD!);
    await page.goto(`/parent/learners/${learnerId}/sessions/${unknownSessionId}`);
    await expect(page.getByTestId("session-review-root")).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId("session-review-not-found")).toBeVisible();
    await expect(page.getByText("We couldn't find this session")).toBeVisible();
    await expect(page).toHaveURL(new RegExp(`${unknownSessionId}$`));
    await expect(page.getByTestId("session-review-completed")).toHaveCount(0);
  });

  test("duplicate activation has one effective destination and leaves the row read", async ({ redactedPage: page }) => {
    const learnerId = resolvedId("learner.alpha", "learnerId")!;
    const sessionId = resolvedId("session.completed_alpha", "sessionId")!;
    const notificationId = resolvedId("notification.destination_rows", "sessionId")!;
    await signIn(page, PARENT_EMAIL!, PARENT_PASSWORD!);
    await page.goto(`/parent/notifications?tab=all&learner=${encodeURIComponent(learnerId)}`);
    const row = notificationRow(page, notificationId);
    await expect(row).toBeVisible({ timeout: 30_000 });
    await row.getByTestId("notif-row-open").dblclick();
    await expect(page).toHaveURL(new RegExp(`${sessionId}$`));
    await expect(page.getByTestId("session-review-root")).toBeVisible({ timeout: 30_000 });
    await page.goBack();
    await expect(page.getByTestId("notif-root")).toBeVisible({ timeout: 30_000 });
    await expect(notificationRow(page, notificationId)).toHaveAttribute("data-read", "true");
  });
});
