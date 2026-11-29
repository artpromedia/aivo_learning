import { expect, test, type Browser, type Page } from "@playwright/test";

const BASE = process.env.E2E_BASE_URL;
const enabled = process.env.E2E_S12_SYNTHETIC_IEP === "1";

function fixture(name: string): string {
  const value = process.env[`E2E_S12_${name}`];
  if (!value) throw new Error(`Missing E2E_S12_${name} for the synthetic IEP fixture.`);
  return value;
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
  const draftLearnerId = fixtureId("DRAFT_LEARNER_ID");
  expect(draftLearnerId, "Use a separate unsigned draft so its goal edit cannot invalidate the signed activation fixture.")
    .not.toBe(learnerId);
  const planId = fixtureId("PLAN_ID");
  const goalId = fixtureId("GOAL_ID");
  const consentId = fixtureId("CONSENT_ID");
  const meetingId = fixtureId("MEETING_ID");
  const prescriptionId = fixtureId("PRESCRIPTION_ID");
  const statement = fixture("GOAL_STATEMENT");
  const scheduledFor = fixture("SERVICE_DATETIME_UTC");
  expect(scheduledFor).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d$/);
  const serviceDay = scheduledFor.slice(0, 10);
  const period = { start: serviceDay, end: serviceDay, label: "S12 synthetic service report" };
  const api = "/api/iep-canonical";
  const caseManager = await signIn(browser, "CASE_MANAGER");
  const guardian = await signIn(browser, "PARENT");
  const provider = await signIn(browser, "THERAPIST");

  await test.step("Staff save and reopen a draft goal", async () => {
    const path = `/staff/iep/${draftLearnerId}/edit`;
    await caseManager.goto(path);
    await caseManager.getByRole("button", { name: "Goals", exact: true }).click();
    const goal = caseManager.getByLabel(/Goal statement/i).first();
    const changed = `S12 synthetic goal revision ${Date.now()}`;
    await goal.fill(changed);
    const saved = caseManager.waitForResponse((res) => res.request().method() === "PATCH" &&
      /\/api\/iep-canonical\/goals\/[^/]+$/.test(new URL(res.url()).pathname));
    await caseManager.getByRole("button", { name: /save goal/i }).first().click();
    expect((await saved).ok()).toBe(true);
    await caseManager.reload();
    await caseManager.getByRole("button", { name: "Goals", exact: true }).click();
    await expect(caseManager.getByLabel(/Goal statement/i).first()).toHaveValue(changed);
  });

  await test.step("Open the completed meeting and record the guardian's bound consent", async () => {
    await caseManager.goto(`/staff/iep/${learnerId}/meetings/${meetingId}`);
    await expect(caseManager.getByRole("heading", { name: "Decisions log" })).toBeVisible();
    await expect(caseManager.getByText(fixture("MEETING_PURPOSE"), { exact: true })).toBeVisible();
    await guardian.goto(`/family/${learnerId}/iep`);
    const decision = guardian.waitForResponse((res) => res.request().method() === "POST" &&
      new URL(res.url()).pathname === `${api}/consents/${consentId}/decision`);
    await guardian.getByRole("button", { name: "Grant consent" }).click();
    const response = await decision;
    expect(response.ok()).toBe(true);
    expect(await response.json()).toMatchObject({ id: consentId, state: "granted" });
  });

  await test.step("Staff activate the same IEP", async () => {
    await caseManager.goto(`/staff/iep/${learnerId}/activate`);
    await caseManager.getByRole("button", { name: /Review activation of version/ }).click();
    const activation = caseManager.waitForResponse((res) => res.request().method() === "POST" &&
      new URL(res.url()).pathname === `${api}/plans/${planId}/activate`);
    await caseManager.getByRole("button", { name: /^Activate version/ }).click();
    expect((await activation).ok()).toBe(true);
    await expect(caseManager.getByText(/Version \d+ is active — recorded by the IEP service/)).toBeVisible();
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
    await expect(provider.getByText("Delivery receipt")).toBeVisible();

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
    await expect(report.getByText(/: 15 service minutes delivered$/)).toBeVisible();
  });
});
