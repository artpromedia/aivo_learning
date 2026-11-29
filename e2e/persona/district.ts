import { expect, type Browser, type Page } from "@playwright/test";
import { button, emailEntry, visitAs, type PersonaData } from "./fixtures";

export async function districtRoster(browser: Browser, base: string, p: Page, district: PersonaData["p2"]) {
  await visitAs(browser, base, "district", async admin => {
    await admin.goto(`/district-access?token=${encodeURIComponent(district.districtInvite)}`);
    await button(admin, /accept/i).click();
    await expect(admin.getByText(/accepted|district setup|invitation.*complete/i).first()).toBeVisible();
    await admin.goto("/admin/district/launch/da2");
    await expect(admin.locator("main")).toContainText(district.schoolName);
  });
  await visitAs(browser, base, "school", async admin => {
    await admin.goto("/admin/school/import");
    await admin.locator("#learner-import-csv").fill(district.rosterCsv);
    await button(admin, /validate/i).click();
    await expect(admin.locator("main")).toContainText(/30/);
    await button(admin, /start import|confirm import|import 30/i).click();
    await expect(admin.getByRole("status").filter({ hasText: /30.*(import|creat)|(import|creat).*30/i })).toBeVisible();
  });
  await emailEntry(p, district.teacherEmail, district.teacherPassword, district.emailCode, false);
  const rosterRead = p.waitForResponse(response =>
    new URL(response.url()).pathname.endsWith("/api/family/teacher/students") &&
    response.request().method() === "GET",
  );
  await p.goto("/teacher/students");
  const rosterResponse = await rosterRead;
  expect(rosterResponse.ok()).toBe(true);
  const expectedNames = Array.from({ length: 30 }, (_, index) => `Synthetic Student ${String(index + 1).padStart(2, "0")}`);
  const roster = await rosterResponse.json() as Array<{ name: string }>;
  expect(roster.map(row => row.name).sort()).toEqual(expectedNames);
  for (const name of expectedNames) await expect(p.getByText(name, { exact: true })).toHaveCount(1);

  const selection = district.assignment;
  await p.goto("/teacher/assignments");
  const section = p.getByTestId("adaptive-assignments");
  await section.getByTestId("open-create-adaptive-assignment").click();
  const form = section.getByTestId("create-adaptive-assignment-form");
  await form.getByTestId("adaptive-subject").selectOption(selection.subject);
  await form.getByRole("searchbox").fill(selection.skillCode);
  await form.getByTestId("adaptive-skill").selectOption(selection.skillCode);
  await form.getByTestId("adaptive-standard").selectOption(selection.standard);
  await form.getByTestId("adaptive-classroom").selectOption(selection.classroomId);
  await form.getByTestId("adaptive-target-type").selectOption("learner");
  await form.getByTestId("adaptive-learner").selectOption(selection.learnerId);
  const title = `S10 ${selection.skillCode} ${Date.now()}`;
  await form.getByRole("textbox").fill(title);
  await form.getByTestId("submit-adaptive-assignment").click();
  await expect(form).toBeHidden();
  await p.reload();
  await expect(section.getByText(title, { exact: true })).toBeVisible();
  await visitAs(browser, base, "school", async admin => {
    await admin.goto("/admin/school/learners?q=Synthetic+Student");
    const rows = admin.getByRole("row").filter({ has: admin.getByText(/^Synthetic Student \d{2}$/, { exact: true }) });
    await expect(rows).toHaveCount(30);
    for (let i = 1; i <= 30; i++) {
      const name = `Synthetic Student ${String(i).padStart(2, "0")}`;
      const row = rows.filter({ has: admin.getByText(name, { exact: true }) });
      const plan = row.getByTestId("school-learner-plan");
      await expect(plan).toBeVisible();
      // The P2 district fixture provisions an Enterprise seat pool.
      await expect(plan).toHaveAttribute("data-plan-id", "enterprise");
      await expect(plan).toHaveAttribute("data-contract-seat", "assigned");
      await expect(plan).toContainText(/contract.*enterprise/i);
      await expect(row.getByTestId("school-learner-seat-warning")).toHaveCount(0);
    }
  });
}

