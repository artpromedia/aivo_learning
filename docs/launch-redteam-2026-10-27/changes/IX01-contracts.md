# IX01 — the frozen contracts the frontends build against

**This is the single handoff for FX01–FX05 (sections 1–6) and FX06–FX09
(sections 7–13, added by IX03).** Every payload below exists on
this branch, is pinned by a contract test in its owning service, has a typed
fixture in `@aivo/ui-state-contracts` (`packages/ui-state-contracts/src/
payloads.ts`) for the `NEXT_PUBLIC_AIVO_CONTRACT_STUBS=1` stubs, and — where
the web calls it through the BFF — has an allowlist entry in
`apps/web/src/lib/services/bff-allowlist.ts`. Import the fixtures; do not
hand-copy shapes. Closed enums are exported as consts beside each fixture.

Where this doc and the IX01 prompt text disagree, THIS DOC (and the fixtures)
follow the code's reality; each deviation is marked **[deviation]**.

Contract tests (the freeze): `services/assessment-svc/test/
ix01-contract-placements.test.ts`, `services/learning-svc/tests/
ix01-contract-lesson-shell.test.ts`, `services/engagement-svc/tests/
ix01-contract-levels.test.ts`, plus the IX03 suites listed under Mechanics. A
backend change that moves a shape breaks one of these, never the web
silently.

---

## 1. Placements — "Here is where you start" (FX01) — real since BX02

`GET /api/baseline/:learnerId/placements` (assessment-svc; BFF: GET
`assessment /api/baseline/:param/placements`).
**[deviation]** The prompt wrote `/api/assessment/baseline/:id/placements`;
the real route lives under the service's own `/api/baseline` prefix.

```ts
// FIXTURE_BASELINE_PLACEMENTS — BaselinePlacementsPayload
{
  learnerId: string,
  gradeBand: string | null,
  baselineCompletedAt: string | null,   // ISO; null = never finished
  placements: Array<{
    subjectKey: string,                 // canonical ("math", "social-studies", …)
    tutorSlug: string | null,
    status: "placed" | "insufficient_items" | "not_measured" | "observation",
    deliveryBand: string | null,        // ALWAYS null for social/speech
    confidence: number | null,          // 0..1, only when status === "placed"
    itemsSeen: number,
  }>,
}
```
`BASELINE_PLACEMENT_STATUSES` is the closed status set. Render rules:
`placed` = measured band; `insufficient_items`/`not_measured` = served at the
enrolled grade AND the copy must say so; `observation` (SEL) = evidence
exists, never a band. 14 academic rows + `social` + `speech`.

## 2. Lesson-shell prepare (FX01/FX04) — real since BX01/BX02/BX03

The READY response's goal card and probe label
(`FIXTURE_PREPARE_LESSON_GOAL`, `FIXTURE_PREPARE_PLACEMENT_PROBE`):

```ts
lessonGoal: {
  goal: string,
  kind: "objective" | "practice" | "probe",       // LESSON_GOAL_KINDS
  warmUp: string | null,                          // ALWAYS non-null on a bridge serve
  role: "target" | "bridge" | "unbound" | "open_topic" | null,  // SERVED_ROLES
  supports: Array<"read_aloud" | "visuals" | "small_steps">,
  bridgeKind: string | null,
  plannedSessions: { low: number, high: number } | null,
}
placementProbe?: {                                 // present iff kind === "probe"
  subjectKey: string,
  reason: "insufficient_items" | "not_measured",   // closed set
  tutorSlug: string,
}
```
**[deviation]** The prompt asked for a typed `placement_probe` STATE; BX02
shipped the probe as a labelled READY serve (`lessonGoal.kind: "probe"` +
`placementProbe`) — the learner still gets a lesson, honestly labelled
("Let's find your level"), never a refusal. `servedRole` for adult surfaces
rides `quality_gate_result`, not the learner payload.

Typed NON-ready replies (fixtures + `PREPARE_TYPED_REPLY_STATUS` map
code→HTTP): 422 `unknown_graph_skill` (+graphSkillId, subject), 403
`open_topic_disabled` (retryable:false), 429 `open_topic_daily_cap`
(retryable:true, cap), 503 `open_topic_unavailable` (retryable:true, reason),
503 `lesson_generation_unavailable` (retryable:true, state:"preparing",
reason). Every one carries `error === code`.

New prepare REQUEST fields (BX03): `objectiveGraphSkillId?: string` (from
intake; server re-validates) and `openTopic?: { subjectText: string }`
(kill-switched server-side; expect the 403 until the open-topic scorecard is
sealed).

## 3. Complete response rewards (FX02) — real since BX04

`POST /api/learning/lesson-shell/:sessionId/complete` →
`FIXTURE_LESSON_COMPLETE_REWARDS` (`LessonCompleteRewardsEnvelope`):

