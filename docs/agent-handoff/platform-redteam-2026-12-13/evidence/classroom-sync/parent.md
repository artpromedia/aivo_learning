# Parent and caregiver journey: aligning school with Aivo (PJ)

Head audited: `f0d3a7ffc` (integration branch, read only). Nothing was built or run. Every claim comes from source, catalogues, flags and samples. Paths are repo-relative.

## 0. The answer in short

The owner's statement that parents can give Aivo the school syllabus is **not true today** for a child who goes to school, on web or on mobile.

- The only parent-facing entry that takes weekly topics (typed list or photo) calls `POST /api/teacher/weekly-plans` and `POST /api/teacher/curriculum/documents`, and both refuse every caller who is not a teacher (`services/family-svc/src/routes/weekly-plans.ts:557`, `services/family-svc/src/routes/curriculum-workspace.ts:1120-1128,1208-1212`). Web hides the entry because its gate is another teacher-only read; mobile shows it and every save fails (PJ-1, PJ-2).
- The parent "home curriculum" upload (PDF, Word, image or pasted text) exists on web only, is off in production, and refuses any learner who is in school, hybrid, enrolled in a class or linked to any live teacher (PJ-5).
- No parent can give an LMS link: LMS connections are district admin only, and the syllabus link is teacher only (`services/integration-svc/src/routes/classroom-sync.ts:117-118,451`, `services/family-svc/src/routes/syllabus-link.ts:280-281`).
- What a parent can do is ask the teacher to share the class plan. That needs the teacher to accept an Aivo invitation first (`services/family-svc/src/routes/curriculum-requests.ts:5-9`).
- When the teacher does use Aivo, the parent can see the class plan for this week on the learner's Curriculum tab (web and mobile). Nothing on Home says it, and nothing shows how the child did on that topic (PJ-9, PJ-10).

## 1. Journey map

Status legend: built; partial; missing; dead code; flag off (behind a flag that is off in production). Production flags: `infra/k8s/base/enterprise/feature-flags-configmap.yaml:143-147` (classroom sync off), `:154` (holiday plans off), `:245-248` (parent homeschool curriculum off); `infra/k8s/web/base/feature-flags-configmap.yaml:101-105,112`. Only staging turns classroom sync on (`infra/k8s/web/overlays/staging/kustomization.yaml:116-119`). No approved sample in `design/samples/2026-12-clean` covers any step: `ADULTS.md:9` lists only parent Home and Progress, and `parent.html:5` has no school or curriculum element.

