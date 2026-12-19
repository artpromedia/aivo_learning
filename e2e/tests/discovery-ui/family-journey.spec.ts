/**
 * The family journey from the parent's assessment to the child's Today, on
 * the FD-2 stack: the production web build against the real baseline
 * services (assessment, family, data governance, brain, learning).
 *
 *   1. A parent who submits the onboarding assessment is offered "Who should
 *      contribute?". Nobody is required: "Skip for now" moves on, and the
 *      setup home then shows the empty care team openly, as an optional task
 *      with an Invite action, while the baseline stays startable. Invite
 *      returns to the step, where a teacher is invited.
 *   2. A child whose Discovery has not started is offered it on Today at
 *      /learner/baseline, never at the missing /discovery, and that link
 *      opens the Discovery welcome. A signed-in child who reaches an unknown
 *      address is sent home to /learner, not to the public site.
 *   3. Once the child's Discovery is finalized, Today stops offering it: it
 *      waits for the guardian's review, and after the review and the brain
 *      approval it is gone for good.
 *
 * Today is read from the plan the web serves the signed-in child
 * (GET /api/learn/plan/today, composed from the real assessment, brain and
 * learning services). On this stack the learner home does not draw that plan:
 * family-svc's learner detail read answers 503 here, so the home's
 * presentation never resolves and it shows its fallback composition. The plan
 * is what the Today screen draws from, so the assertions stand on it.
 *
 * Run alone: DISCOVERY_UI_GREP="family journey" DISCOVERY_UI_MIN_PASSED=3 pnpm e2e:discovery-ui
 */
import { expect, test, type Browser, type Page } from "@playwright/test";
import { sealSessionCookie } from "../../discovery-ui/runtime";
import { answerRoleAssessment } from "../../discovery-ui/role-assessment";
import { createLjFamily, discoveryStack, principalContext, type LjFamily } from "../learner-journeys/lj-harness";

interface HttpResult {
  status: number;
  json: any;
}

