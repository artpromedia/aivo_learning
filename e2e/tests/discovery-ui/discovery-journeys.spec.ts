import { expect, test, type Browser, type Page, type TestInfo } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import {
  seedLearner,
  seedPremiumPlan,
  seedTenant,
  seedUser,
  type BaselineStack,
  type SeededUser,
} from "../../utils/baseline-stack/client";
import {
  readDiscoveryUiRuntime,
  sealSessionCookie,
  stackFromRuntime,
} from "../../discovery-ui/runtime";

const runtime = readDiscoveryUiRuntime();
const stack = stackFromRuntime(runtime);
const PARENT_ACCESS_CHOICES = {
  "speech|spoken": "parent communication",
  independent: "parent device",
  "touch|tap": "parent response",
};
interface Family {
  tenantId: string;
  learnerId: string;
  learnerName: string;
  parentName: string;
  parent: SeededUser;
  parentToken: string;
}

async function createFamily(label: string): Promise<Family> {
  const tenantId = await seedTenant(stack, `discovery-ui-${label}`);
  const parentName = `FD2 ${label} Parent`;
  const parent = await seedUser(stack, tenantId, "PARENT", parentName);
  const learnerName = `FD2 ${label} Learner`;
  const learnerId = await seedLearner(stack, tenantId, parent.id, learnerName, "3");
  await seedPremiumPlan(stack, learnerId, tenantId, parent.id);
  const parentToken = await stack.signJwt({
    sub: parent.id,
    role: "PARENT",
    tenantId,
    email: parent.email,
  });
  return { tenantId, learnerId, learnerName, parentName, parent, parentToken };
}

async function principalPage(
  browser: Browser,
  user: SeededUser,
  role: string,
  tenantId: string,
  accessToken: string,
): Promise<{ page: Page; close: () => Promise<void> }> {
  const context = await browser.newContext({ baseURL: runtime.webUrl });
  await context.addCookies([{
    name: "aivo_session",
    value: sealSessionCookie({
      userId: user.id,
      role: role.toLowerCase(),
      tenantId,
      email: user.email,
      accessToken,
    }, runtime.cookieSecret),
    url: runtime.webUrl,
    httpOnly: true,
    sameSite: "Lax",
  }]);
  return { page: await context.newPage(), close: () => context.close() };
}

async function assessThroughUi(
  page: Page,
  learnerId: string,
  answerOverrides: Record<string, string> = {},
): Promise<void> {
  await page.goto(`/assessment/${encodeURIComponent(learnerId)}`);
  await expect(page.getByRole("button", { name: /Save & continue/i }).first()).toBeVisible();

  for (let step = 0; step < 16; step += 1) {
    const submit = page.getByRole("button", { name: "Submit assessment", exact: true });
    if (await submit.isVisible().catch(() => false)) break;

    const unsureButtons = page.getByRole("button", { name: /^I'm not sure(?: yet)?$/i });
    const unsureCount = await unsureButtons.count();
    for (let index = 0; index < unsureCount; index += 1) {
      const button = unsureButtons.nth(index);
      if (await button.isVisible()) await button.click();
    }

    const confirmation = page.getByRole("button", { name: /Yes — I confirm this is accurate/i });
    if (await confirmation.isVisible().catch(() => false)) await confirmation.click();
    for (const label of Object.keys(answerOverrides)) {
      const choice = page.getByRole("button", { name: new RegExp(label, "i") });
      if (await choice.isVisible().catch(() => false)) await choice.click();
    }

    const textboxes = await page.getByRole("textbox").all();
    for (const input of textboxes) {
      if (await input.isVisible() && !(await input.inputValue())) {
        const question = await input.locator("xpath=ancestor::div[.//h3][1]").innerText().catch(() => "");
        await input.fill(
          /academic year/i.test(question) ? "2025-2026" :
          /school or district/i.test(question) ? "Not currently connected" :
          /who leads/i.test(question) ? "Home" :
          "Not specified",
        );
      }
    }
    for (const checkbox of await page.getByRole("checkbox").all()) {
      if (await checkbox.isVisible() && !(await checkbox.isChecked())) await checkbox.check();
    }

    const continueButton = page.getByRole("button", { name: /Save & continue/i }).first();
    const heading = page.getByRole("heading", { level: 1 }).first();
    const headingBefore = await heading.innerText().catch(() => "");
    const sectionSave = page.waitForResponse((response) =>
      response.url().includes("/api/assessments/") &&
      response.request().method() === "PATCH",
    );
    await continueButton.click();
    await sectionSave;
    // The runner advances (setStep) only AFTER the PATCH resolves, so wait for
    // the next section — or the review step's submit — to render before the
    // loop reads the page again; otherwise a slow re-render leaves the loop on
    // the old section and it waits for a Save & continue the review never has.
    await expect
      .poll(async () =>
        (await submit.isVisible().catch(() => false)) ||
        (await heading.innerText().catch(() => headingBefore)) !== headingBefore,
      )
      .toBe(true);
  }

  // The attestation that gates submit is a checkbox (RoleAssessmentRunner
  // AttestationBar); a missing one is a product regression, not a fallback.
  const attestation = page.getByRole("checkbox");
  await expect(attestation.first(), "the attestation checkbox gates submit").toBeVisible();
  const first = attestation.first();
  if (!(await first.isChecked())) await first.check();
  await page.getByRole("button", { name: "Submit assessment", exact: true }).click();
  // The submitted panel, by id: its sync badge renders whatever the sync state.
  await expect(page.getByTestId("role-assessment-sync-status")).toBeVisible();
}

async function consentAndReadinessAxe(page: Page): Promise<void> {
  const results = await new AxeBuilder({ page }).analyze();
  expect(
    results.violations.filter((violation) =>
      violation.impact === "serious" || violation.impact === "critical",
    ),
  ).toEqual([]);
}

async function saveFinalScreenshot(page: Page, testInfo: TestInfo, name: string): Promise<void> {
  await page.screenshot({ path: testInfo.outputPath(name), fullPage: true }).catch(() => undefined);
}

/**
 * The guardian's consent, collected by the generated-discovery gate
 * (DiscoveryLearner's consent frame — the same consentGate copy the legacy
 * runner used). The post-consent screen is now the generated discovery
 * WELCOME beat ("Let's find your starting point"), not the child assent:
 * the grant mirrors synchronously through the web governance forwarder, the
 * gate re-reads the service state and a fresh learner is `not_started`.
 */
async function grantConsentThroughUi(page: Page, learnerId: string, learnerName: string): Promise<void> {
  const query = new URLSearchParams({ learnerId, name: learnerName, step: "consent" });
  await page.goto(`/onboarding/baseline-adaptive?${query.toString()}`);
  await expect(page.getByRole("heading", { name: /Your permission first/i })).toBeVisible();
  await expect(page.getByRole("checkbox").first()).toBeVisible();
  await page.getByRole("checkbox").first().check();
  await page.getByRole("button", { name: /I agree.*continue/i }).click();
  await expect(page.getByRole("heading", { name: /find your starting point|Let.s explore/i })).toBeVisible();
  await expect(page.getByRole("button", { name: /Get started/i })).toBeVisible();
}

/**
 * The fresh-learner discovery flow from the readiness page's Start CTA: the
 * generated discovery player's welcome → theme → supports beats, then the
 * engine's first activity (served from the frozen reviewed bank in this
 * stack's reviewed_bank item mode). "I'm not sure" is the player's
 * zero-measurement skip, the analogue of the legacy runner's "Skip this one".
 */
async function startDiscovery(page: Page): Promise<void> {
  await page.getByRole("button", { name: /Start the baseline|Start discovery/i }).click();
  await expect(page.getByRole("heading", { name: /find your starting point|Let.s explore/i })).toBeVisible();
  await page.getByRole("button", { name: /Get started/i }).click();
  await expect(page.getByRole("heading", { name: /Make this visit yours|Choose what you like/i })).toBeVisible();
  await page.getByRole("button", { name: /^Continue$/ }).click();
  await expect(page.getByRole("heading", { name: /how to explore|Show what you notice/i })).toBeVisible();
  await page.getByRole("button", { name: /I.m ready to begin/i }).click();
  await expect(page.getByRole("button", { name: /I.m not sure/i })).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole("button", { name: /Send my work/i })).toBeVisible();
}

/**
 * The web now routes a FRESH learner into the generated discovery player and
 * serves the legacy adaptive runner only for a session that already exists
 * ("an existing scored session may finish on its original renderer"). The
 * journeys that pin that legacy surface start the run through the production
 * start route — the same assessment-svc call the runner's own Start makes —
 * and then walk the real runner UI, which resumes THAT session.
 */
async function startLegacyRunByApi(family: Family, token = family.parentToken): Promise<string> {
  const started = await fetch(`${stack.assessmentUrl}/api/baseline/${family.learnerId}/start`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify({
      accessPreferences: { responseMode: "touch", readAloud: "onRequest" },
      learnerAssent: { given: true },
    }),
  });
  const body = await started.json();
  expect(started.status, JSON.stringify(body)).toBe(200);
  return body.sessionId as string;
}

