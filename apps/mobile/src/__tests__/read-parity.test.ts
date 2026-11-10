import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

/**
 * F-18 mobile↔web READ parity. The strict parity audit
 * (scripts/check-mobile-parity-strict.mjs) flags every web route that fetches an
 * api.* read its mobile counterpart never calls (and vice-versa). These tests
 * lock the fix in two ways:
 *
 *   1. Per-screen assertions that each mobile screen now performs the SAME
 *      read(s) its web counterpart does (so the reads actually run and feed the
 *      UI, no stubbed/omitted fetches).
 *   2. An end-to-end run of the audit asserting ZERO P0/P1/P2 findings, so any
 *      future read added on one platform but not the other re-breaks the build.
 */
const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "../../../.."); // apps/mobile/src/__tests__ → repo root
const read = (rel: string) => readFileSync(path.join(repo, rel), "utf8");
const screen = (name: string) => read(`apps/mobile/src/screens/${name}`);

// Each mobile screen must call the api.* reads its web counterpart calls.
const REQUIRED_READS: Record<string, string[]> = {
  // Web ParentHomeV2 parity (the ladder home): dashboard + IEP + homework +
  // recommendations drive the modules; brain tasks, sessions, conversations
  // and the IEP approval state feed the primary-action ladder and the inbox;
  // the readiness report decides first-run (real assessment/baseline state)
  // and open findings are the assessment-task inbox source.
  "ParentHome.tsx": [
    "api.getLearnerDashboard",
    "api.getIEPForLearner",
    "api.listHomework",
    "api.listRecommendations",
    "api.listBrainTasks",
    "api.listSessions",
    "api.listConversations",
    "api.getIepTeam",
    "api.getBrainCloneReadiness",
    "api.listFindings",
  ],
  "ParentCalendar.tsx": ["api.listCalendarEvents", "api.listSessions"],
  "ParentReports.tsx": ["api.listReports", "api.getMasteryMap", "api.getIEPForLearner", "api.listLessonRuns"],
  "ParentNotifications.tsx": [
    "api.listNotifications",
    "api.listParentTasks",
    "api.getMasteryMap",
    "api.listHomework",
    "api.getIEPForLearner",
    "api.listSessions",
    "api.listReports",
    "api.getNotificationPreferences",
  ],
  "ParentSessions.tsx": [
    "api.listSessions",
    "api.listLessonRuns",
    "api.getMasteryMap",
    "api.listHomework",
    "api.getIEPForLearner",
    "api.listReports",
    "api.getNotificationPreferences",
  ],
  "LearnerDetail.tsx": ["api.getLearner", "api.getLearnerEngagement", "api.getMasteryMap", "api.getIEPForLearner", "api.listLessonRuns", "api.listHomework", "api.listTeamMembers"],
  // Web /parent/billing/upgrade (LearnerPlanManager) reads the learner's plan,
  // weekly usage, and the Pro subject selections; mobile Billing mirrors all
  // three for its per-learner "Manage learning plan" section.
  "Billing.tsx": ["api.getLearnerPlan", "api.getLearnerUsage", "api.getLearnerSubjects"],
  "Homework.tsx": ["api.listHomework", "api.listLessonRuns", "api.getLearnerEngagement", "api.getHomeworkRecognition"],
  "CareTeam.tsx": ["api.getLearner", "api.listTeamMembers"],
  "CaregiverExtras.tsx": ["api.listHomework", "api.getIEPForLearner", "api.getMasteryMap", "api.listSessions", "api.listReports", "api.getNotificationPreferences"],
  "RoleReports.tsx": [
    "api.getTeacherReportKpis",
    "api.listTeacherReports",
    "api.getTeacherReportData",
    "api.listTherapistReports",
    "api.listReports",
    "api.getMasteryMap",
    "api.listHomework",
    "api.getIEPForLearner",
    "api.listSessions",
    "api.getNotificationPreferences",
  ],
  "Settings.tsx": ["api.getNotificationPreferences", "api.getBilling", "api.listInvoices", "api.listPlans", "api.listTeamMembers"],
  // The KPI strips retired with the legacy homes (doc 06/07, W6 cleanup):
  // the roster/caseload + today reads drive the recomposed homes, and the
  // conversations read feeds each primary-action ladder.
  "TeacherHome.tsx": ["api.listStudentsForTeacher", "api.listTeacherRoster", "api.listConversations", "api.listDomainReviews"],
  "TherapistHome.tsx": [
    "api.listCaseload",
    "api.listTodaySessions",
    "api.getTherapistNotesDueCount",
    "api.listConversations",
  ],
  // Web SpecialNeedsExperience SlpPanel reads the richer ASHA articulation
  // detail (getSlpDetail) alongside the core special-needs read.
  "SpecialNeeds.tsx": ["api.getSpecialNeeds", "api.getSlpDetail"],
  "TeacherAssignments.tsx": ["api.listGradeAssignments", "api.getPointsGradebook", "api.getAssignmentScores"],
  "TeacherQuizzes.tsx": ["api.listQuizzes", "api.getQuizResults", "api.getQuiz"],
  "Tutors.tsx": ["api.listTutorsForLearner", "api.getLearnerUsage"],
  "TutorStage.tsx": ["api.listTutorsForLearner"],
  // D6 recognition: web RecognitionClient (route /learner/rewards) reads the
  // family-svc recognition payload; the mobile screen performs the same read
  // through the same shared module. The old getEngagementState/
  // getLearnerRewards reads were retired WITH the stat wall they fed (streak
  // counter, XP, coins, raw rarity strings): asserting them again would pin
  // the surface this redesign deliberately removed.
  "Rewards.tsx": ["api.getLearnerRecognition"],
  // Web /learner/quizzes (QuizzesClient) lists via listQuizzesForLearner; the
  // web take surface (/quiz/[id]) reads the answer-key-stripped take shape via
  // getQuizForTaking; mobile hosts that take flow in-screen.
  "Quizzes.tsx": ["api.listQuizzesForLearner", "api.getQuizForTaking"],
};

