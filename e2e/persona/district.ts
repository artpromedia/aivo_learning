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
  await p.goto("/teacher/students");
  for (let i = 1; i <= 30; i++) {
    await expect(p.getByText("Synthetic Student " + String(i).padStart(2, "0"), { exact: true })).toHaveCount(1);
  }
  await expect(p.getByText(/^Synthetic Student \d+$/)).toHaveCount(30);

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
    await admin.goto("/admin/school/learners");
    const rows = admin.getByRole("row").filter({ hasText: /Synthetic Student \d+/ });
    await expect(rows).toHaveCount(30);
    for (const row of await rows.all()) {
      await expect(row).toContainText(/district|enterprise|contract/i);
      await expect(row).not.toContainText(/\bfree\b/i);
    }
  });
}

export async function schoolBadge(p: Page, badge: string) {
  await p.goto("/signin/learner");
  await p.getByTestId("school-badge-toggle").click();
  const form = p.getByTestId("school-badge-form");
  await form.locator('input[name="badgeToken"]').fill(badge);
  await form.locator('button[type="submit"]').click();
  await expect(p).toHaveURL(/\/learner\/?(?:\?.*)?$/);
  await p.locator('[data-testid^="plan-card-"] a').first().click();
  await expect(p.locator('[data-testid="lesson-shell-root"], [data-testid="studio-envelope-host"], [data-studio-access]').first()).toBeVisible();
}

export async function iepLifecycle(browser: Browser, base: string, district: PersonaData["p2"]) {
  const learner = encodeURIComponent(district.learnerId);
  let goalId = "";
  let planId = "";
  let reportId = "";
  const goal = district.goal + " " + Date.now();
  // The fixture supplies a draft, scheduled meeting and service prescription.
  await visitAs(browser, base, "teacher", async p => {
    await p.goto(`/staff/iep/${learner}/edit`);
    await button(p, /^goals$/i).click();
    const planLink = p.getByRole("link", { name: /measurement plan/i }).first();
    const goalUrl = new URL((await planLink.getAttribute("href"))!, p.url());
    goalId = goalUrl.pathname.match(/\/goals\/([^/]+)\/plan$/)?.[1] ?? "";
    expect(goalId).toBeTruthy();
    await p.getByLabel(/goal statement/i).first().fill(goal);
    await button(p, /^save goal$/i).first().click();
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
      /\/api\/iep-canonical\/plans\/[^/]+\/activate$/.test(new URL(r.url()).pathname));
    await p.goto(`/staff/iep/${learner}/activate`);
    planId = new URL((await evaluated).url()).pathname.split("/").at(-2)!;
    expect(planId).toBeTruthy();
    await button(p, /review activation/i).click();
    await p.locator("section[aria-labelledby=activation-review]").getByRole("button", { name: /^activate/i }).click();
    await expect(p.getByText(/plan (is )?active|activated|in force/i).first()).toBeVisible();
  });
  await visitAs(browser, base, "therapist", async p => {
    await p.goto("/providers/me/services");
    await p.locator("#pw-rx").selectOption(district.prescriptionId);
    await p.locator("#pw-scheduled").fill(new Date().toISOString().slice(0,16));
    await p.locator("#pw-outcome").selectOption("delivered");
    await p.locator("#pw-minutes").fill("24");
    await p.locator(`input[type="checkbox"][value="${goalId}"]`).check();
    await p.locator("form").filter({ has: p.locator("#pw-rx") }).locator('button[type="submit"]').click();
    await expect(p.getByRole("status").filter({ hasText: /ID: / })).toBeVisible();
  });
  await visitAs(browser, base, "spedLead", async p => {
    const prefix = "/api/iep-canonical";
    const progress = await p.request.get(`${prefix}/goals/${encodeURIComponent(goalId)}/progress`);
    await expect(progress).toBeOK();
    const today = new Date().toISOString().slice(0, 10);
    const options = { headers: { origin: new URL(base).origin } };
    const draft = await p.request.post(`${prefix}/plans/${planId}/progress-reports`, {
      ...options,
      data: {
        reportingPeriod: { start: today, end: today, label: "Synthetic district progress" },
        goals: [{ goalId, narrative: goal }],
      },
    });
    await expect(draft).toBeOK();
    reportId = (await draft.json()).id;
    expect(reportId).toBeTruthy();
    const release = await p.request.post(`${prefix}/progress-reports/${reportId}/release`, {
      ...options, data: { deliveryMethod: "portal" },
    });
    await expect(release).toBeOK();
    expect(await release.json()).toMatchObject({ id: reportId, learnerId: district.learnerId, deliveryMethod: "portal" });
  });
  await visitAs(browser, base, "districtGuardian", async p => {
    await p.goto(`/family/${learner}/reports`);
    await p.locator(`[data-view-report="${reportId}"]`).click();
    const report = p.locator(`[data-viewed-report="${reportId}"]`);
    await expect(report).toContainText(goal);
    await expect(report).toContainText(/24\s*min/i);
  });
}
