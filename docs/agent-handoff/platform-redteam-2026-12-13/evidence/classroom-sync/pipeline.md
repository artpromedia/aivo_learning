# Classroom-sync pipeline: upload to lesson to adult (CS-)

Checkout: integration head f0d3a7ffc, read only. Paths are repo-relative. "Prod" means the production values and configmaps in the repo. Tenant overrides in `district_settings.feature_overrides` can change a flag per tenant. Overrides for real tenants were not confirmed, because they live in the database, not in the repo.

Flag posture used below. Production and staging are the same unless noted.

| Flag | Prod | Staging | Evidence |
| --- | --- | --- | --- |
| curriculumTargetV2 (kill switch) | on | on | `infra/k8s/base/enterprise/feature-flags-configmap.yaml:152` |
| classroomSync (+ Submissions, Notifications, Calendars) | off | on | `infra/k8s/base/enterprise/feature-flags-configmap.yaml:143`; `infra/helm/aivo-service/values-staging.yaml:108-111`; `infra/k8s/web/overlays/staging/kustomization.yaml:116-119` |
| classroomSyncFocus | off | off | `infra/k8s/base/enterprise/feature-flags-configmap.yaml:145` |
| whyLessonPanel, holidayPlans, districtReadinessCenter, teacherWillTeachPreview | off | off | `infra/k8s/base/enterprise/feature-flags-configmap.yaml:153-156`; `infra/k8s/web/base/feature-flags-configmap.yaml:111-113,136` |
| parentHomeschoolCurriculum | off | off | `infra/k8s/base/enterprise/feature-flags-configmap.yaml:248` |

The teacher syllabus routes, weekly plans, requests, mappings and application status have no flag. family-svc registers them unconditionally (`services/family-svc/src/index.ts:136-206`).

## 1. Journey map

States key: E empty, L loading, F failed, S partial or stale, N no permission. A state is listed when the screen handles it. "Missing" lists the ones it needs and lacks.

