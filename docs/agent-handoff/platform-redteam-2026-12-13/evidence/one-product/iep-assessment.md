# Adult review: assessments and the IEP interface (web and mobile, all adult roles)

Head reviewed: `6749aab79` on the integration branch (read only). Measured against D1 (visual system), D11 (branding, adult-confirmed accommodations, evidence integrity) and D14 (admin lane, names off home queues), with the V2 handoff (`design_handoff_aivo_studio_v15/Prototype/adult/`) and the approved samples (`design/samples/2026-12-clean/ADULTS.md`, `parent-progress.html`) as the reference for content rules. Nothing was built or run; every claim below comes from source I read on this head. Where I could not verify something, I say so. Short paths: `evidence/...`, `handoff-devin.md`, `lead-status.md` and `DECISIONS.md` are under `docs/agent-handoff/platform-redteam-2026-12-13/`; `Prototype/...` is under `design_handoff_aivo_studio_v15/`.

## 1. Summary

Aivo has two IEP data planes, chosen per tenant by the `iep_canonical_cutover` flag, and production defaults to the older one (`infra/k8s/web/base/feature-flags-configmap.yaml:191` and `infra/k8s/base/enterprise/feature-flags-configmap.yaml:263` are "false"; only staging is "true", `infra/k8s/web/overlays/staging/kustomization.yaml:107`). On top of those planes sit at least five web IEP interfaces (legacy Living IEP, the canonical handoff screens under `/learners/:id/iep/**`, the W4 staff platform under `/staff/iep/**`, the W5 family workspace under `/family/**`, and the district admin page) plus a mobile app whose IEP read screens are canonical only. So the interface most families and staff will meet in production is the legacy one, and it is the least safe. It tells adults the plan "updates in real time" from the learner's engagement when nothing writes to it except manual team actions (IA-1). It lets a teacher or therapist switch off an accommodation in the plan in force with one tap and no confirmation, amendment or parent step (IA-2). The W4 authoring screen tells staff an accommodation is "Applied in lessons" when no lesson reads that confirmation (IA-3). The legacy parent IEP, including the legal consent statement and signature, is English only, and the consent card shows at most six of the proposed changes, does not say the proposal came from AI, and gives decline less weight than approve (IA-4, IA-5). Behind those, the canonical plane is English only on both platforms, families have no readable copy of the IEP, both create paths can lose work, the evidence vocabulary blurs prompted and independent performance, role gates contradict each other across interfaces, and almost none of this area follows D1: no IEP or assessment file uses the Button, Input, Tabs or Badge primitives, focus rings are ink or violet instead of `#1649AD`, the assessment runner and onboarding show violet primaries, and 664 raw hex values sit in the four IEP component folders with none of them under the raw-colour gate. Much is right and must stay, especially the canonical consent control, the recommendation review, provider minutes, document ingestion and the honesty of the assessment runner and baseline states.

## 2. Inventory

Counts per folder come from a local script over the four IEP component folders (`components/iep` 18 files, 6,616 lines; `components/iep-canonical` 41 files, 13,044 lines; `components/staff-iep` 31 files, 10,061 lines; `components/family-iep` 22 files, 6,193 lines). "States covered" lists only states I saw in the source; "not verified" means I did not find or did not check the state.

