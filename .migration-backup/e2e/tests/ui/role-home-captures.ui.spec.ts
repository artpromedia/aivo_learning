import { expect, test, type Browser, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { mkdirSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import type { RoleTaskFeed, RoleTaskRole } from "../../../packages/role-tasks/src/index";
import type { RosterStudent } from "../../../apps/web/src/lib/contracts/types";
import type { EffectivePermissionResult } from "../../../apps/web/src/lib/contracts/learner-permissions";
import { mintCookie, type Role } from "../../utils/session";

const OUT = path.join(os.homedir(), "redesign-tools", "r3-captures");
const LEARNER_ID = "r3-learner-1";
const caregiverPermissions = [
  "caregiver.progress.view",
  "caregiver.assignments.view",
  "caregiver.schedule.view",
  "caregiver.reports.view",
];

const student = {
  id: LEARNER_ID,
  name: "Maya Rivera",
  initials: "MR",
  avatarColor: "#286B62",
  focus: "Mathematics",
  hasIep: false,
  masteryPct: null,
  masteryLevel: null,
  lastActive: "Today",
  nextSession: "Today at 3:30 PM",
  time: "3:30 PM",
} satisfies RosterStudent;

function emptyFeed(role: RoleTaskRole): RoleTaskFeed {
  return {
    role,
    viewerUserId: `r3-${role}`,
    generatedAt: "2026-06-01T12:00:00.000Z",
    tasks: [],
    coverage: [],
  };
}

const effectivePermissions: EffectivePermissionResult = {
  grants: [
    {
      id: "grant-r3-caregiver",
      learnerId: LEARNER_ID,
      relationship: "caregiver",
      invitationSource: "parent_invited",
      status: "ACCEPTED",
      organizationId: null,
      permissions: caregiverPermissions,
      grantedBy: "Jordan Rivera",
      userId: "r3-caregiver",
      effectiveAt: "2026-06-01T12:00:00.000Z",
      expiresAt: null,
    },
  ],
};

const setupEntry = {
  requirementId: "req-r3-guardian",
  evidenceType: "parent_report",
  scope: "member",
  relationshipId: "relationship-r3",
  member: { id: "guardian-r3", displayName: "Devon Carter", role: "co_parent", discipline: null },
  relationshipStatus: "active",
  assessmentStatus: "invited",
  syncStatus: "none",
  completionStatus: "pending",
  dueAt: null,
  waiverAllowed: true,
  source: "parent",
  blockingReason: null,
} as const;

const setupProjection = {
  projectionVersion: "adaptive-onboarding-1.0",
  learnerId: "learner-setup-r3",
  exactEnrolledGrade: "6",
  normalizedAssessmentBand: "6-8",
  currentStage: "add_learner",
  nextAction: "complete_parent_assessment",
  stages: [
    { id: "add_learner", status: "complete", blockers: [] },
    { id: "parent_assessment", status: "active", blockers: [] },
    { id: "contributors", status: "pending", blockers: [] },
    { id: "official_record", status: "pending", blockers: [] },
    { id: "baseline", status: "pending", blockers: [] },
    { id: "profile_review", status: "pending", blockers: [] },
    { id: "brain_approval", status: "pending", blockers: [] },
  ],
  primaryParentAssessment: { status: "in_progress", completedAt: null, assessmentId: "assessment-r3" },
  contributors: [],
  importedOfficialRecord: { status: "none", reviewedEvidenceCount: 0 },
  requiredInputs: [setupEntry],
  optionalInputs: [],
  blockers: ["required_invite_pending"],
  canStartBaseline: false,
  canFinalizeBaseline: false,
  activeBaselineSession: null,
  baselineSourceMode: null,
  baselinePersonalizationProvenance: null,
  currentProfileRevisionId: null,
  currentProfileVersion: null,
  guardianReviewStatus: "pending",
  professionalReviewStatus: "not_required",
  brainTeachGateStatus: "no_brain",
  readiness: {
    learnerId: "learner-setup-r3",
    requirementSetId: "requirement-set-r3",
    requirementSetVersion: 3,
    policyHash: "r3-fixture",
    canStart: false,
    canFinalize: false,
    status: "waiting_for_required_inputs",
    required: [setupEntry],
    optional: [],
    blockers: [{ code: "required_invite_pending", requirementId: setupEntry.requirementId, role: "co_parent" }],
    nextActions: [],
    evaluatedAt: "2026-06-01T12:00:00.000Z",
    readinessVersion: "baseline-readiness-2.0",
  },
  evaluatedAt: "2026-06-01T12:00:00.000Z",
};

let appUp = false;
test.beforeAll(async ({ request }) => {
  mkdirSync(OUT, { recursive: true });
  try {
    appUp = (await request.get("/api/health")).ok();
  } catch {
    appUp = false;
  }
});

test.beforeEach(() => {
  test.skip(!appUp, "apps/web is not reachable");
});

async function roleContext(browser: Browser, baseURL: string, role: Role, width: number) {
  const context = await browser.newContext({
    viewport: { width, height: 900 },
    reducedMotion: "reduce",
  });
  const [name, value] = mintCookie(role).split("=");
  await context.addCookies([
    { name, value, url: baseURL, httpOnly: true, sameSite: "Lax" },
    { name: "aivo_locale", value: "en", url: baseURL, sameSite: "Lax" },
  ]);
  return context;
}

async function mockRoleHome(page: Page, role: Role, state: "loaded" | "unavailable") {
  const seen = new Set<string>();
  await page.route("**/api/bff/**", async (route) => {
    const url = new URL(route.request().url());
    const requestPath = `${url.pathname}${url.search}`;
    seen.add(requestPath);
    const unavailable = (json: unknown) =>
      route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify(json) });
    const ok = (json: unknown) => route.fulfill({ json });
    const serviceError = { error: { code: "SERVICE_UNCONFIGURED", message: "Fixture outage" } };

    if (requestPath.endsWith("/api/access/learners")) {
      if (role === "caregiver" && state === "unavailable") return unavailable(serviceError);
      return ok({
        learners: [
          {
            learnerId: LEARNER_ID,
            relationship: role === "therapist" ? "district_therapist" : "caregiver",
            status: "ACCEPTED",
          },
        ],
        endedGrants: [],
      });
    }
    if (requestPath.endsWith(`/api/access/learner/${LEARNER_ID}/effective`)) return ok(effectivePermissions);
    if (requestPath.endsWith("/api/access/caseload/me")) {
      return ok({
        caseload: [
          {
            id: "caseload-r3",
            learnerId: LEARNER_ID,
            organizationId: "org-r3",
            schoolId: "school-r3",
            status: "ACTIVE",
            assignedAt: "2026-06-01T12:00:00.000Z",
          },
        ],
      });
    }
    if (requestPath.endsWith("/api/family/teacher/students")) {
      if (role === "teacher" && state === "unavailable") return unavailable(serviceError);
      return ok([student]);
    }
    if (requestPath.endsWith("/api/family/teacher/syllabus")) {
      return ok({ uploads: [], alignedSubjects: [] });
    }
    if (requestPath.endsWith("/api/family/teacher/attention-count")) return ok({ count: 0 });
    if (requestPath.endsWith("/api/family/therapist/today")) {
      if (role === "therapist" && state === "unavailable") return unavailable(serviceError);
      return ok([student]);
    }
    if (requestPath.endsWith("/api/family/therapist/caseload")) {
      if (role === "therapist" && state === "unavailable") return unavailable(serviceError);
      return ok([student]);
    }
    if (requestPath.endsWith("/api/family/therapist/notes-due-count")) return ok({ count: 0 });
    if (requestPath.endsWith(`/api/family/learners/${LEARNER_ID}/detail`)) {
      const learner = {
        id: LEARNER_ID,
        firstName: "Maya",
        lastName: "Rivera",
        age: 9,
        gradeBand: "4",
        functioningLevel: 2,
        status: "active",
        streakDays: 2,
        hasIep: false,
        guardianIds: ["r3-caregiver"],
      };
      return ok(learner);
    }
    if (requestPath.includes("/api/family/tasks?")) {
      const taskRole = (url.searchParams.get("role") ?? role) as RoleTaskRole;
      return ok(emptyFeed(taskRole));
    }
    if (requestPath.includes("/api/family/learners/") && requestPath.endsWith("/engagement")) {
      return ok({
        learnerId: LEARNER_ID,
        currentStreakDays: 2,
        stars: 14,
        minutesToday: 18,
        lessonsToday: 1,
        week: [],
      });
    }
    if (requestPath.includes("/api/family/learners/") && requestPath.endsWith("/activity")) return ok([]);
    if (requestPath.includes("/api/family/learners/") && requestPath.endsWith("/sessions")) return ok([]);
    if (requestPath.endsWith("/api/tutors/homework/learner/" + LEARNER_ID)) return ok({ assignments: [] });
    if (requestPath.includes("/api/learning/domain-reviews")) return ok({ reviews: [] });
    if (requestPath.includes("/api/comms/threads")) return ok({ threads: [] });
    if (requestPath.includes("/api/comms/in-app-notifications")) return ok({ notifications: [] });
    if (requestPath.endsWith("/api/assessments/onboarding/learner-setup-r3/projection")) {
      return ok(setupProjection);
    }
    return unavailable(serviceError);
  });
  return seen;
}

