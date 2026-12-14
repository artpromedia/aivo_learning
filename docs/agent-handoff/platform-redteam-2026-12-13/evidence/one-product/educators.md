# Educator workspaces review: teacher, therapist, school staff, providers, facilitators (web and mobile)

Head reviewed: `6749aab79` (integration branch, 2026-12-14), read-only. All paths are relative to the repository root unless they start with `app/` or `components/`, which are under `apps/web/src/`. Line numbers are ones I read on this head. Nothing was built or run; no screen was rendered live. Visual statements come from code, tokens and the four committed `w4` PNG goldens.

## 1. Summary

The colour tokens already resolve to D1 (the warm aliases in `packages/design-tokens/src/generated/tokens.css` now point at `#F9F8FE`, `#28233F`, `#5D5671`, `#6331C8`), the role shell carries the official logo, and the teacher and therapist homes are honest about failed reads. Most of what an educator touches, however, has not been rebuilt: CX3-2 ("Parent, teacher and therapist web on the new components", `docs/agent-handoff/platform-redteam-2026-12-13/handoff-codex.md:130`) has not started, and the page kits that style these screens (`TeacherPage`, `TeacherSurface.module.css`, `CarePage`, `StaffPage`) were last changed on 2026-11-30 and 2026-12-02, before D1 was approved. The most serious problems are about reach rather than paint. Counselors, paraprofessionals and case managers are sent to a home that refuses them, and the refusal's only button leads back to the same refusal (ED-1); interveners and school nurses can be provisioned but cannot sign in (ED-2). A teacher or therapist can meet up to seven different "homes" across three visual shells; several staff and provider homes have no inbound link at all, which leaves the therapist service-minutes workspace unreachable (ED-3, ED-4). Inside the screens: four or more competing page kits restyle shared components by matching their class names (ED-8); focus is shown in ink, violet or dark purple but never in the D1 blue `#1649AD` (ED-9); session and message times are rendered in UTC with English formatting (ED-10); the review queue prints raw JSON and raw learner IDs (ED-11); rosters are not real tables (ED-12); hard-coded English remains in PDFs, the adult workspace, the facilitator workspace and provider screens despite full catalogue parity (ED-13); and many controls are 36 px or smaller (ED-14). The approved therapist sample's goal data collection and the professional "propose a change" action have no web counterpart (ED-15).

## 2. Inventory

Theme column: "D1 tokens" means the screen renders inside `RoleAppShell` (`components/shell/RoleAppShell.tsx:28`, `theme-workspace bg-canvas text-ink`), whose tokens now resolve to D1 values. Logo column: "shell" means the official PNG through `AivoLogo` in `DesktopSidebar` or the topbar. i18n column: "catalogue" means strings come from next-intl keys (parity across all 10 locales checked: 2310 keys in the teacher, therapist, staffIep, teacherAdaptive, adultWorkspace and home namespaces, none missing).

