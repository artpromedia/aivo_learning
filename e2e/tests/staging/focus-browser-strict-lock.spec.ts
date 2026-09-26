import { expect, type APIResponse, type Browser, type BrowserContext, type Page, type TestInfo } from "@playwright/test";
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
const LEARNER_ALIAS = "learner.alpha";
const TUTOR_SLUG = "nova";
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

async function responseData(response: APIResponse) {
  const json = await response.json().catch(() => null) as { data?: unknown } | null;
  return json?.data ?? json;
}

/**
 * The PrepareLessonResponse contract (@aivo/lesson-shell): HTTP 200 carries
 * explicit shell states — `ready` (with a persisted sessionId), `resume`, and
 * the gate denials (missing_brain, baseline_required, empty_curriculum,
 * subscription_needed, weekly_limit_reached, learner_inactive,
 * tutor_unavailable). Only `ready` is lesson readiness.
 */
interface PrepareEnvelope {
  status?: string;
  sessionId?: string;
  stateContext?: { reason?: string; planId?: string; subject?: string } | null;
  resume?: { sessionId?: string } | null;
}

const CORRELATION_HEADERS = ["x-request-id", "x-correlation-id", "x-aivo-request-id", "cf-ray"] as const;

/**
 * Prepare a FRESH lesson for the learner and require the contract's `ready`
 * state plus a real persisted session id before any lock assertion runs. A
 * non-ready state is reported with safe diagnostics only — HTTP status,
 * preparation status, stateContext reason, correlation id, fixture alias —
 * never the payload, so the failure names the unmet prerequisite instead of
 * "expected sessionId to be truthy". Denials are terminal for this fixture
 * revision (the controller converges the prerequisites, the test does not
 * retry them into existence), so there is no polling here.
 */
async function prepareReadyLesson(learnerPage: Page, learnerId: string, testInfo: TestInfo, label: string): Promise<string> {
  const prepared = await learnerPage.request.post("/api/lesson-shell/prepare", {
    data: { learnerId, tutorSlug: TUTOR_SLUG, mode: "lesson", startFresh: true },
  });
  const headers = prepared.headers();
  const correlationId = CORRELATION_HEADERS.map((h) => headers[h]).find(Boolean) ?? null;
  const envelope = (await responseData(prepared)) as PrepareEnvelope | null;
  const diagnostics = {
    label,
    fixtureAlias: LEARNER_ALIAS,
    tutorSlug: TUTOR_SLUG,
    httpStatus: prepared.status(),
    preparationStatus: envelope?.status ?? null,
    stateContextReason: envelope?.stateContext?.reason ?? null,
    stateContextPlanId: envelope?.stateContext?.planId ?? null,
    hasSessionId: Boolean(envelope?.sessionId),
    correlationId,
  };
  await testInfo.attach(`lesson-shell-prepare-${label}`, {
    body: JSON.stringify(diagnostics, null, 2),
    contentType: "application/json",
  });
  expect(prepared.ok(), `POST /api/lesson-shell/prepare answered HTTP ${prepared.status()} (correlation ${correlationId ?? "n/a"})`).toBeTruthy();
  expect(
    envelope?.status,
    `lesson-shell prepare for ${LEARNER_ALIAS}/${TUTOR_SLUG} is not ready: status=${envelope?.status ?? "missing"} ` +
      `reason=${envelope?.stateContext?.reason ?? "n/a"} (correlation ${correlationId ?? "n/a"}). ` +
      `The fixture controller must converge this prerequisite in the WEB-LOCAL store the web prepare reads; ` +
      `a non-ready state is a fixture gap, not a lock defect.`,
  ).toBe("ready");
  expect(envelope?.sessionId, "a ready prepare must carry a persisted sessionId").toBeTruthy();
  return envelope!.sessionId!;
}

/** The parent-visible browser Focus session bound to EXACTLY this lesson session. */
async function focusSessionFor(parentPage: Page, learnerId: string, lessonSessionId: string): Promise<string> {
  let found = "";
  await expect
    .poll(async () => {
      const list = await parentPage.request.get(`/api/parent/learners/${learnerId}/focus/browser-sessions`);
      if (!list.ok()) return "";
      const data = (await responseData(list)) as { active?: Array<{ id: string; sessionRef?: string }> };
      found = data.active?.find((row) => row.sessionRef === lessonSessionId)?.id ?? "";
      return found;
    }, { timeout: 30_000, message: `no active browser Focus session references lesson session ${lessonSessionId}` })
    .toBeTruthy();
  return found;
}

