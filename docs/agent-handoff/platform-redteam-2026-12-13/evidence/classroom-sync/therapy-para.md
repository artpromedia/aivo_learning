# Classroom alignment: therapists, case managers, counselors and paraprofessionals (web and mobile)

Checkout: integration head `f0d3a7ffc`, read only. Paths are repo-relative. Prefix: TH-.

## 0. The answer in short

- **Therapists** cannot see what a caseload learner's class teaches this week, on web or mobile. Mobile shows them a Curriculum tab whose read always refuses them and shows it as a retryable error. The class topic decides the lesson. IEP goals only add hidden context and more support to a lesson already chosen. Therapy goals never reach daily lessons. Nobody can see or change how the two combine.
- **Case managers and counselors** are refused on web (ED-1). On mobile production they get a screen that tells them to use the web. Nothing lets them exclude a learner from a class topic. The team exclusion route has no screen.
- **Paraprofessionals** have no screen for any part of the class day. The one aide workspace on the server never opens for the PARAPROFESSIONAL identity. Services that could feed a para view (the implementation projection, oversight) exist, but every screen that uses them refuses paras.
- **Accommodations** from the approved profile revision are applied the same way whether or not a class topic drives the lesson. The gaps are which accommodations are mapped (reduced items is not) and where they come from (the revision, not the IEP in force: SE-05, DV2-2).

## 1. Journey map

Production flags used below (web base configmap, `infra/k8s/web/base/feature-flags-configmap.yaml`): classroom sync flags off (`:101-105`), curriculumTargetV2 on (`:110`), IEP canonical cutover off (`:203`), classroom live sessions off (`:212`; on in staging, `infra/k8s/web/overlays/staging/kustomization.yaml:114`). Weekly plans have no flag. Mobile production sets `EXPO_PUBLIC_AIVO_AUTH_ENTRY_V2` true (`apps/mobile/eas.json:50`); the preview profile does not (`apps/mobile/eas.json:23-34`).

### Therapist (speech, OT, others)

| # | Step | Web screen | Mobile screen | Service route | Status | Design and states |
|---|---|---|---|---|---|---|
| T1 | Sign in and see today | `/therapist` (`apps/web/src/app/therapist/page.tsx`) | `apps/mobile/src/screens/TherapistHome.tsx` | Today queue has only `iep_task` and `session` items (`services/family-svc/src/lib/teacher-today.ts:362-373`) | built | Sample `design/samples/2026-12-clean/therapist.html`. No class item exists, so no class states. 10 nav rows, not 5 (`packages/nav-registry/src/registry.ts:334-414`) |
| T2 | Open a caseload learner | `/therapist/caseload` links to `/learners/[id]/iep` (`apps/web/src/app/therapist/caseload/page.tsx:167-168`). The adaptive page has no in-app link (ED-5) | `TherapistHome.tsx:92` opens `LearnerDetail` | caseload reads | partial | No learner-record sample for therapists |
| T3 | See what the class teaches this week | none. No match for syllabus, weekly, classroom, curriculum or instructional in `apps/web/src/app/therapist/**` or `apps/web/src/components/therapist/**` | Curriculum tab for every role (`apps/mobile/src/screens/LearnerDetail.tsx:38-49,305`), calls the hub (`apps/mobile/src/components/CurriculumTab.tsx:97-106`) | Hub refuses all but the parent owner, a granted caregiver and platform admin (`services/family-svc/src/routes/curriculum-hub.ts:273-279`); target preview refuses therapists (`services/learning-svc/src/routes/teacher-target-preview.ts:110-113`) | missing | No sample. Mobile: refusal shows the generic error with Retry (`apps/mobile/src/components/StateKit.tsx:258`) |
| T4 | See the current objective and supports in force | `/learners/[id]/progress` mounts `OversightPanel` (`apps/web/src/app/(staff)/learners/[learnerId]/progress/page.tsx:18`). Reached only via IEP then "Progress" on the legacy plane (`apps/web/src/components/iep/LivingIEP.tsx:158`); the canonical overview has no link | `OversightCard` shown only to parent and teacher (`LearnerDetail.tsx:287`) | `GET /api/learning/learners/:learnerId/oversight` (`services/learning-svc/src/routes/adult-oversight.ts:202`); therapist maps to `care_team` (`services/learning-svc/src/services/adult-oversight.ts:86-93`) | partial | No therapist sample. Honest ok, partial, stale and unavailable sections (`adult-oversight.ts:339-380`). Support names in English (TH-9). Objective is not labelled as the class topic |
| T5 | Plan a session or goal practice around the class topic | `/therapist/sessions`: no topic field | `TherapistSessions.tsx`: no topic field | `therapy_sessions` holds `goalsAddressed` only, no topic or curriculum link (`packages/db/src/schema/collaboration.ts:389-400`) | missing | n/a |
| T6 | See how IEP goals shaped a class-aligned lesson | none | none | Aligned goals are built per lesson (`services/learning-svc/src/services/generation-learner-context.ts:386-415`) and no app or route reads them | missing | n/a |
| T7 | Adjust the weight of class topic versus goals | none | none | Only a parent per-learner on/off switch (`services/family-svc/src/routes/parent-dashboard.ts:311-318`; no screen, PJ-7) | missing | n/a |
| T8 | Hear that the class plan changed | none | none | Weekly plans write audit events only; the today queue has no class item (`teacher-today.ts:362-373`) | missing | n/a |
| T9 | Read the Learning Brain summary for the learner | `/therapist/clients/[id]/adaptive` mounts `TeamBrainSection` (`apps/web/src/app/therapist/clients/[learnerId]/adaptive/page.tsx:46`) | `TherapistAdaptiveCare.tsx` | brain role-scoped summary | built | English only, raw emerald and amber, loading renders nothing (TH-9) |