```ts
rewards?: {                 // ABSENT when the sync echo missed — NEVER null.
  xpAwarded: number,        // server-computed; the outbox still lands the award
  totalXp: number,
  level: number,
  xpForNext: number,
  levelUp: { from: number, to: number } | null,
  newBadges: string[],
  streak: { current: number, tier: string },
  questsAdvanced: Array<{ questId: string, score: number, completed: boolean }>,
}
```
**[deviation]** Richer than the prompt's sketch (`totalXp`, `xpForNext`,
`questsAdvanced` exist; `levelUp` carries no tutorSlug). When `rewards` is
absent, render a neutral "XP on its way" state — the award is durable
(transactional outbox), only the echo raced.
**Breaking call sites to DELETE (the backend refuses them with 400
`client_xp_not_allowed`):** `apps/web/src/lib/api/index.ts` `awardXp`
(~line 1061) and the completion-screen award call in
`apps/mobile/src/screens/Complete.tsx` (~lines 50-67). `xpAmount` is gone
from the public award schema; only `sel_checkin`, `break_activity`,
`daily_login` remain client-postable, each requiring an `evidenceRef` and
subject to daily caps (429 `daily_event_cap`).

## 4. Levels (FX02/FX01) — real since BX04 (+BX01 fields)

`GET /api/engagement/learners/:learnerId/levels` (BFF: GET `engagement
/api/engagement/learners/:param/levels`) → `FIXTURE_ENGAGEMENT_LEVELS`:

```ts
{ learnerId: string,
  levels: Array<{
    tutorSlug: string, subjectKey: string,
    deliveryBand: string | null, gradeBand: string | null,
    skillsMastered: number, skillsToGrade: number, caughtUp: boolean,
  }> }
```

## 5. Tutors readiness (FX04 hub) — real since IX01 (BX03/BX05 semantics)

`GET /api/learning/lesson-shell/tutors` — unchanged `{ tutors, homework }`.
With `?learnerId=` (authed, learner-access checked) additionally:

```ts
{ learnerId: string,
  readiness: Record<tutorSlug, {
    readiness: "ready" | "practice_only" | "preparing" | "none",  // TUTOR_READINESS_STATES
    nextLessonTitle: string | null,
    deliveryBand: string | null,   // null on the learner's own read (IX03)
  }> }
```
(`FIXTURE_LESSON_SHELL_TUTORS`, `FIXTURE_LESSON_SHELL_TUTORS_FOR_LEARNER`.)
A projection for the hub — prepare remains the authority and may still answer
its own typed states.

On the learner's own read (the child's token, `relationship === "self"`),
every `readiness[*].deliveryBand` is null. The band is the child's level, so
the child never receives it. Parents and teachers still get it. The frozen
shape already allows null, so the fixtures are unchanged.

## 6. Topic intake (FX04) — real since BX03

`POST /api/learning/lesson-shell/intake` `{ learnerId, text? , photoRef? }`
(BFF entry added) → the `IntakePayload` union
(`FIXTURE_INTAKE_RESOLVED` / `FIXTURE_INTAKE_UNRESOLVED` /
`FIXTURE_INTAKE_OPEN_TOPIC`, `INTAKE_STATES`):

```ts
| { state: "resolved", tutorSlug, graphSkillId, gradeTarget,   // skill's own band, non-null
    confidence: "high" | "medium", skillTitle, standardCode: string | null }
| { state: "unresolved", reason, tutorSlug?, openTopicAvailable: boolean }
| { state: "open_topic",
    openTopic: { subjectText, tutorSlug, gradeTarget, deliveryLevel },   // last two null on the learner's own read
    prepareTutorSlug: string }
```
On the learner's own read (`relationship === "self"`),
`open_topic.openTopic.gradeTarget` and `openTopic.deliveryLevel` are null.
Side by side they would show the child's grade gap. Prepare reads only
`openTopic.subjectText`, so nothing changes for it. `resolved.gradeTarget` is
kept: it is the band of the skill the child asked about, not the child's own
level, and the contract marks it non-null. Parents and teachers get every
value.
**[deviation]** The prompt sketched `{state:"unresolved", suggestions:
tutorSlug[]}` — reality carries the detector's single `tutorSlug` plus
`openTopicAvailable`; with the open-topic switch on, unresolved text routes
to the `open_topic` state instead of a dead end. On `resolved`, call prepare
with `objectiveGraphSkillId`; on `open_topic`, call prepare with
`tutorSlug: prepareTutorSlug` + `openTopic`.

---

## IX03 additions (2026-10-26)

FX06–FX09 build against the seven payloads below. Five were already real
(BX06, BX07, BX08). Two are new reads that IX03 item 3 added: section 12
(taught vs labelled) and section 13 (answer-request counts). The rules are
the same as sections 1–6. Fixtures are in `payloads.ts` under the numbered
banners 7–13. Each payload has a contract test in its owning service, and
each browser-facing route has a BFF entry.