test.describe("strict browser Focus lesson lock (real staging browser)", () => {
  // Serial by necessity: every journey below asserts against the ONE lesson
  // session prepared in beforeAll and the parent's release of that session.
  test.describe.configure({ mode: "serial" });
  requireOrSkip();

  let parentContext: BrowserContext | undefined;
  let parentPage: Page | undefined;
  let learnerContext: BrowserContext | undefined;
  let learnerPage: Page | undefined;
  let learnerId: string;
  let lessonSessionId: string;
  let browserFocusSessionId: string;
  let originalPolicy: Record<string, unknown> | undefined;
  let learnerName: string;
  // Browser Focus sessions this run created — released in afterAll so a
  // partial setup never leaves the fixture learner locked for the next lane.
  const ownedFocusSessions = new Set<string>();

  test.beforeAll(async ({ browser }: { browser: Browser }, testInfo) => {
    test.skip(
      !hasVerifiedFocusEntitlement(),
      `fixture alias "${FOCUS_ENTITLEMENT_ALIAS}" is not present and verified; refusing to fabricate Focus entitlement`,
    );
    learnerId = resolvedId(LEARNER_ALIAS, "learnerId")!;
    learnerName = resolvedId(LEARNER_ALIAS, "learnerName")!;
    parentContext = await browser.newContext({ baseURL: BASE });
    parentPage = await parentContext.newPage();
    await signInParent(parentPage);

    const current = await parentPage.request.get(`/api/parent/learners/${learnerId}/focus/policy`);
    expect(current.ok(), "the parent must be able to read the Focus policy").toBeTruthy();
    const currentData = await responseData(current) as { config?: Record<string, unknown> } | Record<string, unknown>;
    originalPolicy = ("config" in currentData && currentData.config ? currentData.config : currentData) as Record<string, unknown>;
    const strictPolicy = { ...originalPolicy, enabled: true, browserLessonLock: "strict" };
    const saved = await parentPage.request.put(`/api/parent/learners/${learnerId}/focus/policy`, { data: { config: strictPolicy } });
    expect(saved.ok(), "the strict Focus policy write must succeed").toBeTruthy();

    learnerContext = await browser.newContext({ baseURL: BASE });
    await provisionLearnerDevice(learnerContext, learnerId, LEARNER_PIN!);
    learnerPage = await learnerContext.newPage();
    await signInLearner(learnerPage, learnerName, LEARNER_PIN!);

    lessonSessionId = await prepareReadyLesson(learnerPage, learnerId, testInfo, "strict");
    // The stage resumes the session prepared above (resumeSessionId) — it must
    // not prepare a second, unrelated session during navigation.
    await learnerPage.goto("/learner/stage/nova");
    await expect(learnerPage.getByTestId("lesson-shell-root")).toBeVisible({ timeout: 60_000 });
    browserFocusSessionId = await focusSessionFor(parentPage, learnerId, lessonSessionId);
    ownedFocusSessions.add(browserFocusSessionId);
  });

  test.afterAll(async () => {
    // Restore the fixture learner's policy and release anything this run
    // locked, even after a partial setup — the fixture is shared with other lanes.
    if (parentPage && learnerId) {
      if (originalPolicy) {
        await parentPage.request
          .put(`/api/parent/learners/${learnerId}/focus/policy`, { data: { config: originalPolicy } })
          .catch(() => undefined);
      }
      for (const id of ownedFocusSessions) {
        await parentPage.request
          .post(`/api/parent/learners/${learnerId}/focus/browser-sessions/${id}/release`)
          .catch(() => undefined);
      }
    }
    await learnerContext?.close();
    await parentContext?.close();
  });

  test("strict mode shows an unlock request and no learner save-and-exit", async () => {
    await learnerPage!.getByTestId("lesson-exit").click();
    await expect(learnerPage!.getByTestId("focus-guard-card")).toBeVisible();
    await expect(learnerPage!.getByTestId("focus-guard-ask-unlock")).toBeVisible();
    await expect(learnerPage!.getByTestId("focus-guard-save-exit")).toHaveCount(0);
  });

  test("strict terminal release is rejected and the browser session remains active", async () => {
    const response = await learnerPage!.request.post(`/api/learn/focus/browser-session/${browserFocusSessionId}/terminal`, {
      data: { learnerId, outcome: "released" },
    });
    expect(response.status()).toBe(409);
    expect(await response.json()).toMatchObject({ error: "STRICT_LOCKED" });
    await learnerPage!.reload();
    await expect(learnerPage!.getByTestId("lesson-shell-root")).toBeVisible();
    const sessions = await parentPage!.request.get(`/api/parent/learners/${learnerId}/focus/browser-sessions`);
    const active = (await responseData(sessions) as { active?: Array<{ id: string }> }).active ?? [];
    expect(active.map((row) => row.id), "the strict session must still be active").toContain(browserFocusSessionId);
  });

  test("learner release request is notified and repeated requests are throttled", async () => {
    const firstResponsePromise = learnerPage!.waitForResponse(
      (response) =>
        response.url().includes(`/api/learn/focus/browser-session/${browserFocusSessionId}/release-request`) &&
        response.request().method() === "POST",
    );
    await learnerPage!.getByTestId("focus-guard-ask-unlock").click();
    const first = await firstResponsePromise;
    expect(first.status()).toBe(200);
    const firstBody = await first.json() as { data?: { throttled?: boolean }; throttled?: boolean };
    expect(firstBody.data?.throttled ?? firstBody.throttled).toBe(false);
    const second = await learnerPage!.request.post(`/api/learn/focus/browser-session/${browserFocusSessionId}/release-request`, { data: { learnerId } });
    expect(second.status()).toBe(200);
    const secondBody = await second.json() as { data?: { throttled?: boolean }; throttled?: boolean };
    expect(secondBody.data?.throttled ?? secondBody.throttled).toBe(true);
    // Guardian release requests are delivered through the web in-app outbox
    // (GET /api/iep/notifications), not the comms-svc parent inbox.
    await expect.poll(async () => {
      const list = await parentPage!.request.get("/api/iep/notifications");
      if (!list.ok()) return false;
      const rows = (await responseData(list)) as Array<{ kind?: string; deepLink?: string | null }>;
      return rows.some(
        (row) => row.kind === "focus_release_requested" && (row.deepLink ?? "").includes(browserFocusSessionId),
      );
    }, { timeout: 15_000 }).toBe(true);
  });

  test("parent Focus Center lists and releases the active browser session", async () => {
    await parentPage!.goto("/parent/focus");
    await expect(parentPage!.locator(`[data-testid="focus-browser-session-row"][data-session-id="${browserFocusSessionId}"]`)).toBeVisible();
    const released = await parentPage!.request.post(`/api/parent/learners/${learnerId}/focus/browser-sessions/${browserFocusSessionId}/release`);
    expect(released.ok()).toBeTruthy();
    ownedFocusSessions.delete(browserFocusSessionId);
    await learnerPage!.reload();
    await expect(learnerPage!.getByTestId("lesson-shell-root")).toBeVisible();
    await expect(learnerPage!.getByTestId("lesson-exit")).toBeVisible();
  });

  test("ordinary save-and-exit mode permits terminal release", async ({}, testInfo) => {
    const policy = await parentPage!.request.put(`/api/parent/learners/${learnerId}/focus/policy`, {
      data: { config: { ...originalPolicy, enabled: true, browserLessonLock: "save_and_exit" } },
    });
    expect(policy.ok()).toBeTruthy();
    // A NEW ordinary-mode session, bound to its own browser Focus session —
    // never the strict session released above.
    const ordinarySessionId = await prepareReadyLesson(learnerPage!, learnerId, testInfo, "save-and-exit");
    expect(ordinarySessionId).not.toBe(lessonSessionId);
    await learnerPage!.goto("/learner/stage/nova");
    await expect(learnerPage!.getByTestId("lesson-shell-root")).toBeVisible({ timeout: 60_000 });
    const ordinaryFocusSessionId = await focusSessionFor(parentPage!, learnerId, ordinarySessionId);
    expect(ordinaryFocusSessionId).not.toBe(browserFocusSessionId);
    ownedFocusSessions.add(ordinaryFocusSessionId);
    await learnerPage!.getByTestId("lesson-exit").click();
    await expect(learnerPage!.getByTestId("focus-guard-save-exit")).toBeVisible();
    await learnerPage!.getByTestId("focus-guard-save-exit").click();
    await expect(learnerPage!).toHaveURL(/\/learner\/stages/, { timeout: 30_000 });
    const terminal = await learnerPage!.request.post(`/api/learn/focus/browser-session/${ordinaryFocusSessionId}/terminal`, {
      data: { learnerId, outcome: "released" },
    });
    expect(terminal.status()).toBe(200);
    ownedFocusSessions.delete(ordinaryFocusSessionId);
  });
});