| Route or screen | Purpose | Theme / tokens | Logo | Primitives or ad hoc | States covered | i18n | Mobile equivalent |
|---|---|---|---|---|---|---|---|
| `/teacher` | Teacher home: priorities, watchlist, syllabus line | D1 tokens; raw `amber-50/700` pill (`TeacherHomeV2.tsx:384`); `launch.css` own palette in the block above | shell | `TeacherHomeV2` + teacher kit; `LaunchEntry`, `PreparationInvites`, two `AdultWorkspaceEntry` links stacked above (`app/teacher/page.tsx:17-28`) | loading, error, partial (honest) | catalogue; `LaunchEntry` English | `TeacherHome` |
| `/teacher/students` | Roster and learner modal | D1 tokens, overridden by `TeacherSurface.module.css` | shell | teacher kit; div grid, not a table (`students/page.tsx:67-69`) | loading, empty, error | catalogue | nav maps to mobile `students` (screen not checked) |
| `/teacher/iep` | IEP list and create | D1 tokens + descendant overrides on the wizard (`teacher/iep/page.tsx:22`) | shell | ad hoc overrides of shared `IepCreateWizard` | loading, error, not enabled | catalogue | `TeacherIep`, `IepCreate` |
| `/teacher/messages` | Messages | D1 tokens | shell | shared `RoleMessages` | loading, empty, error | catalogue; times UTC/en (`RoleMessages.tsx:275,716`) | shared Messages |
| `/teacher/classroom-sync` | Class sync | raw `sky-800` (`classroom-sync/page.tsx:123`) | shell | teacher kit | states present | catalogue | `TeacherWeekly` |
| `/teacher/assignments`, `/quizzes`, `/gradebook`, `/syllabus`, `/calendar` | Classwork | raw emerald/amber (`quizzes/page.tsx:24-25`) | shell | teacher kit; gradebook is a div grid (`gradebook/page.tsx:65-98`) | loading, empty, error; zero fallbacks | catalogue; dates UTC/en | `TeacherAssignments`, `TeacherQuizzes`, `TeacherGradebook`, `TeacherSyllabus`, `TeacherCalendar` |
| `/teacher/review-queue` | Review AI-scored work | D1 tokens | shell | teacher kit; raw JSON in `<pre>` | loading, empty, error | catalogue; browser-locale dates | web hand-off (`registry.ts:312`) |
| `/teacher/reports` | Report list, PDF | D1 tokens | shell | teacher kit | KPIs render nothing on error | PDF English (`reports/page.tsx:82-91`) | `RoleReports` |
| `/teacher/settings` | Settings | D1 tokens | shell | ad hoc `Toggle` 24 px tall (`TeacherSettingsClient.tsx:15,32`) | not checked | catalogue | nav maps to mobile `settings` |
| `/teacher/implementation` | Implementation inbox | D1 tokens | shell | teacher kit | not checked in depth | catalogue | `TeacherImplementation` |
| `/teacher/students/[id]/adaptive` | Learner adaptive record | D1 tokens | shell | mixed | not checked in depth | catalogue | not verified |
| `/therapist` | Therapist home | D1 tokens, ink focus (`CarePage.tsx:28`) | shell | `TherapistHomeV2` | loading, error, partial (honest) | catalogue | `TherapistHome` |
| `/therapist/caseload` | Caseload | D1 tokens | shell | `CarePage`; list, not table | scope states; caseload read failure not surfaced | catalogue; raw enum text (`caseload/page.tsx:151`) | nav maps to mobile `clients` (screen not checked) |
| `/therapist/sessions` | Schedule and session notes | raw amber/emerald/rose (`sessions/page.tsx:236,277`) | shell | `CarePage` + `Modal` | loading, error, notes error | catalogue; times UTC/en | `TherapistSessions` |
| `/therapist/goals`, `/notes`, `/reports`, `/access` | Goals (read only), notes, reports, access | D1 tokens | shell | `CarePage` | honest progress (not measured shown as such) | catalogue; report PDF English (`therapist/reports/page.tsx:52`) | `TherapistGoals`, `TherapistNotes`, `RoleReports`, `TherapistAccess` |
| `/therapist/clients/[id]/adaptive` | Client adaptive record | D1 tokens | shell | mixed | not checked in depth | catalogue | `AdaptiveCare` (mobile) |
| `/staff/teacher`, `/staff/caseload`, `/staff/provider` | Staff homes | D1 tokens + `StaffPage` kit; raw amber/red (`StaffHomeChrome.tsx:71,116`) | shell | `StaffPage` ("Warm-system page kit", `StaffPage.tsx:4`) | partial-read banner, skeleton (hidden from AT), not enabled | catalogue + English in `ProviderHome.tsx:127,131,141,198-199` | none |
| `/staff/me/caseload`, `/staff/teacher/adaptive` | Case manager centre; class adaptive overview | `StaffPage` | shell | `StaffPage` | not checked in depth | catalogue | none |
| `/providers/me/services` | Service minutes, make-up ledger | `iep-canonical` (347 hex across 16 files of that folder) | shell | `ProviderWorkspace` ad hoc | not checked in depth | English denial (`providers/me/services/page.tsx:28`) | none |
| `/iep/family-requests`, `/iep/recommendations` | IEP queues | D1 tokens | shell (`(iep-workspace)/layout.tsx:16-29`) | IEP components (other reviewer) | not checked here | catalogue | none |
| `/adult-workspace` | Third workspace (roster, school support team, guardian requests) | forest palette in `workspace.module.css:1,21,34` (43 hex) | own header with `AivoLogo` | own CSS module, own nav | status line | English labels (`AdultScreen.tsx:70-76,108,114-115,119,125,127`) | `AdultJourneyWorkspace` (English labels, `adultJourney/AdultJourneyWorkspace.tsx:50-56`) |
| `/facilitator` | Community facilitator workspace | 70 hex, `#5b3df5` not a token (`FacilitatorWorkspace.tsx:147,181`) | own header `AivoLogo` (`:146`) | ad hoc | loading, error (raw server text) | none; title "AIVO Learning" (`app/facilitator/page.tsx:6`) | `FacilitatorHome` |
| `/student/[id]/plan` | Student-facing plan reached by staff | no layout | none | ad hoc | denial | English denial (`student/[learnerId]/plan/page.tsx:23`) | none |
| `/console/pilot-monitor` | Internal pilot monitor | not reviewed for D1 | not checked | ad hoc | not checked | no `useTranslations` in the 659-line client | none |

## 3. Findings

### ED-1. Counselors, paraprofessionals and case managers are sent to a page that refuses them, and its only button loops back