| # | Step | Web screen | Mobile screen | Service route | Status | Design and states |
|---|---|---|---|---|---|---|
| 1 | Tell Aivo the school: mode, school, year, framework, hybrid subject map | `/onboarding/learner/school` and the "Connect a school" modal on `/parent/learners/[id]/curriculum` (`components/parent/curriculum/SchoolAffiliationForm.tsx`) | Onboarding district by ZIP (`screens/Onboarding.tsx:455-475`); editing is web only (`components/CurriculumTab.tsx:226,275,294`) | `confirmAffiliation`, education context (family-svc) | partial | No sample. Violet selected chips (`SchoolAffiliationForm.tsx:459-460`). States: loading, zero results, rate limited; confirm gated by checkbox |
| 2 | Give the school's weekly topics or syllabus when the teacher is not on Aivo | Add form in `components/parent/curriculum/ParentWeekSources.tsx:176-221`, never shown to a parent (`:85,110-114`) | Add button and composer, typed goals or photo (`components/CurriculumEffectiveSources.tsx:203-216`, `components/CurriculumWeeklyPlans.tsx:397-446`) | `POST /api/teacher/weekly-plans` teacher only (`weekly-plans.ts:557`); `POST /api/teacher/curriculum/documents` teacher only | dead code (web), broken (mobile) | Copy promises it: "No school account needed" (`apps/web/messages/en.json:5020`). Mobile failure says "Try again" (`apps/mobile/src/messages/en.json:3502`) |
| 3 | Ask the teacher to share the class plan | Request composer modal (`components/parent/curriculum/CurriculumRequestComposer.tsx`), timeline, resend, cancel (`app/parent/learners/[learnerId]/curriculum/page.tsx:147-180,429-499`) | Inline composer (`components/CurriculumTab.tsx:341-359,555-673`) | `curriculum-requests.ts` (seat checked, rate limited, expires in 30 days) | built | No sample. States: sending, delivery failed, seat limit, rate limited, detail unavailable. Cancel confirm has no body (`page.tsx:568-577`) |
| 4 | Homeschool: upload or paste a home curriculum, review units, publish, archive | `components/parent/curriculum/ParentHomeCurriculumFlow.tsx` inside the Curriculum tab | none | `/api/parent/curriculum/learners/:id/*` (`curriculum-workspace.ts:2953-3272`) | flag off | No sample. Amber and blue Tailwind notices, violet file button and focus, 32 px buttons (PJ-6, PJ-14). States: scan pending, parse queued, retry, school enrolled, load and save errors |
| 5 | Homeschool parent uses the teacher curriculum tools (syllabus, weekly plans, assistant, pacing) | `/teacher/**` refuses the parent role (`app/teacher/layout.tsx:8`) | `TeacherSyllabus` is teacher only (`apps/mobile/App.tsx:559`) | teacher routes require `TEACHER` | missing | n/a |
| 6 | See this week's class plan ("this week in class: fractions") | Curriculum tab: "This week & sources" cards and the per-subject "Now learning" column (`ParentWeekSources.tsx:138-157`, `page.tsx:392-409`) | `CurriculumEffectiveSources` on the Curriculum tab (`LearnerDetail.tsx:305`) | `GET /api/family/learners/:id/curriculum` and `/curriculum/effective-sources` | partial (not on Home) | No sample. States: loading, resolver down (honest), partial, coming next, no plan this week, read only. Tab 6 of 13 (`components/parent/learner-profile/LearnerTabs.tsx:9-23`) |
| 7 | See the school's classwork mirror | `/parent/learners/[id]/classwork` (`app/parent/learners/[learnerId]/classwork/page.tsx`) | `screens/ParentClasswork.tsx`, no entry point (`routeParity.ts:210`, `App.tsx:543`) | `GET /api/classroom-sync/parent/learners/:id/classwork` (`classroom-sync.ts:2230-2263`) | flag off (web); dead code (mobile) | No sample. Web: loading, error, "not connected", empty, "may be behind" after 48 h. Mobile shows a generic error when the feature is off (PJ-12) |
| 8 | Manage weekly plans: correct, retry, withdraw, choose in a conflict | `ParentWeeklyPlans.tsx`, `WeeklyPlanRecovery.tsx`, `WeeklyPlanConflict.tsx` | `CurriculumWeeklyPlans.tsx` | PATCH, retry, withdraw, resolve admit `PARENT` for a learner context (`weekly-plans.ts:46-51,245-262`) | built | No sample. Plans called "your" though teachers made them (PJ-3). One-tap conflict choice (PJ-11). States: processing with bounded polling, needs correction, conflict, stale revision, unavailable |
| 9 | Turn alignment off, or choose school or home per subject | Hybrid subject map only (`SchoolAffiliationForm.tsx:423-478`) | none | `PUT /api/family/learner-settings/:id` `alignmentPreferences.teacherAlignment` (`parent-dashboard.ts:81-90,311-330`) | missing (no screen) | n/a |
| 10 | Consent to, or learn about, an LMS reading the child's classwork | none | none | connections are admin only (`classroom-sync.ts:117-118,440-451`) | missing | n/a |
| 11 | See how the child did on the classroom topic | none | none | objective coverage is teacher only (`apps/web/src/lib/api/objective-coverage.ts:3,185`) | missing | Sample pattern exists for support levels (`parent-progress.html`) but not for class topics |
| 12 | Hear that a request moved or a plan was published | Parent notifications (stored title) | Parent notifications | in-app row (`curriculum-requests.ts:108-125,520-528`); email `curriculum_update` (`services/comms-svc/src/lib/templates.ts:436-552`) | partial | Email English only, Nunito and slate (PJ-16) |
| 13 | Caregiver sees the school plan and classwork | no caregiver route (`app/caregiver/**`); `/parent/**` requires parent (`app/parent/layout.tsx:9`) | `ParentClasswork` renders for caregiver (`App.tsx:543`) with no entry; `learner-detail` is contextual (`navigation/destinations.ts:67`), path not confirmed | hub and classwork admit a granted caregiver (`curriculum-hub.ts:266-279,493`, `classroom-sync.ts:13-17,1930-1940`) | missing | n/a |
| 14 | Parent-made holiday plan during school breaks | `/parent/learners/[id]/holiday` (`holiday/page.tsx:37-40`) | `HolidayPlanCard` on the Curriculum tab | `holiday-plans.ts` | flag off | No sample. 20 Tailwind palette and 18 `text-xs` uses in `components/parent/holiday/HolidayPlanClient.tsx` |

