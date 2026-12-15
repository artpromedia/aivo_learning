# Teacher journey: aligning the classroom with Aivo (web and mobile)

Checkout: integration branch head `f0d3a7ffc`, read only. Findings use the prefix TJ-. Known findings are cited, not repeated: ED-1, ED-3, ED-8, ED-9, ED-10, ED-17, ED-18, ED-19, ED-21, ED-22, ED-23, FA-5, MT-9, MT-10, MT-11.

Flags that decide what a teacher sees in production (web defaults, no production overlay overrides them): `AIVO_FEATURE_CLASSROOM_SYNC` and its children, `TEACHER_WILL_TEACH_PREVIEW`, `PLANNING_ASSISTANT`, `SYLLABUS_ASSISTANT`, `HOLIDAY_PLANS` are off; staging turns on only the classroom sync family (`infra/k8s/web/overlays/staging/kustomization.yaml:116-119`). A district override in identity-svc can turn any of them on for one district. The curriculum workspace, syllabus link route and weekly plans are not flag gated.

In short: a teacher in production can upload, review, map, publish and archive a syllabus at `/teacher/syllabus`, and nothing else in this journey is reachable from navigation. The weekly page is built but has no web entry while classroom sync is off. Teachers cannot connect Google Classroom, cannot change pacing for holidays, and cannot exclude a learner. AI-proposed skill matches are not marked as AI. Mobile covers the syllabus workspace well but has no file upload and uses violet, small controls.

## 1. Journey map

Status values: built, partial, missing, dead code, behind a flag off in production. Design: matches, diverges, no sample (samples in `design/samples/2026-12-clean/`).