for (const [file, reads] of Object.entries(REQUIRED_READS)) {
  test(`${file} performs its web-parity reads`, () => {
    const src = screen(file);
    for (const call of reads) {
      // Require an actual invocation `api.method(`, not just a mention.
      const re = new RegExp(String.raw`\b${call.replace(".", "\\.")}\s*\(`);
      assert.match(src, re, `${file} must call ${call}(...)`);
    }
  });
}

test("parent notifications render recommendation-svc suggestions, not legacy family recommendations", () => {
  const notifications = screen("ParentNotifications.tsx");
  assert.match(notifications, /<PendingSuggestionEntries learnerId=\{learnerId\}/);
  assert.doesNotMatch(notifications, /api\.(?:listRecommendations|respondToRecommendation)\s*\(/);
  assert.match(screen("ParentSuggestions.tsx"), /usePendingSuggestions\(learnerId, connection.offline\)/);
  const pending = read("apps/mobile/src/lib/parentSuggestions.ts");
  assert.match(pending, /from "@\/lib\/api\/recommendation-approvals"/);
  assert.match(pending, /listPendingProfileRecommendations\(learnerId\)/);
});

test("mobile screens feed the reads into rendered UI (no dead fetches)", () => {
  // Spot-check that new context reads are surfaced, not fetched-and-dropped.
  // ParentHome: the dashboard read renders the Today chip row, and the IEP
  // approval-state read renders the signature task (ladder/inbox).
  assert.match(screen("ParentHome.tsx"), /MetricChipRow/);
  assert.match(screen("ParentHome.tsx"), /signaturesWaiting/);
  assert.match(screen("TeacherHome.tsx"), /rosterSummary/);
  assert.match(screen("Tutors.tsx"), /remainingLabel/);
  // Settings' billing/team card (fed by getBilling/listPlans/listTeamMembers) is
  // localized: assert the t() wiring plus the honest English it resolves to.
  assert.match(screen("Settings.tsx"), /t\("billingTeam"\)/);
  const settingsCopy = JSON.parse(read("apps/web/messages/en.json")).mobile.pages.settings;
  assert.equal(settingsCopy.billingTeam, "Billing & team");
  assert.match(screen("RoleReports.tsx"), /caregiverBits|teacherDetail/);
  // TherapistHome's today card renders the listTodaySessions read via the SAME
  // catalog keys the web dashboard uses (therapist.home.todayTitle/emptyToday).
  assert.match(screen("TherapistHome.tsx"), /t?h\("todayTitle"\)/);
  assert.match(screen("TherapistHome.tsx"), /t?h\("emptyToday"\)/);
  // SpecialNeeds' SLP card renders the getSlpDetail read (placement cue +
  // inventory progress) via the web panel's keys (learner.specialNeeds.slp.*).
  assert.match(screen("SpecialNeeds.tsx"), /tw\("slp\.howToTitle"\)/);
  assert.match(screen("SpecialNeeds.tsx"), /tw\("slp\.progress"/);
  // The billing subject reads must drive the Pro picker UI, not sit unused.
  // Localized like Settings above: assert the t() wiring PLUS the English the
  // key resolves to, so the check still pins the surface the E2E flow taps
  // rather than a literal that no longer exists in the source.
  assert.match(screen("Billing.tsx"), /t\("additionalSubjects"\)/);
  assert.match(screen("Billing.tsx"), /t\("managePlan"\)/);
  const billingCopy = JSON.parse(read("apps/web/messages/en.json")).mobile.pages.billing;
  assert.equal(billingCopy.additionalSubjects, "Additional subjects (Pro)");
  assert.equal(billingCopy.managePlan, "Manage learning plan");
});

test("Billing Pro subject picker is server-authoritative (web ProSubjectPicker parity)", () => {
  const src = screen("Billing.tsx");
  // The write goes through the ONE shared endpoint wrapper…
  assert.match(src, /\bapi\.setLearnerSubjects\s*\(/, "Billing must save via api.setLearnerSubjects(...)");
  // …the selectable limit comes from the server payload (never a local constant)…
  assert.match(src, /selectableSubjectLimit/, "limit must come from the server's LearnerSubjectsInfo");
  assert.match(src, /eligibleSubjects/, "eligible subjects must come from the server's LearnerSubjectsInfo");
  // …and a rejected write SURFACES instead of faking success — through the
  // localized adapter, so the parent reads reviewed copy rather than the
  // service's own English diagnostic.
  assert.match(src, /errorText\(res\.error,/, "server rejections must surface to the parent");
  assert.ok(!src.includes("error?.message"), "the raw backend message must not reach the UI");
  // Saved state is only claimed after the server confirms the write: onSaved()
  // (which sets the confirmation + reloads) runs inside the success branch only.
  const successGuard = /if \(res\.status === "success"\) \{[\s\S]{0,220}?onSaved\(\)/;
  assert.match(src, successGuard, "the saved confirmation must be gated on the server's success envelope");
  assert.match(src, /t\("subjectsSaved"\)/, "the server-confirmed banner must exist for the E2E flow to assert");
  assert.equal(
    JSON.parse(read("apps/web/messages/en.json")).mobile.pages.billing.subjectsSaved,
    "Subjects saved — your choices are active.",
    "the banner's English copy is what the Maestro flow waits for",
  );
});

test("strict mobile↔web read-parity audit reports zero open findings", () => {
  // NO baseline/waiver file exists: every structural divergence is either
  // fixed or carried as a per-entry reviewed equivalence INSIDE the checker
  // (ALLOW_API_DIVERGENCE_BY_COMPONENT, each with a stated architectural
  // reason). Anything else is an OPEN finding and must be zero: new drift
  // re-breaks the build.
  const out = execFileSync("node", ["scripts/check-mobile-parity-strict.mjs", "--json"], {
    cwd: repo,
    encoding: "utf8",
  });
  const report = JSON.parse(out) as {
    findings: unknown[];
    summary: { p0: number; p1: number; p2: number; p3: number; total: number };
  };
  assert.equal(report.summary.p0, 0, "expected no P0 read-parity findings");
  assert.equal(report.summary.p1, 0, "expected no P1 read-parity findings");
  assert.equal(report.summary.p2, 0, `expected no OPEN P2 read-parity findings, got ${report.summary.p2}`);
  assert.equal(report.summary.total, 0, "every divergence is fixed or reviewed in-checker: zero open findings");
  // No baseline mechanism exists: the report must not carry one.
  assert.ok(!("baselined" in report), "a baselined section would mean a waiver file crept back in");
});