Parent calendar events do not feed lessons: `web_calendar_events` is read only by `family-calendar-tutors.ts` and `reports-recs.ts`. No `/family/**` page mentions curriculum or classwork.

### Where school alignment belongs in the D15 family workspace

Today it lives in two learner tabs among thirteen. In the four-destination shell:
- **Home:** one "This week in class" card per subject from the effective-sources read (source, unit, goals, "as of"), and the parent's action "Add this week's topics" (typed list, photo, PDF) for a school child whose teacher is not on Aivo.
- **Plan:** a "School plan" section beside the IEP: school and subject sources, requests to the teacher, the home curriculum (homeschool), weekly plans with their authors, and the alignment switch. D15 defines Plan as the IEP only, so this needs the owner (question 3).
- **Progress:** per subject, how the child did on the class topic, by support level, with a table.
- **Messages:** request updates and "plan published" notices, with notifications as a filter.

## 2. Findings

### PJ-1. The owner's statement is false today: a parent cannot give Aivo the syllabus or weekly topics for a child in school (P0)
- **What is wrong.** Every write that would take a parent's topics refuses parents. Weekly plan creation and the learning-context list stay teacher only by design (`services/family-svc/src/routes/weekly-plans.ts:46-51`, `:234-243`, `:479`, `:557`); it is the only writer of `weekly_plans` (`:726`). The teacher document upload is teacher only (`curriculum-workspace.ts:1120-1128,1208-1212`). The parent home-curriculum routes answer 409 `school_enrolled` for any learner with a school id, `in_school` or `hybrid` mode, a class enrolment or a live teacher link (`services/family-svc/src/lib/parent-home-curriculum-eligibility.ts:59-88`; `curriculum-workspace.ts:400-402`). No parent LMS or link path exists (`classroom-sync.ts:117-118`, `syllabus-link.ts:280-281`). The request path needs the teacher to join Aivo (`curriculum-requests.ts:5-9`). Yet the catalogue promises "Add a syllabus or weekly plan ... No school account needed" (`apps/web/messages/en.json:5020`) and calls plans "Your weekly plan uploads" (`:5015`).
- **Who.** Every parent of a school child whose teacher does not use Aivo, on web and mobile.
- **Fix direction.** Owner decides first (question 1): O16 kept creation teacher only on 2026-11-15, which contradicts the owner's statement now. If parents may give topics: admit `PARENT` on `POST /api/teacher/weekly-plans` for a LEARNER context the caller holds (the same `guardianHoldsLearner` check, `weekly-plans.ts:271-287`), add a parent document upload, record the parent as author, and decide precedence against a class plan (question 2). If not: remove the promise from the catalogue in ten locales and say plainly that the teacher or school must share it.
- **Lane.** Lead (owner decision), then Devin.