| Route / screen | Role | Purpose | Theme / tokens | Primitives or ad hoc | States covered | i18n | Mobile equivalent |
|---|---|---|---|---|---|---|---|
| `/learners/[id]/iep` on a legacy tenant: `LivingIEP` (`app/(iep-workspace)/learners/[learnerId]/iep/page.tsx:46`) | teacher, therapist, school console roles edit; parent read only (`readOnly={role === "parent"}`, :46) | Staff IEP overview: banner, present levels, goals, accommodations, proposals, team review, versions | `.theme-workspace` from the shell, but warm page `bg-[#FAF8F4]` (LivingIEP.tsx:150) and slate, emerald and raw hex throughout | Ad hoc (Toast only) | Loaded, read only, optimistic toggle with error rollback (:712-728); loading and empty not verified | Mixed: `t("iep")` plus English literals (:38, :160) | `IepLivingCanonical` (canonical only, IA-10) |
| `/learners/[id]/iep` on a cut-over tenant: `LearnerOverviewCanonical` (page.tsx:39); parent redirected to `/family` (:38) | Staff | Canonical overview | `.theme-workspace`; inline hex from `iep-canonical/tokens.ts` | Ad hoc | Not verified | English only | `IepLivingCanonical` |
| `/learners/[id]/iep/create`: `IepCreateWizard` | Staff | Create an IEP draft (legacy write, no cutover check) | `.theme-workspace` | Ad hoc | Steps, one generic error (:89, :99); no autosave | Partial, with literals (:35, :36, :252) | `IepCreate` |
| `/teacher/iep` (inline wizard, per-row create and import, :30, :69, :75) | teacher | Caseload list and create | Arbitrary selector overrides to force ink (`teacher/iep/page.tsx:22`) | Ad hoc | Not verified | Partial | `TeacherIep` |
| `/learners/[id]/iep/evidence` | Staff; parent denied | Evidence view | Canonical tokens | Ad hoc | Parent denial in hard-coded English (`evidence/page.tsx:27-29`) | Denial English | None found |
| `/learners/[id]/iep/notices/[id]`: `PwnBuilder` | Staff | Prior written notice | Canonical tokens | Ad hoc | Not verified | English only | None found |
| `/learners/[id]/iep/meetings/[id]` and `/staff/iep/[id]/meetings/[meetingId]`: `MeetingCenter` | Staff | Meeting scheduling and record | Canonical tokens | Ad hoc | Not verified | English only | None found |
| `/learners/[id]/iep/recommendations/[id]`: `RecommendationReview` | Staff | Review an AI or team recommendation as a typed diff | Canonical tokens | Ad hoc | Stale base, required chain (RecommendationReview.tsx:1-26) | English only | None found |
| `/learners/[id]/iep/agent`, `/agent/drafts`: `AgentWorkspace`, `AgentDraftView` | Staff | IEP agent questions and drafts | Canonical tokens | Ad hoc | Citation caveat (AgentResponseCard.tsx:39-40) | English only | None found |
| `/learners/[id]/iep/goals/[goalId]` and `/plan`: `GoalProgressDetail`, `GoalMeasurementPlanBuilder` | Staff | Goal evidence log and measurement plan | Canonical tokens, text-xs table | Ad hoc, hand-rolled tabs (:483) | Add form, table; empty not verified | English only | None found |
| `/learners/[id]/iep/readiness` and `/staff/iep/[id]/readiness` (`readiness/page.tsx:13`): legacy `IepReadiness` | Staff; parent read only | Readiness and generation | Legacy | Ad hoc | Whole region `aria-live` (IepReadiness:122) | Partial | None found |
| `/learners/[id]/iep/ingestion`: `IepIngestionFlow` | Staff; parent with `finalizeVia="privateFamily"` (:25) | Import an existing IEP document, per-item accept, edit, reject | Mixed, `border-primary/30` (:359, :518) | Ad hoc | Confidence chips, nothing auto-finalizes | Partial | `IepImport` |
| `/staff/iep/new`: `StaffIepChooser` | teacher, therapist, case_manager, counselor (`staff/layout.tsx:20`) | Start or pick an IEP | StaffPage kit | Ad hoc kit | Not verified | `t()` | None |
| `/staff/iep/[learnerId]`: `IepCaseWorkspace` (five tabs) | Same four staff roles | W4 case workspace | StaffPage kit, `outline-action` focus (StaffPage.tsx:15-34) | Ad hoc kit | Not-enabled state (only state in the baseline snapshot) | Mixed: `t()` plus English canonical tokens | None |
| `/staff/iep/[id]/edit`: `StaffIepAuthoring` | Same | Per-row authoring of present levels and goals; other sections read only (:1-38) | StaffPage kit | Ad hoc kit | Dirty state and save chip per row | Mixed | None |
| `/staff/iep/[id]/consent`, `/signatures`, `/activate`, `/versions/compare`, `/import/[reviewId]` | Same | Consent tracking, signatures, activation readiness, version compare, import review | StaffPage kit | Ad hoc kit | Not verified individually | Mixed | None |
| `/iep/recommendations`, `/iep/tasks`, `/iep/family-requests` | Staff; parent read only on recommendations | Inbox, task centre, family request queue | Legacy | Ad hoc | Task centre whole region `aria-live` (:67) | Partial | None |
| `/staff/teacher` implementation views (`TeacherLearnerImplementation`, `TeacherImplementationInbox`) | teacher | Carry out IEP supports | Violet `bg-primary` primaries and `ring-primary` focus (:186, :249, :672, :845, :936; inbox :215, :322) | Ad hoc | Not verified | `t()` | None |
| `/parent/learners/[id]/iep`: `ParentIepReview` (legacy plane, :16) | parent | Read plan, give or decline consent, sign, send private family draft | `ParentShell` with `.theme-workspace` | Ad hoc, 44 px buttons | Lifecycle states (:100-186), consent, decline, defer | English except 10 `t()` calls in `iep.familyNoticeReceipt` | `ParentIepReviewCanonical` (canonical only) |
| `/family/[learnerId]/iep`: `FamilyIepWorkspace` (canonical plane; redirects to `/parent` when not cut over, page.tsx:23) | parent | Canonical family IEP, decisions, signature, records download | No layout in `app/family`: no shell, logo, nav or locale switcher; `FamilyChrome` warm cards, 49 raw hex in folder | Ad hoc | Denial in hard-coded English (page.tsx:15-17); raw error codes (IA-25) | `t()` in every tsx, but reuses English `PrivateFamilyDraftSection` (FamilyIepWorkspace.tsx:8, :29) | `ParentIepReviewCanonical` |
| `/caregiver/goals`: `CaregiverIepAdvisory` | caregiver | Observations, read and acknowledge the plan | Legacy | Ad hoc | Acknowledge, observation composer | English only (:31-33) | A mobile `CaregiverIepAdvisory` screen exists (`apps/mobile/src/screens/CaregiverIepAdvisory.tsx`); not reviewed |
| `/therapist/iep-input/[requestId]`: `IepInputRequestClient` | therapist | Answer a case manager's input request | CarePage kit | Kit | Not verified | `d1Routes.iepInput` | Not verified |
| `/admin/district/iep` | district admin | District IEP oversight | `AdminDataGrid` | D14 lane | Out of scope here (D14) | Not reviewed | None (D14 choice 5) |
| `/assessment/[learnerId]`: `RoleAssessmentRunner` | Invited assessors (`ASSESSOR_ROLES`, page.tsx:9) | Teacher, therapist or caregiver observation instrument | No shell; `data-workspace-theme="warm"` on a div (:238, :245, :257, :382) has no effect, so `bg-action` is violet; focus ring violet (FlowSurface.module.css:2, :14-18) | Ad hoc plus FlowSurface | Loading, "Not yet observed", support level, autosave per section, attest and submit (:1-16) | `t()`, English fallback name "your learner" (page.tsx:31) | `Assessment` with the shared parent instrument (IA-23) |
| `/profile-review/[learnerId]`: `ProfileReviewClient`; parents and teachers routed to `DiscoveryReview` | Reviewers incl. `platform_admin` (:49) | Approve the learner profile revision | Own hex badge palette (:40-46); no shell or logo | Ad hoc | Whole-revision approve | English labels (:40-46; page.tsx:26, :32) | Not verified |
| `/onboarding/*` (intake, baseline, results) | parent only | Intake questionnaire and adaptive baseline | No shell; 45 and 33 `*-primary` uses in `app/onboarding` and `components/onboarding` | Button primitive in 2 files only | Provisional, deferred, observation results; partner mode | Mostly `t()`, English fallback "With a helper" (AdaptiveBaselineRunner.tsx:201) | `Onboarding`, `Baseline` (Baseline.tsx:361-408 matches web) |
| Mobile: `iep-review`, `iep-living`, `TeacherIep`, `IepCreate`, `IepImport` (App.tsx:539, :549, :556, :557, :558) | parent, teacher | IEP read, create, import | Native theme; almost no hex (IepCreate 1, ParentIepFamilyActions 2) | Mobile foundation | Local draft, offline caching, canonical not-enabled state (CanonicalIepRoute.tsx:212) | `t()` throughout, but canonical labels English (`lib/iepCanonicalTokens.ts:10-18`) | (is the mobile surface) |

## 3. Findings

Severity: P0 harm, legal risk or blocked; P1 broken or clearly inconsistent; P2 polish. Lanes: Codex (visual layer and design), Devin (services, contracts, data), Antigravity (mobile, input, behaviour, keyboard, touch, assistive tech), lead (flags, manifests, CI, release).

### IA-1 · The legacy IEP says it updates itself in real time. It does not. (P0)

