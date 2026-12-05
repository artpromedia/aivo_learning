#!/usr/bin/env node
/**
 * check-mobile-parity-strict.mjs
 *
 * Strict version of check-mobile-web-parity.mjs. Goes beyond the loose
 * "every web route has a parity entry" check and verifies that each parity
 * entry is actually consistent end-to-end:
 *
 *   P1 missing_dynamic_route   — A web route with a [param] segment exists but
 *                                the parity table doesn't carry the literal
 *                                "[param]" form. (The looser check accepted
 *                                covering "" only.)
 *
 *   P1 component_file_missing  — Parity entry's component cannot be found in
 *                                any apps/mobile/src/screens/* or
 *                                apps/mobile/src/components/* file.
 *
 *   P1 no_default_export       — Component file exists but does not export
 *                                the symbol as a function/const that returns
 *                                JSX (best-effort heuristic: `export function`
 *                                or `export const X = ` followed by JSX).
 *
 *   P2 title_drift             — Web page's <h1>/<title>/page-title constant
 *                                doesn't textually overlap the mobile
 *                                screen's first <Text style={...title…}>...
 *                                Best-effort token compare; flagged when
 *                                neither side shares a content token of 4+
 *                                letters with the other.
 *
 *   P1 api_drift               — Web page uses api.<method>(...) that the
 *                                mobile screen does NOT call, and vice versa.
 *                                Flagged only for the SUBSET of api.* methods
 *                                that look read-shaped (list*, get*, fetch*) —
 *                                divergence on a primary fetch is a missing
 *                                capability on one platform, so it BLOCKS
 *                                (P1), same as a missing screen. Mutating
 *                                api.* methods may legitimately differ (web
 *                                uses server actions; mobile uses the same
 *                                wrapper — the divergence allow-list below
 *                                documents the exceptions).
 *
 * Web pages are thin shells that delegate reads to imported components. The
 * api_drift extraction therefore follows named page imports ONE hop into their
 * source file when the component name carries a page-backing suffix:
 *   View | Client | Page | Manager | Picker | Panel | Widget
 * (see FOLLOWED_IMPORT_SUFFIX). Bare feature names (TeacherHome, RoleMessages,
 * SpecialNeedsExperience, …) are deliberately NOT followed — widening the rule
 * further would drag UI primitives (Card, Modal, Input) into the read set; the
 * reads such pages perform are documented per entry in
 * ALLOW_API_DIVERGENCE_BY_COMPONENT as case (B).
 *
 * Flags / output / exit semantics match the rest of the audit harness:
 *   --json, --quiet, exit 1 on P0/P1, writes
 *   .sweep/findings-check-mobile-parity-strict.json.
 */
import fs from "node:fs";
import { stageParityFindings } from "./learner-stage-guardrails.mjs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, "..");

const args = new Set(process.argv.slice(2));
const JSON_OUT = args.has("--json");
const QUIET = args.has("--quiet");

const SCRIPT_NAME = "check-mobile-parity-strict";
const FINDINGS_FILE = path.join(ROOT, ".sweep", `findings-${SCRIPT_NAME}.json`);

const ROLES = ["learner", "parent", "caregiver", "teacher", "therapist"];

// ---------------------------------------------------------------------------
// Allowlist — keep tight. Each entry needs a comment justifying why.
// ---------------------------------------------------------------------------

// Title-drift exceptions: web/mobile pages whose visible heading differs
// intentionally. Document the rationale per entry.
const ALLOW_TITLE_DRIFT = new Set([
  // Adult home screens use first-name greetings ("Hi Sarah!"), web uses
  // generic "Dashboard" / "Welcome back" — an intentional voice difference
  // between the portrait phone UX and the desktop layout. (The greeting is
  // interpolated, so the mobile extractor can't currently resolve these
  // headings either — the entries document the intent for when it can.)
  // learner/ and parent/home were removed 2026-07: their extracted headings
  // now share tokens, so the entries had become dead suppressions.
  "parent/",
  "caregiver/",
  "teacher/",
  "therapist/",
  // NOT a real drift: both platforms render "Therapy goals · {client}" (web:
  // therapist.goals title/titleGeneric messages; mobile: the same template
  // literal). The extractor just can't resolve the web h1 — it's an
  // i18n-parameterized ternary, which stripJsx reduces to garbage — so the
  // token comparison has nothing real to compare against.
  "therapist/goals",
  // Transient post-Stripe-redirect confirmation page ("Payment received…")
  // intentionally maps to the persistent mobile Billing screen ("Billing & Plan")
  // — the success landing has no standalone mobile screen; the user returns to
  // billing, which reflects the newly-activated plan.
  "parent/billing/success",
]);

// API divergence: a method that lives on web only or mobile only is OK
// when the other platform doesn't need it. Each entry MUST cite the reason.
const ALLOW_API_DIVERGENCE = new Set([
  // The mobile shell has a tier-aware learner header which fetches the
  // learner profile through useApp() context, not directly — so the
  // learner/home web page's api.getLearner is mirrored via context.
  "api.getLearner",
  // api.listAssignments was removed 2026-07: no web page or mobile screen
  // calls it anymore (the teacher assignments surfaces read the gradebook
  // model: listGradeAssignments / getAssignmentScores), so the entry had
  // become a dead suppression.
  // Mobile navigation pattern, not a content read: every mobile parent/caregiver
  // screen fetches the learner list to drive the in-screen active-learner PICKER
  // (the phone UX has no URL routing). The web equivalents receive the active
  // learner from the route (/parent/learners/[learnerId]) and so never call this
  // directly. The divergence is structural (router vs. picker), not data parity.
  "api.listLearnersForParent",
  // Mobile-only account security surface: the phone Settings screen lists active
  // sessions/devices so a user can sign out remotely. The web settings page
  // manages this through a separate security route, not this read.
  "api.listAccountSessions",
]);

