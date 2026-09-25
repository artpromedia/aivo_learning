import { expect, type Page } from "@playwright/test";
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
  return page
    .getByTestId("notif-row")
    .filter({ has: page.locator(`[data-notification-id="${notificationId}"]`) });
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
    const beforeScroll = await page.evaluate(() => window.scrollY);
    await open.click();
    await expect(page).toHaveURL(new RegExp(`${sessionId}$`));
    await expect(page.getByTestId("session-review-root")).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId("session-review-completed")).toBeVisible();

    await page.goBack();
    await expect(page).toHaveURL(/\/parent\/notifications\?tab=all&learner=/);
    await expect(page.getByTestId("notif-root")).toBeVisible({ timeout: 30_000 });
    const returned = notificationRow(page, notificationId);
    await expect(returned).toHaveAttribute("data-read", "true");
    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThanOrEqual(Math.max(0, beforeScroll - 40));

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
