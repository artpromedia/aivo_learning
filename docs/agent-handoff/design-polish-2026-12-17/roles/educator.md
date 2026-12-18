# Role review: teachers and school staff (web and phone)

Teacher, therapist, case manager, counselor, paraprofessional and community facilitator. Read at `5acd13a7` with `AIVO_FEATURE_ONE_PRODUCT_EDUCATOR`, `_IEP`, `AIVO_FEATURE_IEP_CANONICAL_CUTOVER`, `AIVO_FEATURE_ADULT_EXPERIENCE_V2` and the classroom-sync switches assumed on. `W/` is `apps/web/src/`, `M/` is `apps/mobile/src/`. D18 covers Aivo's own staff, not school staff, so no approved sample covers these screens beyond D1 and D15. The lead re-read EDU-01 and EDU-02 and confirms them, and captured the teacher, therapist and case-manager homes locally with the switch off and on (`../evidence/roles/`).

Not read in depth: the therapist `iep-input` screen, the facilitator check-in flow, and what phone users with the case manager, counselor or paraprofessional role see.

## Journey map

**Teacher (web).** `/teacher` (`W/lib/auth/roles.ts:24`) → `TeacherHomeV2`, preceded by `LaunchEntry`, `PreparationInvites` and two underlined links to `/adult-workspace` (`W/app/teacher/page.tsx:19-27`). `EducatorShell` puts five items in a floating top bar (Today, My class, Classwork, Review, Messages; `W/components/teacher/EducatorShell.tsx:28-34`) and everything else in the avatar menu: IEP, Classroom sync, Gradebook, Quizzes, Syllabus, Calendar, Reports, Settings, Accessibility, Support (`:45,119-131`). The class is `/teacher/students` (`RosterTable`); one learner opens as a modal (`TeacherStudentsClient.tsx:110-170`). Assign and plan: `/teacher/assignments`, `/quizzes`, `/gradebook`, `/syllabus`, `/classroom-sync`, `/teach`, all in `EducatorShell`. **IEP:** `/teacher/iep` sits in the teacher shell, then hands off to `/learners/:id/iep` (`CaseFrame`), `/create`, `/ingestion`, `/readiness`, `/meetings/:id`, `/notices/:id` and `/staff/iep/:id/*`, all in `RoleAppShell`, a sidebar with 13 destinations.

**Teacher (phone).** Home, My class, IEPs, Messages, More; Review opens the web.

**Therapist.** `/therapist` → `TherapistHomeV2` in `EducatorShell` (Today, Caseload, Sessions, Goals & data, Messages); Notes, Reports, Access, Settings in the avatar menu. IEP pages use `RoleAppShell` with 9 destinations. Service logging (`/providers/me/services`) cannot be reached from the therapist shell. Phone tabs: Home, Clients, Sessions, Messages.

**Case manager and counselor.** `/staff/me/caseload` (`CaseManagerCenter`) in `RoleAppShell`, showing the therapist nav; "Open learner IEP" refuses them; no messages page.

**Paraprofessional.** `/teacher/students`, read-only, in the old `RoleAppShell`.

**Community facilitator.** `/facilitator` in `FacilitatorShell`, which reuses `EducatorShell.module.css`.

## What the staff screens are built from

- **Frames:** `EducatorShell` (top bar; selected item a soft fill with a violet underline; ink badges), `RoleAppShell` (sidebar, rail or bottom bar; selected item a filled pill; `bg-pink-500` badges, `DesktopSidebar.tsx:174,181`), `FacilitatorShell`, and no frame at all for `/adult-workspace` and `/lti`.
- **Page kits:** `TeacherPage` (`TeacherPageHeader` in 20 files), `StaffPage` (22), `CarePage` (10), `RoleHomeShell`, and CSS modules; about 30 hand-written `<h1>`; `@aivo/admin-ui` in 0 files, though D15 choice 5 approved it.
- **Buttons:** `TEACHER_*` (13 files, 44/36 px, 6 px radius), `STAFF_*` (24 files, 44/36 px, 16 px), `careButtonClass` (40/36 px, 6 px), `primitives/Button` (3), and 417 hand-written `<button>`.
- **Focus:** ink `outline-action` 158 times, violet `ring-primary` 47; the approved blue only in CSS modules.
- **Radius:** buttons 6, 12, 16 px and pills; cards 8, 12, 16, 20 px.
- **Status chips:** `TeacherChip`, `StaffChip`, `Pill` (25 files, inline hex), `Badge`, `LifecycleStateChip`, `StatusBadge`, `ProvenancePill`, `MasteryChip`, `careChipClass`.
- **States:** `TeacherStatePanel` 15, `StaffStateBlock` 18, `ErrorState` 54, `EmptyState` 28, `Loading` 40, `PermissionDenied` 23, `NotEnabledState` 29, plus `DataStateBoundary`, `WorkspaceState`, `TeacherReadFailure`.
- **Tables:** 19 files; none sorts (0 `aria-sort`), paginates or bulk-selects.
- **Dialogs and saving:** `Modal` 16 uses, two hand-written dialogs, `ConfirmDialog` once, `DestructiveDialog` once; three save models (a Save per row, autosave, a save-status chip); the unsaved-changes guard on 4 teacher pages only.
- **Colour:** hex lines iep 145, facilitator 50, iep-canonical 37, staff-iep 13; raw Tailwind palette lines iep 247, teacher 136, iep-canonical 128, staff-iep 91, planning-assistant 88, lti 39.
- **Phone:** `MobileButton` 39 uses against 147 hand-written `<Pressable>`; three state kits.