### PJ-2. Mobile offers parents "Add this week's plan" and every save is refused (P0)
- **What is wrong.** The mobile Curriculum tab shows the add button to any parent the server calls not read-only (`apps/mobile/src/components/CurriculumEffectiveSources.tsx:98,203-216`; `CurriculumWeeklyPlans.tsx:117-118,397-446`), and the list read always says `readOnly: false` for a parent (`weekly-plans.ts:808`). Typed goals call `createWeeklyPlan` (`CurriculumWeeklyPlans.tsx:433-443`); the photo path asks for the camera, then calls `uploadCurriculumDocument` (`:180-211`). Both answer 403 "Teacher role required". The parent sees "That didn't save. Nothing changed. Try again." (`apps/mobile/src/messages/en.json:3502`), which can never succeed. The Maestro flow asserts the offer and never saves (`apps/mobile/.maestro/flows/parent-curriculum-sources-plans.yaml:9-20`), so CI cannot catch it.
- **Who.** Every parent on iOS and Android.
- **Fix direction.** Until PJ-1 is decided, hide the add path on mobile exactly as web does, or gate it on a server capability. Add a Maestro or jest case that saves against the real role rule.
- **Lane.** Antigravity (mobile behaviour, tests); Devin if the owner admits parents.

### PJ-3. Parents are told teacher-made weekly plans are theirs, with no author shown (P0)
- **What is wrong.** A learner-scope weekly plan can only be created by a teacher (PJ-1) and is served only while that teacher still teaches the learner (`services/family-svc/src/routes/curriculum-effective-sources.ts:283-295`). The parent screens still say "From your weekly plan upload" and "From your typed weekly plan" (`apps/web/messages/en.json:5008-5009`, used at `components/parent/curriculum/ParentWeeklyPlans.tsx:100` and `WeeklyPlanConflict.tsx:29`), "It stays in your earlier plans" (`:5097`), and on mobile "Your weekly plan" and "Your weekly plan is in use this week" (`apps/mobile/src/messages/en.json:3392,3398-3399`). The plan payload carries no author (`weekly-plans.ts:446-466`, though `createdBy` is stored at `:729`). A parent can withdraw a tutor's plan or pick between two tutors' plans; only an audit row is written and the author is not told (`weekly-plans.ts:1139-1148`; no notification call in the file).
- **Who.** Parents of learners with a direct tutor or teacher grant; those tutors.
- **Fix direction.** Return the author's name and role on each plan; say "Weekly plan from {author}" on web and mobile in ten locales; notify the author when a parent withdraws or chooses; keep "your" only for plans the parent made, if PJ-1 allows them.
- **Lane.** Devin (payload, notice), Codex (copy and layout), Antigravity (mobile).

### PJ-4. The empty state promises that connecting a school makes lessons follow the class (P0)
- **What is wrong.** "No school connected yet. Connect {name}'s school so lessons follow what their class is working on." (`apps/web/messages/en.json:4994-4995`, rendered at `app/parent/learners/[learnerId]/curriculum/page.tsx:222-235`). Connecting records an affiliation only. Lessons follow a class only when a teacher, school or district publishes a curriculum, and the same form tells the parent "School pacing is not connected." (`SchoolAffiliationForm.tsx:682`; `en.json:2544`). The hub's own header says it "never invents a connected claim" (`page.tsx:8-10`).
- **Who.** Every parent who opens the Curriculum tab before setting a school.
- **Fix direction.** Say what connecting does: it lets Aivo use the school's plan when the school or teacher publishes one, and until then lessons follow grade-level standards. Ten locales.
- **Lane.** Codex.

### PJ-5. Homeschool parents: the home curriculum is off, refuses hybrid-home subjects and tutored learners, and the teacher tools are closed (P1)
- **What is wrong.** The flag is off by default and only a tenant override turns it on (`packages/feature-flags/src/enterprise-flags.ts:1327-1332`; configmap `:245-248`); not confirmed how a consumer family tenant would get the override. Eligibility refuses `hybrid` even for subjects the parent mapped to "home" (`parent-home-curriculum-eligibility.ts:59-66`), although the resolver serves learner-scope parent plans for hybrid-home subjects (`services/brain-svc/src/brain_svc/services/curriculum_resolver.py:370-387,2147-2152`). Any live teacher link, such as a tutor, also blocks it (`:69-88`). Only the owner parent qualifies, not a co-parent (`:108-111`). The web decides eligibility from mode and school id only (`apps/web/src/lib/api/parent-curriculum.ts:41-47`) and reads the flag itself (`ParentHomeCurriculumFlow.tsx:97-118`), while the hub already returns the server verdict that no client reads (`curriculum-hub.ts:284-301,482`). A homeschool parent cannot reach `/teacher` (`app/teacher/layout.tsx:8`), and an extra teacher role is admin-granted only (`services/identity-svc/src/routes/user-roles.ts:1-7`). The syllabus assistant is teacher only (`planning-assistant.ts:5-11`). Weekly plans are teacher only (PJ-1). Mobile has no home-curriculum screen.
- **Who.** Homeschool and hybrid families.
- **Fix direction.** Owner decides who may author (question 1). Devin: allow hybrid-home subjects, decide whether a tutor link blocks it, return one verdict the clients render. Codex and Antigravity: build the flow on web and mobile from the verdict.
- **Lane.** Lead, Devin, Codex, Antigravity.