### Case manager and counselor

| # | Step | Web screen | Mobile screen | Service route | Status | Design and states |
|---|---|---|---|---|---|---|
| C1 | Sign in | Sent to `/therapist`, which admits only therapists (`apps/web/src/lib/auth/roles.ts:28-31`, `apps/web/src/app/therapist/layout.tsx:9`; ED-1) | Production: `WorkspaceHandoff` (`apps/mobile/App.tsx:1125`). Preview: falls to `ParentHome` (`apps/mobile/App.tsx:577-584`) | n/a | missing | Mobile copy is false (TH-1). No sample |
| C2 | See accommodations in force as classroom instructions | `/teacher/implementation` (teacher layout refuses) | `TeacherImplementation` is teacher only (`apps/mobile/App.tsx:553`) | `GET /api/iep/teachers/me/implementation` admits any roster-linked actor (`services/iep-svc/src/routes/teacher-projection.ts:136-142,52-62`); canonical plane only, off in production | missing | No sample for these roles |
| C3 | Check that accommodations were delivered in aligned lessons | `/learners/[id]/progress` is admitted by the `(staff)` layout (`apps/web/src/app/(staff)/layout.tsx:11-18`) but no case manager or counselor page links it (IA-14 covers the IEP drill-downs) | none | Oversight needs a relationship. A case manager or counselor gets "teacher" only through a `learner_teachers` row (`packages/db/src/learner-access.ts:318-331`); `case_manager` is declared (`:55,418`) and never derived | partial | Panel states are honest; unreachable in practice |
| C4 | Exclude a learner from a class topic, or turn alignment off | none | none | Alignment switch is parent only (`parent-dashboard.ts:311-318`, `parent_owner_required`). Team sensitive-topic exclusion `PUT /api/iep/learners/:learnerId/content-exclusions/:topic` needs `section.author` (`services/iep-svc/src/routes/content-exclusions.ts:131-137`) and has no caller in `apps/web/src` or `apps/mobile/src` | missing | n/a |
| C5 | Triage goal-alignment tasks after lessons | `/staff/iep/tasks`; `CaseManagerCenter` is an orphan (ED-3) | none | Finding 12 opens a task for every finished lesson with no goal for its skill (`docs/agent-handoff/platform-redteam-2026-12-13/evidence/wave2-dv2-1-2026-12-14.md:52`) | partial | Cited only |