- **What is wrong.** `roleHome` sends `paraprofessional` to `/teacher` and `counselor` and `case_manager` to `/therapist` (`apps/web/src/lib/auth/roles.ts:25-31`). Those layouts admit only `["teacher"]` (`app/teacher/layout.tsx:8`) and only `["therapist"]` (`app/therapist/layout.tsx:9`), with a plain `includes` check (`lib/auth/session.ts:369-373`). The denied page's action is "Go to my dashboard" with `actionHref={roleHome(user.role)}` (`components/shell/RoleDenied.tsx:17-20`), which is the page that just refused them. Settings resolves to `/teacher/settings` and `/therapist/settings` (`roles.ts:56-57`), also refused. The denial body also tells them "You're signed in as Teacher/Therapist" because `roleLabelKey` maps these roles to those labels (`roles.ts:71-75`). District admins can provision all three roles (`services/identity-svc/src/routes/district.ts:1305-1316`). Only the `(staff)` routes admit them (`app/(staff)/layout.tsx:11-18`), and nothing on the denied page leads there.
- **Who.** Every counselor, paraprofessional and case manager on web. I did not verify whether such accounts exist in production, or how the mobile app routes them.
- **Severity.** P0 (blocked).
- **Fix direction.** Decide where each role belongs (see questions), then either admit the role in the matching layout with a scoped nav or give it its own home. `RoleDenied` must never link to the route that denied the user; when no permitted home exists, offer sign out and a help contact only. Add an E2E test per provisionable role that signs in and lands on a permitted page.
- **Lane.** lead (role policy and test), Devin (RBAC contract), Codex (denied page).

### ED-2. Interveners and school nurses can be provisioned but cannot sign in

- **What is wrong.** `INTERVENER` and `SCHOOL_NURSE` are allowed provisioning roles (`services/identity-svc/src/routes/district.ts:1314-1315`) but are absent from the web `ROLE_MAP` (`apps/web/src/lib/auth/identity.ts:12-28`), so `mapIdentityRole` throws a hard-coded English message (`identity.ts:34-39`). Failing closed is correct; offering a role that can never work is not.
- **Who.** Deafblind interveners and school nurses, both central to the special-education audience.
- **Severity.** P0 (blocked).
- **Fix direction.** Either stop offering these roles at provisioning until they have a home, or map them to a scoped workspace. Translate the message.
- **Lane.** lead (decision), Devin (identity contract).

### ED-3. Too many homes and shells; three staff homes and the class adaptive overview are orphans

- **What is wrong.** A teacher can meet `/teacher`, `/staff/teacher`, `/staff/caseload`, `/staff/me/caseload`, `/staff/teacher/adaptive`, `/teacher/implementation` and `/adult-workspace`, in three visual shells (role shell with teacher kit, role shell with `StaffPage`, and the forest `adult-workspace` shell). The nav registry says plainly that "role-keyed web shells (NavGroup) do not render this group yet" for the staff rows (`packages/nav-registry/src/registry.ts:526-529`, rows `540-596`). A repository search found no inbound link to `/staff/teacher`, `/staff/caseload` or `/staff/provider`; `/staff/teacher/adaptive` is linked only from its own reports page's back link (`components/teacher-adaptive/TeacherReportScreen.tsx:47`). IEP entry for a teacher is duplicated between `/teacher/iep` and `components/staff-iep/TeacherHome.tsx`. The w4 accessibility goldens test the orphan routes rather than the homes educators land on (`e2e/tests/ui/aivo-redesign-w4-a11y.ui.spec.ts:15-18`), and all four PNGs still show the pre-D1 warm theme. (The real homes do have axe contrast checks in `e2e/tests/ui/role-home-captures.ui.spec.ts:263`.)
- **Who.** All teachers and therapists; anyone maintaining the tests.
- **Severity.** P1.
- **Fix direction.** One home per role. Fold the useful parts of the staff homes (due-date queue, provider minutes) into `/teacher` and `/therapist`; redirect or retire the orphans; point the w4 suite at the real homes and regenerate its goldens after CX3-2.
- **Lane.** lead (route retirement, tests), Codex (merged homes).

### ED-4. Therapists cannot reach the service-minutes workspace; two session systems coexist

- **What is wrong.** `/providers/me/services` (service minutes and make-up ledger in `components/iep-canonical/ProviderWorkspace.tsx`) is linked only from `ProviderHome` (`components/staff-iep/ProviderHome.tsx:169,271`), which is mounted at the orphan `/staff/provider` (ED-3). The therapist nav offers `/therapist/sessions` instead (`registry.ts:351`), which records free-text notes against family-service sessions and has no minutes, duration against the IEP prescription, or make-up count. The page itself refuses non-providers in English (`app/(staff)/providers/me/services/page.tsx:28-31`) with an action to `/`.
- **Who.** Therapists and related-service providers; case managers who rely on minutes for compliance.
- **Severity.** P1.
- **Fix direction.** Owner to name the canonical session record. Then one "Sessions" destination: schedule, log delivery and minutes against the prescription, note, make-up.
- **Lane.** lead (decision), Devin (contract merge), Codex (screen).