- **What is wrong.** The banner on the production-default IEP shows a "Live" pill and says "Aivo updates present levels and goal progress in real time from {name}'s engagement. The team reviews and agrees", then shows "Last auto-update" with a source. The only writer of that marker is `bumpProfile`, called from manual team actions ("goal added by team", "accommodation toggled by team" and so on). The special-education review confirms lesson results never reach IEP goals (SE-03), and DV2-1 is still open. Adults are told progress data is current and automatic when it is neither, and a team may rely on it in a meeting.
- **Evidence.** `apps/web/src/components/iep/LivingIEP.tsx:236-248`; `apps/web/messages/en.json:26800`; `apps/web/src/server/services/iep/service.ts:195-196` and its callers at :227, :246, :260, :277, :293, :307, :337, :389; `docs/agent-handoff/platform-redteam-2026-12-13/evidence/special-ed.md:83` (SE-03); `handoff-devin.md:80-86` (DV2-1).
- **Who it affects.** Parents (read only view), teachers, therapists, school staff on every legacy tenant, which is production by default.
- **Fix direction.** Remove the "Live" pill and the real-time claim now. Relabel the marker as "Last change by the team" with the actor and time. Bring back any automatic wording only when DV2-1 writes lesson evidence to goals, and then name the evidence source and date on each figure.
- **Lane.** Codex (copy and banner), Devin (truth of the marker and DV2-1).

### IA-2 · One tap switches off an accommodation in the plan in force (P0)

- **What is wrong.** On the legacy IEP every accommodation has a 24 by 42 px switch. Tapping it optimistically turns the accommodation off and calls `toggleAccommodation`, which updates the in-force row directly and writes a revision and an audit line. There is no confirmation, no reason, no amendment, no prior written notice and no parent step. Under D11 adults confirm accommodations with the learner and the plan, and a required accommodation is never removed casually. The target is also below 44 px. On cut-over tenants this write returns 410 (`service.ts:252`), so the risk is on the production default.
- **Evidence.** `apps/web/src/components/iep/LivingIEP.tsx:712-745` (switch `h-6 w-[42px]`, optimistic at :722); `apps/web/src/server/services/iep/service.ts:250-264`; DECISIONS.md D11 item 3 (line 114).
- **Who it affects.** Learners who lose a support without their family knowing; parents; teachers and therapists who can trigger it by accident.
- **Fix direction.** Replace the switch with a "Propose a change" action that opens an amendment draft (reason, effective date, who must agree, whether notice is required). Never remove an accommodation from the plan in force in one step. Until then, at least require a confirm dialog with a reason and hide the control from therapists.
- **Lane.** Devin (amendment path), Antigravity (control, target size, confirm behaviour), Codex (pattern).

### IA-3 · "Applied in lessons" is shown when nothing applies it (P0)

- **What is wrong.** When a case manager confirms an accommodation mapping in W4 authoring, the screen shows a green "✓ Applied in lessons: {support}" badge. No reader of `sped_accommodation_confirmations` exists outside iep-svc (I searched the repo and found only the iep-svc route and index, the api client, the db inventory and the schema). Lessons read required accommodations from the approved profile revision. DV2-2 (accommodation changes reach lessons) is open and SE-05 is a P0. Staff are told a legal support is in effect when it may not be.
- **Evidence.** `apps/web/src/components/staff-iep/author/StaffIepDraftSections.tsx:212-219`; `apps/web/messages/en.json:27763`; `packages/db/src/governed-profile.ts:313-325`; `evidence/special-ed.md:85` (SE-05); `handoff-devin.md:80-86` (DV2-2).
- **Who it affects.** Case managers and teachers who stop checking; learners who do not get the support.
- **Fix direction.** Rename the badge to what is true today ("Confirmed by {name}, {date}. Not yet in lessons"). Show "Applied in lessons" only when a lesson-side read confirms the support for this learner, which needs DV2-2.
- **Lane.** Devin (DV2-2 and a readback), Codex (badge copy and state).

### IA-4 · The legacy parent IEP, consent and signature are English only (P0, legal)

- **What is wrong.** `ParentIepReview` (2,276 lines) has 10 `t()` calls, all in `iep.familyNoticeReceipt`. Everything else is English: lifecycle labels, both page headings, "Larger text", plan headings, the legal consent statement ("Consent is your legal permission for the services in this version ... Declining keeps {firstName}'s current services in place while the team follows up"), "I consent", "Your decision for version" followed by the first eight characters of a version id, and the jargon "canonical signature page". A parent who reads another language is asked to give legal consent in a language they may not read. The header comment still names Manrope and DM Sans.
- **Evidence.** `apps/web/src/components/iep/parent/ParentIepReview.tsx:9`, :100-186, :347, :359, :478, :498, :1611, :1636-1640, :1656, :1692, :2158.
- **Who it affects.** Parents and decision holders on every legacy tenant whose language is not English.
- **Fix direction.** Move every string to messages, starting with the consent, decline and signature copy, and have the legal text reviewed and translated (see open questions). Replace the version id slice with the version date and name; replace "canonical signature page" with "the signature page".
- **Lane.** Codex (copy and layout), Antigravity (assistive tech checks on the consent flow), lead (gate that blocks untranslated consent copy).

### IA-5 · Parent consent: only six changes shown, AI origin not stated, decline weaker than approve (P0)

- **What is wrong.** The consent card lists "What would change" with `changes.slice(0, 6)` and no "and N more", so a parent can consent to changes they never saw. The eyebrow reads "✦ Proposed update" followed by "your consent decides"; it does not say AI, the icon is `aria-hidden`, and later drafts are tagged "✦ Aivo draft". V2 requires every AI proposal to be labelled, with evidence and a named decision maker, and agreement and refusal to have equal prominence. Here Approve is a filled ink button, "Ask the team first" a neutral outline and Decline a rose outline.
- **Evidence.** `ParentIepReview.tsx:1940-1944`, :1951-1962 (slice), :1967-1974 (Approve `bg-action`), :1975-1980 (defer), :1982-1990 (Decline `border-rose-300`), :2158; V2 `Prototype/adult/app.js:72`, :90, :92.
- **Who it affects.** Parents and decision holders.
- **Fix direction.** Show every change, grouped, with a count. Label the source ("AI proposal, reviewed by {name}") in visible text, not only an icon. Give Approve, Ask the team and Decline the same size and weight, as the canonical `ConsentControl` already does.
- **Lane.** Codex (pattern), Devin (proposal source and reviewer in the payload).

### IA-6 · The canonical IEP plane is English only on web and mobile (P1)