| # | Step | Web screen | Mobile screen | Service route | Status | Design |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | Teacher adds a syllabus file | `/teacher/syllabus` (`apps/web/src/app/teacher/syllabus/page.tsx`, `components/teacher/curriculum/IntakeModal.tsx`). L, F. Missing: S (poll gives up at about 60 s, `IntakeModal.tsx:33-34,147`) | `apps/mobile/src/screens/TeacherSyllabus.tsx`, paste text only (`:212`) | `POST /api/teacher/curriculum/documents` (`services/family-svc/src/routes/curriculum-workspace.ts:1208-1230`); AV, type and size checks (`services/family-svc/src/lib/curriculum-storage.ts:22-121`) | partial (no file upload on mobile) | No approved sample for intake. Teacher kit and D1 tokens. Header links 40 px (CS-20) |
| 2 | Draft is parsed | Same screen, status chip | Same | Parse worker `services/family-svc/src/lib/curriculum-parse.ts:308-337,818-840`; ai-svc `POST /api/ai/curriculum/parse-term` (`services/ai-svc/src/ai_svc/routes/term_syllabus.py:154`) | partial (model path is self-hosted only and held in prod, so heuristic parse; not shown, CS-8) | No sample |
| 3 | Teacher reviews and corrects the draft | `/teacher/syllabus` review (`components/teacher/curriculum/ReviewEditor.tsx`). L, F, S (revision conflict compare, `ReviewEditor.tsx:243`) | `TeacherSyllabus.tsx` review | `PUT /api/teacher/curriculum/versions/:id/content`, `/units` | built | No sample for the editor |
| 4 | Teacher decides objective-to-skill matches | `ObjectiveMappingsPanel.tsx` inside review and published detail. L, F. Missing: a way to map or decline (CS-1) | missing | `GET/PATCH .../mappings` (`curriculum-workspace.ts:2326,2370`), `POST .../mappings/confirm-batch` (`:2577`). `mappings/run` and `skill-options` do not exist | partial | Diverges from `design/samples/2026-12-clean/teacher.html` (CS-7) |
| 5 | Teacher publishes | Review publish dialog | `TeacherSyllabus.tsx:373-374` | `POST .../publish` (`curriculum-workspace.ts:1959`) | built | No sample |
| 6 | Pacing and "applied" status | `PublishedDetail.tsx:35-80`. L, F (`:45-52`). Shows a false "applied" (CS-3) | missing | `GET` application status (`services/family-svc/src/routes/curriculum-application-status.ts`); unit pacing routes missing | partial | No sample. Raw UUIDs (CS-18) |
| 7 | Teacher adds this week's plan | `/teacher/weekly` (`apps/web/src/app/teacher/weekly/page.tsx`, `WeeklyPlanUpload.tsx`). Not reachable by navigation for a teacher with classes (CS-9) | `apps/mobile/src/screens/TeacherWeekly.tsx` | `POST/GET /api/teacher/weekly-plans` (`services/family-svc/src/routes/weekly-plans.ts:530,762`) | partial | No sample. Copy overstates (CS-10) |
| 8 | Parent asks the teacher for the curriculum | Parent hub `CurriculumRequestComposer.tsx`; teacher `RequestsInbox.tsx` | Parent `apps/mobile/src/components/CurriculumTab.tsx`; teacher `TeacherSyllabus.tsx` | `services/family-svc/src/routes/curriculum-requests.ts` | built | No sample for this flow |
| 9 | Homeschool parent uploads a curriculum | `ParentHomeCurriculumFlow.tsx` | not confirmed: no mobile caller of `/api/parent/curriculum` found | `curriculum-workspace.ts:2950-3240` | behind a flag that is off in production (and staging) | No sample |
| 10 | Teacher links an LMS course (Google Classroom, Canvas, Schoology) | `/teacher/classroom-sync`, `/link`, `/corrections`. Prod shows a disabled EmptyState (`classroom-sync/page.tsx:106`) | `TeacherWeekly.tsx` | `services/integration-svc/src/routes/classroom-sync.ts`, `teacher-class-sync.ts:100` | behind a flag that is off in production (on in staging) | Known raw `sky-800` (educators.md); not repeated |
| 11 | District imports a term calendar | `/admin/district/readiness` (`CalendarImportCard.tsx`) | missing | brain `POST /api/brain/pacing/calendars/{scope}/{id}/import` (`services/brain-svc/src/brain_svc/routes/pacing.py:993`); `PUT` at `:608` has no client | behind a flag that is off in production (and staging) | Admin samples exist (`design/samples/2026-12-admin/`); calendar card not checked against them |
| 12 | Curriculum reaches lesson planning | n/a | n/a | brain `GET /api/brain/{learner_id}/curriculum-context` (`routes/curriculum_context.py:39`); learning-svc `resolveInstructionalTarget` (`services/learning-svc/src/services/instructional-target.ts:870-1200`) | partial (steers only on confirmed mappings, first objective only, CS-1, CS-5) | n/a |
| 13 | Learner sees why this lesson | Stage `apps/web/src/app/learner/(app)/stage/[tutorId]/page.tsx:48-80`; legacy `WhyLessonChip.tsx` (panel behind flag) | `apps/mobile/src/components/WhyLessonChip.tsx` via `screens/TutorStage.tsx:819` | lesson session provenance | built (chip); panel behind a flag that is off | No approved sample for the class sentence. `design/samples/2026-12-clean/lesson.html` has only preparing, step, empty, error and offline states |
| 14 | Teacher sees what was taught | `/teacher/objective-coverage` (`apps/web/src/app/teacher/objective-coverage/page.tsx`) | web hand-off (`apps/mobile/src/routeParity.ts:351-353`) | `services/learning-svc/src/routes/teacher-objective-coverage.ts` | built | Sample `teacher-progress.html` exists; screen not compared in detail (not confirmed) |
| 15 | Teacher previews what Aivo will teach | `/teacher/will-teach` | `TeacherSyllabus.tsx` subview (`routeParity.ts:342`) | `curriculum-workspace.ts:2858-2948` | behind a flag that is off in production (and staging) | No sample |
| 16 | Parent sees the effect of the class plan | `/parent/learners/[learnerId]/curriculum`; `AdaptationExplainabilityCard.tsx:209-241` | `CurriculumTab.tsx`; `ParentHome.tsx:511,663` | family-svc hub and effective sources; learning-svc decision events | partial (English server prose, no class-topic outcome, CS-14, CS-15) | `parent.html` sample has no curriculum block |
| 17 | Therapist sees class context | missing | missing | none found | missing | No sample |

