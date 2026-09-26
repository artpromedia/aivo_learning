import { expect, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { fixtureManifest, resolvedId } from "../../utils/fixture-manifest";
import { test } from "../../utils/invitation-fixtures";

const BASE = process.env.E2E_BASE_URL;
const MANIFEST = process.env.JOURNEY_FIXTURE_MANIFEST;
const FIXTURE_AUTH = process.env.FIXTURE_AUTH_TOKEN;
const PARENT_EMAIL = process.env.E2E_STAGING_PARENT_EMAIL;
const PARENT_PASSWORD = process.env.E2E_STAGING_PARENT_PASSWORD;
// The canonical learner.alpha PIN the controller converges; writing any other value would break Mobile E2E sign-in.
const LEARNER_PIN = process.env.MAESTRO_LEARNER_PIN;
const REQUIRE_FULL_MATRIX = process.env.E2E_REQUIRE_STAGING_CREDS === "1";
const FOCUS_ENTITLEMENT_ALIAS = "focus.entitlement";
const missingPrerequisites = [
  ["E2E_BASE_URL", BASE],
  ["JOURNEY_FIXTURE_MANIFEST", MANIFEST],
  ["FIXTURE_AUTH_TOKEN", FIXTURE_AUTH],
  ["E2E_STAGING_PARENT_EMAIL", PARENT_EMAIL],
  ["E2E_STAGING_PARENT_PASSWORD", PARENT_PASSWORD],
  ["MAESTRO_LEARNER_PIN", LEARNER_PIN],
] as const;

function requireOrSkip() {
  const missing = missingPrerequisites.filter(([, value]) => !value).map(([name]) => name);
  if (missing.length && REQUIRE_FULL_MATRIX) {
    throw new Error(`E2E_REQUIRE_STAGING_CREDS=1 but staging prerequisites are missing: ${missing.join(", ")}`);
  }
  test.skip(missing.length > 0, `missing staging prerequisites: ${missing.join(", ")}`);
}

function hasVerifiedFocusEntitlement() {
  return Boolean(
    fixtureManifest()?.entries.some(
      (entry) => entry.alias === FOCUS_ENTITLEMENT_ALIAS && entry.verification.status === "verified",
    ),
  );
}

async function signInParent(page: Page) {
  await page.goto("/signin/legacy");
  await page.locator('input[name="email"]').fill(PARENT_EMAIL!);
  await page.locator('input[name="password"]').fill(PARENT_PASSWORD!);
  await page.getByRole("button", { name: /sign in/i }).first().click();
  await page.waitForURL((url) => !url.pathname.startsWith("/signin"), { timeout: 30_000 });
}

// Staging rejects harness-minted cookies, so the device profile is registered under a real parent sign-in.
async function provisionLearnerDevice(context: BrowserContext, learnerId: string, pin: string) {
  const page = await context.newPage();
  await signInParent(page);
  const pinRes = await context.request.post(`/api/parent/learners/${learnerId}/pin`, { data: { pin } });
  expect(pinRes.status(), "guardian PIN write must succeed").toBe(200);
  const profileRes = await context.request.post("/api/auth/learner-profiles", { data: { learnerId } });
  expect(profileRes.status(), "device profile registration must succeed").toBe(200);
  const device = (await context.cookies()).filter((c) => c.name === "aivo_learner_profiles");
  expect(device.length, "device profile cookie must exist after registration").toBeGreaterThan(0);
  await page.close();
  await context.clearCookies();
  await context.addCookies(device);
}

async function signInLearner(page: Page, learnerName: string, pin: string) {
  await page.goto("/signin/learner");
  const escaped = learnerName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const tile = page.getByRole("radio", { name: new RegExp(escaped, "i") });
  await expect(tile).toBeVisible({ timeout: 30_000 });
  await tile.click();
  for (const digit of pin) await page.getByRole("button", { name: digit, exact: true }).click();
  await page.getByRole("button", { name: "Sign in" }).click();
  // "**/learner" would also match /signin/learner and return before the session cookie is set.
  await page.waitForURL((url) => url.pathname === "/learner" || url.pathname.startsWith("/learner/"), { timeout: 60_000 });
}

async function responseData(response: import("@playwright/test").APIResponse) {
  const json = await response.json().catch(() => null) as { data?: unknown } | null;
  return json?.data ?? json;
}

test.describe("strict browser Focus lesson lock (real staging browser)", () => {
  test.describe.configure({ mode: "serial" });
  requireOrSkip();

  let parentContext: BrowserContext;
  let parentPage: Page;
  let learnerContext: BrowserContext;
  let learnerPage: Page;
  let learnerId: string;
  let lessonSessionId: string;
  let browserFocusSessionId: string;
  let originalPolicy: Record<string, unknown>;
  let learnerName: string;

  test.beforeAll(async ({ browser }: { browser: Browser }) => {
    test.skip(
      !hasVerifiedFocusEntitlement(),
      `fixture alias "${FOCUS_ENTITLEMENT_ALIAS}" is not present and verified; refusing to fabricate Focus entitlement`,
    );
    learnerId = resolvedId("learner.alpha", "learnerId")!;
    learnerName = resolvedId("learner.alpha", "learnerName")!;
    parentContext = await browser.newContext({ baseURL: BASE });
    parentPage = await parentContext.newPage();
    await signInParent(parentPage);

    const current = await parentPage.request.get(`/api/parent/learners/${learnerId}/focus/policy`);
    expect(current.ok()).toBeTruthy();
    const currentData = await responseData(current) as { config?: Record<string, unknown> } | Record<string, unknown>;
    originalPolicy = ("config" in currentData && currentData.config ? currentData.config : currentData) as Record<string, unknown>;
    const strictPolicy = { ...originalPolicy, enabled: true, browserLessonLock: "strict" };
    const saved = await parentPage.request.put(`/api/parent/learners/${learnerId}/focus/policy`, { data: { config: strictPolicy } });
    expect(saved.ok()).toBeTruthy();

    learnerContext = await browser.newContext({ baseURL: BASE });
    await provisionLearnerDevice(learnerContext, learnerId, LEARNER_PIN!);
    learnerPage = await learnerContext.newPage();
    await signInLearner(learnerPage, learnerName, LEARNER_PIN!);
    const prepared = await learnerPage.request.post("/api/lesson-shell/prepare", {
      data: { learnerId, tutorSlug: "nova", mode: "lesson", startFresh: true },
    });
    expect(prepared.ok()).toBeTruthy();
    const preparedData = await responseData(prepared) as { sessionId?: string };
    expect(preparedData.sessionId).toBeTruthy();
    lessonSessionId = preparedData.sessionId!;
    await learnerPage.goto("/learner/stage/nova");
    await expect(learnerPage.getByTestId("lesson-shell-root")).toBeVisible({ timeout: 60_000 });
    await expect.poll(async () => {
      const list = await parentPage.request.get(`/api/parent/learners/${learnerId}/focus/browser-sessions`);
      if (!list.ok()) return "";
      const data = await responseData(list) as { active?: Array<{ id: string; sessionRef?: string }> };
      browserFocusSessionId = data.active?.find((row) => row.sessionRef === lessonSessionId)?.id ?? "";
      return browserFocusSessionId;
    }, { timeout: 30_000 }).toBeTruthy();
  });

  test.afterAll(async () => {
    if (parentPage && learnerId && originalPolicy) {
      await parentPage.request.put(`/api/parent/learners/${learnerId}/focus/policy`, { data: { config: originalPolicy } });
    }
    await learnerContext?.close();
    await parentContext?.close();
  });

  test("strict mode shows an unlock request and no learner save-and-exit", async () => {
    await learnerPage.getByTestId("lesson-exit").click();
    await expect(learnerPage.getByTestId("focus-guard-card")).toBeVisible();
    await expect(learnerPage.getByTestId("focus-guard-ask-unlock")).toBeVisible();
    await expect(learnerPage.getByTestId("focus-guard-save-exit")).toHaveCount(0);
  });

  test("strict terminal release is rejected and the browser session remains active", async () => {
    const response = await learnerPage.request.post(`/api/learn/focus/browser-session/${browserFocusSessionId}/terminal`, {
      data: { learnerId, outcome: "released" },
    });
    expect(response.status()).toBe(409);
    expect(await response.json()).toMatchObject({ error: "STRICT_LOCKED" });
    await learnerPage.reload();
    await expect(learnerPage.getByTestId("lesson-shell-root")).toBeVisible();
    const sessions = await parentPage.request.get(`/api/parent/learners/${learnerId}/focus/browser-sessions`);
    expect((await responseData(sessions) as { active: unknown[] }).active).not.toHaveLength(0);
  });

  test("learner release request is notified and repeated requests are throttled", async () => {
    const firstResponsePromise = learnerPage.waitForResponse(
      (response) =>
        response.url().includes(`/api/learn/focus/browser-session/${browserFocusSessionId}/release-request`) &&
        response.request().method() === "POST",
    );
    await learnerPage.getByTestId("focus-guard-ask-unlock").click();
    const first = await firstResponsePromise;
    expect(first.status()).toBe(200);
    const firstBody = await first.json() as { data?: { throttled?: boolean }; throttled?: boolean };
    expect(firstBody.data?.throttled ?? firstBody.throttled).toBe(false);
    const second = await learnerPage.request.post(`/api/learn/focus/browser-session/${browserFocusSessionId}/release-request`, { data: { learnerId } });
    expect(second.status()).toBe(200);
    const secondBody = await second.json() as { data?: { throttled?: boolean }; throttled?: boolean };
    expect(secondBody.data?.throttled ?? secondBody.throttled).toBe(true);
    // Guardian release requests are delivered through the web in-app outbox
    // (GET /api/iep/notifications), not the comms-svc parent inbox.
    await expect.poll(async () => {
      const list = await parentPage.request.get("/api/iep/notifications");
      if (!list.ok()) return false;
      const rows = (await responseData(list)) as Array<{ kind?: string; deepLink?: string | null }>;
      return rows.some(
        (row) => row.kind === "focus_release_requested" && (row.deepLink ?? "").includes(browserFocusSessionId),
      );
    }, { timeout: 15_000 }).toBe(true);
  });

  test("parent Focus Center lists and releases the active browser session", async () => {
    await parentPage.goto("/parent/focus");
    await expect(parentPage.locator(`[data-testid="focus-browser-session-row"][data-session-id="${browserFocusSessionId}"]`)).toBeVisible();
    const released = await parentPage.request.post(`/api/parent/learners/${learnerId}/focus/browser-sessions/${browserFocusSessionId}/release`);
    expect(released.ok()).toBeTruthy();
    await learnerPage.reload();
    await expect(learnerPage.getByTestId("lesson-shell-root")).toBeVisible();
    await expect(learnerPage.getByTestId("lesson-exit")).toBeVisible();
  });

  test("ordinary save-and-exit mode permits terminal release", async () => {
    const policy = await parentPage.request.put(`/api/parent/learners/${learnerId}/focus/policy`, {
      data: { config: { ...originalPolicy, enabled: true, browserLessonLock: "save_and_exit" } },
    });
    expect(policy.ok()).toBeTruthy();
    const prepared = await learnerPage.request.post("/api/lesson-shell/prepare", {
      data: { learnerId, tutorSlug: "nova", mode: "lesson", startFresh: true },
    });
    expect(prepared.ok()).toBeTruthy();
    const preparedData = await responseData(prepared) as { sessionId?: string };
    expect(preparedData.sessionId).toBeTruthy();
    await learnerPage.goto("/learner/stage/nova");
    await expect(learnerPage.getByTestId("lesson-shell-root")).toBeVisible({ timeout: 60_000 });
    await learnerPage.getByTestId("lesson-exit").click();
    await expect(learnerPage.getByTestId("focus-guard-save-exit")).toBeVisible();
    await learnerPage.getByTestId("focus-guard-save-exit").click();
    await expect(learnerPage).toHaveURL(/\/learner\/stages/, { timeout: 30_000 });
    const rows = await parentPage.request.get(`/api/parent/learners/${learnerId}/focus/browser-sessions`);
    const active = (await responseData(rows) as { active?: Array<{ id: string; sessionRef?: string }> }).active ?? [];
    const id = active.find((row) => row.sessionRef === preparedData.sessionId)?.id ?? browserFocusSessionId;
    const terminal = await learnerPage.request.post(`/api/learn/focus/browser-session/${id}/terminal`, { data: { learnerId, outcome: "released" } });
    expect(terminal.status()).toBe(200);
  });
});