- **What is wrong.** Every label, state and pill in the canonical plane comes from `iep-canonical/tokens.ts` in English. 22 tsx files in `iep-canonical` (41 files in all) have no i18n hook, including `GoalProgressDetail`, `PwnBuilder` and `RecommendationReview`. The mobile token file says in a comment that the plane is English only on both platforms. W4 tabs call `t()` but import English canonical chips and labels (`LifecycleStateChip`, `VersionBanner`, `TEAM_ROLE_LABELS`, `MEETING_TYPE_LABELS`, `NOTICE_TYPE_LABELS`, `GoalProgressStatusCard`), so one screen mixes languages. W5 family is translated except the reused `PrivateFamilyDraftSection`.
- **Evidence.** `apps/web/src/components/iep-canonical/tokens.ts:1-140`; `apps/mobile/src/lib/iepCanonicalTokens.ts:10-18`; `apps/web/src/components/family-iep/FamilyIepWorkspace.tsx:8`, :29.
- **Who it affects.** Every non-English adult on cut-over tenants, which is staging now and production after cutover.
- **Fix direction.** Move the canonical token labels into messages as one shared namespace used by web and mobile. Block cutover for a tenant until the family-facing canonical strings are translated.
- **Lane.** Codex (web), Antigravity (mobile), lead (cutover checklist).

### IA-7 · Families cannot get a readable copy of the IEP (P1, legal question)

- **What is wrong.** On the canonical plane, accessible PDF export is explicitly out of scope, and the family download is a JSON file named with the learner id ("Download your records"). On the legacy plane the button reads "Export IEP (PDF)" but downloads an `.html` file with `lang="en"`, English headings, inline hex, no logo, a typed "Generated ... by AIVO" line (D11 forbids typed branding) and the learner's name in the filename.
- **Evidence.** `services/iep-svc/src/routes/exports.ts:21`; `apps/web/src/components/family-iep/home/parentPackageDownload.ts:1-9`, :88; `apps/web/messages/en.json:26787`; `apps/web/src/server/services/iep/service.ts:581-625`; DECISIONS.md D11 item 2 (lines 103-109).
- **Who it affects.** Parents, who need a copy they can read, print and bring to a meeting; staff who send it.
- **Fix direction.** One accessible printable IEP view (HTML print stylesheet first, tagged PDF later) in the family's language, with the official logo PNG, version date and status, and a filename without the name. Label the JSON as a data export, not "your records".
- **Lane.** Devin (export service), Codex (print layout), lead (legal review item).

### IA-8 · Legacy web create breaks on cut-over tenants and can lose a whole draft (P1)

- **What is wrong.** `/learners/:id/iep/create` has no cutover check, and the server rejects legacy creates with 410 after cutover (`service.ts:449`), which the wizard shows as a generic "couldn't create" error. The draft lives only in React state: no autosave, no unsaved-changes guard (I found no `beforeunload` in any IEP or assessment folder). Save draft requires eligibility (:76-81), which is free text (:350-356). Defaults are stale: school year "2025-2026" (:35) and "May 2027" (:252) on 2026-12-14. Row editors use the placeholder as the only visible label, the stepper has no `aria-current` (:114), and the error paragraph has no `role="alert"` and is tied to no field (:136). The review step shows only counts (:370-383).
- **Evidence.** `apps/web/src/components/iep/IepCreateWizard.tsx` lines above; `apps/web/src/server/services/iep/service.ts:449`.
- **Who it affects.** Case managers and teachers writing an IEP, often in a long sitting.
- **Fix direction.** Route create by tenant plane (send cut-over tenants to `/staff/iep/new`). Autosave the draft, guard navigation, derive the school year from today, use visible labels, mark the current step, announce and place errors at the field, and show the full content on review.
- **Lane.** Devin (routing by plane), Antigravity (form behaviour, keyboard, announcements), Codex (layout).

### IA-9 · Mobile create clears entries it did not save, then the legacy path dead-ends (P1)

- **What is wrong.** Mobile saves the wizard to the canonical record first. On success it calls `clearLocalDraft()` and then tells the user that some fields were "not saved from this screen" (services, team, eligibility, dates, modifications, goal measures, per `lib/iepCanonicalAuthoring.ts:45`). Those entries are gone from the device. On a legacy tenant the fallback creates the draft and opens `iep-living`, which is the canonical-only screen, so the teacher lands on "Canonical IEP records are not enabled".
- **Evidence.** `apps/mobile/src/screens/IepCreate.tsx:146-172` (clear at :155, legacy redirect at :171); `apps/mobile/src/lib/iepCanonicalAuthoring.ts:45`; `evidence/mobile-e2e.md:76-77`.
- **Who it affects.** Teachers and case managers on mobile.
- **Fix direction.** Keep the unsaved fields on the device until they are saved elsewhere, and offer to copy or send them. After a legacy create, open a legacy-capable view or the web workspace link, never the canonical-only screen.
- **Lane.** Antigravity.

### IA-10 · Mobile IEP views dead-end on production-default tenants (P1)

- **What is wrong.** Every mobile IEP read screen is canonical only. On a legacy tenant (production default) parents and teachers see "Canonical IEP records are not enabled for this organization.", which is jargon and offers no next step. A family that uses only the phone cannot see the IEP at all.
- **Evidence.** `apps/mobile/App.tsx:539`, :549, :556; `apps/mobile/src/components/mobile-foundation/CanonicalIepRoute.tsx:212`; `apps/mobile/src/messages/en.json:489`; `apps/mobile/src/screens/TeacherIep.tsx:15-16`.
- **Who it affects.** Parents and teachers on mobile in every legacy tenant.
- **Fix direction.** Either a read-only legacy view on mobile or a plain message with a working link to the web IEP ("Your school's plan is available on the web for now. Open it"). Treat this as blocked for mobile-only families if the owner keeps production on legacy.
- **Lane.** Antigravity (screen), Devin (legacy read endpoint if chosen), Codex (copy).

### IA-11 · Evidence blurs "did it alone", "with a prompt" and "shown how" (P1, clinical review)