export async function schoolBadge(p: Page, badge: string, learnerId: string) {
  await p.goto("/signin/learner");
  await p.getByTestId("school-badge-toggle").click();
  const form = p.getByTestId("school-badge-form");
  await form.locator('input[name="badgeToken"]').fill(badge);
  await form.locator('button[type="submit"]').click();
  await expect(p).toHaveURL(/\/learner\/?(?:\?.*)?$/);
  const stageEntry = p.getByTestId(/^today-start-/).and(button(p, /^(?:start|continue|empezar|continuar):/i)).filter({ visible: true });
  const planEntry = p.getByTestId(/^plan-card-/).getByRole("link").filter({ visible: true });
  await stageEntry.or(planEntry).first().click();
  const start = p.getByTestId("lesson-start");
  const studio = p.getByTestId("studio-envelope-host");
  const playable = p.locator('[data-playable-lesson="true"]');
  await expect(start.or(studio).or(playable).first()).toBeVisible();
  if (await start.isVisible()) await start.click();
  await expect(studio.or(playable).first()).toBeVisible();
  await expect(p.locator("[data-first-lesson-learner]")).toHaveAttribute("data-first-lesson-learner", learnerId);
}

export async function inviteDistrictPlacementParent(p: Page, learnerId: string) {
  await p.goto(`/teacher/students/${encodeURIComponent(learnerId)}/adaptive`);
  const placements = p.getByTestId("placement-parent-consent");
  const consent = placements.first();
  await expect(consent).toHaveAttribute("data-learner-id", learnerId);
  await expect(consent.getByText("Parent consent needed", { exact: true })).toBeVisible();
  await expect(placements.getByRole("button", { name: /approve|accept/i })).toHaveCount(0);
  await button(consent, /^invite parent$/i).click();
  await expect(consent.getByLabel("Parent email", { exact: true })).toBeEditable();
  await expect(button(consent, /^send invitation$/i)).toBeEnabled();
}

export async function approveDistrictBrain(p: Page, learnerId: string) {
  await p.goto(`/admin/district/learners/${encodeURIComponent(learnerId)}/brain`);
  const review = p.getByTestId("district-brain-review");
  await expect(review).toHaveAttribute("data-learner-id", learnerId);
  const pending = review.getByTestId("district-brain-pending");
  const unavailable = review.getByTestId("district-brain-unavailable");
  await expect(pending.or(unavailable)).toBeVisible();
  expect(await pending.isVisible(), "Canonical district brain review must be available for the parentless S11 learner.").toBe(true);
  const before = await pending.getAttribute("data-brain-version");
  expect(before).toMatch(/^\d+$/);

  const approve = button(review, /^approve virtual brain$/i);
  await expect(approve).toBeDisabled();
  await review.getByLabel(/school is authorized/i).check();
  await review.getByLabel(/responsible AI guidelines/i).check();
  await approve.click();
  const approved = review.getByTestId("district-brain-approved");
  await expect(approved).toHaveText("Virtual Brain approved.");
  const after = await approved.getAttribute("data-brain-version");
  expect(Number(after)).toBeGreaterThan(Number(before));
  await p.reload();
  await expect(approved).toHaveAttribute("data-brain-version", after!);
}