### ED-5. The learner record is scattered and partly unreachable

- **What is wrong.** The roster modal offers only "student work" (`app/teacher/students/page.tsx:126`) and two links into the third shell (`:123-124`). The per-learner adaptive page is linked only for learners listed by the oversight exceptions block (`components/oversight/ClassOversightExceptions.tsx:50`, mounted at `students/page.tsx:103`) and from orphan staff screens. No IEP, progress or assessment link starts from a learner. For therapists, `/therapist/clients/[learnerId]/adaptive` is reached only from a notification deep link (`services/recommendation-svc/src/services/recommendation-notifier.ts:176-177`); I found no in-app link.
- **Who.** Teachers and therapists looking up one learner.
- **Severity.** P1.
- **Fix direction.** One learner record per role with tabs (Overview, Plan, Progress, Work, Supports, Adaptive), opened from roster or caseload rows.
- **Lane.** Codex.

### ED-6. The `/adult-workspace` third shell is still in the old forest palette with English chrome

- **What is wrong.** `components/adult-workspace/workspace.module.css:1` sets `color: #143f35; background: #f4f6f1`; primary buttons are `#6836aa` (`:21`); focus is `#55278b` (`:34`). `AdultScreen.tsx` hard-codes "Overview", "My roster", "School support team", "Goals and notes" (`:70-76`), "Skip to workspace" (`:108`), "Back" and "My home" (`:114-115`), "Loading workspace…" (`:119`), "Phone navigation" (`:125`), "Menu" (`:127`) and " (required)" (`:46,54`). `AdultWorkspace.tsx:148` hard-codes "Workspace paused...". It is reached from the teacher home (`app/teacher/page.tsx:21-24`), the therapist home, the roster modal and `InviteParentModal.tsx:18`. The mobile adult journey has the same English labels (`apps/mobile/src/adultJourney/AdultJourneyWorkspace.tsx:50-56`).
- **Who.** Teachers and therapists who follow those links; every non-English user.
- **Severity.** P1.
- **Fix direction.** Owner to decide whether this surface survives (question 3). If it does, render it inside the role shell with primitives and catalogue strings; if not, move its screens into the learner record (ED-5).
- **Lane.** Codex (web), Antigravity (mobile).

### ED-7. The facilitator workspace is entirely ad hoc

- **What is wrong.** `components/facilitator/FacilitatorWorkspace.tsx` has 70 hex values, uses `#5b3df5` (not a token) for actions (`:181,210,316`) and chips (`:147,233`), and has no translation calls. It shows raw server error text (`:79,87,124,132`). The roster table uses English Title Case headers without `scope` (`:335-342`). The check-in "drawer" is an inline section whose Close button is `px-3 py-1.5 text-xs` (`:255-260`). The page title ends in "AIVO Learning" (`app/facilitator/page.tsx:6`), not the brand casing, and uses a dash character the copy rules avoid.
- **Who.** Community facilitators (non-profit and foundation programmes).
- **Severity.** P1.
- **Fix direction.** Rebuild on the role shell and primitives; catalogue strings; map server errors to user messages.
- **Lane.** Codex.

### ED-8. Four or more page kits, and restyling by matching other components' class names

- **What is wrong.** Educator screens use `TeacherPage` plus `TeacherSurface.module.css`, `StaffPage`, `CarePage`, `RoleHomeShell`, the `adult-workspace` CSS module, inline facilitator styles and `launch.css`. `TeacherPage.tsx:7-8` still describes itself as "warm adult system ... forest focus outline". `TeacherSurface.module.css` restyles shared components by selector: `[class~="bg-violet-600"]` (`:32`), `[class*="text-violet-"]` and `text-primary` (`:44`), selected tabs (`:47-52`), small text (`:53`). `app/teacher/iep/page.tsx:22` overrides the shared wizard with descendant selectors (`[&_.bg-primary]:bg-action` and more). `app/(staff)` imports no primitives. `TeacherPage.tsx`, `TeacherSurface.module.css` and `CarePage.tsx` were last changed in `c2a14dace` (2026-11-30); `StaffPage.tsx` in `92359b8d1` (2026-12-02).
- **Who.** All educators (inconsistency between screens); engineers (any primitive change can be silently undone or mangled by the selectors).
- **Severity.** P1.
- **Fix direction.** CX3-2: rebuild on the CX2-2 primitives and the shared admin parts (ED target section); delete the selector overrides rather than adapt them.
- **Lane.** Codex.

### ED-9. Focus is shown in three colours, none of them the D1 blue; one note field has a near-invisible ring