### Paraprofessional

| # | Step | Web screen | Mobile screen | Service route | Status | Design and states |
|---|---|---|---|---|---|---|
| P1 | Sign in | Sent to `/teacher`, refused (`roles.ts:25-27`; ED-1). Every `/staff/*` page refuses too (`apps/web/src/app/(staff)/staff/layout.tsx:20`) | Production: `WorkspaceHandoff`. Preview: `ParentHome` | identity can provision the role (`services/identity-svc/src/routes/district.ts:1304-1316`) | missing | No sample. No para nav role (`packages/nav-registry/src/types.ts:10`) |
| P2 | Open a school support (aide) assignment | `/adult-workspace` shows `SchoolStaffChooser` (`apps/web/src/app/adult-workspace/page.tsx:22-25`) | none | An aide seat needs identity role CAREGIVER or TEACHER (`services/family-svc/src/lib/school-support.ts:40`); the list filters by identity role (`:305`) | partial | Never opens for the PARAPROFESSIONAL identity. Forest workspace (ED-6), English chrome (TH-9) |
| P3 | See today's class topic | none | none | Teach Live is teacher only on web and flag off (`apps/web/src/components/learning-experience/ClassroomExperience.tsx:275-410`) | missing | n/a |
| P4 | See which learners need which supports | `/teacher/implementation` refuses; `/learners/[id]/progress` admits paras (`(staff)/layout.tsx:16`) but nothing links it | none | Implementation projection and oversight both accept a roster-linked para (`teacher-projection.ts:52-62`, `learner-access.ts:318-331`, `packages/db/src/learner-policy/roster-teacher-links.ts:24-32`) | missing | No sample |
| P5 | Record the support a learner needed | none | none | No support-level endpoint for paras. Aide notes are free text up to 2000 characters (`school-support.ts:332`). Observations would label a para "caregiver" (`services/family-svc/src/routes/observations.ts:16-27`) | missing | D15 levels not available |
| P6 | See the learner's Aivo lesson | none | none | Classroom authority admits a co-teacher of any role (`services/learning-svc/src/services/classroom/authority.ts:56-76`); no para screen uses it | missing | Teach Live diverges (TH-14) |

### Lesson generation (system steps every role depends on)

| # | Step | Web screen | Mobile screen | Service route | Status | Design and states |
|---|---|---|---|---|---|---|
| G1 | The class topic picks the lesson target | `WhyLessonPanel` (learner) | `WhyLessonChip` | `resolveInstructionalTarget` (`services/learning-svc/src/routes/lesson-shell.ts:3731`). Legs: curriculum, pacing, external focus, holiday. No IEP leg (`packages/aivo-intelligence-contracts/src/instructional-target.ts:1-28,66-73`) | built | Out of scope for these roles |
| G2 | IEP goals add context and support to that lesson | none | none | Goals match the chosen lesson by skill, standard or subject (`generation-learner-context.ts:386-415`, domain match `:401`); up to three de-identified statements (`services/learning-svc/src/services/iep-goal-summary.ts:581-612`); more support, never an easier task (`generation-learner-context.ts:463-481`) | built | Invisible to adults (TH-5) |
| G3 | Required accommodations apply whatever the target | none | none | Read before the target (`lesson-shell.ts:3051-3052`), render flags (`:3722`), support floor (`:4327`) | partial | Gaps in TH-8 |

## 2. Findings

### TH-1. Mobile tells paraprofessionals, case managers and counselors to use the web, and the web refuses them (P0)