- **What is wrong.** V2 and D12 keep three support levels separate (did it alone, with a prompt, shown how). The code has at least three vocabularies: canonical observations allow only `independent` or `supported` with free-text detail; the role assessment uses "On their own", reminders, steps, physical; the parent intake has the option "Independent with prompts", which merges two levels into one answer. The goal evidence form defaults the channel to "independent" and the observation time to now; the table hides observer and support detail and shows raw enum values and ISO dates. A staff member who does not change the default records prompted work as independent, which inflates progress used for IEP decisions. D11 item 5 asks that guided, supported and independent evidence stay distinct.
- **Evidence.** `packages/iep-contracts/src/vocabulary.ts:292`; `packages/iep-contracts/src/domain-core.ts:193-220`; `apps/web/src/components/iep-canonical/GoalProgressDetail.tsx:265`, :336, :533-541, :704-752; `apps/web/messages/en.json:2237`; `apps/web/src/lib/assessment/instrument.ts:53`; `design/samples/2026-12-clean/ADULTS.md` (three support fills); DECISIONS.md D12 item 5 (line 142), D11 item 5 (line 116).
- **Who it affects.** Teachers, therapists and caregivers recording evidence; parents and teams reading progress.
- **Fix direction.** One support-level vocabulary across observations, role assessment and intake (did it alone, with a prompt, shown how, not yet observed), no default selection, required observer and date, and support level shown in every evidence row with fill and pattern, not colour alone. Split "Independent with prompts".
- **Lane.** Devin (contract vocabulary), Codex (display), Antigravity (form defaults and input).

### IA-12 · AI content looks like the "Active" plan state, and its origin is dropped on save (P1)

- **What is wrong.** On web the AI pills (`ai_summary`, `ai_proposal`) use the same forest green pair as active, current active, generating, team review, approval pending and amendment review, so an AI proposal reads as plan status. Mobile uses violet for the same pills, so the platforms disagree. When an AI-suggested measurement plan is saved, iep-svc records `source: "human_entry"` unconditionally; the screen says so honestly, but the record no longer shows the plan began as an AI suggestion.
- **Evidence.** `apps/web/src/components/iep-canonical/tokens.ts:28-29` versus :39, :59, :62, :64, :67, :69; `apps/mobile/src/lib/iepCanonicalTokens.ts:34-35`; `apps/web/src/components/iep-canonical/GoalMeasurementPlanBuilder.tsx:14-20`.
- **Who it affects.** All adults reading canonical screens; auditors and teams reconstructing how a plan was made.
- **Fix direction.** One AI marker across platforms that no status uses (D1 allows violet in one place per screen; an outlined "AI proposal" label with icon and text would also work). Keep the human acceptance but add an origin field (`suggested_by_ai`, recommendation id) to the record.
- **Lane.** Codex (marker), Devin (origin field), Antigravity (mobile).

### IA-13 · Concurrent edits to IEP sections overwrite each other silently (P1)

- **What is wrong.** Legacy present-level edits send no version. W4 authoring PATCHes present levels and goals with no version, and the iep-svc section PATCH has no concurrency check, so the last write wins. Two team members editing before a meeting can lose each other's text with no warning. The canonical recommendation flow already handles a stale base, so the pattern exists.
- **Evidence.** `apps/web/src/components/iep/LivingIEP.tsx:298`; `apps/web/src/lib/api/index.ts:6371-6372`; `apps/web/src/components/staff-iep/decide/canonicalWire.ts:300-305`, :357-362; `services/iep-svc/src/routes/version-sections.ts:168`.
- **Who it affects.** Case managers, teachers and therapists co-authoring.
- **Fix direction.** Send the section version, return 409 on mismatch, and show "Changed by {name} at {time}" with a compare and keep-mine choice.
- **Lane.** Devin (contract), Antigravity (conflict behaviour), Codex (conflict pattern).

### IA-14 · Role gates contradict each other across the IEP interfaces (P1)

- **What is wrong.** `(iep-workspace)` admits teacher, therapist, parent and the school console roles; `/staff` admits teacher, therapist, case_manager and counselor. So a case manager or counselor can open `/staff/iep/:id` but is denied on every `/learners/:id/iep/**` drill-down (goals, notices, meetings, recommendations), while school admins and SPED leads reach `/learners/**` but not `/staff/iep/**`. Parents can reach notices, meetings, recommendations, agent, goals and plan pages with no UI denial; only evidence denies them in the UI. I did not verify whether each of those services denies a parent server side.
- **Evidence.** `apps/web/src/lib/iep/workspaceAccess.ts:22`; `apps/web/src/app/(staff)/layout.tsx:11-18`; `apps/web/src/app/(staff)/staff/layout.tsx:20`; `apps/web/src/app/(iep-workspace)/learners/[learnerId]/iep/evidence/page.tsx:27-29`.
- **Who it affects.** Case managers (the role V2 says owns the plan), counselors, SPED leads, parents.
- **Fix direction.** One role and capability table for every IEP route, generated from the V2 permissions matrix, with a translated denial that says who can help. Confirm server-side parent denials for each drill-down.
- **Lane.** lead (route manifest and access table), Devin (server checks).

### IA-15 · Caregiver and therapist powers differ from V2 (P1)

- **What is wrong.** V2 says caregivers see the IEP and its versions "Never"; the caregiver page says "You can share observations, read the plan, and acknowledge it", in English, and the acknowledge card has no link to the plan it asks them to acknowledge. V2 gives the therapist "Propose a support change" and leaves plan changes to the case manager; on the legacy IEP therapists get the full edit controls, including IA-2, and no "propose a change" action exists anywhere (searched).
- **Evidence.** `Prototype/adult/permissions.csv:55`; `apps/web/src/components/iep/caregiver/CaregiverIepAdvisory.tsx:31-33`; `apps/web/src/components/iep/caregiver/AcknowledgeCard.tsx:48`; `design_handoff_aivo_studio_v15/Prototype/circle/therapist.js` (propose); `apps/web/src/app/(iep-workspace)/learners/[learnerId]/iep/page.tsx:46` (readOnly only for parent).
- **Who it affects.** Caregivers, therapists, families whose plan a caregiver can read.
- **Fix direction.** Owner to confirm the caregiver rule (open question); then either remove plan reading for caregivers or record it as an approved exception. Give therapists a "Propose a support change" that creates a proposal for the case manager.
- **Lane.** lead (permission decision), Devin (proposal endpoint), Codex (screens).

### IA-16 · The same job has two or three different screens (P1)

