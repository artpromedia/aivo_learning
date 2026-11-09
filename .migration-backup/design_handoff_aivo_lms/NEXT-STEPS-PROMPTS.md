# Next-Steps Prompts — AIVO Frontend Rebuild (Steps 4–12 + Final)

Steps 1–3 (Foundations, Auth + role routing, Parent Home) are done. Give Claude Code one prompt
at a time, review its output, then proceed. Same per-screen recipe throughout:
**wire lib/api → match the .dc.html layout → wire interactions → render all states
(NEXT_PUBLIC_MOCK_SCENARIO=empty|error) → key strings to next-intl → diff vs the design.**

---

## Step 4 — Onboarding flow
Implement the full onboarding sequence, one screen per commit, wired end-to-end:
designs/AddLearner.dc.html → ParentAssessment.dc.html → BaselineAssessment.dc.html →
BrainReview.dc.html → CreatePin.dc.html (+ PinGate.dc.html). Routes per README (app/onboarding/*).
Use lib/api: getOrCreateParentAssessment, patchAssessmentSection (autosave per step), getBrainProfile.
The wizard step lives in the URL; assessment progress persists via the mock. BrainReview keeps the
parent controls: remove inferred tag, Add context, Request changes, gated consent → CreatePin →
learner stage. Key strings to onboarding.*. Loading/error on each async step; validation on every
field (FieldError). Verify the flow clicks through in populated + error. Diff each screen. Stop for review.

## Step 5 — LearnerProfile (per-learner deep pages)
Implement designs/LearnerProfile.dc.html at app/parent/learners/[learnerId] with its 7 tabs
(Overview, IEP, Progress, Gradebook, Homework, Brain Clone, Team). Tab = route segment. Wire lib/api:
getLearner, getIEPForLearner, getMasteryMap, getBrainProfile, listLessonRuns, listTeamMembers. Every
tab renders loading/empty/error per STATE-COVERAGE; PermissionDenied if the parent can't access the
learner. Key strings to parent.* / learner.*. Verify each tab in empty + populated. Diff. Stop for review.

## Step 6 — Learner app (tutor surfaces)
Implement designs/LearnerApp.dc.html at app/learner: Stage Select (all 14 tutors via
listTutorsForLearner — expansion tutors render locked when unlocked=false → PermissionDenied copy),
the tutor stage with the per-tutor surface (number_line for Nova, choice/word_match/diagram/emotion
for others — switch on tutor.surface), Calm Space, Rewards, and designs/HomeworkHelper.dc.html. Honor
functioning-level hit targets + motion budget + motion-reduce. Answer feedback: reveal correct/
incorrect, award a star, auto-advance ~1.3s. Key strings to learner.* / tutors.*. Verify locked-tutor
+ empty-entitlement states. Diff against the .dc.html files. Stop for review.

## Step 7 — Remaining Parent pages
Implement the rest of designs/ParentApp.dc.html as routes under app/parent: Reports, Messages,
Calendar, Resources, Privacy, Notifications (recommendations inbox), Settings (all 7 tabs incl.
Account sub-nav + Billing: manage-plan tiers, invoices, cancel-subscription workflow). Wire lib/api:
listReports/requestReport, listConversations/listMessages/sendMessage, listSessions/listCalendarEvents,
listRecommendations/respondToRecommendation, getBilling/listPlans/listInvoices/changePlan/
cancelSubscription/updatePaymentMethod, listNotifications. Messages + Reports + lists show empty/
loading/error. Billing handles the past_due/payment-failed edge (StateKit). Key strings to parent.*.
Verify each page in all three scenarios. Diff. Stop for review.

## Step 8 — Team invite loop
Implement designs/TeamHub.dc.html (app/parent/learners/[id]/team) and designs/AcceptInvite.dc.html
(invite accept route). Wire lib/api: listTeamMembers, sendInvite, remindTeamMember, revokeTeamMember,
getInvite, respondToInvite. AcceptInvite covers all scenarios (parent→teacher/therapist/caregiver,
teacher→parent): role badge, scoped permissions, Accept → role dashboard or account setup, Decline →
notify. Expired/used invite → ErrorState; wrong-account → PermissionDenied. revoke + remove use
ConfirmDialog. Key strings to team.*. Stop for review.

## Step 9 — Teacher / Therapist / Caregiver apps
Implement designs/TeacherApp.dc.html, TherapistApp.dc.html, CaregiverApp.dc.html as their route
groups (app/teacher, app/therapist, app/caregiver). Same shell/recipe as Parent, role-scoped nav.
Teacher: class roster, Develop-IEP builder, Syllabus upload, no billing (district-funded note).
Therapist: caseload with dual provisioning badges, Goals→IEP, Sessions, Notes, billing only for
private clients. Caregiver: parent-derived, scoped to granted access, billing/privacy =
PermissionDenied (parent-only). Reuse lib/api; add typed fns if a screen needs data not yet covered
(flag any new contract types). All states per STATE-COVERAGE. Key strings to teacher.*/therapist.*/
caregiver.*. Stop for review after each app.

## Step 10 — Admin consoles
Implement designs/PlatformAdmin.dc.html, DistrictAdmin.dc.html, SchoolAdmin.dc.html under
apps/web-admin route groups. Wire lib/api: getAdminKpis, listAdminUsers, listDistricts,
provisionPilot, onboardEnterprise, impersonateUser, addSchool, addTeacher. KPI cards (value + delta +
trend sparkline), data tables with View/Manage detail modals + create forms, charts with range
selectors, system health. RBAC roles + "log in as user" impersonation banner. Every table renders
loading/empty/error; destructive + bulk actions use ConfirmDialog; role-gate with PermissionDenied.
Key strings to admin.*. Stop for review after each console.

## Step 11 — Marketing site
Implement designs/MarketingSite.dc.html, MarketingPages.dc.html, FooterPages.dc.html as
apps/marketing. Landing (hero, 14 tutors, features, ecosystem, testimonials, newsletter, CTA), the
sub-pages (How it works, AI Tutors, For Families/Schools/Districts, Special Ed, IEP, Pricing), and
FooterPages (Blog, Help, About, Careers, Contact + legal: Privacy, Terms, Cookie, COPPA, FERPA,
Accessibility, Security, Trust Center). Footer = 4 columns, every link wired. Newsletter + Contact
forms use FieldError validation; 404 uses the StateKit pattern. Key strings to marketing.*. SSG where
possible. Stop for review.

## Step 12 — Mobile super-app (phone + tablet)
Implement designs/MobileApp.dc.html (phone) and MobileAppTablet.dc.html (tablet) in apps/mobile
(React Native / Expo per the existing stack), reusing the SAME lib/api contract + i18n. One role-gated
super-app (learner/parent/teacher/caregiver/therapist) per ADR 0020: phone uses the nav sheet + bottom
tabs, tablet the landscape nav rail + multi-pane. Include the invitation banner→accept flow and the
tutor answer-chips. All states per STATE-COVERAGE. Key strings to the same namespaces. Stop for review.

---

## Final pass (after Step 12)
Full QA sweep across all surfaces: zero dead-ends (every control wired), every data surface has
loading/empty/error/permission, all strings keyed (no hardcoded text), WCAG 2.2 AA (focus rings,
motion-reduce, hit targets), responsive at mobile/tablet/desktop. Confirm lib/contracts/types.ts is
unchanged from the handoff (or list every change for the backend team). Produce a coverage report:
each design screen → implemented? conforms? states? Then freeze the contract for Phase 2.