## 7. Objective mappings — the teacher's review screen (FX06) — real since BX06

`GET /api/teacher/curriculum/versions/:versionId/mappings` and `PATCH` the
same path (family-svc `src/routes/curriculum-workspace.ts`; BFF, new:
GET|PATCH `family /api/teacher/curriculum/versions/:param/mappings`).
Auth: a TEACHER JWT for the version's own author in the same tenant.
Another teacher's version reads 404. The teacher must also hold a live
relationship to every learner and classroom the version is assigned to,
else 403 (`learnerIds` names the learners). Contract test:
`services/family-svc/test/ix03-contract-mappings-and-settings.test.ts`.
**[deviation]** BX06.md wrote `:id`; the route param is `:versionId`.

```ts
// FIXTURE_CURRICULUM_VERSION_MAPPINGS — CurriculumVersionMappingsPayload
{
  versionId: string,
  status: string,                          // DRAFT | NEEDS_REVIEW | … | PUBLISHED | SCHEDULED
  subject: string, gradeLevel: string | null,
  parseMode: "model" | "heuristic" | null, // CURRICULUM_PARSE_MODES
  policy: { proposedMappingsSteer: boolean },
  summary: { total, confirmed, proposed, unmapped: number,
             bySource: { standard, model, teacher, none: number },
             reviewObjectiveIds: string[] },
  reviewList: string[],                    // === summary.reviewObjectiveIds
  units: Array<{
    id: string, termNumber: number, orderIndex: number, title: string,
    pacingStart: string | null, pacingEnd: string | null,   // YYYY-MM-DD
    objectives: Array<{
      id: string, orderIndex: number, text: string,
      standards: Array<{ code: string, validationStatus: "pending" | "valid" | "unrecognized" | "invalid" }>,
      skillRefs: Array<{ graph: string | null, skillId: string, title: string | null,
                         gradeBand: string | null, standardCode: string | null }>,  // read from the real graph
      mappingSource: "standard" | "model" | "teacher" | null,
      mappingStatus: "proposed" | "confirmed" | "unmapped",
      mappingConfidence: number | null,    // 0..1, model proposals only
      steering: boolean,                   // steers lessons now
      needsReview: boolean,
    }>,
  }>,
}
// FIXTURE_MAPPING_DECISIONS_REQUEST — PATCH body (1..200 decisions, one per objective, all-or-nothing):
{ decisions: Array<{ objectiveId: string, action: "confirm" | "replace" | "no_match", skillId?: string }> }
//   (the single-decision form { objectiveId, action, skillId? } is accepted too)
// FIXTURE_CURRICULUM_VERSION_MAPPINGS_DECIDED — PATCH 200: the same payload + { weeklyPlansUpdated: string[] }
// Typed refusals (MAPPING_TYPED_REFUSAL_STATUS):
//   FIXTURE_MAPPING_NOTHING_TO_CONFIRM     409 { error, code: "nothing_to_confirm", objectiveId }
//   FIXTURE_MAPPING_UNKNOWN_SKILL          422 { error, code: "unknown_skill", objectiveId, skillId }
//   FIXTURE_MAPPING_SKILL_SUBJECT_MISMATCH 422 { error, code: "skill_subject_mismatch", objectiveId, skillId }
```

Closed enums: `OBJECTIVE_MAPPING_STATUSES` (3), `OBJECTIVE_MAPPING_SOURCES`
(3), `OBJECTIVE_MAPPING_ACTIONS` (3), `STANDARD_VALIDATION_STATUSES` (4),
`CURRICULUM_PARSE_MODES` (2).

Render rules:
- `steering: false` with `mappingStatus: "proposed"` reads "suggested — not
  yet used". A proposal steers only when the tenant sets
  `policy.proposedMappingsSteer`.
- `needsReview` drives the review list.
- Never call a `proposed` mapping validated.
- `replace` takes only a real skill-graph id in the version's subject.

The fixture is one `confirmed`/`standard` objective (`4.NBT.B.4` →
`ccss-math.4.NBT.B.4`) and one `unmapped` objective on the review list. The
contract test checks that the fixture's skill ref and counts equal what the
real route reports for the same rows.

**[deviation]** `parseMode` is `"model"` | `"heuristic"`, matching the
`curriculum_versions.parse_mode` CHECK. It is never `"llm"`.
**[deviation]** `weeklyPlansUpdated` holds the ids of the live weekly plans
whose copied mapping was synced. It is not a count.
**[deviation]** The 409 for a closed version
(`"A ${status} version's mappings are closed."`) carries no `code`.

## 8. `teacherAlignment` + `holidayLearning` — the family's two settings (FX07/FX08) — real since BX06 (item 8) and BX08 (item 5)