### PJ-6. The home-curriculum review breaks the D15 AI and plan rules, and can dead-end (P1)
- **What is wrong.** Units come from the ai-svc term parser (`services/family-svc/src/lib/curriculum-parse.ts:4`) but are shown as a plain "Draft" with no "AI proposal" marker (`ParentHomeCurriculumFlow.tsx:429-431,476-478`). "Publish for {name}" acts on one tap with no confirmation of what changes (`:678-689`). If the parse leaves standard codes pending, the server answers 422 `unverified_standards` (`curriculum-workspace.ts:3144-3150`); the parent client never sends `acceptUnverifiedStandards` (`ParentHomeCurriculumFlow.tsx:260-262`) and shows a generic failure (`:272`), so that draft cannot be published. The teacher sheet handles it (`components/teacher/curriculum/PublishSheet.tsx:121,141`).
- **Who.** Homeschool parents once the flag is on.
- **Fix direction.** Mark parsed units "AI proposal" until the parent saves them; add a confirmation naming the subject, the version replaced and the start date; handle `unverified_standards` as the teacher sheet does.
- **Lane.** Codex (screen), Devin (whether parents may accept unverified codes).

### PJ-7. No screen lets a parent turn alignment off, though the server and lessons support it (P1)
- **What is wrong.** `learner_settings.alignment_preferences.teacherAlignment` (on or off) is written by `PUT /api/family/learner-settings/:id` for the owner parent (`services/family-svc/src/routes/parent-dashboard.ts:81-90,311-330`), allowed through the BFF (`apps/web/src/lib/services/bff-allowlist.ts:349-351`), and honoured by lesson targeting (`services/learning-svc/src/services/objective-skill-mapping.ts:122-147`, `instructional-target.ts:1128-1150`). No web or mobile client calls it (no match for `learner-settings` or `teacherAlignment` in `apps/web/src` or `apps/mobile/src` outside the allowlist).
- **Who.** Parents who want Aivo to stop following the class plan for their child.
- **Fix direction.** A labelled switch in the Plan destination with the current value, its source (learner, school default, platform default) and a confirmation that says what changes.
- **Lane.** Codex (web), Antigravity (mobile), Devin (a read that returns the effective value and source).

### PJ-8. No parent notice or consent when the school's LMS feeds the child's classwork to Aivo (P1)
- **What is wrong.** Only district and platform admins create and run LMS connections (`classroom-sync.ts:117-118,440-451`). The parent sees nothing until items appear, and the empty copy says only "When the school connects its classroom, your child's work appears here." (`en.json` `parent.classwork.notConnectedBody`). No consent or notice check exists in the classroom-sync code (no match for "consent" in `classroom-sync.ts`), and ADR 0016 does not address parents beyond showing them a view (`docs/adr/0016-classroom-sync-instructional-continuity.md:18`).
- **Who.** Every family of a district that connects an LMS.
- **Fix direction.** Owner and counsel decide whether school authorisation is enough (question 4). At minimum show the parent which school system feeds Aivo, since when, and how to ask the school to stop.
- **Lane.** Lead.