### The lesson path, step by step

1. brain `resolve_curriculum_context` (`services/brain-svc/src/brain_svc/services/curriculum_resolver.py:1980`) picks the assignment. A learner is school-bound only when `in_school`, or hybrid with a school subject (`:2112-2114`). Otherwise only LEARNER-scope rows are read (`:2206-2216`).
2. The active unit comes from `pick_active_unit_with_reason` (`:3140-3180`, called at `:2399-2401`). Order: unit window holds today, pacing week title, latest started unit, first dated unit, then `first_unit_fallback`.
3. `build_objective_details` sends skill refs only when `mapping_steers` (`:3242`) is true: confirmed always, proposed only if `teacherObjectiveProposedMappingsSteer` (`:3200`, `:3335`) is set. Nothing in the repo writes that key.
4. learning-svc reads the week's objective in `canonicalTargetForPlanner` (`services/learning-svc/src/services/instructional-target.ts:792-866`). The exact line is `:802`: `const first = details.find((d) => d.text !== null) ?? null;`. A weekly plan overrides it through `selectWeeklyObjective` (`services/learning-svc/src/services/weekly-plan-target.ts:144-260`).
5. `withTeacherObjectiveBinding` (`instructional-target.ts:358-368`) marks a teacher objective with no skill refs as `teacher_objective_unbound`.
6. The call site is `services/learning-svc/src/routes/lesson-shell.ts:3731-3755`; planner input at `:4135-4150`.
7. `canonicalFocusSets` (`services/learning-svc/src/services/adaptive-lesson-planner.ts:254-262`) turns skill refs into the focus. Unbound gives no focus, so the default walk runs.
8. ai-svc `_build_curriculum_grounding_block` (`services/ai-svc/src/ai_svc/services/prompt_builder.py:976-1110`) reads the role at `:997` and objective text at `:1017`. Unbound says "PRACTICE ONLY".
9. Prod lesson mode is `llm_test_bridge` (`infra/helm/aivo-service/values-production-learning-svc.yaml:54`).

## 2. Findings

### P0

**CS-1 · A teacher cannot make Aivo teach most class objectives, and cannot fix it.**
- What is wrong. Lessons follow a class objective only when its skill mapping is confirmed (`curriculum_resolver.py:3242`; `instructional-target.ts:358-368`; `adaptive-lesson-planner.ts:254-262`). A mapping is confirmed only from a catalogue-validated standard code (`services/family-svc/src/lib/objective-mapping.ts:690-692`). Everything else is proposed or unmapped. Model proposals need `aivo-educore` (`objective-mapping.ts:25-31`), whose serving deploy is held and still a placeholder (`infra/helm/aivo-service/values-production-model-serving-svc.yaml:60`; `infra/k8s/model-serving/model-cache.yaml:165`), so in prod most objectives become unmapped. The web screen says "Needs mapping" and "stay practice-only until it is mapped" (`apps/web/messages/en.json:11681,11684`). There is no way to map. The client calls only GET and confirm-batch (`apps/web/src/lib/api/teacher-curriculum.ts:715-740`). The panel only confirms (`ObjectiveMappingsPanel.tsx:226,240`). The server's PATCH with replace and no_match (`curriculum-workspace.ts:2370`) has no client. The skill picker and suggestion routes are allowlisted (`apps/web/src/lib/services/bff-allowlist.ts:524,532`) but do not exist in family-svc; only their audit labels do (`services/family-svc/src/lib/audit.ts:188-194`). The approved teacher sample is built on that missing route (`design/samples/2026-12-clean/ADULTS.md:26`). Weekly-plan objectives can be at most proposed (`objective-mapping.ts:985-988`) and there is no route to confirm them (`weekly-plans.ts:468-1309` has none).
- Who. Teachers (core job), learners (practice instead of the class topic), parents (told it follows the plan, CS-4).
- Fix direction. Build the skill-options and mapping-run routes, wire PATCH replace and no_match, and add weekly-plan mapping decisions. Put proposals in the teacher's Review destination with the named-adult decision (D15).
- Lane. Devin (routes and contract), then Codex and Antigravity (screen).