- **What is wrong.** The staff overview exists three times (`LivingIEP`, `LearnerOverviewCanonical`, `IepCaseWorkspace`, which "coexists" with `/learners/:id/iep`). Readiness exists twice, and the W4 route renders the legacy `IepReadiness`, whose waive and revoke are refused after cutover (`server/services/iep/readiness.ts:549`, :598), so W4 shows controls that fail on the plane W4 serves. Create has three entries. Parents meet three shells: `ParentShell`, nothing on `/family`, and `RoleAppShell` on `/learners/**`.
- **Evidence.** `apps/web/src/app/(staff)/staff/iep/[learnerId]/readiness/page.tsx:13`; `apps/web/src/server/services/iep/readiness.ts:549`, :598; inventory rows above.
- **Who it affects.** All staff and parents; support and training.
- **Fix direction.** One IEP surface per role per plane, chosen by the cutover flag at the route, with the other routes redirecting. W4 readiness renders the canonical activation readiness.
- **Lane.** lead (routing and flag), Codex (single surface), Devin (canonical readiness).

### IA-17 · Assessment, onboarding and teacher views use violet primaries and focus against D1 (P1)

- **What is wrong.** D1 makes adult primary actions ink, with violet for brand moments and at most one other place. `RoleAssessmentRunner` sets `data-workspace-theme="warm"` on a div, which has no effect because the theme selectors are scoped to `:root`, and the route has no `.theme-workspace`, so every `bg-action` button, selection and progress bar is violet (:301, :333, :361, :396, :511, :586, :739-807; plus `bg-[#C9BEE8]` at :569). `FlowSurface` sets the focus ring to `--action-bg`, so focus is violet too. Onboarding uses `*-primary` 78 times. `/teacher/iep` forces ink with arbitrary selector overrides on child classes, and W4 implementation views use violet `bg-primary` next to the ink staff kit.
- **Evidence.** `apps/web/src/components/assessment/RoleAssessmentRunner.tsx:238` and lines above; `apps/web/src/components/assessment/FlowSurface.module.css:2`, :14-18; `apps/web/src/app/teacher/iep/page.tsx:22`; `TeacherLearnerImplementation.tsx:186`, :249, :672, :845, :936; `TeacherImplementationInbox.tsx:215`, :322; `packages/design-tokens/src/generated/tokens.css:97`, :1761-1765 (violet fallback outside `.theme-workspace`).
- **Who it affects.** Invited teachers, therapists and caregivers; parents in onboarding; teachers.
- **Fix direction.** Wrap adult flows in `.theme-workspace` (or a provider), drop the div attribute, point FlowSurface focus at `--focus-ring-color`, replace `*-primary` with `action` tokens, and delete the selector overrides once the wizard uses tokens.
- **Lane.** Codex.

### IA-18 · Focus rings are ink, violet or too faint instead of `#1649AD` (P1)

- **What is wrong.** D1 sets focus to `#1649AD`, and the primitives use a 3 px outline in that colour. The IEP folders use `outline-action` (ink) 182 times and `ring-primary` (violet) 18 times; the staff kit's `STAFF_FOCUS` is `outline-action`; `ring-violet-300` (#C4B5FD, about 1.8:1 on white, below the 3:1 non-text minimum) appears 6 times, including the canonical consent control.
- **Evidence.** `apps/web/src/components/primitives/Primitives.module.css:39-41`, :176-178; `apps/web/src/components/staff-iep/ui/StaffPage.tsx:15-34`; `apps/web/src/components/iep-canonical/ConsentControl.tsx:48-50`; counts in section 2.
- **Who it affects.** Keyboard and switch users among all adult roles.
- **Fix direction.** One focus utility bound to `--focus-ring-color`, used by the kits; remove `ring-violet-300` and `ring-primary` for focus.
- **Lane.** Codex, with Antigravity verifying keyboard paths.

### IA-19 · `/family`, `/assessment`, `/profile-review` and onboarding have no shell, logo or language switch (P1)

- **What is wrong.** There is no layout in `app/family`, so the canonical family IEP has no header, no official logo, no navigation and no locale switcher. The locale switcher exists only in `components/shell/Topbar.tsx` and `AppShell.tsx`. `/assessment` and `/profile-review` have no layout either; the assessment runner draws `AivoLogo` itself (:387). A parent who opens a consent link cannot change language on the page where they decide.
- **Evidence.** `apps/web/src/app/family/` (no layout file); `apps/web/src/components/shell/Topbar.tsx`; `apps/web/src/app/assessment/[learnerId]/page.tsx`; `apps/web/src/app/profile-review/[learnerId]/page.tsx`; `RoleAssessmentRunner.tsx:387`; DECISIONS.md D11 item 2.
- **Who it affects.** Parents, invited assessors, reviewers.
- **Fix direction.** A minimal adult flow shell: official logo PNG with alt text, page title, language switch, help and exit, used by these four route groups.
- **Lane.** Codex (shell), lead (layout files and route manifest).

### IA-20 · No primitives, hundreds of raw colours, and none of it under the colour gate (P1)

- **What is wrong.** No file in the four IEP folders imports the Button, Input, Tabs or Badge primitive (only Toast, Modal and Card are used). Raw hex counts are 236 (`components/iep`), 348 (`iep-canonical`, 119 in `tokens.ts`), 31 (`staff-iep`) and 49 (`family-iep`); assessment and onboarding add more (`components/prelearner` 106, `app/onboarding` 27, `components/discovery` 29, `app/profile-review` 15). The raw-colour gate's adopted list contains no IEP or assessment file, so these can grow. The legacy page keeps the warm cream look (`bg-[#FAF8F4]`, LivingIEP.tsx:150).
- **Evidence.** `packages/design-tokens/scripts/check-raw-colours.mjs:10-60`; `apps/web/src/components/iep-canonical/tokens.ts:1-140`; `apps/web/src/components/iep-canonical/Pill.tsx:16-33`.
- **Who it affects.** Every adult (inconsistent look) and every agent maintaining these screens.
- **Fix direction.** Map canonical tokens to design-token CSS variables, move the kits onto the primitives, and add each folder to the gate as it is converted (ratchet, never weaken).
- **Lane.** Codex (conversion), lead (gate list).

### IA-21 · Small text, small targets and low contrast on decision screens (P1)

- **What is wrong.** D1 sets adult body text at 16 px and targets at 44 px. The four IEP folders use `text-xs` 1,265 times, including the legal signature text on the legacy IEP (LivingIEP.tsx:904), canonical pills and the evidence table. 41 elements set a minimum height below 44 px; the staff kit's quiet button is 36 px; canonical revoke buttons are `px-3 py-1.5 text-xs`; the accommodation switch is 24 px tall (IA-2). `text-[#94A3B8]` on white (LivingIEP.tsx:942) is about 2.6:1. A small ghost button has no focus style (:987).
- **Evidence.** Lines above; `StaffPage.tsx:15-34`; `ConsentControl.tsx` (revoke).
- **Who it affects.** Parents and staff with low vision, motor differences or on touch screens.
- **Fix direction.** 16 px minimum for body and legal text, 14 px only for secondary metadata, 44 px minimum for every control, contrast at least 4.5:1 for text.
- **Lane.** Codex, Antigravity (touch targets).