// Per-COMPONENT api-divergence exceptions. Unlike ALLOW_API_DIVERGENCE (which
// exempts a method everywhere), these exempt a single mobile component ↔ method
// pair, so the drift check stays sharp for every other screen. Two structural
// realities require these, and each entry documents which one applies:
//
//   (A) SHARED-COMPONENT / MULTI-ROLE. One mobile screen backs several web
//       routes across DIFFERENT roles (Settings → 5 roles; RoleReports →
//       teacher/therapist/caregiver; Messages → teacher/therapist/caregiver;
//       ParentCalendar/Resources → parent+caregiver). The api_drift check
//       compares the screen against EACH role-route's web reads independently,
//       so a read that is correct parity for one role's route is unavoidably
//       "mobile-only" for the other roles' routes. The reads are real and
//       role-gated in the screen — the divergence is per-route, not per-screen.
//
//   (B) WEB-READS-VIA-UNTRACKED-COMPONENT. The web page DOES perform the read,
//       but through an imported component whose name carries none of the
//       followed page-backing suffixes (FOLLOWED_IMPORT_SUFFIX: View | Client |
//       Page | Manager | Picker | Panel | Widget), so the checker's single-hop
//       import follow can't see it. Mobile calls the exact same api.* method;
//       the "divergence" is a checker blind spot, not missing capability.
const ALLOW_API_DIVERGENCE_BY_COMPONENT = new Set([
  // RT-04 (lead addendum A7): mobile LearnerDetail's RecentFeelingsCard reads the Special Needs
  // route's adult-only `recentCheckins`. The web parent page has no feelings card yet; the lead
  // owns the web/therapist view over the same route. Remove this entry when web reads it.
  "LearnerDetail:api.getSpecialNeeds",
  // Mobile polls its own handoff receipt; the destination web layouts emit
  // completeWebHandoff instead of polling. No destination data read diverges.
  "WebHandoff:api.getWebHandoff",
  // (A/B) Mobile Privacy includes the consent subpage inline. Web /parent/privacy
  // links to /parent/privacy/consent, whose AiProcessingConsentControl reads the
  // same status; the checker neither follows that route nor the Control suffix.
  "Privacy:api.getConsentStatus",
  // (C) Same read through a mobile hook (CC-1, E2E-02). Web /learner/homework and
  // /learner/homework/[assignmentId] call api.getHomeworkCapabilities; the mobile
  // Homework and HomeworkSession screens read the SAME tutor-svc route
  // (GET /api/tutors/homework/capabilities) through useHomeworkCapabilities in
  // apps/mobile/src/lib/homeworkHelper.ts, whose adapter fails closed for mobile.
  "Homework:api.getHomeworkCapabilities",
  "HomeworkSession:api.getHomeworkCapabilities",
  // (B) The web Main Brain pages (/parent/learners/[id]/brain, /teacher/
  // students/[id]/adaptive, /therapist/clients/[id]/adaptive) perform these
  // exact reads through FindingsFeed / SkillEvidenceTable / TaskCenterCard —
  // component names outside the followed page-backing suffixes, so the
  // single-hop follow can't see them. The mobile screens call the SAME
  // shared api.* functions (re-exported from lib/api/main-brain), so the
  // capability exists on both platforms; the divergence is extraction-only.
  "BrainInsights:api.listFindings",
  "BrainInsights:api.listMasteryEvidence",
  "ParentBrain:api.listBrainTasks",
  // (A) LearnerDetail backs /parent/learners/[id] (plus its subview routes).
  // Web splits the Learning-Brain review into its own /brain-profile route
  // (LearnerTabs' brain tab is a LINK, so the learner-profile page itself
  // performs none of these reads); mobile keeps a CONDENSED brain tab inline
  // on the learner profile — the "#brain" / legacy "#recommendations"
  // fragment deep links land there — whose status line + recorded-changes
  // rows are backed by these reads. The full control center is the dedicated
  // ParentBrainProfile screen (brain-profile route), which performs the same
  // reads in true web parity.
  "LearnerDetail:api.getBrainCloneReadiness",
  "LearnerDetail:api.getBrainCloneState",
  "LearnerDetail:api.listBrainProfileChanges",
  // (A) Mobile LearnerDetail is shared by parents and teachers; when
  // role === "teacher", its brain tab renders TeacherPlacementConsent, which
  // reads api.listTeacherRoster() to verify district roster source and whether
  // a parent email is on record (matching web /teacher/students/[id]/adaptive,
  // not the parent-only /parent/learners/[id] page).
  "LearnerDetail:api.listTeacherRoster",
  // (B) The web /teacher/quizzes surfaces perform the impact read inside
  // components/teacher/QuizDeleteFlow.tsx (the gated delete dialog, boards
  // 1b) — the "Flow" suffix is outside the followed page-backing suffixes,
  // so the single-hop follow can't see it. Mobile TeacherQuizzes calls the
  // SAME shared api.getQuizImpact before its two-tap delete; the capability
  // exists on both platforms; the divergence is extraction-only.
  "TeacherQuizzes:api.getQuizImpact",
  // (B) The web /parent/focus page performs these exact reads through
  // FocusEntitlementCard / FocusActiveSessionPanel / FocusPairingPanel —
  // FocusCenterView is followed (View suffix) but the cards it imports are
  // one hop deeper than the single-hop follow reaches ("Card" is outside the
  // followed suffixes; the Panel components are imported BY the View, not by
  // the page). Mobile ParentFocus calls the SAME shared api.* functions; the
  // capability exists on both platforms; the divergence is extraction-only.
  "ParentFocus:api.getFocusEntitlement",
  "ParentFocus:api.listFocusReleases",
  "ParentFocus:api.listFocusPairings",
  // (A) CaregiverTasks backs /caregiver/observations/respond/[requestId]
  // (D05/B12). The phone IA consolidates the respond flow into the durable
  // task-feed screen, so the screen also reads the feed (api.getRoleTasks) —
  // the read that renders every card around the deep-linked one. The web
  // respond page is a single-request flow with no feed. The request itself
  // is read by BOTH platforms through the same api.listTaskRequests.
  "CaregiverTasks:api.getRoleTasks",
  // (B) Every persona settings page renders the shared linked-identities
  // surface (components/account/ConnectedAccountsPanel — the exact
  // api.listAccountLinks read mobile Settings performs), but the panel is
  // imported by each *SettingsClient/SettingsView, one hop DEEPER than the
  // single-hop follow reaches.
  "Settings:api.listAccountLinks",
  // (A) Settings backs /{learner,parent,caregiver,teacher,therapist}/settings.
  // The parent settings surface (web SettingsView) reads billing/plans/invoices/
  // team; mobile Settings mirrors those under role === "parent". Notification
  // preferences are read for every role, but each non-parent web settings page
  // reads them via an untracked component (case B), so they surface here too.
  "Settings:api.getBilling",
  "Settings:api.listInvoices",
  "Settings:api.listPlans",
  "Settings:api.listTeamMembers",
  "Settings:api.getNotificationPreferences",
  // (A)+(B) Account deletion status (store compliance, Apple 5.1.1(v) + Play):
  // mobile Settings reads the owner's open deletion request for every ADULT
  // role (learner-gated in the screen). Web hosts the same read inside
  // components/account/AccountDeletionSection — the "Section" suffix is
  // outside the followed page-backing suffixes — imported by the parent
  // SettingsView (Account → Delete) and /parent/privacy/delete; the other
  // role routes are covered by the same mobile screen (case A).
  "Settings:api.getAccountDeletionRequest",
  // (A) RoleReports backs teacher/therapist/caregiver reports. Each branch reads
  // its own role's data (teacher KPIs + reports + per-report data; therapist
  // reports; caregiver mastery/homework/IEP/sessions/reports/prefs). Every read
  // is genuine parity for ONE role's route and therefore mobile-only for the
  // other two roles' routes.
  "RoleReports:api.getTeacherReportKpis",
  "RoleReports:api.listTeacherReports",
  "RoleReports:api.getTeacherReportData",
  "RoleReports:api.listTherapistReports",
  "RoleReports:api.getMasteryMap",
  "RoleReports:api.listHomework",
  "RoleReports:api.getIEPForLearner",
  "RoleReports:api.listSessions",
  "RoleReports:api.listReports",
  "RoleReports:api.getNotificationPreferences",
  // (B) Messages backs teacher/therapist/caregiver messages; each web page reads
  // the same conversations/thread (`listThread` — the thread read WITH the
  // reader's C02 `access`, D01 §2) through the shared RoleMessages component
  // that is imported but not name-matched by the single-hop follow.
  "Messages:api.listConversations",
  "Messages:api.listThread",
  // (A) ParentHome backs /parent/{,home,learners}. The web home's plan-usage
  // quiet meter (PlanUsagePanel in ParentHomeV2) reads usage + entitlements;
  // the mobile board-1g home deliberately carries no plan meter. Mobile plan
  // state lives on the Billing screen: it reads getLearnerUsage directly and
  // resolves the plan through getLearnerPlan — the plan-id answer the
  // entitlements snapshot provides on web (no mobile surface reads
  // getLearnerEntitlements itself; web's remaining uses of it are the
  // usage-meter fallback copy and the included-tutors list, both web-rail
  // concerns). The roster overview reads (mastery, care team) belong to
  // /parent/learners (web LearnersView); the mobile roster defers them to
  // LearnerDetail.
  "ParentHome:api.getLearnerUsage",
  "ParentHome:api.getLearnerEntitlements",
  "ParentHome:api.getMasteryMap",
  "ParentHome:api.listTeamMembers",
  // (A) Mobile ParentHome additionally consults the CANONICAL baseline
  // readiness (ADR 0014, phase 10 mobile): when the learner still needs the
  // baseline and assessment-svc says waiting_for_required_inputs, the
  // first-run card renders the honest waiting copy and routes the parent to
  // the Readiness Center instead of a start CTA that would 409. Web's
  // equivalent of that routing lives on the readiness page itself (the web
  // home decides first-run from getBrainCloneReadiness only).
  "ParentHome:api.getBaselineReadiness",
  // (B) The web readiness center page reads the snapshot history through
  // components/parent/readiness/ReadinessHistory (imported component, one hop
  // deeper than the single-hop follow reaches); mobile calls the SAME shared
  // api.getBaselineReadinessHistory wrapper in-screen.
  "BaselineReadiness:api.getBaselineReadinessHistory",
  // (A) ParentCalendar backs parent+caregiver calendar. The caregiver calendar
  // web route reads calendar events via the shared caregiver surface; mobile
  // reads listCalendarEvents for the active learner (parent parity) which is
  // mobile-only from the caregiver route's perspective.
  "ParentCalendar:api.listCalendarEvents",
  // (B) ParentIepReview backs /parent/learners/[learnerId]/iep on BOTH sides:
  // the web page is a thin server shell rendering components/iep/parent/
  // ParentIepReview (no followed suffix, so its reads sit one hop past the
  // follow); the mobile screen performs the exact same reads directly.
  "ParentIepReview:api.getLivingIep",
  "ParentIepReview:api.getIepTeam",
  "ParentIepReview:api.listIepRecommendations",
  // (A) Resources backs parent+caregiver resources. Recommendations are read for
  // the active learner (family recommendation feed); the caregiver web route
  // reaches them through the shared caregiver surface, not this exact call.
  "Resources:api.listRecommendations",
  // (A) ParentNotifications backs parent+caregiver notifications. The caregiver
  // route delegates to the shared caregiver surface (mastery/homework/IEP/
  // sessions/reports/prefs); the parent route reads recommendations +
  // notifications. Each set is parity for one route, mobile-only for the other.
  "ParentNotifications:api.listRecommendations",
  "ParentNotifications:api.listNotifications",
  // (A) The G1 parent-task aggregate is parent parity (web /parent/notifications
  // AllTasksSection). The mobile screen gates it behind scope !== "caregiver",
  // so the caregiver route never issues this read at runtime.
  "ParentNotifications:api.listParentTasks",
  "ParentNotifications:api.getMasteryMap",
  "ParentNotifications:api.listHomework",
  "ParentNotifications:api.getIEPForLearner",
  "ParentNotifications:api.listSessions",
  "ParentNotifications:api.listReports",
  "ParentNotifications:api.getNotificationPreferences",
  // (A) ParentSessions backs parent+caregiver sessions. listLessonRuns is parent
  // parity; the caregiver-surface reads (mastery/homework/IEP/reports/prefs) are
  // caregiver parity. Each is mobile-only from the other route's perspective.
  "ParentSessions:api.listLessonRuns",
  "ParentSessions:api.getMasteryMap",
  "ParentSessions:api.listHomework",
  "ParentSessions:api.getIEPForLearner",
  "ParentSessions:api.listReports",
  "ParentSessions:api.getNotificationPreferences",
  // (A) CaregiverHome backs /caregiver/{,learners}. The board-1k mobile home
  // is a deliberately short permission-aware stack (week summary, primary
  // action, cheers); goals, reports, mastery and notification preferences
  // moved to their tabs — mobile CaregiverExtras/RoleReports perform these
  // exact reads for the routes that show them.
  "CaregiverHome:api.getMasteryMap",
  "CaregiverHome:api.getIEPForLearner",
  "CaregiverHome:api.listReports",
  "CaregiverHome:api.getNotificationPreferences",
  // (B) LearnerHome ↔ web /learner/: the Day-One Today gate (LEARNER-TODAY-01)
  // made TodayGate the page's only mounted component — "Gate" carries no
  // followed page-backing suffix, and the W1 fallback composition it renders
  // (components/learner/LearnerHomeV2, which performs exactly these reads) now
  // sits one hop PAST the single-hop follow. The mobile home calls the SAME
  // shared api.* reads (runs / homework / rewards feed the journey, homework
  // card and star balance), so the capability exists on both platforms; the
  // divergence is extraction-only. (The entries were retired 2026-08 while the
  // page imported LearnerHomeV2 directly and the follow saw the reads; they
  // returned when TodayGate was inserted between the page and the fallback.)
  "LearnerHome:api.listLessonRuns",
  "LearnerHome:api.listHomework",
  "LearnerHome:api.getLearnerRewards",
  // (A) TeacherHome ↔ /teacher: the desktop home carries the syllabus-matched
  // quick-actions caption and the attention count; the mobile board-1i home
  // derives its attention list from the roster flags it already reads. The
  // legacy syllabus-uploads read is now web-home-only: mobile TeacherSyllabus
  // became the GEN-ED curriculum workspace (2026-07) and no longer reads the
  // legacy syllabus pipeline.
  "TeacherHome:api.listSyllabusUploads",
  "TeacherHome:api.getTeacherAttentionCount",
  // (B) These web pages read the same method via an untracked component name:
  //   learner/special-needs  → SpecialNeedsExperience
  //   learner/surfaces       → SpecialNeedsSurfaces/WorkSurfaces client
  //   parent brain-clone     → BrainCloneWatchClient-style component
  //   teacher/therapist home → TeacherHome/TherapistHome dashboard components
  //   parent learner detail  → LearnerProfile* components
  //   parent/{gradebook}     → GradebookClient
  "SpecialNeeds:api.getSpecialNeeds",
  // SpecialNeedsExperience also renders the SLP placement-cue/inventory read.
  "SpecialNeeds:api.getSlpDetail",
  "LearnerSurfaces:api.getLearnerSurfaces",
  "BrainCloneWatch:api.getBrainProfile",
  "BrainCloneWatch:api.getBrainCloneReadiness",
  "TeacherHome:api.getTeacherKpis",
  "TherapistHome:api.getTherapistKpis",
  // The TherapistHome dashboard component also renders the today-sessions card.
  "TherapistHome:api.listTodaySessions",
  // (B) Role Home Framework wave 4: the recomposed web homes (TeacherHomeV2 /
  // TherapistHomeV2, rendered by /teacher and /therapist behind the W4 flag)
  // read unread conversations and the therapist notes-due count for the
  // primary-action ladder + priority inbox; neither component name carries a
  // followed suffix, so the single-hop follow can't see the reads. The mobile
  // homes perform the SAME reads behind the same wave flag (board 1i/1j).
  "TeacherHome:api.listConversations",
  "TherapistHome:api.listConversations",
  "TherapistHome:api.getTherapistNotesDueCount",
  "LearnerDetail:api.getLearnerEngagement",
  "LearnerDetail:api.getLearnerProgress",
  "Gradebook:api.getMasteryMap",
  // (A) Billing backs parent/billing/upgrade + billing/success. The per-learner
  // reads of the web upgrade page (LearnerPlanManager: getLearnerPlan,
  // getLearnerUsage, getLearnerSubjects) are REAL two-sided parity — the mobile
  // Billing screen performs all three, so they need no entry here. These two
  // reads are the FAMILY-subscription surface (current plan + catalog + plan
  // switch), which web hosts inside /parent/settings (SettingsView — see the
  // Settings entries above); mobile splits it out of Settings into this
  // dedicated Billing screen. Same capability, different screen boundary — an
  // information-architecture difference, not missing web capability.
  "Billing:api.getBilling",
  "Billing:api.listPlans",
  // (B) These screens deep-read for the active/first learner what the web renders
  // via a route param or an untracked component:
  //   Homework (parent + learner)       → homework/lesson-run reads live in the
  //                                        learner HomeworkHelperClient / route
  //   Rewards (learner/rewards)         → engagement state powers the mobile
  //                                        gamification (XP/badges/coins); web
  //                                        uses getLearnerEngagement (mirrored).
  //   TeacherGradebook (teacher/gradebook) → GradebookClient reads points
  //   TherapistNotes                    → caseload/observations via therapist
  //                                        clients (not name-matched).
  //                                        (TherapistGoals:api.listCaseload was
  //                                        removed 2026-07 — the web goals page
  //                                        now performs the same read directly,
  //                                        so it's genuine two-sided parity.)
  "Homework:api.listHomework",
  "Homework:api.listLessonRuns",
  // Homework backs both the learner helper (web reads engagement for the real
  // star balance — mobile mirrors that read) and the guardian homework page
  // (which doesn't read engagement). The one-screen-two-pages fan-in makes the
  // read legitimately asymmetric on the guardian side.
  "Homework:api.getLearnerEngagement",
  // (B) Quizzes backs learner/quizzes; the list read (listQuizzesForLearner) is
  // true two-sided parity. The TAKE surface on web is the non-role route
  // /quiz/[id] (apps/web/src/app/quiz/[id]/page.tsx), which performs the same
  // api.getQuizForTaking read; mobile hosts the take flow in-screen, so the
  // read looks mobile-only to this role-scoped audit. Structural, not drift.
  "Quizzes:api.getQuizForTaking",
  "Rewards:api.getEngagementState",
  "TeacherGradebook:api.getPointsGradebook",
  "TherapistNotes:api.listCaseload",
  "TherapistNotes:api.listObservations",
  // (B) GEN-ED Curriculum workspace (ADR 0013): the web /teacher/syllabus page
  // is a thin tab shell — ALL of its reads happen inside RequestsInbox,
  // VersionLists (MineTab/NeedsReviewTab), PublishedTab, IntakeModal,
  // ReviewEditor and DocumentsPanel, none of whose names carry a followed
  // page-backing suffix, so the single-hop follow sees an EMPTY web read set.
  // The mobile TeacherSyllabus screen performs the SAME shared api.* reads
  // directly in-file (requests inbox, parse-progress polling, version lists,
  // read-only review, publish targets) — capability exists on both platforms;
  // the divergence is extraction-only.
  "TeacherSyllabus:api.listTeacherCurriculumRequests",
  "TeacherSyllabus:api.listCurriculumDocuments",
  "TeacherSyllabus:api.listCurriculumVersions",
  "TeacherSyllabus:api.getCurriculumVersion",
  "TeacherSyllabus:api.listAssignableCurriculumTargets",
  // (B, mirrored direction) Parent Curriculum hub: the web
  // /parent/learners/[learnerId]/curriculum page performs these reads in the
  // page file itself; MOBILE performs the exact same reads inside
  // components/CurriculumTab.tsx — the Curriculum-tab body rendered by the
  // LearnerDetail screen. The mobile side of the drift extraction reads ONLY
  // the screen's own file (no import follow), so the reads look web-only.
  // Same capability on both platforms; checker blind spot, not missing
  // capability.
  "LearnerDetail:api.getCurriculumHub",
  "LearnerDetail:api.listCurriculumRequests",
  // (B, mirrored direction — same blind spot as the two entries above) CTX
  // resolved-education-context read: web performs it in the curriculum page
  // file, mobile performs the SAME api.getEducationContext inside
  // components/CurriculumTab.tsx (the finish-setup note). Same capability on
  // both platforms; checker blind spot, not missing capability.
  "LearnerDetail:api.getEducationContext",
  // (A) ResourceDetail ↔ parent/caregiver resources/[slug]: the web detail
  // pages are static article renders — the library context (categories, the
  // guardian's durable saved list) arrives from the LIST page they sit under.
  // The mobile detail screen is cold-startable from a deep link, so it reads
  // the same server library the mobile Resources list reads to resolve the
  // slug, saved-state and related items. Structural (cold-start vs. nested
  // page), not missing web capability.
  "ResourceDetail:api.getResourceLibrary",
  // (A) HomeworkSession ↔ learner/homework/[assignmentId]: the web session
  // page receives the assignment via the route and renders the session-start
  // response only; mobile additionally reads the learner's assignment list
  // (the same listHomework read the homework surfaces share) to render the
  // assignment's real status/details and the honest not-found/processing/
  // failed states before starting a session. Structural, not drift.
  "HomeworkSession:api.listHomework",
  // (A) TutorStage ↔ /learner/stage/[tutorId]: web resolves the active tutor
  // from the URL param and defers name/entitlement resolution to the
  // lesson-shell runtime (LessonShellClient receives tutorSlug directly).
  // Mobile has no route params — the stage screen resolves the tapped tutor's
  // real name/subject from the learner's entitled-tutor roster, the same read
  // the web /learner/stages picker performs one hop earlier. Structural to the
  // in-screen navigation model, not drift.
  "TutorStage:api.listTutorsForLearner",
]);