| # | Step | Web screen (route, file) | Mobile screen | Service route | Status | Design | States needed, and gaps |
|---|---|---|---|---|---|---|---|
| 1 | Discover from teacher home | `/teacher`, `apps/web/src/components/teacher/TeacherHomeV2.tsx:457` quick action "Upload a syllabus"; syllabus line `:468-471` | Home; curriculum only in More (`packages/nav-registry/src/registry.ts:267-270,297-302`, `phoneTab: null`) | `GET /api/teacher/syllabus-uploads` (`services/family-svc/src/routes/teacher.ts:886-909`) | partial | diverges (sample home is "My class" with weekly plan, `teacher.html:5`) | Needs a curriculum attention item (drafts to review, sync exceptions, parent requests) with loading, failed, empty. Has none. Syllabus line reads a table nothing writes (TJ-2). |
| 2 | Find curriculum in navigation | 9 curriculum routes, 2 in nav: Syllabus (in More) and Classroom Sync (visible, off) (`registry.ts:266-303`, `packages/nav-registry/src/index.ts:76-83`) | More: Syllabus, Classroom (`apps/mobile/src/routeParity.ts:299-342`) | n/a | partial | diverges from D15 five destinations (ED-22) | Active item: on `/teacher/weekly` and `/teacher/will-teach` "Home" is highlighted (`apps/web/src/components/shell/navPrimitives.tsx:32-65`). |
| 3 | Connect Google Classroom | none for teachers | none | `services/integration-svc/src/routes/classroom-sync.ts:117-118,440-457,506-520` (admin roles only) | missing | no sample | Teacher cannot connect or map a course (TJ-4). |
| 4 | Link a class to a syllabus source | `/teacher/classroom-sync/link`, `apps/web/src/components/teacher/classroom-sync/SyllabusLinkFlow.tsx` (entry only from `CourseContextHeader.tsx:59-70`) | none (route maps to `TeacherWeekly`, `routeParity.ts:299-305`) | `POST /api/teacher/syllabus-link` (`services/family-svc/src/routes/syllabus-link.ts`) | behind a flag off in production (entry); route unflagged | no sample | Needs loading, failed per source, no mapping, conflict, parsing, parse failed. Gaps: failed list shows empty, no-mapping shows "try again", parse failure dead end (TJ-4, TJ-13, TJ-19). |
| 5 | Upload, paste or author a syllabus | `/teacher/syllabus` IntakeModal (`apps/web/src/components/teacher/curriculum/IntakeModal.tsx:32,305-313`) | `TeacherSyllabus.tsx:212` paste text only | `curriculum-workspace.ts` documents and versions | built (web), partial (mobile) | no sample | States present: uploading, too large, failed, retry (`IntakeModal.tsx:444-473`). |
| 6 | Watch parse progress | IntakeModal polling (`IntakeModal.tsx:144-172,277-293`); link flow `SyllabusParseStatus.tsx` | inline status in `TeacherSyllabus.tsx` | parse job polling | built | no sample | Honest narration in IntakeModal. Link flow bar starts at invented 10% and has no retry (TJ-19, TJ-22). |
| 7 | Review by unit and week, correct | `ReviewEditor.tsx` (units, objectives, `durationWeeks` `:759-766`) | full editor in `TeacherSyllabus.tsx` | `PATCH .../versions/:id/content` | partial | no sample | Revision-bound save, local draft, conflict all present. Pacing start and end not editable (`ReviewEditor.tsx:311-312,533-534`). |
| 8 | Map objectives to skills | `ObjectiveMappingsPanel.tsx` | web handoff (`TeacherSyllabus.tsx:1773-1774`) | `GET .../mappings`, `POST .../mappings/confirm-batch` | partial | diverges (`teacher.html:10,12` AI proposal, Decline, Confirm decision) | Loading, failed, empty present. No AI mark, no decline, no other-skill or no-match choice (TJ-5). |
| 9 | Resolve a revision conflict | `RevisionPanels.tsx` FieldDiffList (keep mine, take theirs) | conflict card in `TeacherSyllabus.tsx` | revision check on save | partial | no sample | Works for the same teacher on two devices. Another teacher's revision cannot occur: versions are owned by one teacher (`curriculum-workspace.ts` `loadOwnVersion`, `authorityRef = claims.sub`). Owner question 2. |
| 10 | Choose classes and learners | `PublishSheet.tsx:77-81,167-215` | publish gate `TeacherSyllabus.tsx:1296-1311` | `GET .../assignable-learners` (`curriculum-workspace.ts:2828-2848`) | built | no sample | One classroom or many learners. No exclusion within a class (TJ-8). Learner rows about 32 px. |
| 11 | Publish | `PublishSheet.tsx` (invariants, unverified acknowledgement) | same | `POST .../publish` (`packages/db/src/curriculum-publication.ts`) | built | no sample | Does not say it replaces the class's current version (TJ-10). Raw server text via `toErrorText`. |
| 12 | Archive or replace mid-term | `PublishedTab.tsx:60-73,191-201`, `PublishedDetail.tsx` | inline two-step archive `TeacherSyllabus.tsx:697-715` | `POST .../archive` | partial | no sample | Confirm does not name classes, learners or the fallback. No "make a corrected copy" (TJ-10). |
| 13 | Weekly page: add this week's plan | `/teacher/weekly` (`app/teacher/weekly/page.tsx`, `WeeklyPlanUpload.tsx`, `WeeklyPlanList.tsx`) | `TeacherWeekly.tsx` via More > Classroom | `services/family-svc/src/routes/weekly-plans.ts:530-760` | partial (built, no web entry in production) | diverges (sample weekly plan header and coverage tiles, `teacher.html:5`) | Loading, failed, empty, processing, needs correction, conflict present. Withdraw is one tap (TJ-7). Only links in are inside classroom sync (TJ-3). |
| 14 | Class page: this week's focus and lesson preview | `/teacher/classroom-sync` (`ClassSyncOverview.tsx`, `CurrentClassFocus.tsx`, `EffectiveLessonPreview.tsx`) | web handoff from `TeacherWeekly.tsx:81-108` | `services/integration-svc/src/routes/teacher-class-sync.ts:101-130` | behind a flag off in production | no sample | Loading, failed, disabled present. Disabled copy points to a link screen with no link (TJ-3). Wrong subject default (TJ-12). |
| 15 | Will-teach preview for all students | `/teacher/will-teach` (`WillTeachClient.tsx`) | segment in `TeacherSyllabus.tsx:404-420`, `WillTeachSection.tsx` | `GET .../will-teach` (`curriculum-workspace.ts:2858-2950`) | behind a flag off in production | no sample | Silent cap at 40, raw errors (TJ-1). Mobile segment shows in production with flag-name copy (TJ-14). |
| 16 | Planning assistant | `/teacher/syllabus/assistant` (`TeacherAssistantClient.tsx`) | inline section in `TeacherSyllabus.tsx:395` | assistant routes in family-svc and ai-svc | behind a flag off in production | diverges (AI proposal pattern `teacher.html:10,12`) | AI marked; Apply only to draft. No Decline, partial diff (TJ-6). |
| 17 | Correct a classwork match | `/teacher/classroom-sync/corrections` (`OptionalMatchCorrection.tsx`) | none (maps to `TeacherWeekly`) | `integration-svc` alignment review | behind a flag off in production; partial | no sample | Only "pick a unit" for ambiguous items (TJ-11). |
| 18 | Holidays, breaks, calendar changes | `/teacher/calendar` (IEP, lessons, meetings only) | `TeacherCalendar` | `services/brain-svc/src/brain_svc/routes/pacing.py:494,608,993` (admin roles only) | missing | no sample | No teacher path (TJ-9). |
| 19 | Exclude or adjust one learner | none | none | none; resolver has no IEP input (`services/brain-svc/src/brain_svc/services/curriculum_resolver.py`) | missing | no sample | TJ-8. |
| 20 | See what Aivo will teach each learner, and why | will-teach and lesson preview only (steps 14, 15) | will-teach segment | same resolver | behind a flag off in production | no sample | Not on the learner record (`/teacher/students/*`). |
| 21 | See how learners did on the classroom topic | `/teacher/objective-coverage` (`ObjectiveCoverageClient.tsx`), linked only from curriculum header (`TeacherCurriculumPageClient.tsx:215-227`) | WebHandoff (`routeParity.ts:343-350`) | `services/learning-svc/src/routes/teacher-objective-coverage.ts` | partial | diverges (support levels `teacher-progress.html:5`) | Loading, failed, empty present; class counts with privacy note; real table (keep). Vocabulary not D15 (TJ-18). |
| 22 | Teaching preview | `/teacher/teaching-preview` (static fixtures, flag `teacherTeachingPreview`) | WebHandoff | none | dead code | no sample | No inbound link (TJ-24). |