### PJ-9. The parent never sees how the child did on the classroom topic (P1)
- **What is wrong.** The parent classwork payload has title, course, due date and two statuses, no performance (`classroom-sync.ts:2247-2262`). The practice chip is Not started, In progress or Complete (`components/classroom-sync/bits.tsx:191-205`). Objective coverage is teacher only (`apps/web/src/lib/api/objective-coverage.ts:3,185`). Weekly highlights count lessons and mastered skills with no link to the class plan (`services/family-svc/src/routes/weekly-highlights.ts:19-37`). The session card shows the content generator, not the curriculum source (`components/parent/views/LessonShellSummaryCard.tsx:66-70`).
- **Who.** Every parent whose teacher uses Aivo.
- **Fix direction.** A per-subject "This week in class" result on Progress: the class goals, then did it alone, with a prompt, shown how, not yet observed, with who observed and when, a table, and a distinct unavailable state. Reuse the support-level bar in `parent-progress.html`.
- **Lane.** Devin (a parent read of objective evidence), Codex.

### PJ-10. "This week in class" is buried and absent from Home (P1)
- **What is wrong.** Neither `components/parent/ParentHomeV2.tsx` nor `apps/mobile/src/screens/ParentHome.tsx` refers to curriculum, classwork or weekly plans (no match). The class plan sits on tab 6 and the classwork on tab 7 of 13 (`LearnerTabs.tsx:9-23`). The only "lessons follow" statement is in a card's reason line (`en.json` `parent.curriculum.effectiveSources.reason`).
- **Who.** All parents.
- **Fix direction.** Place per section 1 (D15 placement). Home shows the week per subject with source and "as of".
- **Lane.** Codex, Antigravity.

### PJ-11. Choosing between two weekly plans is one tap and changes the plan in force (P1)
- **What is wrong.** "Use the newer plan" and "Keep the existing plan" call the resolve route directly (`WeeklyPlanConflict.tsx:66-75,89-112`; mobile `CurriculumWeeklyPlans.tsx:380-390,695`). D15 requires a confirmation that states what will change. The choice is made without knowing who wrote either plan (PJ-3).
- **Who.** Parents with two tutors' plans in one week.
- **Fix direction.** Confirmation naming both plans, their authors, the week and which goals lessons will follow.
- **Lane.** Codex (web), Antigravity (mobile).

### PJ-12. Mobile parity gaps on the parent journey (P1)
- **What is wrong.** School and subject sources can be set only on the web (`apps/mobile/src/components/CurriculumTab.tsx:226,275,294`). There is no home-curriculum flow. `ParentClasswork` has no entry point: it is reached only by a web URL through route parity (`routeParity.ts:207-210`; no `navigate("parent-classwork")` anywhere). When classroom sync is off, as in production, it shows a generic error with retry (`components/mobile-parent/index.tsx:281-295`), while web shows "The school classroom isn't connected" (`app/parent/learners/[learnerId]/classwork/page.tsx:27-31`). Its freshness line is 12 px (`ParentClasswork.tsx:105`).
- **Who.** Parents who use the phone.
- **Fix direction.** Give mobile the school editor and the home-curriculum flow, a classwork entry from the learner screen, and the `isClassroomSyncDisabled` state.
- **Lane.** Antigravity.

### PJ-13. Caregivers are served school-plan data but have no screen (P1)
- **What is wrong.** The hub admits a caregiver with a curriculum grant, read only (`curriculum-hub.ts:266-279,493`), and so do effective sources (`curriculum-effective-sources.ts:150-158,369`) and the classwork mirror (`classroom-sync.ts:13-17,1930-1940`). No `app/caregiver/**` route shows any of it, and `/parent/**` refuses caregivers (`app/parent/layout.tsx:9`). Mobile renders `ParentClasswork` for a caregiver (`App.tsx:543`) with no way in; whether a caregiver reaches the mobile Curriculum tab is not confirmed.
- **Who.** Caregivers with a grant.
- **Fix direction.** Owner decides what caregivers see (question 5); then show it in the one family shell as a read-only destination, absent when the grant does not cover it.
- **Lane.** Lead, Codex, Antigravity.