- **What is wrong.** D1 sets focus to `#1649AD` (`DECISIONS.md:47`); the adult register specifies `4px solid #1649AD` (`design_handoff_aivo_studio_v15/Prototype/adult/adult-register.json:22`). Teacher screens use a 2 px ink outline and remove ring shadows (`TeacherSurface.module.css:14-18`, `box-shadow: none`); therapist screens set the ring to ink (`CarePage.tsx:28`); shell and shared parts use violet `ring-primary` (`RoleDenied.tsx:25`); the teacher home mixes `ring-ink` and `ring-primary` within a few lines (`TeacherHomeV2.tsx:390,443`); the adult workspace uses `#55278b`. The therapist session note `textarea` sets `outline-none` and shows only `ring-4 ring-action/15`, ink at 15 percent, plus a border darkening (`app/therapist/sessions/page.tsx:274`).
- **Who.** Keyboard and switch users.
- **Severity.** P1.
- **Fix direction.** One focus token (`--access-focus`, `#1649AD`), applied by the primitives; remove per-kit overrides.
- **Lane.** Codex (tokens and primitives), Antigravity (keyboard verification).

### ED-10. Times and dates are shown in UTC and in English

- **What is wrong.** Every helper in `apps/web/src/lib/time.ts` defaults to `locale = "en"` and formats with `timeZone: "UTC"` (`:9`, `formatDate :12-15`, `weekdayShort :26-29`, `formatTime :64-67`), described as "UTC, deterministic" (`:11`). Educator calls pass no locale: therapist sessions (`sessions/page.tsx:228,253,292`), teacher reports (`reports/page.tsx:51`), messages (`RoleMessages.tsx:275,716`). The review queue uses the browser locale instead (`review-queue/page.tsx:128,149`). Mobile hand-builds English "am/pm" times and uses `toDateString()` (`apps/mobile/src/screens/TherapistSessions.tsx:23-29`); the teacher calendar uses the device locale, not the app locale (`TeacherCalendar.tsx:17`). Unless the backend stores wall-clock times labelled as UTC (I did not verify), a 3 PM session in New York renders as 8 PM.
- **Who.** Every therapist and teacher outside UTC; every non-English user.
- **Severity.** P1.
- **Fix direction.** Confirm the time contract; format with the user's locale and time zone; name the zone on schedules.
- **Lane.** Devin (contract), Codex (web), Antigravity (mobile).

### ED-11. The teacher review queue shows raw JSON and raw learner IDs, with no confirm step

- **What is wrong.** The filter summary shows `learner=<id>` (`app/teacher/review-queue/page.tsx:38`); groups fall back to the raw learner ID (`:87`); the learner response is `JSON.stringify(it.response, null, 2)` in a `<pre>` (`:158`); the AI suggestion is `JSON.stringify(it.aiSuggestion)` (`:162`); the action notice is a plain `div`, not a live region (`:112`). The approved teacher sample shows an AI proposal card with "Confirm match" and "Decline" and a confirm step (`design/samples/2026-12-clean/teacher.html`); the queue has neither the card nor the step.
- **Who.** Teachers reviewing AI-scored work; screen-reader users.
- **Severity.** P1.
- **Fix direction.** Render responses as content; names or "learner" fallback; the proposal card with a named decider and a confirm step; `role="status"` on notices.
- **Lane.** Codex (screen), Devin (typed response shapes).

### ED-12. Roster and gradebook are not tables; the roster has no search, filter or sort

- **What is wrong.** The roster header is a `div` styled as a table header (`students/page.tsx:67-69`, `TEACHER_TH` at `TeacherPage.tsx:40`). The gradebook is a `div` grid whose rows are buttons (`gradebook/page.tsx:65-98`); subject names appear only truncated with a `title` tooltip (`:70`); trend is an arrow glyph with an English hover title (`:138`). The caseload is a list with no column structure. The facilitator table lacks `scope` (ED-7).
- **Who.** Screen-reader users lose header association; everyone with a large class loses search.
- **Severity.** P1.
- **Fix direction.** The Queue pattern from `admin-dashboards/BRIEF.md` (count tiles filtering a real table, search, owner and status) using `TableHeader` and `CountTiles`.
- **Lane.** Codex, Antigravity (assistive-tech check).

### ED-13. Hard-coded English outside the catalogues

- **What is wrong.** Catalogue parity is complete, so the gaps are in code: teacher PDF lines "Student:", "Grade:", "Data as of:", "No IEP goals on file." (`app/teacher/reports/page.tsx:82-91`); therapist report "Data as of"/"Generated" (`app/therapist/reports/page.tsx:52`); `InviteParentModal.tsx:13`; `ProviderHome.tsx:127,131,141,198-199`; `providers/me/services/page.tsx:28`; `student/[learnerId]/plan/page.tsx:23`; `LaunchEntry.tsx:13` aria-label and the titles in `launch-routes.ts:14-18`; the identity error (ED-2); plus ED-6 and ED-7.
- **Who.** Educators using any of the nine non-English locales; Arabic users also get left-to-right English inside right-to-left pages.
- **Severity.** P1.
- **Fix direction.** Move to catalogue keys; add a lint for JSX text and string props in educator folders.
- **Lane.** Codex (web), Antigravity (mobile), lead (lint).

