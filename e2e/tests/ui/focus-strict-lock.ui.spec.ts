import { expect, test, type APIResponse, type Browser, type BrowserContext, type Page, type Response } from "@playwright/test";
import { mintCookie, type Role } from "../../utils/session";
import { nextPrepareOutcome, pathnameOf, type PrepareObservation } from "../../utils/prepare-outcome";

/**
 * Pre-merge real-browser evidence for the Browser Focus lock (D-1).
 *
 * Drives the real `/learner/stage/nova` shell and `/api/learn/focus/**` +
 * `/api/parent/learners/:id/focus/**` routes against the local hermetic web
 * stack (authored lesson, zero model calls; journeys 1–8 use zero route mocks,
 * while journey 9 stubs only GET /api/bff/assessment/api/assessments/accessibility-preferences/**
 * because assessment-svc is not started in this web-only lane).
 *
 * Required local server environment:
 *   AIVO_FEATURE_FOCUS_SESSIONS=1
 *   WEB_TEST_MODE=1
 *   FIXTURE_AUTH_TOKEN=<shared token>
 *
 * Each journey is independent: it writes the Focus policy it needs, opens its
 * own lesson and Focus session, and releases its session(s) in `finally`.
 */

const LEARNER_ID = "liam";
const PARENT_ID = "ppl-sarah";
const TUTOR_SLUG = "nova";
const BROWSER_FOCUS_START_PATH = "/api/learn/focus/browser-session";
const FIXTURE_AUTH_TOKEN = process.env.FIXTURE_AUTH_TOKEN ?? "";

interface FocusStartObservation {
  httpStatus: number;
  code: string | null;
  browserFocusSessionId: string | null;
  sessionRef: string | null;
  replayed: boolean | null;
}

interface ParentSessionRow {
  id: string;
  sessionRef?: string;
  state: string;
  outcome: string | null;
  releaseReason: string | null;
  leftAt?: string | null;
  presence?: { state: "in_lesson" | "last_seen" | "left"; sinceAt: string } | null;
}

const isFocusStartResponse = (response: Response) =>
  response.request().method() === "POST" && pathnameOf(response.url()) === BROWSER_FOCUS_START_PATH;

const SETUP_DEGRADE_CODES = new Set(["SERVICE_UNCONFIGURED", "SERVICE_UNREACHABLE", "SVC_502", "SVC_503"]);

function isSetupDegrade(observed: PrepareObservation): boolean {
  if (observed.reconciled || observed.authority !== "learning-svc") return false;
  const err = observed.envelope?.error;
  const code = err && typeof err === "object" ? (err.code ?? null) : null;
  return observed.httpStatus === 502 || observed.httpStatus === 503 || SETUP_DEGRADE_CODES.has(code ?? "");
}

async function awaitPrepareReady(page: Page, trigger: () => Promise<unknown>): Promise<PrepareObservation> {
  const first = nextPrepareOutcome(page);
  await trigger();
  let observed = await first;
  if (isSetupDegrade(observed)) {
    observed = await nextPrepareOutcome(page, { answerTimeoutMs: 30_000 });
  }
  return observed;
}

async function responseData(response: APIResponse | Response) {
  const json = (await response.json().catch(() => null)) as { data?: unknown } | null;
  return json?.data ?? json;
}

async function observeFocusStart(response: Response): Promise<FocusStartObservation> {
  const json = (await response.json().catch(() => null)) as {
    data?: { session?: { id?: string; sessionRef?: string }; replayed?: boolean };
    error?: { code?: string };
  } | null;
  return {
    httpStatus: response.status(),
    code: json?.error?.code ?? null,
    browserFocusSessionId: json?.data?.session?.id ?? null,
    sessionRef: json?.data?.session?.sessionRef ?? null,
    replayed: json?.data?.replayed ?? null,
  };
}

/**
 * Records the first matching response on a page from the moment of the call,
 * and lets the caller bound the wait from a later point: `within(ms)` waits at
 * most `ms` from when it is called, and returns at once if the response has
 * already arrived.
 */
function firstResponse(page: Page, matches: (response: Response) => boolean) {
  let hit: Response | undefined;
  const onResponse = (response: Response) => {
    if (!hit && matches(response)) hit = response;
  };
  page.on("response", onResponse);
  return {
    cancel() {
      page.off("response", onResponse);
    },
    async within(ms: number, message: string): Promise<Response> {
      try {
        await expect.poll(() => hit !== undefined, { timeout: ms, message }).toBe(true);
        return hit!;
      } finally {
        page.off("response", onResponse);
      }
    },
  };
}

async function authedContext(browser: Browser, baseURL: string, role: Role, userId: string): Promise<BrowserContext> {
  const context = await browser.newContext({ reducedMotion: "reduce" });
  const [name, value] = mintCookie(role, userId).split("=");
  await context.addCookies([{ name, value, url: baseURL, httpOnly: true, sameSite: "Lax" }]);
  return context;
}