**CS-2 · The learner is told "From your class this week" when the unit was a guess.**
- What is wrong. The chip claims class alignment from source and role only (`apps/web/src/components/learner/lesson-shell/WhyLessonChip.tsx:43-46,73-80`; mobile twin `apps/mobile/src/components/WhyLessonChip.tsx`). Copy: "From your class this week: {unit}. This lesson teaches it!" (`apps/web/messages/en.json:9534-9535`). The main resolver accepts any unit pick, including `first_unit_fallback` and the gap pick (`curriculum_resolver.py:2399-2401,3133-3137`). The holiday path already refuses the fallback (`:1620-1621`), so the code knows it is not "this week". The pick reason is recorded (`:786`) but nothing outside brain-svc reads it (git grep for `unitSelection` in apps, packages, learning-svc and ai-svc returns nothing). With no class calendar (CS-6) the fallback is the normal case. The teacher's coverage view, which needs a pacing window (`services/learning-svc/src/routes/teacher-objective-coverage.ts:26,135,172`), then shows no active unit while the learner hears Unit 1 is this week's topic. The parent summary says the same ("This week's class topic is ...", `adaptive-lesson-planner.ts:911`).
- Who. Learners, parents, teachers.
- Fix direction. Carry `unitSelection` to the session. Say "this week" only for `syllabus_pacing` or `pacing_week_title`; otherwise say "From your class plan".
- Lane. Devin (contract), Antigravity (web and mobile chip), Codex (copy in ten locales).

**CS-3 · "Pacing updated" shows when no learner was updated.**
- What is wrong. A receipt becomes `applied` when there are no affected learners (`services/brain-svc/src/brain_svc/services/pacing_receipts.py:181`) and when every learner was skipped for no calendar or not school-bound (`:329-340`). The status route does not read the applied and skipped counts that the table holds (`packages/db/src/schema/pacing.ts:214-215` vs `curriculum-application-status.ts:169-177`). The web chip ignores the detail and shows "Pacing updated" (`PublishedDetail.tsx:41,57`; `en.json:11647`). With no calendar path in prod (CS-6), this is the usual outcome.
- Who. Teachers.
- Fix direction. Return applied and skipped counts and reasons. Show "No learners updated: no class calendar" instead of the green chip.
- Lane. Devin (route), Codex (chip and copy).

**CS-4 · Parents are told the subject "now follows the teacher's published plan", in English, whatever happened.**
- What is wrong. On publish, each parent with a linked request gets the title `${version.subject} now follows the teacher's published plan` (`curriculum-workspace.ts:2220-2226`). It is sent whether or not any objective steers (mapping is best effort, `:2080`) and whether the learner is even read for that scope (CS-12). The string is English and no client localises the `curriculum_published` type (git grep in apps returns nothing).
- Who. Parents.
- Fix direction. Send a typed event with counts, render it from the ten-locale catalogue, and word it as "The teacher shared a plan" until objectives steer.
- Lane. Devin, then Codex for copy.

### P1

**CS-5 · Within a unit, lessons stay on the first objective for the whole unit.**
- What is wrong. The syllabus path always takes the first objective with text (`instructional-target.ts:802`). There is no weekly step through a unit. Only a weekly plan moves on (`weekly-plan-target.ts:144-260`). Once that objective is mastered, the sequencer leaves it and the binding is unbound (`services/learning-svc/src/services/skill-sequencer.ts:350-468`).
- Who. Learners, teachers.
- Fix direction. Pick the objective by date within the unit window or by evidence, as the weekly path does.
- Lane. Devin.

**CS-6 · There is no production way to give a class a calendar, and the teacher never sees unit dates.**
- What is wrong. The only class calendar import is behind `districtReadinessCenter`, off in prod and staging (`CalendarImportCard.tsx` on `apps/web/src/app/admin/district/readiness/page.tsx`; `pacing.py:993`). The manual `PUT` (`pacing.py:608`) has no client. Teacher pacing routes are allowlisted but missing (`bff-allowlist.ts:528-529,534`). Publish asks brain for unit pacing (`curriculum-workspace.ts:2269`), but with no calendar the units stay undated and the resolver falls back (`curriculum_resolver.py:3140-3180`). The computed, undated or degraded pacing record is never shown on web or mobile. Whether stated syllabus dates fill the pacing window without a calendar is not confirmed.
- Who. Teachers, learners (feeds CS-2, CS-3).
- Fix direction. Give teachers or school admins a calendar step outside the readiness centre, and show the unit pacing with its state.
- Lane. Lead (flag and owner choice), Devin (routes).