/** True when a component ↔ method divergence is documented as intentional. */
function allowsDivergence(component, method) {
  return ALLOW_API_DIVERGENCE.has(method) || ALLOW_API_DIVERGENCE_BY_COMPONENT.has(`${component}:${method}`);
}

// ---------------------------------------------------------------------------
// Paths.
// ---------------------------------------------------------------------------
const PARITY_PATH = path.join(ROOT, "apps", "mobile", "src", "routeParity.ts");
const APP_TSX_PATH = path.join(ROOT, "apps", "mobile", "App.tsx");
const SCREENS_DIR = path.join(ROOT, "apps", "mobile", "src", "screens");
const COMPONENTS_DIR = path.join(ROOT, "apps", "mobile", "src", "components");
const WEB_APP_DIR = path.join(ROOT, "apps", "web", "src", "app");

// ---------------------------------------------------------------------------
// Utilities.
// ---------------------------------------------------------------------------
function relativize(file) {
  return path.relative(ROOT, file).split(path.sep).join("/");
}

const fileCache = new Map();
function readFile(file) {
  if (fileCache.has(file)) return fileCache.get(file);
  let text = "";
  try { text = fs.readFileSync(file, "utf8"); } catch { text = ""; }
  fileCache.set(file, text);
  return text;
}

