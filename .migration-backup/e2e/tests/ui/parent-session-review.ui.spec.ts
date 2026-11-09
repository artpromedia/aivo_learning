import { test, expect, request as apiRequest } from "@playwright/test";
import { authHeaders, expectOk, roleContext, LEARNER_ID } from "../../utils/session";
import { stepAnswerer, submitStep, type LessonStep as Step } from "../../utils/steps";

/**
 * Journey session-review (e2e/journeys/journey-manifest.yaml): after a learner
 * finishes a lesson, the parent's sessions surface lists its summary and the
 * parent opens the per-session review; back returns to the list; an unknown
 * session is an honest not-found; a learner session and another family's
 * parent never reach the review.
 *
 * No interception: the lesson is completed through the app's own
 * in-process lesson-shell routes (/api/lesson-shell/prepare → step answers →
 * /complete), and the parent surfaces read the persisted summary through the
 * same dual transport production uses when learning-svc is not configured.
 */

let appUp = false;
let sessionId = "";

test.beforeAll(async ({ baseURL, browser }) => {
  test.setTimeout(900_000); // lesson completion + warm-up pay every cold compile serially
  const request = await apiRequest.newContext({ baseURL });
  try {
    appUp = await request
      .get("/api/health")
      .then((r) => r.ok())
      .catch(() => false);
    if (!appUp) return;
    // A setup failure here fails the suite: a skip would hide a broken completion path.
    const learner = authHeaders("learner");
    const prep = await expectOk<{ sessionId: string; lesson: { steps: Step[] } }>(
      await request.post("/api/lesson-shell/prepare", {
        headers: learner,
        data: { learnerId: LEARNER_ID, tutorSlug: "nova", startFresh: true },
      }),
    );
    const answerer = await stepAnswerer(request, prep.sessionId);
    for (const step of prep.lesson.steps) {
      const verdict = await submitStep(request, prep.sessionId, step, answerer, {
        headers: learner,
        clientEventId: `e2e-session-review-${prep.sessionId}-${step.id}`,
      });
      if (verdict.completed) break;
    }
    await expectOk(await request.post(`/api/lesson-shell/${prep.sessionId}/complete`, { headers: learner, data: {} }));
    sessionId = prep.sessionId;
    // Warm the dev-server compiles outside the assertion budget (run #3470's
    // shard 7: /parent/sessions + the summaries/lesson-runs routes + the
    // review page stacked past COLD_COMPILE_MS on the loaded runner, and the
    // mid-test recompiles pushed next dev over its memory-restart threshold).
    // Unauthenticated status codes are fine — the compile is the point.
    for (const path of [
      "/parent/sessions",
      `/parent/learners/${LEARNER_ID}/sessions/${encodeURIComponent(sessionId)}`,
      `/api/lesson-shell/summaries/${LEARNER_ID}`,
      `/api/lesson-shell/${encodeURIComponent(sessionId)}/summary`,
      `/api/learner/lesson-runs/${LEARNER_ID}`,
      "/api/parent/learners",
    ]) {
      await request.get(path, { timeout: 120_000 }).catch(() => undefined);
    }
  } finally {
    await request.dispose();
  }
  if (!appUp) return;
  // The unauthenticated GETs above never reach what the signed-in page
  // actually fetches first: /api/account/language-preferences,
  // /api/public/locale-options and the BFF catch-all, each a 37–40s first-hit
  // compile on a cold runner (E2E runs 41912815585 and 41922121125, this
  // lane). The client's read timeout is shorter than that, so the first
  // paint rendered the slow-network ErrorState with no "Lesson summaries"
  // region and the 60s budget expired — twice in a row. Visit both parent
  // surfaces in a real browser so page, API routes and client chunks compile
  // once, revisiting until the summaries region renders; a surface that still
  // shows no region on compiled routes fails the hook as a product signal.
  const context = await roleContext(browser, baseURL!, "parent");
  const page = await context.newPage();
  for (const path of ["/parent/sessions", `/parent/learners/${LEARNER_ID}/sessions/${encodeURIComponent(sessionId)}`]) {
    const expected =
      path === "/parent/sessions"
        ? page.getByRole("region", { name: "Lesson summaries" })
        : page.getByRole("heading", { level: 1, name: "Session review" });
    let warmed = false;
    for (let visit = 1; visit <= 4 && !warmed; visit += 1) {
      await page.goto(path, { timeout: 120_000 });
      await Promise.race([
        expected.first().waitFor({ timeout: 120_000 }),
        page.locator("main [role='alert']").first().waitFor({ timeout: 120_000 }),
      ]).catch(() => undefined);
      warmed = await expected.first().isVisible();
    }
    expect(warmed, `${path} never rendered its content after warm-up visits`).toBeTruthy();
  }
  await context.close();
});
test.beforeEach(() => {
  test.skip(!appUp, "apps/web not reachable (webServer not booted / E2E_BASE_URL down)");
});