async function setFocusPolicy(
  parentContext: BrowserContext,
  lockMode: "strict" | "save_and_exit",
): Promise<Record<string, unknown>> {
  const current = await parentContext.request.get(`/api/parent/learners/${LEARNER_ID}/focus/policy`);
  expect(current.ok(), "parent must be able to read Focus policy").toBeTruthy();
  const currentData = (await responseData(current)) as { config?: Record<string, unknown> } | Record<string, unknown>;
  const existing = ("config" in currentData && currentData.config ? currentData.config : currentData) as Record<
    string,
    unknown
  >;
  const protectedTypes = Array.isArray(existing.protectedSessionTypes)
    ? (existing.protectedSessionTypes as string[])
    : [];
  const nextPolicy = {
    ...existing,
    enabled: true,
    browserLessonLock: lockMode,
    protectedSessionTypes: protectedTypes.includes("tutor_lesson")
      ? protectedTypes
      : [...protectedTypes, "tutor_lesson"],
  };
  const saved = await parentContext.request.put(`/api/parent/learners/${LEARNER_ID}/focus/policy`, {
    data: { config: nextPolicy },
  });
  expect(saved.ok(), `parent must be able to write ${lockMode} Focus policy`).toBeTruthy();
  return existing;
}

async function listParentSessions(
  parentContext: BrowserContext,
): Promise<{ active: ParentSessionRow[]; history: ParentSessionRow[] }> {
  const res = await parentContext.request.get(`/api/parent/learners/${LEARNER_ID}/focus/browser-sessions`);
  expect(res.ok(), "parent must be able to list browser Focus sessions").toBeTruthy();
  const data = (await responseData(res)) as { active?: ParentSessionRow[]; history?: ParentSessionRow[] };
  return { active: data.active ?? [], history: data.history ?? [] };
}

async function releaseAllOwned(parentContext: BrowserContext, ids: Iterable<string>) {
  for (const id of ids) {
    await parentContext.request
      .post(`/api/parent/learners/${LEARNER_ID}/focus/browser-sessions/${id}/release`)
      .catch(() => undefined);
  }
}

async function openFreshLesson(
  learnerPage: Page,
): Promise<{ lessonSessionId: string; browserFocusSessionId: string }> {
  // Listen from before navigation so the start cannot be missed, but start the
  // 60 s clock only once the lesson shell is on screen (F3 / FC-3).
  const focusStart = firstResponse(learnerPage, isFocusStartResponse);
  try {
    let observed = await awaitPrepareReady(learnerPage, () => learnerPage.goto(`/learner/stage/${TUTOR_SLUG}`));
    if (observed.envelope?.status === "resume") {
      observed = await awaitPrepareReady(learnerPage, () =>
        learnerPage.getByTestId("lesson-resume-start-fresh").click(),
      );
    }
    expect(observed.httpStatus, "local lesson-shell prepare must succeed").toBeLessThan(400);
    expect(observed.envelope?.status, "local lesson-shell prepare must answer ready").toBe("ready");
    expect(observed.envelope?.sessionId, "ready prepare must carry a sessionId").toBeTruthy();
    const lessonSessionId = observed.envelope!.sessionId!;

    await expect(learnerPage.getByTestId("lesson-shell-root")).toBeVisible({ timeout: 60_000 });
    await expect(learnerPage.getByTestId("lesson-exit")).toBeVisible({ timeout: 60_000 });

    const focusStartRes = await focusStart.within(
      60_000,
      "useBrowserFocusSession must POST a browser Focus start after the lesson shell is visible",
    );
    const focusObserved = await observeFocusStart(focusStartRes);
    expect(
      focusObserved.httpStatus,
      `POST ${BROWSER_FOCUS_START_PATH} answered HTTP ${focusObserved.httpStatus} ${focusObserved.code ?? ""} ` +
        "(ensure AIVO_FEATURE_FOCUS_SESSIONS=1, WEB_TEST_MODE=1, and FIXTURE_AUTH_TOKEN are set)",
    ).toBeLessThan(400);
    expect(focusObserved.browserFocusSessionId, "accepted start must carry a browser Focus session id").toBeTruthy();
    if (focusObserved.sessionRef !== null) {
      expect(focusObserved.sessionRef, "browser Focus session must bind to the active lesson session").toBe(
        lessonSessionId,
      );
    }
    return { lessonSessionId, browserFocusSessionId: focusObserved.browserFocusSessionId! };
  } finally {
    focusStart.cancel();
  }
}