function lineOf(text, idx) {
  let line = 1;
  for (let i = 0; i < idx && i < text.length; i++) if (text[i] === "\n") line++;
  return line;
}

function existsSafe(p) {
  try { return fs.existsSync(p); } catch { return false; }
}

function walkPages(dir) {
  const out = [];
  let entries;
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); }
  catch { return out; }
  for (const e of entries) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walkPages(full));
    else if (e.name === "page.tsx") out.push(full);
  }
  return out;
}

function webRouteKey(file, roleDir) {
  const rel = path
    .relative(roleDir, path.dirname(file))
    .split(path.sep)
    // Next.js route groups — "(app)", "(auth)" — organize files without ever
    // appearing in the URL, so parity keys must not contain them either.
    .filter((seg) => !(seg.startsWith("(") && seg.endsWith(")")))
    .join("/");
  return rel === "" ? "" : rel;
}

// ---------------------------------------------------------------------------
// Build a catalog of every exported component name → file path (screens +
// components). Used for component existence + JSX-default-export check.
// ---------------------------------------------------------------------------
const componentToFile = new Map();
function indexExports(dir) {
  if (!existsSafe(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) { indexExports(full); continue; }
    if (!entry.isFile() || !/\.(tsx|ts)$/.test(entry.name)) continue;
    const text = readFile(full);
    for (const m of text.matchAll(/\bexport\s+(?:async\s+)?function\s+([A-Z][\w$]*)\b/g)) {
      if (!componentToFile.has(m[1])) componentToFile.set(m[1], full);
    }
    for (const m of text.matchAll(/\bexport\s+const\s+([A-Z][\w$]*)\s*[:=]/g)) {
      if (!componentToFile.has(m[1])) componentToFile.set(m[1], full);
    }
    for (const m of text.matchAll(/\bexport\s+\{\s*([^}]+)\s*\}/g)) {
      for (const piece of m[1].split(",")) {
        const name = piece.trim().split(/\s+as\s+/).pop();
        if (/^[A-Z][\w$]*$/.test(name) && !componentToFile.has(name)) {
          componentToFile.set(name, full);
        }
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Parse routeParity.ts — same shape as the role-audit script.
// ---------------------------------------------------------------------------
function parseParity(text) {
  const out = {};
  for (const role of ROLES) {
    const startMarker = new RegExp(`^\\s{2}${role}:\\s*\\{`, "m");
    const startMatch = startMarker.exec(text);
    if (!startMatch) { out[role] = []; continue; }
    const start = startMatch.index;
    const otherRoleStarts = ROLES
      .filter((r) => r !== role)
      .map((r) => {
        const re = new RegExp(`^\\s{2}${r}:\\s*\\{`, "m");
        const idx = text.slice(start + startMatch[0].length).search(re);
        return idx === -1 ? -1 : idx + start + startMatch[0].length;
      })
      .filter((idx) => idx !== -1);
    const closing = text.indexOf("};", start);
    const end = otherRoleStarts.length ? Math.min(...otherRoleStarts) : (closing === -1 ? text.length : closing);
    const block = text.slice(start, end);
    // Rows may carry context metadata beyond the screen/component pair
    // (subview / mode / queryKeys / fragments — ADR 0021), so the match stops
    // at the component and tolerates trailing fields before the close.
    const entryRe = /^\s{4}(?:"([^"]*)"|([A-Za-z0-9_/[\]-]+)):\s*\{\s*mobileScreen:\s*"([^"]+)"\s*,\s*component:\s*"([^"]+)"/gm;
    const entries = [];
    let em;
    while ((em = entryRe.exec(block)) !== null) {
      entries.push({
        route: em[1] ?? em[2],
        mobileScreen: em[3],
        component: em[4],
        line: lineOf(text, start + em.index),
      });
    }
    out[role] = entries;
  }
  return out;
}

// ---------------------------------------------------------------------------
// Web routes per role — collected once.
// ---------------------------------------------------------------------------
function webRoutesForRole(role) {
  const roleDir = path.join(WEB_APP_DIR, role);
  if (!existsSafe(roleDir)) return [];
  const out = [];
  for (const file of walkPages(roleDir)) {
    out.push({ route: webRouteKey(file, roleDir), file });
  }
  out.sort((a, b) => a.route.localeCompare(b.route));
  return out;
}

// ---------------------------------------------------------------------------
// Web page → primary "page title". We try in order:
//   1. <h1>…</h1>     — first textual <h1> child (anchor inside the page or
//                       inside a same-file view component)
//   2. export const PAGE_TITLE = "…"
//   3. <title>…</title>
//   4. The component name (PascalCase split → lower) as a last resort.
// We also follow a `<RoleView ... />` JSX call back to its source file once,
// since most role pages are thin shells that delegate to a View.
// ---------------------------------------------------------------------------
function readTitleSignal(file) {
  const text = readFile(file);
  // Direct title in this file.
  const inFile = extractTitleSignal(text);
  if (inFile) return inFile;
  // Follow the imported View component once (e.g. ParentHomeView).
  const importedView = text.match(/\bimport\s+\{\s*([A-Z][\w$]*View)\s*\}\s+from\s+["']([^"']+)["']/);
  if (importedView) {
    const importPath = importedView[2];
    const resolved = resolveImport(file, importPath);
    if (resolved) {
      const t2 = readFile(resolved);
      const fromView = extractTitleSignal(t2);
      if (fromView) return fromView;
    }
  }
  return null;
}

function extractTitleSignal(text) {
  // <h1 ...> CHILD </h1>
  const h1 = text.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/);
  if (h1) {
    const inner = stripJsx(h1[1]).trim();
    if (inner) return inner;
  }
  // const PAGE_TITLE = "..." or const title = "..."
  const c1 = text.match(/\bconst\s+(?:PAGE_TITLE|pageTitle|title)\s*=\s*["']([^"']+)["']/);
  if (c1) return c1[1].trim();
  // <title>...</title>
  const tg = text.match(/<title[^>]*>([^<]+)<\/title>/);
  if (tg) return tg[1].trim();
  // metadata: { title: "..." }
  const md = text.match(/\btitle\s*:\s*["']([^"']+)["']/);
  if (md) return md[1].trim();
  return null;
}

function stripJsx(s) {
  return s
    .replace(/<[^>]+>/g, " ")  // strip tags
    .replace(/\{[^}]*\}/g, " ") // strip expressions
    .replace(/\s+/g, " ")
    .trim();
}