Ten-locale copy: every journey namespace (`teacher.curriculum` 274 keys, `teacher.classSync` 89, `teacher.weekly` 65, `teacher.willTeach` 17, `teacher.assistant` 49, `assistant.shared` 70, `teacher.objectiveCoverage` 36, `mobile.pages.teacherSyllabus` 24, `states.curriculum` 29, `provenance` 11 and others) has no missing keys in the nine other locales. One hard-coded English string was found (TJ-14). Mobile screens load the same catalogues.

## 2. Findings

### P0

**TJ-1. Will-teach preview silently drops students after 40 and prints engineer errors, while promising "what each of your students will actually be taught".** P0 wherever a district override turns the flag on; P1 while it is off everywhere.
- What is wrong. The service keeps the first 40 learner ids and says nothing (`services/family-svc/src/routes/curriculum-workspace.ts:2874`). A teacher with two classes of 25 sees 40 students and no notice. Per-student failures carry `err.message` (`:2934`) and the page lists them verbatim with no student name (`apps/web/src/components/teacher/will-teach/WillTeachClient.tsx:161-172`; mobile `apps/mobile/src/components/WillTeachSection.tsx:78-99`). The list is all students, not one class (`curriculum-workspace.ts:2822-2823`). Subtitle copy: `teacher.willTeach.subtitle` (`apps/web/messages/en.json:11777`).
- Who. Teachers with more than 40 connected learners; anyone reading a failure.
- Fix direction. Page by class, return a total and a "showing N of M" count, return coded failures with learner id, render the learner's name and a reviewed message.
- Lane. Devin (route, contract), Codex (copy and layout).

### P1

**TJ-2. Curriculum work is spread over nine routes; only `/teacher/syllabus` is reachable in production, and home has no curriculum queue.**
- What is wrong. Two of nine curriculum routes are in navigation (`packages/nav-registry/src/registry.ts:266-303`); Syllabus sits in More on desktop (`packages/nav-registry/src/index.ts:76-83`). Will-teach, assistant and objective coverage are linked only from the curriculum page header (`apps/web/src/components/teacher/curriculum/TeacherCurriculumPageClient.tsx:207-227`). The home quick action opens the parent request inbox tab, not upload (`TeacherCurriculumPageClient.tsx:90`). The home syllabus line reads `syllabus_uploads`, which nothing writes (`services/family-svc/src/routes/teacher.ts:886-909`; a failed read becomes empty at `apps/web/src/lib/api/index.ts:3431-3437`). Page names differ: Syllabus, Curriculum, Classroom Sync, Curriculum sync, Classroom, This week's learning, Will-teach preview (see TJ-21). Cites ED-22, ED-23.
- Who. Every teacher.
- Fix direction. Follow D15: syllabus as a Classwork tab with sub-tabs (Draft, Published, This week, Coverage); AI proposals and corrections in Review; drafts, sync exceptions and parent requests in the Today queue. Delete the `syllabus_uploads` read.
- Lane. Codex (IA, home), Devin (home summary read), Lead (owner question 7).

