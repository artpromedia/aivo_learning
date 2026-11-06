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
const FUNCTIONING_LEVEL_TO_DTO: Record<string, number> = {
  STANDARD: 1,
  SUPPORTED: 2,
  LOW_VERBAL: 3,
  NON_VERBAL: 4,
  PRE_SYMBOLIC: 5,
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
    const sectionSave = page.waitForResponse((response) =>
      response.url().includes("/api/assessments/") &&
      response.request().method() === "PATCH",
    );
    await continueButton.click();
    await sectionSave;
  }

  const attestation = page.getByRole("checkbox");
  if (await attestation.count()) {
    const first = attestation.first();
    if (await first.isVisible() && !(await first.isChecked())) await first.check();
  } else {
    await page.getByText(/These answers reflect my own observations/i).click();
  }
  await page.getByRole("button", { name: "Submit assessment", exact: true }).click();
  await expect(page.getByText(/submitted|syncing/i).first()).toBeVisible();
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

async function parentLearnerFunctioningLevel(page: Page, learnerId: string): Promise<number> {
  const response = await page.request.get("/api/parent/learners");
  const body = await response.json() as {
    status?: string;
    data?: Array<{ id: string; functioningLevel?: number }>;
  };
  expect(response.status(), JSON.stringify(body)).toBe(200);
  expect(body.status).toBe("success");
  const learner = body.data?.find((row) => row.id === learnerId);
  expect(learner).toBeDefined();
  expect(typeof learner?.functioningLevel).toBe("number");
  console.log(
    `[discovery-ui][parent-roster] GET /api/parent/learners ${response.status()} learner=${learnerId} functioningLevel=${learner!.functioningLevel}`,
  );
  return learner!.functioningLevel!;
}

async function grantConsentThroughUi(page: Page, learnerId: string, learnerName: string): Promise<void> {
  const query = new URLSearchParams({ learnerId, name: learnerName, step: "consent" });
  await page.goto(`/onboarding/baseline-adaptive?${query.toString()}`);
  await expect(page.getByRole("checkbox").first()).toBeVisible();
  await page.getByRole("checkbox").first().check();
  await page.getByRole("button", { name: /I agree.*continue/i }).click();
  await expect(page.getByRole("button", { name: /Yes, let's go!/i })).toBeVisible();
}

async function startDiscovery(page: Page): Promise<void> {
  await page.getByRole("button", { name: /Start the baseline|Start discovery/i }).click();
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
    await expect(principal.page.getByText("Ready", { exact: true })).toBeVisible();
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
    await expect(principal.page.getByRole("button", { name: /Yes|I agree|Continue/i }).first()).toBeVisible();
    await principal.page.goBack();
    await expect(principal.page.getByTestId("readiness-guardian-consent")).toHaveCount(0);
    await expect(principal.page.getByText("Ready", { exact: true })).toBeVisible();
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
    await expect(parentPage.page.getByText(/Waiting for .*required input/i)).toBeVisible();
    await consentAndReadinessAxe(parentPage.page);
    const parentRequirement = parentPage.page.getByRole("listitem").filter({ hasText: family.parentName });
    await expect(parentRequirement).toContainText(/Parent\s*parent\s*Accepted.*not started/i);
    await expect(parentPage.page.getByText(/isn't finished yet|not started/i).first()).toBeVisible();
  } finally {
    await saveFinalScreenshot(teacherPage.page, testInfo, "fd2-teacher-next-steps-final.png");
    await saveFinalScreenshot(parentPage.page, testInfo, "fd2-teacher-parent-readiness-final.png");
    await teacherPage.close();
    await parentPage.close();
  }
});

test("FD-2: a caregiver submission does not change the functioning level the parent's app receives", async ({ browser }, testInfo) => {
  const family = await createFamily("caregiver");
  const parent = await principalPage(browser, family.parent, "PARENT", family.tenantId, family.parentToken);
  try {
    await assessThroughUi(parent.page, family.learnerId, PARENT_ACCESS_CHOICES);
    await stack.drainAssessmentOutbox();
    await grantConsentThroughUi(parent.page, family.learnerId, family.learnerName);
    await parent.page.goto(`/parent/learners/${family.learnerId}`);
    await expect(parent.page.getByRole("heading", { name: family.learnerName })).toBeVisible();
    const functioningLevelBefore = await parentLearnerFunctioningLevel(parent.page, family.learnerId);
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

    const functioningLevelAfter = await parentLearnerFunctioningLevel(parent.page, family.learnerId);
    expect(functioningLevelAfter).toBe(functioningLevelBefore);
    expect(functioningLevelBefore).toBe(FUNCTIONING_LEVEL_TO_DTO[beforeLearner.functioning_level]);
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