### IA-22 · Nested main landmarks, hand-made tabs and over-broad live regions (P1)

- **What is wrong.** Eight components render a `<main>` inside the shell's `<main>` (LivingIEP:174, IepIngestionFlow:274, IepTaskCenter:67, IepReadiness:122, RecommendationInbox:115, AgentWorkspace:544, IepCaseWorkspace:339, StaffIepAuthoring:370). Two tablists are hand-made with no arrow keys, `aria-controls` or tabpanel (LivingIEP:164-170, GoalProgressDetail:483). W4 tab state is local, so a reload or shared link loses the tab (IepCaseWorkspace:82). Task centre and readiness put `aria-live` on the whole region, so a screen reader may read the full panel on each change.
- **Evidence.** Lines above.
- **Who it affects.** Screen reader and keyboard users.
- **Fix direction.** One `main` per page, the Tabs primitive, tab in the URL, and live regions only on the status line.
- **Lane.** Antigravity, Codex.

### IA-23 · Invited assessors fill different instruments on web and mobile (P1)

- **What is wrong.** On web an invited teacher, therapist or caregiver gets `RoleAssessmentRunner` and the role instrument. On mobile the same invitee fills the shared parent instrument. The two produce different evidence for the same learner depending on the device.
- **Evidence.** `apps/mobile/src/screens/Assessment.tsx:13-16`; `apps/mobile/src/components/AssessmentForm.tsx:38`; `apps/web/src/app/assessment/[learnerId]/page.tsx:9`.
- **Who it affects.** Invited assessors; teams comparing results.
- **Fix direction.** Mobile loads the role instrument for invitees, with the same "Not yet observed", support level, autosave and attest steps.
- **Lane.** Antigravity, Devin (instrument contract).

### IA-24 · Prior written notice language is free text and defaults to English (P1, legal question)

- **What is wrong.** The notice builder defaults language to "en" and takes the language as free text, and the builder itself is English only. Nothing links the notice language to the family's language or checks that a translation exists.
- **Evidence.** `apps/web/src/components/iep-canonical/PwnBuilder.tsx:119`, :513-515.
- **Who it affects.** Families who need notice in their language; case managers.
- **Fix direction.** A language picker from the supported list, defaulted from the family's recorded language, with a clear state when no translation is available.
- **Lane.** Devin (family language field), Codex (picker).

### IA-25 · Raw error codes shown to parents on consent and signature (P2)

- **What is wrong.** Consent binding and family signature errors show the code in monospace to the parent, next to raw hex styling.
- **Evidence.** `apps/web/src/components/family-iep/decide/ConsentBindingChrome.tsx:246-253`; `apps/web/src/components/family-iep/decide/FamilySignature.tsx:448-462`.
- **Who it affects.** Parents at the moment of a legal decision.
- **Fix direction.** Plain message with what to do next and who to contact; keep the code in a "details for support" disclosure.
- **Lane.** Codex.

### IA-26 · Profile review: English labels, own palette, and a platform admin can approve (P2, owner question)

- **What is wrong.** The profile review screen has its own hex badge palette with English labels, no shell or logo, and English page strings. Reviewer roles include `platform_admin`, and approval is one action for the whole revision.
- **Evidence.** `apps/web/src/app/profile-review/[learnerId]/ProfileReviewClient.tsx:40-46`, :49; `apps/web/src/app/profile-review/[learnerId]/page.tsx:26`, :32.
- **Who it affects.** Reviewers; families whose learner profile is approved by an operator.
- **Fix direction.** Tokens and translated labels; owner to decide whether platform admins may approve a learner profile.
- **Lane.** Codex, lead (role decision).

### IA-27 · Baseline results speak through tutor characters (P2)

- **What is wrong.** The parent baseline results show tutor avatars and "{tutor} starts at {level}". D12 moved learning to subject names with one guide, and the owner chose subject names only.
- **Evidence.** `apps/web/src/components/onboarding/BaselineResultCards.tsx:40-54`; DECISIONS.md D12 item 1 and the owner answer (lines 138, 159).
- **Who it affects.** Parents in onboarding.
- **Fix direction.** "Math: starts at {level}" with the subject icon; no tutor names.
- **Lane.** Codex, Antigravity (mobile results if they match).

### IA-28 · Learner names in URLs and filenames (P2, privacy)

- **What is wrong.** The assessment page reads the learner's name from `?name=` and falls back to "your learner"; profile review also carries the name in the query; the legacy export puts the name in the filename. Names in URLs end up in browser history and server logs. D14 already moves names off home queues for the same reason.
- **Evidence.** `apps/web/src/app/assessment/[learnerId]/page.tsx:31`; `apps/web/src/app/profile-review/[learnerId]/page.tsx:26`, :32; `apps/web/src/server/services/iep/service.ts:581-625`.
- **Who it affects.** Learners and families.
- **Fix direction.** Resolve the name server side from the id; neutral filenames.
- **Lane.** Devin, Codex.

### IA-29 · Raw values and stale data rendered as copy (P2)

- **What is wrong.** 57 of the 241 known "backend value rendered as copy" entries in the baseline are on IEP, assessment or onboarding surfaces. The goal evidence table shows ISO dates and raw enum values. The baseline file still lists `apps/mobile/src/screens/IepLiving.tsx`, which no longer exists.
- **Evidence.** `scripts/backend-values-in-ui-baseline.json`; `GoalProgressDetail.tsx:533-541`.
- **Who it affects.** All adults reading these screens.
- **Fix direction.** Format dates by locale and map enums to messages; prune stale baseline entries so the ratchet stays honest.
- **Lane.** Codex, lead (baseline).

### IA-30 · Dead code and thin visual coverage (P2)

- **What is wrong.** `LegacyBaselineClient` is never imported. The only W4 snapshot shows the not-enabled state in the old warm look (cream page, forest ink), and screenshot comparisons are not a gate, so no IEP or assessment screen in its working state is visually checked.
- **Evidence.** `apps/web/src/app/onboarding/baseline/LegacyBaselineClient.tsx`; `e2e/tests/ui/aivo-redesign-w4-a11y.ui.spec.ts-snapshots/w4-case-workspace-notenabled-1440-ui-chromium-linux.png`; `docs/agent-handoff/platform-redteam-2026-12-13/lead-status.md:165`.
- **Who it affects.** Maintainers and release.
- **Fix direction.** Delete the dead client; add working-state snapshots (legacy and canonical IEP, consent, assessment runner) after the D1 conversion.
- **Lane.** lead.