**TJ-3. Classroom Sync shows in navigation in production but the page is off, and its "use the link screen" copy has no link; the weekly page has no web entry at all.**
- What is wrong. RoleAppShell passes no `isVisible` (`apps/web/src/components/shell/RoleAppShell.tsx:31-35`), so the flag-off item stays. The disabled state says direct upload "still works from the link screen" (`apps/web/messages/en.json:11910`) but renders only an EmptyState (`apps/web/src/app/teacher/classroom-sync/page.tsx:103-107`). The only links to `/teacher/weekly` are in the no-classes state and the success footer of that page (`page.tsx:71,127`), so a teacher with classes cannot reach the weekly page on web in production.
- Who. Every teacher on web.
- Fix direction. Hide flag-off destinations; give the weekly page its own place (Classwork, This week); add the link the copy promises.
- Lane. Lead (nav visibility), Antigravity (interaction), Codex (placement).

**TJ-4. Teachers cannot connect Google Classroom or map a course, yet "Link the connected course" is always offered and its failure says "try again".**
- What is wrong. Discovery and mapping accept admin roles only (`services/integration-svc/src/routes/classroom-sync.ts:117-118,440-457,506-520`). The link flow offers the LMS option on every class (`apps/web/src/components/teacher/classroom-sync/SyllabusLinkFlow.tsx:229-240`). With no mapping the service returns 404 "No confirmed LMS course is mapped to this class" (`services/family-svc/src/routes/syllabus-link.ts:448-450`); the client turns every failure into `teacher.classSync.link.failed`, "The link didn't save. Nothing changed ... try again" (`SyllabusLinkFlow.tsx:71-77,248-251`). After linking a published syllabus the copy says "Aivo is aligning your classwork now" even where sync is off (`apps/web/messages/en.json:12020,12025`; the route is not flag gated, `app/teacher/classroom-sync/link/page.tsx:9-15`).
- Who. Teachers whose school uses Google Classroom.
- Fix direction. Show the LMS option only when a mapping exists; otherwise say who connects it. Return a coded 404 and render "No course is connected to this class yet. Your school admin connects courses." Make the linked copy depend on sync being on.
- Lane. Devin (coded error, mapping status in the class read), Codex (copy), Lead (owner question 1).

**TJ-5. AI-proposed skill matches are not marked as AI, cannot be declined, and can all be confirmed in one tap.**
- What is wrong. The mapper stores `mappingSource: "model"` for ai-svc proposals (`services/family-svc/src/lib/objective-mapping.ts:789`). The client parses it (`apps/web/src/lib/api/teacher-curriculum.ts:622,685`) but the panel never shows it; model and standard-code proposals look the same, "Proposed" plus a confidence percent (`apps/web/src/components/teacher/curriculum/ObjectiveMappingsPanel.tsx:290-320`). "Confirm all (N)" confirms every proposal with no confirm step (`:234-246`). There is no decline, choose another skill, or "no match": the client has only GET and confirm-batch (`teacher-curriculum.ts:606-729`). Raw skill ids are shown in mono beside titles. The approved sample marks each "AI proposal" with Confirm match, Decline and a Confirm decision step (`design/samples/2026-12-clean/teacher.html:10,12`). D15 requires AI content marked and decided by a named adult. The mobile handoff to web inherits the same panel.
- Who. Teachers; learners taught from confirmed matches.
- Fix direction. Badge model proposals as AI; per-row Confirm, Decline, Choose another skill, No match; confirm step for batch; record who decided. Add the mapping PATCH client.
- Lane. Codex (panel), Devin (PATCH, decided-by), Antigravity (keyboard flow).

**TJ-6. Planning assistant proposals cannot be declined and show only part of the change.**
- What is wrong. `ProposalDiff` is rendered without `onDiscard` (`apps/web/src/components/planning-assistant/TeacherAssistantClient.tsx:252-266`), so there is no Decline. Entries are raw diff keys, scalars only, first six (`slice(0,6)`); the summary prints raw `proposalType`; the receipt "version" is the first eight characters of a hash (`:157-163`). Apply is `bg-violet-600` (`cards.tsx:208-265`). The assistant renders its own header and a second `<main>` inside the shell (`shell.tsx:38-75`). Authority colours are 23 raw hex values (`authority.tsx:23-33`). Applying writes only to the draft, which is right.
- Who. Teachers in districts that enable the assistant.
- Fix direction. Add Decline; show every changed field with labels; plain receipt text; ink primary; use the shell header and one landmark.
- Lane. Codex (cards, shell), Devin (labelled diff), Antigravity (landmarks).