- **What is wrong.** Any role other than parent, caregiver, teacher or therapist gets `WorkspaceHandoff` in production (`apps/mobile/App.tsx:1125`). It says "This page isn't in the app yet" and "You can open it securely on the web instead" (`apps/web/messages/en.json:26078-26079`, all 10 locales). The web button appears only for district admin, school admin and SPED lead (`apps/mobile/src/screens/WorkspaceHandoff.tsx:15-16`). On the web, the para's home and every `/staff` page refuse them, and the counselor's and case manager's home refuses them (ED-1; `apps/web/src/app/(staff)/staff/layout.tsx:20`). A single-role user sees only Sign out. In a preview build without the flag, the same users fall through to `ParentHome` (`apps/mobile/App.tsx:584`). What `ParentHome` renders for them is not confirmed (not run).
- **Who.** Every paraprofessional, case manager and counselor on mobile. ED-1 did not check mobile (`docs/agent-handoff/platform-redteam-2026-12-13/evidence/one-product/educators.md:45`).
- **Fix direction.** Until these roles have screens, say plainly that the account has no workspace yet and who to contact. Never point to a web page that refuses them. Route them to the scoped shell once owner item 7 is settled. Remove the `ParentHome` fallback for non-parent roles.
- **Lane.** Antigravity (routing and copy), Lead (owner item 7).

### TH-2. A paraprofessional has nothing to do anywhere, and fixing ED-1's routing alone will not help (P0)

- **What is wrong.** None of the four class-day jobs has a screen a para can open: today's topic (P3), who needs which supports (P4), recording the support given (P5), seeing the learner's lesson (P6). The one para-shaped workspace on the server, the school support aide seat, is granted only when the user's identity role is CAREGIVER or TEACHER (`services/family-svc/src/lib/school-support.ts:40`, list filter `:305`). Identity provisions PARAPROFESSIONAL users (`services/identity-svc/src/routes/district.ts:1304-1316`, `services/identity-svc/src/routes/school.ts:486`), and they never qualify. The services that would feed a para view already accept a roster-linked para: the implementation projection (`services/iep-svc/src/routes/teacher-projection.ts:52-62,136-142`) and oversight (`packages/db/src/learner-access.ts:318-331`). Every screen that uses them refuses paras (`apps/web/src/app/teacher/implementation/page.tsx` under the teacher layout; `apps/mobile/App.tsx:553`). The only page that admits a para and shows supports, `/learners/[id]/progress` (`apps/web/src/app/(staff)/layout.tsx:16`, `progress/page.tsx:18`), is linked from nowhere a para can reach.
- **Who.** Paraprofessionals, and the teachers who rely on them to deliver accommodations during class-aligned work.
- **Fix direction.** Treat PARAPROFESSIONAL as an aide identity in `schoolJob`, or retire the aide seat in favour of the scoped teacher shell. Build a para Today: class topic, roster with supports in force from the implementation projection, and a support-level record in D15 words. Needs an owner decision on what a para may record (Q3).
- **Lane.** Devin (aide rule, support-level contract), Codex (screens), Lead (Q3).

### TH-3. Therapists cannot see what the class teaches this week for a caseload learner (P1)

- **What is wrong.** No therapist page shows the class week (T3). Both services that hold it refuse therapists: the curriculum hub (`services/family-svc/src/routes/curriculum-hub.ts:273-279`; the same rule in `curriculum-effective-sources.ts:151-157`) and target preview (`services/learning-svc/src/routes/teacher-target-preview.ts:110-113`). Oversight does serve a `care_team` audience (`services/learning-svc/src/services/adult-oversight.ts:86-93`), but it shows the current objective without saying the class week chose it (`adult-oversight.ts:359-374`). No page under `/therapist` mounts it. Therapists reach it only through IEP then Progress on the legacy plane (`apps/web/src/components/iep/LivingIEP.tsx:158`). The canonical overview has no such link. Therapists are also not told when a class plan changes (T8). The approved therapist sample shows no class topic either (`design/samples/2026-12-clean/therapist.html`).
- **Who.** Speech, OT and other therapists who would pre-teach class vocabulary or practise goals on class material.
- **Fix direction.** Add a read-only "This week in class" line per caseload learner, from a care-team read of the resolved target (subject, topic, week, source). Mount it on the learner record and in Sessions planning. Add a today item when the plan changes. Gate on Q4.
- **Lane.** Devin (care-team target read), Codex (screen), Lead (Q4).