**CS-7 · The mapping panel diverges from the approved teacher sample and from D15.**
- What is wrong. The sample labels the item "AI proposal", gives Confirm match and Decline, and asks "Confirm this choice?" before sending (`design/samples/2026-12-clean/teacher.html`, syllabus block). The panel says "Proposed skill match" without saying AI or the source, has no Decline, and "Confirm all proposed" sends at once (`ObjectiveMappingsPanel.tsx:240`). The panel also renders on a published version (`PublishedDetail.tsx:186-190`), so one tap changes a plan in force. Checkboxes are 16 px (`ObjectiveMappingsPanel.tsx:281`) and buttons 32 px (`:254`), under the 44 px adult target.
- Who. Teachers.
- Fix direction. Match the sample: AI label with source, Confirm and Decline per item, a confirm step for bulk and for published versions, 44 px targets.
- Lane. Codex (visual), Antigravity (interaction and accessibility).

**CS-8 · The draft never says it was machine-read, or how.**
- What is wrong. The parser falls back to a heuristic and records `parse_mode` and `llm_skipped_reason` (`services/ai-svc/src/ai_svc/services/term_syllabus_parser.py:1529,1837-1854`). The API returns `parseMode` (`curriculum-workspace.ts:1081,1509,1545,3022`), but no web or mobile screen renders it. Units and objectives arrive as a finished draft with no AI-proposal wording (D15).
- Who. Teachers.
- Fix direction. Show "Read by Aivo, check every unit" and the parse mode on the review screen.
- Lane. Codex, with Devin for the field contract.

**CS-9 · In production the weekly plan screen cannot be reached by a teacher who has classes.**
- What is wrong. The class-sync overview is gated on `classroomSync` (`services/integration-svc/src/routes/teacher-class-sync.ts:100`), though its own comment says direct upload is "fully equivalent" (`:19-21`). With the flag off, the page shows a disabled state (`apps/web/src/app/teacher/classroom-sync/page.tsx:106`). The only links to `/teacher/weekly` are in the no-classes branch (`:71`) and the success branch (`:127`). The nav registry has no weekly entry (`packages/nav-registry/src/registry.ts:267-299`). The syllabus link flow is reachable only from the gated overview.
- Who. Teachers on web.
- Fix direction. Split the direct-upload overview from the LMS gate and link Weekly from Classwork.
- Lane. Lead (flag), Antigravity (navigation).

**CS-10 · Weekly plan copy promises practice that may not happen.**
- What is wrong. "Aivo builds real practice from it" (`en.json:12030`) and "Active this week" (`:12058`) show with no steering state, while typed weekly objectives can never steer (CS-1).
- Who. Teachers.
- Fix direction. Show per objective: steering, practice only, or needs a match.
- Lane. Codex (copy), Devin (status field).

**CS-11 · A second teacher's publish silently ends another teacher's plan.**
- What is wrong. Publish supersedes every live assignment of the same authority level for the scope and subject, without checking the author (`packages/db/src/curriculum-publication.ts:445-452`). Neither teacher is warned.
- Who. Co-teachers, learners.
- Fix direction. Refuse or ask when the live assignment belongs to another teacher; tell the other teacher.
- Lane. Devin.

**CS-12 · A class publish does not reach learners who are not marked in school.**
- What is wrong. For a learner whose `schooling_mode` is NULL, homeschool, or hybrid with a home subject, only LEARNER-scope rows count (`curriculum_resolver.py:2112-2114,2206-2216`). Learners with no school are left NULL by design (`packages/db/drizzle/0132_curriculum_mode_canonical.sql:42-45`). The teacher still gets a publish count. Whether class enrolment sets `schooling_mode` was not confirmed.
- Who. Teachers, learners in a class without a school record.
- Fix direction. Count and show these learners at publish, or treat an accepted classroom link as school-bound for that subject (owner question 2).
- Lane. Devin, Lead.