**TJ-7. Withdrawing an active weekly plan is one tap, with no confirm and no failure message (web).**
- What is wrong. The Withdraw button calls the API and reloads, ignoring the result (`apps/web/src/components/teacher/weekly/WeeklyPlanList.tsx:72-81`). No `expectedRevision` is sent; the server only requires it when `CURRICULUM_REQUIRE_REVISION=1`, which no infra file sets (`services/family-svc/src/routes/weekly-plans.ts:182-184`). Mobile asks first (`apps/mobile/src/screens/TeacherWeekly.tsx:476-512`). Active plans cannot be edited, only withdrawn. D15: no one-tap change to a plan in force.
- Who. Teachers; learners whose lessons change at once.
- Fix direction. Confirm step that names the week and what Aivo falls back to; show failure; send the revision.
- Lane. Antigravity (interaction), Devin (revision required).

**TJ-8. A teacher cannot exclude or adjust a learner whose IEP or level does not fit the class syllabus.**
- What is wrong. Publishing to a classroom applies to every learner in it (`apps/web/src/components/teacher/curriculum/PublishSheet.tsx:77-81`). No exclusion exists in the curriculum or weekly flows (git grep for exclude and opt-out in these folders finds nothing). The brain resolver has no IEP input (`services/brain-svc/src/brain_svc/services/curriculum_resolver.py`, no `iep` reference). The only workaround is a learner-scoped weekly plan, which wins over the class plan (`packages/db/src/weekly-plan-objectives.ts:129-133`), or publishing to a hand-picked learner list; neither is explained.
- Who. Learners with IEPs or far from grade level; their teachers.
- Fix direction. Per-learner "follow class syllabus / follow IEP goals / custom" with a reason, shown in the learner record and in the preview. Owner question 3.
- Lane. Devin (resolver rule, data), Codex (UI), Lead (rule).

**TJ-9. No teacher path for holidays, breaks or pacing changes; "Adjust pacing" dead-ends.**
- What is wrong. The teacher calendar shows IEP, lessons and meetings only (`apps/web/src/app/teacher/calendar/page.tsx`). Class calendars can be published only by admin roles (`services/brain-svc/src/brain_svc/routes/pacing.py:494,608,993`); the import card lives in the admin readiness page. "Adjust pacing" links to the curriculum root (`CourseContextHeader.tsx:59-70`), where unit start and end dates are read only (`ReviewEditor.tsx:311-312`). Pacing, mappings-run, reparse and skill-options are allowlisted in the BFF (`apps/web/src/lib/services/bff-allowlist.ts:520-535`) but not registered in family-svc.
- Who. Teachers whose class falls behind or has a snow day.
- Fix direction. Teacher-level pacing shift (move remaining units by N days) as a proposal with a confirm step; show school calendar breaks read only; remove dead allowlist entries. Owner question 4.
- Lane. Devin (pacing route), Codex (UI), Lead (allowlist cleanup).

**TJ-10. Replacing or archiving a curriculum mid-term does not say what changes for which children.**
- What is wrong. Publishing supersedes the teacher's earlier assignment for the same class (`packages/db/src/curriculum-publication.ts` header) but the sheet does not say so. The archive confirm says only "Students will fall back to the next curriculum source" (`teacher.curriculum.versions.archiveConfirm`; `PublishedTab.tsx:191-201`), without classes, learner count or the fallback's name. Published detail is read only with no "make a corrected copy" (`PublishedDetail.tsx`); the receipt id is raw (`:57`).
- Who. Teachers changing course mid-term.
- Fix direction. Show "This replaces {version} for {class} ({n} learners) from {date}" and the named fallback on archive; add "Copy to a new draft".
- Lane. Codex (copy), Devin (fallback preview).

**TJ-11. Corrections can only pick a unit for ambiguous items; a wrong automatic match cannot be fixed.**
- What is wrong. `OptionalMatchCorrection.tsx:44` offers one action (`reviewItemAlignment` edit). Approve, supplemental, ignore and reject exist in the client but are unused (`apps/web/src/lib/api/classroom-sync.ts:449-464`). Automatic matches use keyword overlap and bind without review (`services/integration-svc/src/instructional/alignment.ts:1-35`) and are labelled with a Sparkles icon (`ClassSyncOverview.tsx:23`). The footer link drops `classId`, so corrections opens the first class (`app/teacher/classroom-sync/page.tsx:123`; `corrections/page.tsx:29-34`) without naming it. A failed version read leaves the unit list silently empty (`corrections/page.tsx:58-65`).
- Who. Teachers in districts with sync on.
- Fix direction. Let teachers change or remove any match; carry and show the class; honest failed state.
- Lane. Antigravity (flow), Codex (UI), Devin (list all matches).