### PJ-14. No approved sample covers the journey, and the screens diverge from D1 (P1)
- **What is wrong.** No sample exists for the Curriculum tab, weekly plans, home curriculum, classwork or holiday plan (section 1). Divergences beyond FA-8, FA-14, FA-16 to FA-18: Tailwind amber notices (`curriculum/page.tsx:253-256,272-276`; `ParentHomeCurriculumFlow.tsx:312`; `WeeklyPlanConflict.tsx:80-86`), a blue receipt (`ParentHomeCurriculumFlow.tsx:422-431`), emerald and amber dots and chips (`classwork/page.tsx:47`; `bits.tsx:155-199`); violet in several places on one screen (`ParentHomeCurriculumFlow.tsx:350,380,394`; `SchoolAffiliationForm.tsx:459-460`; `bits.tsx:198`); 12 px text for content (14 uses in `curriculum/page.tsx`, 12 in the home flow, 18 in `HolidayPlanClient.tsx`); 32 px and 40 px targets (`ParentHomeCurriculumFlow.tsx:350,440,452,486,496,626`). ParentShell and its logo frame the web tab (`app/parent/layout.tsx:15`).
- **Who.** All parents on these screens.
- **Fix direction.** Phase A samples for a "School plan" view and "This week in class" card at four widths and in Arabic; then rebuild on primitives and tokens.
- **Lane.** Codex; Lead for the sample gate.

### PJ-15. A failed request read is shown as "No school connected yet" (P1)
- **What is wrong.** Web uses `requests.data ?? []` and shows the empty state when no school is set and the list is empty (`curriculum/page.tsx:91,94-95,222`). A failed read therefore hides open requests and shows "Connect a school". Mobile does the same (`CurriculumTab.tsx:176-179,220`). This is the FA-5 class on a screen FA-5 did not list.
- **Who.** Parents with an open request when family-svc is degraded.
- **Fix direction.** Treat the requests read like the hub read: unavailable with retry, never empty.
- **Lane.** Codex (web), Antigravity (mobile), under Phase 0 item S3.

### PJ-16. Curriculum notices to parents are English only (P1)
- **What is wrong.** The `curriculum_update` email copy is English sentences built in code, with Nunito and slate `#64748B` and emoji (`services/comms-svc/src/lib/templates.ts:436-449,536-552`); the subject name comes from an English map and no locale is sent (`services/family-svc/src/lib/curriculum-notify.ts:39-58,90-100`). It also says "lessons now follow what their class is working on" (`templates.ts:446`). The in-app row stores an English sentence with the raw subject code, for example "Your social_studies curriculum request was accepted" (`curriculum-requests.ts:520-528`); whether the notifications view localises it is not confirmed.
- **Who.** Non-English families.
- **Fix direction.** Template keys and parameters in ten locales, the document layout of BRIEF 3.9, and a typed in-app notice rendered from the catalogue.
- **Lane.** Devin.

### PJ-17. Academic years are hard-coded (P2)
`CurriculumRequestComposer.tsx:24,98` and `SchoolAffiliationForm.tsx:45-46` offer 2025-2026 to 2027-2028 with 2026-2027 as default. They go stale next school year. Derive from today in the learner's time zone. Lane: Codex.

### PJ-18. Dates ignore the user's locale and time zone (P2)
`classwork/page.tsx:38-39` and `bits.tsx:151` use the browser locale; mobile uses the device locale (`ParentClasswork.tsx:50-51`, `CurriculumTab.tsx:75-79`). Parent publish defaults the start date to the UTC day (`curriculum-workspace.ts:3162-3165`). Use the app locale and the learner's zone. Lane: Codex, Antigravity, Devin.

### PJ-19. Tab and chip semantics (P2)
`LearnerTabs.tsx:77-95` gives links `role="tab"` inside a `tablist` without tab panels or arrow keys. `ProviderChip` is `aria-hidden` with only a `title`, so screen readers never hear the provider (`bits.tsx:116-131`). Lane: Antigravity.

### PJ-20. The classwork tab is always present, and a refusal reads as an error (P2)
The tab shows for every parent (`LearnerTabs.tsx:16`) though classroom sync is off in production, so it always says "not connected". A 403 for a co-parent or caregiver renders the generic error, not no-permission (`classwork/page.tsx:27-31`). Show the tab only where a connection exists; render permission separately. Lane: Codex, Lead.