### ED-14. Many controls are below the 44 px adult target

- **What is wrong.** `TEACHER_COMPACT_BUTTON` is `min-h-[36px]` (`TeacherPage.tsx:20`), `TEACHER_ICON_BUTTON` is `size-9` (`:22`), `STAFF_QUIET_BUTTON` is `min-h-[36px]` (`StaffPage.tsx:22`); these three are used 22 times. Others: caseload "Open" link `px-3.5 py-1.5 text-xs` (`therapist/caseload/page.tsx:169`), partial-read retry (`StaffHomeChrome.tsx:77`), session modal footer button `py-2` (`therapist/sessions/page.tsx:256`), settings toggle `h-6 w-[42px]` (`TeacherSettingsClient.tsx:32`), facilitator Close (ED-7). The register requires 44 px (`adult-register.json:46`).
- **Who.** Educators on tablets, users with motor impairments.
- **Severity.** P1.
- **Fix direction.** Primitives enforce 44 px minimum; remove compact variants or give them a 44 px hit area.
- **Lane.** Codex.

### ED-15. The approved therapist data collection and the professional "propose a change" action have no web counterpart

- **What is wrong.** The approved samples show per-goal support-level data ("Did it alone", "Prompted", "Shown how") with "View data table", and state that an AI suggestion cannot change a therapy goal (`design/samples/2026-12-clean/therapist.html`, `therapist-progress.html`). The V2 prototype gives teachers and therapists a "Review proposal" draft that a parent decides (`design_handoff_aivo_studio_v15/Prototype/adult/support.js:116,130`). On web, `/therapist/goals` is read-only and the session modal collects only a free-text note (`therapist/sessions/page.tsx:267-274`, whose `<label>` is not associated with the field).
- **Who.** Therapists; parents who would receive proposals.
- **Severity.** P1.
- **Fix direction.** A data-entry pattern per goal with an accessible table alternative; a "propose a change" flow with a named decider. Needs a contract for trial data.
- **Lane.** Devin (contract), Codex (screens), Antigravity (mobile).

### ED-16. Learner names and free-text flags appear on home queues

- **What is wrong.** The teacher home inbox titles rows `${s.name} · ${tag}` (`components/teacher/TeacherHomeV2.tsx:312`); the staff teacher home prints `student.flag.note` raw (`components/staff-iep/TeacherHome.tsx:165`). D14 rule 9 forbids named learners on admin homes (`admin-dashboards/BRIEF.md:74`); whether it applies to educators is undecided.
- **Who.** Learners (privacy on shared or projected screens); teachers.
- **Severity.** P2 pending the owner's answer (question 1).
- **Fix direction.** If the rule extends, show counts on the home and names one click in.
- **Lane.** Codex; lead (decision record).

### ED-17. Type is small and has no muted level

- **What is wrong.** `text-xs` (12 px) is used for hints, headers and timestamps throughout (176 occurrences in `components/teacher`, 347 in `components/staff-iep`). `TEACHER_HINT` and `TEACHER_TH` use `text-ink-2` (`TeacherPage.tsx:31,40`), and `--fg-2` resolves to full ink, so secondary text is not muted. Inputs are 14 px on desktop (`TeacherSurface.module.css:23`, 16 px only under 640 px at `:73`), tables 14 px and headers 12 px (`:56-57`). Mobile therapist sessions use 12 and 14 px (`TherapistSessions.tsx:259-271`). The register sets body 16 px and metadata 14 px (`adult-register.json:35-36`).
- **Who.** All educators, especially with low vision.
- **Severity.** P2.
- **Fix direction.** 16 px body and inputs, 14 px metadata in `--access-muted`; no 12 px content text.
- **Lane.** Codex, Antigravity (mobile).

### ED-18. Raw palette colours and hex are not covered by the colour ratchet

- **What is wrong.** `packages/design-tokens/scripts/check-raw-colours.mjs:10-58` lists no educator production file and checks hex only, not Tailwind palette classes. Raw palette class counts: `components/teacher` 192, `components/staff-iep` 148, `app/therapist` 27, `app/teacher` 16. Examples: `TeacherHomeV2.tsx:384`, `therapist/sessions/page.tsx:236,277`, `StaffHomeChrome.tsx:71,116`. Hex: staff-iep 31 in 7 files, `TeacherHome.tsx:154` inline `#000`.
- **Who.** Consistency; status colours drift from tokens.
- **Severity.** P2.
- **Fix direction.** Status tones from tokens (`StatusPill`); add educator folders and palette classes to the ratchet.
- **Lane.** lead (CI), Codex.

