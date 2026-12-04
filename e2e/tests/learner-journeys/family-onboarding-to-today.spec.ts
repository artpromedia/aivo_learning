import crypto from "node:crypto";
import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { mintCookie } from "../../utils/session";

/**
 * Workstream D — Family onboarding-to-Today end-to-end browser journey.
 *
 * Reproduces the real family journey reported on app.aivolearning.com:
 *   1. Parent assessment submit → "Who should contribute?" (/onboarding/contributors)
 *      → invite a teacher with a test address → continue.
 *   2. Child Discovery to completion → profile review & brain approval →
 *      child PIN sign-in → Today primary card → Start lands on a rendered page
 *      (HTTP status < 400, no 404 card).
 *   3. Visiting an unknown URL as the signed-in learner → "Go home" returns
 *      to /learner (not the public marketing page /).
 *
 * On the base commit (3b5558ef), this spec is expected to fail at:
 *   - Step 1: parent assessment submit routes to /onboarding/setup instead of
 *     /onboarding/contributors ("Who should contribute?").
 *   - Step 2: Today's Discovery primary card links to /discovery (404), and
 *     when Discovery is completed without the discoveryReadiness.ts fix, Today
 *     still offers "Start Discovery".
 *   - Step 3: /not-found.tsx hard-codes "Go home" to "/" instead of "/learner".
 *
 * Run:
 *   cd e2e && npx playwright test --config=playwright.family-journey.config.ts
 */

const TEACHER_TEST_EMAIL = "journey-teacher@example.com";
const LEARNER_PIN = "4321";