export async function iepLifecycle(browser: Browser, base: string, district: PersonaData["p2"]) {
  const learner = encodeURIComponent(district.learnerId);
  let goalId = "";
  let planId = "";
  let reportId = "";
  let contentHash = "";
  let serviceDay = "";
  const goal = district.goal + " " + Date.now();
  const narrative = "The team reviewed this goal during the reporting period.";
  const prefix = "/api/iep-canonical";
  // The fixture supplies a draft, scheduled meeting and service prescription.
  await visitAs(browser, base, "teacher", async p => {
    await p.goto(`/staff/iep/${learner}/edit`);
    await button(p, /^goals$/i).click();
    const planLink = p.getByRole("link", { name: /measurement plan/i }).first();
    const goalUrl = new URL((await planLink.getAttribute("href"))!, p.url());
    goalId = goalUrl.pathname.match(/\/goals\/([^/]+)\/plan$/)?.[1] ?? "";
    expect(goalId).toBeTruthy();
    await p.getByLabel(/goal statement/i).first().fill(goal);
    const [saved] = await Promise.all([
      p.waitForResponse(r => r.request().method() === "PATCH" &&
        new URL(r.url()).pathname === `${prefix}/goals/${goalId}`),
      button(p, /^save goal$/i).first().click(),
    ]);
    expect(saved.ok(), `Goal save returned HTTP ${saved.status()}`).toBe(true);
    expect(await saved.json()).toMatchObject({ id: goalId, statement: goal });
    await p.reload();
    await button(p, /^goals$/i).click();
    await expect(p.getByLabel(/goal statement/i).first()).toHaveValue(goal);
    await button(p, /^Review & submit$/i).click();
    await p.getByLabel(/reason.*transition/i).fill("Synthetic district team review");
    await button(p, /^submit for team review$/i).click();
    await expect(p.getByText(/team.review|team review/i).first()).toBeVisible();
  });
  await visitAs(browser, base, "spedLead", async p => {
    await p.goto(`/learners/${learner}/iep/meetings/${encodeURIComponent(district.meetingId)}`);
    await p.locator("#meeting-decision-subject").fill("Review of synthetic learner goal");
    await p.locator("#meeting-decision-text").fill(goal);
    await button(p, /record decision/i).click();
    await expect(p.getByText(goal, { exact: true })).toBeVisible();
  });
  await visitAs(browser, base, "districtGuardian", async p => {
    await p.goto(`/family/${learner}/consent`);
    const row = p.locator("[data-consent-row]").filter({ has: button(p, /grant|give consent/i) });
    await expect(row).toHaveCount(1);
    await button(row, /grant|give consent/i).click();
    await expect(p.locator("[data-consent-row]").filter({ hasText: /granted/i })).toBeVisible();
  });
  await visitAs(browser, base, "spedLead", async p => {
    const evaluated = p.waitForResponse(r => r.request().method() === "POST" &&
      /\/api\/iep-canonical\/plans\/[^/]+\/activate$/.test(new URL(r.url()).pathname) &&
      r.request().postDataJSON()?.dryRun === true);
    await p.goto(`/staff/iep/${learner}/activate`);
    const evaluation = await evaluated;
    expect(evaluation.ok(), `Activation check returned HTTP ${evaluation.status()}`).toBe(true);
    const { plan } = await evaluation.json();
    planId = plan?.id;
    expect(planId).toBeTruthy();
    await button(p, /review activation/i).click();
    const [activated] = await Promise.all([
      p.waitForResponse(r => r.request().method() === "POST" &&
        new URL(r.url()).pathname === `${prefix}/plans/${planId}/activate` &&
        r.request().postDataJSON()?.dryRun !== true),
      button(p.locator("section[aria-labelledby=activation-review]"), /^activate/i).click(),
    ]);
    expect(activated.ok(), `IEP activation returned HTTP ${activated.status()}`).toBe(true);
    expect(await activated.json()).toMatchObject({ plan: { id: planId }, version: { state: "active" }, receipt: { id: expect.any(String) } });
    await expect(p.getByRole("status").filter({ hasText: /is active.*recorded by the IEP service/i })).toBeVisible();
  });
  await visitAs(browser, base, "therapist", async p => {
    await p.goto("/providers/me/services");
    await p.locator("#pw-rx").selectOption(district.prescriptionId);
    await p.locator("#pw-scheduled").fill(new Date().toISOString().slice(0,16));
    await p.locator("#pw-outcome").selectOption("delivered");
    await p.locator("#pw-minutes").fill("24");
    await p.locator(`input[type="checkbox"][value="${goalId}"]`).check();
    const [logged] = await Promise.all([
      p.waitForResponse(r => r.request().method() === "POST" &&
        new URL(r.url()).pathname === `${prefix}/service-deliveries`),
      p.locator("form").filter({ has: p.locator("#pw-rx") }).locator('button[type="submit"]').click(),
    ]);
    expect(logged.ok(), `Service delivery returned HTTP ${logged.status()}`).toBe(true);
    const delivery = await logged.json();
    expect(delivery).toMatchObject({
      id: expect.any(String), learnerId: district.learnerId, planId, servicePrescriptionId: district.prescriptionId,
      goalIds: [goalId], outcome: "delivered", deliveredMinutes: 24,
    });
    serviceDay = new Date(delivery.scheduledFor).toISOString().slice(0, 10);
    await expect(p.getByRole("status").filter({ hasText: `ID: ${delivery.id}` })).toBeVisible();
  });
  await visitAs(browser, base, "spedLead", async p => {
    await p.goto(`/staff/iep/${learner}`);
    await button(p, /^progress(?: & evidence)?$/i).click();
    const reports = p.getByTestId("staff-progress-reports");
    await reports.getByLabel("Reporting period").fill("Synthetic district progress");
    await reports.getByLabel("Period start date").fill(serviceDay);
    await reports.getByLabel("Period end date").fill(serviceDay);
    await reports.getByRole("textbox", { name: `Progress note for ${goal}`, exact: true }).fill(narrative);
    const [draft] = await Promise.all([
      p.waitForResponse(r => r.request().method() === "POST" &&
        new URL(r.url()).pathname === `${prefix}/plans/${planId}/progress-reports`),
      button(reports, /^save report draft$/i).click(),
    ]);
    expect(draft.status(), "Staff progress report draft must be created by the canonical service").toBe(201);
    const report = await draft.json();
    expect(report).toMatchObject({
      learnerId: district.learnerId, planId, contentHash: expect.stringMatching(/^[\da-f]{64}$/i),
      goals: expect.arrayContaining([expect.objectContaining({ goalId, narrative })]),
      serviceFidelityContext: expect.arrayContaining([
        expect.objectContaining({ servicePrescriptionId: district.prescriptionId, deliveredMinutes: 24 }),
      ]),
    });
    reportId = report.id;
    contentHash = report.contentHash;
    expect(reportId).toBeTruthy();
    const draftRow = reports.locator(`[data-staff-report="${reportId}"]`);
    await expect(draftRow.getByText(goal, { exact: true })).toBeVisible();
    const [release] = await Promise.all([
      p.waitForResponse(r => r.request().method() === "POST" &&
        new URL(r.url()).pathname === `${prefix}/progress-reports/${reportId}/release`),
      button(draftRow, /^release to family$/i).click(),
    ]);
    expect(release.ok(), `Staff report release returned HTTP ${release.status()}`).toBe(true);
    expect(await release.json()).toMatchObject({
      id: reportId, learnerId: district.learnerId, planId, contentHash, deliveryMethod: "portal", releasedAt: expect.any(String),
    });
    await expect(draftRow.getByText("Released", { exact: true })).toBeVisible();
  });
  await visitAs(browser, base, "districtGuardian", async p => {
    await p.goto(`/family/${learner}/reports`);
    const [viewed] = await Promise.all([
      p.waitForResponse(r => r.request().method() === "GET" &&
        new URL(r.url()).pathname === `${prefix}/family/progress-reports/${reportId}`),
      p.locator(`[data-view-report="${reportId}"]`).click(),
    ]);
    expect(viewed.ok(), `Guardian report view returned HTTP ${viewed.status()}`).toBe(true);
    expect(await viewed.json()).toMatchObject({
      id: reportId, learnerId: district.learnerId, planId, contentHash,
      goals: expect.arrayContaining([expect.objectContaining({ goalId, statement: goal, narrative })]),
      services: expect.arrayContaining([expect.objectContaining({ deliveredMinutes: 24 })]),
      delivery: { state: "viewed", viewedAt: expect.any(String) },
    });
    const report = p.locator(`[data-viewed-report="${reportId}"]`);
    await expect(report.locator(`[data-report-goal="${goalId}"]`).getByRole("heading", { name: goal, exact: true })).toBeVisible();
    await expect(report.getByText(/24 service minutes delivered/i)).toBeVisible();
  });
}