### ED-19. Unknown values become zero; some failed reads render nothing

- **What is wrong.** `goalsCount ?? 0` (`therapist/caseload/page.tsx:161`), `scoredCount ?? 0` (`teacher/assignments/page.tsx:259`), `questionCount ?? 0` and `submissionCount ?? 0` (`teacher/quizzes/page.tsx:160`), `observationCount ?? 0` (`teacher/gradebook/page.tsx:93`). Teacher report KPIs render only on success, so an error shows an empty grid (`teacher/reports/page.tsx:28-32`). `PreparationInvites` returns `null` on a failed read (`components/prelearner/PreparationInvites.tsx:13,24`). On caseload, Retry reloads the caseload read when the scope read failed (`therapist/caseload/page.tsx:77-83`), while a failed caseload read is not shown at all.
- **Who.** Educators misled by "0 goals" or a silent gap.
- **Severity.** P2 (it contradicts the honest-state rule the homes already follow).
- **Fix direction.** "Not available" for missing values; `DashboardState` for failed reads; retry the read that failed.
- **Lane.** Codex, Devin (nullable fields).

### ED-20. Status and data time disappear on phones

- **What is wrong.** The session status chip is `hidden ... sm:inline-block` (`therapist/sessions/page.tsx:236`); the report "as of" date is `hidden ... sm:block` (`therapist/reports/page.tsx:44`).
- **Who.** Therapists on phones.
- **Severity.** P2.
- **Fix direction.** Wrap rather than hide; status as text plus icon.
- **Lane.** Codex.

### ED-21. Developer language in staff copy

- **What is wrong.** `apps/web/messages/en.json:28350` says the queue comes "from your live caseload reads" and that "each row carries the backend's own severity, never a blended score"; `:28367-28368` "Learners with IEP roles", "Flagged by the roster feed"; `:28338` "Case manager home" shown to teachers on `/staff/caseload`. The `:28350` string also joins its clauses with a long dash. Translations inherit the same meaning.
- **Who.** All staff.
- **Severity.** P2.
- **Fix direction.** Plain task language ("Due soonest first").
- **Lane.** Codex.

### ED-22. Navigation: 13 teacher destinations, no active item off-route, entry blocks above the greeting

- **What is wrong.** The teacher group has 13 destinations (`registry.ts:236-326`); desktop shows the first seven (`packages/nav-registry/src/index.ts:76-83`), putting Quizzes, Syllabus, Calendar, Review queue, Reports and Settings behind More. The register caps primary destinations at 5 (`adult-register.json:50`). `isActive` matches by route prefix (`components/shell/navPrimitives.tsx:32-42`), so no item is active on `/staff/*`, `/providers/*`, `/iep/*` or `/adult-workspace`. The teacher home stacks a launch block, invites and two workspace links above the greeting (`app/teacher/page.tsx:17-28`).
- **Who.** Teachers.
- **Severity.** P2.
- **Fix direction.** See target section; one nav source with at most five primary destinations; an explicit active destination for shared routes.
- **Lane.** Codex, lead (registry).

### ED-23. Tutor names beside subjects on the teacher home

- **What is wrong.** `TeacherHomeV2.tsx:343-344` renders `${subject} · ${tutor.name}`. The owner's "subject names only" answer was given for learner screens (`DECISIONS.md:159`); its reach to adult screens is not stated.
- **Severity.** P2 pending question 6. **Lane.** Codex.

### ED-24. Smaller accessibility and RTL gaps

- **What is wrong.** Staff `HomeSkeleton` is `aria-hidden` with no status text and `animate-pulse` without `motion-reduce` (`StaffHomeChrome.tsx:126-136`). Raw enum text on caseload (`therapist/caseload/page.tsx:151`, `relationship.replace(/_/g, " ")`). `ChevronRight` without RTL flip and a `span` styled as a button inside a link (`teacher/iep/page.tsx:89-92`). Physical direction classes: 28 in `components/teacher`, 30 in `components/staff-iep`.
- **Severity.** P2. **Lane.** Antigravity (assistive tech, RTL), Codex.

### ED-25. The approved adult samples type the brand

- **What is wrong.** `design/samples/2026-12-clean/teacher.html:5`, `therapist.html:5` and `therapist-progress.html:5` render `<span class="aivo-mark">...Aivo</span>`, a typed wordmark, which the logo decision forbids (`DECISIONS.md:104`, `handoff-codex.md:119`). `scripts/ci/check-official-logo.mjs` checks learner samples and headers only. Production educator screens use the official PNG correctly.
- **Severity.** P2 (evidence, not production). **Lane.** Codex (samples), lead (extend the logo check to adult samples and shells).