async function assertOnePrimary(page: Page) {
  const primary = page.locator("[data-primary-action]");
  await expect(primary).toHaveCount(1, { timeout: 120_000 });
  await expect(primary).toBeVisible();
  const card = page.locator('[data-home-primary] [class*="animate-slide-in-up"]');
  if (await card.count()) {
    await expect(card).toHaveCSS("animation-name", "none");
    await expect(card).toHaveCSS("opacity", "1");
  }
  const contrast = await new AxeBuilder({ page })
    .include("[data-primary-action]")
    .withRules(["color-contrast"])
    .analyze();
  expect(contrast.violations).toEqual([]);
}

for (const role of ["teacher", "therapist", "caregiver"] as const) {
  for (const width of [375, 1440] as const) {
    test(`captures ${role} loaded home at ${width}px`, async ({ browser, baseURL }) => {
      test.setTimeout(180_000);
      const context = await roleContext(browser, baseURL!, role, width);
      const page = await context.newPage();
      const seen = await mockRoleHome(page, role, "loaded");
      await page.goto(`/${role}`);
      await assertOnePrimary(page);
      await expect(page.getByRole("status", { name: /loading home/i })).toHaveCount(0);
      if (role === "teacher") {
        expect([...seen].some((p) => p.endsWith("/api/family/teacher/students"))).toBe(true);
        expect([...seen].some((p) => p.endsWith("/api/family/teacher/syllabus"))).toBe(true);
      }
      if (role === "therapist") {
        expect([...seen].some((p) => p.endsWith("/api/family/therapist/today"))).toBe(true);
        expect([...seen].some((p) => p.endsWith("/api/family/therapist/caseload"))).toBe(true);
      }
      if (role === "caregiver") {
        expect([...seen].some((p) => p.endsWith("/api/access/learners"))).toBe(true);
        expect([...seen].some((p) => p.endsWith(`/api/access/learner/${LEARNER_ID}/effective`))).toBe(true);
      }
      await page.screenshot({
        path: path.join(OUT, `r3-${role}-loaded-${width}.png`),
        fullPage: true,
      });
      if (role === "teacher" && width === 1440) {
        const menuButton = page.getByRole("button", { name: /signed in as/i });
        await menuButton.click();
        const menu = page.getByRole("menu");
        await expect(menu).toContainText("Teacher");
        await expect(menu.getByRole("menuitem", { name: /sign out/i })).toBeVisible();
        await page.keyboard.press("Escape");
      }
      await context.close();
    });
  }

  test(`captures ${role} unavailable home at 1440px`, async ({ browser, baseURL }) => {
    test.setTimeout(180_000);
    const context = await roleContext(browser, baseURL!, role, 1440);
    const page = await context.newPage();
    await mockRoleHome(page, role, "unavailable");
    await page.goto(`/${role}`);
    await assertOnePrimary(page);
    const primary = page.locator("[data-primary-action]");
    await expect(primary).toHaveAttribute(
      "href",
      role === "teacher" ? "/teacher/students" : role === "therapist" ? "/therapist/clients" : "/caregiver/learners",
    );
    if (role === "teacher") {
      await expect(page.getByRole("heading", { name: "We couldn't load your classes" })).toBeVisible();
    }
    await page.screenshot({
      path: path.join(OUT, `r3-${role}-unavailable-1440.png`),
      fullPage: true,
    });
    await context.close();
  });
}