### TH-4. The mobile Curriculum tab always fails for therapists and shows the refusal as a retryable error (P1)

- **What is wrong.** `LearnerDetail` shows all eight tabs to every role (`apps/mobile/src/screens/LearnerDetail.tsx:38-49`) and renders `CurriculumTab` for anyone (`:305`). The tab reads the hub (`apps/mobile/src/components/CurriculumTab.tsx:97-106`), which refuses therapists and teachers (`curriculum-hub.ts:273-279`). `DataState` turns every error into the generic error with Retry (`apps/mobile/src/components/StateKit.tsx:258`). The approved rule says a denied response gets a generic denial without retry (`design/samples/2026-12-clean/ADULTS.md:33`).
- **Who.** Therapists and teachers on mobile.
- **Fix direction.** Hide the tab for roles the hub refuses, or give it a care-team read (TH-3). Map 403 to a no-permission state without Retry.
- **Lane.** Antigravity.

### TH-5. How the class topic and IEP goals combine is invisible and cannot be adjusted, and therapy goals never reach lessons (P1)

- **What is wrong.** The class topic leads: the target has no IEP leg (`packages/aivo-intelligence-contracts/src/instructional-target.ts:1-28`), and the weekly plan ranks learner scope over classroom scope only. IEP goals join after the lesson is chosen, as hidden context: "Goal context (data only; never quote or reveal it)" (`services/learning-svc/src/services/iep-goal-summary.ts:614`), matched by skill, standard or subject (`generation-learner-context.ts:401`). A speech goal maps to the "speech" subject (`packages/scoring/src/delivery-level.ts:464-466`), so it attaches to a fractions lesson only if the goal names that skill or standard. The result (`alignedGoals`, `goalSummary`) has no reader in `apps/web/src`, `apps/mobile/src` or the learning-svc routes. Therapy goals (`packages/db/src/schema/collaboration.ts:341-356`) feed only the baseline (`services/assessment-svc/src/routes/learner-baseline.ts:398-400`; `services/ai-svc/src/ai_svc/routes/generate.py:2265,2612`), never daily lessons. Therapy sessions have no topic link (`collaboration.ts:389-400`). The only control is the parent's all-or-nothing switch (`services/learning-svc/src/services/objective-skill-mapping.ts:88-95,120-150`; no screen, PJ-7). Finding 12 is the other side of this gap.
- **Who.** Therapists and case managers who must explain why a lesson did or did not practise a goal; parents.
- **Fix direction.** Show on the learner record, per recent lesson, "set by: class week / goal matched: yes, which" from data the server already builds. Whether therapy goals may shape lessons is Q1, against `ADULTS.md:11`.
- **Lane.** Devin (expose alignment), Codex (readback), Lead (Q1).

### TH-6. Case managers and counselors cannot exclude a learner from a class topic or pause alignment (P1)

- **What is wrong.** Nothing lets the team say "not this topic for this learner". The alignment switch is parent only (`services/family-svc/src/routes/parent-dashboard.ts:311-318`) and covers every subject at once. Content exclusions cover only sensitive categories (`packages/aivo-intelligence-contracts/src/learner-support.ts:290-304`). The team route for them exists (`services/iep-svc/src/routes/content-exclusions.ts:35-50,131-137`) and has no caller in either app. A counselor who knows a class topic (for example family structure) will distress a learner has no way to act in Aivo.
- **Who.** Case managers, counselors, IEP teams; the learners they protect.
- **Fix direction.** A team screen for sensitive-topic exclusions on the existing route, with a named adult and reason. A per-topic class exclusion needs a contract and Q2.
- **Lane.** Codex (screen), Devin (per-topic contract), Lead (Q2).