**TJ-12. The class page can preview the wrong subject and the wrong children, and never shows how learners did.**
- What is wrong. The lesson preview defaults subject to "math" when the class has none (`app/teacher/classroom-sync/page.tsx:118`); the weekly page fixed the same bug (`app/teacher/weekly/page.tsx:87-102`). The learner picker lists all of the teacher's learners, not the class (`:119`). `CurrentClassFocus` always shows a static "Covered in class: not yet evidenced" chip (`CurrentClassFocus.tsx:168-175`).
- Who. Teachers of non-math classes; specialists with several classes.
- Fix direction. No default subject (ask, or show "set the class subject"); filter by class roster; link to coverage for the class focus.
- Lane. Antigravity, Devin (roster in overview).

**TJ-13. Failed reads become empty states in this journey (new instances of ED-19, FA-5).**
- What is wrong. Link flow: a failed published-list read shows "No published syllabi yet." (`SyllabusLinkFlow.tsx:208-227`). Curriculum page: failed draft and document reads hide the "needs review" and "failed file" banners (`TeacherCurriculumPageClient.tsx:125-157`). Corrections units (`corrections/page.tsx:58-65`). Weekly page uses `listWeeklyPlans`, which maps a 200 without plans to an empty list, instead of `listWeeklyPlansWithAccess`. Mobile will-teach shows "Resolving your students..." as its error text (`WillTeachSection.tsx:60-63`); mobile class focus shows "unavailable" when the feature is simply off (`TeacherWeekly.tsx:210-213`).
- Who. Teachers who would act on a list they believe is complete.
- Fix direction. DataStateBoundary on each read; separate "off" from "failed".
- Lane. Codex, Devin (access shape).

**TJ-14. Engineer language, raw ids and one hard-coded English string on teacher screens (new instances of ED-21).**
- What is wrong. "Curriculum version: {uuid}" is hard-coded English (`WillTeachClient.tsx:146-153`). Disabled copy names flags: "The teacherWillTeachPreview flag is off for this deployment." and the teachingPreview equivalent (`en.json:11781,11800`); on mobile the will-teach segment is always shown (`apps/mobile/src/screens/TeacherSyllabus.tsx:404-420`), so every teacher in production can tap into that copy. "Degraded: {reason}" with the raw reason code (`WillTeachClient.tsx:154-158`). Staff provenance prints raw source codes and provider ids (`SourceProvenance.tsx:76-85`). The link success shows a raw version UUID (`SyllabusLinkFlow.tsx:283`).
- Who. Teachers.
- Fix direction. Catalogue the string; plain copy ("Not turned on for your school"); map reason and source codes to reviewed labels; hide the mobile segment when off.
- Lane. Codex (copy), Antigravity (mobile segment).

**TJ-15. Mobile has no file or photo upload, no LMS link, no corrections and no coverage view.**
- What is wrong. Mobile intake is paste only ("no document-picker dependency on the phone", `TeacherSyllabus.tsx:212`). Link and corrections routes map to `TeacherWeekly`, which has neither (`apps/mobile/src/routeParity.ts:299-305`). Objective coverage and teaching preview hand off to web (`:343-350`); skill confirmation hands off to web (`TeacherSyllabus.tsx:1773-1774`). Review, publish, archive, weekly add and withdraw are present and good.
- Who. Teachers who photograph a printed syllabus or check coverage between lessons. Whether teachers use the phone for setup is not confirmed.
- Fix direction. Add camera and file intake; a read-only class coverage view; keep setup-heavy steps (mapping, corrections) as handoffs if the owner agrees (owner question 8).
- Lane. Antigravity.