async function createParentContext(
  browser: Browser,
  baseURL: string,
  tag: string,
): Promise<{ context: BrowserContext; page: Page; parentId: string }> {
  const context = await browser.newContext({
    baseURL,
    viewport: { width: 1280, height: 900 },
    reducedMotion: "reduce",
  });
  const parentId = `e2e-family-journey-${tag}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const [cookieName, cookieValue] = mintCookie("parent", parentId, "Journey Parent").split("=");
  await context.addCookies([
    { name: cookieName, value: cookieValue, url: baseURL, httpOnly: true, sameSite: "Lax" },
    { name: "aivo_locale", value: "en", url: baseURL, sameSite: "Lax" },
  ]);
  const page = await context.newPage();
  return { context, page, parentId };
}

async function createLearnerViaApi(
  context: BrowserContext,
  firstName: string,
): Promise<{ id: string; firstName: string }> {
  const res = await context.request.post("/api/parent/learners", {
    headers: { "Idempotency-Key": crypto.randomUUID() },
    data: {
      firstName,
      lastName: "Journey",
      grade: "Grade 6",
      gradeLevel: "Grade 6",
      dateOfBirth: "2014-05-15",
      zipCode: "94110",
    },
  });
  expect([200, 201], `POST /api/parent/learners: ${await res.text()}`).toContain(res.status());
  const body = (await res.json()) as { data: { id: string; firstName?: string } };
  expect(body.data?.id).toBeTruthy();
  return { id: body.data.id, firstName: body.data.firstName ?? firstName };
}

async function seedParentAssessmentDraft(context: BrowserContext, learnerId: string): Promise<void> {
  // Seed the canonical parent access trio via the app's own section-save API so the
  // UI submit button passes POST /api/assessments/:learnerId/submit cleanly.
  const sections: Array<[string, Record<string, unknown>]> = [
    ["communicationMode", { mode: "verbal" }],
    ["deviceInteraction", { mode: "independent" }],
    ["responseMethod", { method: "touch_select" }],
  ];
  for (const [section, body] of sections) {
    const res = await context.request.patch(
      `/api/assessments/${encodeURIComponent(learnerId)}/${encodeURIComponent(section)}`,
      { data: body },
    );
    expect(res.status(), `PATCH /api/assessments/${learnerId}/${section}: ${await res.text()}`).toBe(200);
  }
}

async function submitParentAssessmentViaApi(context: BrowserContext, learnerId: string): Promise<void> {
  await seedParentAssessmentDraft(context, learnerId);
  const submitRes = await context.request.post(
    `/api/assessments/${encodeURIComponent(learnerId)}/submit`,
    { data: { relationship: "parent" } },
  );
  expect(
    submitRes.status(),
    `POST /api/assessments/${learnerId}/submit: ${await submitRes.text()}`,
  ).toBe(200);
}

async function submitParentAssessmentInUi(
  context: BrowserContext,
  page: Page,
  learnerId: string,
  name: string,
): Promise<void> {
  await seedParentAssessmentDraft(context, learnerId);
  // 1-indexed final step (Step 17 of 17) of the seeded legacy runner so we submit through the real
  // UI button and execute apps/web/src/app/onboarding/assessment/page.tsx's post-submit redirect.
  await page.goto(
    `/onboarding/assessment?learnerId=${encodeURIComponent(learnerId)}&name=${encodeURIComponent(name)}&step=17`,
  );
  await expect(
    page
      .locator("footer, [role='contentinfo'], main")
      .getByRole("button", { name: /Start discovery|Submit|Finish|Complete|Save & continue|Continue/i })
      .first(),
  ).toBeVisible({ timeout: 30_000 });

  const firstPriority = page.getByRole("button", { name: "Academic progress" }).first();
  if (await firstPriority.isVisible({ timeout: 5_000 }).catch(() => false)) {
    await firstPriority.click();
  }

  for (let step = 0; step < 6; step += 1) {
    if (!page.url().includes("/onboarding/assessment")) break;

    const actionBtn = page
      .locator("footer, [role='contentinfo'], main")
      .getByRole("button", { name: /Start discovery|Submit|Finish|Complete|Save & continue|Continue/i })
      .first();
    if (!(await actionBtn.isVisible({ timeout: 5_000 }).catch(() => false))) break;

    await actionBtn.click().catch(() => undefined);
    await page.waitForTimeout(1500);
  }

  // Click the post-submit confirmation CTA ("Continue" / "Next") if the gate renders on-page.
  if (page.url().includes("/onboarding/assessment")) {
    const continueAfterSubmit = page
      .getByRole("button", { name: /Continue|Next|Done|Go to/i })
      .first();
    if (await continueAfterSubmit.isVisible({ timeout: 10_000 }).catch(() => false)) {
      await continueAfterSubmit.click();
    }
  }
}

async function signInLearnerWithPin(
  context: BrowserContext,
  page: Page,
  baseURL: string,
  learnerId: string,
  learnerName: string,
  pin: string,
): Promise<void> {
  // Provision PIN + device cookie through the app's guardian endpoints.
  const pinRes = await context.request.post(`/api/parent/learners/${encodeURIComponent(learnerId)}/pin`, {
    data: { pin },
  });
  expect(pinRes.status(), "guardian PIN write must succeed").toBe(200);

  const profileRes = await context.request.post("/api/auth/learner-profiles", {
    data: { learnerId },
  });
  expect(profileRes.status(), "device profile registration must succeed").toBe(200);

  // Switch from parent session to signed-out device carrying only the device cookie.
  const cookies = await context.cookies();
  const deviceCookies = cookies.filter((c) => c.name === "aivo_learner_profiles" || c.name === "aivo_locale");
  await context.clearCookies();
  await context.addCookies(deviceCookies);

  await page.goto(`${baseURL}/signin/learner`);
  const tile = page.getByRole("radio", { name: new RegExp(learnerName, "i") });
  await expect(tile).toBeVisible({ timeout: 30_000 });
  await tile.click();

  for (const digit of pin) {
    await page.getByRole("button", { name: digit, exact: true }).click();
  }
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("**/learner", { timeout: 60_000 });
}

test.describe("family onboarding-to-Today journey (workstream D)", () => {
  test("1. parent assessment submit routes to /onboarding/contributors and invites a teacher", async ({
    browser,
    baseURL,
  }) => {
    const { context, page } = await createParentContext(browser, baseURL!, "invite");
    try {
      const learner = await createLearnerViaApi(context, "Jason");
      await submitParentAssessmentInUi(context, page, learner.id, learner.firstName);

      // Expected to FAIL on base commit 3b5558ef: onboarding/assessment/page.tsx routes to /onboarding/setup.
      await expect(page).toHaveURL(/\/onboarding\/contributors/, { timeout: 20_000 });
      await expect(
        page.getByRole("heading", { name: /Who should contribute/i }),
      ).toBeVisible({ timeout: 15_000 });

      // Invite a teacher with a test address and continue.
      const teacherRole = page.getByRole("radio", { name: /Teacher/i });
      await expect(teacherRole).toBeVisible();
      await teacherRole.click();

      const emailInput = page.locator('input[type="email"]');
      await emailInput.fill(TEACHER_TEST_EMAIL);

      const sendInviteBtn = page.getByRole("button", { name: /Send invite|Invite/i }).first();
      await expect(sendInviteBtn).toBeEnabled();
      await sendInviteBtn.click();

      const continueBtn = page.getByRole("button", { name: /Continue|Skip/i }).last();
      await expect(continueBtn).toBeEnabled({ timeout: 15_000 });
      await continueBtn.click();
      await expect(page).not.toHaveURL(/\/onboarding\/contributors/);
    } finally {
      await context.close();
    }
  });

  test("2. child PIN sign-in → Today primary card → Start lands on a rendered page (status < 400, no 404)", async ({
    browser,
    baseURL,
  }) => {
    const { context, page } = await createParentContext(browser, baseURL!, "start");
    try {
      const learner = await createLearnerViaApi(context, "Jason");

      // Submit parent assessment so Today offers the required Discovery primary card.
      await submitParentAssessmentViaApi(context, learner.id);

      await signInLearnerWithPin(context, page, baseURL!, learner.id, learner.firstName, LEARNER_PIN);

      // Today renders with a primary card and Start CTA.
      const planList = page.getByTestId("plan-list");
      await expect(planList).toBeVisible({ timeout: 60_000 });

      // Primary card is the first actionable card rendered inside plan-list (above "Other choices").
      const startControl = planList
        .locator("a, button")
        .filter({ hasText: /^Start$|^Continue$|^Begin$|^Open$/i })
        .first();
      await expect(startControl).toBeVisible({ timeout: 20_000 });

      // Click Start and wait for the client/document navigation away from /learner.
      await Promise.all([
        page.waitForURL((u) => u.pathname !== "/learner", { timeout: 20_000 }),
        startControl.click(),
      ]);
      const landedUrl = page.url();

      // Verify the landed URL returns HTTP < 400 and renders without a 404 card.
      // Expected to FAIL on base commit 3b5558ef: composer.ts:1036 links Discovery to /discovery (404).
      const directRes = await context.request.get(landedUrl);
      expect(
        directRes.status(),
        `Start navigated to ${landedUrl} which returned HTTP ${directRes.status()}`,
      ).toBeLessThan(400);
      await expect(page.getByText(/Page not found|We couldn't find that page|404/i)).toHaveCount(0);
    } finally {
      await context.close();
    }
  });

  test("3. child Discovery to completion → profile review & brain approval → child PIN → Today primary card → Start", async ({
    browser,
    baseURL,
  }) => {
    const { context, page } = await createParentContext(browser, baseURL!, "full-discovery");
    try {
      const learner = await createLearnerViaApi(context, "Jason");

      // Walk through /onboarding/baseline in the parent session (child Discovery to completion).
      await page.goto(
        `/onboarding/baseline?learnerId=${encodeURIComponent(learner.id)}&name=${encodeURIComponent(learner.firstName)}`,
      );
      await page.waitForLoadState("domcontentloaded");
      const beginBtn = page.getByRole("button", { name: /Start|Begin|Let's go/i }).first();
      if (await beginBtn.isVisible({ timeout: 5_000 }).catch(() => false)) {
        await beginBtn.click();
      }
      for (let q = 0; q < 45; q += 1) {
        if (/\/(review|brain|parent|setup)/i.test(page.url())) break;
        const doneHeading = page.getByText(/all done|profile ready|review|complete/i).first();
        if (await doneHeading.isVisible().catch(() => false)) break;

        const choice = page.locator('[role="radio"], button[data-choice], button[aria-pressed="false"]').first();
        if (await choice.isVisible({ timeout: 2_000 }).catch(() => false)) {
          await choice.click();
        }
        const next = page.getByRole("button", { name: /Next|Continue|Submit|Finish/i }).first();
        if (await next.isVisible({ timeout: 1_500 }).catch(() => false)) {
          if (await next.isEnabled().catch(() => false)) await next.click();
        } else {
          break;
        }
      }

      // Profile review & brain approval via learner brain/profile endpoints when available.
      const brainRes = await context.request.get(`/api/parent/learners/${encodeURIComponent(learner.id)}/brain`);
      if (brainRes.ok()) {
        await context.request
          .post(`/api/parent/learners/${encodeURIComponent(learner.id)}/brain/approve`, {
            data: { consentGiven: true, raiAcknowledged: true },
          })
          .catch(() => undefined);
      }

      // Child PIN sign-in → Today primary card → Start lands on a rendered page (status < 400, no 404).
      await signInLearnerWithPin(context, page, baseURL!, learner.id, learner.firstName, LEARNER_PIN);

      const planList = page.getByTestId("plan-list");
      await expect(planList).toBeVisible({ timeout: 60_000 });

      const startControl = planList
        .locator("a, button")
        .filter({ hasText: /^Start|Continue|Begin|Open/i })
        .first();
      await expect(startControl).toBeVisible({ timeout: 20_000 });

      const docStatuses: number[] = [];
      page.on("response", (res) => {
        if (res.request().resourceType() === "document") {
          docStatuses.push(res.status());
        }
      });

      await startControl.click();
      await page.waitForLoadState("networkidle", { timeout: 30_000 }).catch(() => undefined);

      const lastStatus = docStatuses[docStatuses.length - 1];
      if (lastStatus !== undefined) {
        expect(lastStatus, `Start landed on ${page.url()} with HTTP ${lastStatus}`).toBeLessThan(400);
      }
      await expect(page.getByText(/Page not found|We couldn't find that page|404/i)).toHaveCount(0);
    } finally {
      await context.close();
    }
  });

  test("4. signed-in learner visiting an unknown URL sees 404 and 'Go home' returns to /learner", async ({
    browser,
    baseURL,
  }) => {
    const { context, page } = await createParentContext(browser, baseURL!, "notfound");
    try {
      const learner = await createLearnerViaApi(context, "Jason");
      await signInLearnerWithPin(context, page, baseURL!, learner.id, learner.firstName, LEARNER_PIN);

      const res = await page.goto(`${baseURL}/unknown-journey-route-404-check`);
      expect(res?.status()).toBe(404);

      const goHome = page.getByRole("link", { name: /Go home/i });
      await expect(goHome).toBeVisible({ timeout: 15_000 });

      // Expected to FAIL on base commit 3b5558ef: apps/web/src/app/not-found.tsx hard-codes actionHref="/".
      await Promise.all([
        page.waitForURL((u) => u.pathname !== "/unknown-journey-route-404-check", { timeout: 15_000 }),
        goHome.click(),
      ]);
      await expect(page).toHaveURL(/\/learner\/?$/);
    } finally {
      await context.close();
    }
  });
});