## Findings

**EDU-01 (P0) Teachers and therapists move into a different product mid-journey.** Opening an IEP, or any `/staff` or `/learners` page, swaps the five-item top bar for a sidebar listing every destination (13 for teachers, 9 for therapists); the selected style and badge colours change; at 390 px a five-item bottom bar becomes four tabs plus More; going back Home flips the frame again. Evidence: `W/app/(iep-workspace)/layout.tsx:24-28` and `W/app/(staff)/layout.tsx:18-30` always render `RoleAppShell`, while `W/app/teacher/layout.tsx:25-37` renders `EducatorShell` (lead confirmed). Fix: with the switch on, both route groups render `EducatorShell` for teachers and therapists, and IEP pages mark their nav section current.

**EDU-02 (P0) Case managers and counselors hit "no access" on their main task.** "Open learner IEP" (`CaseManagerCenter.tsx:319`) refuses them because `IEP_WORKSPACE_ROLES` leaves them out (`W/lib/iep/workspaceAccess.ts:22`, lead confirmed); their shell shows the therapist nav (`(staff)/layout.tsx:21-25`), and every `/therapist/*` page refuses them; the top bar reads "case manager" in lower case because `auth.roles` has no label (local capture). Fix: `EducatorShell` with their own five items or fewer, and a way into the record. This changes who can open a page, so it needs the owner and a test.

**EDU-03 (P0) Teachers cannot open one learner's record from their class.** The roster opens a modal whose only link is homework review (`TeacherStudentsClient.tsx:135`); "Plan support" and inbox flags go back to the list (`TeacherHomeV2.tsx:318,413`); the adaptive record is reachable only from the exceptions list (`ClassOversightExceptions.tsx:50`). Fix: one learner record page (Overview, Work, Adaptive, IEP) linked from the roster, the home and the gradebook.

**EDU-04 (P1) Navigation differs between web and phone, and the avatar menu is a drawer of leftovers.** IEP is missing from the teacher's web nav but is the third phone tab (`packages/nav-registry/src/registry.ts:250-254`); the avatar menu holds about 11 items, and Gradebook, Quizzes and Syllabus appear both there and as Classwork tabs; names drift (Today/Home, Goals & data/Therapy Goals/Goals, Caseload/Clients). Fix: one set of five per role from the registry for both platforms; for teachers Today, My class, Classwork, IEPs, Messages, with Review folded into Today.

**EDU-05 (P1) A learner's IEP is drawn three ways:** `CaseFrame` with 7 tabs in the URL (`CaseFrame.tsx:12`), `/staff/iep/:id` with 5 tabs in page state (`IepCaseWorkspace.tsx:55,82`), and one long scroll on the phone (`M/screens/IepLivingCanonical.tsx:96-119`). Section names drift (Supports/Accommodations, Plan history/Versions/History & Notices); titles read like internal labels ("Authoring — version {n}", "Signatures — version {n} (exact)"). Fix: one structure and one name per section across view, edit, compare and phone.

**EDU-06 (P1) The same component looks different by page.** `TeacherSurface.module.css` uses 78 lines of attribute selectors to repaint `bg-primary`, `rounded-*` and `text-violet` across 20 teacher routes; `RoleMessages` is ink with 16 px corners for teachers and `rounded-2xl` for therapists (`W/app/therapist/messages/page.tsx:7`); therapist buttons are 40 and 36 px (`CarePage.tsx:197-210`). Fix: one adult kit; delete `TeacherSurface`.