test.describe("browser Focus strict lock (hermetic pre-merge)", () => {
  // Cold dev compiles of /learner/stage/nova and /parent/focus can take >60s.
  test.setTimeout(180_000);

  test.beforeAll(async ({ request }) => {
    test.setTimeout(900_000);
    const healthDeadline = Date.now() + 120_000;
    let up = false;
    for (;;) {
      try {
        up = (await request.get("/api/health", { timeout: 15_000 })).ok();
      } catch {
        up = false;
      }
      if (up || Date.now() >= healthDeadline) break;
      await new Promise((r) => setTimeout(r, 2_000));
    }
    expect(up, "apps/web must be reachable at /api/health").toBe(true);

    expect(
      FIXTURE_AUTH_TOKEN.length > 0,
      "FIXTURE_AUTH_TOKEN (with WEB_TEST_MODE=1 and AIVO_FEATURE_FOCUS_SESSIONS=1) is required to seed Focus entitlement locally",
    ).toBe(true);

    // Warm dev routes before the per-test budgets start, and project the
    // learner's Focus entitlement through the app's own fixture route.
    const learnerHeaders = { cookie: mintCookie("learner", LEARNER_ID) };
    const parentHeaders = { cookie: mintCookie("parent", PARENT_ID) };
    const warmupRoutes: Array<[string, Record<string, string>, number]> = [
      [`/learner/stage/${TUTOR_SLUG}`, learnerHeaders, 200],
      [`/parent/focus?learner=${LEARNER_ID}`, parentHeaders, 200],
      [`/api/parent/learners/${LEARNER_ID}/focus/policy`, parentHeaders, 200],
      [`/api/parent/learners/${LEARNER_ID}/focus/browser-sessions`, parentHeaders, 200],
      ["/api/learn/focus/browser-session", learnerHeaders, 405],
    ];
    for (const [route, headers, expectedStatus] of warmupRoutes) {
      const res = await request.get(route, { headers, timeout: 180_000 });
      expect(res.status(), `warmup ${route}`).toBe(expectedStatus);
    }

    // Compile-only warm-up for the routes the journeys reach mid-test. On a
    // cold CI dev server each first compile took 5 to 20 s (run 48571545740:
    // journey 4 timed out behind /learner/stages and the parent page's data
    // routes). Only "the server answered" is asserted here; the journeys assert
    // the behaviour. A GET on a POST-only route answers 405 and still compiles it.
    const warmupId = "00000000-0000-4000-8000-000000000000";
    const compileOnly: Array<[string, Record<string, string>]> = [
      ["/learner/stages", learnerHeaders],
      ["/api/learner/stage-config", learnerHeaders],
      ["/api/lesson-shell/prepare", learnerHeaders],
      [`/api/learn/focus/session?learnerId=${LEARNER_ID}`, learnerHeaders],
      [`/api/learn/focus/browser-session/${warmupId}/reconcile`, learnerHeaders],
      [`/api/learn/focus/browser-session/${warmupId}/terminal`, learnerHeaders],
      [`/api/learn/focus/browser-session/${warmupId}/release-request`, learnerHeaders],
      [`/api/learn/focus/browser-session/${warmupId}/left`, learnerHeaders],
      [`/api/lesson-shell/${warmupId}/pause`, learnerHeaders],
      ["/api/parent/learners", parentHeaders],
      [`/api/parent/learners/${LEARNER_ID}/focus/entitlement`, parentHeaders],
      [`/api/parent/learners/${LEARNER_ID}/focus/devices`, parentHeaders],
      [`/api/parent/learners/${LEARNER_ID}/focus/sessions`, parentHeaders],
      [`/api/parent/learners/${LEARNER_ID}/focus/pairing`, parentHeaders],
      [`/api/parent/learners/${LEARNER_ID}/focus/browser-sessions/${warmupId}/release`, parentHeaders],
      ["/api/public/locale-options?displayLocale=en", parentHeaders],
      ["/api/account/language-preferences", parentHeaders],
      ["/api/iep/notifications", parentHeaders],
    ];
    for (const [route, headers] of compileOnly) {
      const res = await request.get(route, { headers, timeout: 180_000 });
      expect(res.status(), `compile warm-up ${route}`).toBeLessThan(500);
    }
    // Compile the BFF proxy route too; in local hermetic mode learning-svc is
    // unconfigured so the proxy answers 503 before dual() degrades to web-local.
    const bffWarm = await request.get("/api/bff/learning/api/learning/lesson-shell/prepare", {
      headers: learnerHeaders,
      timeout: 180_000,
    });
    expect(
      bffWarm.status() < 500 || bffWarm.status() === 503,
      `compile warm-up /api/bff/learning/api/learning/lesson-shell/prepare answered ${bffWarm.status()}`,
    ).toBe(true);

    const grantRes = await request.post("/api/e2e-fixtures/focus-entitlement", {
      headers: {
        "content-type": "application/json",
        "x-fixture-auth": FIXTURE_AUTH_TOKEN,
      },
      data: { learnerId: LEARNER_ID },
      timeout: 60_000,
    });
    expect(
      grantRes.status(),
      "POST /api/e2e-fixtures/focus-entitlement must return 200 (ensure WEB_TEST_MODE=1 and matching FIXTURE_AUTH_TOKEN)",
    ).toBe(200);
    const grantBody = (await grantRes.json()) as { granted?: boolean };
    expect(grantBody.granted, "seeded Focus entitlement must resolve as granted").toBe(true);
  });

  test("1. strict mode: Exit shows the guard card with ask-a-grown-up and no save-and-exit", async ({
    browser,
    baseURL,
  }) => {
    const parentCtx = await authedContext(browser, baseURL!, "parent", PARENT_ID);
    const learnerCtx = await authedContext(browser, baseURL!, "learner", LEARNER_ID);
    const owned = new Set<string>();
    try {
      await setFocusPolicy(parentCtx, "strict");
      const learnerPage = await learnerCtx.newPage();
      const { browserFocusSessionId } = await openFreshLesson(learnerPage);
      owned.add(browserFocusSessionId);

      await learnerPage.getByTestId("lesson-exit").click();
      await expect(learnerPage.getByTestId("focus-guard-card")).toBeVisible();
      await expect(learnerPage.getByTestId("focus-guard-ask-unlock")).toBeVisible();
      await expect(learnerPage.getByTestId("focus-guard-save-exit")).toHaveCount(0);
    } finally {
      await releaseAllOwned(parentCtx, owned);
      await learnerCtx.close();
      await parentCtx.close();
    }
  });

  test("2. strict mode: learner terminal answers 409 STRICT_LOCKED and parent still lists session active", async ({
    browser,
    baseURL,
  }) => {
    const parentCtx = await authedContext(browser, baseURL!, "parent", PARENT_ID);
    const learnerCtx = await authedContext(browser, baseURL!, "learner", LEARNER_ID);
    const owned = new Set<string>();
    try {
      await setFocusPolicy(parentCtx, "strict");
      const learnerPage = await learnerCtx.newPage();
      const { browserFocusSessionId } = await openFreshLesson(learnerPage);
      owned.add(browserFocusSessionId);

      const response = await learnerPage.request.post(
        `/api/learn/focus/browser-session/${browserFocusSessionId}/terminal`,
        { data: { learnerId: LEARNER_ID, outcome: "released" } },
      );
      expect(response.status()).toBe(409);
      expect(await response.json()).toMatchObject({ status: "error", error: { code: "STRICT_LOCKED" } });

      const sessions = await listParentSessions(parentCtx);
      expect(sessions.active.map((row) => row.id)).toContain(browserFocusSessionId);
    } finally {
      await releaseAllOwned(parentCtx, owned);
      await learnerCtx.close();
      await parentCtx.close();
    }
  });

  test("3. release request notifies once and a second request is throttled", async ({ browser, baseURL }) => {
    const parentCtx = await authedContext(browser, baseURL!, "parent", PARENT_ID);
    const learnerCtx = await authedContext(browser, baseURL!, "learner", LEARNER_ID);
    const owned = new Set<string>();
    try {
      await setFocusPolicy(parentCtx, "strict");
      const learnerPage = await learnerCtx.newPage();
      const { browserFocusSessionId } = await openFreshLesson(learnerPage);
      owned.add(browserFocusSessionId);

      await learnerPage.getByTestId("lesson-exit").click();
      await expect(learnerPage.getByTestId("focus-guard-card")).toBeVisible();

      const firstPromise = learnerPage.waitForResponse(
        (res) =>
          res.request().method() === "POST" &&
          pathnameOf(res.url()) === `${BROWSER_FOCUS_START_PATH}/${browserFocusSessionId}/release-request`,
      );
      await learnerPage.getByTestId("focus-guard-ask-unlock").click();
      const first = await firstPromise;
      expect(first.status()).toBe(200);
      const firstBody = (await first.json()) as {
        data?: { throttled?: boolean; notified?: boolean };
        throttled?: boolean;
        notified?: boolean;
      };
      expect(firstBody.data?.throttled ?? firstBody.throttled).toBe(false);
      expect(firstBody.data?.notified ?? firstBody.notified).toBe(true);

      const second = await learnerPage.request.post(
        `${BROWSER_FOCUS_START_PATH}/${browserFocusSessionId}/release-request`,
        { data: { learnerId: LEARNER_ID } },
      );
      expect(second.status()).toBe(200);
      const secondBody = (await second.json()) as { data?: { throttled?: boolean }; throttled?: boolean };
      expect(secondBody.data?.throttled ?? secondBody.throttled).toBe(true);

      await expect
        .poll(
          async () => {
            const list = await parentCtx.request.get("/api/iep/notifications");
            if (!list.ok()) return false;
            const rows = (await responseData(list)) as Array<{ kind?: string; deepLink?: string | null }>;
            return rows.some(
              (row) => row.kind === "focus_release_requested" && (row.deepLink ?? "").includes(browserFocusSessionId),
            );
          },
          { timeout: 15_000 },
        )
        .toBe(true);
    } finally {
      await releaseAllOwned(parentCtx, owned);
      await learnerCtx.close();
      await parentCtx.close();
    }
  });

  test("4. parent releases; on visibilitychange reconcile the guard card comes down and Exit leaves the lesson", async ({
    browser,
    baseURL,
  }) => {
    const parentCtx = await authedContext(browser, baseURL!, "parent", PARENT_ID);
    const learnerCtx = await authedContext(browser, baseURL!, "learner", LEARNER_ID);
    const owned = new Set<string>();
    try {
      await setFocusPolicy(parentCtx, "strict");
      const learnerPage = await learnerCtx.newPage();
      const { browserFocusSessionId } = await openFreshLesson(learnerPage);
      owned.add(browserFocusSessionId);

      // Open the strict guard card so we prove the product takes it down on reconcile.
      await learnerPage.getByTestId("lesson-exit").click();
      await expect(learnerPage.getByTestId("focus-guard-card")).toBeVisible();

      const parentPage = await parentCtx.newPage();
      await parentPage.goto(`/parent/focus?learner=${encodeURIComponent(LEARNER_ID)}`);
      await expect(
        parentPage.locator(`[data-testid="focus-browser-session-row"][data-session-id="${browserFocusSessionId}"]`),
      ).toBeVisible({ timeout: 30_000 });

      const released = await parentCtx.request.post(
        `/api/parent/learners/${LEARNER_ID}/focus/browser-sessions/${browserFocusSessionId}/release`,
      );
      expect(released.ok()).toBeTruthy();
      owned.delete(browserFocusSessionId);

      await expect
        .poll(async () => (await listParentSessions(parentCtx)).active.map((row) => row.id), { timeout: 15_000 })
        .not.toContain(browserFocusSessionId);

      const reconciled = learnerPage.waitForResponse(
        (res) =>
          res.request().method() === "POST" &&
          pathnameOf(res.url()) === `${BROWSER_FOCUS_START_PATH}/${browserFocusSessionId}/reconcile`,
        { timeout: 30_000 },
      );
      await learnerPage.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
      const reconcileRes = await reconciled;
      expect(reconcileRes.status()).toBe(200);
      const reconciledSession = (
        (await responseData(reconcileRes)) as { session?: ParentSessionRow }
      ).session;
      expect(reconciledSession).toMatchObject({
        id: browserFocusSessionId,
        state: "settled",
        outcome: "released",
        releaseReason: "adult_release",
      });

      await expect(learnerPage.getByTestId("focus-guard-card")).toHaveCount(0, { timeout: 30_000 });
      await learnerPage.getByTestId("lesson-exit").click();
      await expect(learnerPage).toHaveURL(/\/learner\/stages/, { timeout: 30_000 });
    } finally {
      await releaseAllOwned(parentCtx, owned);
      await learnerCtx.close();
      await parentCtx.close();
    }
  });

  test("5. save-and-exit mode: the guard card offers save-and-exit and the session settles", async ({
    browser,
    baseURL,
  }) => {
    const parentCtx = await authedContext(browser, baseURL!, "parent", PARENT_ID);
    const learnerCtx = await authedContext(browser, baseURL!, "learner", LEARNER_ID);
    const owned = new Set<string>();
    try {
      await setFocusPolicy(parentCtx, "save_and_exit");
      const learnerPage = await learnerCtx.newPage();
      const { browserFocusSessionId } = await openFreshLesson(learnerPage);
      owned.add(browserFocusSessionId);

      await learnerPage.getByTestId("lesson-exit").click();
      await expect(learnerPage.getByTestId("focus-guard-card")).toBeVisible();
      await expect(learnerPage.getByTestId("focus-guard-save-exit")).toBeVisible();
      await learnerPage.getByTestId("focus-guard-save-exit").click();
      await expect(learnerPage).toHaveURL(/\/learner\/stages/, { timeout: 30_000 });

      owned.delete(browserFocusSessionId);
      const after = await listParentSessions(parentCtx);
      expect(after.active.map((row) => row.id)).not.toContain(browserFocusSessionId);
      expect(after.history.find((row) => row.id === browserFocusSessionId)).toMatchObject({
        state: "settled",
        outcome: "released",
      });
    } finally {
      await releaseAllOwned(parentCtx, owned);
      await learnerCtx.close();
      await parentCtx.close();
    }
  });

  test("6. reload in strict mode: tab stays bound to an active session and any replaced predecessor is recorded", async ({
    browser,
    baseURL,
  }) => {
    const parentCtx = await authedContext(browser, baseURL!, "parent", PARENT_ID);
    const learnerCtx = await authedContext(browser, baseURL!, "learner", LEARNER_ID);
    const owned = new Set<string>();
    try {
      await setFocusPolicy(parentCtx, "strict");
      const learnerPage = await learnerCtx.newPage();
      const initial = await openFreshLesson(learnerPage);
      owned.add(initial.browserFocusSessionId);

      const focusStart = firstResponse(learnerPage, isFocusStartResponse);
      try {
        let observed = await awaitPrepareReady(learnerPage, () => learnerPage.reload());
        if (observed.envelope?.status === "resume") {
          observed = await awaitPrepareReady(learnerPage, () =>
            learnerPage.getByTestId("lesson-resume-keep-going").click(),
          );
        }
        expect(observed.httpStatus).toBeLessThan(400);
        expect(observed.envelope?.status).toBe("ready");
        await expect(learnerPage.getByTestId("lesson-exit")).toBeVisible({ timeout: 60_000 });

        const reboundRes = await focusStart.within(
          60_000,
          "reloaded lesson never posted a browser Focus start after the shell was visible",
        );
        const rebound = await observeFocusStart(reboundRes);
        expect(rebound.httpStatus).toBeLessThan(400);
        expect(rebound.browserFocusSessionId).toBeTruthy();
        owned.add(rebound.browserFocusSessionId!);

        const afterReload = await listParentSessions(parentCtx);
        expect(afterReload.active.map((row) => row.id)).toContain(rebound.browserFocusSessionId!);
        if (rebound.browserFocusSessionId !== initial.browserFocusSessionId) {
          const predecessor = [...afterReload.active, ...afterReload.history].find(
            (row) => row.id === initial.browserFocusSessionId,
          );
          expect(predecessor).toBeTruthy();
          expect(predecessor).toMatchObject({
            state: "settled",
            outcome: "superseded",
            releaseReason: "session_end",
          });
        }
      } finally {
        focusStart.cancel();
      }
    } finally {
      await releaseAllOwned(parentCtx, owned);
      await learnerCtx.close();
      await parentCtx.close();
    }
  });

  test("7. second tab for the same lesson: newer tab owns the session and older tab stands down via BroadcastChannel", async ({
    browser,
    baseURL,
  }) => {
    const parentCtx = await authedContext(browser, baseURL!, "parent", PARENT_ID);
    const learnerCtx = await authedContext(browser, baseURL!, "learner", LEARNER_ID);
    const owned = new Set<string>();
    try {
      // Save-and-exit mode allows the older tab's BroadcastChannel stand-down
      // (`settleBrowserFocusSession(..., "released")`) to settle on the server
      // so the parent's active list reflects the single winning tab.
      await setFocusPolicy(parentCtx, "save_and_exit");

      const olderTab = await learnerCtx.newPage();
      const first = await openFreshLesson(olderTab);
      owned.add(first.browserFocusSessionId);

      // Advance past welcome so a second tab receives a resume offer for the
      // exact same lesson sessionRef.
      const startBtn = olderTab.getByTestId("lesson-start");
      if (await startBtn.isVisible().catch(() => false)) {
        await startBtn.click();
        await expect(olderTab.getByTestId("lesson-step-counter")).toHaveCount(1, { timeout: 60_000 });
      }

      // Listen from before the newer tab exists so the stand-down cannot be
      // missed, but start its 30 s clock only once the newer tab has claimed
      // the session. The clock used to start here, before the newer tab had
      // even navigated, so a slow dev server spent the whole window on page
      // load and the journey failed before the claim was sent (run 48603095886).
      const olderStandDown = firstResponse(
        olderTab,
        (res) =>
          res.request().method() === "POST" &&
          pathnameOf(res.url()) === `${BROWSER_FOCUS_START_PATH}/${first.browserFocusSessionId}/terminal`,
      );

      // Same BrowserContext shares BroadcastChannel("aivo-focus") on the same
      // origin while giving the new tab its own sessionStorage (new browserContextId).
      const newerTab = await learnerCtx.newPage();
      const newerFocusStart = firstResponse(newerTab, isFocusStartResponse);
      try {
        let observed = await awaitPrepareReady(newerTab, () => newerTab.goto(`/learner/stage/${TUTOR_SLUG}`));
        if (observed.envelope?.status === "resume") {
          observed = await awaitPrepareReady(newerTab, () =>
            newerTab.getByTestId("lesson-resume-keep-going").click(),
          );
        }
        expect(observed.httpStatus).toBeLessThan(400);
        expect(observed.envelope?.status).toBe("ready");
        expect(observed.envelope?.sessionId, "newer tab must attach to the same lesson session").toBe(
          first.lessonSessionId,
        );

        // The lesson is ready in the newer tab; its Focus start follows within the minute.
        const newerStart = await observeFocusStart(
          await newerFocusStart.within(60_000, "newer tab never started a browser Focus session"),
        );
        expect(newerStart.httpStatus).toBeLessThan(400);
        expect(newerStart.browserFocusSessionId).toBeTruthy();
        expect(newerStart.browserFocusSessionId).not.toBe(first.browserFocusSessionId);
        owned.add(newerStart.browserFocusSessionId!);

        // Older tab must receive the BroadcastChannel claim and settle its session.
        const standDownRes = await olderStandDown.within(
          30_000,
          "older tab never settled its session after the newer tab claimed the lesson",
        );
        expect(standDownRes.status()).toBe(200);
        owned.delete(first.browserFocusSessionId);

        await expect
          .poll(async () => (await listParentSessions(parentCtx)).active.map((row) => row.id), { timeout: 15_000 })
          .toContain(newerStart.browserFocusSessionId!);
        await expect
          .poll(async () => (await listParentSessions(parentCtx)).active.map((row) => row.id), { timeout: 15_000 })
          .not.toContain(first.browserFocusSessionId);

        // Newer tab owns the Focus guard for this lesson.
        await expect(newerTab.getByTestId("lesson-exit")).toBeVisible({ timeout: 60_000 });
        await newerTab.getByTestId("lesson-exit").click();
        await expect(newerTab.getByTestId("focus-guard-card")).toBeVisible();
      } finally {
        newerFocusStart.cancel();
        olderStandDown.cancel();
      }
    } finally {
      await releaseAllOwned(parentCtx, owned);
      await learnerCtx.close();
      await parentCtx.close();
    }
  });

  test("8. learner closes the tab: parent row turns Left the lesson and one focus_learner_left notice is queued", async ({
    browser,
    baseURL,
  }) => {
    const parentCtx = await authedContext(browser, baseURL!, "parent", PARENT_ID);
    const learnerCtx = await authedContext(browser, baseURL!, "learner", LEARNER_ID);
    const owned = new Set<string>();
    try {
      await setFocusPolicy(parentCtx, "strict");
      const learnerPage = await learnerCtx.newPage();
      const { browserFocusSessionId } = await openFreshLesson(learnerPage);
      owned.add(browserFocusSessionId);

      // Confirm the session starts with active in-lesson presence before closing.
      await expect
        .poll(
          async () =>
            (await listParentSessions(parentCtx)).active.find((row) => row.id === browserFocusSessionId)?.presence
              ?.state ?? null,
          { timeout: 15_000 },
        )
        .toBe("in_lesson");

      // Closing the tab fires pagehide, which sends the /left beacon.
      await learnerPage.close({ runBeforeUnload: true });

      // The /left beacon records leftAt without settling the session; once the
      // real 60 s BROWSER_LEAVE_GRACE_MS elapses, server reads mark presence
      // "left" and lazily queue exactly one focus_learner_left notice.
      await expect
        .poll(
          async () =>
            Boolean(
              (await listParentSessions(parentCtx)).active.find((row) => row.id === browserFocusSessionId)?.leftAt,
            ),
          { timeout: 15_000, message: "closing the learner tab must record leftAt via the pagehide beacon" },
        )
        .toBe(true);

      await expect
        .poll(
          async () =>
            (await listParentSessions(parentCtx)).active.find((row) => row.id === browserFocusSessionId)?.presence
              ?.state ?? null,
          {
            timeout: 75_000,
            intervals: [5_000],
            message: "browser Focus session presence must turn left once BROWSER_LEAVE_GRACE_MS elapses",
          },
        )
        .toBe("left");

      const parentPage = await parentCtx.newPage();
      await parentPage.goto(`/parent/focus?learner=${encodeURIComponent(LEARNER_ID)}`);
      const row = parentPage.locator(
        `[data-testid="focus-browser-session-row"][data-session-id="${browserFocusSessionId}"]`,
      );
      await expect(row).toBeVisible({ timeout: 30_000 });
      const presenceBadge = row.getByTestId("focus-browser-session-presence");
      await expect(presenceBadge).toHaveAttribute("data-presence", "left");
      await expect(presenceBadge).toContainText("Left the lesson");

      // Exactly one focus_learner_left notification is queued for this episode.
      const notifRes = await parentCtx.request.get("/api/iep/notifications");
      expect(notifRes.ok()).toBeTruthy();
      const rows = (await responseData(notifRes)) as Array<{
        kind?: string;
        payload?: { browserSessionId?: string } | null;
      }>;
      const matches = rows.filter(
        (n) => n.kind === "focus_learner_left" && n.payload?.browserSessionId === browserFocusSessionId,
      );
      expect(matches, "exactly one focus_learner_left notification must be queued for the closed tab").toHaveLength(1);
    } finally {
      await releaseAllOwned(parentCtx, owned);
      await learnerCtx.close();
      await parentCtx.close();
    }
  });

  test("9. switch-only access: GuardInterceptCard portals inside learner access root and every action is operable via switch scanning (F12)", async ({
    browser,
    baseURL,
  }) => {
    const parentCtx = await authedContext(browser, baseURL!, "parent", PARENT_ID);
    const learnerCtx = await authedContext(browser, baseURL!, "learner", LEARNER_ID);
    const owned = new Set<string>();
    const scanToAndActivate = async (page: Page, testId: string, scope: Pick<Page, "locator"> = page) => {
      for (let i = 0; i < 40; i += 1) {
        const highlighted = await scope
          .locator(`[data-testid="${testId}"]`)
          .first()
          .getAttribute("data-aac-highlighted")
          .catch(() => null);
        if (highlighted === "true") {
          await page.keyboard.press("Space");
          return;
        }
        await page.keyboard.press("ArrowRight");
      }
      throw new Error(`switch scanner never reached target ${testId}`);
    };
    try {
      await setFocusPolicy(parentCtx, "strict");
      const enableSwitchAndSensoryProfile = async (page: Page) => {
        await page.addInitScript((learnerId: string) => {
          window.localStorage.setItem(`aivo.calm.dimEverything.v1:${learnerId}`, "1");
        }, LEARNER_ID);
        // Supply the learner's persisted strict-schema AccessibilityProfile
        // (switch_2 + reducedMotion + dyslexiaFriendlyFont) when assessment-svc
        // is not running in this web-only lane.
        await page.route("**/api/bff/assessment/api/assessments/accessibility-preferences/**", async (route) => {
          await route.fulfill({
            status: 200,
            contentType: "application/json",
            body: JSON.stringify({
              prefs: {
                aacEnabled: true,
                aacInputMethod: "switch_2",
                aacScanDelayMs: 600,
                reducedMotion: true,
                dyslexiaFriendlyFont: true,
              },
            }),
          });
        });
      };

      const learnerPage = await learnerCtx.newPage();
      await enableSwitchAndSensoryProfile(learnerPage);

      const strict = await openFreshLesson(learnerPage);
      owned.add(strict.browserFocusSessionId);

      // Open GuardInterceptCard in strict mode and confirm it portals INSIDE
      // the learner access root so low stimulation, reduced motion, and
      // reading font apply (FD-13).
      await learnerPage.getByTestId("lesson-exit").click();
      const card = learnerPage.getByTestId("focus-guard-card");
      await expect(card).toBeVisible();
      const insideAccessRoot = await card.evaluate((el) =>
        Boolean(
          el.closest(
            '[data-low-stimulation="true"][data-learner-reading-surface="dyslexia"].shell-reduced-motion',
          ),
        ),
      );
      expect(insideAccessRoot, "GuardInterceptCard must portal inside the learner access root").toBe(true);

      // Activate Ask unlock via switch scanning alone (ArrowRight + Space).
      const unlockPromise = learnerPage.waitForResponse(
        (res) =>
          res.request().method() === "POST" &&
          pathnameOf(res.url()) === `${BROWSER_FOCUS_START_PATH}/${strict.browserFocusSessionId}/release-request`,
      );
      await scanToAndActivate(learnerPage, "focus-guard-ask-unlock", card);
      expect((await unlockPromise).status()).toBe(200);
      await expect(card.locator('p[role="status"]')).toContainText("Your grown-up can see your request");

      // Activate Get my adult via switch scanning alone and verify the notify POST fires.
      const notifyReqPromise = learnerPage.waitForRequest(
        (req) =>
          req.method() === "POST" &&
          pathnameOf(req.url()) === "/api/bff/family/api/family/notify",
      );
      await scanToAndActivate(learnerPage, "emergency-assist-button", card);
      const notifyReq = await notifyReqPromise;
      expect(notifyReq.postDataJSON()).toMatchObject({
        learnerId: LEARNER_ID,
        reason: "get_my_adult",
      });

      // Activate Keep going via switch scanning alone to dismiss the guard.
      await scanToAndActivate(learnerPage, "focus-guard-keep-going", card);
      await expect(card).toHaveCount(0);

      // Reopen the guard and activate Calm corner via switch scanning alone.
      await learnerPage.getByTestId("lesson-exit").click();
      await expect(card).toBeVisible();
      await scanToAndActivate(learnerPage, "focus-calm-corner", card);
      await expect(learnerPage).toHaveURL(/\/learner\/calm/, { timeout: 30_000 });

      // Switch to save-and-exit mode and activate Save & exit via switch scanning.
      await releaseAllOwned(parentCtx, owned);
      owned.clear();
      await setFocusPolicy(parentCtx, "save_and_exit");
      const ordinaryPage = await learnerCtx.newPage();
      await enableSwitchAndSensoryProfile(ordinaryPage);
      const ordinary = await openFreshLesson(ordinaryPage);
      owned.add(ordinary.browserFocusSessionId);
      await ordinaryPage.getByTestId("lesson-exit").click();
      const ordinaryCard = ordinaryPage.getByTestId("focus-guard-card");
      await expect(ordinaryCard).toBeVisible();
      await scanToAndActivate(ordinaryPage, "focus-guard-ask-adult", ordinaryCard);
      await expect(ordinaryCard.locator('p[role="status"]')).not.toBeEmpty();
      await scanToAndActivate(ordinaryPage, "focus-guard-save-exit", ordinaryCard);
      await expect(ordinaryPage).toHaveURL(/\/learner\/stages/, { timeout: 30_000 });
      owned.delete(ordinary.browserFocusSessionId);
    } finally {
      await releaseAllOwned(parentCtx, owned);
      await learnerCtx.close();
      await parentCtx.close();
    }
  });
});