// Cold-compile allowance: /parent/sessions, /api/lesson-shell/summaries/[id]
// and the per-session review page each pay a first-hit Next dev-server
// compile (measured 12–17s on a cold CI runner), so the first paints get a
// wider budget than the 15s default.
const COLD_COMPILE_MS = 60_000;

const reviewPath = () => `/parent/learners/${LEARNER_ID}/sessions/${encodeURIComponent(sessionId)}`;

test("the completed lesson is listed on the parent sessions surface and opens its review; back returns to the list", async ({ browser, baseURL }) => {
  test.setTimeout(180_000);
  const context = await roleContext(browser, baseURL!, "parent");
  const page = await context.newPage();
  await page.goto("/parent/sessions");
  const summaries = page.getByRole("region", { name: "Lesson summaries" });
  const link = summaries.locator(`a[href="${reviewPath()}"]`);
  await expect(link).toHaveText(/Review this session/, { timeout: COLD_COMPILE_MS });
  await link.click();

  await expect(page).toHaveURL(new RegExp(`/sessions/${sessionId}$`), { timeout: COLD_COMPILE_MS });
  await expect(page.getByRole("heading", { level: 1, name: "Session review" })).toBeVisible({
    timeout: COLD_COMPILE_MS,
  });
  await expect(page.getByText("We couldn't load this session")).toHaveCount(0);

  await page.getByRole("link", { name: "Back to sessions" }).click();
  await expect(page).toHaveURL(/\/parent\/sessions$/);
  await expect(summaries.locator(`a[href="${reviewPath()}"]`)).toBeVisible();
  await context.close();
});

test("an unknown session id renders the honest not-found state", async ({ browser, baseURL }) => {
  const context = await roleContext(browser, baseURL!, "parent");
  const page = await context.newPage();
  await page.goto(`/parent/learners/${LEARNER_ID}/sessions/00000000-0000-4000-8000-00000000e2e0`);
  // First paint after a Next memory restart pays the review page's compiles
  // again (run 41922121125: the restart landed between this test and the
  // previous one), so it gets the same cold-compile budget as the other
  // first paints in this file; the assertions are unchanged.
  await expect(page.getByText("We couldn't find this session")).toBeVisible({ timeout: COLD_COMPILE_MS });
  await expect(page.getByRole("link", { name: "Back to sessions" })).toBeVisible({ timeout: COLD_COMPILE_MS });
  await context.close();
});

test("a learner session cannot open the parent review surface", async ({ browser, baseURL }) => {
  const context = await roleContext(browser, baseURL!, "learner");
  const page = await context.newPage();
  await page.goto(reviewPath());
  await expect(page.getByText("You don’t have access to this area")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Session review" })).toHaveCount(0);
  await context.close();
});

test("another family's parent fails closed on this learner's session", async ({ browser, baseURL }) => {
  const context = await roleContext(browser, baseURL!, "parent", "session-review-other-family-e2e");
  const page = await context.newPage();
  await page.goto(reviewPath());
  await expect(page.getByRole("heading", { name: "Session review" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "This area is parent-only" })).toBeVisible();
  await context.close();
});