function resolveImport(fromFile, importPath) {
  if (importPath.startsWith(".")) {
    const base = path.resolve(path.dirname(fromFile), importPath);
    const cands = [
      base + ".tsx", base + ".ts",
      path.join(base, "index.tsx"), path.join(base, "index.ts"),
    ];
    for (const c of cands) if (existsSafe(c)) return c;
    return null;
  }
  if (importPath.startsWith("@/")) {
    const base = path.resolve(path.join(ROOT, "apps", "web", "src"), importPath.slice(2));
    const cands = [
      base + ".tsx", base + ".ts",
      path.join(base, "index.tsx"), path.join(base, "index.ts"),
    ];
    for (const c of cands) if (existsSafe(c)) return c;
    return null;
  }
  return null;
}

// ---------------------------------------------------------------------------
// Mobile screen → primary heading signal.
//   1. <Text style={[s.title*, ...]}>...</Text>
//   2. <Text style={s.h1}>...</Text>
//   3. <Text style={s.brand}>...</Text>
//   4. First static-string <Text>…</Text>
// ---------------------------------------------------------------------------
function readMobileTitleSignal(file) {
  const text = readFile(file);
  // <Text style={... title-shaped ...}>STATIC</Text>
  const m1 = text.match(/<Text[^>]*style\s*=\s*\{[^}]*\b(?:title|h1|heading|brand)\b[^}]*\}[^>]*>([^<{]+)<\/Text>/i);
  if (m1) return m1[1].trim();
  // First static <Text>…</Text>
  const m2 = text.match(/<Text[^>]*>([A-Za-z][^<{]{2,60})<\/Text>/);
  if (m2) return m2[1].trim();
  return null;
}