/** Walk the legacy runner (intro → assent → access check) to its first item. */
async function resumeLegacyDiscoveryThroughUi(page: Page, family: Family): Promise<void> {
  const query = new URLSearchParams({ learnerId: family.learnerId, name: family.learnerName });
  await page.goto(`/onboarding/baseline-adaptive?${query.toString()}`);
  await expect(page.getByRole("heading", { name: /turn for a gentle discovery/i })).toBeVisible();
  const introCta = page.getByRole("button", { name: /Start .*'s discovery/i });
  await expect(introCta).toBeVisible();
  await introCta.click();
  const assent = page.getByRole("button", { name: /Yes, let's go!/i });
  await expect(assent).toBeVisible();
  await assent.click();
  const responseChoice = page.getByRole("button", { name: /Touch|Tap|Speak|Point/i }).first();
  await expect(responseChoice).toBeVisible();
  await responseChoice.click();
  const letsStart = page.getByRole("button", { name: /Let.s start/i });
  await expect(letsStart).toBeVisible();
  await letsStart.click();
  await expect(page.getByRole("button", { name: /Skip this one/i })).toBeVisible({ timeout: 60_000 });
}

async function makeTeacher(family: Family): Promise<{ user: SeededUser; token: string }> {
  const user = await seedUser(stack, family.tenantId, "TEACHER", `FD2 ${family.learnerName} Teacher`);
  const invite = await fetch(
    `${stack.familyUrl}/api/learners/${family.learnerId}/team/teachers/invite`,
    {
      method: "POST",
      headers: {
        authorization: `Bearer ${family.parentToken}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ email: user.email }),
    },
  );
  const inviteBody = await invite.json();
  expect([200, 201], JSON.stringify(inviteBody)).toContain(invite.status);
  expect(inviteBody.status).toBe("ACCEPTED");
  await stack.drainFamilyOutbox();
  const token = await stack.signJwt({
    sub: user.id,
    role: "TEACHER",
    tenantId: family.tenantId,
    email: user.email,
  });
  const requirements = await fetch(`${stack.assessmentUrl}/api/assessments/baseline/${family.learnerId}/requirements`, {
    method: "PUT",
    headers: {
      authorization: `Bearer ${family.parentToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      requirements: [{
        evidenceType: "teacher_assessment",
        requirementScope: "role_any",
        required: true,
      }],
    }),
  });
  expect(requirements.status).toBe(200);
  return { user, token };
}

test("FD-2: unsure parent answers reach the first real discovery item", async ({ browser }, testInfo) => {
  const family = await createFamily("unsure");
  const principal = await principalPage(browser, family.parent, "PARENT", family.tenantId, family.parentToken);
  try {
    await grantConsentThroughUi(principal.page, family.learnerId, family.learnerName);
    await assessThroughUi(principal.page, family.learnerId);
    await stack.drainAssessmentOutbox();
    const [canonical] = await stack.sql<Record<string, string>>(
      `SELECT communication_mode, device_interaction, response_method
       FROM parent_assessments
       WHERE learner_id = $1 AND submitted_by = $2 AND submitter_relationship = 'parent'`,
      [family.learnerId, family.parent.id],
    );
    expect(canonical).toMatchObject({
      communication_mode: "unknown",
      device_interaction: "unknown",
      response_method: "unknown",
    });
    await principal.page.goto(`/parent/learners/${family.learnerId}/readiness`);
    await expect(principal.page.getByTestId("readiness-banner")).toHaveAttribute("data-state", "ready");
    await consentAndReadinessAxe(principal.page);
    await startDiscovery(principal.page);
  } finally {
    await saveFinalScreenshot(principal.page, testInfo, "fd2-unsure-discovery-final.png");
    await principal.close();
  }
});

test("FD-2: guardian consent is granted in the real UI before discovery starts", async ({ browser }, testInfo) => {
  const family = await createFamily("consent");
  const principal = await principalPage(browser, family.parent, "PARENT", family.tenantId, family.parentToken);
  try {
    await assessThroughUi(principal.page, family.learnerId);
    await stack.drainAssessmentOutbox();
    await principal.page.goto(`/parent/learners/${family.learnerId}/readiness`);
    await expect(principal.page.getByTestId("readiness-guardian-consent")).toBeVisible();
    await principal.page.getByTestId("readiness-guardian-consent-cta").click();
    await expect(principal.page).toHaveURL(/baseline-adaptive.*step=consent/);
    await expect(principal.page.getByRole("checkbox").first()).toBeVisible();
    await principal.page.getByRole("checkbox").first().check();
    await principal.page.getByRole("button", { name: /give consent|agree|grant/i }).last().click();
    // The post-consent screen is the generated discovery welcome beat.
    await expect(principal.page.getByRole("button", { name: /Get started/i })).toBeVisible();
    await principal.page.goBack();
    await expect(principal.page.getByTestId("readiness-guardian-consent")).toHaveCount(0);
    await expect(principal.page.getByTestId("readiness-banner")).toHaveAttribute("data-state", "ready");
    await consentAndReadinessAxe(principal.page);
    await startDiscovery(principal.page);
  } finally {
    await saveFinalScreenshot(principal.page, testInfo, "fd2-consent-discovery-final.png");
    await principal.close();
  }
});

test("FD-2: teacher input counts while the parent's own required assessment remains outstanding", async ({ browser }, testInfo) => {
  const family = await createFamily("teacher");
  const teacher = await makeTeacher(family);
  const teacherPage = await principalPage(browser, teacher.user, "TEACHER", family.tenantId, teacher.token);
  const parentPage = await principalPage(browser, family.parent, "PARENT", family.tenantId, family.parentToken);
  try {
    await grantConsentThroughUi(parentPage.page, family.learnerId, family.learnerName);
    await assessThroughUi(teacherPage.page, family.learnerId);
    await stack.drainAssessmentOutbox();
    await teacherPage.page.reload();
    const nextSteps = teacherPage.page.getByTestId("contribution-next-steps");
    await expect(nextSteps).toBeVisible();
    await expect(nextSteps.locator("[data-readiness-state]")).toHaveAttribute("data-readiness-state", "waiting");
    await expect(nextSteps.locator("[data-readiness-state]")).toHaveAttribute("data-counted", /required_(confirmed|syncing)/);
    await expect(nextSteps).toContainText(/Your input (counted toward|is one of) the required inputs/i);
    await expect(nextSteps).toContainText(/Waiting for other required inputs/i);
    const axe = await new AxeBuilder({ page: teacherPage.page }).analyze();
    expect(axe.violations.filter((v) => v.impact === "serious" || v.impact === "critical")).toEqual([]);

    await parentPage.page.goto(`/assessment/${encodeURIComponent(family.learnerId)}`);
    await expect(parentPage.page.getByRole("button", { name: /Save & continue/i }).first()).toBeVisible();
    await parentPage.page.goto(`/parent/learners/${family.learnerId}/readiness`);
    await expect(parentPage.page.getByTestId("readiness-banner")).toHaveAttribute("data-state", "waiting_for_required_inputs");
    await consentAndReadinessAxe(parentPage.page);
    const parentRequirement = parentPage.page.getByRole("listitem").filter({ hasText: family.parentName });
    await expect(parentRequirement).toContainText(/Parent\s*parent\s*Accepted.*not started/i);
    // The parent's own required row: accepted, not started (by state, not copy).
    await expect(parentRequirement.getByTestId("readiness-evidence-state")).toHaveAttribute("data-assessment-status", "accepted");
  } finally {
    await saveFinalScreenshot(teacherPage.page, testInfo, "fd2-teacher-next-steps-final.png");
    await saveFinalScreenshot(parentPage.page, testInfo, "fd2-teacher-parent-readiness-final.png");
    await teacherPage.close();
    await parentPage.close();
  }
});

test("FD-2: a caregiver's web submission does not overwrite the parent's learner access profile", async ({ browser }, testInfo) => {
  const family = await createFamily("caregiver");
  const parent = await principalPage(browser, family.parent, "PARENT", family.tenantId, family.parentToken);
  try {
    await assessThroughUi(parent.page, family.learnerId, PARENT_ACCESS_CHOICES);
    await stack.drainAssessmentOutbox();
    await grantConsentThroughUi(parent.page, family.learnerId, family.learnerName);
    await parent.page.goto(`/parent/learners/${family.learnerId}`);
    await expect(parent.page.getByRole("heading", { name: family.learnerName })).toBeVisible();
    const [parentAccess] = await stack.sql<Record<string, string>>(
      `SELECT communication_mode, device_interaction, response_method
       FROM parent_assessments
       WHERE learner_id = $1 AND submitted_by = $2 AND submitter_relationship = 'parent'`,
      [family.learnerId, family.parent.id],
    );
    const [beforeLearner] = await stack.sql<Record<string, string>>(
      `SELECT functioning_level, communication_mode FROM learners WHERE id = $1`,
      [family.learnerId],
    );

    const caregiver = await seedUser(stack, family.tenantId, "CAREGIVER", `FD2 ${family.learnerName} Caregiver`);
    const invite = await fetch(
      `${stack.familyUrl}/api/learners/${family.learnerId}/team/caregivers/invite`,
      {
        method: "POST",
        headers: {
          authorization: `Bearer ${family.parentToken}`,
          "content-type": "application/json",
        },
        body: JSON.stringify({ email: caregiver.email }),
      },
    );
    const inviteBody = await invite.json();
    expect([200, 201], JSON.stringify(inviteBody)).toContain(invite.status);
    expect(inviteBody.status).toBe("ACCEPTED");
    await stack.drainFamilyOutbox();
    const caregiverToken = await stack.signJwt({
      sub: caregiver.id,
      role: "CAREGIVER",
      tenantId: family.tenantId,
      email: caregiver.email,
    });
    const caregiverPage = await principalPage(browser, caregiver, "CAREGIVER", family.tenantId, caregiverToken);
    try {
      caregiverPage.page.on("response", async (response) => {
        const url = new URL(response.url());
        if (url.pathname.startsWith("/api/") && response.status() >= 400) {
          const body = await response.json().catch(() => null) as
            | { code?: unknown; error?: unknown; message?: unknown }
            | null;
          console.error(
            `[discovery-ui][caregiver-bff] ${response.status()} ${url.pathname} ${JSON.stringify({
              code: body?.code,
              error: body?.error,
              message: body?.message,
            })}`,
          );
        }
      });
      await assessThroughUi(caregiverPage.page, family.learnerId, {
        aac: "aac_device",
        guided: "guided",
        partner: "partner_response",
      });
      await expect(caregiverPage.page.getByRole("heading", { name: /submitted/i })).toBeVisible();
      const nextSteps = caregiverPage.page.getByTestId("contribution-next-steps");
      await expect(nextSteps).toBeVisible();
      await expect(nextSteps.getByRole("status")).toContainText(/Your input/i);
      await stack.drainAssessmentOutbox();
    } finally {
      await saveFinalScreenshot(caregiverPage.page, testInfo, "fd2-caregiver-assessment-final.png");
      await caregiverPage.close();
    }

    const caregiverRows = await stack.sql<Record<string, string>>(
      `SELECT communication_mode, device_interaction, response_method
       FROM parent_assessments
       WHERE learner_id = $1 AND submitted_by = $2 AND submitter_relationship = 'caregiver'`,
      [family.learnerId, caregiver.id],
    );
    expect(caregiverRows).toHaveLength(1);
    expect(caregiverRows[0].communication_mode).not.toBe("verbal");
    expect(caregiverRows[0].communication_mode).not.toBe(parentAccess.communication_mode);
    expect(caregiverRows[0].device_interaction).not.toBe(parentAccess.device_interaction);
    expect(caregiverRows[0].response_method).not.toBe(parentAccess.response_method);

    await parent.page.reload();
    await expect(parent.page.getByRole("heading", { name: family.learnerName })).toBeVisible();
    const [afterLearner] = await stack.sql<Record<string, string>>(
      `SELECT functioning_level, communication_mode FROM learners WHERE id = $1`,
      [family.learnerId],
    );
    expect(afterLearner).toEqual(beforeLearner);
  } finally {
    await saveFinalScreenshot(parent.page, testInfo, "fd2-caregiver-profile-final.png");
    await parent.close();
  }
});

/**
 * Walk the runner's own beats (intro, assent, access check, "Let's start")
 * from wherever it is, without assuming an item comes next: a resumed run may
 * have nothing left to answer and go straight to its result.
 */
async function enterRunner(page: Page): Promise<void> {
  const introCta = page.getByRole("button", { name: /Start .*'s discovery/i });
  const assent = page.getByRole("button", { name: /Yes, let's go!/i });
  await expect(introCta.or(assent)).toBeVisible();
  if (await introCta.isVisible().catch(() => false)) await introCta.click();
  await expect(assent).toBeVisible();
  await assent.click();
  const responseChoice = page.getByRole("button", { name: /Touch|Tap|Speak|Point/i }).first();
  await expect(responseChoice).toBeVisible();
  await responseChoice.click();
  const letsStart = page.getByRole("button", { name: /Let.s start/i });
  await expect(letsStart).toBeVisible();
  await letsStart.click();
}

/** Skip every remaining item (zero measurement effect) until the run asks for its exit ticket. */
async function skipUntilExitTicket(page: Page): Promise<number> {
  let skips = 0;
  for (let step = 0; step < 200; step += 1) {
    if (await page.getByTestId("baseline-exit-skip").isVisible().catch(() => false)) return skips;
    const keepGoing = page.getByTestId("baseline-break-keep-going");
    if (await keepGoing.isVisible().catch(() => false)) {
      await keepGoing.click();
      continue;
    }
    const skip = page.getByTestId("baseline-skip");
    if ((await skip.isVisible().catch(() => false)) && (await skip.isEnabled().catch(() => false))) {
      const responded = page.waitForResponse((response) =>
        response.url().includes("/respond") && response.request().method() === "POST",
      );
      await skip.click();
      await responded;
      skips += 1;
      continue;
    }
    await page.waitForTimeout(150);
  }
  throw new Error("the run never reached its exit ticket");
}

const sessionsOf = (learnerId: string) =>
  stack.sql<{ id: string; status: string; state_version: number; collection_hold_reason: string | null }>(
    `SELECT id, status, state_version, collection_hold_reason
       FROM adaptive_baseline_sessions WHERE learner_id = $1 ORDER BY created_at`,
    [learnerId],
  );

async function readyFamilyAtFirstItem(browser: Browser, label: string) {
  const family = await createFamily(label);
  const principal = await principalPage(browser, family.parent, "PARENT", family.tenantId, family.parentToken);
  await grantConsentThroughUi(principal.page, family.learnerId, family.learnerName);
  await assessThroughUi(principal.page, family.learnerId);
  await stack.drainAssessmentOutbox();
  // These journeys pin the LEGACY runner's mid-run behaviour, a surface the
  // web now serves only for an already-existing session: start it through
  // the production route (it enforces the same readiness gates), then walk
  // the real runner UI, which resumes that same session.
  await startLegacyRunByApi(family);
  await resumeLegacyDiscoveryThroughUi(principal.page, family);
  return { family, principal };
}

test("consent withdrawn mid-run sends the parent to the consent step, keeps the run, and resumes it after consent", async ({ browser }, testInfo) => {
  const { family, principal } = await readyFamilyAtFirstItem(browser, "withdrawn");
  const { page } = principal;
  try {
    // One answer is on file before the withdrawal.
    const firstResponse = page.waitForResponse((response) =>
      response.url().includes("/respond") && response.request().method() === "POST",
    );
    await page.getByTestId("baseline-skip").click();
    expect((await firstResponse).status()).toBe(200);
    await expect(page.getByTestId("baseline-skip")).toBeEnabled();
    const [before] = await sessionsOf(family.learnerId);
    expect(before.status).toBe("in_progress");

    // The guardian withdraws consent through the real route (the privacy page's call).
    const withdrawal = await page.request.post("/api/compliance/consent", {
      data: { action: "revoke", learnerId: family.learnerId },
    });
    expect(withdrawal.status()).toBe(200);
    expect((await withdrawal.json()).data).toMatchObject({ revoked: true, active: false });

    // The next write is refused. That is the consent step, not the error card.
    const refused = page.waitForResponse((response) =>
      response.url().includes("/respond") && response.request().method() === "POST",
    );
    await page.getByTestId("baseline-skip").click();
    expect((await refused).status()).toBe(409);
    await expect(page.getByTestId("baseline-consent-step")).toBeVisible();
    await expect(page.getByTestId("baseline-error")).toHaveCount(0);

    // Nothing was scored or advanced by the refused write, and no second run exists.
    const parked = await sessionsOf(family.learnerId);
    expect(parked).toHaveLength(1);
    expect(parked[0].id).toBe(before.id);
    expect(parked[0].status).toBe("in_progress");
    expect(parked[0].state_version).toBe(before.state_version);

    // The guardian consents again on that step, and the SAME run carries on.
    const consentBox = page.getByTestId("baseline-consent-step").getByRole("checkbox");
    if (!(await consentBox.isChecked())) await consentBox.check();
    await page.getByRole("button", { name: /I agree.*continue/i }).click();
    await enterRunner(page);
    await expect(page.getByTestId("baseline-skip")).toBeVisible({ timeout: 60_000 });
    const resumed = await sessionsOf(family.learnerId);
    expect(resumed).toHaveLength(1);
    expect(resumed[0].id).toBe(before.id);
    expect(resumed[0].collection_hold_reason).toBeNull();
    await consentAndReadinessAxe(page);
  } finally {
    await saveFinalScreenshot(page, testInfo, "consent-withdrawn-mid-run-final.png");
    await principal.close();
  }
});

test("a finalize that never arrived is finished on return: the same run, no new one, its own revision", async ({ browser }, testInfo) => {
  test.setTimeout(240_000);
  const { family, principal } = await readyFamilyAtFirstItem(browser, "lostfinalize");
  const { page } = principal;
  try {
    // The finalize request never reaches the server (a dropped connection).
    const isFinalize = (url: URL) => url.pathname.endsWith("/finalize");
    await page.route(isFinalize, (route) => route.abort("connectionreset"));
    await skipUntilExitTicket(page);
    await page.getByTestId("baseline-exit-skip").click();
    await expect(page.getByTestId("baseline-finalize-error")).toBeVisible({ timeout: 60_000 });

    // Every answer is saved; the run waits for its finalize and has no profile yet.
    const [waiting] = await sessionsOf(family.learnerId);
    expect(waiting.status).toBe("awaiting_finalization");
    expect(
      await stack.sql(`SELECT id FROM learner_adaptive_profiles WHERE source_baseline_session_id = $1`, [waiting.id]),
    ).toHaveLength(0);

    // The parent comes back later. The runner must finish THAT run, not offer a new one.
    await page.unroute(isFinalize);
    const query = new URLSearchParams({ learnerId: family.learnerId, name: family.learnerName });
    await page.goto(`/onboarding/baseline-adaptive?${query.toString()}`);
    await enterRunner(page);
    await expect(page.getByTestId("baseline-result")).toBeVisible({ timeout: 90_000 });

    const after = await sessionsOf(family.learnerId);
    expect(after).toHaveLength(1);
    expect(after[0].id).toBe(waiting.id);
    expect(after[0].status).toBe("completed");
    const revisions = await stack.sql<{ id: string }>(
      `SELECT id FROM learner_adaptive_profiles WHERE source_baseline_session_id = $1`,
      [waiting.id],
    );
    expect(revisions).toHaveLength(1);
  } finally {
    await saveFinalScreenshot(page, testInfo, "lost-finalize-resumed-final.png");
    await principal.close();
  }
});

test("the family setup home shows each child's canonical stage and refuses a learner that is not this parent's", async ({ browser }, testInfo) => {
  const family = await createFamily("setuphome");
  const siblingName = "FD2 setuphome Sibling";
  const siblingId = await seedLearner(stack, family.tenantId, family.parent.id, siblingName, "5");
  await seedPremiumPlan(stack, siblingId, family.tenantId, family.parent.id);
  const otherFamily = await createFamily("setuphome-other");
  const principal = await principalPage(browser, family.parent, "PARENT", family.tenantId, family.parentToken);
  const { page } = principal;
  try {
    // The first child's parent assessment is in; the sibling's is not.
    await grantConsentThroughUi(page, family.learnerId, family.learnerName);
    await assessThroughUi(page, family.learnerId);
    await stack.drainAssessmentOutbox();

    await page.goto("/onboarding/setup");
    await expect(page.locator('[data-station-state="choose"]')).toBeVisible();
    const stageOf = (learnerId: string) =>
      page.locator(`[data-testid="setup-child-stage"][data-learner-id="${learnerId}"]`);
    await expect(stageOf(family.learnerId)).toHaveAttribute("data-stage", "baseline");
    await expect(stageOf(family.learnerId)).toHaveAttribute("data-setup-complete", "false");
    await expect(stageOf(siblingId)).toHaveAttribute("data-stage", "parent_assessment");

    // What the page shows is the canonical projection's own current stage.
    for (const [learnerId, expected] of [
      [family.learnerId, "baseline"],
      [siblingId, "parent_assessment"],
    ] as const) {
      const projection = await fetch(`${stack.assessmentUrl}/api/assessments/onboarding/${learnerId}/projection`, {
        headers: { authorization: `Bearer ${family.parentToken}` },
      });
      expect(projection.status).toBe(200);
      expect((await projection.json()).currentStage).toBe(expected);
    }
    await consentAndReadinessAxe(page);

    // The parent chooses; nothing is picked for them. The choice opens that child's own setup.
    await page.locator(`[data-testid="setup-choose-child"][data-learner-id="${siblingId}"]`).click();
    await expect(page).toHaveURL(new RegExp(`learnerId=${siblingId}`));

    // A learner of another family is refused, and no sibling is shown in its place.
    await page.goto(`/onboarding/setup?learnerId=${otherFamily.learnerId}`);
    await expect(page.locator('[data-station-state="not-on-roster"]')).toBeVisible();
  } finally {
    await saveFinalScreenshot(page, testInfo, "setup-home-stage-final.png");
    await principal.close();
  }
});

test("an invitation is not accepted by an account of another role, and the right account is taken to its own task", async ({ browser }, testInfo) => {
  const family = await createFamily("invite");
  // A teacher's input is required for this learner.
  const requirements = await fetch(`${stack.assessmentUrl}/api/assessments/baseline/${family.learnerId}/requirements`, {
    method: "PUT",
    headers: { authorization: `Bearer ${family.parentToken}`, "content-type": "application/json" },
    body: JSON.stringify({ requirements: [{ evidenceType: "teacher_assessment", requirementScope: "role_any", required: true }] }),
  });
  expect(requirements.status).toBe(200);

  // The invited address belongs to an account that is NOT a teacher account.
  const invitee = await seedUser(stack, family.tenantId, "PARENT", "FD2 invite Wrong Role");
  const invite = await fetch(`${stack.familyUrl}/api/learners/${family.learnerId}/team/teachers/invite`, {
    method: "POST",
    headers: { authorization: `Bearer ${family.parentToken}`, "content-type": "application/json" },
    body: JSON.stringify({ email: invitee.email }),
  });
  const invited = await invite.json();
  expect([200, 201], JSON.stringify(invited)).toContain(invite.status);
  // Not seated silently: the account does not hold the invited role.
  expect(invited.status).toBe("PENDING");
  const inviteRow = () =>
    stack.sql<{ status: string; teacher_user_id: string | null }>(
      `SELECT status, teacher_user_id FROM learner_teachers WHERE learner_id = $1 AND teacher_email = $2`,
      [family.learnerId, invitee.email.toLowerCase()],
    );

  const asRole = async (role: "PARENT" | "TEACHER") =>
    principalPage(
      browser,
      invitee,
      role,
      family.tenantId,
      await stack.signJwt({ sub: invitee.id, role, tenantId: family.tenantId, email: invitee.email }),
    );

  const wrongRole = await asRole("PARENT");
  try {
    await wrongRole.page.goto("/accept-invite");
    await wrongRole.page.getByTestId("invite-accept-cta").click();
    const mismatch = wrongRole.page.getByTestId("invite-role-mismatch");
    await expect(mismatch).toBeVisible();
    await expect(mismatch).toHaveAttribute("data-required-role", "TEACHER");
    await expect(wrongRole.page.getByTestId("invite-accepted")).toHaveCount(0);
    // Nothing was bound; the invitation is still there for the right account.
    expect(await inviteRow()).toEqual([{ status: "PENDING", teacher_user_id: null }]);
    await consentAndReadinessAxe(wrongRole.page);
  } finally {
    await saveFinalScreenshot(wrongRole.page, testInfo, "invite-role-mismatch-final.png");
    await wrongRole.close();
  }

  // The same address is later a teacher account: the invitation is accepted and leads to the task.
  await stack.sql(`UPDATE users SET role = 'TEACHER' WHERE id = $1`, [invitee.id]);
  const teacher = await asRole("TEACHER");
  try {
    await teacher.page.goto("/accept-invite");
    await teacher.page.getByTestId("invite-accept-cta").click();
    await expect(teacher.page.getByTestId("invite-accepted")).toBeVisible();
    expect(await inviteRow()).toEqual([{ status: "ACCEPTED", teacher_user_id: invitee.id }]);

    // The relationship reaches the canonical service through family-svc's outbox.
    await stack.drainFamilyOutbox();
    const task = teacher.page.getByTestId("invite-task-cta");
    await expect(task).toBeVisible({ timeout: 20_000 });
    await expect(task).toHaveAttribute("data-task-state", "not_started");
    await expect(task).toHaveAttribute("data-access", "contribute_required");
    await task.click();
    await expect(teacher.page).toHaveURL(new RegExp(`/assessment/${family.learnerId}`));
  } finally {
    await saveFinalScreenshot(teacher.page, testInfo, "invite-accepted-task-final.png");
    await teacher.close();
  }
});

test("a finalize blocked by a required input that went missing names the reason, and finishes once the parent resolves it", async ({ browser }, testInfo) => {
  test.setTimeout(240_000);
  const family = await createFamily("blocked");
  // A named teacher's input is required, and that teacher is on the team and has submitted.
  const teacherUser = await seedUser(stack, family.tenantId, "TEACHER", "FD2 blocked Teacher");
  const invite = await fetch(`${stack.familyUrl}/api/learners/${family.learnerId}/team/teachers/invite`, {
    method: "POST",
    headers: { authorization: `Bearer ${family.parentToken}`, "content-type": "application/json" },
    body: JSON.stringify({ email: teacherUser.email }),
  });
  const invited = await invite.json();
  expect(invited.status, JSON.stringify(invited)).toBe("ACCEPTED");
  await stack.drainFamilyOutbox();
  const teacherToken = await stack.signJwt({ sub: teacherUser.id, role: "TEACHER", tenantId: family.tenantId, email: teacherUser.email });
  const put = await fetch(`${stack.assessmentUrl}/api/assessments/baseline/${family.learnerId}/requirements`, {
    method: "PUT",
    headers: { authorization: `Bearer ${family.parentToken}`, "content-type": "application/json" },
    body: JSON.stringify({
      requirements: [{
        evidenceType: "teacher_assessment",
        requirementScope: "member_specific",
        relationshipId: invited.id,
        assessorUserId: teacherUser.id,
        required: true,
      }],
    }),
  });
  expect(put.status).toBe(200);
  const teacherRequirement = (await put.json()).requirements.find((r: { evidenceType: string }) => r.evidenceType === "teacher_assessment");
  const submitted = await fetch(`${stack.assessmentUrl}/api/assessments/teacher`, {
    method: "POST",
    headers: { authorization: `Bearer ${teacherToken}`, "content-type": "application/json" },
    body: JSON.stringify({
      learnerId: family.learnerId,
      instrumentVersion: "teacher-v2",
      observations: "Learns best with visual anchors and short blocks.",
      strengths: ["patterns"],
    }),
  });
  expect(submitted.status).toBe(200);

  const principal = await principalPage(browser, family.parent, "PARENT", family.tenantId, family.parentToken);
  const { page } = principal;
  try {
    await grantConsentThroughUi(page, family.learnerId, family.learnerName);
    await assessThroughUi(page, family.learnerId);
    await stack.drainAssessmentOutbox();
    // The legacy runner's finalize behaviour is pinned below, so the run is
    // started through the production route and resumed in the real runner UI.
    await startLegacyRunByApi(family);
    await resumeLegacyDiscoveryThroughUi(page, family);

    // Mid-run the teacher is removed from the team. The run pinned the policy it started under.
    const removed = await fetch(`${stack.familyUrl}/api/learners/${family.learnerId}/team/members/${invited.id}`, {
      method: "DELETE",
      headers: { authorization: `Bearer ${family.parentToken}` },
    });
    expect(removed.status).toBe(200);
    await stack.drainFamilyOutbox();

    await skipUntilExitTicket(page);
    await page.getByTestId("baseline-exit-skip").click();

    // The card says WHY: a required contribution needs attention. Not a generic "try again".
    const card = page.getByTestId("baseline-finalize-error");
    await expect(card).toBeVisible({ timeout: 60_000 });
    await expect(card).toHaveAttribute("data-finalize-kind", "prerequisites");
    const [waiting] = await sessionsOf(family.learnerId);
    expect(waiting.status).toBe("awaiting_finalization");
    await consentAndReadinessAxe(page);

    // Trying again without resolving it is refused for the same reason.
    await page.getByTestId("baseline-finalize-retry").click();
    await expect(card).toHaveAttribute("data-finalize-kind", "prerequisites");
    expect((await sessionsOf(family.learnerId))[0].status).toBe("awaiting_finalization");

    // The parent removes the broken requirement; the same run then finishes.
    const waive = await fetch(
      `${stack.assessmentUrl}/api/assessments/baseline/${family.learnerId}/requirements/${teacherRequirement.id}/waive`,
      {
        method: "POST",
        headers: { authorization: `Bearer ${family.parentToken}`, "content-type": "application/json" },
        body: JSON.stringify({ reason: "teacher left the school" }),
      },
    );
    expect(waive.status).toBe(200);
    await page.getByTestId("baseline-finalize-retry").click();
    await expect(page.getByTestId("baseline-result")).toBeVisible({ timeout: 90_000 });
    const after = await sessionsOf(family.learnerId);
    expect(after).toHaveLength(1);
    expect(after[0]).toMatchObject({ id: waiting.id, status: "completed" });
  } finally {
    await saveFinalScreenshot(page, testInfo, "finalize-blocked-reason-final.png");
    await principal.close();
  }
});

test("the setup home names the parent's own instrument as theirs, a teacher's as the teacher's, and each required document on its own row", async ({ browser }, testInfo) => {
  const family = await createFamily("rows");
  const put = await fetch(`${stack.assessmentUrl}/api/assessments/baseline/${family.learnerId}/requirements`, {
    method: "PUT",
    headers: { authorization: `Bearer ${family.parentToken}`, "content-type": "application/json" },
    body: JSON.stringify({
      requirements: [
        { evidenceType: "teacher_assessment", requirementScope: "role_any", required: true },
        { evidenceType: "iep_document", requirementScope: "role_any", required: true },
        { evidenceType: "support_plan", requirementScope: "role_any", required: true },
      ],
    }),
  });
  expect(put.status).toBe(200);
  const requirementId = (type: string, body: { requirements: Array<{ id: string; evidenceType: string }> }) =>
    body.requirements.find((r) => r.evidenceType === type)!.id;
  const stored = await put.json();

  const principal = await principalPage(browser, family.parent, "PARENT", family.tenantId, family.parentToken);
  const { page } = principal;
  try {
    const query = new URLSearchParams({ learnerId: family.learnerId, name: family.learnerName });
    await page.goto(`/onboarding/setup?${query.toString()}`);
    const rows = page.locator("[data-checklist-item]");
    await expect(rows.first()).toBeVisible();
    const row = (type: string) => page.locator(`[data-checklist-item][data-evidence-type="${type}"]`);

    // The signed-in parent's own instrument: theirs, once, with Start.
    await expect(row("parent_assessment")).toHaveCount(1);
    await expect(row("parent_assessment")).toHaveAttribute("data-label-key", "yourParentAssessment");
    await expect(row("parent_assessment").locator('[data-checklist-action="start"]')).toBeVisible();
    await expect(page.locator('[data-checklist-item="stage:parent_assessment"]')).toHaveCount(0);

    // The teacher's requirement is the teacher's: not the parent's to start.
    await expect(row("teacher_assessment")).toHaveCount(1);
    await expect(row("teacher_assessment")).toHaveAttribute("data-label-key", "teacherAssessment");
    await expect(row("teacher_assessment").locator('[data-checklist-action="start"]')).toHaveCount(0);

    // Each required document is its own row, named by its own type, with its own state.
    const iep = page.locator(`[data-checklist-item^="req:${requirementId("iep_document", stored)}"]`);
    const plan = page.locator(`[data-checklist-item^="req:${requirementId("support_plan", stored)}"]`);
    await expect(iep).toHaveCount(1);
    await expect(plan).toHaveCount(1);
    await expect(iep).toHaveAttribute("data-label-key", "supportRecord");
    await expect(plan).toHaveAttribute("data-label-key", "support_plan");
    for (const document of [iep, plan]) {
      await expect(document.locator("xpath=ancestor::*[@data-checklist-group][1]")).toHaveAttribute("data-checklist-group", "required");
    }
    await consentAndReadinessAxe(page);
  } finally {
    await saveFinalScreenshot(page, testInfo, "setup-home-rows-final.png");
    await principal.close();
  }
});

test("a contributor whose submission has not reached the care team is told it is syncing, not counted, and sees it counted once it lands", async ({ browser }, testInfo) => {
  const family = await createFamily("syncing");
  const teacher = await makeTeacher(family);
  const teacherPage = await principalPage(browser, teacher.user, "TEACHER", family.tenantId, teacher.token);
  const parentPage = await principalPage(browser, family.parent, "PARENT", family.tenantId, family.parentToken);

  // The canonical store refuses this learner's teacher submission until the
  // hold is lifted: the delivery fails for real and the web app's own worker
  // retries it on its production backoff.
  const hold = `e2e_hold_teacher_sync_${Date.now()}`;
  const liftHold = async () => {
    await stack.sql(`DROP TRIGGER IF EXISTS ${hold} ON teacher_assessments`);
    await stack.sql(`DROP FUNCTION IF EXISTS ${hold}()`);
  };
  await stack.sql(
    `CREATE FUNCTION ${hold}() RETURNS trigger LANGUAGE plpgsql AS $hold$
     BEGIN
       IF NEW.learner_id = '${family.learnerId}'::uuid THEN
         RAISE EXCEPTION 'e2e: the canonical store is holding this submission';
       END IF;
       RETURN NEW;
     END $hold$`,
  );
  await stack.sql(`CREATE TRIGGER ${hold} BEFORE INSERT ON teacher_assessments FOR EACH ROW EXECUTE FUNCTION ${hold}()`);
  const canonicalRows = () =>
    stack.sql<{ n: number }>(
      `SELECT count(*)::int AS n FROM teacher_assessments WHERE learner_id = $1 AND submitted_by = $2`,
      [family.learnerId, teacher.user.id],
    );

  try {
    await grantConsentThroughUi(parentPage.page, family.learnerId, family.learnerName);
    await assessThroughUi(teacherPage.page, family.learnerId);

    // Submitted, and honestly not there yet: the status says syncing, the
    // receipt does not claim the input counted, and nothing reached the store.
    const { page } = teacherPage;
    const status = page.getByTestId("role-assessment-sync-status");
    const receipt = page.getByTestId("contribution-next-steps").locator("[data-readiness-state]");
    await expect(status).toHaveAttribute("data-sync-status", "sync_pending");
    await expect(page.getByTestId("role-assessment-check-sync")).toBeVisible();
    await expect(receipt).toHaveAttribute("data-counted", "required_syncing");
    expect(await canonicalRows()).toEqual([{ n: 0 }]);
    await consentAndReadinessAxe(page);
    await saveFinalScreenshot(page, testInfo, "contributor-syncing.png");

    // Coming back later shows the same thing: it is the server's state, not the page's.
    await page.reload();
    await expect(status).toHaveAttribute("data-sync-status", "sync_pending");
    await expect(receipt).toHaveAttribute("data-counted", "required_syncing");

    // The store recovers. The teacher does not resubmit: the retry delivers the
    // version they submitted, and "Check again" shows it once it has landed.
    await liftHold();
    await expect(async () => {
      await page.getByTestId("role-assessment-check-sync").click({ timeout: 2_000 }).catch(() => undefined);
      await expect(status).toHaveAttribute("data-sync-status", "synced", { timeout: 3_000 });
    }).toPass({ timeout: 150_000, intervals: [3_000] });
    await expect(page.getByTestId("role-assessment-check-sync")).toHaveCount(0);

    // Counted, once: the receipt now says so and the store holds one row.
    await page.reload();
    await expect(status).toHaveAttribute("data-sync-status", "synced");
    await expect(receipt).toHaveAttribute("data-counted", "required_confirmed");
    expect(await canonicalRows()).toEqual([{ n: 1 }]);
    await consentAndReadinessAxe(page);
  } finally {
    await liftHold().catch(() => undefined);
    await saveFinalScreenshot(teacherPage.page, testInfo, "contributor-counted-final.png");
    await teacherPage.close();
    await parentPage.close();
  }
});

test("school proctoring: a linked teacher runs Discovery only while the district permits it, is stopped calmly when it is withdrawn, and the parent resumes the same run", async ({ browser }, testInfo) => {
  const family = await createFamily("proctor");
  // Enrolled at a campus of the district: the district's policy edit rests on that.
  const [school] = await stack.sql<{ id: string }>(
    `INSERT INTO schools (tenant_id, name) VALUES ($1, 'E2E Proctor Campus') RETURNING id`,
    [family.tenantId],
  );
  await stack.sql(`UPDATE learners SET school_id = $1 WHERE id = $2`, [school.id, family.learnerId]);
  const teacher = await makeTeacher(family);
  const requirementsUrl = `${stack.assessmentUrl}/api/assessments/baseline/${family.learnerId}/requirements`;
  // Discovery waits only on the family here: the parent drops the teacher requirement.
  const cleared = await fetch(requirementsUrl, {
    method: "PUT",
    headers: { authorization: `Bearer ${family.parentToken}`, "content-type": "application/json" },
    body: JSON.stringify({ requirements: [] }),
  });
  expect(cleared.status).toBe(200);

  const district = await seedUser(stack, family.tenantId, "DISTRICT_ADMIN", "FD2 proctor District Admin");
  const districtToken = await stack.signJwt({
    sub: district.id,
    role: "DISTRICT_ADMIN",
    tenantId: family.tenantId,
    email: district.email,
  });
  /** The write the district's control makes: its own (empty) slice plus the proctoring value. */
  const setProctoring = (token: string, schoolProctoring: "permitted" | "not_permitted") =>
    fetch(requirementsUrl, {
      method: "PUT",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({ requirements: [], schoolProctoring }),
    });
  const proctoringOnFile = async () =>
    (await stack.sql<{ school_proctoring: string }>(
      `SELECT school_proctoring FROM baseline_requirement_sets WHERE learner_id = $1 AND status = 'active'`,
      [family.learnerId],
    )).map((row) => row.school_proctoring);

  const parentPage = await principalPage(browser, family.parent, "PARENT", family.tenantId, family.parentToken);
  const teacherPage = await principalPage(browser, teacher.user, "TEACHER", family.tenantId, teacher.token);
  const { page } = teacherPage;
  const entry = page.locator("[data-staff-discovery-state]");
  const teacherLearnerUrl = `/teacher/students/${family.learnerId}/adaptive`;
  try {
    // The family's part is done: consent on file and the parent's own input.
    await grantConsentThroughUi(parentPage.page, family.learnerId, family.learnerName);
    await assessThroughUi(parentPage.page, family.learnerId);
    await stack.drainAssessmentOutbox();

    // Not permitted: a roster link confers nothing. One line, no way in.
    await page.goto(teacherLearnerUrl);
    await expect(entry).toHaveAttribute("data-staff-discovery-state", "not-permitted");
    await expect(entry.getByRole("link")).toHaveCount(0);
    await consentAndReadinessAxe(page);

    // A parent cannot grant it; the district can.
    expect((await setProctoring(family.parentToken, "permitted")).status).toBe(403);
    expect(await proctoringOnFile()).toEqual(["not_permitted"]);
    const granted = await setProctoring(districtToken, "permitted");
    expect(granted.status, await granted.clone().text()).toBe(200);
    expect(await proctoringOnFile()).toEqual(["permitted"]);

    // Permitted: the teacher's learner page offers the start, and it leads to the proctored run.
    await page.reload();
    await expect(entry).toHaveAttribute("data-staff-discovery-state", "startable");
    await entry.getByRole("link").click();
    await expect(page).toHaveURL(new RegExp(`/discovery/${family.learnerId}`));

    // A fresh learner is served the generated discovery welcome here. The
    // legacy proctored run this journey pins is started through the
    // production start route AS THE TEACHER (the school_proctor capability
    // the run rows below assert), and the runner then auto-resumes it.
    await expect(page.getByRole("heading", { name: /find your starting point/i })).toBeVisible();
    await consentAndReadinessAxe(page);
    await startLegacyRunByApi(family, teacher.token);
    await page.reload();

    // Who is acting is on screen while the run is open.
    const banner = page.getByTestId("proctor-attribution-banner");
    await expect(page.getByTestId("baseline-skip")).toBeVisible({ timeout: 60_000 });
    await expect(banner).toBeVisible();

    // The teacher enters one answer. It is recorded as the proctor's, never as the learner's own.
    const answered = page.waitForResponse((response) =>
      response.url().includes("/respond") && response.request().method() === "POST",
    );
    // Discovery choices are a radio group (ChoiceShell): pick one, then confirm.
    await page.getByRole("radiogroup").getByRole("radio").first().click();
    await page.getByRole("button", { name: /That's my answer/i }).click();
    expect((await answered).status()).toBe(200);
    await expect(page.getByTestId("baseline-skip")).toBeEnabled();
    const [run] = await stack.sql<{ id: string; status: string; state_version: number; started_by_capability: string }>(
      `SELECT id, status, state_version, started_by_capability FROM adaptive_baseline_sessions WHERE learner_id = $1`,
      [family.learnerId],
    );
    expect(run).toMatchObject({ status: "in_progress", started_by_capability: "school_proctor" });
    const answersBy = () =>
      stack.sql<{ answered_capability: string; answered_by_actor_id: string }>(
        `SELECT answered_capability, answered_by_actor_id FROM baseline_generated_items
          WHERE session_id = $1 AND status = 'answered' ORDER BY sequence`,
        [run.id],
      );
    expect(await answersBy()).toEqual([{ answered_capability: "school_proctor", answered_by_actor_id: teacher.user.id }]);

    // The teacher's learner page now offers Resume, not Start.
    const second = await teacherPage.page.context().newPage();
    await second.goto(teacherLearnerUrl);
    await expect(second.locator("[data-staff-discovery-state]")).toHaveAttribute("data-staff-discovery-state", "in-progress");
    await second.close();

    // The district withdraws proctoring mid-run. Authority is current, not what it was at start.
    expect((await setProctoring(districtToken, "not_permitted")).status).toBe(200);
    const refused = page.waitForResponse((response) =>
      response.url().includes("/respond") && response.request().method() === "POST",
    );
    await page.getByTestId("baseline-skip").click();
    expect((await refused).status()).toBe(403);

    // A calm stop: no error card, nothing about the family, and nothing written.
    await expect(page.getByTestId("proctor-policy-withdrawn")).toBeVisible();
    await expect(page.getByTestId("baseline-error")).toHaveCount(0);
    await expect(page.getByTestId("baseline-consent-step")).toHaveCount(0);
    await consentAndReadinessAxe(page);
    expect(await sessionsOf(family.learnerId)).toEqual([
      { id: run.id, status: "in_progress", state_version: run.state_version, collection_hold_reason: null },
    ]);
    expect(await answersBy()).toHaveLength(1);

    // The run is intact: the parent carries on in the same run, and the teacher has no way back in.
    const resume = new URLSearchParams({ learnerId: family.learnerId, name: family.learnerName });
    await parentPage.page.goto(`/onboarding/baseline-adaptive?${resume.toString()}`);
    await enterRunner(parentPage.page);
    await expect(parentPage.page.getByTestId("baseline-skip")).toBeVisible({ timeout: 60_000 });
    await expect(parentPage.page.getByTestId("proctor-attribution-banner")).toHaveCount(0);
    expect((await sessionsOf(family.learnerId)).map((s) => s.id)).toEqual([run.id]);
    await page.goto(teacherLearnerUrl);
    await expect(entry).toHaveAttribute("data-staff-discovery-state", "not-permitted");
  } finally {
    await saveFinalScreenshot(page, testInfo, "school-proctor-final.png");
    await saveFinalScreenshot(parentPage.page, testInfo, "school-proctor-parent-resume-final.png");
    await teacherPage.close();
    await parentPage.close();
  }
});