### TH-7. The accommodations-as-classroom-instructions view serves support roles on the server and refuses them on screen (P1)

- **What is wrong.** The implementation projection lists in-force accommodations as classroom instruction cards for any roster-linked actor, with no role check (`services/iep-svc/src/routes/teacher-projection.ts:1-23,136-142,229`). Its only screens are teacher only (`apps/web/src/app/teacher/implementation/page.tsx` via the teacher layout; `apps/mobile/App.tsx:553`). It also reads only the canonical plane, which is off in production (`infra/k8s/web/base/feature-flags-configmap.yaml:203`; owner item 27).
- **Who.** Case managers, counselors and paraprofessionals linked to a roster.
- **Fix direction.** Mount the same view in the support-role shells once item 7 is settled. Decide what legacy tenants see until item 27 lands.
- **Lane.** Codex (screens), Lead (items 7 and 27).

### TH-8. Class-driven lessons keep the required supports, but some accommodations are never applied (P1)

- **What is wrong.** Check 5 answer: required accommodations come from the approved profile revision (`services/learning-svc/src/routes/lesson-shell.ts:3051-3052`; `packages/db/src/governed-profile.ts:313-331`). Render flags are enforced (`lesson-shell.ts:3722`) and the support floor applied (`:4327`) for every launch, whatever chose the target. Studio does the same (`services/learning-svc/src/services/lesson-studio-plan.ts:823`). Per accommodation:
  - Read-aloud: applied (`packages/pedagogy/src/adaptive/support-requirements.ts:179-181`, floor sets audio support `:730`).
  - Extra time: met because the lesson shell has no timed items; a timed task reports "undeliverable" (`support-requirements.ts:878-883`).
  - Reduced items: not applied. No catalogue key or synonym matches `reduced_items` or `fewer_items` (`support-requirements.ts:77-103,489-505`). Only `reduced_choices` exists (`:287-292`). The contract has `reduced_items` and `aac_access` (`packages/aivo-intelligence-contracts/src/tutor-plan.ts:684,698`), and nothing consumes them. Oversight reports it as an unmapped required support (`services/learning-svc/src/routes/adult-oversight.ts:418`), which is honest but not delivery.
  - AAC: response mode only (`support-requirements.ts:322-326,737-738`); no symbols (SE-07). `aac_access` is unmapped.
  - The source is the revision, not the IEP in force (SE-05, DV2-2). The "Applied in lessons" badge is IA-3.
- **Who.** Learners whose IEP lists reduced items or AAC access; case managers accountable for delivery.
- **Fix direction.** Add a reduced-items support (fewer items per step, same task) and map `aac_access`. Make the contract's accommodation codes and the pedagogy catalogue one list, with a test that fails on an unmapped code.
- **Lane.** Devin.

### TH-9. Therapist and aide screens carry hard-coded English, and oversight support names come from the server in English (P1)

- **What is wrong.** `TeamBrainSection` has no `useTranslations` call. It hard-codes "Learning Brain", "Read-only", "access & regulation summary", "Insights relevant to your discipline" and "open" (`apps/web/src/components/brain-clone/TeamBrainSection.tsx:51,53,76,179,189`). It returns nothing while loading (`:43`) and uses raw emerald and amber (`:81,110,189`). It is on the therapist adaptive page (`apps/web/src/app/therapist/clients/[learnerId]/adaptive/page.tsx:46`). `SchoolStaffChooser` hard-codes "My school support assignments", "Checking current assignments…" and "School assignments could not be checked." (`apps/web/src/components/adult-workspace/SchoolStaffChooser.tsx:56-58`) and role labels (`:11-15`). Oversight renders `item.label` (`apps/web/src/components/oversight/OversightPanel.tsx:227`), which the server fills from English catalogue labels (`services/learning-svc/src/services/adult-oversight.ts:237,403`; "Words read aloud", "Extra time" at `support-requirements.ts:186,197`). ED-13 does not list these. The catalogue namespaces these screens do use are complete in all 10 locales (checked: `oversight`, `learningExperience.classroom`, `staffIep.implement`, `careAdaptive`, `brain.therapist`, `mobile.pages.linkRecovery`).
- **Who.** Therapists, aides and every staff member reading supports in the nine other locales.
- **Fix direction.** Move the strings into the catalogues. Send support keys from the server and translate on the client.
- **Lane.** Codex (web strings), Devin (keys instead of labels).