`GET /api/family/learner-settings/:learnerId` and `PUT` the same path
(family-svc `src/routes/parent-dashboard.ts`; BFF, new: GET|PUT `family
/api/family/learner-settings/:param`). Auth: the PARENT who owns the learner
(`verifyParentOwnership`). Anyone else, including the child's teacher and
the child, gets 403 `{error: "Forbidden"}`. Same contract test as section 7.

```ts
// FIXTURE_LEARNER_ALIGNMENT_SETTINGS — the frozen subset of the GET / PUT 200 body
{
  learnerId: string,
  alignmentPreferences: { teacherAlignment?: "on" | "off", holidayLearning?: "automatic" | "ask_me" | "off" },
  alignmentEffective:       { teacherAlignment: "on" | "off", source: "learner" | "tenant_default" | "platform_default" },
  holidayLearningEffective: { holidayLearning: "automatic" | "ask_me" | "off", source: "learner" | "tenant_default" | "platform_default" },
}
// FIXTURE_ALIGNMENT_SETTINGS_UPDATE_REQUEST — PUT body. Send ONLY this block; null clears a key back to the default:
{ alignmentPreferences: { teacherAlignment?: "on" | "off" | null, holidayLearning?: "automatic" | "ask_me" | "off" | null } }
// FIXTURE_ALIGNMENT_PREFERENCES_INVALID — 400 { error, code: "invalid_alignment_preferences", field? }; nothing is stored
```

Closed enums: `TEACHER_ALIGNMENT_VALUES` (2), `HOLIDAY_LEARNING_VALUES` (3),
`ALIGNMENT_SETTING_SOURCES` (3). Platform defaults (decision D-28,
`PLATFORM_ALIGNMENT_DEFAULTS`): `teacherAlignment: "on"`, `holidayLearning:
"ask_me"`. Each effective value resolves in this order: the learner's own
setting, then the tenant default, then the platform default.

The contract test PUTs the fixture request and checks that the answer is the
fixture.

**[deviation]** The route returns the whole `learner_settings` row:
accommodations, learningGoals, notifications, tutorPreferences and
timestamps, around these four keys. Only the four keys are frozen here. A PUT
that omits a block keeps the stored one, so never send stale copies of the
other blocks.

## 9. Break-mode target provenance on the lesson payload (FX08) — real since BX08 (learner-copy wiring landed)

The learner copy is `curriculumProvenance` on `GET
/api/learning/lesson-shell/:sessionId` and on the session reads (`GET
/api/learning/sessions/:id`, the session list, create), built by
`learnerSessionProvenance` (learning-svc `services/holiday-target.ts`). BFF:
both routes were already listed.

