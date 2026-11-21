/**
 * Regression suite for the 2026-11-20.1 family offer, legacy 2026-08-15.1
 * grandfathering, Pro 120-minute Homework Helper allowance, calendar
 * subscription-month anchors (including short months), and parent IEP report
 * bundle cadences.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  LEGACY_PLAN_CATALOG_VERSION,
  PLAN_CATALOG,
  PLAN_CATALOG_VERSION,
  PRO_HOMEWORK_MONTHLY_SECONDS,
  getPlanDefinition,
  getPlanDefinitionStrict,
  getPlanHomeworkAllowance,
  getPlanIepReportCadence,
  homeworkMonthlyAllowanceSeconds,
  isLegacyPlanVersion,
  remainingDisplayMinutes,
  resolveLearnerCollaborationEntitlement,
  resolveLearnerTutorAccess,
  splitHomeworkIntervalAtRenewal,
  subscriptionMonthWindow,
} from "../src/index.js";

test("active 2026-11-20.1 offer matches the exact commercial table", () => {
  assert.equal(PLAN_CATALOG_VERSION, "2026-11-20.1");
  assert.equal(PLAN_CATALOG.pro.amountCents, 11900);
  assert.equal(PLAN_CATALOG.premium.amountCents, 14999);
  assert.equal(PLAN_CATALOG.pro.focusIncluded, false);
  assert.equal(PLAN_CATALOG.premium.focusIncluded, false);

  assert.deepEqual(PLAN_CATALOG.pro.collaborationLimits, {
    parent: 2,
    caregiver: 1,
    therapist: 0,
    teacher: 0,
  });
  assert.deepEqual(PLAN_CATALOG.premium.collaborationLimits, {
    parent: 2,
    caregiver: 3,
    therapist: 1,
    teacher: 1,
  });
  assert.deepEqual(PLAN_CATALOG.premium.optionalCollaborationRoles, ["teacher"]);

  assert.equal(getPlanHomeworkAllowance("pro").kind, "monthly_active_minutes");
  assert.equal(getPlanHomeworkAllowance("pro").activeMinutesPerMonth, 120);
  assert.equal(getPlanHomeworkAllowance("premium").kind, "unlimited");
  assert.equal(getPlanHomeworkAllowance("free").kind, "unavailable");
  assert.equal(getPlanHomeworkAllowance("enterprise").kind, "contract");

  assert.equal(getPlanIepReportCadence("pro").kind, "monthly");
  assert.equal(getPlanIepReportCadence("pro").bundleIncludesRecommendations, true);
  assert.equal(getPlanIepReportCadence("premium").kind, "weekly");
  assert.equal(getPlanIepReportCadence("premium").allowsFifthDeliveryInCalendarMonth, true);
  assert.equal(getPlanIepReportCadence("premium").supplementsOfficialIep, true);
});

test("legacy 2026-08-15.1 retains contracted price, seats, and unlimited homework; unknown version rejected strictly", () => {
  assert.equal(isLegacyPlanVersion(LEGACY_PLAN_CATALOG_VERSION), true);
  assert.equal(isLegacyPlanVersion(PLAN_CATALOG_VERSION), false);

  const oldPro = getPlanDefinition("pro", LEGACY_PLAN_CATALOG_VERSION);
  assert.equal(oldPro.amountCents, 3999);
  assert.deepEqual(oldPro.collaborationLimits, { parent: 1, caregiver: 1, therapist: 1, teacher: 1 });
  assert.equal(homeworkMonthlyAllowanceSeconds("pro", LEGACY_PLAN_CATALOG_VERSION), null);

  const oldPremium = getPlanDefinition("premium", LEGACY_PLAN_CATALOG_VERSION);
  assert.equal(oldPremium.amountCents, 5999);
  assert.deepEqual(oldPremium.collaborationLimits, { parent: 2, caregiver: 2, therapist: 2, teacher: 2 });

  assert.equal(getPlanDefinitionStrict("pro", "2099-01-01.9"), null);
  assert.equal(getPlanDefinitionStrict("pro", LEGACY_PLAN_CATALOG_VERSION)?.amountCents, 3999);
});

test("Pro homework: 119 active min -> 1 min remaining; 120 active min -> homework paused while regular lessons stay open", () => {
  const anchor = new Date("2026-11-05T14:00:00.000Z");
  const now = new Date("2026-11-20T18:00:00.000Z");

  const at119 = resolveLearnerTutorAccess({
    tutorKey: "nova",
    subjectId: "math",
    activityType: "homework",
    requestedAt: now,
    storedPlan: "pro",
    planVersion: PLAN_CATALOG_VERSION,
    subscriptionStatus: "active",
    selectedSubjects: ["science"],
    homeworkUsage: { committedSeconds: 119 * 60, reservedSeconds: 0 },
    subscriptionAnchor: anchor,
  });
  assert.equal(at119.allowed, true);
  assert.equal(at119.homeworkUsageLimited, true);
  assert.equal(at119.homeworkMonthlyLimitSeconds, PRO_HOMEWORK_MONTHLY_SECONDS);
  assert.equal(at119.homeworkRemainingSeconds, 60);
  assert.equal(remainingDisplayMinutes(at119.homeworkRemainingSeconds), 1);
  assert.equal(at119.homeworkResetsAt, "2026-12-05T14:00:00.000Z");

  const at120 = resolveLearnerTutorAccess({
    tutorKey: "nova",
    subjectId: "math",
    activityType: "homework",
    requestedAt: now,
    storedPlan: "pro",
    planVersion: PLAN_CATALOG_VERSION,
    subscriptionStatus: "active",
    selectedSubjects: ["science"],
    homeworkUsage: { committedSeconds: 120 * 60, reservedSeconds: 0 },
    subscriptionAnchor: anchor,
  });
  assert.equal(at120.allowed, false);
  assert.equal(at120.denialReason, "homework_monthly_minutes_exhausted");
  assert.equal(at120.recommendedPlanId, "premium");
  assert.equal(at120.homeworkRemainingSeconds, 0);
  assert.equal(remainingDisplayMinutes(at120.homeworkRemainingSeconds), 0);

  // Ordinary instruction remains accessible even at 120/120 homework minutes.
  const regularLesson = resolveLearnerTutorAccess({
    tutorKey: "nova",
    subjectId: "math",
    activityType: "lesson",
    requestedAt: now,
    storedPlan: "pro",
    planVersion: PLAN_CATALOG_VERSION,
    subscriptionStatus: "active",
    selectedSubjects: ["science"],
    homeworkUsage: { committedSeconds: 120 * 60, reservedSeconds: 0 },
    subscriptionAnchor: anchor,
  });
  assert.equal(regularLesson.allowed, true);
  assert.equal(regularLesson.denialReason, "none");
});

test("Premium homework continues beyond 120 minutes with no usage quota", () => {
  const res = resolveLearnerTutorAccess({
    tutorKey: "spark",
    subjectId: "science",
    activityType: "homework",
    requestedAt: new Date("2026-11-20T18:00:00.000Z"),
    storedPlan: "premium",
    planVersion: PLAN_CATALOG_VERSION,
    subscriptionStatus: "active",
    selectedSubjects: [],
    homeworkUsage: { committedSeconds: 240 * 60, reservedSeconds: 0 },
  });
  assert.equal(res.allowed, true);
  assert.equal(res.homeworkUsageLimited, false);
  assert.equal(res.homeworkRemainingSeconds, null);
  assert.equal(res.iepReportCadence.kind, "weekly");
});

test("subscriptionMonthWindow clamps short months (Jan 31 -> Feb 28 / leap Feb 29) and splits intervals across renewal", () => {
  const jan31Anchor = new Date("2026-01-31T10:00:00.000Z");
  const febWin = subscriptionMonthWindow(new Date("2026-02-15T12:00:00.000Z"), jan31Anchor);
  assert.equal(febWin.periodStart, "2026-01-31T10:00:00.000Z");
  assert.equal(febWin.periodEnd, "2026-02-28T10:00:00.000Z");

  // Leap year check (2028)
  const leapAnchor = new Date("2028-01-31T10:00:00.000Z");
  const leapWin = subscriptionMonthWindow(new Date("2028-02-15T12:00:00.000Z"), leapAnchor);
  assert.equal(leapWin.periodEnd, "2028-02-29T10:00:00.000Z");

  // Mid-session renewal split across Feb 28 10:00Z
  const pieces = splitHomeworkIntervalAtRenewal(
    new Date("2026-02-28T09:50:00.000Z"),
    new Date("2026-02-28T10:05:00.000Z"),
    jan31Anchor,
  );
  assert.equal(pieces.length, 2);
  assert.equal(pieces[0].activeSeconds, 600);
  assert.equal(pieces[1].activeSeconds, 300);
  assert.notEqual(pieces[0].periodKey, pieces[1].periodKey);
});

test("two siblings on Pro and Premium resolve seats and homework independently", () => {
  const siblingProTherapist = resolveLearnerCollaborationEntitlement({
    learnerId: "sibling-pro",
    planId: "pro",
    planVersion: PLAN_CATALOG_VERSION,
    sponsorshipType: "consumer",
    role: "therapist",
    source: "family_invitation",
    requestedAction: "invite",
    activeCount: 0,
    pendingReservedCount: 0,
    suspendedCount: 0,
    subscriptionActive: true,
  });
  const siblingPremTherapist = resolveLearnerCollaborationEntitlement({
    learnerId: "sibling-prem",
    planId: "premium",
    planVersion: PLAN_CATALOG_VERSION,
    sponsorshipType: "consumer",
    role: "therapist",
    source: "family_invitation",
    requestedAction: "invite",
    activeCount: 0,
    pendingReservedCount: 0,
    suspendedCount: 0,
    subscriptionActive: true,
  });
  assert.equal(siblingProTherapist.allowed, false);
  assert.equal(siblingPremTherapist.allowed, true);
});
