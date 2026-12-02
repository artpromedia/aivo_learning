import { expect, test, type Browser, type Page } from "@playwright/test";

const BASE = process.env.E2E_BASE_URL;
const enabled = process.env.E2E_S12_SYNTHETIC_IEP === "1";

function fixture(name: string): string {
  const value = process.env[`E2E_S12_${name}`];
  if (!value) throw new Error(`Missing E2E_S12_${name} for the synthetic IEP fixture.`);
  return value;
}

/**
 * An element's whole text, for a role locator's `hasText` filter. This suite
 * selects by role and filters on the data it wrote: the copy-selector ratchet
 * (e2e/copy-selector-baseline.json) allows it no text locator. Surrounding
 * and repeated whitespace is ignored, as an exact text locator ignores it.
 */
function exactly(text: string): RegExp {
  const escaped = text.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+");
  return new RegExp(`^\\s*${escaped}\\s*$`);
}

function fixtureId(name: string): string {
  const value = fixture(name);
  if (!/^[a-f\d-]{36}$/i.test(value)) throw new Error(`E2E_S12_${name} must be a fixture UUID.`);
  return value;
}

async function signIn(browser: Browser, persona: string): Promise<Page> {
  const context = await browser.newContext({ baseURL: BASE, locale: "en-US", timezoneId: "UTC" });
  const page = await context.newPage();
  await page.goto("/signin/legacy");
  await page.locator('input[name="email"]').fill(fixture(`${persona}_EMAIL`));
  await page.locator('input[name="password"]').fill(fixture(`${persona}_PASSWORD`));
  await page.getByRole("button", { name: /sign in/i }).first().click();
  await page.waitForURL((url) => !url.pathname.startsWith("/signin"));
  return page;
}