**EDU-07 (P1) The focus ring is not the approved blue:** `StaffPage.tsx:97`, `CarePage.tsx:29` and `TeacherSurface.module.css:14-18` reset it to ink; the LTI picker removes it from its inputs (`W/app/lti/deep-link/DeepLinkPickerClient.tsx:411,424,443`) and has a violet primary (`:322`).

**EDU-08 (P1) IEP status pills use the old palette and English:** inline hex, forest `#234F45` for "CURRENT ACTIVE", all-caps English, Unicode glyphs (`W/components/iep-canonical/tokens.ts:24-45`; `saveState.tsx:40-44`; `OverviewTab.tsx:23-25`; `IepReadiness.tsx:25-38`).

**EDU-09 (P1) Deleting and plan-changing actions are confirmed four ways or not at all.** No confirmation: deleting an assignment (`W/app/teacher/assignments/page.tsx:96-100,281`), removing an accommodation from an IEP draft (`StaffIepDraftSections.tsx:159-164,367`), "Delete group" and "End session" in a live class (`ClassroomExperience.tsx:267,379`). Four styles elsewhere: a dialog (quiz), a second tap (gradebook category, `CategoryEditorRow.tsx:202-222`), a label change (`AdaptiveAssignmentsSection.tsx:179-184`), a review panel (IEP activation). Fix: one destructive-action dialog, plus undo where reversible.

**EDU-10 (P1) One therapist destination is a dead end:** the Goals & data side panel always says observations are unavailable and "You can't submit an IEP proposal from this page" (`W/app/therapist/goals/GoalsWorkspace.tsx:178-184`).

**EDU-11 (P1) Pages that cannot be reached, and duplicate homes:** service logging is linked only from `/staff/provider` (`ProviderHome.tsx:169,271`), which nothing links to; `/staff/teacher`, `/staff/caseload` and `/staff/teacher/adaptive` are duplicate homes with no links in.

**EDU-12 (P1) The paraprofessional sees an older frame than the teacher** (`W/app/teacher/layout.tsx:25` turns `EducatorShell` on for teachers only).

**EDU-13 (P1) Therapist controls too small:** the caseload "Open" link is about 30 px (`W/app/therapist/caseload/page.tsx:175-180`); session buttons have no minimum height (`sessions/page.tsx:241,258-259`); teacher compact and icon buttons are 36 px (`TeacherPage.tsx:20-22`).

**EDU-14 (P1) Learner lists take different forms and none sorts:** no fixed name column when the roster and gradebook scroll sideways at 390 px; roster names drawn as bordered input-like buttons (`ClassworkTable.module.css:15-25`); the teacher roster is a table while the therapist caseload and case-manager queue are card lists for the same job.

**EDU-15 (P1) Primary buttons are violet on the phone and ink on the web:** `MobileButton` uses `#6331C8` (`M/components/mobile-foundation/index.tsx:101-110`) though `ACCESS.adultAction` exists; `IepCreate` has 8 px chips and 36 px mini buttons (`M/screens/IepCreate.tsx:687-716`).

**EDU-16 (P1) No screen is safe to project.** Live-class controls show every learner's name and state (`ClassroomExperience.tsx:394-407`); only Objective Coverage says it is projector-safe (`ObjectiveCoverageClient.tsx:7`) and it is not in the nav. D15 choice 8 requires names never on a screen meant for projection.

**EDU-17 (P1) Clutter above the fold:** three entry points and two underlined links above the teacher home's title (`W/app/teacher/page.tsx:19-27`; local capture shows "Get class ready", a "Request activity" panel and two links before "Good morning, Ms. Alvarez"), another above the roster heading (`TeacherStudentsClient.tsx:53`); they lead to `/adult-workspace`, which has no shell.

**EDU-18 (P2)** Double margins leave 326 px of content at 390 px (`RoleAppShell.tsx:44` + `StaffPage.tsx:97`); a `<main>` inside the shell's `<main>` (`ClassroomExperience.tsx:221,358,445`).

**EDU-19 (P2)** Teacher strings say "student" 47 times and "learner" 34; therapist strings say "client" 18; English in code in `CaseManagerCenter.tsx:228-252`, `gradebook/page.tsx:153,170`, `InviteParentModal.tsx:18`. The therapist greeting takes the first word of the name, so "Dr. Reyes" is greeted "Good morning, Dr." (local capture).

**EDU-20 (P2)** Old-theme pages still served: `IepTaskCenter`, `RecommendationInbox`, `IepReadiness`; the old facilitator page with `#5b3df5` (`FacilitatorWorkspace.tsx:159-227`); `bg-violet-600` pills in the planning assistant (`planning-assistant/cards.tsx:152,247`).

**EDU-21 (P2)** No unsaved-changes guard on IEP authoring or therapist notes.