test("captures parent loaded home at 375px", async ({ browser, baseURL }) => {
  test.setTimeout(180_000);
  const context = await roleContext(browser, baseURL!, "parent", 375);
  const page = await context.newPage();
  await mockRoleHome(page, "parent", "loaded");
  await page.goto("/parent");
  await assertOnePrimary(page);
  await page.screenshot({
    path: path.join(OUT, "r3-parent-loaded-375.png"),
    fullPage: true,
  });
  await context.close();
});

for (const width of [320, 375] as const) {
  test(`parent checklist action wraps below its non-current step at ${width}px`, async ({ browser, baseURL }) => {
    test.setTimeout(180_000);
    const context = await roleContext(browser, baseURL!, "parent", width);
    const page = await context.newPage();
    await mockRoleHome(page, "parent", "loaded");
    await page.goto("/onboarding/setup?learnerId=learner-setup-r3&name=Jordan");
    const row = page.locator('[data-checklist-item="stage:official_record"]');
    await expect(row).toBeVisible({ timeout: 60_000 });
    const rowId = await row.getAttribute("data-checklist-item");
    expect(rowId).toBe("stage:official_record");
    const textColumn = row.locator("div.flex.min-w-0.flex-1");
    await expect(textColumn).toBeVisible();
    const textBounds = await textColumn.boundingBox();
    const actionBounds = await row.locator("button").boundingBox();
    expect(textBounds).not.toBeNull();
    expect(actionBounds).not.toBeNull();
    expect(actionBounds!.y).toBeGreaterThanOrEqual(textBounds!.y + textBounds!.height - 1);
    await page.screenshot({
      path: path.join(OUT, `r3-parent-loaded-${width}.png`),
      fullPage: true,
    });
    await context.close();
  });
}