**CS-13 · Mobile teachers cannot upload a file, decide matches or see what applied.**
- What is wrong. Mobile intake is paste text only (`apps/mobile/src/screens/TeacherSyllabus.tsx:212`). No mobile code calls the mappings or application-status routes (only the parent `CurriculumTab.tsx` mentions mappings, for copy).
- Who. Teachers on phones.
- Fix direction. Add a document picker, the decision list and the status card.
- Lane. Antigravity.

**CS-14 · Parents read English sentences written on the server.**
- What is wrong. `parentFacingSummary` is English prose built in learning-svc (`adaptive-lesson-planner.ts:875-992`) and shown as is on web (`AdaptationExplainabilityCard.tsx:241`) and mobile (`ParentHome.tsx:663`). The unbound case is honest (`:928`); the language is the problem. Same for CS-4.
- Who. Parents in nine locales.
- Fix direction. Send a reason code and values; render from `apps/web/messages/*.json` and the mobile catalogue.
- Lane. Devin, then Codex.

**CS-15 · Nothing tells a parent or therapist how the class topic went.**
- What is wrong. Weekly highlights cover lessons, mastery, streak and goals only (`services/family-svc/src/routes/weekly-highlights.ts:1-45`). The teacher has objective coverage; the parent has none. No therapist surface was found in `apps/web/src/app/(staff)` or `(iep-workspace)`.
- Who. Parents, therapists.
- Fix direction. Add a "this week in class" line from objective coverage (taught, bridge, practice, not started).
- Lane. Devin, Codex. Owner question 3.

**CS-16 · The honest surfaces are off on staging too, so nothing proves them.**
- What is wrong. whyLessonPanel, teacherWillTeachPreview, holidayPlans, districtReadinessCenter, classroomSyncFocus and parentHomeschoolCurriculum are off in both (`infra/k8s/base/enterprise/feature-flags-configmap.yaml:145,153-156,248`; no staging override in `values-staging.yaml:106-111`).
- Who. Release, all roles.
- Fix direction. Turn them on in staging behind a test tenant and add e2e coverage before any prod change.
- Lane. Lead.

**CS-17 · No signal shows whether class objectives steer lessons.**
- What is wrong. No counter was found for bound, bridge and unbound lessons, or for unit pick reason (git grep for counters in `services/learning-svc/src` and for pick-reason metrics in `services/brain-svc/src` returned nothing). Only a legacy fallback counter exists (`curriculum_resolver.py:2204`).
- Who. Owner, operators.
- Fix direction. Count binding outcome and unit pick reason per tenant; alert on high unbound share.
- Lane. Devin, Lead.

### P2

**CS-18 · Raw ids on the teacher screen.** Scope UUID and receipt ids in mono (`PublishedDetail.tsx:59,68,70`). Show the class or learner name. Lane: Codex.

**CS-19 · File pickers accept types the server rejects.** `.doc` (`IntakeModal.tsx:32`), `.doc` and `image/*` (`apps/web/src/components/teacher/weekly/WeeklyPlanUpload.tsx:139`), `.md` (`apps/web/src/components/parent/curriculum/ParentHomeCurriculumFlow.tsx:377`) against the server list (`curriculum-storage.ts:23-72`). Whether weekly uploads use the same validator was not confirmed. Lane: Antigravity.

**CS-20 · Header links are 40 px.** `TeacherCurriculumPageClient.tsx:209,217,224`. Raise to 44 px. Lane: Codex.

**CS-21 · Upload status stops polling before the parse can finish.** 20 polls at 3 s (`IntakeModal.tsx:33-34,147`) against a 300 s parse timeout (`curriculum-parse.ts:71`). Show "still reading" and keep the draft findable. Lane: Antigravity.

**CS-22 · Dead tutor-named alignment code.** `alignSyllabus` (`services/family-svc/src/lib/syllabus-alignment.ts:912`) and its tutor map (`:68-76`) are never called. Remove (D12). Lane: Devin.

**CS-23 · OCR reads English only.** Default `eng` (`syllabus-alignment.ts:503-506`); no `SYLLABUS_OCR_LANGS` in `infra`. Scanned syllabi in other locales read badly. Lane: Devin.