### PJ-21. Mobile week entry is free text (P2)
The composer asks for "Any day in that week, written as YYYY-MM-DD" (`apps/mobile/src/messages/en.json`, `mobile.pages.parentCurriculum.weekly.composer.weekHint`). Use a date picker in the user's calendar. Lane: Antigravity.

### PJ-22. The web hub makes a call that always fails for parents, and tests hide it (P2)
`ParentWeekSources.tsx:85` calls teacher-only `/api/teacher/learning-contexts` (`weekly-plans.ts:479`) on every parent load, a guaranteed 403. The unit tests mock a parent learner context as success (`ParentWeekSources.test.tsx:58,70,180,621-624`). Replace with a server capability on the plan list. Lane: Antigravity, Devin.

## 3. What must stay

- One composite hub read with a ten-state truth model computed on the server, honest resolver-down and partial banners, and "detail unavailable" instead of a fake timeline (`curriculum-hub.ts:1-46`; `curriculum/page.tsx:249-258,451-462`).
- Effective sources: one server answer per subject per week, "unknown" never "none" when the resolver fails, coming-next kept out of this week, and the plan in use from the server's `inUse` (`curriculum-effective-sources.ts:17-24`; `lib/effective-sources.ts:188-212,225-229`).
- Revision-bound writes with `revision_conflict`, explicit two-plan conflict choice, honest needs-correction and unreadable-file states, bounded polling (`weekly-plans.ts:30-45`; `ParentWeekSources.tsx:116-126`).
- The request composer's honesty: success only when saved and emailed, a separate delivery-failed warning, seat limit and rate limit states (`CurriculumRequestComposer.tsx:3-9`; `curriculum/page.tsx:147-167`).
- Server enforcement that a school child keeps the school plan, and that parsed is not published (`parent-home-curriculum-eligibility.ts`; `packages/aivo-intelligence-contracts/src/instructional-target.ts:12-23`).
- The shared display adapters that keep raw codes off the page on web and mobile (`apps/web/src/lib/curriculum/display`, imported by `CurriculumTab.tsx:17-24`).
- The classwork view's plain language and freshness line, and the web "not connected" state (`classwork/page.tsx:16-40`).
- Ten-locale parity of `parent.curriculum` (271 keys), `parent.classwork`, `parent.holiday`, `integrations.classroomSync` and the mobile overlay `mobile.pages.parentCurriculum` (94 keys): no key missing in any locale.
- The server-side `teacherAlignment` switch and its provenance in lesson targets (PJ-7 needs only a screen).

## 4. Questions for the owner

1. O16 (2026-11-15) kept weekly-plan creation teacher only. You now say parents can give Aivo the syllabus. Should a parent be able to enter or upload the school's weekly topics for a child in school? For homeschool only? For hybrid-home subjects?
2. If a parent's topics and the teacher's published plan disagree for the same week, which do lessons follow, and who is told? Today a learner-scope plan outranks a class plan (`lib/effective-sources.ts:147-158`) and the class teacher is not told.
3. Should the D15 Plan destination hold the school plan beside the IEP, or should school alignment live on Home and Progress only?
4. Is school authorisation enough for an LMS to feed a child's classwork to Aivo, or must the parent be notified or consent? (Counsel.)
5. What may a caregiver see of the school plan and classwork: nothing, read only, or what the grant names?
6. How does a consumer family tenant turn on the parent home curriculum, given it is a per-tenant override? And what should happen to a published home plan when the child enrols in a school (not confirmed in code)?

## 5. Counts

Findings: 22. P0: 4 (PJ-1 to PJ-4). P1: 12 (PJ-5 to PJ-16). P2: 6 (PJ-17 to PJ-22).

Journey steps: 14. Built: 2 (steps 3, 8). Partial: 3 (steps 1, 6, 12). Missing: 5 (steps 5, 9, 10, 11, 13). Dead code: 1 (step 2: dead on web, broken on mobile). Flag off in production: 3 (steps 4, 7, 14; step 7 is also dead code on mobile).