## 4. What is right today and must stay

- **Canonical consent control.** Grant and decline have equal weight (`ConsentControl.tsx:48-50`). Keep the layout; fix only the focus ring and revoke size.
- **Recommendation review.** Typed diff, required review chain, stale-base handling, and the field editor that replaced raw JSON (`RecommendationReview.tsx:1-26`).
- **Agent citation caveat** (`AgentResponseCard.tsx:39-40`).
- **Provider minutes.** Distinct missed reasons, server-decided make-up, delivered versus prescribed minutes (`ProviderWorkspace.tsx:14-25`).
- **Document ingestion.** Per-item accept, edit or reject, confidence chips, and "Nothing auto-finalizes".
- **Role assessment runner.** "Not yet observed", support context, autosave per section, attest before submit, honest sync (`RoleAssessmentRunner.tsx:1-16`).
- **Baseline honesty.** Provisional, deferred and observation-only results; partner mode and read-aloud recorded; read-aloud suppressed on decoding items so the item still measures decoding; web and mobile match (`AdaptiveBaselineRunner.tsx`, mobile `Baseline.tsx:361-408`).
- **Parent content design** in `ParentIepReview`: separate decisions, "Ask the team first", "Larger text", plain explanations of consent. Keep it, translated.
- **W4 per-row save** with dirty state and save chip (`StaffIepAuthoring.tsx:1-38`) and canonical stale-base handling.
- **AI measurement plan honesty** on screen: the confirmation says it becomes team-entered (`GoalMeasurementPlanBuilder.tsx:14-20`).
- **Mobile local draft and offline caching**, and mobile IEP screens that use `t()` and almost no raw colour.
- **Glyph plus text on pills**, never colour alone.
- **Server guard after cutover** (`assertLegacyIepWritesAllowed`), which stops legacy writes on canonical tenants.

## 5. Target under D1

**Screens (one per role per plane, chosen by the cutover flag at the route).**

1. Staff IEP case workspace (one, replacing the three overviews): header with learner, plan status chip, version and dates; tabs in the URL (Overview, Goals and evidence, Supports, Services, Team and meetings, Notices, Versions); right rail for tasks and proposals.
2. Goal and evidence detail: evidence table with date (localised), observer, setting, support level (did it alone, with a prompt, shown how, not yet observed, shown with ink, muted and grey fills plus solid, striped and dotted patterns from ADULTS.md), source and status.
3. Authoring: per-row save, conflict state, amendment drafts for anything in force.
4. Proposal review (AI or therapist): what changes, why, the evidence, who decides, what happens on each choice, and equal Agree, Ask, Decline.
5. Family IEP: read the plan in plain language, decisions as separate cards, sign, download a printable copy, change language, contact the case manager. One shell, the same on web and mobile.
6. Assessment runner and onboarding: adult flow shell with logo and language switch.
7. Caregiver and therapist views limited to what V2 permits, with a "Propose a support change" for therapists.

**Patterns.**

- Adult flow shell: official logo PNG (`aivo-logo-purple.png`, alt "Aivo Learning"), page title, language switch, help, exit.
- Page `#F9F8FE`, white cards, ink `#28233F` text, muted `#5D5671` secondary text, Inter.
- Primary action ink; secondary outline ink; destructive actions confirmed with a reason and never one tap on a plan in force.
- Violet `#6331C8` for the brand mark area and at most one other place per screen (for example the selected support level or the single most important task). Not for buttons in adult flows.
- AI marker: the words "AI proposal" or "AI summary" with an icon, in a style no status uses, and the named reviewer beside it.
- Status chips from one token set, text plus glyph, never colour alone.
- Decision groups: equal size and weight for agree, ask and decline.
- Errors: plain sentence, next step, field link, `role="alert"`; codes only in a support disclosure.

**Rules.**

- Focus: 3 px `#1649AD` outline everywhere, through `--focus-ring-color`.
- Targets at least 44 by 44 px; body and legal text at least 16 px; text contrast at least 4.5:1, non-text at least 3:1.
- One `main` per page; Tabs primitive with arrow keys; live regions only on status lines.
- No raw hex in these folders; each converted folder joins the raw-colour gate.
- Every string in messages, shared between web and mobile for the canonical plane; no cutover for a tenant until family-facing strings exist in its languages.
- No claim of automatic or real-time updates, or of a support being "applied", without a data path that proves it.
- No learner names in URLs, filenames or home queues.

## 6. Open questions for the owner

1. **Consent statement (legal).** Is the legacy consent text ("Consent is your legal permission ... Declining keeps {name}'s current services in place while the team follows up", `ParentIepReview.tsx:1638`) approved by counsel, and in which languages must it exist before a family can sign?
2. **Accommodation changes (legal and clinical).** Must turning off an accommodation in the plan in force go through an amendment and prior written notice, with the parent informed or agreeing? Until answered, should the legacy switch be hidden?
3. **Family copy of the IEP (legal).** Does Aivo have to give families a readable copy (print or PDF) in their language? If so, the "out of scope" note on accessible PDF export needs to change.
4. **Notice translation (legal).** Who is responsible for translating prior written notices, and should Aivo block sending when no translation exists?
5. **Production cutover.** When will production tenants move to the canonical plane? This decides whether IA-1, IA-2, IA-4 and IA-10 are fixed in the legacy screens or by cutover, and how long mobile families stay blocked.
6. **Who confirms accommodations.** Should "Applied in lessons" require the parent's confirmation, the case manager's, or a system readback only?
7. **Caregivers and the IEP.** V2 says caregivers never see the plan. Does the current caregiver "read and acknowledge" page stay, change, or go?
8. **Platform admins approving learner profiles.** Should `platform_admin` be able to approve a learner profile revision at all?
9. **Support-level vocabulary (clinical).** Confirm the single set: did it alone, with a prompt, shown how, not yet observed. Is "with reminders" the same as "with a prompt", and should physical assistance be its own level?
10. **AI origin in the record.** Must an IEP item that began as an AI suggestion keep that origin permanently, even after a team member accepts it?
11. **Therapist proposals.** Confirm that therapists propose and only the case manager changes the plan, on both planes.