## 4. What is right today and must stay

- Tokens resolve to D1 for every screen inside `RoleAppShell`; mobile `theme.ts` uses the same values. Rebuilds should consume tokens, not re-declare them.
- The official logo through `AivoLogo` in the desktop sidebar, small-screen topbar and tablet rail, with translated alt text; mobile adult header uses `AivoWordmark` (`apps/mobile/App.tsx:585-595`).
- One navigation source (`@aivo/nav-registry`) with phone and tablet parity and named web hand-offs (`registry.ts:312`).
- Honest states: `TeacherHomeV2` never shows 0 over a failed count; `TherapistHomeV2` shows partial data and hides mastery; `TeacherStatePanel` covers loading, empty, error and offline; progress shows "not measured" instead of an invented value (GL-F05); `formatTimeRange` refuses to fabricate an end time (`lib/time.ts:41-46`). Keep these behaviours through the rebuild.
- Idempotent session-note saving and the notes-error state on therapist sessions.
- Catalogue parity across all 10 locales for every educator namespace.
- `RoleMessages` shows who is in a conversation.
- `PermissionDenied` and `NotEnabledState` as patterns (the loop in ED-1 is a routing problem, not a component problem).
- Mobile `useData` loading, empty and error handling; teacher and therapist modes on mobile are broad and mostly translated.
- Axe contrast checks on the real teacher and therapist homes (`role-home-captures.ui.spec.ts:263`).

## 5. Target under D1

**One shell.** `RoleAppShell` for every educator role, official logo, page `#F9F8FE`, white 1 px bordered cards, ink text, `--access-muted` metadata, ink primary actions, violet only for brand and one emphasis per screen, Inter, content max 1160 px. No second or third shell (`adult-workspace`, facilitator header, unshelled student plan).

**Destinations (at most five primary, same on web and phone).**

- Teacher: Today (one queue of work due: reviews, IEP tasks, family requests, sync exceptions), My class (roster table and the learner record), Classwork (assignments, quizzes, gradebook, syllabus as tabs), Review (AI proposals and student work), Messages. Reports, Calendar and Settings in the account menu. The approved sample's three items (My class, Progress, Syllabus review) fit inside this.
- Therapist: Today, Caseload (table and the learner record), Sessions (schedule, delivery and minutes against the prescription, note, make-up: one system), Goals and data (data entry by support level with a data table; propose a change), Messages. Reports, Access and Settings in the account menu.
- Support roles (counselor, paraprofessional, case manager, intervener, nurse): one of these two shells with a scoped nav, or their own, per the owner's answer. Facilitator: the same shell with Today, Learners, Check-ins, Messages.

**Screens built from shared parts.** CX2-2 primitives plus the `packages/admin-ui` parts (`CountTiles`, `TableHeader`, `StatusPill`, `AttentionStrip`, `DashboardState`, `SourceLine`, `Tabs`, `Board`), widened in charter for educators if the owner agrees. Patterns: Queue (count tiles filter a real table with search, owner, status), Schedule, Record (tabs), Data entry, Proposal (AI or professional proposal card naming who decides, with a confirm step and an undo or decline path). Retire `TeacherPage`, `TeacherSurface.module.css`, `StaffPage`, `CarePage`, the `adult-workspace` CSS and `launch.css`; no selector overrides of shared components.

**Rules.** Focus `#1649AD` outline from the primitives. Body and inputs 16 px, metadata 14 px, nothing smaller for content. Targets at least 44 px. Status as text plus icon from tokens, never colour alone, never hidden on phones. Every figure names its source and time, on phones too. Failed read is never zero or blank. No raw JSON, IDs or enum strings. Dates and times in the user's locale and time zone, zone named on schedules. Logical properties for RTL. Every string from the catalogue, PDFs included. Learner names on homes only as the owner decides. Mobile follows the registry; web hand-off only where named.

## 6. Open questions for the owner

1. Does D14's "no named learner on a home" apply to teacher and therapist homes, and to the projected Teach screens? (I did not verify whether Teach mode is projected in classrooms.)
2. Where do counselors, paraprofessionals, case managers, interveners and school nurses belong: teacher shell, therapist shell, or their own homes? Should interveners and nurses stay provisionable before that exists?
3. Does `/adult-workspace` remain a separate surface, or do its screens move into the learner record?
4. May `packages/admin-ui` be widened (and renamed or re-chartered) for educator workspaces?
5. Is 14 px body text acceptable for dense professional tables, or does 16 px hold everywhere?
6. Does "subject names only" (D12) also apply to adult screens such as the teacher home syllabus line?
7. Which therapy session record is canonical: family-service sessions with notes, or IEP service deliveries with minutes? Should provider minutes and IEP tasks exist on mobile?
8. Is the teacher sample's three-item sidebar the intended full navigation, or an excerpt?