// Tokenize a heading into 4+ letter words for overlap comparison.
function tokens(s) {
  return new Set(
    (s ?? "")
      .toLowerCase()
      .replace(/[^a-z0-9 ]+/g, " ")
      .split(/\s+/)
      .filter((w) => w.length >= 4 && !STOPWORDS.has(w))
  );
}
const STOPWORDS = new Set([
  "page", "view", "tab", "open", "show", "your", "from", "with", "into",
  "back", "next", "more", "less", "this", "that", "have", "been", "will",
  "tablet", "mobile",
]);

function overlaps(a, b) {
  for (const t of a) if (b.has(t)) return true;
  return false;
}

// ---------------------------------------------------------------------------
// api.* call extraction.
// ---------------------------------------------------------------------------
function apiCalls(text) {
  const out = new Set();
  for (const m of text.matchAll(/\bapi\.([a-zA-Z_$]\w*)\s*\(/g)) {
    out.add("api." + m[1]);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Single-hop import follow for the api_drift check.
//
// Role pages are thin shells that delegate their reads to imported client
// components, so the drift comparison must include those components' sources.
// THE RULE: a named import is followed (one hop, page file only) when the
// IMPORTED component name ends in one of the page-backing suffixes below —
// the repo's naming convention for components that own a page's data reads
// (SettingsView, GradebookClient, LearnerPlanManager, ProSubjectPicker, …).
// Multiple named imports per statement and multiple followed imports per page
// are all included. `import type {...}` and `type X` specifiers are skipped —
// types can't perform reads. Bare feature names (TeacherHome, RoleMessages,
// SpecialNeedsExperience, …) are deliberately NOT followed: widening the rule
// would drag UI primitives (Card, Modal, Input) into the read set. Pages that
// read through such components are documented per entry in
// ALLOW_API_DIVERGENCE_BY_COMPONENT as case (B).
// ---------------------------------------------------------------------------
// V2: the Role Home Framework compositions (ParentHomeV2, ResourcesViewV2, …)
// became the ONLY page-backing components when the W6 cleanup retired the
// legacy homes — following them keeps the web read sets real instead of
// re-documenting every home read as a case-(B) blind spot.
const FOLLOWED_IMPORT_SUFFIX = /(?:View|Client|Page|Manager|Picker|Panel|Widget|V2)$/;

/** Page text + the source of every followed page-level component import. */
function withFollowedImports(pageFile, pageText) {
  let combined = pageText;
  const followed = new Set();
  for (const im of pageText.matchAll(/\bimport\s+\{([^}]+)\}\s+from\s+["']([^"']+)["']/g)) {
    const names = im[1].split(",").map((piece) => piece.trim());
    const wantsFollow = names.some((piece) => {
      if (/^type\s/.test(piece)) return false; // type-only specifier
      const source = piece.split(/\s+as\s+/)[0].trim(); // exported (source) name
      return /^[A-Z][\w$]*$/.test(source) && FOLLOWED_IMPORT_SUFFIX.test(source);
    });
    if (!wantsFollow) continue;
    const resolved = resolveImport(pageFile, im[2]);
    if (resolved && !followed.has(resolved)) {
      followed.add(resolved);
      combined += "\n" + readFile(resolved);
    }
  }
  return combined;
}

// Read-shaped calls: list*, get*, fetch*, load*, search*, count*.
function isReadShaped(method) {
  const m = method.replace(/^api\./, "");
  return /^(list|get|fetch|load|search|count|read|find)/i.test(m);
}

// ---------------------------------------------------------------------------
// Findings collector.
// ---------------------------------------------------------------------------
const findings = stageParityFindings();
function pushFinding(severity, file, line, message, evidence) {
  findings.push({
    severity,
    file: relativize(file),
    line: line || 1,
    message,
    evidence: (evidence || "").replace(/\s+/g, " ").trim().slice(0, 220),
  });
}

// ---------------------------------------------------------------------------
// Heuristic: does this exported symbol look like a React component?
// (i.e. its body returns JSX). Cheap: check the function body for `<` start
// or `React.createElement` inside the first 1200 chars after the opening.
// ---------------------------------------------------------------------------
function exportLooksLikeComponent(file, name) {
  const text = readFile(file);
  // `export function Name(...)` — locate the body opening `{` (walking past
  // destructured args and the type annotation) and scan for JSX inside the
  // matching braces.
  const fnRe = new RegExp(`\\bexport\\s+(?:default\\s+)?(?:async\\s+)?function\\s+${name}\\b`);
  const fm = fnRe.exec(text);
  if (fm) {
    let i = fm.index + fm[0].length;
    // Skip whitespace, then the args (...). Walk balanced parens.
    while (i < text.length && /\s/.test(text[i])) i++;
    if (text[i] === "(") {
      let depth = 1; i++;
      while (i < text.length && depth > 0) {
        const ch = text[i];
        if (ch === "(") depth++;
        else if (ch === ")") depth--;
        i++;
      }
    }
    // Walk to the function body `{`.
    while (i < text.length && text[i] !== "{") i++;
    if (text[i] === "{") {
      // Walk matching braces to find the body end (brace-only — strings AND
      // comments skipped: an apostrophe inside a // comment must not open a
      // phantom string and skew the depth count).
      const bodyStart = i;
      let depth = 1; i++;
      let inStr = null;
      while (i < text.length && depth > 0) {
        const ch = text[i];
        if (inStr) {
          if (ch === "\\") { i += 2; continue; }
          if (ch === inStr) inStr = null;
          i++;
          continue;
        }
        if (ch === "/" && text[i + 1] === "/") {
          while (i < text.length && text[i] !== "\n") i++;
          continue;
        }
        if (ch === "/" && text[i + 1] === "*") {
          i += 2;
          while (i < text.length && !(text[i] === "*" && text[i + 1] === "/")) i++;
          i += 2;
          continue;
        }
        if (ch === '"' || ch === "'" || ch === "`") { inStr = ch; i++; continue; }
        if (ch === "{") depth++;
        else if (ch === "}") depth--;
        i++;
      }
      const body = text.slice(bodyStart, i);
      if (/\breturn\b[\s\S]*?</.test(body)) return true;
      if (/React\.createElement/.test(body)) return true;
    }
  }
  // `export const Name = (args) => ...` arrow form.
  const arrowRe = new RegExp(`\\bexport\\s+const\\s+${name}\\b[\\s\\S]{0,600}?=>`);
  const am = arrowRe.exec(text);
  if (am) {
    const slice = text.slice(am.index + am[0].length, am.index + am[0].length + 2500);
    if (/[(<]/.test(slice)) return true;
  }
  // Re-export form — accept by name (the upstream definition was already
  // catalogued in `componentToFile`).
  const reExport = new RegExp(`\\bexport\\s+\\{[^}]*\\b${name}\\b`);
  if (reExport.test(text)) return true;
  return false;
}

// ---------------------------------------------------------------------------
// Run.
// ---------------------------------------------------------------------------
function run() {
  const parityText = readFile(PARITY_PATH);
  const parity = parseParity(parityText);
  indexExports(SCREENS_DIR);
  indexExports(COMPONENTS_DIR);

  for (const role of ROLES) {
    const entries = parity[role] ?? [];
    const parityRoutes = new Set(entries.map((e) => e.route));
    const webRoutes = webRoutesForRole(role);

    // 1. missing_dynamic_route — every web route that includes "[" is dynamic.
    //    Mobile parity MUST carry the literal "[param]" form.
    for (const { route, file } of webRoutes) {
      if (!route.includes("[")) continue;
      if (parityRoutes.has(route)) continue;
      pushFinding(
        "P1",
        PARITY_PATH,
        1,
        `dynamic web route /${role}/${route} has no literal "${route}" parity entry — mobile deep link drift`,
        `web page: ${relativize(file)}`,
      );
    }

    // 2. component_file_missing  +  3. no_default_export
    for (const entry of entries) {
      const file = componentToFile.get(entry.component);
      if (!file) {
        pushFinding(
          "P1",
          PARITY_PATH,
          entry.line,
          `parity entry ${role}/"${entry.route}" references component "${entry.component}" but no file exports it`,
          `component: "${entry.component}"`,
        );
        continue;
      }
      if (!exportLooksLikeComponent(file, entry.component)) {
        pushFinding(
          "P1",
          PARITY_PATH,
          entry.line,
          `component "${entry.component}" is exported from ${relativize(file)} but doesn't look like a React component (no JSX return)`,
          `expected: export function ${entry.component}(): JSX.Element`,
        );
      }
    }

    // 4. title_drift — per route (each web page has its own heading).
    const seenDrift = new Set();
    for (const entry of entries) {
      const driftKey = `${role}/${entry.route}`;
      const webPage = webRoutes.find((r) => r.route === entry.route)?.file;
      const compFile = componentToFile.get(entry.component);
      if (!webPage || !compFile) continue;
      const webTitle = readTitleSignal(webPage);
      const mobileTitle = readMobileTitleSignal(compFile);
      if (!ALLOW_TITLE_DRIFT.has(driftKey) && webTitle && mobileTitle) {
        const wt = tokens(webTitle);
        const mt = tokens(mobileTitle);
        if (wt.size && mt.size && !overlaps(wt, mt)) {
          const k = `title:${entry.component}:${driftKey}`;
          if (!seenDrift.has(k)) {
            seenDrift.add(k);
            pushFinding(
              "P2",
              compFile,
              1,
              `mobile heading "${mobileTitle.slice(0, 60)}" doesn't share any content tokens with web title "${webTitle.slice(0, 60)}" at /${role}/${entry.route} — visual heading drift`,
              `web: ${webTitle.slice(0, 80)} | mobile: ${mobileTitle.slice(0, 80)}`,
            );
          }
        }
      }
    }

    // 5. api_drift (read-shaped only) — UNION per mobile component.
    // A single mobile screen often consolidates several web routes (e.g.
    // CaregiverHome ↔ /caregiver AND /caregiver/learners; ParentHome ↔
    // parent/"" + parent/home + parent/learners). Comparing it against each
    // route in isolation is wrong: a read that lives on the data route would be
    // re-flagged as "over-fetching" vs the thin index route, so the screen can
    // never satisfy both. We therefore compare the screen against the UNION of
    // the reads of EVERY route that maps to it.
    const compRoutes = new Map(); // component -> { compFile, webReads:Set, firstRoute, firstWebPage }
    for (const entry of entries) {
      const webPage = webRoutes.find((r) => r.route === entry.route)?.file;
      const compFile = componentToFile.get(entry.component);
      if (!webPage || !compFile) continue;
      let g = compRoutes.get(entry.component);
      if (!g) { g = { compFile, webReads: new Set(), firstRoute: entry.route, firstWebPage: webPage }; compRoutes.set(entry.component, g); }
      // Include every followed page-level component import (single hop, suffix
      // rule — see FOLLOWED_IMPORT_SUFFIX) before extracting the read set.
      const webCombinedText = withFollowedImports(webPage, readFile(webPage));
      for (const m of new Set([...apiCalls(webCombinedText)].filter(isReadShaped))) g.webReads.add(m);
    }
    for (const [component, g] of compRoutes) {
      const mobileReadOnly = new Set([...apiCalls(readFile(g.compFile))].filter(isReadShaped));
      for (const m of g.webReads) {
        if (mobileReadOnly.has(m)) continue;
        if (allowsDivergence(component, m)) continue;
        const k = `web-only:${component}:${m}`;
        if (seenDrift.has(k)) continue;
        seenDrift.add(k);
        // P1: a read capability the web page has and the mobile screen lacks is
        // a missing feature, not cosmetic drift — it must block the gate.
        pushFinding(
          "P1",
          g.compFile,
          1,
          `web /${role}/${g.firstRoute} calls ${m}(...) for its read but the mobile screen "${component}" never does — read divergence`,
          `web: ${m}(); mobile: (none)`,
        );
      }
      for (const m of mobileReadOnly) {
        if (g.webReads.has(m)) continue;
        if (allowsDivergence(component, m)) continue;
        const k = `mobile-only:${component}:${m}`;
        if (seenDrift.has(k)) continue;
        seenDrift.add(k);
        // P1: an undocumented mobile-only read means either the web page lost a
        // capability or the mobile screen fetches data its web twin never
        // exposes — both are real divergence, so it blocks like the web-only
        // direction (documented IA differences live in the allowlists above).
        pushFinding(
          "P1",
          g.firstWebPage,
          1,
          `mobile "${component}" calls ${m}(...) but the web /${role}/${g.firstRoute} page never does — read divergence`,
          `mobile: ${m}(); web: (none)`,
        );
      }
    }
  }

  // Dedupe.
  const seen = new Set();
  const deduped = [];
  for (const f of findings) {
    const key = `${f.file}:${f.line}:${f.severity}:${f.message}`;
    if (seen.has(key)) continue;
    seen.add(key);
    deduped.push(f);
  }

  const summary = { total: deduped.length, p0: 0, p1: 0, p2: 0, p3: 0 };
  for (const f of deduped) summary[f.severity.toLowerCase()]++;

  const report = {
    script: SCRIPT_NAME,
    ran_at: null,
    findings: deduped.sort((a, b) => {
      if (a.severity !== b.severity) return a.severity.localeCompare(b.severity);
      if (a.file !== b.file) return a.file.localeCompare(b.file);
      return a.line - b.line;
    }),
    summary,
  };

  try { fs.mkdirSync(path.dirname(FINDINGS_FILE), { recursive: true }); } catch {}
  fs.writeFileSync(FINDINGS_FILE, JSON.stringify(report, null, 2) + "\n", "utf8");

  if (JSON_OUT) {
    process.stdout.write(JSON.stringify(report, null, 2) + "\n");
  } else {
    if (!QUIET) {
      const total = Object.values(parity).reduce((n, e) => n + (e?.length ?? 0), 0);
      console.log(`check-mobile-parity-strict — ${ROLES.length} roles × ${total} parity entries`);
    }
    for (const f of report.findings) {
      console.log(`[${f.severity}] ${f.file}:${f.line}  ${f.message}`);
      if (f.evidence) console.log(`    > ${f.evidence}`);
    }
    const fail = summary.p0 + summary.p1 > 0;
    const verdict = fail ? "FAIL" : "PASS";
    console.log(`${verdict}: total=${summary.total} P0=${summary.p0} P1=${summary.p1} P2=${summary.p2} P3=${summary.p3}`);
  }

  process.exit(summary.p0 + summary.p1 > 0 ? 1 : 0);
}

run();