**TJ-16. The visual layer of the whole journey diverges from D1, and 18 of 22 steps have no approved sample.**
- What is wrong. Web: raw palette classes in non-test files: curriculum 61, classroom-sync 63, weekly 45, planning-assistant 135 plus 23 hex (`authority.tsx:23-33`), curriculum-truth 17 (`StatusBadge.tsx:16-22`); none of these folders is covered by `packages/design-tokens/scripts/check-raw-colours.mjs` (ED-18). Violet styling on the "Build with Aivo" link (`TeacherCurriculumPageClient.tsx:207-213`) and assistant Apply. `text-xs` heavy: curriculum 58, classroom-sync 32, weekly 27 (ED-17). Links at 40 px (`TeacherCurriculumPageClient.tsx:207-227`; coverage selects `h-10`). `h-8` overrides are dead against the 44 px primitive (`:307,319`). Restyling via `TeacherSurface.module.css` (ED-8); ink focus (ED-9, MT-9). Mobile: segments, chips and buttons use `C.primary` violet (`TeacherSyllabus.tsx:2465-2505`; `TeacherWeekly.tsx:535-564`; MT-10); `smallBtn` has `paddingVertical: 9` and no `minHeight` (`TeacherSyllabus.tsx:2482`); 13 and 17 uses of `fontSize: 12`. Samples cover only class coverage, weekly header and the AI proposal (`teacher.html:5,10,12`, `teacher-progress.html:5`).
- Who. Teachers.
- Fix direction. Samples for intake, review, publish, weekly, class page, will-teach; rebuild on the new components with ink actions; extend the colour ratchet to these folders; 44 px floor on mobile.
- Lane. Codex.

**TJ-17. Support levels in objective coverage are not the D15 vocabulary.**
- What is wrong. Coverage shows `independentCorrect / gradedAttempts` and secure, developing, insufficient evidence (`apps/web/src/components/teacher/objective-coverage/ObjectiveCoverageClient.tsx`). D15 and `teacher-progress.html:5` use did it alone, prompted, shown how, not yet observed. Subjects are a fixed four and unknown subjects fall back to math (`:58-63,95`).
- Who. Teachers comparing coverage with the learner record.
- Fix direction. Map to D15 levels; take subjects from the class.
- Lane. Devin (evidence shape), Codex (labels).

**TJ-18. Curriculum and will-teach tabs lose state and have gaps for keyboard and screen-reader users.**
- What is wrong. Curriculum tab panels carry only `aria-label` and the tab is not in the URL (`TeacherCurriculumPageClient.tsx:335-349`), so Back loses place. Will-teach subject tabs have `role=tab` without panels or arrow keys and `focus:outline-none` (`WillTeachClient.tsx:71-101`). The parse bar has no `progressbar` role (`SyllabusParseStatus.tsx`). Two `<main>` landmarks in the assistant (TJ-6).
- Who. Keyboard and screen-reader users.
- Fix direction. Tab state in the URL; correct tab pattern or plain buttons; progressbar with value.
- Lane. Antigravity.

**TJ-19. The link flow dead-ends on a failed parse and forgets the class at publish.**
- What is wrong. While parsing, source choices are hidden (`SyllabusLinkFlow.tsx:135`); the failed stage of `SyllabusParseStatus.tsx` offers no retry or other file, and the job id stays in the URL. On success the flow sends the teacher to `/teacher/syllabus?versionId=` (`:260`) and the publish sheet has no class preselected; no curriculum component reads a class intent.
- Who. Teachers who came from a class.
- Fix direction. Retry and "choose another source" on failure; carry `classId` into the publish sheet.
- Lane. Antigravity.

### P2

**TJ-20. Dates and weeks use UTC.** `todayIso` from `toISOString` in `WillTeachClient.tsx:37-39` and `PublishSheet.tsx:59-61`; weekly plans send no time zone and the server defaults to UTC (`WeeklyPlanUpload.tsx:72-79`); coverage and published dates use the shared UTC formatter (ED-10). An evening publish can start "tomorrow". Lane: Antigravity, Devin.

**TJ-21. One thing, seven names.** Syllabus (nav), Curriculum (page), Classroom Sync (nav), Curriculum sync (page), Classroom (mobile nav), This week's learning, Will-teach preview, Build with Aivo. Pick one noun per object. Lane: Codex.

**TJ-22. Copy and small UI defects.** Corrections heading repeated by the component's own h2 (`corrections/page.tsx:69`); "A syllabus objective (label loading)" for labels that never load (`EffectiveLessonPreview.tsx:105-107`); conflict resolution shows only each plan's first objective and no week range (`PlanConflictResolution.tsx:152-173`); parse bar starts at an invented 10%; physical `text-left`, `ml-2`, `border-r` in RTL locales (`SyllabusLinkFlow.tsx:216-219`, `IntakeModal.tsx:440`, `shell.tsx`); em dashes throughout the journey's catalogue copy. Lane: Codex.

**TJ-23. Mobile Inter and small type.** Mobile journey screens render the system font (MT-11) and rely on 12 px labels. Lane: Codex.

**TJ-24. `/teacher/teaching-preview` is dead code.** Static fixtures, flag `teacherTeachingPreview`, no inbound link, mobile WebHandoff (`routeParity.ts:343-350`). Delete or fold into will-teach. Lane: Lead.