## 3. What must stay

- File safety: size, extension, MIME and magic-byte checks and clamd scan (`curriculum-storage.ts:22-121`); prod parse holds until clean (`curriculum-parse.ts:641`).
- Parse jobs with lease, heartbeat, retries and dead letter (`curriculum-parse.ts:1-28,69`); unreadable files stop without a version (`:727-760`).
- A draft is always NEEDS_REVIEW and only a teacher publishes (`curriculum-parse.ts:818-840`; `curriculum-workspace.ts:1959`).
- Revision compare-and-set and the conflict compare in the editor (`ReviewEditor.tsx:243`).
- Atomic publication with outbox (`packages/db/src/curriculum-publication.ts`).
- Mapping honesty: nothing invented, unvalidated codes only propose (`objective-mapping.ts:20-35`).
- Bound, bridge and unbound binding (`packages/pedagogy/src/adaptive/curriculum-target.ts:207-248`), the "PRACTICE ONLY" prompt (`prompt_builder.py:976-1110`) and the honest unbound parent sentence (`adaptive-lesson-planner.ts:928`).
- The chip's rule that provenance alone never claims class alignment (`WhyLessonChip.tsx:39-46`) and its file-name filter (`:54-62`).
- Reserve lessons pinned to the exact grounding key (`lesson-script-generator.ts:646`).
- Break content not read as the class objective when holidays are off (`instructional-target.ts:955-970`), and the holiday path refusing the fallback unit (`curriculum_resolver.py:1620-1621`).
- IEP context failing closed (`lesson-shell.ts:4328-4362`).
- Objective coverage with its four states (`teacher-objective-coverage.ts:1-27`).
- Application-status vocabulary of pending, failed and unknown, never guessed (`curriculum-application-status.ts:106-128`).

## 4. Questions for the owner

1. Who confirms an objective-to-skill match when the teacher does not: should a proposed match ever steer (the unused tenant key at `curriculum_resolver.py:3200`), and should a school or district admin be able to decide for a class?
2. Should a learner in a teacher's class but with no school record follow the class plan? Today they do not (CS-12).
3. Should the parent see class-topic progress, and should therapists see class context at all?
4. Who owns the class calendar in a school with no district readiness rollout: teacher, school admin or district?
5. When two teachers publish for the same learner and subject, which plan wins, or must they agree?
6. Is `classroomSync` meant to gate direct upload and weekly plans, or only the LMS part?

## 5. Counts

Findings: P0 4 (CS-1 to CS-4), P1 13 (CS-5 to CS-17), P2 6 (CS-18 to CS-23). Total 23.

Journey steps (17): built 4, partial 7, behind a flag off in production 5, missing 1, dead code 0.

| Status | Steps | Count |
| --- | --- | --- |
| built | 3, 5, 8, 14 | 4 |
| partial | 1, 2, 4, 6, 7, 12, 16 | 7 |
| behind a flag off in production | 9, 10, 11, 13 (panel; the fallback chip is built), 15 | 5 |
| missing | 17 | 1 |
| dead code | none as a step (CS-22 is dead code inside step 2) | 0 |

Note: step 13 is counted under the flag row because the designed panel is off; the legacy chip it falls back to is built.

## Verdict

The loop is open in production and only slightly less open on staging. Upload, parse, review and publish work in production with no flag, and the published plan does reach the lesson planner (`lesson-shell.ts:3731-3755` to `instructional-target.ts:802`). It breaks at the objective-to-skill match: a class objective steers only when confirmed, confirmation needs catalogue codes or a model that is held in production, and a teacher has no way to map, decline or confirm weekly objectives (CS-1). So most class topics become practice only. It breaks again at the calendar: production has no way to date units, so the unit is a fallback guess and the syllabus path never moves past the first objective (CS-5, CS-6). Coming back, adults are told the opposite of what happened: "Pacing updated" with no learner updated (CS-3), "now follows the teacher's published plan" with nothing steering (CS-4), and the learner hears "From your class this week" about a guessed unit (CS-2). Staging adds LMS sync, but focus influence, the why-lesson panel, will-teach, holiday and calendar import are off there too (CS-16), so neither environment closes the loop today.