### TH-10. No approved sample exists for paraprofessionals, case managers, counselors, or a therapist's view of the class week (P1)

- **What is wrong.** The clean samples hold therapist, teacher, parent and admin pages only (`design/samples/2026-12-clean/`). None mentions a paraprofessional, aide, case manager, counselor or class topic (searched all `*.html`). `ADULTS.md:11` says "No action links a clinical goal to an education plan", which a therapist class-week view must respect or the owner must relax (Q1).
- **Who.** Designers and builders of every screen in TH-2, TH-3, TH-6 and TH-7.
- **Fix direction.** Samples for para Today, case manager learner supports, and a therapist learner record with "This week in class".
- **Lane.** Codex, Lead.

### TH-11. Observations from paras, case managers and counselors would be labelled "caregiver" (P2)

- **What is wrong.** `contributorRoleFromClaims` maps only TEACHER, THERAPIST, PARENT and GUARDIAN; everything else becomes "caregiver" (`services/family-svc/src/routes/observations.ts:16-27`). No screen lets these roles post observations today, so this is latent.
- **Who.** Parents and teams reading who said what.
- **Fix direction.** Add the staff roles, or refuse unknown roles.
- **Lane.** Devin.

### TH-12. The therapist sample's support levels differ from D15 (P2)

- **What is wrong.** The samples say "Did it alone / Prompted / Shown how" and have no "not yet observed" (`design/samples/2026-12-clean/therapist.html`, `therapist-progress.html`). D15 says "with a prompt" and requires "not yet observed". The missing data entry itself is ED-15.
- **Fix direction.** Align the sample before anyone builds from it, including a para record (TH-2).
- **Lane.** Codex.

### TH-13. Lesson-plan summaries are English, say "AIVO", and have no care-team version (P2)

- **What is wrong.** `parentFacingSummary` and `teacherFacingSummary` are English sentences built in code (`services/learning-svc/src/services/adaptive-lesson-planner.ts:875-993`). There is no therapist or case manager summary.
- **Fix direction.** Return keys and facts; render per role in the catalogues.
- **Lane.** Devin.

### TH-14. Teach Live, the only co-teacher surface, is teacher only, off in production, and off the design (P2)