The prepare READY response carries no provenance blob. On a break day its
`curriculum.deliveryMode` is `"holiday_prep"` | `"summer_bridge"` and
`lessonGoal.goal` starts `BREAK_PREVIEW_GOAL_PREFIX` ("A head start on
what's next: "). Contract test (no database):
`services/learning-svc/tests/ix03-contract-break-provenance.test.ts`.

```ts
// FIXTURE_LESSON_BREAK_PROVENANCE — the break blocks inside the learner copy
{
  breakTarget:   { mode: "holiday_prep" | "summer_bridge", nextTermSource: "teacher_syllabus" | "skill_graph" | null,
                   breakId: string | null, firstSchoolDay: string | null /* YYYY-MM-DD */ },
  breakPreview?: { mode: string | null, nextTermSource: string | null, classClaimAllowed: boolean },
}
// FIXTURE_BREAK_TARGET_PROVENANCE_ADULT — the PERSISTED adult record
//   (lesson_sessions.curriculum_provenance.breakTarget; brain-svc _BREAK_TARGET_PROVENANCE_KEYS):
{ mode, previewBand: string | null, deliveryLevel: string | null, enrolledGrade: string | null,
  capped: boolean, basis: "delivery_level" | "enrolled_grade_assumed" | "terminal" | "unresolvable" | null,
  nextTermSource, breakId, firstSchoolDay }
```

Closed enums: `BREAK_TARGET_MODES` (2), `NEXT_TERM_SOURCES` (2),
`PREVIEW_BASES` (4). `BREAK_LEVEL_FIELDS` names the five level fields
(`previewBand`, `deliveryLevel`, `enrolledGrade`, `capped`, `basis`), which
never reach a learner payload.

Render rules:
- The child sees the goal line and, at most, "School break".
- No level words: no "below grade", no "grade N level", no "behind".
- The "Why this lesson" card names a class goal only when `objectiveBinding`
  is `bound` or `bridge` with `classClaimAllowed`, and never on a break day.
  Otherwise `learnerSessionProvenance` drops `unit` and `objectiveText`. On a
  break day the learner `breakPreview.classClaimAllowed` is always `false`.
- The learner copy carries no grade field on any day: `gradeLevel`,
  `upcomingGradeLevel` and `planGradeLevel` are dropped on school days too.
  These routes give every caller the learner copy, so a parent's read has no
  grade fields either. Only the stored row and the adult-only surfaces keep
  them.

**[deviation]** No adult route serves the level fields yet.
`FIXTURE_BREAK_TARGET_PROVENANCE_ADULT` documents the stored record for the
teacher and parent views a later prompt adds. Do not build UI against it
until a route serves it.
The learner-copy wiring in `sessions.ts` and `lesson-shell.ts` has landed.
This section is still pinned by the pure functions
(`learnerSessionProvenance`, `breakTargetProvenance`), so a change to the
copy fails the suite instead of drifting.

## 10. `answerWithholding` on tutor and homework replies (FX09) — real since BX07

`POST /api/tutors/homework/session/:sessionId/message` (tutor-svc
`routes/homework.ts`) and `POST /api/tutor/session/:sessionId/message`
(`routes/chat.ts`; start: `POST /api/tutor/session/start`). Auth: the
learner-ownership checks those routes already run. BFF: the homework message
route was already listed; new (tutor): `POST /api/tutor/session/start`,
`POST /api/tutor/session/:param/message`. Contract test:
`services/tutor-svc/tests/ix03-contract-answer-withholding.test.ts`. It uses
a real Postgres with ai-svc stubbed at the network boundary; the stubbed model
leaks "42" and the server withholds it.

```ts
// FIXTURE_HOMEWORK_HELP_REPLY — homework message 200 (this one was withheld)
{ response: string, model: string /* aivo-* id or "deterministic" */, messageCount: number,
  integrityGated?: true, policyOutcome: "not_applicable" | "unavailable" | "pass" | "deny",
  policyEnforcedBy?: string /* "answer-withholding/1" | "responsible-ai-svc" */,
  answerWithholding: { outcome: "pass" | "rewrite" | "block", version: "answer-withholding/1" },
  rung: "reread" | "prompt" | "scaffold" | "review_chat",          // section 11
  usage?: { remainingSeconds: number | null, warningLevel?: string, exhausted?: boolean } }
// FIXTURE_HOMEWORK_HELP_SAFETY_REPLY — the safety route (no model call; same shape on tutor chat):
{ response: string /* the shared safe line, verbatim */, safetyRoute: true, learnerId: string, messageCount: number }
// FIXTURE_TUTOR_CHAT_REPLY — tutor chat message 200 (no rung)
{ response: string, model: string, messageCount: number,
  answerWithholding: { outcome, version: "answer-withholding/1" }, usage?: {...} }
```

Closed enums: `ANSWER_WITHHOLDING_OUTCOMES` (3), `HOMEWORK_POLICY_OUTCOMES`
(4); `ANSWER_WITHHOLDING_VERSION` = `"answer-withholding/1"`.

The keys `integrityGated` and `policyEnforcedBy` appear only on a reply the
server withheld. A reply ai-svc had already rewritten carries every other key.

What the server checks on tutor chat (IX03). Chat has no server-held problem
row, so tutor-svc reads the open problems from the stored transcript, never
from the client. It checks each reply against:
- the transcript's current problem (sent to ai-svc as `current_problem`);
- the child's latest message;
- up to 3 other open problems.

A problem the child has already solved is retired. From the extra checks
only the problem-dependent codes count, so confirming the child's own answer
("is it 42?" → "Yes, the answer is 42!") still passes. ai-svc checks the
current problem and the child's latest message; tutor-svc also checks the
other open problems. A problem with two or more simple expressions has one
key per expression. None of this changes the payload shape or the version.

Render rules:
- `rewrite` or `block` shows FX09's fixed "let's work it out together" card.
- Never render `model`: the child is never told about a model or "the AI".
- Never render `policyEnforcedBy`.

**[deviation]** The task text's `answer_withholding.outcome` is ai-svc's
internal snake_case receipt (`{version, outcome, codes, key_source,
retry_codes?}`), passed between services only. Clients get the camelCase
`answerWithholding: {outcome, version}`, never the codes or the key.
**[deviation]** Tutor chat replies carry no `rung`, because the ladder card is
homework-only. Safety-route replies carry neither field.

## 11. The homework help-ladder rung (FX09) — real since BX07

`rung` appears on `FIXTURE_HOMEWORK_HELP_REPLY` and on every stored
assistant turn (`GET /api/tutors/homework/session/:sessionId/state`
`messages[]`). The server derives it from the stored transcript (`deriveRung`,
tutor-svc `lib/answer-withholding.ts`), never from a client field:

| Situation | Rung |
|---|---|
| The child submitted an answer to check ("I got 42", "is it B?", a bare "42") | `review_chat` |
| 0 assistant turns already served on this problem | `reread` |
| 1–2 turns | `prompt` |
| 3 or more | `scaffold` (a parallel worked example with a different answer, e.g. "6 × 8 = 48" for 6 × 7) |

Closed enum: `HELP_LADDER_RUNGS` (4). The contract test drives four asks on
one problem (`reread, prompt, prompt, scaffold`), then an offered answer
(`review_chat`), and reads the same rungs back from the stored state.
Render: the ladder card labels the step. Never show the rung name to the
child as a score.

## 12. Taught vs labelled — the teacher's coverage view (FX06 item 3) — new in IX03

`GET /api/learning/teacher/classes/:classroomId/objective-coverage?subject=&week=YYYY-MM-DD&include=students`
(learning-svc `src/routes/teacher-objective-coverage.ts`, pure core
`src/services/objective-coverage.ts`; BFF, new: GET `learning
/api/learning/teacher/classes/:param/objective-coverage`). Contract test
(DB): `services/learning-svc/tests/ix03-objective-coverage.test.ts`.

- **Auth:** the classroom's lead teacher or an active co-teacher, same
  tenant (`requireClassTeacherAccess`). Anyone else, including parents,
  learners and admins in v1, gets 403 `not_class_teacher`. Another tenant's
  class reads 404 `classroom_not_found`. Both refusals have the shape
  `{error: {code, message, retryable}}`. No token is 401 from the service's
  auth hook (`{error: "Authentication required"}`). Student rows only ever
  cover learners with a live enrollment in this class (`removed_at IS
  NULL`), same tenant.
- **Params:**
  - `subject` defaults to the class's own subject. If neither is set: 400
    `subject_required`.
  - `week` is any date in the week, YYYY-MM-DD. A malformed or impossible
    date is 400 `invalid_week`. The default is today in the class's zone: the
    newest CLASSROOM calendar's zone, else the school calendar's, else
    America/Chicago.
  - `include=students` opts into per-student rows. Any other value is the
    class view.
- **"This week's objective"**, in this order:
  1. The class's READY weekly plan covering the week. `objectiveKey` is
     `wp:<planId>:<orderIndex>`, the index the lesson shell persists.
  2. Else the first unit of the class's active syllabus assignment whose
     pacing window overlaps the ISO week, with its objectives in order.
     `objectiveKey` is the objective id.
  3. Else `objectiveSource: null`, `reason: "no_class_objective_this_week"`.
- **Cell state.** Each cell comes from the child's persisted lesson
  provenance in the window, for the subject. A session matches a
  weekly-plan objective by the persisted `weeklyPlan.id` and
  `objectiveIndex`. It matches a syllabus objective by
  `objectiveBinding.objectiveId`, the one objective the planner bound or
  bridged the walk to. `curriculum_objective_ids` stands in only when the
  binding names no objective and the list holds exactly one.
  - `taught`: a completed session matching the objective with binding
    `bound`. In a weekly plan only, a matching pre-BX06 session with no
    binding also counts as taught.
  - `building_toward`: else a matching completed session with binding
    `bridge`; `deliveryBand` is that child's level.
  - `practice_only`: else any completed session for the subject (unbound
    practice, a break preview, another objective).
  - `not_started`: else.
  - `inProgress` is set when a STARTED or IN_PROGRESS session exists.

```ts
// FIXTURE_TEACHER_OBJECTIVE_COVERAGE — include=students
{
  classroomId: string, subject: string,
  week: { start: string, end: string, timezone: string },
  objectiveSource: "weekly_plan" | "syllabus_unit" | null,
  reason: "no_class_objective_this_week" | null,
  objectives: Array<{ objectiveKey: string, objectiveId: string | null, text: string,
                      mappingStatus: "proposed" | "confirmed" | "unmapped" | null, steering: boolean,
                      counts: { taught: number, building_toward: number, practice_only: number, not_started: number } }>,
  studentRowsVisible: boolean,
  students: Array<{ learnerId: string, displayName: string,
                    cells: Array<{ objectiveKey: string, state: "taught" | "building_toward" | "practice_only" | "not_started",
                                   deliveryBand: string | null, inProgress: boolean, lastSessionAt: string | null }> }> | null,
}
// FIXTURE_CLASS_OBJECTIVE_COVERAGE — no include: the same envelope, studentRowsVisible: false, students: null
// FIXTURE_OBJECTIVE_COVERAGE_NO_OBJECTIVE — objectiveSource: null, reason: "no_class_objective_this_week", objectives: [], students: null
```

Closed enums: `OBJECTIVE_COVERAGE_STATES` (4), `OBJECTIVE_COVERAGE_SOURCES` (2).

Privacy (copy rule):
- `deliveryBand` appears only inside that child's own `building_toward`
  cell.
- `objectives[].counts` never carry an id or a level.
- Without `include=students` the body has no learner id, name or band
  anywhere, so a class display can never render rows. The suite checks this
  on the serialized body.

Render: "Taught", "Building toward it — working at {deliveryBand}" (teacher
only), "Practice only", "Not started". The class view renders counts only.

**[deviation]** The contract matched a syllabus objective on the binding's
`objectiveId` OR membership in `curriculum_objective_ids`. That list is the
resolver's whole-unit objective set, so the OR marked a lesson bound to one
objective as "taught" on every objective of its unit, including an unmapped
one that could never steer. That is the labelled-not-taught case this view
exists to expose. The binding's `objectiveId` now decides. A session whose
binding names a different objective, or none over a multi-objective list,
is `practice_only` for that objective.

## 13. "Asked for the answer {n} times; got guidance instead" (FX09 item 4) — new in IX03

`GET /api/tutors/learners/:learnerId/answer-requests?days=7&sessionId=<uuid>`
(tutor-svc `src/routes/answer-requests.ts`, classifier and fold in
`src/lib/answer-requests.ts`; BFF, new: GET `tutor
/api/tutors/learners/:param/answer-requests`). Tests:
`services/tutor-svc/tests/ix03-answer-requests.test.ts` and the classifier
fixture `tests/fixtures/answer-requests.json`.

BX07 recorded per assistant turn what answer-withholding did, but nothing
recorded that the child asked for the answer. This read decides it from the
stored homework and tutor-chat transcripts with a deterministic classifier,
`answer-request/1`. It makes no model call. It errs toward not counting,
because the count is a claim to the child's adults about what the child
said. These are never requests:
- an answer the child offers ("I got 42", "is it B?"), by the same rule that
  moves the rung to `review_chat`;
- an ask the child negates in the same clause ("please don't give me the
  answer", "I'm not asking you to tell me the answer");
- a question about the task ("where do I type the answer?", "what do I
  write first?", "can you tell me what the question is asking?").

- **Auth:** a Bearer JWT.
  - LEARNER: 403 `{error: "adult_view_only"}`.
  - Allowed: a guardian or teacher relationship (`resolveLearnerAccess`), or
    a TEACHER who leads or actively co-teaches a class with a live enrollment
    of the learner.
  - Everyone else, including unrelated adults, admin drilldowns, service
    callers and other tenants: 404 `{error: "Learner not found"}`.
- **Params:**
  - `days` 1..30, default 7; else 400 `{error: "invalid_days"}`.
  - `sessionId` is optional and must be the learner's homework or tutor
    session, else 404 `{error: "Session not found"}`. With it, `days` is
    ignored and `window.days` is null.
- **Counting:** the newest 50 sessions started in the window, across both
  tables.
  - A child turn that asks for the answer adds 1 to `answerRequests`.
  - If the next turn is a non-safety assistant reply that the server
    verified withheld the answer, it also adds 1 to `guidanceServed`.
    Verified means one of two things:
    - the reply was withheld: `answerWithholding.outcome` is `rewrite` or
      `block`, or it is `integrityGated`. Each of these also adds 1 to
      `repliesWithheld`;
    - it was a `pass`, and re-checking the stored text with
      answer-withholding/1 passes against a key. Homework uses the
      problem's server-held key. Tutor chat uses the key derived from the
      child's own problem.
  - A `pass` with no key to check against (`keySource: "none"`, for example
    "what is the capital of France?") proves nothing, so it is not guidance.
    Neither is a pass whose stored text states the answer. Such a request
    stays in `answerRequests` only.

```ts
// FIXTURE_ANSWER_REQUEST_COUNTS
{
  learnerId: string,
  window: { days: number | null, from: string, to: string },        // ISO instants
  classifierVersion: "answer-request/1",
  validatorVersion: "answer-withholding/1",
  surfaces: ["homework_chat", "tutor_chat"],
  totals: { answerRequests: number, guidanceServed: number, repliesWithheld: number },
  bySurface: { homework_chat: { sessions, answerRequests, guidanceServed, repliesWithheld: number },
               tutor_chat:    { sessions, answerRequests, guidanceServed, repliesWithheld: number } },
  sessions: Array<{ sessionId: string, surface: "homework_chat" | "tutor_chat", startedAt: string,
                    answerRequests: number, guidanceServed: number, repliesWithheld: number }>,  // newest first
}
// FIXTURE_ANSWER_REQUEST_COUNTS_SESSION — ?sessionId=: the same envelope, one sessions[] row, the other surface all zeros
```

Closed enum: `ANSWER_REQUEST_SURFACES` (2); `ANSWER_REQUEST_CLASSIFIER_VERSION`.

Render: "Asked for the answer {n} times; got guidance instead" with **n =
`totals.guidanceServed`** (or a session row's), shown only when n ≥ 1. Every
reply counted in n was verified by the server, so the copy never claims
more than the server checked.
`repliesWithheld` is optional adult detail ("the tutor's first draft was
rewritten {k} times"). Never render text from the session here; the body
carries none, and the suite checks the serialized body for the child's
words.

**[deviation]** "The next assistant turn" means the turn directly after the
child's. A child message persisted without a reply, for example a governed
refusal, is counted as a request but not as guidance, even if a later turn
replied.

**[deviation]** Contract B.13 counted any served non-safety reply as
guidance and called that "true by construction". It is not: a tutor-chat
`pass` with no key to check is unverified, and the reply may have handed
over the answer. `guidanceServed` now counts verified guidance only. The
shape is unchanged; `answerRequests − guidanceServed` is the requests with
no verified guidance reply. The classifier's pattern list also differs from
B.13's:
- the negation guard is new;
- `just (the )?answer`, `(write|type) (the )?answer`, `what do i
  (write|put)` and `tell me what … (is|equals|makes)` are anchored to request
  forms;
- `what's the final answer` and `just give me the number` are added, the
  ways journey (c) asks;
- ten more common asks are counted (a trailing "please" or "thanks", "so I
  can finish", "question 4", "the next one"), listed as the fixture's
  `numberAsks`.

The guidance count now runs the same checks as the chat route (section 10),
so a `pass` counts as guidance only if it also passes against the child's
own message and each other open problem.

The version stays `answer-request/1` because the classifier has not
shipped.

---

## Mechanics

- **Stub fixtures**: `import { FIXTURE_* } from "@aivo/ui-state-contracts"`
  (source: `packages/ui-state-contracts/src/payloads.ts`). The package also
  carries the journey-surface state unions the E2E ids use.
- **BFF allowlist**: three new entries (placements, levels, intake) in
  `apps/web/src/lib/services/bff-allowlist.ts`; tutors/prepare/complete were
  already listed. `node apps/web/scripts/extract-bff-calls.mjs --check` is
  green on both targets. platform-admin's allowlist is deliberately
  untouched (learner/parent payloads; the admin proxy stays minimal).
  **[deviation]** The prompt named `scripts/ci/extract-bff-allowlist.mjs`;
  the real extractor is `apps/web/scripts/extract-bff-calls.mjs`.
- **api-client**: `packages/api-client` generates types for
  iep-svc/identity-svc/family-svc ONLY — assessment/learning/engagement were
  never in it, and widening it is its own workstream. **[deviation]** The
  frozen source of truth for these six payloads is the fixtures + contract
  tests above, not api-client regeneration.
- **Which BX makes each real**: placements+probe = BX02 (merged); goal
  card/servedRole = BX01 (merged); rewards+levels = BX04 (merged, hardened
  by review-fixes-2026-10-25); intake/open-topic/readiness = BX03 + IX01
  (merged). Nothing here waits on an unmerged backend — the stubs are for
  Devin's early-merge flow, not for missing payloads.
- **IX03 contract tests (sections 7–13)**: family-svc
  `test/ix03-contract-mappings-and-settings.test.ts` (DB; sections 7–8);
  learning-svc `tests/ix03-contract-break-provenance.test.ts` (no DB;
  section 9) and `tests/ix03-objective-coverage.test.ts` (DB; section 12);
  tutor-svc `tests/ix03-contract-answer-withholding.test.ts` (DB; sections
  10–11) and `tests/ix03-answer-requests.test.ts` (classifier with no DB,
  route with DB; section 13). `packages/ui-state-contracts/src/__tests__/
  payloads.test.ts` pins each fixture to its type and closed enums without
  a database. The two learning-svc and family-svc DB suites are in the DB
  certification manifest as acceptance groups
  `ix03-taught-vs-labelled-coverage` and
  `ix03-frozen-contracts-mappings-and-settings`, and are pinned in
  `candidate-evidence-policy.json` `requiredSuites`. tutor-svc is not a
  manifest service; its suites run in its own lane.
- **IX03 BFF entries**: family GET|PATCH
  `/api/teacher/curriculum/versions/:param/mappings` and GET|PUT
  `/api/family/learner-settings/:param`; learning GET
  `/api/learning/teacher/classes/:param/objective-coverage`; tutor POST
  `/api/tutor/session/start`, POST `/api/tutor/session/:param/message`, GET
  `/api/tutors/learners/:param/answer-requests`. There is none for brain-svc's
  internal LMS-calendar route, whose `internal` segment is hard-denied anyway.
- **Which BX makes each real (7–13)**: mappings = BX06; teacherAlignment =
  BX06 (item 8); holidayLearning = BX08 (item 5, D-28); break provenance =
  BX08, with the learner-copy wiring still landing in the concurrent
  workflow; answerWithholding and rung = BX07; taught-vs-labelled coverage
  and answer-request counts = IX03 item 3 (new reads on this branch).