async function http(
  method: string,
  url: string,
  opts: { token?: string; internal?: boolean; body?: unknown } = {},
): Promise<HttpResult> {
  const { stack } = discoveryStack();
  const response = await fetch(url, {
    method,
    headers: {
      ...(opts.body !== undefined ? { "content-type": "application/json" } : {}),
      ...(opts.internal ? { "x-service-token": stack.internalToken } : {}),
      ...(opts.token ? { authorization: `Bearer ${opts.token}` } : {}),
    },
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const text = await response.text();
  let json: any = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = text;
  }
  return { status: response.status, json };
}

/** Guardian consent through the shared data-governance ledger (baseline /start needs it). */
async function grantGuardianConsent(family: LjFamily): Promise<void> {
  const { stack } = discoveryStack();
  const consent = await http("POST", `${stack.dgovUrl}/api/data-governance/internal/consents`, {
    internal: true,
    body: {
      subjectId: family.learnerId,
      consentTypes: ["child_data_collection"],
      granted: true,
      tenantId: family.tenantId,
      actorId: family.parent.id,
      actorRole: "parent",
      source: "family_journey_e2e",
    },
  });
  expect([200, 201], JSON.stringify(consent.json)).toContain(consent.status);
}

/** The parent's own access answers, so the baseline's required input is met. */
async function submitParentAssessment(family: LjFamily): Promise<void> {
  const { stack } = discoveryStack();
  const submitted = await http("POST", `${stack.assessmentUrl}/api/assessments/parent`, {
    token: family.parentToken,
    body: {
      learnerId: family.learnerId,
      communicationMode: "verbal",
      deviceInteraction: "independent",
      responseMethod: "touch_select",
    },
  });
  expect([200, 201], JSON.stringify(submitted.json)).toContain(submitted.status);
}

/**
 * The child's Discovery, answered and finalized through the production
 * baseline routes. Answer keys are read from the server-held bank; the wire
 * never carries them. Returns the profile revision the finalize produced.
 */
async function completeDiscoveryByApi(family: LjFamily): Promise<string> {
  const { stack } = discoveryStack();
  const base = `${stack.assessmentUrl}/api/baseline/${family.learnerId}`;
  const keys = new Map(
    (
      await stack.sql<{ item_key: string; answer_key: string }>(
        `SELECT i.item_key, i.answer_key
           FROM assessment_bank_items i
           JOIN assessment_bank_versions v ON v.id = i.bank_version_id
          WHERE v.bank_id = 'baseline-core'`,
      )
    ).map((row) => [row.item_key, row.answer_key]),
  );
  const start = await http("POST", `${base}/start`, {
    token: family.parentToken,
    body: {
      accessPreferences: { responseMode: "touch", readAloud: "onRequest" },
      learnerAssent: { given: true },
    },
  });
  expect(start.status, JSON.stringify(start.json)).toBe(200);
  const sessionId = start.json.sessionId as string;
  let item = start.json.item;
  let done = start.json.done as boolean;
  for (let guard = 0; !done && item && guard < 400; guard += 1) {
    const answer = keys.get(item.servedActivityId);
    expect(answer, `bank key for served item ${item.servedActivityId}`).toBeTruthy();
    const respond = await http("POST", `${base}/respond`, {
      token: family.parentToken,
      body: {
        sessionId,
        servedActivityId: item.servedActivityId,
        ...(item.servedItemId ? { servedItemId: item.servedItemId } : {}),
        response: answer,
        responseTimeMs: 1100,
        ...(item.support ? { supported: true } : {}),
      },
    });
    expect(respond.status, JSON.stringify(respond.json)).toBe(200);
    item = respond.json.item;
    done = respond.json.done;
  }
  expect(done, "the baseline ran out of items before it was done").toBe(true);
  const finalize = await http("POST", `${base}/finalize`, { token: family.parentToken, body: { sessionId } });
  expect(finalize.status, JSON.stringify(finalize.json)).toBe(200);
  const revisionId = finalize.json.adaptiveProfileId as string;
  expect(revisionId).toBeTruthy();
  return revisionId;
}

/** The guardian acknowledges the exact revision, and the brain is built and approved on it. */
async function reviewProfileAndApproveBrain(family: LjFamily, revisionId: string): Promise<void> {
  const { stack } = discoveryStack();
  const ack = await http(
    "POST",
    `${stack.assessmentUrl}/api/assessments/learner/${family.learnerId}/profile/revisions/${revisionId}/acknowledge`,
    { token: family.parentToken, body: { decision: "approved" } },
  );
  expect(ack.status, JSON.stringify(ack.json)).toBe(200);
  expect(ack.json.guardianReviewStatus).toBe("acknowledged");
  await stack.drainAssessmentOutbox();
  const pass = await http("POST", `${stack.brainUrl}/api/brain/internal/clone-jobs/run-pass`, {
    internal: true,
    body: {},
  });
  expect(pass.status, JSON.stringify(pass.json)).toBe(200);
  const approve = await http("POST", `${stack.brainUrl}/api/brain/${family.learnerId}/approve`, {
    internal: true,
    body: { consent_given: true, rai_acknowledged: true, consent_version: "family-journey-e2e" },
  });
  expect(approve.status, JSON.stringify(approve.json)).toBe(200);
}

/** The run state the onboarding projection reports for the family's learner. */
async function baselineRunState(family: LjFamily): Promise<string> {
  const { stack } = discoveryStack();
  const projection = await http(
    "GET",
    `${stack.assessmentUrl}/api/assessments/onboarding/${family.learnerId}/projection`,
    { token: family.parentToken },
  );
  expect(projection.status, JSON.stringify(projection.json)).toBe(200);
  return projection.json.baselineRun?.state as string;
}

/** A browser context signed in as the family's child, through the web's own sealed session. */
async function learnerPage(browser: Browser, family: LjFamily): Promise<{ page: Page; close: () => Promise<void> }> {
  const { runtime, stack } = discoveryStack();
  const [row] = await stack.sql<{ user_id: string }>("SELECT user_id FROM learners WHERE id = $1", [family.learnerId]);
  const accessToken = await stack.signJwt({
    sub: row.user_id,
    role: "LEARNER",
    tenantId: family.tenantId,
    learnerId: family.learnerId,
  });
  const context = await browser.newContext({ baseURL: runtime.webUrl });
  await context.addCookies([{
    name: "aivo_session",
    // The web reads a learner's session user id as the learner id.
    value: sealSessionCookie(
      {
        userId: family.learnerId,
        learnerId: family.learnerId,
        role: "learner",
        tenantId: family.tenantId,
        name: family.learnerName,
        accessToken,
      },
      runtime.cookieSecret,
    ),
    url: runtime.webUrl,
    httpOnly: true,
    sameSite: "Lax",
  }]);
  return { page: await context.newPage(), close: () => context.close() };
}

interface TodayPlanItem {
  id: string;
  title?: string;
  titleKey?: string;
  itemState: string;
  href: string | null;
  target?: { kind?: string };
}

interface TodayPlan {
  dayStatus: string;
  discovery: { status: string; launchAllowed: boolean };
  items: TodayPlanItem[];
}

/** The Today plan the web serves the signed-in child, as the Today screen reads it. */
async function todayPlan(page: Page): Promise<TodayPlan> {
  const res = await page.request.get("/api/learn/plan/today");
  const body = await res.json();
  expect(res.status(), JSON.stringify(body)).toBe(200);
  expect(body.status).toBe("success");
  expect(body.data.state, "the plan is composed from live sources").toBe("live");
  return body.data.data as TodayPlan;
}

const discoveryItem = (plan: TodayPlan) => plan.items.find((item) => item.target?.kind === "discovery");

test.describe("family journey", () => {
  test("the parent is offered the contributor step after the assessment; an empty care team is an open optional task with Invite", async ({ browser }) => {
    test.setTimeout(300_000);
    const family = await createLjFamily("journey-invite", "3");
    const parent = await principalContext(browser, family.parent, "PARENT", family.tenantId, family.parentToken);
    const { page } = parent;
    const query = new URLSearchParams({ learnerId: family.learnerId, name: family.learnerName });
    try {
      await page.goto(`/onboarding/assessment?${query.toString()}`);
      await answerRoleAssessment(page);
      await page.getByRole("button", { name: "Continue", exact: true }).click();

      // The step comes next for every family; nobody is required on it.
      await expect(page).toHaveURL(/\/onboarding\/contributors\?/);
      await expect(page.getByRole("heading", { name: "Who should contribute?" })).toBeVisible();
      await page.getByRole("button", { name: "Skip for now" }).click();
      await expect(page).toHaveURL(/\/onboarding\/official-record\?/);

      // The setup home shows the empty care team in the open, with Invite.
      await page.goto(`/onboarding/setup?${query.toString()}`);
      const careTeam = page.locator('[data-checklist-item="stage:contributors"]');
      await expect(careTeam).toHaveCount(1);
      await expect(careTeam).toBeVisible();
      await expect(careTeam.locator("xpath=ancestor::details")).toHaveCount(0);
      await expect(careTeam.locator("xpath=ancestor::*[@data-checklist-group][1]")).toHaveAttribute(
        "data-checklist-group",
        "optional",
      );
      // "Just you is enough": an empty care team never holds the baseline back.
      const projection = await http(
        "GET",
        `${discoveryStack().stack.assessmentUrl}/api/assessments/onboarding/${family.learnerId}/projection`,
        { token: family.parentToken },
      );
      expect(projection.status).toBe(200);
      expect(projection.json.stages.find((s: { id: string }) => s.id === "contributors")?.status).toBe("optional");
      expect(projection.json.currentStage).not.toBe("contributors");

      await careTeam.locator('[data-checklist-action="invite"]').click();
      await expect(page).toHaveURL(/\/onboarding\/contributors\?/);
      await page.getByRole("radio", { name: /Teacher/ }).click();
      const email = `family-journey-teacher-${Date.now()}@example.com`;
      await page.getByLabel("Email").fill(email);
      await page.getByRole("button", { name: "Send invite" }).click();
      await expect(page.getByRole("status").filter({ hasText: email })).toBeVisible();
      await page.getByRole("button", { name: "Continue", exact: true }).click();
      await expect(page).toHaveURL(/\/onboarding\/official-record\?/);
    } finally {
      await parent.close();
    }
  });

  test("a child's first Today Start opens Discovery on a real page, and a 404 sends the child home", async ({ browser }) => {
    test.setTimeout(240_000);
    const family = await createLjFamily("journey-start", "3");
    await grantGuardianConsent(family);
    await submitParentAssessment(family);
    const learner = await learnerPage(browser, family);
    const { page } = learner;
    try {
      const plan = await todayPlan(page);
      expect(plan.dayStatus).toBe("awaiting_discovery");
      expect(plan.discovery).toMatchObject({ status: "learner_ready", launchAllowed: true });
      const start = discoveryItem(plan);
      expect(start, JSON.stringify(plan.items)).toMatchObject({ titleKey: "discoveryStart", itemState: "ready" });
      expect(start!.href).toBe("/learner/baseline");
      // The missing /discovery address is never offered, on any item.
      expect(JSON.stringify(plan)).not.toContain('"/discovery"');

      const opened = await page.goto(start!.href!);
      expect(opened?.status(), `Start opened ${page.url()}`).toBeLessThan(400);
      await expect(page).toHaveURL(/\/learner\/baseline\?/);
      await expect(page.getByRole("heading", { name: /find your starting point/i })).toBeVisible({ timeout: 60_000 });
      await expect(page.getByRole("button", { name: "Get started" })).toBeVisible();
      await expect(page.getByRole("heading", { name: "Page not found" })).toHaveCount(0);

      const missing = await page.goto("/family-journey-no-such-page");
      expect(missing?.status()).toBe(404);
      await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
      await page.getByRole("link", { name: "Go home" }).click();
      await expect(page).toHaveURL(/\/learner\/?$/);
    } finally {
      await learner.close();
    }
  });

  test("once Discovery is finalized, Today stops offering it: it waits for the review, then stays gone", async ({ browser }) => {
    test.setTimeout(420_000);
    const family = await createLjFamily("journey-done", "3");
    await grantGuardianConsent(family);
    await submitParentAssessment(family);
    const revisionId = await completeDiscoveryByApi(family);
    expect(await baselineRunState(family)).toBe("saved");

    const learner = await learnerPage(browser, family);
    const { page } = learner;
    try {
      // Finalized, waiting for the guardian: Today names the wait (a learner key, no adult
      // state on the learner home) and offers no Start.
      const waiting = await todayPlan(page);
      expect(waiting.discovery).toMatchObject({ status: "awaiting_adult", launchAllowed: false });
      const held = discoveryItem(waiting);
      expect(held, JSON.stringify(waiting.items)).toMatchObject({
        titleKey: "discoveryWaiting",
        itemState: "unavailable",
        href: null,
      });

      await reviewProfileAndApproveBrain(family, revisionId);
      expect(await baselineRunState(family)).toBe("acknowledged");
      // Reviewed and approved: Discovery is complete and leaves Today.
      const after = await todayPlan(page);
      expect(after.discovery.status).toBe("complete");
      expect(discoveryItem(after), JSON.stringify(after.items)).toBeUndefined();
      expect(after.dayStatus).not.toBe("awaiting_discovery");
    } finally {
      await learner.close();
    }
  });
});