- **What is wrong.** Server authority admits a co-teacher of any role (`services/learning-svc/src/services/classroom/authority.ts:56-76`), but the web screen sits behind the teacher layout. It records no support level. It uses violet `bg-primary` (#6331C8, `packages/design-tokens/src/generated/tokens.css:8,83`) on adult Start, End and Join buttons (`apps/web/src/components/learning-experience/ClassroomExperience.tsx:270,379,624`) and raw emerald, amber and rose text (`:402`).
- **Fix direction.** Ink adult actions; token colours; decide para access (Q3).
- **Lane.** Codex, Lead.

### TH-15. The general session path skips the required support floor (P2, latent)

- **What is wrong.** `POST /api/learning/sessions` (`services/learning-svc/src/routes/sessions.ts:666`) uses the brain's active accommodations and the support profile (`:845-860,1403-1409`), not the governed floor, and it also reads the class topic (`:1025-1036`). Its only web caller is Tutor Stage (`apps/web/src/lib/tutor-stage/useBeatRunner.ts:133`, `apps/web/src/lib/api/index.ts:1567-1577`), and `TutorStageClient` is imported by tests only. No mobile caller found. Whether any client still uses it is not confirmed.
- **Fix direction.** Apply the governed floor there or retire the route.
- **Lane.** Devin.

### TH-16. No end-to-end or Maestro test signs in as a paraprofessional, case manager or counselor (P2)

- **What is wrong.** `e2e/tests/iep-canonical.e2e.spec.ts` uses a CASE_MANAGER token at service level only. No web or mobile sign-in journey for these roles exists, which is how TH-1 shipped.
- **Fix direction.** One sign-in journey per role on web and mobile that asserts a working home.
- **Lane.** Antigravity.

## 3. What must stay

- The fail-closed IEP gate: no lesson is prepared when the IEP read fails (`services/learning-svc/src/services/generation-learner-context.ts:526-553`).
- Goal alignment adds support on the same task and never lowers demand (`generation-learner-context.ts:463-481`).
- Goal statements reach the model de-identified, at most three, marked as data never to quote (`services/learning-svc/src/services/iep-goal-summary.ts:581-614`).
- Required supports are read before the target and applied whatever chose it (`lesson-shell.ts:3051-3052,3722,4327`). Extra time is checked against timed items (`support-requirements.ts:878-883`).
- Oversight's honest sections (unavailable, partial, stale) and its unmapped-required-support report (`adult-oversight.ts:339-380`; `routes/adult-oversight.ts:418`).
- The role-agnostic roster model: access follows the relationship, not the job title (`packages/db/src/learner-access.ts:318-331`; `teacher-projection.ts:52-62`). Support-role screens can reuse these reads.
- `WorkspaceHandoff` and `RoleDenied` leak no learner data. Keep that when the copy is fixed.
- The school support seat's rules: a teacher assigns, notes are bounded, revisions conflict rather than overwrite (`school-support.ts:48,256,332`).
- The weekly-plan precedence and typed degradation (`services/learning-svc/src/services/weekly-plan-target.ts:1-24`).
- Ten-locale parity of every namespace these screens already use.

## 4. Questions for the owner

1. **Therapy goals and class lessons.** Should a therapist's goals (for example a speech target) be practised inside class-aligned lessons, or stay out of lessons as `ADULTS.md:11` implies? This decides TH-5 and the therapist view.
2. **Excluding a learner from a class topic.** Who may do it (parent, case manager, IEP team, counselor), and is it per topic or a whole-subject pause? Today only the parent can pause, and for everything.
3. **Paraprofessional scope.** Do paras get a co-teacher view of the class and its learners' lessons, and may they record support levels that count as goal data, or only notes the teacher confirms?
4. **Therapists and class content.** May a therapist see each caseload learner's weekly class topic? The adaptive page comment says instructional detail never travels on therapist wires (`apps/web/src/app/therapist/clients/[learnerId]/adaptive/page.tsx:6-11`).
5. Already open, cited only: where support roles live (BRIEF owner item 7) and when production moves to the canonical IEP plane (item 27). TH-1, TH-2 and TH-7 depend on both.

## 5. Counts

Findings: 16. P0: 2 (TH-1, TH-2). P1: 8 (TH-3 to TH-10). P2: 6 (TH-11 to TH-16).

Journey steps: 23. Built: 4 (T1, T9, G1, G2). Partial: 6 (T2, T4, C3, C5, P2, G3). Missing: 13 (T3, T5, T6, T7, T8, C1, C2, C4, P1, P3, P4, P5, P6). Dead code: 0. Behind a flag that is off in production: 0 as a whole step (the implementation projection in C2 and Teach Live in P3 and P6 are flag-off parts of missing steps).

By role: therapist 9 steps (2 built, 2 partial, 5 missing); case manager and counselor 5 (2 partial, 3 missing); paraprofessional 6 (1 partial, 5 missing); generation 3 (2 built, 1 partial). Mobile counterparts: therapist T1, T2 and T9 only; none for case managers, counselors or paras.
