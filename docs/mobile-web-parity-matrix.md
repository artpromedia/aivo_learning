# Mobile ↔ Web Parity Matrix (§3)

**Date:** 2026-07-04 · **Branch:** `claude/aivo-mobile-parity-audit-i1qm0a` · **Fix commit:** `9d4f978`

Cross-cutting matrix comparing the web super-app (`apps/web`) and the mobile app
(`apps/mobile`) for the five in-scope personas (learner, parent, caregiver, teacher,
therapist). Admin consoles (platform/district/school) are a **web-only control plane** with a
documented product reason (operational tooling, desktop-density workflows —
`docs/super-app-web-parity-matrix.md`); they appear here once as Web-only.

**How to read the columns.** *Shared API / Shared Types*: ✅ means the mobile screen calls the
identical `api.*` function from web's `lib/api` (one contract). *RBAC*: ✅ means authorization
is enforced server-side by the same BFF/service guards for both clients. *Data Persistence*:
where the data actually lives. *Offline*: mobile behavior under network loss. Finding IDs
refer to the register in
[mobile-web-super-app-parity-audit.md](./mobile-web-super-app-parity-audit.md).

| Feature | Web Super-App | Mobile App | Persona | Shared API | Shared Types | RBAC | Data Persistence | Offline Behavior | i18n | Accessibility | Status | Notes |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Authentication (email/pw, MFA, recovery codes) | ✅ | ✅ | all adults | ✅ `/api/auth/token` | ✅ | ✅ server | identity-svc | ❌ no token refresh — 15-min sessions hard-expire (OFF-02) | ❌ hardcoded EN | 🟡 | Partial | Signup/forgot/reset were no-op stubs — **Fixed 9d4f978** (real identity endpoints). Refresh flow is the remaining blocker. |
| Learner PIN login | ✅ pin-gate | ✅ PinGate | learner | ✅ pin-login BFF | ✅ | ✅ server (lockout, fail-closed offline) | identity-svc | ✅ fails closed, no fail-open | ❌ | 🟡 | Complete | Real verifyLearnerPin w/ rate-limit; 2h TTL still subject to OFF-02. |
| Role switching (multi-role users) | ✅ | ✅ RoleSwitcher | all | ✅ `x-aivo-active-role` | ✅ | ✅ server re-validates vs token | — | ➖ | ❌ | 🟡 | Complete | ADR 0020; header is audit-hint only, never privilege-elevating (RBC verified). |
| Learner tenant selection | ✅ ParentLearnerContext switcher | 🟡 roster→detail works; aggregates pinned to first learner | parent, caregiver | ✅ | ✅ | ✅ | — | ➖ | ❌ | 🟡 | Partial | PAR-06/CGV-06: Progress/Sessions/Calendar/Reports/Notifications/Resources hard-wire learner[0]; multi-child families lose those views for other children. |
| Parent signup | ✅ `/signup` → verify-email | ✅ Signup → verify-email state | parent | ✅ `/api/auth/register` | ✅ | ✅ | identity-svc | 🟡 honest error | ❌ | 🟡 | Fixed | Was a no-op stub (PAR-02); **Fixed 9d4f978**. |
| Parent subscription / payment | ✅ checkout, portal, cancel/reactivate | ❌ none — changePlan only, 404s for Free tenants | parent | ✅ fns exist, uncalled | ✅ | ✅ owner-only | billing-svc/Stripe | ➖ | ❌ | ➖ | Missing | BIL-02/03/04 P0s: no startLearnerCheckout/openBillingPortal/cancel/reactivate on mobile; upgrade dead-ends. |
| 30-day trial | ✅ start/cancel/convert + countdown | ❌ no trial UI; status fetched but not rendered | parent | ✅ | ✅ | ✅ | billing-svc | ➖ | ❌ | ➖ | Missing | BIL-01 (downgraded P2) + BIL-09. |
| Free package tutor entitlement (2 tutors / 60 min-wk) | ✅ enforced + displayed | ✅ enforced server-side; meter now displayed | parent, learner | ✅ getLearnerUsage/Entitlements | ✅ | ✅ | billing-svc ledger | 🟡 honest 503 | ❌ | 🟡 | Complete | Display gap **Fixed 9d4f978** (ParentHome TutorTimeCard). In-lesson quota messaging still missing (TUT-04). |
| Coupon / promo / pilot redemption | ✅ full console + redemption | ❌ none | parent | ✅ fns exist, uncalled | ✅ | ✅ tenant-checked | billing-svc | ➖ | ❌ | ➖ | Missing | BIL-05/RBC-06; contract test only proves fns exist. |
| Learner creation | ✅ | ✅ Onboarding addLearner | parent | ✅ POST /api/parent/learners | ✅ | ✅ guardian-stamped | family-svc | 🟡 honest error | ❌ | 🟡 | Complete | |
| Parent assessment | ✅ | ✅ AssessmentForm | parent | ✅ /api/assessments | ✅ | ✅ | assessment store | 🟡 per-section PATCH | ❌ | 🟡 | Complete | Single shared multi-rater instrument. |
| Caregiver assessment | ✅ | ✅ invite→assessment hand-off | caregiver | ✅ same instrument | ✅ | ✅ keyed by caller role | same | 🟡 | ❌ | 🟡 | Complete | |
| Teacher assessment | ✅ | ✅ same instrument | teacher | ✅ | ✅ | ✅ | same | 🟡 | ❌ | 🟡 | Complete | |
| Therapist assessment | ✅ | ✅ same instrument | therapist | ✅ | ✅ | ✅ | same | 🟡 | ❌ | 🟡 | Complete | |
| Learner baseline assessment | ✅ adaptive, shared client | ✅ Baseline.tsx same client | learner | ✅ /api/baseline | ✅ | ✅ | assessment-svc | ❌ no resume — restart discards answers (OFF-06) | ❌ | 🟡 | Partial | Session id lives only in React state; app-kill loses progress. |
| Learning brain creation / review | ✅ review + consent + change-request | 🟡 review + consent (Fixed); no deny/change-request actions | parent | ✅ | ✅ | ✅ | brain-svc | 🟡 | ❌ | 🟡 | Partial | COPPA consent **Fixed 9d4f978** (PAR-01). LRN-06 remains. |
| Tutor launch (registry + entitled filtering) | ✅ | ✅ Tutors.tsx real listTutorsForLearner | learner | ✅ | ✅ | ✅ | billing/learning | 🟡 | ❌ | 🟡 | Complete | Registry = canonical 14 tutors (Nova…Muse) + homework mode. |
| Adaptive lesson shell | ✅ LessonShellClient — 6-stage shell, 10 step kinds, hints, pause/resume, voice | 🟡 structured beats via legacy useBeatRunner — 4 surfaces, no pause/resume/hints/voice, silent completion failures | learner | 🟡 legacy endpoints, shared but superseded | ✅ | ✅ | learning-svc (legacy tables) | ❌ no resume; progress loss (OFF-01, TUT-03) | ❌ | 🟡 | Partial | TUT-01 (verified P1): not generic chat, but the superseded engine; TUT-02/03/05 P0s ride on it. |
| Homework tutor | ✅ HomeworkIntakeClient → lesson shell homework mode w/ guardrail script | 🟡 photo/text upload → legacy session; no subscription-gate/failed-OCR handling | learner | 🟡 uploadHomework real; lesson-shell intake never called | ✅ | ✅ | tutor-svc + homework-svc | ❌ capture discarded on failed upload | ❌ zero i18n | 🟡 | Partial | HWK-02/03 P1; guardrails live only in the shell mobile doesn't use. |
| IEP / support-plan suite | ✅ Living IEP: wizard, ingestion, goals, accommodations, services, meetings, PWN, signatures, versions | ❌ read-only goal glance — against the *other*, disconnected backend | teacher, therapist, parent, caregiver | ❌ different fn set | 🟡 types exported, unused | ✅ | **two unsynced stores** (family-svc iepGoals vs web-local iep_* schema) | ➖ | ❌ | 🟡 | Broken | IEP-01 P0: web-authored IEPs invisible to mobile (and to web's own parent tab). No documented product reason (IEP-02). |
| Learner progress | ✅ | ✅ real mastery/progress reads | parent, teacher, therapist | ✅ | ✅ | ✅ | learning-svc | 🟡 | ❌ | 🟡 | Complete | |
| Parent dashboard | ✅ | ✅ real reads + at-a-glance + tutor-time meter | parent | ✅ | ✅ | ✅ | multiple svcs | 🟡 honest states | ❌ | 🟡 | Complete | Empty data renders truthful empties, not fake 5XX. |
| Teacher dashboard | ✅ + needs-attention triage + quick actions | 🟡 roster/KPIs real; triage panel dropped | teacher | ✅ | ✅ | ✅ teacher-owns joins | family-svc | 🟡 | ❌ | 🟡 | Partial | TEA-03. |
| Caregiver dashboard | ✅ access-grant scoped | ❌ resolves learners via parent guardianIds roster — permanently empty for real caregivers; no permission gates | caregiver | ❌ wrong fn for access | ✅ | ❌ client renders unguarded | family-svc | ➖ | ❌ | 🟡 | Broken | CGV-01/CGV-03 P0s. |
| Therapist dashboard | ✅ | 🟡 caseload/KPIs real + correctly scoped; no today's-sessions panel | therapist | ✅ | ✅ | ✅ ACCEPTED-relationship | family-svc | 🟡 | ❌ | 🟡 | Partial | Notes/Sessions writes broken — see THX rows in the §2 doc. |
| Learner dashboard (home) | ✅ | ✅ real engagement/lesson-run reads | learner | ✅ | ✅ | ✅ | learning-svc | 🟡 | ❌ | 🟡 | Complete | |
| Team / care-team invitations | ✅ invite/resend/revoke/accept/decline, tokened | 🟡 parent-side invite/resend/revoke real; accept ignores token (claims ALL pending), decline is client-only no-op | parent, teacher, caregiver, therapist | ✅ | ✅ | ✅ server re-validates | family-svc | 🟡 | ❌ | 🟡 | Broken | INV-01 P0, INV-02 P1, INV-04 P1 (pending list is dead code). Teacher→parent invite exists (LearnerDetail Team tab). |
| Messages | ✅ | ✅ real threads/sends, scoped | all adults | ✅ comms-svc | ✅ | ✅ | comms-svc | ❌ failed send silently swallowed (OFF-07) | ❌ deliberately hardcoded EN | 🟡 | Partial | |
| Calendar | ✅ | 🟡 parent/teacher real; therapist tab renders permanent fixture | parent, teacher, caregiver, therapist | ✅/❌ | ✅ | ✅ | family-svc | 🟡 | ❌ | 🟡 | Partial | THX-04/STB-04: therapist Calendar has no web counterpart and fake data. |
| Sessions | ✅ + therapist session-note writes | 🟡 reads real; therapist write path never called; caregiver unreachable | parent, therapist, caregiver | ✅ reads | ✅ | ✅ | family-svc (+web-local notes table) | 🟡 | ❌ | 🟡 | Partial | THX-06, CGV-02. |
| Reports | ✅ view/export | 🟡 lists real; therapist Reports unreachable from nav; no view/export | parent, teacher, therapist, caregiver | ✅ | ✅ | ✅ | reports-svc | 🟡 | ❌ | 🟡 | Partial | THX-03 (nav omission), TEA-05, THX-09. |
| Resources | ✅ | ✅ real recommendations | parent, caregiver | ✅ | ✅ | ✅ | recommendation-svc | 🟡 | ❌ | 🟡 | Complete | |
| Notifications (in-app center) | ✅ read/unread + bell badge | 🟡 real list; no mark-read, no badge | parent, caregiver | ✅ | ✅ | ✅ | comms-svc | 🟡 | ❌ | 🟡 | Partial | NTF-06; caregiver route unreachable (CGV-02). |
| Settings | ✅ | ✅ role-gated (billing/team parent-only holds) | all | ✅ | ✅ | ✅ | — | 🟡 | ❌ | 🟡 | Complete | Zero test protects the role-gating ternary (CGV-08). |
| Privacy (consent/export/delete) | ✅ consent/export; delete admin-gated | 🟡 consent real; export discards the downloaded record; delete false-affordance | parent | ✅ | ✅ | ✅ | data-governance | 🟡 | ❌ | 🟡 | Partial | PAR-04 affects BOTH clients (server requires admin for erase); PAR-10 mobile-only. |
| Accessibility settings | ✅ accessibility-contract + synced prefs backend | ❌ never integrated; Calm sensory tiles are decorative local state | learner | ❌ | ❌ | ➖ | `/api/assessments/accessibility-preferences` | ➖ | ❌ | ❌ | Missing | A11-02 P1. |
| Curriculum assignment | ✅ | ✅ ProvisionLearner: real previewCurriculum + provisionLearner | teacher, parent | ✅ | ✅ | ✅ | curriculum-svc | 🟡 | ❌ | 🟡 | Complete | |
| Usage limits (weekly quota) | ✅ enforced + surfaced in shell | 🟡 enforced server-side; surfaced on ParentHome (Fixed); NOT surfaced in-lesson | parent, learner | ✅ | ✅ | ✅ | billing-svc | 🟡 | ❌ | 🟡 | Partial | TUT-04: quota-exhausted learners see a generic error loop. |
| Entitlement enforcement | ✅ server gates | ✅ same server gates | all | ✅ | ✅ | ✅ | billing-entitlements | ➖ | ➖ | ➖ | Complete | d95c93e honored on every server-side gate; client cannot escalate. |
| RBAC & tenant isolation | ✅ | ✅ same enforcement (Bearer verified by BFF; per-request role check) | all | ✅ | ✅ | ✅ fail-closed, DB-verified relationships | — | ➖ | ➖ | ➖ | Complete | No mobile bypass found. Platform-wide defects: RBC-01 (homework routes 403 caregivers on both clients), RBC-04 (same-tenant read breadth) — backend fixes, not mobile parity gaps. |
| Deep links | ✅ (web routes are the link targets) | 🟡 accept-invite + reset-password only; AASA/assetlinks.json missing so OS association fails | all | ➖ | ➖ | ✅ tokens re-validated | — | ➖ | ➖ | ➖ | Partial | NAT-01 P1: links open the browser, not the app. Android filter narrower than iOS (NAT-03). Other routeParity paths parsed then dropped (STB-03). |
| Push notifications | ➖ web uses email/in-app | 🟡 client registration real (FCM/APNs via comms-svc); fan-out wired for IEP events only; no tap routing; prefs not enforced | all | ✅ | ✅ | ✅ token-scoped | comms-svc | 🟡 no-op w/o creds | ❌ not localized | ➖ | Partial | NTF-01/02/03; ops still needs APNs/FCM creds + EAS build. |
| Localization | ✅ 10 locales, 0 missing keys | 🟡 same catalogs bundled; 47/55 screens hardcoded EN; no in-app switcher | all | ✅ shared catalogs | ✅ | ➖ | — | ➖ | ➖ | ➖ | Partial | I18-01…04; see [mobile-i18n-parity-report.md](./mobile-i18n-parity-report.md). |
| Offline / poor-network handling | ✅ lesson-shell pause/resume (7-day) | ❌ no session resume, no token refresh, no connectivity detection, no cached dashboards; write paths honestly error (no fake success) | all | ➖ | ➖ | ➖ | offlineOutbox/lessonCache exist as dead code | ❌ | ➖ | ➖ | Broken | OFF-01/02 P0s, OFF-03/04/06. |
| Crash / error handling | ✅ Next error boundaries | ❌ no ErrorBoundary, no crash-reporting SDK | all | ➖ | ➖ | ➖ | — | ❌ | ➖ | ➖ | Missing | OFF-05/NAT-04: production crashes are invisible. |
| Admin consoles (platform/district/school) | ✅ | ➖ | admins | ➖ | ➖ | ✅ | — | ➖ | ➖ | ➖ | Web-only with documented reason | Desktop-density operational control plane (documented in super-app-web-parity-matrix.md); mobile invite-acceptance for admin roles strands users (INV-09) and should be blocked or routed to web. |