/** Use a disposable district because consent, activation and logged minutes persist. */
test("S12: canonical IEP from staff draft and meeting to guardian report", async ({ browser }) => {
  test.skip(!enabled, "S12 needs the dedicated synthetic staging district. Set E2E_S12_SYNTHETIC_IEP=1.");
  test.setTimeout(240_000);
  if (!BASE || !["staging.aivolearning.com", "localhost", "127.0.0.1"].includes(new URL(BASE).hostname)) {
    throw new Error("S12 requires the staging host or a local fixture, never a production URL.");
  }
  const learnerId = fixtureId("LEARNER_ID");
  const planId = fixtureId("PLAN_ID");
  const versionId = fixtureId("VERSION_ID");
  const goalId = fixtureId("GOAL_ID");
  const meetingId = fixtureId("MEETING_ID");
  const prescriptionId = fixtureId("PRESCRIPTION_ID");
  const statement = `S12 synthetic goal revision ${Date.now()}`;
  const scheduledFor = fixture("SERVICE_DATETIME_UTC");
  expect(scheduledFor).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d$/);
  const serviceDay = scheduledFor.slice(0, 10);
  const period = { start: serviceDay, end: serviceDay, label: "S12 synthetic service report" };
  const api = "/api/iep-canonical";
  const caseManager = await signIn(browser, "CASE_MANAGER");
  const guardian = await signIn(browser, "PARENT");
  const provider = await signIn(browser, "THERAPIST");

  await test.step("Staff save, reopen and submit the draft goal", async () => {
    await caseManager.goto(`/staff/iep/${learnerId}/edit`);
    await caseManager.getByRole("button", { name: "Goals", exact: true }).click();
    await caseManager.getByLabel(/Goal statement/i).fill(statement);
    const saved = caseManager.waitForResponse((res) => res.request().method() === "PATCH" &&
      new URL(res.url()).pathname === `${api}/goals/${goalId}`);
    await caseManager.getByRole("button", { name: "Save goal" }).click();
    const goal = await saved;
    expect(goal.ok()).toBe(true);
    expect(await goal.json()).toMatchObject({ id: goalId, versionId, statement });
    await caseManager.reload();
    await caseManager.getByRole("button", { name: "Goals", exact: true }).click();
    await expect(caseManager.getByLabel(/Goal statement/i)).toHaveValue(statement);
    await caseManager.getByRole("button", { name: "Review & submit" }).click();
    await caseManager.getByLabel(/Reason \(recorded on the transition\)/).fill("S12 synthetic review");
    const submitted = caseManager.waitForResponse((res) => res.request().method() === "POST" &&
      new URL(res.url()).pathname === `${api}/plans/${planId}/transition`);
    await caseManager.getByRole("button", { name: "Submit for team review" }).click();
    expect((await submitted).ok()).toBe(true);
  });

  await test.step("Record a decision in the IEP meeting", async () => {
    await caseManager.goto(`/staff/iep/${learnerId}/meetings/${meetingId}`);
    await expect(caseManager.getByRole("heading", { name: "Decisions log" })).toBeVisible();
    await expect(caseManager.getByRole("paragraph").filter({ hasText: exactly(fixture("MEETING_PURPOSE")) })).toBeVisible();
    await caseManager.getByLabel("Subject", { exact: true }).fill("Synthetic goal review");
    await caseManager.getByLabel("Decision", { exact: true }).fill(statement);
    await caseManager.getByRole("button", { name: "Record decision" }).click();
    const recordedDecision = caseManager.getByRole("region", { name: "Decisions log" }).getByRole("listitem").filter({ hasText: statement });
    await expect(recordedDecision).toBeVisible();
    await caseManager.reload();
    await expect(recordedDecision).toBeVisible();
  });

  await test.step("Record review transitions and the guardian's bound consent", async () => {
    let from = "team_review";
    for (const to of ["approval_pending", "signature_pending", "approved"]) {
      const transition = await caseManager.request.post(`${api}/plans/${planId}/transition`, {
        data: { toState: to, expectedFromState: from, reason: "S12 synthetic team review" },
      });
      expect(transition.ok()).toBe(true);
      from = to;
    }
    await caseManager.goto(`/staff/iep/${learnerId}/consent`);
    await caseManager.getByRole("button", { name: "Request a consent" }).click();
    await caseManager.getByLabel("Consent kind").selectOption("initial_services");
    await caseManager.getByLabel(/Consent text/).fill("I consent to the initial provision of services described in this synthetic IEP.");
    const requested = caseManager.waitForResponse((res) => res.request().method() === "POST" &&
      new URL(res.url()).pathname === `${api}/learners/${learnerId}/consents`);
    await caseManager.getByRole("button", { name: "Send the consent request" }).click();
    const result = await requested;
    expect(result.status()).toBe(201);
    const consent = await result.json() as { id: string; state: string; versionId: string };
    expect(consent).toMatchObject({ versionId, state: "pending" });

    await guardian.goto(`/family/${learnerId}/iep`);
    const decision = guardian.waitForResponse((res) => res.request().method() === "POST" &&
      new URL(res.url()).pathname === `${api}/consents/${consent.id}/decision`);
    await guardian.getByRole("button", { name: "Grant consent" }).click();
    const response = await decision;
    expect(response.ok()).toBe(true);
    expect(await response.json()).toMatchObject({ id: consent.id, state: "granted" });
  });

  await test.step("Sign the revised version and activate it from the staff page", async () => {
    const version = await caseManager.request.get(`${api}/versions/${versionId}`);
    expect(version.ok()).toBe(true);
    const { contentHash } = await version.json() as { contentHash: string };
    expect(contentHash).toMatch(/^[a-f\d]{64}$/i);
    for (const [page, persona, signerRole] of [
      [guardian, "PARENT", "parent_guardian"],
      [caseManager, "CASE_MANAGER", "case_manager"],
    ] as const) {
      const signature = await page.request.post(`${api}/versions/${versionId}/signatures`, {
        data: {
          signerRole, intent: "agreement", consentEstablishing: false, signatureKind: "typed",
          typedName: fixture(`${persona}_NAME`), signedText: "I agree to this synthetic IEP.", versionHash: contentHash,
        },
      });
      expect(signature.status()).toBe(201);
    }
    await caseManager.goto(`/staff/iep/${learnerId}/activate`);
    await caseManager.getByRole("button", { name: /Review activation of version/ }).click();
    const activation = caseManager.waitForResponse((res) => res.request().method() === "POST" &&
      new URL(res.url()).pathname === `${api}/plans/${planId}/activate`);
    await caseManager.getByRole("button", { name: /^Activate version/ }).click();
    const activated = await activation;
    expect(activated.ok()).toBe(true);
    expect(await activated.json()).toMatchObject({ version: { id: versionId, state: "active" } });
    await expect(caseManager.getByRole("status").filter({ hasText: /Version \d+ is active — recorded by the IEP service/ })).toBeVisible();
  });

  await test.step("The therapist's minutes reach the released family report", async () => {
    await provider.goto("/providers/me/services");
    await provider.getByLabel("Service prescription").selectOption(prescriptionId);
    await provider.getByLabel("Scheduled for").fill(scheduledFor);
    await provider.getByLabel("Delivered minutes").fill("15");
    const delivery = provider.waitForResponse((res) => res.request().method() === "POST" &&
      new URL(res.url()).pathname === `${api}/service-deliveries`);
    await provider.getByRole("button", { name: "Log session" }).click();
    const recorded = await delivery;
    expect(recorded.ok()).toBe(true);
    expect(await recorded.json()).toMatchObject({ servicePrescriptionId: prescriptionId, deliveredMinutes: 15 });
    // The receipt chip is a status inside the confirmation's own status: take the inner one.
    await expect(provider.getByRole("status").filter({ hasText: "Delivery receipt" }).filter({ hasNot: provider.getByRole("status") })).toBeVisible();

    // Report authoring/release has a canonical API. Use the case manager's
    // existing browser session, then open the released copy as the guardian.
    const progress = await caseManager.request.get(`${api}/goals/${goalId}/progress`, {
      params: { asOf: `${serviceDay}T23:59:59.999Z` },
    });
    expect(progress.ok()).toBe(true);
    const created = await caseManager.request.post(`${api}/plans/${planId}/progress-reports`, {
      data: { reportingPeriod: period, goals: [{ goalId, narrative: "S12 synthetic goal progress." }] },
    });
    expect(created.status()).toBe(201);
    const { id: reportId } = await created.json() as { id: string };
    const released = await caseManager.request.post(`${api}/progress-reports/${reportId}/release`, { data: {} });
    expect(released.ok()).toBe(true);

    await guardian.goto(`/family/${learnerId}/reports`);
    await guardian.getByRole("button", { name: `View report — ${period.label}` }).click();
    const report = guardian.getByRole("region", { name: "Viewed progress report" });
    await expect(report.getByRole("heading", { name: statement, exact: true })).toBeVisible();
    await expect(report.getByRole("paragraph").filter({ hasText: /: 15 service minutes delivered$/ })).toBeVisible();
  });
});