## 3. What a paraprofessional sees (ED-1)

- Web: paraprofessionals are sent to `/teacher` (`apps/web/src/lib/auth/roles.ts:25-27`) and refused by the teacher layout (`apps/web/src/app/teacher/layout.tsx:8-9`, ED-1). Every curriculum, weekly and syllabus-link route checks `role === "TEACHER"` (`curriculum-workspace.ts:1120-1128`, `weekly-plans.ts:234-242`, `syllabus-link.ts:195-203`); the class overview allows teachers and admins only (`teacher-class-sync.ts:101-130`).
- Mobile: `isNavRole` covers learner, parent, teacher, therapist, caregiver (`apps/mobile/src/nav.ts:49-50`); other roles fall back to learner tabs (`:74,80`). Whether a paraprofessional can sign in on mobile is not confirmed.
- Result: paraprofessionals reach none of the 22 steps. They should not edit, map or publish. A read-only "what Aivo is teaching this week" for the learners they support would help them prompt correctly. Owner question 5.

## 4. What must stay

- Honest parse narration and retry in IntakeModal (`IntakeModal.tsx:272-293,444-473`).
- Revision-bound save, local drafts and the field-level conflict panel (`ReviewEditor.tsx`, `RevisionPanels.tsx`).
- Publish invariants and the unverified-standards acknowledgement (`PublishSheet.tsx`); publish only through the sheet.
- AI apply writes only to the draft; proposals do not steer unless confirmed (`objective-mapping.ts:1-35`); OwnershipStrip and AI badges in the assistant (`TeacherAssistantClient.tsx:192-216`, `authority.tsx`).
- The "course connected, syllabus pending" honest card (`SyllabusLinkFlow.tsx:265-277`) and planned-is-not-taught wording in `CurrentClassFocus`.
- One resolver for preview and delivery, with the sequence guard (`EffectiveLessonPreview.tsx`).
- Weekly form keyed per child so a draft cannot land on the wrong learner (`weekly/page.tsx:72`); explicit pick in plan conflicts; learner plan precedence over class plan.
- Coverage privacy (class counts only) and real tables with scope (`ObjectiveCoverageClient.tsx`).
- `DataStateBoundary` and `states.curriculum` vocabulary; full ten-locale parity.
- Mobile: two-step withdraw and archive confirms, ResultState states, web handoffs that carry `classId` (`TeacherWeekly.tsx:81-108`).
- Server-side class ownership checks on every mutation (R04 comment, `classroom-sync/page.tsx:25-33`).

## 5. Questions for the owner

1. Should a teacher be able to connect their own Google Classroom course and map it, or is that always the school admin? If admin only, what should the teacher see before it is done?
2. Do co-teachers share one curriculum? Today each version belongs to one teacher, so "another teacher's revision" cannot happen.
3. What is the rule for a learner whose IEP or level does not fit the class syllabus: follow IEP goals, follow class at their level, or teacher's choice per learner?
4. May a teacher shift pacing for their own class (snow day, behind schedule), or only the school calendar owner?
5. Should paraprofessionals get read-only "this week" for the learners they support?
6. Should the tenant setting `teacherObjectiveProposedMappingsSteer` (unconfirmed proposals steer lessons) exist at all? No UI sets it today; it bypasses the teacher decision D15 requires.
7. Where does curriculum sit in the five D15 destinations: a Classwork tab, with AI proposals and corrections in Review and attention items in Today?
8. Do teachers need syllabus file and photo upload on the phone, or is paste plus web handoff enough?
9. Should coverage use the D15 support levels instead of secure, developing, insufficient evidence?

## 6. Counts

Findings: P0 1 (TJ-1), P1 18 (TJ-2 to TJ-19), P2 5 (TJ-20 to TJ-24). Total 24.

Journey steps (22): built 4 (steps 5, 6, 10, 11); partial 8 (1, 2, 7, 8, 9, 12, 13, 21); missing 3 (3, 18, 19); behind a flag off in production 6 (4, 14, 15, 16, 17, 20); dead code 1 (22).

Design: approved sample exists for 4 steps (8, 13, 16 by pattern, 21), all diverging; 18 steps have no sample. Mobile counterpart: 13 of 22 steps have a native screen or inline section; 4 hand off to web (8, 14, 21, 22); 5 have none (3, 4, 17, 18, 19).

By lane (primary): Codex 10, Devin 5, Antigravity 7, Lead 2.
