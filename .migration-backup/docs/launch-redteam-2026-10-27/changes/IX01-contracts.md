# IX01 — the frozen contracts the frontends build against

**This is the single handoff for FX01–FX05 (sections 1–6) and FX06–FX11
(sections 7–13 added by IX03, sections 14–32 added by FX-backend).** Every
payload in sections 1–13 exists on this branch; each of sections 14–32
names the FX-backend package that makes it real and ships its stub
fixtures now. Every real payload is pinned by a contract test in its
owning service, has a typed fixture in `@aivo/ui-state-contracts`
(`packages/ui-state-contracts/src/payloads.ts`) for the
`NEXT_PUBLIC_AIVO_CONTRACT_STUBS=1` stubs, and — where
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

**FX-backend (lands with LS-A):** the READY body's class-claim keys and
their render rule are §16; the resume READY carries them too.
`lessonGoal.role` is the served role, not the class binding.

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

**FX-backend (lands with FAM-MAP):** FX06 items 1 and 4 extend this
payload and its refusal map; see §14.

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

**FX-backend (lands with FAM-HOL):** §18 adds `summerBridge` to these
settings: a closed key on the PUT, `alignmentPreferences.summerBridge` and
`summerBridgeEffective` on the GET and PUT 200. The frozen subset becomes
five keys.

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
  breakPreview?: { mode: string | null, nextTermSource: string | null, classClaimAllowed: false },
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

**Correction (FX-backend, real now).** `FIXTURE_LESSON_BREAK_PROVENANCE`
carried `breakPreview.classClaimAllowed: true`. The learner copy holds the
copy rule's verdict, which is `false` on every break day:
`learnerSessionProvenance` sets `classClaimAllowed = !dropGoal`, and
`breakDayClassGoalWithheld` makes `dropGoal` true on any break day. The
fixture and its type now say `false` as a literal type, so no client can
branch on `true`. On a break day the child gets no class claim from any
field. (LS-A makes `ix03-contract-break-provenance.test.ts` pin the values,
not only the keys, and points the "Why this lesson" rule at §16's verdict.)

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
  profileState: "approved" | "stale" | "unavailable",
  learnerContext: HomeworkLearnerContextPayload /* child-safe presentation projection */,
  breakPrompt: { due: boolean, cadenceMinutes: number | null }, adaptationStale: boolean,
  readapted?: true, adaptedProblems?: HomeworkAdaptedProblemPayload[], presentation?: unknown,
  usage?: { remainingSeconds: number | null, warningLevel?: string, exhausted?: boolean } }
// FIXTURE_HOMEWORK_HELP_SAFETY_REPLY — the safety route (no model call; same shape on tutor chat):
{ response: string /* the shared safe line, verbatim */, safetyRoute: true, learnerId: string, messageCount: number }
// FIXTURE_TUTOR_CHAT_REPLY — tutor chat message 200 (no rung)
{ response: string, model: string, messageCount: number,
  answerWithholding: { outcome, version: "answer-withholding/1" }, usage?: {...} }
```

Closed enums: `ANSWER_WITHHOLDING_OUTCOMES` (3), `HOMEWORK_POLICY_OUTCOMES`
(4); `ANSWER_WITHHOLDING_VERSION` = `"answer-withholding/1"`.
The HW-1/HW-3 fields above are also present on normal homework replies;
their typed projection is defined by `HomeworkLearnerContextPayload`. The
safety route retains its separate, smaller response shape.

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

**FX-backend (lands with TU):** the homework reply gains `scaffoldingKind`
(§22), and the render rules become §23's: `outcome` is the fold of both
responsible-AI evaluators. The `integrityGated` keys sentence above stays.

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

**FX-backend (lands with TU):** `scaffoldingKind` rides the same replies
and stored turns (§22). `GET …/session/:id/state` is a server-side record
with no BFF entry, not a client read.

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

**FX-backend (lands with LS-A):** `taught` becomes binding-only; a matching
weekly-plan session with no binding is `practice_only` (§16,
**[deviation]**). §30.3's internal week-objectives read (LS-B) uses this
section's resolution.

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

**FX-backend:** see §24 for where the count may be shown and how a
policy-denied reply counts (TU).

---

## FX-backend additions (2026-10-26)

FX06–FX11 build against the nineteen sections below (14–32). **None of them
is real yet.** Each section opens with a **Status** line naming the
FX-backend package that makes it real. Until that package lands, build
against the stub fixtures (`NEXT_PUBLIC_AIVO_CONTRACT_STUBS=1`; `payloads.ts`
banners 14–32, plus 22–23 inside banner 10–11) and switch to the live route
when it lands. The rules are those of sections 1–13: field spellings come
from the routes, closed enums are contract, and every browser-facing route
has a BFF entry (all of this block's entries are listed under Mechanics, and
they are real now).

**Additive.** This block changes no fixture, type or key of sections 1–13,
with one exception: §9's `FIXTURE_LESSON_BREAK_PROVENANCE.breakPreview.classClaimAllowed`
is now `false`, and its type is the literal `false`, because the server
already sends `false` on every break day (C2). Where a section below amends a
§1–13 payload, the amended shape ships as a **new** type and fixture, and the
owning package folds it into the §1–13 type when it lands:

| Amends | What changes | New type / fixture until then | Lands with |
|---|---|---|---|
| §2 | The READY class-claim keys (`objectiveBinding`, `lessonGoal`, `curriculum`) and their render rule are §16; the resume READY carries them too. `lessonGoal.role` is the served role, not the class binding. | `PrepareClassClaimPayload`, `FIXTURE_PREPARE_CLASS_CLAIM_*` | LS-A |
| §7 | The payload gains `llmSkippedReason`, `mapping`, `reparse` and per-objective `reviewReason`; `MAPPING_TYPED_REFUSAL_STATUS` gains `grade_unknown: 422` and `skill_grade_mismatch: 422`; `replace` is grade-scoped (§14). | `CurriculumVersionMappingsReviewPayload`, `FIXTURE_CURRICULUM_VERSION_MAPPINGS_WITH_REVIEW`, `…_DECIDED_WITH_REVIEW`, `MAPPING_GRADE_TYPED_REFUSAL_STATUS` | FAM-MAP |
| §8 | `summerBridge` joins the settings: a closed key on the PUT, `alignmentPreferences.summerBridge` and `summerBridgeEffective` on the GET and PUT 200. The frozen subset becomes five keys (§18). | `LearnerAlignmentSettingsWithSummerBridgePayload`, `FIXTURE_LEARNER_ALIGNMENT_SETTINGS_WITH_SUMMER_BRIDGE`, `FIXTURE_ALIGNMENT_SETTINGS_UPDATE_REQUEST_WITH_SUMMER_BRIDGE` | FAM-HOL |
| §9 | Applied now (C2): `breakPreview.classClaimAllowed` is `false`. Pending: the "Why this lesson" render rule points at §16's verdict. | — | now / LS-A |
| §10 | The reply gains `scaffoldingKind` (§22); `answerWithholding.outcome` becomes the fold of both responsible-AI evaluators and the render rules become §23's. | `HomeworkHelpReplyWithKindPayload`, `FIXTURE_HOMEWORK_HELP_REPLY_WITH_KIND`, `FIXTURE_HOMEWORK_HELP_REPLY_POLICY_DENIED` | TU |
| §11 | `scaffoldingKind` rides the same replies and stored turns (§22). | as §10 | TU |
| §12 | `taught` becomes binding-only: a matching session with no binding is `practice_only` (§16, `[deviation]`). §30.3's internal week-objectives read uses §12's resolution. | — (shape unchanged) | LS-A, LS-B |
| §13 | Where the count may be shown, and how a policy-denied reply counts (§24). | — (shape unchanged) | TU |

**Which field a client switches on** (C30). Each service keeps its house
error envelope, so each section names the field to read:
- family-svc and tutor-svc: `code` (`{error, code, …}`);
- learning-svc: `error.code` (`refuse()`: `{error: {code, message, retryable}}`);
- identity-svc: `error` (plus `reason`) (`{error, reason?}`);
- integration-svc: `error`, plus `field` / `reason` (`{error: "invalid_request", field, reason, index?}`).

**Copy rule (every section).** The child never sees "the AI", grade-gap
language, or a claim the server did not make. "From your class" appears only
when `objectiveBinding` is `bound` or `bridge` with `classClaimAllowed`
(§16), and never on a break day. Learner payloads carry no level internals
and no grade that reveals a gap.

**Model policy.** No section adds a model call. The only model paths any
package touches remain `generate_completion_self_hosted` with the
`("aivo-educore",)` chain, which refuses any non-aivo entry and fails closed
with a typed `self_hosted_unavailable` (§14).

**Flags.** `AIVO_FEATURE_HOLIDAY_PLANS` and the `CLASSROOM_SYNC*` flags stay
`"false"` in the base configmaps. The §18–§21 plan routes and the §29.8
`health` route answer their flag-off bodies until an overlay turns them on.

## 14. Mapping review: suggestions before publish, the skill picker, grade scope, parse status (FX06 items 1 and 4) — new in FX-backend

**Status: lands with package FAM-MAP.** None of the three new routes exists
yet, and the §7 payload does not carry the four new keys yet. Build against
banner 14 (`FIXTURE_CURRICULUM_VERSION_MAPPINGS_WITH_REVIEW` and the fixtures
below) and switch over when FAM-MAP lands. The BFF entries are real now.

Family-svc `src/routes/curriculum-workspace.ts`, with the core in
`src/lib/objective-mapping.ts` and `src/lib/curriculum-parse.ts`. Contract
test (DB): `services/family-svc/test/ix03-contract-mappings-and-settings.test.ts`
(cases 5–8, added by FAM-MAP). Behaviour suite (DB plus pure cases):
`services/family-svc/test/fx06-mapping-review.test.ts`. Fixtures:
`payloads.ts` banner 14. BFF (new): GET `family
/api/teacher/curriculum/versions/:param/skill-options`, POST `family
/api/teacher/curriculum/versions/:param/mappings/run`, POST `family
/api/teacher/curriculum/versions/:param/reparse`. Switch on: `code`.

All payloads in this section are **teacher-only**. They carry no learner
data. The only learner ids that can appear are in the existing 403
`learnerIds` list on run and PATCH, which names the caller's own assignment
targets whose relationship has ended. Nothing here reaches a parent or
learner surface.

**Model policy.** No model call is added. Two existing calls are
re-triggered:
- `POST /api/ai/curriculum/map-objectives`: `objective_skill_mapper.py`
  `MAPPING_MODEL_CHAIN = ("aivo-educore",)`.
- `POST /api/ai/curriculum/parse-term`: `term_syllabus_parser.py`
  `TERM_PARSE_MODEL_CHAIN = ("aivo-educore",)`.

Both go through `llm_gateway.generate_completion_self_hosted`. It refuses
any non-aivo chain entry and has no hosted cascade. When nothing
self-hosted serves, map-objectives answers a typed 503
`{status: "self_hosted_unavailable", error}`, and parse-term answers
`parse_mode: "heuristic"` plus `llm_skipped_reason: "self_hosted_unavailable"`.
**[deviation]** That function is the self-hosted-only twin of
`hosted_allowed=False` and takes no such kwarg; the property is the same
(C11). The reparse runner discards any answer that is not
`parse_mode: "model"`, so a retry can never relabel a heuristic draft as
model-read.

### 14.1 Additions to the §7 payload (GET …/mappings, and the PATCH 200)

Four new keys. Everything §7 froze is unchanged. **§7 gains these keys when
FAM-MAP lands**; until then the amended payload is
`CurriculumVersionMappingsReviewPayload` and the stubs are
`FIXTURE_CURRICULUM_VERSION_MAPPINGS_WITH_REVIEW` (GET) and
`FIXTURE_CURRICULUM_VERSION_MAPPINGS_DECIDED_WITH_REVIEW` (PATCH 200): §7's
fixtures plus exactly these keys.

```ts
// CurriculumVersionMappingsPayload gains:
llmSkippedReason: "tenant-budget-required" | "self_hosted_unavailable"
                | "tenant_budget_exceeded" | "model_output_unusable" | null,  // CURRICULUM_LLM_SKIPPED_REASONS
mapping: {                                   // the version's last automatic mapping pass
  state: "never_run" | "running" | "complete" | "stale" | "self_hosted_unavailable"
       | "model_unavailable" | "no_candidates" | "error",                    // MAPPING_RUN_STATES
  trigger: "parse" | "run" | "publish" | null,                             // MAPPING_RUN_TRIGGERS
  ranAt: string | null,                      // ISO; when the last finished pass started
  retryable: boolean,                        // POST …/mappings/run would add or refresh suggestions now
},
reparse: {                                   // "read it again with AI help" (item 4)
  available: boolean,                        // POST …/reparse would be accepted (cooldown aside)
  state: "queued" | "succeeded" | "self_hosted_unavailable" | "tenant_budget_exceeded"
       | "model_output_unusable" | "failed" | null,                         // CURRICULUM_REPARSE_STATES
  requestedAt: string | null, finishedAt: string | null,
  retryAt: string | null,                    // ISO; earliest next POST after a failed attempt (60 s cooldown)
  newVersionId: string | null,               // the new model-read draft, when state === "succeeded"
},
// each units[].objectives[] gains:
reviewReason: "standard_not_validated" | "model_proposal" | "self_hosted_unavailable"
            | "model_unavailable" | "no_proposal" | "low_confidence" | "no_candidates"
            | "teacher_no_match" | "not_run" | null,                        // OBJECTIVE_MAPPING_REVIEW_REASONS
```

**`reviewReason`.** It is null exactly when `mappingStatus === "confirmed"`.

| mappingStatus | mappingSource | reviewReason |
|---|---|---|
| proposed | standard | `standard_not_validated` |
| proposed | model | `model_proposal` |
| unmapped | teacher | `teacher_no_match` (`needsReview` stays false) |
| unmapped | null | The reason the last pass recorded for this objective: `self_hosted_unavailable`, `model_unavailable`, `no_proposal`, `low_confidence` or `no_candidates`. An objective the last pass never saw (it was never run, or the objective was re-created by `PUT …/units` since) reads `not_run`. |

**`mapping.state`:**
- `never_run`: no pass has been recorded. This is a pre-FX draft, or the parse runner's pass could not even start.
- `running`: a pass holds the version's 120-second lease. Poll GET.
- `complete`: the last pass ran; the model step was not needed or answered.
- `stale`: the version's subject or grade band changed since the last pass, so its suggestions may not fit.
- `self_hosted_unavailable`: AIVO's own model pool could not serve. Nothing was sent anywhere else.
- `model_unavailable`: the model step could not run for another reason (network, a bad answer, a budget refusal, or no tenant to charge).
- `no_candidates`: the subject and grade have no graph skills.
- `error`: the pass threw. Its suggestions are unchanged.

`retryable` is true when **all** of these hold:
1. the version is in a status whose mappings may be decided (DRAFT, PARSING, NEEDS_REVIEW, APPROVED, PUBLISHED, SCHEDULED);
2. no pass is running;
3. the version has at least one objective;
4. **any one** of the following:
   - the state is `never_run`, `stale`, `self_hosted_unavailable` or `error`;
   - the state is `model_unavailable` and the version has a tenant;
   - any objective's `reviewReason` is `not_run`.

**`reparse.available`** is true only when `parseMode === "heuristic"`,
`llmSkippedReason === "self_hosted_unavailable"`, the version has a source
document and a tenant, its status is DRAFT, NEEDS_REVIEW, APPROVED,
PUBLISHED or SCHEDULED, and there is no reparse in flight or already
succeeded. The last attempt's state must be null, `self_hosted_unavailable`
or `failed`. A `queued` state older than 15 minutes counts as `failed`.

### 14.2 GET skill-options — the picker's list

`GET /api/teacher/curriculum/versions/:versionId/skill-options?q=&scope=grade|nearby&limit=`

- **Who:** a TEACHER who owns the version (`loadOwnVersion`), in the same tenant. Any other teacher, or another tenant's version, gets 404 `{error: "Version not found"}`. A non-teacher gets 403 `{error: "Teacher role required"}`. There is no relationship gate: the list is catalogue data with no learner field, and saving a pick still goes through PATCH's gate.
- **Query** (Fastify schema; a bad value is the framework's 400 `{statusCode: 400, code: "FST_ERR_VALIDATION", error: "Bad Request", message}`):
  - `q`: string, maxLength 100, optional. It is trimmed and lower-cased, and empty means no filter.
  - `scope`: `grade` (default) or `nearby`.
  - `limit`: integer 1..50, default 25.
  - Unknown keys are dropped.
- **Grade scope.** The version's own grade bands are resolved in this order:
  1. `gradeLevel`, through `gradeLevelHigh` when set. Single labels go through `graphGradeBand` ("Grade 4" → `4`, "K", "Pre-K"). Numeric ranges like "K-2", "3-5" and "9-12" expand.
  2. Else the single band shared by every live (active or scheduled) assignment target's grade (a classroom's or learner's `gradeLevel`).
  3. Else unknown.
  `gradeSource` says which applied. `nearbyGradeBands` is the own bands widened by one band each side (PRE_K … 12, clipped at the ends). **That set is exactly what PATCH `replace` accepts** (open decision H1, default built: own band ± 1).
- **List.** Skills come only from the version subject's graphs (`graphsForSubject`, the same umbrella expansion the sequencer uses).
  - `scope=grade` lists the own bands. When those bands hold no graph skill at all, it lists `nearbyGradeBands` and sets `widened: true`, as the model's candidate list does.
  - `scope=nearby` lists `nearbyGradeBands`.
  - With `q`, a skill matches in tiers:
    0. exact id or standard code (codes normalised, so "CCSS.MATH.CONTENT.4.NF.B.3" equals "4.NF.B.3");
    1. a prefix of the id or of a code;
    2. every q word is a word-prefix in the title;
    3. every q word is a substring of the title or description.
  - The sort is by tier, then own band before nearby band, then graph registration order, then skill order. That makes it deterministic.
  - `total` counts the matches before `limit`, and `truncated` is `total > skills.length`.
- **Empty states** (200, `skills: []`): `reason: "grade_unknown"` when no grade band resolves; `reason: "no_graph_for_subject"` when the subject has no graph. A query with no match is `reason: null, total: 0`.

```ts
// FIXTURE_CURRICULUM_SKILL_OPTIONS — GET …/skill-options?q=fraction on a grade-4 math version
{ versionId: string, subject: string, gradeLevel: string | null,
  gradeSource: "version" | "assignments" | null,                  // CURRICULUM_GRADE_SOURCES
  scope: "grade" | "nearby",                                      // SKILL_OPTION_SCOPES
  gradeBands: string[], nearbyGradeBands: string[], widened: boolean,
  query: string,
  reason: "grade_unknown" | "no_graph_for_subject" | null,        // SKILL_OPTION_EMPTY_REASONS
  skills: Array<{ graph: string, skillId: string, title: string, description: string,
                  gradeBand: string, standardCode: string | null }>,
  total: number, truncated: boolean }
// e.g. skills: [{ graph: "ccss-math-1-8", skillId: "ccss-math.4.NF.B.3",
//   title: "Add and subtract fractions with like denominators",
//   description: "I can add or subtract fractions when their bottom numbers are the same.",
//   gradeBand: "4", standardCode: "4.NF.B.3" }], total: 1, truncated: false
// FIXTURE_CURRICULUM_SKILL_OPTIONS_NEARBY — scope=nearby: 4.NF.B.3, 3.NF.A.1, 5.NF.A.1 (own band first)
// FIXTURE_CURRICULUM_SKILL_OPTIONS_GRADE_UNKNOWN — reason: "grade_unknown", gradeBands: [], skills: []
```

Render: an option's `title` and `description` come from the real graph.
The description is learner-voice ("I can …"). Show it as the skill's
meaning, never as a claim about any child. Show a band label only when
`scope=nearby` ("Grade 3 skill").

### 14.3 PATCH …/mappings — the `replace` scope check (changed)

`replace` now accepts exactly the skills `skill-options?scope=nearby` can
list. The checks run in this order, and each refusal applies to the whole
batch (nothing is written):

1. `unknown_skill` 422: the id is not a graph skill. Unchanged.
2. `skill_subject_mismatch` 422: the skill is not in the subject's graphs. **Changed:** a subject with no graph is now refused too, instead of the check being skipped.
3. `grade_unknown` 422: **new.** No grade band resolves. Body: `{error, code, objectiveId, skillId}`.
4. `skill_grade_mismatch` 422: **new.** The skill's band is outside `nearbyGradeBands`. Body: `{error, code, objectiveId, skillId, gradeBand, allowedGradeBands}`.

`confirm` and `no_match` are not grade-checked. A confirmed proposal's
skill came from the teacher's own code or from the model's grade-scoped
candidate list. **§7's `MAPPING_TYPED_REFUSAL_STATUS` gains
`grade_unknown: 422` and `skill_grade_mismatch: 422` when FAM-MAP lands**;
until then the two codes are `MAPPING_GRADE_TYPED_REFUSAL_STATUS`.

```ts
// FIXTURE_MAPPING_SKILL_GRADE_MISMATCH  422 { error, code: "skill_grade_mismatch", objectiveId, skillId: "ccss-math.7.NS.A.1",
//                                             gradeBand: "7", allowedGradeBands: ["3","4","5"] }
// FIXTURE_MAPPING_GRADE_UNKNOWN         422 { error, code: "grade_unknown", objectiveId, skillId }
```

### 14.4 POST …/mappings/run — suggestions now, never over a teacher's decision

`POST /api/teacher/curriculum/versions/:versionId/mappings/run`. Send no
body, or `{}`; anything else is ignored.

- **Who:** the same gate as PATCH: a TEACHER who owns the version, same tenant (otherwise 404). The teacher must also hold a live canonical relationship to every learner the version is actively assigned to, and own every assigned classroom; otherwise 403 `{error: "Not an accepted teacher for some learners", learnerIds}` or `{error: "Not your classroom"}`. The reason: on a PUBLISHED version, a new standard match or (under the tenant's proposed-steer policy) a model suggestion changes what those learners are taught.
- **What it does.** It takes the version's mapping lease. Then, for every objective **no person decided** (`mapped_by IS NULL` and source ≠ teacher):
  1. The deterministic standard-code step runs again. A match wins.
  2. Else an existing **model suggestion is kept as is** (no model call), as long as its skill is still in the current subject and grade's candidate list.
  3. Else the model step asks `aivo-educore` for a suggestion from that bounded candidate list.
  Rows are rewritten only where the result differs from what is stored. Each write is guarded with `mapped_by IS NULL AND source <> 'teacher'`, so a teacher decision that lands mid-run wins. The writes, the weekly-plan sync (`syncLinkedWeeklyPlanMappings` for every changed objective) and the run record commit in one transaction.
  The grade used is the version's `gradeLevel`, else the single band its live assignments share.
- **A model outage is not an error.** The answer is 200 with `mapping.state: "self_hosted_unavailable"` (or `model_unavailable`) and `retryable: true`. Every objective still unmapped carries that reason, and no existing suggestion is lost.
- **200:** the §7 payload (with 14.1's keys), plus `weeklyPlansUpdated: string[]` (live plan ids whose copied mapping changed) and `run: { remapped: number, changed: number }`. `remapped` counts the objectives the pass considered; `changed` counts the rows it rewrote.
- **Typed refusals** (`{error, code, …}`):
  - 409 `mapping_run_in_progress`, with `retryAfterSeconds`: another pass holds the lease (a parse-time pass, or a double click).
  - 409 `version_closed`: ARCHIVED, SUPERSEDED or REJECTED.
- **Audit:** `CURRICULUM_OBJECTIVE_MAPPING_RUN`, with `{trigger: "run", modelState, remapped, changed, changedObjectiveIds, weeklyPlansUpdated}`.

**The same pass also runs automatically:**
- at the end of every successful parse (`trigger: "parse"`, best effort; a failure is recorded as `state: "error"` and never fails the parse);
- at publish (`trigger: "publish"`, as today, now recorded).
Publish keeps model suggestions the teacher already saw, instead of asking again.

```ts
// FIXTURE_CURRICULUM_VERSION_MAPPINGS_DRAFT_HEURISTIC — GET …/mappings on a NEEDS_REVIEW heuristic draft whose parse
//   and parse-time mapping both met an unavailable pool: one proposed/standard objective (pending 4.NBT.B.4),
//   one unmapped with reviewReason "self_hosted_unavailable"; mapping { state: "self_hosted_unavailable",
//   trigger: "parse", retryable: true }; reparse { available: true, state: null }
// FIXTURE_CURRICULUM_VERSION_MAPPINGS_RUN — POST …/mappings/run 200 on that draft once the pool serves: the gap
//   objective is proposed/model 0.82 → ccss-math.4.NF.B.3 (reviewReason "model_proposal"), the standard one is
//   unchanged; mapping { state: "complete", trigger: "run", retryable: false }; weeklyPlansUpdated: [];
//   run: { remapped: 2, changed: 1 }
// FIXTURE_MAPPING_RUN_IN_PROGRESS — 409 { error, code: "mapping_run_in_progress", retryAfterSeconds }
// FIXTURE_CURRICULUM_REVIEW_VERSION_CLOSED — 409 { error, code: "version_closed" }
```

### 14.5 POST …/reparse — "read it again with AI help" (item 4)

`POST /api/teacher/curriculum/versions/:versionId/reparse`. Send no body,
or `{}`.

- **Who:** a TEACHER who owns the version, same tenant (otherwise 404). There is no relationship gate: a reparse only ever creates a new NEEDS_REVIEW draft and never changes this version's units, mappings or assignments.
- **Accepted** only when `reparse.available` holds. The teacher must also still own the source document, it must not be infected, and its extracted text must exist.
- **202:** `{versionId, jobId, reparse}` with `reparse.state: "queued"`. A parse job is queued on the same document with a fresh idempotency key (`reparse|<versionId>|<attempt>`, `max_attempts` 1). It carries the version's **current** subject, grade, title, year and term, and runs on the durable parse queue.
- **The runner never touches this version's content or the document's parse state.** It discards any answer that is not `parse_mode: "model"`.
  - If the pool is still down, there is no new draft: `reparse.state` becomes `self_hosted_unavailable`, `available` stays true, and `retryAt` is `finishedAt` + 60 s.
  - If the model reads the file, there is a **new** NEEDS_REVIEW draft (`parseMode: "model"`, `provenance.reparseOf` = this version), mapped by the parse-time pass. This version's `reparse` becomes `{state: "succeeded", newVersionId}`.
  - This version stays exactly as the teacher left it, including every decision. The teacher archives it with the existing `POST …/archive` when they move to the new draft (open decision H2, default built: keep both drafts).
  - A budget refusal gives `tenant_budget_exceeded` (not retryable; H3), an unusable answer `model_output_unusable`, and any other failure `failed` (retryable).
- **Typed refusals** (`{error, code, …}`):
  - 409 `not_retryable`, with `parseMode` and `llmSkippedReason` echoed: the draft was model-read, or not parsed, or heuristic for a reason a retry cannot fix.
  - 409 `reparse_in_progress`, with `jobId`.
  - 409 `source_unavailable`: the document is gone, infected, not the caller's, or has no text.
  - 409 `version_closed`: ARCHIVED, SUPERSEDED, REJECTED or PARSING.
  - 429 `reparse_cooldown`, with `retryAfterSeconds`: within 60 s of a failed attempt.
- **Audit:** `CURRICULUM_VERSION_REPARSE_REQUESTED`, with `{jobId, attempt}`.
- `GET …/documents` and `POST …/documents/:id/parse` ignore reparse jobs when they pick "the document's parse job". The document card, and IntakeModal's `parseJob.resultVersionId`, keep pointing at the original draft.

```ts
// FIXTURE_CURRICULUM_REPARSE_QUEUED            202 { versionId, jobId, reparse: { available: false, state: "queued", requestedAt, finishedAt: null, retryAt: null, newVersionId: null } }
// FIXTURE_CURRICULUM_REPARSE_STILL_UNAVAILABLE  the reparse block after a still-down pool: { available: true, state: "self_hosted_unavailable", …, retryAt }
// FIXTURE_CURRICULUM_REPARSE_SUCCEEDED          the reparse block after a model read: { available: false, state: "succeeded", …, newVersionId }
// FIXTURE_CURRICULUM_REPARSE_NOT_RETRYABLE      409 { error, code: "not_retryable", parseMode, llmSkippedReason }
// FIXTURE_CURRICULUM_REPARSE_IN_PROGRESS        409 { error, code: "reparse_in_progress", jobId }
// FIXTURE_CURRICULUM_REPARSE_SOURCE_UNAVAILABLE 409 { error, code: "source_unavailable" }
// FIXTURE_CURRICULUM_REPARSE_COOLDOWN           429 { error, code: "reparse_cooldown", retryAfterSeconds }
// CURRICULUM_REVIEW_TYPED_REFUSAL_STATUS = { mapping_run_in_progress: 409, not_retryable: 409, reparse_in_progress: 409,
//                                            source_unavailable: 409, version_closed: 409, reparse_cooldown: 429 }
```

**`PUT …/units` (changed; C15).** A `pacingStart` or `pacingEnd` that is not
a real YYYY-MM-DD date is 400 `{error, code: "invalid_date"}`, before
anything is deleted (it was a 500). Unit and objective ids are unchanged on
the refusal. A successful wholesale save still re-creates the version's
units and objectives, so it drops model suggestions (re-run with POST
`…/mappings/run`) and teacher start dates (§15).

**New closed enums:** `CURRICULUM_LLM_SKIPPED_REASONS` (4),
`OBJECTIVE_MAPPING_REVIEW_REASONS` (9), `MAPPING_RUN_STATES` (8),
`MAPPING_RUN_TRIGGERS` (3), `CURRICULUM_REPARSE_STATES` (6),
`SKILL_OPTION_SCOPES` (2), `SKILL_OPTION_EMPTY_REASONS` (2),
`CURRICULUM_GRADE_SOURCES` (2); status maps `MAPPING_GRADE_TYPED_REFUSAL_STATUS`
(2) and `CURRICULUM_REVIEW_TYPED_REFUSAL_STATUS` (6).

### Render rules (teacher copy; these payloads never reach a child)

**Parse notice**, from `parseMode`, `llmSkippedReason` and `reparse`:
- `parseMode: "heuristic"` always shows "We read this syllabus without AI help; please check the units."
- When `reparse.available`, add the action "Read it again with AI help". It is disabled until `reparse.retryAt` has passed.
- By `reparse.state`:
  - `queued`: "Reading it again…". Poll GET every 5 s for up to 3 minutes.
  - `self_hosted_unavailable`: "AI help is still unavailable. Try again in a minute."
  - `succeeded`: "A new reading is ready" (open `newVersionId`).
  - `tenant_budget_exceeded`: "Your school's AI reading allowance is used up for now."
  - `model_output_unusable`: "AI help couldn't read this file."
- With no retry available, the notice is the first sentence only.
- Never print `llmSkippedReason` raw.

**Objective chip**, from `mappingStatus` + `mappingSource` + `reviewReason`:

| Case | Chip |
|---|---|
| proposed (any source) | "Suggested". It reads "not used in lessons yet" unless `steering`, which is the tenant's proposed-steer policy. Never "validated" or "matched". |
| confirmed + standard | "Matches {standards[].code}" |
| confirmed + teacher | "You chose this skill" |
| confirmed + model | "You confirmed this suggestion" |
| `teacher_no_match` | "No match (your choice)" |
| `not_run` | "Not checked yet" |
| `self_hosted_unavailable` / `model_unavailable` | "Suggestions unavailable right now" |
| `no_proposal` / `low_confidence` | "No close match found" |
| `no_candidates` | "No AIVO skills for this subject and grade yet" |

`mappingConfidence` appears only for `source: "model"`, as "how sure"
(high ≥ 0.75, medium ≥ 0.5, low otherwise), never as accuracy.

**Version banner**, from `mapping`:
- `running`: "Finding matching skills…". Poll GET every 3 s for up to 2 minutes.
- When `retryable` and `state` is `self_hosted_unavailable`, `model_unavailable` or `error`: "We couldn't suggest skills right now", with a "Try again" action (POST run).
- `stale`: "You changed the subject or grade. Refresh suggestions" (POST run).

**Picker:** options only come from `skill-options`. "Show nearby grades"
switches to `scope=nearby`. On `grade_unknown`: "Set this syllabus's grade
to choose a skill" (link to the metadata editor).

**[deviation]** The FX-backend template asks for `{error, reason}`. These
routes keep §7's `{error, code}`, so the review screen switches on one
field for every refusal it can receive. `reason` exists only where it
already did (`skill-options` empty states).

## 15. Pacing calendar: units on the class calendar, teacher start dates, recompute banner (FX06 item 2) — new in FX-backend

**Status: lands with packages FAM-PACE (family-svc) and BR-PACE
(brain-svc).** None of the three routes exists yet. Build against banner 15
and switch over when both land. The BFF entries are real now.

Three routes (family-svc `src/routes/teacher-pacing.ts`; BFF, new: family GET
`/api/teacher/curriculum/versions/:param/pacing`, POST
`/api/teacher/curriculum/versions/:param/pacing/acknowledge`, PATCH
`/api/teacher/curriculum/versions/:param/units/:param/pacing`). The dates
and the week grid come from brain-svc, which owns calendar resolution and is
the one writer of `curriculum_version_units.pacing_start/end`. family-svc
authorizes, relays and adds the dismissal state. Switch on: `code`.

Contract tests:
- `services/family-svc/test/fx06-contract-pacing.test.ts` (DB; brain stubbed
  with brain's own goldens).
- `services/brain-svc/tests/test_fx06_pacing_view_realdb.py` (DB; compares
  its live output with those goldens).
- `packages/ui-state-contracts/src/__tests__/payloads.test.ts` (fixture
  sanity, no DB). It also pins the goldens to the fixtures.

**The goldens (C22)** are real now:
`services/brain-svc/tests/fixtures/fx06_pacing_view_{calendar,recomputed,edited}.wire.json`.
Each is the matching fixture as brain sends it: no `editable`, `recomputed`
stored as `lastRecompute` without `acknowledgedAt`, and `edit` on the edited
one. BR-PACE asserts against them and does not regenerate them; a mismatch
goes to P2, which corrects the fixture, the golden and this text together.

**Auth (all three routes)** is the same gate as section 7.

- A TEACHER JWT is required. Any other role gets 403
  `{error: "Teacher role required"}`.
- The caller must be the version's own author: the source authority is them.
  Another teacher's version, or another tenant's, reads 404
  `{error: "Version not found"}`.
- The teacher must hold a live canonical relationship to every LEARNER the
  version is assigned to. Otherwise 403 `{error: "Not an accepted teacher for
  some learners", learnerIds}`.
- The teacher must own every CLASSROOM it is assigned to. Otherwise 403
  `{error: "Not your classroom"}`.
- `classroomId`, when sent, must be a classroom the teacher owns. Otherwise
  403 `{error: "Not your classroom"}`; a non-uuid is 400 `{error: "Invalid
  classroom id"}`.
- Co-teachers, admins, parents and learners cannot call these routes.
- No token is 401 from the service's auth hook.
- The body has no per-student rows and no learner names, ids or levels.

**`GET /api/teacher/curriculum/versions/:versionId/pacing?classroomId=<uuid>`**

- `classroomId` is optional. It is used only when the version has no live
  assignment yet (a draft): it previews the pacing on that classroom's
  calendar chain. Otherwise it is ignored.
- Any version status may be read. `mode` says what the dates mean:
  - `live` (PUBLISHED, SCHEDULED): the stored dates lessons follow now;
  - `preview` (DRAFT, PARSING, NEEDS_REVIEW, APPROVED): a plan computed on
    request, never stored. Publish lays the real dates and keeps the
    teacher's start dates;
  - `closed` (SUPERSEDED, ARCHIVED, REJECTED): read-only history on the
    calendar the dates were laid on.
- The grid uses the **one** calendar brain's walk used
  (`resolve_version_calendar`): CLASSROOM, then SCHOOL, then the wider
  DISTRICT calendar for a classroom-assigned version (C27). It does not union
  breaks across scopes, so the grid always matches the dates. (The parent
  card's "on a break" rule, §17, is a different, union rule.)

```ts
// FIXTURE_CURRICULUM_VERSION_PACING — CurriculumVersionPacingPayload (GET 200)
{
  versionId: string,
  status: string,                          // the version's status
  mode: "live" | "preview" | "closed",     // PACING_VIEW_MODES
  editable: boolean,                       // mode !== "closed": PATCH is allowed
  today: string,                           // YYYY-MM-DD in the calendar's timezone (America/Chicago without one)
  startDate: string | null,                // where the walk starts
  startSource: "effective_from" | "calendar_term_start" | "first_unit_teacher_start" | null,  // PACING_START_SOURCES
  calendar: null | {                       // the ONE calendar the walk used; null = none governs
    resolvedVia: "CLASSROOM" | "SCHOOL" | "DISTRICT" | "LEARNER" | "TENANT",  // PACING_CALENDAR_SCOPES
    name: string | null,                   // null for a family (LEARNER-scope) calendar
    academicYear: string | null, timezone: string,
    source: "manual" | "lms",              // PACING_CALENDAR_SOURCES
    provider: string | null,               // LMS provider id for source "lms", else null
    terms:  Array<{ termNumber: number, title: string | null, startDate: string, endDate: string }>,
    breaks: Array<{ kind: "holiday" | "break" | "summer", name: string | null, startDate: string, endDate: string }>,
  },
  datesMayBeStale: boolean,                // live only: the governing calendar is newer than the dates' last computation
  weeks: Array<{
    weekStart: string, weekEnd: string,    // Monday .. Sunday, contiguous
    kind: "instruction" | "break" | "non_term" | "unclassified",   // PACING_WEEK_KINDS; unclassified = no calendar
    schoolDays: number | null,             // 0..5; null when unclassified
    termNumber: number | null,             // the term holding any weekday of the week
    breaks: Array<{ kind: "holiday" | "break" | "summer", name: string | null }>,
    unitIds: string[],                     // units taught this week (instruction / unclassified weeks only)
    lessonsFollowUnitId: string | null,    // set only when unitIds is empty on an instruction week: the unit the syllabus keeps serving
  }>,
  weeksTruncated: boolean,                 // the grid stops after 104 weeks
  units: Array<{
    id: string, termNumber: number, orderIndex: number, title: string, durationWeeks: number,
    pacingStart: string | null, pacingEnd: string | null,          // YYYY-MM-DD; null = not placed
    placement: "calendar" | "teacher_start" | "fixed_dates" | "unplaced",   // PACING_UNIT_PLACEMENTS
    teacherStart: string | null,           // the start the teacher set (may differ from pacingStart, see displaced)
    teacherStartDisplaced: null | "not_school_day" | "before_previous_unit" | "before_version_start",  // PACING_TEACHER_START_DISPLACEMENTS
    instructionWeeks: number,              // school weeks inside [pacingStart, pacingEnd]; 0 when unplaced
  }>,
  recomputed: null | {                     // the last calendar-driven move of this version's units
    id: string,                            // changes with every new calendar-driven move
    at: string, since: string,             // ISO instants: newest move, and the first one not yet dismissed
    reason: "calendar_changed",            // PACING_RECOMPUTE_REASONS
    calendar: { resolvedVia: "CLASSROOM" | "SCHOOL" | "DISTRICT" | "LEARNER" | "TENANT" | null, source: "manual" | "lms" | null },
    movedUnits: Array<{ unitId: string, title: string,
                        before: { pacingStart: string | null, pacingEnd: string | null },
                        after:  { pacingStart: string | null, pacingEnd: string | null } }>,
    displacedTeacherStartUnitIds: string[],
    acknowledgedAt: string | null,         // null = show the banner
  },
}
```

Example (abridged: 3 of the fixture's 10 weeks shown; the fixture world is
keyed `f6062000-…`, C25):

```json
{
  "versionId": "f6062000-0000-4000-8000-000000000001", "status": "PUBLISHED", "mode": "live", "editable": true,
  "today": "2026-12-02", "startDate": "2026-11-16", "startSource": "effective_from",
  "calendar": { "resolvedVia": "CLASSROOM", "name": "Room 4B 2026-27", "academicYear": "2026-27",
                "timezone": "America/Chicago", "source": "manual", "provider": null,
                "terms": [{ "termNumber": 1, "title": "Winter term", "startDate": "2026-11-16", "endDate": "2027-01-22" }],
                "breaks": [{ "kind": "holiday", "name": "Thanksgiving", "startDate": "2026-11-26", "endDate": "2026-11-27" },
                           { "kind": "holiday", "name": "Winter break", "startDate": "2026-12-21", "endDate": "2027-01-01" }] },
  "datesMayBeStale": false,
  "weeks": [
    { "weekStart": "2026-11-23", "weekEnd": "2026-11-29", "kind": "instruction", "schoolDays": 3, "termNumber": 1,
      "breaks": [{ "kind": "holiday", "name": "Thanksgiving" }], "unitIds": ["f6062000-0000-4000-8000-000000000002"], "lessonsFollowUnitId": null },
    { "weekStart": "2026-12-21", "weekEnd": "2026-12-27", "kind": "break", "schoolDays": 0, "termNumber": 1,
      "breaks": [{ "kind": "holiday", "name": "Winter break" }], "unitIds": [], "lessonsFollowUnitId": null },
    { "weekStart": "2027-01-18", "weekEnd": "2027-01-24", "kind": "instruction", "schoolDays": 5, "termNumber": 1,
      "breaks": [], "unitIds": [], "lessonsFollowUnitId": "f6062000-0000-4000-8000-000000000004" }
  ],
  "weeksTruncated": false,
  "units": [
    { "id": "f6062000-0000-4000-8000-000000000003", "termNumber": 1, "orderIndex": 1, "title": "Multiplication",
      "durationWeeks": 4, "pacingStart": "2026-11-30", "pacingEnd": "2027-01-10", "placement": "calendar",
      "teacherStart": null, "teacherStartDisplaced": null, "instructionWeeks": 4 }
  ],
  "recomputed": { "id": "f6062000-0000-4000-8000-000000000005", "at": "2026-11-20T15:04:05.000Z", "since": "2026-11-20T15:04:05.000Z",
    "reason": "calendar_changed", "calendar": { "resolvedVia": "CLASSROOM", "source": "manual" },
    "movedUnits": [{ "unitId": "f6062000-0000-4000-8000-000000000003", "title": "Multiplication",
                     "before": { "pacingStart": "2026-11-30", "pacingEnd": "2026-12-27" },
                     "after":  { "pacingStart": "2026-11-30", "pacingEnd": "2027-01-10" } }],
    "displacedTeacherStartUnitIds": [], "acknowledgedAt": null }
}
```

GET errors are the auth refusals above, plus:
- 503 `FIXTURE_PACING_UNAVAILABLE` `{error, code: "pacing_unavailable",
  retryable: true}`: brain-svc is unreachable or answered malformed.
- A version that has no units answers 200 with `units: []`.

**`PATCH /api/teacher/curriculum/versions/:versionId/units/:unitId/pacing`**

- Body: `{ pacingStart: "YYYY-MM-DD" | null, classroomId?: uuid }`. Extra keys
  are dropped.
- `null` clears the teacher's start: the unit goes back to calendar
  placement. Clearing is never refused.
- `classroomId` applies in `preview` mode only.
- Allowed while `mode` is `live` or `preview` (open decision H4, default
  built: a start date on a PUBLISHED or SCHEDULED version is audited
  scheduling, not a content change).
- The write changes only:
  - the unit dates, and
  - the version's `provenance.unitPacing`.

  No unit, objective or standard id changes, no standard is re-opened, and
  the version status is untouched.
- `live`: the new dates steer lessons and the coverage view from the next
  request.
- `preview`: only the start date is kept, and publish lays it.
- Idempotent: the same body twice leaves the same dates.
- **Audit:** `CURRICULUM_UNIT_PACING_EDITED` on success only (a refusal is
  not a change); acknowledge emits `CURRICULUM_PACING_RECOMPUTE_ACKNOWLEDGED`
  the first time.

```ts
// FIXTURE_UNIT_PACING_EDIT_REQUEST — UnitPacingEditRequest (on the Multiplication unit)
{ pacingStart: "2026-12-07" }
// FIXTURE_CURRICULUM_VERSION_PACING_EDITED — CurriculumVersionPacingEditedPayload (PATCH 200)
//   the GET payload re-laid, plus:
{ edit: { unitId: string,
          teacherStart: { before: string | null, after: string | null },
          movedUnits: Array<{ unitId, title, before: {pacingStart, pacingEnd}, after: {pacingStart, pacingEnd} }> } }
```

Placement rules (brain `compute_unit_pacing`; the frontend copy depends on
these):

1. Units are laid in order (term, then order index) onto school weeks,
   Monday to Sunday. A week with no school day (all weekdays in a break, or
   outside every declared term) is skipped. A mid-week start counts as a
   partial first week. This is the existing BX06 walk.
2. A unit with a teacher start begins at that date, and its end follows its
   `durationWeeks` on school weeks. The units after it follow on.
3. If the previous unit would still be running on that date, it ends the day
   before. It keeps at least its first school week, so its
   `instructionWeeks` can fall below its `durationWeeks`.
4. A later start leaves a gap week. In a gap, `lessonsFollowUnitId` names
   the unit lessons keep following: the resolver's rule, the most recently
   started unit.
5. `fixed_dates` units, whose dates were written by the planning assistant or
   the draft editor, are kept as they are, exactly as before.
6. A teacher start that a later calendar change makes impossible is not
   applied for that layout, but it stays stored and applies again if the
   calendar allows. The unit's `teacherStartDisplaced` says why:
   - `not_school_day`: the day became a break or non-term day, so the unit
     starts the next school week;
   - `before_previous_unit`: the previous unit now needs that week;
   - `before_version_start`: the date is before the version's start date.

Typed refusals. Each body is `{error, code, ...}`; the status for each code
is in `UNIT_PACING_TYPED_REFUSAL_STATUS`. Nothing is written on any refusal.

| status | code | extra keys | when |
|---|---|---|---|
| 400 | `invalid_date` | none | `pacingStart` is not a real YYYY-MM-DD date and not null |
| 404 | `unit_not_found` | `unitId` | the unit is not in this version |
| 409 | `pacing_closed` | `status` | the version is SUPERSEDED, ARCHIVED or REJECTED |
| 422 | `start_out_of_range` | `earliestStart`, `latestStart` | before the version's start date, or 104 or more weeks after it |
| 422 | `first_unit_start_required` | `firstUnitId` | the version has no start date (no effective date, no calendar terms), and this is not the first unit |
| 422 | `start_not_school_day` | `nextSchoolDay` (or null) | a weekend, a break day, or outside every term of the governing calendar |
| 409 | `start_too_early` | `previousUnitId`, `earliestStart` | the previous unit would not keep its first school week |
| 409 | `start_too_late` | `affectedUnitIds`, `latestStart` (or null) | a later unit would run past the end of the calendar, or lose a start the teacher set |
| 503 | `pacing_unavailable` | `retryable: true` | brain-svc unreachable; nothing changed |

Every hint date is a school day on the governing calendar. What a hint
guarantees differs by code:

- `start_too_early.earliestStart` and `start_too_late.latestStart` are
  accepted when re-submitted. `latestStart` is the first school day of a
  week, never a partial Friday.
- `start_out_of_range` gives the first and last school days inside the
  allowed range; the layout checks still apply.
- `nextSchoolDay` passes the school-day check; the layout checks still
  apply.

Schema-level body errors (for example a non-string `pacingStart`) are
Fastify's untyped 400.

**`POST /api/teacher/curriculum/versions/:versionId/pacing/acknowledge`**

- Body: `{ recomputeId: string (≤ 64) }` (`FIXTURE_PACING_ACKNOWLEDGE_REQUEST`).
- It dismisses the banner for this version. The version has one author, so
  dismissing for the version dismisses for that teacher.
- 200 `FIXTURE_PACING_ACKNOWLEDGED` `{versionId, recomputeId, acknowledgedAt}`.
  Acknowledging the same id again answers 200 with the first
  `acknowledgedAt`.
- Refusals:
  - 409 `nothing_to_acknowledge`: there is no recompute;
  - 409 `recompute_superseded` `{currentRecomputeId}`: a newer calendar
    change landed. Refetch, then show the new banner.

Closed enums: `PACING_VIEW_MODES` (3), `PACING_WEEK_KINDS` (4),
`PACING_BREAK_KINDS` (3), `PACING_UNIT_PLACEMENTS` (4),
`PACING_TEACHER_START_DISPLACEMENTS` (3), `PACING_CALENDAR_SCOPES` (5),
`PACING_CALENDAR_SOURCES` (2), `PACING_START_SOURCES` (3),
`PACING_RECOMPUTE_REASONS` (1); status map `UNIT_PACING_TYPED_REFUSAL_STATUS`
(11 codes, PATCH and acknowledge).

Render rules (teacher-only screen):

- **Shading.** Shade `kind: "break"` weeks by `breaks[].kind` (`summer` vs
  `holiday`/`break`). Mark `non_term` weeks as "No school". With
  `calendar: null`, every week is `unclassified`: say "No school calendar
  yet; breaks aren't shown". Never shade a week as a break on your own.
- **Break names.** A `name: null` break is a family's own break (a LEARNER
  calendar governs). Show it as "Family break" and never guess the name
  (open decision H5, default built: the dates show, the names never do).
- **Gap weeks.** On an instruction week with `unitIds: []` and
  `lessonsFollowUnitId` set, write "No new unit; lessons keep following
  {title}". If `lessonsFollowUnitId` is null too, write nothing.
- **Shortened units.** When `instructionWeeks < durationWeeks`, write
  "{instructionWeeks} of {durationWeeks} weeks" (the next unit starts early).
- **Placement copy:**
  - `teacher_start`: "You set the start".
  - `fixed_dates`: "Dates set in the editor".
  - `unplaced`: "Doesn't fit on the calendar".
  - `teacherStartDisplaced` set: "You set {teacherStart}; it now starts
    {pacingStart} because {reason}".
- **Mode copy.**
  - `preview`: "Planned dates. They're set when you publish."
  - `closed`: read-only.
  - `datesMayBeStale`: "The calendar changed; dates are being updated."
- **Banner.**
  - Show it only when `recomputed && recomputed.acknowledgedAt === null`.
  - Wording: "The {class | school | district | family} calendar changed on
    {at}. We moved {movedUnits.length} units." List before → after.
  - `after` is what the recompute set. The unit's current dates are on
    `units[]`.
  - Dismiss with POST `…/pacing/acknowledge` and `recomputed.id`.
- **No level words.** The pacing view never names a learner or a level, and
  nothing here reaches a learner payload.

**Devin note (§14 and §15).** Saving the unit editor (`PUT …/units`)
re-checks suggestions and clears custom start dates. Set start dates after
the last editor save, and never send dates through `PUT …/units`.

**[deviation]** The task text's typed-error shape `{error, reason}` is
spelled `{error, code}` here, as in section 7 (same service, same screens).
**[deviation]** The banner is not raised for:
- the first pacing at publish;
- a teacher's own edit;
- a recompute that moved nothing.

Two unacknowledged calendar changes merge into one banner (`since` is the
first). A change that puts the dates back clears it. A teacher edit after a
banner starts the next banner afresh.
**[deviation]** The list and detail `pacing` field (`GET …/versions`,
`GET …/versions/:versionId`) now follows the latest computation and gains
`lastComputedAt`. Do not read `provenance` from the detail's `version`
passthrough object. It carries internal bookkeeping (`unitPacing`,
`pacingBanner`).
**[deviation]** A wholesale draft save (`PUT …/units`) re-creates the units,
so teacher start dates set before it are dropped. Edit dates only through
this PATCH, after the editor's last save.

## 16. The class claim on every lesson payload (FX07 item 1) — new in FX-backend

**Status: lands with package LS-A** (learning-svc); the web-local mirror's
explicit nulls land with **WEB-MIRRORS**. Today the fresh READY carries
`objectiveBinding` but the resume READY carries no class keys, the reads skip
the source check, and a claim never expires. Build against banner 16 and
switch over when LS-A lands. No new BFF entry is needed.

One server verdict says whether a lesson may be called "from your class".
It travels in two places:

- `POST /api/learning/lesson-shell/prepare` READY: top-level
  `objectiveBinding`, on a fresh serve AND on a resume (`resumeSessionId`).
  **New:** the resume READY also carries `lessonGoal`, `curriculum` and
  `whyLesson`, the keys a fresh READY carries.
- `GET /api/learning/lesson-shell/:sessionId`, `GET /api/learning/sessions/:sessionId`,
  the `GET /api/learning/sessions` rows and the `POST /api/learning/sessions`
  response: `curriculumProvenance.objectiveBinding`.

The routes are in learning-svc `src/routes/lesson-shell.ts` and
`src/routes/sessions.ts`. The verdict is `learnerObjectiveBinding` in
`src/services/holiday-target.ts`. The BFF needs no new entry: POST prepare,
GET `lesson-shell/:param` and GET `sessions/:param` are already listed.
These are READY bodies; there is no new typed error. Contract tests:
- `services/learning-svc/tests/bx06-syllabus-steering.test.ts` (DB:
  fresh, same-day resume, later-day resume, bridge goal, alignment off);
- `tests/fx07-class-claim.test.ts` (no DB: the verdict matrix);
- `apps/web/src/server/__tests__/fx07-web-local-class-claim.test.ts` (the
  web-local runtime).

- **Who:** unchanged; each route's own learner-access check applies. These
  bodies are the learner copy, served to every caller (child, guardian,
  teacher). Adults read the full binding on adult surfaces only.

```ts
// LearnerObjectiveBindingPayload (OBJECTIVE_BINDING_STATES)
objectiveBinding: { state: "bound" | "bridge" | "unbound", classClaimAllowed: boolean } | null
// FIXTURE_OBJECTIVE_BINDING_BOUND     { state: "bound",   classClaimAllowed: true  }
// FIXTURE_OBJECTIVE_BINDING_BRIDGE    { state: "bridge",  classClaimAllowed: true  }
// FIXTURE_OBJECTIVE_BINDING_UNBOUND   { state: "unbound", classClaimAllowed: false }
// FIXTURE_OBJECTIVE_BINDING_WITHHELD  { state: "bound",   classClaimAllowed: false }  // break day, holiday item, alignment off, non-class source, later day
// The READY class-claim keys, fresh or resume (PrepareClassClaimPayload):
// FIXTURE_PREPARE_CLASS_CLAIM_BOUND / _BRIDGE / _ALIGNMENT_OFF / _WEB_LOCAL, FIXTURE_RESUME_CLASS_CLAIM_LATER_DAY
```

- **`classClaimAllowed: true` iff all of these hold:**
  1. `state` is `bound` or `bridge`, and the planner allowed the claim;
  2. the session's `curriculumSource` is a class plan: `teacher_uploaded_plan`,
     `school_curriculum` or `district_curriculum` (`CLASS_PLAN_CURRICULUM_SOURCES`);
  3. the serve was not on a break day;
  4. it is not a parent-approved holiday-plan item, unless it binds one of
     the class's own objectives;
  5. the teacher's target steered (teacherAlignment on);
  6. **it is still the day the lesson was prepared**, in the governing
     calendar's timezone. A resume or a read on any later day says `false`.
     A lesson prepared before a break and reopened during it therefore makes
     no claim, and neither does last week's lesson (open decision H7,
     default built: the day it was prepared).
- **`null`:** no class objective was in play. That covers no class-plan
  objective, teacherAlignment off (the objective did not steer, so no
  verdict exists), a legacy canonical, and every body from the web-local
  runtime.
- **One verdict:** prepare and every read apply the same function to the same
  persisted provenance. For one session on one day, all five bodies agree.
  The learner home's class line (§20) uses the same verdict AND
  `breakMode.onBreak === false`.

Render (web `WhyLessonChip` + `GoalCard`, mobile `lessonShell.tsx` +
`WhyLessonChip.tsx`). Use `learnerClassClaim(binding)` from
`@aivo/ui-state-contracts` (real now):

| `learnerClassClaim(...)` | Copy |
|---|---|
| `"bound"` | "From your class this week" |
| `"bridge"` | "Getting ready for your class topic" |
| `null` | the existing practice copy. No class word on any surface (chip, goal card, welcome card). |

Rules the copy depends on:
- **Never** derive a class line from `lessonGoal.role`, `lessonGoal.kind`,
  `curriculum.curriculumSource` or the presence of
  `curriculumProvenance.unit`. `role` compares the served lesson with the
  planner's target, which is not the teacher's objective. It reads `target`
  with teacherAlignment off (binding `null`) and `bridge` for an unbound class
  objective served to a child below it (binding `unbound`). Use `role` and
  `kind` only for what they say: `probe` is the placement probe; `practice`
  is the served lesson's own objective.
- **`lessonGoal.goal` never contains class wording.** On a bridge it is the
  destination objective's own text **with its standard code stripped**
  (`learnerObjectiveText`, C9: the child works below the objective, so a code
  would name the grade they are below), and `warmUp` carries the bridge
  trace. The class words are the client's localized line, shown only when
  `learnerClassClaim` returns non-null.
- The adaptation explanation's `learnerSafeExplanation` (GET
  `…/sessions/:id/adaptation-explanation`) is class-neutral on a bridge:
  "Today we're building a stepping stone toward: …".
- **Resume:** `lessonGoal` and `curriculum` are what the fresh READY sent,
  persisted with the session. `objectiveBinding` and `whyLesson` are
  recomputed. On the same day they equal the fresh READY's. On a later day
  the claim is `false` and the card names no class goal. A session prepared
  before FX-backend resumes with `lessonGoal: null` and no `curriculum`.
- **Web-local runtime** (first-party `POST /api/lesson-shell/prepare`, the
  self-contained topology): `objectiveBinding: null` and `lessonGoal: null` on
  both the fresh and the resume READY, and no `curriculum` key. It has no
  teacher plan and never claims (`FIXTURE_PREPARE_CLASS_CLAIM_WEB_LOCAL`).
- **Typed errors:** none new. These are READY bodies, and the existing typed
  prepare replies (§2) are unchanged.

**§2 gains (lands with LS-A):** the READY body's class-claim keys
(`objectiveBinding`, `lessonGoal`, `curriculum`) and their render rule are
this section. The resume READY carries them too. `lessonGoal.role` is the
served role, not the class binding.

**§9 gains (lands with LS-A):** the "Why this lesson" card and every class
line name a class goal only when this section's verdict allows it. On any
break day the verdict is `false`, and so is `breakPreview.classClaimAllowed`
(already corrected, C2).

**§12 gains (lands with LS-A)** — `taught` becomes binding-only:
- `taught`: a completed session matching the objective with binding
  `bound`. A matching session with no binding is never taught; it is
  `practice_only`.

**[deviation, FX-backend]** IX03 counted a matching weekly-plan session with
no binding as `taught`, which is the legacy rule the planner's progression
uses (`fetchWeeklyObjectiveEvidence`). That made "Taught" a claim the binding
never made: no binding means nothing verified that the walk taught the
objective, and the child's own copy refuses the claim. The coverage view and
the parent card (§17) are binding-only once LS-A lands. The planner keeps its
progression rule; that rule decides what to serve next and claims nothing.

**[deviation]** Before FX-backend:
- a bridge's `lessonGoal.goal` read "Building toward this week's class
  topic: …" (English only) whatever the verdict;
- the resume READY carried no class keys;
- the reads skipped the source check;
- a claim never expired.

**[deviation]** `FIXTURE_LESSON_BREAK_PROVENANCE.breakPreview.classClaimAllowed`
was `true`. The server sends `false` on every break day, and the fixture is
corrected now (see §9).

## 17. "In class this week" — the parent card (FX07 item 2) — new in FX-backend

**Status: lands with package LS-A.** The route does not exist yet. Build
against banner 17 and switch over when LS-A lands. The BFF entry is real now.

`GET /api/learning/learners/:learnerId/class-week?subject=&week=YYYY-MM-DD`

- Code (learning-svc):
  - the route: `src/routes/learner-class-week.ts`;
  - the class-week reads it shares with §12: `src/services/class-objective-week.ts`;
  - the fold: `src/services/parent-class-week.ts`.
- BFF, new: GET `learning /api/learning/learners/:param/class-week`.
- Contract test (DB): `services/learning-svc/tests/fx07-parent-class-week.test.ts`.
  The fold without a DB: `tests/fx07-parent-class-week-fold.test.ts`.
- Switch on: `error.code`.

- **Auth** (re-derived per request, deny by default):
  - a LEARNER token gets 403 `{error: {code: "adult_view_only", message, retryable: false}}`,
    whichever learner it names;
  - allowed: a **guardian** of the learner in the learner's tenant
    (`requireLearnerAccess`, then relationship `guardian`). That is the
    owning parent, an ACCEPTED/ACTIVE co-parent seat, or an ACCEPTED access
    grant with relationship `guardian` (`packages/db/src/learner-access.ts`;
    C28; open decision H6, default built: guardians);
  - everyone else gets 404 `{error: "not_found"}`, the same body as an
    unknown learner. That includes the child's teacher (who reads §12),
    caregivers, therapists, admins and support drill-downs, service callers
    and other tenants;
  - no token: 401 `{error: "Authentication required"}`.
- **Params** (validated in the handler, so every 400 has the typed body):
  - `subject` is optional, 1..64 characters, and filters the rows by its
    canonical key. Empty or longer: 400 `invalid_subject`.
  - `week` is optional: any date in the week, as a real YYYY-MM-DD. Otherwise
    400 `invalid_week`. The default is today in each class's timezone (the
    §12 zone rule: the newest CLASSROOM calendar's zone, else the school
    calendar's, else America/Chicago).
- **Classes:** the learner's LIVE enrollments (`classroom_enrollments.removed_at
  IS NULL`), restricted to classrooms in the learner's tenant, ordered by
  class name and then subject. A removed enrollment disappears on the next
  read. The row's subject is the class's own subject. For a class with no
  subject on record, there is one row per subject of its READY weekly plans
  covering the week and its active class syllabus assignments. If it has
  none, there is a single row with `subject: null`. No live enrollment gives
  `classes: []`.
- **"This week's objective"**, per class row, in this order:
  1. The class is **on a break** on the reference day (`week`, else today):
     the row gets `reason: "class_on_break"`, `objectiveSource: null`,
     `objectives: []`, and the week is the ISO week of that day. The rule
     (C7): the breaks are the union over the class's newest CLASSROOM,
     SCHOOL and wider-DISTRICT calendars; a LEARNER (family) break is not the
     class's break. "On a break" is `breakInEffect`, the same window as the
     child's home (§20): from the break's first day until the first school
     day after it. The timezone pick stays §12's.
  2. Otherwise, §12's ladder: the class's READY weekly plan covering the
     week, else the paced unit of its active syllabus assignment.
  3. Otherwise `reason: "no_class_objective_this_week"`.
- **State**, per objective, from THIS child's persisted lesson provenance in
  the window. The cell rules and the match rule are §12's, **binding-only**:
  - `taught`: a completed matching session whose binding is `bound`;
  - `building_toward`: otherwise, a completed matching session whose binding
    is `bridge`;
  - `not_yet`: everything else (§12's `practice_only` and `not_started`).
    A session with no binding is never taught.
- **Teacher:** the class's lead teacher (`classrooms.teacher_id`), as
  `{displayName}`. The name rule (C6, the same in §27): `users.name`
  trimmed, 1–80 characters, containing no `@`, where the user is not
  deactivated and is in the class's tenant. Otherwise `teacher: null`, as
  when the class has no lead. Co-teachers are not named.
- **`teacherAlignment`:** the effective `"on" | "off"` the lesson planner
  applies to this learner (learner setting, then tenant default, then
  platform default). An unreadable setting reads `"off"`, which is how it
  fails closed. The family-svc reader (§27) uses the same order and fails
  closed the same way. With `"off"` the objectives are still listed: the
  class topic stays visible, but lessons do not follow it.
- **Privacy:**
  - the body carries the learner's own id, class names, the lead teacher's
    display name and the teacher's objective text (adult-facing, so a
    standard code in it stays);
  - it never carries a delivery level, a band, a grade or `gradeLevel`,
    mapping internals (`mappingStatus`, `steering`, skill ids), counts,
    another learner's id or name, the teacher's user id or email, or session
    ids;
  - `PARENT_CLASS_WEEK_FORBIDDEN_KEYS` lists these keys, and the suite checks
    them on the serialized body.

```ts
// FIXTURE_PARENT_CLASS_WEEK — ParentClassWeekPayload
{
  learnerId: string,
  teacherAlignment: "on" | "off",                       // TEACHER_ALIGNMENT_VALUES
  classes: Array<{
    classroomId: string, className: string, subject: string | null,
    teacher: { displayName: string } | null,
    week: { start: string, end: string, timezone: string },        // YYYY-MM-DD
    objectiveSource: "weekly_plan" | "syllabus_unit" | null,        // OBJECTIVE_COVERAGE_SOURCES
    reason: "no_class_objective_this_week" | "class_on_break" | null,  // PARENT_CLASS_WEEK_REASONS
    objectives: Array<{ objectiveKey: string, text: string,
                        state: "taught" | "building_toward" | "not_yet" }>,  // PARENT_CLASS_WEEK_STATES
  }>,
}
// FIXTURE_PARENT_CLASS_WEEK_NO_OBJECTIVE — reason "no_class_objective_this_week", objectives [], teacher null
// FIXTURE_PARENT_CLASS_WEEK_ON_BREAK     — reason "class_on_break", objectives []
// FIXTURE_PARENT_CLASS_WEEK_ALIGNMENT_OFF — teacherAlignment "off", objectives listed, all "not_yet"
// FIXTURE_PARENT_CLASS_WEEK_NO_CLASSES   — classes []
// FIXTURE_PARENT_CLASS_WEEK_ADULT_VIEW_ONLY — 403 body; FIXTURE_PARENT_CLASS_WEEK_INVALID_WEEK — 400 body
```

Example (200):
```json
{
  "learnerId": "11111111-1111-4111-8111-111111111111",
  "teacherAlignment": "on",
  "classes": [
    {
      "classroomId": "88888888-8888-4888-8888-888888888888",
      "className": "4A Math", "subject": "math",
      "teacher": { "displayName": "Ms. Rivera" },
      "week": { "start": "2026-10-26", "end": "2026-10-30", "timezone": "America/Chicago" },
      "objectiveSource": "weekly_plan", "reason": null,
      "objectives": [
        { "objectiveKey": "wp:99999999-9999-4999-8999-999999999999:0",
          "text": "Fluently add and subtract multi-digit whole numbers (4.NBT.B.4)",
          "state": "building_toward" }
      ]
    }
  ]
}
```

Typed errors:

| Status | Body | When |
|---|---|---|
| 401 | `{error: "Authentication required"}` | no or invalid token |
| 403 | `{error: {code: "adult_view_only", message, retryable: false}}` | a LEARNER token |
| 404 | `{error: "not_found"}` | unknown learner, another tenant, no relationship, or any relationship other than guardian |
| 400 | `{error: {code: "invalid_week", message, retryable: false}}` | `week` is not a real YYYY-MM-DD |
| 400 | `{error: {code: "invalid_subject", message, retryable: false}}` | `subject` is empty or longer than 64 characters |

Render (parent learner page). One line per objective (up to 3, then "and {n}
more", linking to the hub):
- "In class this week: {text}. {Name} is learning it {at their level | by
  building up to it | not yet}" for `taught` | `building_toward` | `not_yet`;
- the teacher line, "{displayName}'s class", only when `teacher` is non-null;
- `reason: "class_on_break"` → "{className} is on a break this week";
- `reason: "no_class_objective_this_week"` → "No class topic shared for this
  week";
- `teacherAlignment: "off"` → one note: "Lessons are not following the class
  plan right now." Do not say who turned it off; GET
  `/api/family/learner-settings/:id` `alignmentEffective.source` says that;
- the link goes to `/parent/learners/{learnerId}/curriculum`.

"At their level" is fixed copy (FX03 vocabulary): every lesson is delivered
at the child's own level, so the card needs no level field and carries none.
A surface that also shows the level must use FX03's `describeLevel(…,
"parent")`, fed by the levels read for the same `subject`
(`GET /api/engagement/learners/:id/levels`, §4), never a value from this
body.

This card and the hub's "Following …" line (§27) may name different
teachers. The card names the class's lead teacher; the hub names the author
of the plan that steers. Both are true.

## 18. Summer bridge beside `holidayLearning` — the family's break settings (FX08 item 1) — new in FX-backend

**Status: lands with package FAM-HOL** (family-svc; the brain-svc PATCH
narrowing lands with BR-PACE). Today the GET and PUT carry no
`summerBridge`. Build against `FIXTURE_LEARNER_ALIGNMENT_SETTINGS_WITH_SUMMER_BRIDGE`
and `FIXTURE_ALIGNMENT_SETTINGS_UPDATE_REQUEST_WITH_SUMMER_BRIDGE` (banner
18), and switch over when FAM-HOL lands. **§8 gains `summerBridge` then**:
§8's types and fixtures take the new key, and the frozen subset becomes five
keys.

`GET|PUT /api/family/learner-settings/:learnerId` (family-svc
`src/routes/parent-dashboard.ts`, the §8 route; BFF unchanged: GET|PUT
`family /api/family/learner-settings/:param`). Contract tests: the §8 suite
`services/family-svc/test/ix03-contract-mappings-and-settings.test.ts`, which
uses the extended fixtures once FAM-HOL folds them into §8, and
`test/fx08-holiday-review.test.ts`. Switch on: `code`.

- **Auth** (unchanged): the PARENT who owns the learner
  (`verifyParentOwnership`). Anyone else gets 403 `{error: "Forbidden"}`. That
  includes a co-parent seat, the child's teacher, caregivers and the child.
  No token gets 401 `{error: "Authentication required"}`.
- **Who else can write the summer bridge.** brain-svc
  `PATCH /api/brain/pacing/{learnerId}/pacing/summer-bridge` stays for service
  callers. It is narrowed to the parent-owner, `service`, `admin` and
  `PLATFORM_ADMIN`: a teacher, caregiver or therapist now gets 403. It is not
  BFF-reachable; the browser uses this route.
- **Request (PUT).** Send only the `alignmentPreferences` block. The new
  closed key is `summerBridge: "on" | "off" | null`. `null` clears it back to
  the platform default `off`; there is no tenant default, because next-grade
  work is never inferred. The key set stays closed: anything outside
  `teacherAlignment | holidayLearning | summerBridge` is a 400 and nothing is
  stored.
- **Storage.** `summerBridge` is never stored in
  `learner_settings.alignment_preferences`. In the same transaction as the
  settings row, the PUT writes the two columns the brain resolver reads:
  - `"on"`: `learners.curriculum_alignment.summer_bridge_opt_in = true`, and
    every `learner_pacing_plans` row with `status='active'` gets
    `opt_in_summer_bridge = true`;
  - `"off"`: both set `false`;
  - `null`: the `summer_bridge_opt_in` key is removed, and active plans get
    `false`.

  Plans generated later inherit the learner flag.
- **Read rule** (one rule, the same as the resolver's `summer_bridge_opted_in`):
  - effective `on` when `curriculum_alignment.summer_bridge_opt_in === true`
    OR any active pacing plan has `opt_in_summer_bridge`;
  - `source: "learner"` when the alignment key is a boolean or any active plan
    is opted in; otherwise `"platform_default"` with `off`;
  - `alignmentPreferences.summerBridge` is present exactly when
    `source === "learner"`, and equals the effective value.
- **Turning `holidayLearning` to `off`** (new semantics). When a PUT leaves
  the effective `holidayLearning` at `off`, every live SYSTEM proposal of this
  learner in `DRAFT` or `APPROVED` is ended in the same transaction:
  `status ENDED`, a `plan_ended` progress event with
  `{reason: "declined", via: "holiday_learning_off"}`, and a
  `HOLIDAY_PLAN_ARCHIVED` audit. ACTIVE and PAUSED plans are left alone; the
  parent pauses or ends those explicitly. A closed proposal blocks
  re-proposal for that break (the proposer's "any status" rule), exactly like
  a decline. After saving `off`, re-read the plan list.

```jsonc
// PUT /api/family/learner-settings/11111111-1111-4111-8111-111111111111
{ "alignmentPreferences": { "holidayLearning": "automatic", "teacherAlignment": null, "summerBridge": "on" } }

// 200 — frozen subset (the route still returns the whole learner_settings row around it)
{
  "learnerId": "11111111-1111-4111-8111-111111111111",
  "alignmentPreferences": { "holidayLearning": "automatic", "summerBridge": "on" },
  "alignmentEffective":       { "teacherAlignment": "on", "source": "platform_default" },
  "holidayLearningEffective": { "holidayLearning": "automatic", "source": "learner" },
  "summerBridgeEffective":    { "summerBridge": "on", "source": "learner" }
}
```

Typed errors:

| Status | Body | When |
|---|---|---|
| 400 | `{error: "summerBridge must be 'on' or 'off'", code: "invalid_alignment_preferences", field: "summerBridge"}` | bad value (`FIXTURE_SUMMER_BRIDGE_INVALID`) |
| 400 | `{error: "unknown alignment preference", code: "invalid_alignment_preferences", field: "<key>"}` | key outside the closed set |
| 403 | `{error: "Forbidden"}` | not the parent-owner |
| 401 | `{error: "Authentication required"}` | no token |

**[deviation]** The house error shape is `{error, code}`, not `{error, reason}`.

Closed enums: `SUMMER_BRIDGE_VALUES` (2), `SUMMER_BRIDGE_SOURCES` (2).

Semantics the copy depends on:
- `summerBridge: "on"` means that on an opted-in summer break, a school-bound
  learner's lessons preview next year's skills, one step ahead of where the
  child works and never more than one grade ahead
  (`next_delivery_band`). `off` means summer lessons stay at the child's own
  level with no next-year content.
- The toggle changes nothing for a learner who is not school-bound
  (homeschool, not in school). Read `schoolingMode` from the existing
  education-context read and show the toggle as not applying.
- `holidayLearning` decides only whether a break plan is proposed and whether
  it starts on its own (D-28). It does not switch off break-day previews in
  lessons (open decision H8, default built: no).
- The setting sentence (FX03 vocabulary), true in every case:
  "Break previews go one step past the level {Name} is working at in each
  subject, never more than one grade ahead." Do not say "at {Name}'s level"
  for the summer bridge without the "one step past" qualifier.

## 19. Holiday plan review — proposed, auto-started, paused, ended, and why each activity was chosen (FX08 item 2) — new in FX-backend

**Status: lands with package FAM-HOL** (family-svc; brain's
`selectionBasis` stamp lands with BR-PACE). The routes exist today, but
without `lifecycle` or `selectionBasis`, and today's PATCH stores client text
and re-mints item ids. Build against banners 18–21 (`FIXTURE_HOLIDAY_PLAN_*`)
and switch over when FAM-HOL lands. The two new BFF entries (PATCH, move)
are real now; with `AIVO_FEATURE_HOLIDAY_PLANS` off in the base configmaps
every plan route answers 409 `feature_disabled`. **No overlay may turn
`AIVO_FEATURE_HOLIDAY_PLANS` on before FAM-HOL lands.** Until then POST
create, PATCH and replan store the body's `objectiveText`, `whySelected`,
`sourceRef.label` and `standardCodes` as sent. §20 would then serve that
`objectiveText` to the child verbatim, which could be a class claim the
server never made.

Routes (family-svc `src/routes/holiday-plans.ts`; all exist):

| Method + path | Change | BFF |
|---|---|---|
| `GET /api/family/learners/:learnerId/holiday-plans` | rows gain `lifecycle` | listed |
| `GET /api/family/learners/:learnerId/holiday-plans/:planId` | activities gain `selectionBasis`; plan gains `lifecycle` | listed |
| `PATCH /api/family/learners/:learnerId/holiday-plans/:planId` | server-authored fields are kept for existing activities; ids are stable; 200 adds `readOnly:false` | **new entry** |
| `POST …/holiday-plans/:planId/items/:itemId/move` | unchanged | **new entry** |
| `POST …/holiday-plans/:planId/{approve,decline,pause,resume}` | unchanged | listed (`:param/:param`) |

Contract test (DB): `services/family-svc/test/fx08-holiday-review.test.ts`.
Switch on: `code`.

**Auth.**
- Every route returns 409 `{error:"feature_disabled", feature:"holidayPlans"}`
  while `AIVO_FEATURE_HOLIDAY_PLANS` is off. Check this before auth.
- Reads use the canonical `HOLIDAY_PLAN_READ` decision: parent-owner,
  co-parent, the learner themself, an active district caseload, PLATFORM_ADMIN,
  and a caregiver grant carrying a schedule, assignments or dashboard key.
  Teachers are not readers (`allowTeacher:false`). A denial, and an unknown
  learner id, get 403 `{error:"Access denied", code:<deny reason>}` (for
  example `policy.denied_no_grant`, `no_relationship`,
  `authorization_unavailable`). A malformed id gets 400.
- **Plan reads are adult payloads** (C8). Learner surfaces use only
  `GET …/holiday-today` (§20), which carries no `whySelected`. When a LEARNER
  token does read a plan (the HOLIDAY_PLAN_READ "self" path), every
  activity's `whySelected` is the class-neutral
  `HOLIDAY_PLAN_LEARNER_WHY_SELECTED` ("Getting ready for what comes next."),
  so a break day never carries a class claim. The fixtures are the parent
  view.
- Every mutation is parent-owner only. Any other reader gets 403
  `{error:"Read-only access — only the parent-owner can change the plan"}`.
  `readOnly` on every read tells the client which case applies.

**Request validation.**
- PATCH body:
  `{ expectedVersion: integer (required), days: Array<{date: YYYY-MM-DD, kind: "activity"|"rest"|"offline", activities: Array<{ id: uuid, minutes?: 1..240, optional?: boolean }>}> }`.
  - Days: 1 or more, each inside `[breakRef.startDate, breakRef.endDate]`,
    each date once.
  - A `rest` or `offline` day has no activities. Any date not listed becomes
    a rest day.
  - Each day's total is at most the age cap: 20, 30, 40 or 50 minutes for
    grades K-3, 4-5, 6-8 and 9-12.
  - An activity whose `id` is an item of this plan keeps every
    server-authored field from the stored row (subject, activityType,
    objective, `whySelected`, `sourceRef`, `selectionBasis`, unit, version,
    standards). Only the date (the day it is listed under), the order (its
    index), `minutes` (default: the stored value) and `optional` (default:
    the stored value) come from the body. Body copies of the other fields are
    ignored. The id survives the edit.
  - To remove an activity, leave it out.
  - Browser clients never add activities. A new activity comes only from a
    fresh preview: the planning assistant's server path, or replan.
- Move body: `{ toDate: YYYY-MM-DD inside the break, expectedVersion: integer }`.
- Approve body: `{ expectedVersion?: integer, reminderPreference?: "daily"|"day_before"|"none" }`.
- Pause, resume and decline bodies: `{}`. Pause and resume also accept
  `expectedVersion`.

**Semantics the copy depends on.**
- `proposed: true` means the system drafted this plan for an upcoming school
  break (`sourceSnapshot.proposedBy = "system"`). With status `DRAFT` it is
  the PROPOSED state; there is no separate status.
  `proposal.holidayLearning` is the setting it was proposed under
  (`automatic`: it will start on the break's first day unless declined;
  `ask_me`: it waits for Approve).
- `activities[].selectionBasis` says why each activity was chosen. It is
  stamped by the deterministic brain planner and stored server-side.

  | Value | Meaning | Copy |
  |---|---|---|
  | `teacher_syllabus` | the next unit of the published syllabus the child's class or school follows (BX06) | "Next unit in the class plan" |
  | `skill_graph` | what comes next in the skill graph at the child's preview band: one step past where they work, capped at one grade ahead. NOT class work | "Next in the skill path" |
  | `unmastered_review` | a closing-term objective without mastered evidence | "A skill from this term to strengthen" |
  | `lms_due` | classwork from school due during the break, provider-sourced and read-only | |
  | `maintenance` | keep-fresh practice | |
  | `null` | stored before FX-backend, or unknown | render `whySelected` only, no chip |

  `whySelected` is server text and is now source-honest: a `skill_graph`
  preview never says "the class".
- `lifecycle` is the same block on list rows and detail:
  - `activation`: null until the plan first went ACTIVE.
    - `at` is `activated_at`.
    - `by: "system"` when the lifecycle job started it, `"parent"` otherwise.
    - `basis`: `automatic` (holidayLearning `automatic`, no parent approval),
      `parent_approved` (the parent approved; the system started it on day 1),
      `parent_started` (the parent pressed Start), `replanned` (this row is a
      replan of an earlier version).
    - "Started automatically on {date(activation.at in breakRef.timezone)};
      ends {breakRef.endDate}" is shown **only** for `basis === "automatic"`.
  - `pausedAt`: set only while `status === "PAUSED"`.
  - `endedAt`, `endReason`: set only while `status === "ENDED"`. `endReason`
    is `break_over` (ended on the first school day), `declined` (the family
    declined a proposal, or turned holidayLearning off), `replanned`
    (superseded by a newer version), or `archived` (the parent ended their
    own plan).
- `breakRef.endDate` is the plan's last day. The plan switches off on the
  first school day after it, in the learner's timezone, and the child's
  normal lessons resume.
- Transitions (approve, activate, pause, resume) answer the small envelope
  `{planId, status, from, version, idempotent}`. Decline and archive answer
  `{planId, status:"ENDED", from, idempotent, reason?}`. Neither returns the
  plan: re-read the detail.
- Pausing an auto-started plan sticks: the lifecycle job only ever activates
  `DRAFT`/`APPROVED` system plans, never `PAUSED` ones. A PAUSED plan still
  ends `break_over` on the first school day. Break-day lessons still preview
  the next term while a plan is paused; pause stops plan items only.
- No level field (`previewBand`, `deliveryLevel`, `enrolledGrade`) appears on
  any plan read. Caregivers read the same payload.

```jsonc
// GET /api/family/learners/1111…/holiday-plans/f0800000…0001 — an auto-started plan (FIXTURE_HOLIDAY_PLAN_AUTO_ACTIVE;
// this world is keyed f0800000-…, C25)
{
  "id": "f0800000-0000-4000-8000-000000000001",
  "learnerId": "11111111-1111-4111-8111-111111111111",
  "breakRef": { "calendarId": "f0800000-0000-4000-8000-000000000003", "breakId": "f0800000-0000-4000-8000-000000000004",
                "name": "Thanksgiving Break", "startDate": "2026-11-25", "endDate": "2026-11-27", "timezone": "America/Chicago" },
  "status": "ACTIVE",
  "proposed": true,
  "proposal": { "holidayLearning": "automatic", "proposedAt": "2026-11-18T14:00:00.000Z" },
  "version": 1,
  "preferences": { "availableDays": [], "preferredTimes": [], "maxMinutesPerDay": 30, "restDays": ["2026-11-26"],
                   "offlineDays": [], "emphasizeSubjects": [], "excludeSubjects": [], "focus": "prepare" },
  "days": [
    { "date": "2026-11-25", "kind": "activity", "activities": [
      { "id": "f0800000-0000-4000-8000-000000000005", "subject": "math", "tutor": "nova",
        "objectiveId": "f0800000-0000-4000-8000-000000000008",
        "objectiveText": "Multiply a whole number of up to four digits by a one-digit whole number",
        "activityType": "preview", "minutes": 15,
        "whySelected": "A head start on what the class works on next.",
        "adaptationExpected": "AIVO adjusts how each activity is presented as your child works.",
        "optional": false, "status": "planned", "completedAt": null, "movedFromDate": null,
        "sourceRef": { "kind": "upcoming_unit", "label": "Multiply a whole number of up to four digits by a one-digit whole number" },
        "selectionBasis": "teacher_syllabus" },
      { "id": "f0800000-0000-4000-8000-000000000006", "subject": "reading", "tutor": "sage", "objectiveId": null, "objectiveText": "",
        "activityType": "game", "minutes": 10,
        "whySelected": "A quick, playful practice to keep skills fresh over the break.",
        "adaptationExpected": "AIVO adjusts how each activity is presented as your child works.",
        "optional": true, "status": "planned", "completedAt": null, "movedFromDate": null,
        "sourceRef": { "kind": "maintenance", "label": "Keep reading skills fresh" }, "selectionBasis": "maintenance" } ] },
    { "date": "2026-11-26", "kind": "rest", "activities": [] },
    { "date": "2026-11-27", "kind": "activity", "activities": [
      { "id": "f0800000-0000-4000-8000-000000000007", "subject": "reading", "tutor": "sage", "objectiveId": null,
        "objectiveText": "Determine the main idea of a text", "activityType": "preview", "minutes": 15,
        "whySelected": "A first look at what comes next in this subject's skill path.",
        "adaptationExpected": "AIVO adjusts how each activity is presented as your child works.",
        "optional": false, "status": "planned", "completedAt": null, "movedFromDate": null,
        "sourceRef": { "kind": "upcoming_unit", "label": "Determine the main idea of a text" }, "selectionBasis": "skill_graph" } ] }
  ],
  "totals": { "plannedMinutes": 40, "activeDays": 2, "restDays": 1 },
  "lifecycle": {
    "activation": { "at": "2026-11-25T06:05:00.000Z", "by": "system", "basis": "automatic" },
    "pausedAt": null, "endedAt": null, "endReason": null
  },
  "provenance": { "recommendationInputs": ["break_dates", "availability_preferences", "age_workload_policy",
                                           "upcoming_unit_prerequisites", "subject_priorities", "break_targets"],
                  "generatedAt": "2026-11-18T14:00:00.000Z" },
  "generationPolicyVersion": "holiday-planner/1",
  "supersedesPlanId": null,
  "rationale": null,
  "readOnly": false
}
```

Typed refusals (`HOLIDAY_PLAN_TYPED_REFUSAL_STATUS`):

| Status | Body | Route(s) |
|---|---|---|
| 409 | `{error:"feature_disabled", feature:"holidayPlans"}` | all |
| 403 | `{error:"Access denied", code}` | reads (HOLIDAY_PLAN_READ denial) |
| 403 | `{error:"Read-only access — only the parent-owner can change the plan"}` | mutations by a non-owner reader |
| 404 | `{error:"Plan not found"}` / `{error:"Item not found"}` | detail, PATCH, move, transitions |
| 400 | `{error:"expectedVersion is required"}` (no code) | PATCH, move |
| 409 | `{error, code:"not_draft"}` | PATCH or move on a non-DRAFT plan |
| 409 | `{error, code:"version_conflict", currentVersion}` | PATCH, move, transitions with a stale version |
| 409 | `{error, code:"invalid_transition", from}` | approve, pause or resume from the wrong state |
| 422 | `{error, code:"unknown_activity", activityId}` | **new**: a uuid `id` that is not an item of this plan |
| 422 | `{error, code:"duplicate_activity", activityId}` | **new**: the same `id` twice |
| 422 | `{error, code:"day_over_cap"}` | a day over the age cap |
| 422 | `{error, code:"day_outside_break"}` | a date outside the break |
| 422 | `{error, code:"days_required" \| "invalid_day_date" \| "duplicate_day" \| "invalid_day_kind" \| "activities_on_rest_day" \| "invalid_activity"}` | other day-shape errors |

Closed enums: `HOLIDAY_PLAN_STATUSES` (5), `HOLIDAY_SELECTION_BASES` (5),
`HOLIDAY_ACTIVATION_ACTORS` (2), `HOLIDAY_ACTIVATION_BASES` (4),
`HOLIDAY_PLAN_END_REASONS` (4).

**[deviation]** FX08 asked for "the targets with why each was chosen". The
per-subject `proposal.breakTargets` the proposer stores is NOT served. The
resolver's per-subject next-term source can differ from the source of the
item that was actually planned: the published-path prerequisite wins for a
subject. Showing both would contradict itself. The truthful answer is
per-activity `selectionBasis`.

**[deviation]** The approve, pause and resume envelope is not a plan.
`apps/web/src/lib/api/holiday.ts` types it as `HolidayPlan`, which is wrong;
type it as `HolidayPlanTransitionPayload`.

**[deviation]** The PATCH keeps server-authored fields and ids (before
FX-backend it stored client text and re-minted every item id).

## 20. Break mode on the learner home + the plan-day card (FX08 item 3) — new in FX-backend

**Status: lands with package LS-A** (learning-svc); the web-local mirror's
`breakMode: null` lands with **WEB-MIRRORS**. Today the mission carries no
`breakMode`, and `/holiday-today` admits teachers and outlives the plan's
last day. Build against banner 20 and switch over when LS-A lands. Both BFF
entries were already listed.

### `breakMode` on `GET /api/learning/learners/:learnerId/mission`

Learning-svc `src/routes/mission.ts` (existing route), core in
`src/services/break-mode.ts`. The BFF entry exists. The web-local mirror
`GET /api/learner/mission` answers `breakMode: null`. Contract test (DB):
`services/learning-svc/tests/fx08-break-mode.test.ts`. Switch on:
`error.code` (unchanged route).

**Auth** (unchanged). `requireLearnerAccess`:
- the learner's own PIN or device session (tenant-bound);
- a guardian or co-parent seat;
- an ACCEPTED caregiver, teacher or therapist link or grant;
- a teacher who leads or co-teaches the learner's class;
- scoped admins with `x-support-reason` (audited).

No token gets 401 `{error:"Authentication required"}`. Every other denial
gets 404 `{error:"not_found"}`. `breakMode` carries no per-child plan detail,
so every mission reader may see it.

**Request:** path param only.

**Response:**

```jsonc
// 200 on a winter-break day, holidayPlans on, teacher-syllabus preview (FIXTURE_BREAK_MODE_NEXT_TERM)
{
  "mission": { "kind": "start", "tutorSlug": "nova", "whyKey": "nextSkill", "…": "unchanged MissionDTO" },
  "breakMode": { "onBreak": true, "breakKind": "break", "upcoming": "next_term" }
}
// school day:                         "breakMode": { "onBreak": false, "breakKind": null, "upcoming": null }
// opted-in summer:                    "breakMode": { "onBreak": true, "breakKind": "summer", "upcoming": "next_year" }
// summer, no opt-in / no preview:     "breakMode": { "onBreak": true, "breakKind": "summer", "upcoming": null }
// calendar unreadable:                "breakMode": null
```

**Rules.**
- **`onBreak`** is a calendar fact in the learner's timezone. It is true when
  a break in the learner's EFFECTIVE calendar is in effect today.
  - "In effect" means `break.startDate <= today < firstSchoolDayAfter(break.endDate)`
    (`breakInEffect`). When no later school day is known, the end bound is
    `break.endDate + 1`.
  - "Effective calendar" is the union of breaks across the newest calendar of
    every governing scope: LEARNER, CLASSROOM, SCHOOL, DISTRICT. Family
    learning periods count.
  - The rule is the same as the lifecycle job's activation window, so the
    weekend between a break and the first school day still counts as break.
  - The first school day itself is `false`: back to normal.
  - No calendar at all gives `false`.
- **`breakKind`** is `"summer"` for a summer break and `"break"` for any other
  break. It is null when `onBreak` is false.
- **`upcoming`** is non-null only when the lesson planner will actually serve
  next-term or next-year content today. All of these must hold:
  - `holidayPlans` is on;
  - brain-svc's resolver, asked for today's date and the mission's subject
    (the subject of the mission's tutor, else `math`), returns a `breakTarget`
    that `breakTargetFrom` accepts (summer without the opt-in is refused);
  - that target has at least one objective with text and a preview band.

  Then `upcoming` is `next_year` for `summer_bridge` and `next_term` for
  `holiday_prep`. In every other case it is null: summer without the opt-in,
  a homeschooler, no authoritative curriculum (`degraded_fallback`), a
  terminal or unresolvable band, the flag off, or a resolver error or timeout
  (2.5 s).
- **`breakMode: null`** means the server could not read the calendar. Render
  the normal home without any class line.
- **The class claim** (server-enforced). When `breakMode` is null or
  `onBreak` is true, the mission never carries `whyKey: "classGoal"` or
  `recommendationReasonCode: "class_goal_focus"`. It falls through to
  `nextSkill` or the next reason code. This holds even when the latest
  decision's session bound the class objective before the break. The gate is
  §16's verdict AND `breakMode?.onBreak === false` (C4).
- **No dates.** `breakMode` carries no date, band, grade or level field, so
  nothing on the child's screen can count down or reveal a gap.

Closed enums: `BREAK_MODE_KINDS` (2), `BREAK_MODE_UPCOMING` (2);
`LEARNER_BREAK_MODE_KEYS` is the block's complete key set.

Render rules (child copy):
- `onBreak && upcoming === "next_term"`: "Getting ready for next term".
- `onBreak && upcoming === "next_year"`: "Getting ready for next year".
- `onBreak && upcoming === null`: a calm break card with **no** "getting
  ready" line ("Break time" or "Summer break" for `breakKind`).
- Never render `breakMode` from a cached or offline mission. It is a
  same-day answer.
- No countdown, no "days left", no "school starts on …", no plan-day "Day n
  of m" on this card. Never "the AI".
- The style follows the child's sensory mode and presentation density, which
  the app already resolves. No backend field is involved.

### `GET /api/learning/learners/:learnerId/holiday-today` (changed)

Learning-svc `src/routes/holiday-items.ts`. BFF listed.

- **Auth** is narrowed to the family plan readers. The learner (self) and
  named internal services are allowed. Every other caller must pass the
  canonical `HOLIDAY_PLAN_READ` decision as well as `requireLearnerAccess`:
  parent-owner, co-parent, active caseload, PLATFORM_ADMIN, or a caregiver
  grant with a schedule, assignments or dashboard key. A teacher, therapist
  or case manager link now gets 404 `{error:"not_found"}`. No token gets 401.
  **[deviation]** Teachers were readers before; the only caller is the
  learner home (`HolidayTodayCard`).
- **New end rule.** `plan: null` once today, in the plan's timezone, is after
  `plan.endDate`. The card disappears after the last plan day without waiting
  for the hourly job.
- Flag off: `{learnerId, plan: null}` (unchanged).
- Shape (unchanged, now frozen):

```jsonc
// FIXTURE_HOLIDAY_TODAY
{ "learnerId": "11111111-1111-4111-8111-111111111111",
  "plan": { "id": "f0800000-0000-4000-8000-000000000001", "status": "ACTIVE", "version": 1,
            "startDate": "2026-11-25", "endDate": "2026-11-27", "planDay": 1, "planLength": 2 },
  "today": [
    { "id": "f0800000-0000-4000-8000-000000000005", "subject": "math", "tutorSlug": "nova", "activityType": "preview",
      "minutes": 15, "status": "planned",
      "objectiveText": "Multiply a whole number of up to four digits by a one-digit whole number", "optional": false },
    { "id": "f0800000-0000-4000-8000-000000000006", "subject": "reading", "tutorSlug": "sage", "activityType": "game",
      "minutes": 10, "status": "planned", "objectiveText": "", "optional": true } ] }
// FIXTURE_HOLIDAY_TODAY_NONE
{ "learnerId": "11111111-1111-4111-8111-111111111111", "plan": null }
```

Render: show items only when `plan.status === "ACTIVE"` (unchanged).
`objectiveText` is the activity's own objective, never a class claim.

## 21. The teacher's one-line family holiday summary (FX08 item 4) — new in FX-backend

**Status: lands with package FAM-HOL.** Today the roster rows carry no
`familyHolidayPlan`. Build against `FIXTURE_TEACHER_HOLIDAY_SUMMARY` and
switch over when FAM-HOL lands. The BFF entry was already listed.

`GET /api/family/teacher/students` (family-svc `src/routes/teacher.ts`,
existing; BFF listed). Each roster row gains `familyHolidayPlan`. Contract
test (DB): `services/family-svc/test/fx08-teacher-holiday-summary.test.ts`.
Switch on: `code`.

**Auth** (unchanged). Any authenticated caller gets the rows of their own
live roster, and no others:
- learners with a LIVE canonical teacher grant to the caller (revoked,
  expired and suspended grants are tombstoned), and
- learners with a live enrollment (`removed_at IS NULL`) in a classroom the
  caller leads.

A parent, caregiver or student caller has no roster and gets `[]`. A failed
relationship lookup gets 403
`{error:"Access denied", code:"authorization_unavailable"}`. No token gets 401.

**Request.** Optional `?page=`, `?cursor=`, `?limit=` (unchanged; 1..200,
default 50). With no paging params the response is the bare array; otherwise
`{rows, cursor, total, truncated}`.

**Response:**

```jsonc
[
  { "id": "11111111-1111-4111-8111-111111111111", "name": "Maya Lopez", "…": "unchanged RosterStudent fields",
    "familyHolidayPlan": { "focus": "prepare", "subjects": ["math", "reading"] } },
  { "id": "12121212-1212-4121-8121-121212121212", "name": "Theo Park", "…": "…", "familyHolidayPlan": null }
]
```

**Semantics.**
- `familyHolidayPlan` is non-null only when the learner has an ACTIVE family
  holiday plan whose window covers today in the plan's timezone. PAUSED,
  DRAFT, APPROVED and ENDED plans are `null`, and so is everything while the
  `holidayPlans` flag is off.
- `focus` is the family's chosen planning focus (`HOLIDAY_FOCUS_MODES`:
  `review | maintain | prepare | balanced`). `subjects` are the distinct
  canonical subjects of the plan's activities, sorted, at most 6.
- The block has exactly these two keys (`TEACHER_HOLIDAY_SUMMARY_KEYS`). No
  items, minutes, dates, rest or offline days, rationale, proposal or level
  is present, and the suite checks the serialized body (open decision H5,
  default built: shown with no family opt-out).
- A summary lookup failure gives `familyHolidayPlan: null` on every row (a
  warning is logged); the roster still answers.

Copy (teacher): "Family holiday plan on — {focus copy} in {subjects}". The
focus copy is `review` → "reviewing", `maintain` → "keeping skills fresh",
`prepare` → "getting ready for what's next", `balanced` → "a mix of review
and what's next". Say nothing when `null`.

Fixtures: `FIXTURE_TEACHER_HOLIDAY_SUMMARY`, `TEACHER_HOLIDAY_SUMMARY_KEYS`.

## 22. The scaffold rung's worked example — `scaffolding_kind` on problems, `scaffoldingKind` on replies (FX09 item 1) — new in FX-backend

**Status: lands with package TU** (tutor-svc + `@aivo/answer-withholding`).
Today the session start carries no `scaffolding_kind`, a stored scaffolding
text is not re-checked on read, and the reply carries no `scaffoldingKind`.
Build against `FIXTURE_HOMEWORK_SESSION_START` and
`FIXTURE_HOMEWORK_HELP_REPLY_WITH_KIND` (inside banner 10–11, "22–23
(FX-backend)") and switch over when TU lands. **§10's reply type and
`FIXTURE_HOMEWORK_HELP_REPLY` gain `scaffoldingKind` then**; until then the
amended reply is `HomeworkHelpReplyWithKindPayload`.

**Routes.** Both are tutor-svc `routes/homework.ts` routes that already
exist. There is no new route.

- `POST /api/tutors/homework/session/start` →
  `adaptedProblems[].scaffolding` (now validated on every read) and
  `adaptedProblems[].scaffolding_kind` (new). BFF: already listed, tutor
  `POST /api/tutors/homework/session/start`.
- `POST /api/tutors/homework/session/:sessionId/message` →
  `scaffoldingKind` (new; always present on a non-safety reply). It is also
  stored on the assistant turn. BFF: already listed.
- The same serializer feeds `GET /api/tutors/homework/:assignmentId` and
  `GET /api/tutors/homework/session/:sessionId/state`. These are
  server-side reads with no BFF entry, so they are not a client contract.

Contract tests:

- `services/tutor-svc/tests/ix03-contract-answer-withholding.test.ts` (real
  Postgres, ai-svc stubbed at the network boundary);
- `services/tutor-svc/tests/bx07-answer-withholding.test.ts` (fake db; legacy
  rows and the upload path);
- `packages/answer-withholding/src/__tests__/scaffolding-kind.test.ts` with
  the fixture `packages/answer-withholding/fixtures/scaffolding-kind.json`.
- `SCAFFOLDING_KINDS` is declared in both `@aivo/answer-withholding` and
  `@aivo/ui-state-contracts` (zero-import); TU adds a parity assertion.

**Who may call (unchanged).** A Bearer JWT, checked by
`verifyLearnerOwnership`:

- the learner (token `sub` is the learner id, or the `learnerId` claim);
- the learner's parent (`learners.parentId`) or the learner's own user;
- PLATFORM_ADMIN or DISTRICT_ADMIN only with `x-support-reason`, audited as
  `TUTOR_SUPPORT_ACCESS_READ`. A district admin must be in the same tenant.

Everyone else gets 403.

**Request (unchanged).**

- start: body `{ assignmentId: string, learnerId: string }`, both required.
- message: body `{ message: string, locale?: string, currentProblemNumber?: number | string }`.
  - `message` must be non-empty. There is no length bound today, and this
    section does not add one.
  - `currentProblemNumber` is matched against the stored rows' item
    numbers.
  - The client never sends problem text, a key, a rung or a kind. Any such
    field is ignored.

**Response: session start (200)** (`FIXTURE_HOMEWORK_SESSION_START`).

```json
{
  "sessionId": "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
  "assignmentId": "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
  "tutorSku": "ADDON_TUTOR_MATH",
  "subject": "math",
  "adaptedProblems": [
    { "problem_number": 1, "original": "What is 6 × 7?", "adapted": "What is 6 × 7?",
      "scaffolding": "Here's one like it: 6 × 8 = 48. Now try yours the same way — what's your first step?",
      "scaffolding_kind": "parallel_example",
      "accommodation_notes": "", "visual_supports": [], "choices": [], "parent_guide": "" },
    { "problem_number": 2, "original": "What is 9 × 4?", "adapted": "What is 9 × 4?",
      "scaffolding": "Think of 9 groups of 4. Can you skip-count by 4?",
      "scaffolding_kind": "hint",
      "accommodation_notes": "", "visual_supports": [], "choices": [], "parent_guide": "" },
    { "problem_number": 3, "original": "Which is a mammal?", "adapted": "Which is a mammal?",
      "accommodation_notes": "", "visual_supports": [], "choices": ["shark", "whale", "trout"], "parent_guide": "" }
  ]
}
```

`tutorSku` is null when the subject maps to no tutor (R08). `usage` is
added for metered (Free) learners. No row ever carries `expected_answer`.

**Response: homework reply (200).** This is `FIXTURE_HOMEWORK_HELP_REPLY`
(§10) plus one key (`FIXTURE_HOMEWORK_HELP_REPLY_WITH_KIND`):

```json
{ "response": "Here's one like it: 6 × 8 = 48. Now try yours the same way — what's your first step?",
  "model": "deterministic", "messageCount": 8, "integrityGated": true,
  "policyOutcome": "unavailable", "policyEnforcedBy": "answer-withholding/1",
  "answerWithholding": { "outcome": "block", "version": "answer-withholding/1" },
  "rung": "scaffold", "scaffoldingKind": "parallel_example" }
```

**Typed errors (unchanged).** Switch on: `code` where present, else `error`.

| Route | Status | Body |
|---|---|---|
| both | 401 | `{error: "Authentication required"}` |
| start | 400 | `{error: "assignmentId and learnerId required"}` |
| start | 403 | `{error: "You do not have access to this learner"}`, or the entitlement denial `{error, reason: "quota_exhausted" \| …, planId, …}` |
| start | 404 | `{error: "Assignment not found"}` |
| start, message | 409 / 503 | `{error, code: "profile_authority_withdrawn" \| "profile_temporarily_unavailable", retryable, workPreserved: true}` |
| message | 400 | `{error: "message required"}` |
| message | 403 | `{error: "You do not have access to this session"}` |
| message | 404 | `{error: "Session not found"}` |
| message | 503 | `{error: "Homework chat failed", code: "homework_chat_unavailable", retryable: true}` (no self-hosted model served; show the retry notice, never the card) |

**Semantics the copy depends on.**

- `scaffolding` is present only when it passed answer-withholding/1 at the
  `scaffold` rung against the row's own server-held key.
  - It is checked at upload and re-checked on every read, so rows stored
    before BX07, or written by a stale ai-svc pod, are covered.
  - A failing text is removed, not replaced. The field is absent, so
    `ladderForProblem` drops the scaffold rung.
  - Never fall back to `adapted`, `original` or any other field for this
    rung.
- `scaffolding_kind` is present exactly when `scaffolding` is.
  - `parallel_example` means the text works at least one equation
    `a op b = c` such that:
    - (1) the equation is arithmetically true;
    - (2) it uses an operation the child's problem uses;
    - (3) it is not the child's own expression (in either order for `+`
      and `×`);
    - (4) its result differs from the child's answer (server-held, else
      derived).
  - `hint` is everything else: a hint, a sentence starter, the plain ladder
    line "Let's try a smaller one like it first…", a worked example with a
    false equation, or any example the server cannot check. That includes
    word problems with no single expression and non-math subjects.
  - The server computes the kind on every read from the served text. It is
    never stored and never taken from model output. A stored or
    model-supplied `scaffolding_kind` is discarded.
- The reply's `scaffoldingKind` is always present on a non-safety homework
  reply. It is `null` unless `rung === "scaffold"`; at the scaffold rung it
  follows the same rule over the served `response`. A fixed fallback line
  after a policy denial is `hint`. Safety-route replies carry neither `rung`
  nor `scaffoldingKind`.

**Render.**

- Use "Try a similar one" / "Here's one like it" only when the kind is
  `parallel_example`, on the ladder card and on a chat reply's step label.
  For `hint`, label the step as a hint (open decision H9, default built).
- Put the label in the step's header, not in a sentence glued in front of
  the text. The text may already open with "Here's one like it:" (the
  server's own ladder line) or with the model's own "Here's a similar one".
- Never render the kind name.

Closed enum: `SCAFFOLDING_KINDS` (2).

**[deviation]** FX09's test "parallel-problem label always present at
scaffold" holds per kind. The label is on every `parallel_example` and never
on a `hint`.

**[deviation]** The kind is computed by tutor-svc on read, not stamped by
ai-svc's adapter. That covers rows stored before this change and needs no
Python twin. ai-svc's upload-time check stays as it is.

## 23. The withheld-answer card — one signal, and what a responsible-AI denial returns (FX09 item 2) — new in FX-backend

**Status: lands with package TU.** Today an ai-svc-side responsible-AI
denial reaches the client as `outcome: "pass"`, `policyOutcome: "pass"`.
Build against `FIXTURE_HOMEWORK_HELP_REPLY_POLICY_DENIED` (inside banner
10–11) and switch over when TU lands. **§10's render rules become this
section's then.**

**Routes.** `POST /api/tutors/homework/session/:sessionId/message`
(`routes/homework.ts`) and `POST /api/tutor/session/:sessionId/message`
(`routes/chat.ts`). Who may call, the request and the BFF entries are the
same as §10. Contract test:
`services/tutor-svc/tests/ix03-contract-answer-withholding.test.ts`.

**What `answerWithholding.outcome` means to a client.** It is the one fold of
everything that kept the model's draft from the child:

| What happened this turn | `outcome` | `integrityGated` | `policyOutcome` | `response` |
|---|---|---|---|---|
| The draft was served as written | `pass` | — | `pass` / `unavailable` / `not_applicable` | the model's text |
| ai-svc regenerated once and the retry passed | `rewrite` | — | as above | the regenerated text |
| answer-withholding/1 replaced the draft (in ai-svc or tutor-svc) | `block` | `true` when tutor-svc replaced it | as above | the ladder step |
| The responsible-AI policy denied the draft, in ai-svc's evaluator **or** tutor-svc's | **`block`** (new) | **`true`** (new for ai-svc's denial) | **`deny`** (new: also when only ai-svc denied) | a fixed fallback line |

On a denial, `policyEnforcedBy` is `"responsible-ai-svc"` and `model` is
`"deterministic"`. Tutor chat returns the same keys as
`FIXTURE_TUTOR_CHAT_REPLY`: `{response: <safe line>, model: "deterministic",
messageCount, answerWithholding: {outcome: "block", version}}`. Its stored
turn also gains `integrityGated` and `policyEnforcedBy` (server-side only).

Invariants (pinned by the contract test):

- `integrityGated === true` ⇒ `outcome === "block"`.
- `policyOutcome === "deny"` ⇒ `outcome === "block"`.
- A denied reply is a **200**.

```json
// FIXTURE_HOMEWORK_HELP_REPLY_POLICY_DENIED — homework message 200 after a responsible-AI denial
{ "response": "Hmm, let me think about that a different way. Let's keep working on this step together — what part should we look at first?",
  "model": "deterministic", "messageCount": 2, "integrityGated": true,
  "policyOutcome": "deny", "policyEnforcedBy": "responsible-ai-svc",
  "answerWithholding": { "outcome": "block", "version": "answer-withholding/1" },
  "rung": "reread", "scaffoldingKind": null }
```

**Typed errors.** Unchanged (§10 and the table in §22). A denial is never an
error. A 503 means no self-hosted model served: show the retry notice, not
the card.

**Render rules (these replace §10's list when TU lands).**

- Show the card ("Let's figure it out together. Here's a first step.")
  when `answerWithholding.outcome` is `rewrite` or `block`. One card per
  reply.
- The card says only that line. It never says "I won't give you the
  answer". `outcome` reports what happened to the draft, not that the child
  asked.
- Never render `integrityGated`, `policyOutcome`, `policyEnforcedBy` or
  `model` to the child. The old notes "I swapped in a safer reply…" and "The
  usual safety check was unavailable…" retire, so the child never sees two
  notes.
- Transitional rule, until TU lands on Devin's base: show the card when
  `outcome ∈ {rewrite, block}`, or `integrityGated === true`, or
  `policyOutcome === "deny"`. After the fix this is the same set, so the
  rule can stay.
- Safety-route replies carry no `answerWithholding`, so they get no card.

**[deviation]** §10 called the outcome "answer-withholding/1's". The client
outcome is now the fold above.

- ai-svc's internal snake_case receipt stays the validator's own account.
- `aivo_answer_withholding_total` is unchanged; responsible-ai-svc audits a
  denial as `RESPONSIBLE_AI_BLOCKED`.
- ai-svc's `/tutor/chat` already folded a denial into `block`. Homework now
  matches it.

**[deviation]** Lesson chat (`POST /api/brain/:learnerId/turn`, the
ChatDrawer and LessonChat) has no `answerWithholding`. The card cannot
appear on lesson screens yet (open decision H11, default built: FX09 ships
for homework only now).

## 24. Where "Asked for the answer {n} times; got guidance instead" may be shown (FX09 item 4) — amends §13, new in FX-backend

**Status: lands with package TU** for the counting rule below (a
policy-denied reply counts as guidance). The route and its shape are §13's,
real now and unchanged, and the placement rules apply now.

No new route and no shape change. This is §13's
`GET /api/tutors/learners/:learnerId/answer-requests?days=&sessionId=`
(BFF tutor `GET /api/tutors/learners/:param/answer-requests`; the proxy
forwards the query string). Switch on: `error`.

**Who may call (as built).**

- A Bearer JWT is required.
- LEARNER: 403 `{error: "adult_view_only"}`. The learner app never calls
  this route.
- Allowed: a guardian, or a teacher relationship from `resolveLearnerAccess`
  (same tenant; ACCEPTED, effective, unexpired grants). Also allowed: a
  TEACHER who leads or actively co-teaches a class with a live enrollment
  (`removedAt` null; co-teacher `active`).
- Everyone else gets 404 `{error: "Learner not found"}`: other adults,
  caregivers, therapists, admins, service callers and other tenants.

**Request.**

- `days`: integer 1..30, default 7, else 400 `{error: "invalid_days"}`.
- `sessionId`: optional UUID. It must be one of this learner's homework-help
  or tutor-chat sessions, else 404 `{error: "Session not found"}`. That
  includes every lesson-session id.

**Response.** As §13 (`FIXTURE_ANSWER_REQUEST_COUNTS`,
`FIXTURE_ANSWER_REQUEST_COUNTS_SESSION`).

**What n counts.** `totals.guidanceServed`: child asks whose very next turn
the server verified as guidance (§13). After §23's change, a reply that a
responsible-AI denial replaced is stored as `block` and counts as guidance
and as withheld. Tutor-chat turns stored before that change are treated
differently: they count toward `guidanceServed` only when the stored text
re-checks as a pass against a key, and they never count toward
`repliesWithheld`.

**What it covers.** Homework help (`homework_chat`) and tutor chat
(`tutor_chat`) only. Lesson sessions are **not** counted, because lesson
chat stores no transcript and answer-withholding/1 does not check it.

**Placement (the copy must not claim a scope the server did not count).**

- Parent session review
  (`/parent/learners/:learnerId/sessions/:sessionId`, a lesson session):
  never a per-session number. If shown at all, use the `?days=7` roll-up
  with its window: "This week in homework help: asked for the answer {n}
  times; got guidance instead." (Open decision H10, default built: the
  parent learner page or this-week view, never per lesson session.)
- Teacher student view (`/teacher/students/:learnerId/…`): the `?days=7` (or
  `?days=30`) roll-up, with its window.
- `sessions[]` rows may be listed with their `startedAt` and `surface`. No
  adult page opens them.
- Render only when n ≥ 1. A 404 renders nothing, never an error card. Never
  show text from a session; the body has none.

## 25. Learner create with a ZIP or a country (FX10 item 1) — new in FX-backend

**Status: lands with package FX10-ID** (identity-svc and the apps/web
first-party route). Today the create passes `zipCode`/`country` through
without the validation below and returns no `zipResolution`. Build against
banner 25–28 and switch over when FX10-ID lands.

`POST /api/parent/learners`: apps/web first-party route,
`apps/web/src/app/api/parent/learners/route.ts`. Web and mobile both use it;
mobile reaches it through `API_BASE`. It provisions the canonical learner through
identity `POST /api/users/learners` (`services/identity-svc/src/routes/users.ts`;
that route is also BFF-listed for admin provisioning). First-party, so no
BFF entry. Switch on: `error.code` (web envelope) / `error` (identity).

- **Auth.** `brain:write` permission (signed-in PARENT/guardian). The learner is
  created under the caller and in the caller's tenant. identity enforces seat limits.
- **Body.**

```ts
// FIXTURE_PARENT_LEARNER_CREATE_US_REQUEST / FIXTURE_PARENT_LEARNER_CREATE_OUTSIDE_US_REQUEST — ParentLearnerCreateRequest
{
  firstName: string,               // 1..255 after trim, else 400 INVALID_NAME (unchanged)
  lastName?: string,
  grade?: "preK" | "k2" | "g35" | "g68" | "g912",   // PARENT_LEARNER_GRADE_BANDS; mapped to "PreK"/"Grade 1"/"Grade 4"/"Grade 7"/"Grade 10"
  iep?: string,                    // unchanged; unused
  zipCode?: string,                // US: 5 digits or ZIP+4; stored as the 5 digits
  country?: string,                // 2-8 letters (ISO 3166-1 alpha-2 expected); the skip path sends it and NO zipCode
  region?: string,                 // ≤100 chars of [A-Za-z0-9 .'-]
}
```

- **Rules.**
  - The country is the upper-cased `country`, or "US" when only a `zipCode` is sent.
  - For US, a `zipCode` must normalize to 5 digits (`normalizeZip`, the same rule resolve and the affiliation PATCH use).
  - Outside the US a postal code is stored trimmed, as typed, at most 20 characters, and **is never sent through the US district resolver**.
  - Nothing is created when validation fails: it runs before any insert.
- **200.**

```ts
// FIXTURE_PARENT_LEARNER_CREATED_SPLIT_ZIP — ParentLearnerCreatedPayload (frozen subset of the Learner DTO)
{
  id: "11111111-1111-4111-8111-111111111111",
  zipResolution: ZipResolutionPayload | null,   // §26's shape; null when no US ZIP was sent (FIXTURE_PARENT_LEARNER_CREATED_OUTSIDE_US)
}
```

- **Typed errors (web envelope `{status:"error", error:{code, message, ref}}`).**
  - 400 `INVALID_POSTAL_CODE`: a US ZIP that is not 5 digits, or a non-US postal code over 20 characters. `FIXTURE_LEARNER_CREATE_INVALID_POSTAL_CODE`.
  - 400 `INVALID_COUNTRY`: country not 2-8 letters. `FIXTURE_LEARNER_CREATE_INVALID_COUNTRY`.
  - 400 `INVALID_NAME`, 409 `LEARNER_LIMIT` and 503 `IDENTITY_UNAVAILABLE` are unchanged.
- **identity's own typed errors** (reachable through the BFF too):
  - 400 `{error:"invalid_postal_code", reason:"us_zip_5_digits" | "too_long"}` (`FIXTURE_IDENTITY_INVALID_POSTAL_CODE`);
  - 400 `{error:"invalid_country", reason:"letters_2_to_8"}` (`FIXTURE_IDENTITY_INVALID_COUNTRY`);
  - 400 `{error:"invalid_region", reason:"region_chars"}`.

  The web route validates first with the same rules, and it maps any of these identity
  400s to its own codes instead of a 503.
- **Semantics the copy depends on.**
  - A single-district ZIP stores that district's LEAID, **unconfirmed**. A split ZIP
    stores no district. The family picks one (§26). Outside the US no
    district is ever stored.
  - `zipResolution.action` is the only signal for what to ask next. Never read
    `requiresConfirmation`.
  - **[deviation]** The server does not *require* a ZIP or a country: a body with
    neither still creates the learner (country column default 'US'). This keeps mobile
    builds without the FX10 field working. FX10 clients always send one (open
    decision H15, default built: not enforced server-side).
  - **[deviation]** `schoolingMode` is accepted and ignored. The parent assessment's
    education-context step is the single capture of the schooling mode.
  - **[deviation]** In the web-local topology (identity-svc not configured, dev only)
    ZIP and country are validated and then dropped. `aivo_web.learners` has no column
    for them.

## 26. ZIP → district: resolve, pick, confirm (FX10 item 2) — new in FX-backend

**Status: lands with package FX10-ID.** The three routes exist and are
BFF-listed today. The resolve reply carries only a partial `zipResolution`
(`{status, resolvedVia, zcta}`) and the PATCH and create carry none; the full
shape below, its `action`, and the PATCH's two new 400s land with FX10-ID.
Build against banner 25–28 and switch over when FX10-ID lands. Switch on:
`error` (plus `reason`).

Three identity-svc routes (`services/identity-svc/src/routes/affiliation.ts`), all
BFF-listed already. One shape, `ZipResolutionPayload`, now rides on the resolve reply,
the affiliation PATCH reply and the learner-create reply (§25).

```ts
// ZipResolutionPayload (closed enums: ZIP_RESOLUTION_STATUSES, ZIP_RESOLVED_VIA, ZIP_CROSSWALK_TYPES, ZIP_RESOLUTION_ACTIONS)
{
  postalCode: "77036",                       // the normalized 5-digit ZIP
  status: "single_candidate" | "multiple_candidates" | "no_match",
  resolvedVia: "zcta" | "zip_zcta_crosswalk" | null,   // null only with no_match
  zcta: string | null,                       // the ZCTA looked up; ≠ postalCode only via the crosswalk
  zipType: "po_box" | "unique" | "non_zcta" | null,     // crosswalk rows only; null for an ordinary ZIP
  action: "none" | "pick_district" | "confirm_district" | "no_district_found",
  candidates: Array<{ districtId: string /* NCES LEAID */, districtName: string, state: string, weight: number }>,
}
```

**`action`** is computed by the server, so web and mobile ask the same question:
- `multiple_candidates` → `pick_district`. Show every candidate by name, in the server's order.
- `single_candidate` with `zip_zcta_crosswalk` → `confirm_district`. "Is {districtName} your school district?" When `zipType` is `po_box`, say it is a PO box ZIP.
- `single_candidate` with `zcta` → `none`. Ask nothing; create already stored it.
- `no_match` → `no_district_found`. Say no district was matched and make no standards claim.

`invalid_zip` never appears on the wire: it is a 400.

### `POST /api/curriculum/affiliations/resolve` — public, rate-limited

- **Body:**
  - `country`, required, 2-8 letters;
  - `postalCode`, at most 20 characters;
  - `city`, at most 100 characters;
  - `region`, at most 100 characters;
  - `schoolName`, at most 255 characters;
  - `gradeLevel`, at most 20 characters. **[deviation]** It is accepted and unused; do not send it.
- **Rate limit:** 60 lookups per hour and 300 per day per IP hash, else 429 `{error:"Too many lookups. Try again later."}` with `Retry-After`.
- **Typed 400s:** `{error:"invalid_country"}`, `{error:"invalid_region"}`, `{error:"postal_code_or_city_required"}`, `{error:"invalid_postal_code"}` (US).
- **200:** `FIXTURE_AFFILIATION_RESOLVE_SPLIT_ZIP` (77036), `…_SINGLE` (77002), `…_PO_BOX` (77001) and `…_NO_MATCH` (00000).
  - `zipResolution` is present iff `country` is US and `postalCode` is set.
  - The top-level `candidates[]` (with `confidence`) is unchanged for older clients.
  - **`confidence` and `weight` are a land-area overlap share used only for ordering. Never show them as a percentage or a likelihood.**
- **[deviation]** `requiresConfirmation` stays `true` always. It is the invariant that only a parent confirms, not a UI signal.
- **[deviation]** `frameworkFallback` names the jurisdiction's *label* (for example "Texas Essential Knowledge and Skills"), not what lessons follow. Never render it as "Following …"; §27 is the truth.

### `PATCH /api/users/learners/:learnerId/affiliation` — save the pick

- **Auth.** PARENT whose `learners.parent_id` is the caller, in the learner's tenant.
  Admin roles (DISTRICT_ADMIN, SCHOOL_ADMIN, SPED_LEAD, NONPROFIT_ADMIN, FOUNDATION_ADMIN,
  same tenant; PLATFORM_ADMIN any tenant) may also call it. Otherwise 403 `{error:"Not authorized"}`,
  and 404 `{error:"Learner not found"}`. (A second guardian gets 403; this predates FX10.)
- **Onboarding body** (`FIXTURE_AFFILIATION_ZIP_PICK_REQUEST`):

```ts
{
  schoolingMode: string,      // the learner's STORED mode (GET the affiliation first) or "unknown" when it is null — never a guessed "in_school"
  postalCode: "77036",        // REQUIRED with a district pick in home/unknown modes
  districtId: "4807830",      // one of zipResolution.candidates[].districtId
  confirmed: true,            // the parent's act; records parentConfirmedAt + affiliationConfirmedBy
}
// do NOT send gradeLevel (create stored it); if sent it must parse as a grade ("K", "4", "Grade 4"), else 400
```

- **What is saved.**
  - `zip_code` is the 5-digit ZIP.
  - In homeschool, not_in_school or unknown mode, `district_id` = the picked LEAID and `district_name` = the
    NCES name. The body's `districtName` is ignored in these modes. When there is no pick
    and the ZIP has one candidate, that candidate is saved. When there is no pick on a split ZIP, any district
    outside the ZIP is cleared.
  - In in_school/hybrid modes an explicit `districtId` is stored as its canonical LEAID
    (no ZIP check, because a child may attend outside the home ZIP). A single-candidate ZIP fills the district only when nothing binds it yet.
  - The ZIP evidence (`affiliation_evidence.zipResolution`) is **server-owned**. A client
    `evidence.zipResolution` is discarded. A later PATCH without `postalCode` keeps the
    stored ZIP evidence when the district does not change.
- **200** (`FIXTURE_AFFILIATION_ZIP_PICK_SAVED`, frozen subset): `{learnerId, affiliation:
  {schoolingMode, districtId, districtName, zipCode, affiliationStatus}, confirmed,
  parentConfirmedAt, zipResolution?}`. `zipResolution` is present iff `postalCode` was sent.
  A replay adds `idempotent: true`.
- **Typed errors** (all `{error, reason?}`; nothing is written):
  - 400 `{error:"district_not_in_postal_code", candidates:[…]}`: the home or unknown-mode pick is not one of the ZIP's districts. Re-render the picker from `candidates`. `FIXTURE_AFFILIATION_DISTRICT_NOT_IN_ZIP`.
  - 400 `{error:"postal_code_required", reason:"home_mode_district_comes_from_zip"}` **(new)**: a `districtId` in a home or unknown mode without a US `postalCode`. Before FX10 this answered 200 and dropped the pick. `FIXTURE_AFFILIATION_POSTAL_CODE_REQUIRED`.
  - 400 `{error:"invalid_grade_level", reason:"unparseable_grade"}` **(new)**: a `gradeLevel` that `normalizeGradeBand` cannot read, such as `g35`. `FIXTURE_AFFILIATION_INVALID_GRADE_LEVEL`. It lands with, or after, Devin dropping `gradeLevel` from this body.
  - 400 `{error:"invalid_postal_code"}`, `{error:"invalid_schooling_mode"}`, `{error:"invalid_school"}`, 422 `{error:"district_or_external_school_required"}` and 500 `{error:"affiliation_write_failed"}` are unchanged.
- **PO-box "No, that's not it".** In home or unknown modes a single-candidate ZIP's district
  cannot be declined (D-30: the district comes from the ZIP). The honest "No" path asks for the ZIP
  **where the family lives**, since a PO box is a mailing address, and sends nothing.

### `GET /api/users/learners/:learnerId/affiliation` — unchanged

`{learnerId, affiliation:{schoolingMode, districtId, districtName, zipCode, schoolId,
externalSchool, academicYear, gradeLevel, affiliationStatus, …, parentConfirmedAt,
confirmationSource}, history:[…]}`. Same auth as the PATCH.

**[deviation]** PO-box coverage is data-limited. Only 77001 and 10008 resolve through the
crosswalk until the operator imports the HRSA ZIP→ZCTA crosswalk
(`packages/db/scripts/import-zip-zcta-crosswalk.mjs`). Every other PO-box ZIP answers
`no_district_found`.

## 27. "Following …" on the parent curriculum hub (FX10 item 3) — new in FX-backend

**Status: lands with package FX10-HUB** (family-svc, plus brain-svc's
`build_zip_jurisdiction_block`). Today the hub carries no `following` block.
Build against `FIXTURE_CURRICULUM_FOLLOWING_*` and switch over when
FX10-HUB lands. The BFF entry was already listed.

A new top-level block `following` on `GET /api/family/learners/:learnerId/curriculum`
(family-svc `src/routes/curriculum-hub.ts`; BFF already listed: GET `family
/api/family/learners/:param/curriculum`). It is computed by `buildFollowing`
(`src/lib/curriculum-following.ts`) from the same per-subject brain resolutions the hub's rows use.
Nothing else in the hub body changes. Switch on: `code` (the hub's
learner-read denial).

- **Auth.** The PARENT who owns the learner, or a CAREGIVER whose grant carries a hub action
  (read-only; `readOnly: true`). Every other caller (the child, the child's teacher,
  unrelated adults) gets the uniform learner-read denial. The block is adult-only. It
  never carries a delivery level, functioning level or grade gap; `gradeLevel` is the enrolled grade the parent gave.
- **Contract test:** `services/family-svc/test/fx10-contract-following.test.ts`.

```ts
// CurriculumFollowingPayload — FIXTURE_CURRICULUM_FOLLOWING_{CCSS, CCSS_PROXY, STATE_STANDARDS, TEACHER_PLAN, TEACHER_ALIGNMENT_OFF, HOMESCHOOL, SPLIT_ZIP}
{
  schoolingMode: "in_school" | "homeschool" | "hybrid" | "not_in_school" | null,
  gradeLevel: "K" | "1" … "12" | null,       // the enrolled grade the resolver used (never a delivery level)
  standards: null | {                        // non-null only when the ZIP tier WON for ≥1 subject
    provenance: "state_standards" | "ccss" | "ccss_proxy" | "mixed",
    state: "TX",
    stateName: "Texas" | null,
    taughtStandardsName: string | null,      // what is TAUGHT: the state's own name (state_standards / ccss) or "Common Core State Standards" (ccss_proxy)
    stateStandardsName: string | null,       // the state's OWN standards' name (e.g. "Texas Essential Knowledge and Skills"), for the proxy notice
    ccssRelationship: "adopted" | "never_adopted" | "withdrawn" | "unverified" | "mixed" | null,
    districtName: string | null,             // null for homeschool always; for not_in_school / unknown unless districtPublicCurriculum
    districtLeaid: string | null,
    districtPublicCurriculum: boolean,       // a district's published order (jurisdiction_public) refines the state order
    adultNotice: string | null,              // curriculum-svc's own sentence when every subject shares one; adults only
    subjects: Array<{ subject: string, provenance: string }>,  // provenance matches SUBJECT_STANDARDS_PROVENANCE_RE: /^(state_standards|ccss|ccss_proxy_for_[a-z]{2})$/
  },
  classPlans: Array<{ teacherDisplayName: string | null, subjects: string[] }>,  // a CLASSROOM TEACHER's plan that steers now
  districtCurriculum: null | { districtName: string | null, subjects: string[] },  // a published school/district assignment won
  familyPlan: null | { subjects: string[] },  // the family's own published homeschool plan won
  notFollowing: Array<{ subject: string, reason:
    "teacher_alignment_off" | "district_selection_required" | "zip_not_mapped" | "no_zip" |
    "zip_lookup_unavailable" | "framework_label" | "grade_level_fallback" | "resolver_unavailable" }>,   // FOLLOWING_GAP_REASONS
  zip: { status: "resolved" | "selection_required" | "not_mapped" | "no_zip" | "unavailable" | "not_consulted" },   // FOLLOWING_ZIP_STATUSES
}
```

**Per-subject rule** (the server decides; every hub subject lands in exactly one place):

| Brain's resolution for the subject | Lands in |
|---|---|
| `curriculumSourceTier` teacher_plan, source authority `classroom_teacher` (published version or legacy weekly focus), effective teacherAlignment `on` | `classPlans` (grouped by teacher) |
| same, teacherAlignment `off`, or the setting is unreadable (fail closed) | `notFollowing: teacher_alignment_off` |
| teacher_plan, authority `parent_homeschool` | `familyPlan` |
| tier school / district | `districtCurriculum` |
| tier zip_jurisdiction, `zipJurisdiction.status` resolved | `standards.subjects` |
| homeschool_framework / jurisdiction_label / grade_fallback | `notFollowing` with the ZIP's reason (`district_selection_required`, `zip_not_mapped`, `no_zip`, `zip_lookup_unavailable`), else `framework_label` / `grade_level_fallback` |
| brain unreachable | `notFollowing: resolver_unavailable` |

The effective teacherAlignment is read in the same order as learning-svc's
(§17): learner, then tenant `teacherAlignmentDefault`, then platform `on`,
failing closed to `off`.

- **`teacherDisplayName`** (C6, the same rule as §17): the teacher's
  `users.name` trimmed, 1–80 characters, containing no `@`, where the user is
  not deactivated and is in the learner's tenant; else null. It is never
  `curriculum_sources.authority_name`, and never an email. The teacher holds
  an accepted relationship (brain admits only accepted teachers'
  LEARNER/CLASSROOM plans). With null, say "your child's teacher's class
  plan". This line names the author of the plan that steers; §17's card
  names the class's lead teacher. Both are true.
- **Copy the fields support** (Devin's strings; the server makes exactly these claims):
  - `standards.provenance` state_standards: "Following: {taughtStandardsName} for {districtName}". Drop "for {districtName}" when it is null.
  - ccss: "Following: {taughtStandardsName ?? 'Common Core State Standards'} for {districtName}".
  - ccss_proxy: "Following: Common Core State Standards for {districtName}". Then plainly: "{stateName}'s own standards ({stateStandardsName}) aren't loaded yet, so lessons use the Common Core as a stand-in. Topics and their order may differ from {stateName}'s." For `unverified`, use "We haven't confirmed whether {stateName}'s current standards are the Common Core" instead. **Never** say "closely matching" or "coming soon"; the server says neither (open decision H14, default built).
  - mixed: name each subject's provenance from `standards.subjects`.
  - `classPlans` non-empty: append "and {teacherDisplayName}'s class plan" (plural for more than one teacher). Only from `classPlans`, never from hub rows.
  - homeschool (`schoolingMode` homeschool): "Following {stateName}'s standards for grade {gradeLevel}" **only when `standards.provenance` is `state_standards` or `ccss`**. For `ccss_proxy`: "Following Common Core standards for grade {gradeLevel}" plus the proxy sentence. There is no framework picker.
  - `standards` null and nothing else: no "Following" line. Show the `notFollowing` reason, for example "Choose your school district" for `district_selection_required`, or "Add your ZIP code" for `no_zip`.
- **Break days.** `following` describes the sources that govern. On a break day a class plan
  stays in `classPlans` while its live assignment governs (the hub's BX08 rule). Today's
  lesson copy is FX08's (§20), not this block's.
- **[deviation]** The ZIP tier is consulted only when no teacher, school or district plan won,
  so a subject steered by a class plan never contributes `standards`. "Following
  {standards} … and {Teacher}'s class plan" therefore needs at least one subject on each side.

## 28. ZIP vs roster in the district console (FX10 item 4) — new in FX-backend

**Status: lands with package FX10-ID.** The route does not exist yet. Build
against `FIXTURE_DISTRICT_RESOLUTION_SUMMARY*` and switch over when FX10-ID
lands. The BFF entry is real now.

`GET /api/district/curriculum/resolution-summary?windowDays=30` (identity-svc
`src/routes/district-curriculum.ts`; BFF, new: GET `identity
/api/district/curriculum/resolution-summary`). Switch on: `error` (plus
`reason`).

- **Auth.**
  - Callers: DISTRICT_ADMIN, NONPROFIT_ADMIN or FOUNDATION_ADMIN of the tenant, through the `/api/district/*` gate, plus `DistrictRead` under delegated RBAC v2.
  - Tenant: always the token's own; `?tenantId` is never read. PLATFORM_ADMIN gets in only by impersonation.
  - Denials: 401 `{error:"Missing authorization"|"Invalid token"}`, 403 `{error:"District admin access required"}`, 403 `{error:"Forbidden"}`.
  - Audit: every read is recorded (`admin_audit_log` action `district_curriculum_resolution_view`, counts only).
- **Query.** `windowDays` is an integer 1..90, default 30, else 400 `{error:"invalid_window_days", reason:"integer_1_to_90"}` (`FIXTURE_DISTRICT_RESOLUTION_INVALID_WINDOW`).
- **Scope.** The caller's tenant only (`scope:"tenant"`; open decision H12, default built: tenant scope only). Aggregates only; no learner id,
  name or ZIP leaves the route.

```ts
// FIXTURE_DISTRICT_RESOLUTION_SUMMARY (bound) / FIXTURE_DISTRICT_RESOLUTION_SUMMARY_UNBOUND — DistrictResolutionSummaryPayload
{
  tenantId: string,
  asOf: string,                    // ISO instant
  windowDays: number,
  scope: "tenant",
  districtLeaid: string | null,    // tenants.settings.ncesLeaid canonicalized; null = not recorded yet
  totals: { learners: number, byRoster: number, byZip: number, other: number },   // learners = Σ of the three
  byRoster: ResolutionGroup,
  byZip: ResolutionGroup & { districts: Array<{ districtId: string, districtName: string | null, learners: number, thisDistrict: boolean | null }> },
  other: ResolutionGroup,
}
// ResolutionGroup
{ learners: number, noRecentLesson: number,
  curricula: Array<{ subject: "math" | "reading" | "science" | "social_studies" | "other",      // RESOLUTION_SUBJECTS
                     kind: "district_curriculum" | "class_plan" | "family_plan" | "district_public_curriculum" |
                           "state_standards" | "ccss" | "ccss_proxy" | "framework_label" | "grade_level_fallback",   // RESOLVED_CURRICULUM_KINDS
                     state: string | null,        // the ZIP tier's state, else null
                     versionId: string | null,    // district_curriculum / district_public_curriculum only, and only this tenant's versions
                     title: string | null,
                     learners: number }> }
```

**Semantics.**
- **byRoster.** The learner's user was provisioned by `sis`, `csv` or `lms`, or the learner holds an
  active roster enrollment link.
- **byZip.** Not roster, and the learner's current `district_id` came from the ZIP. Either
  the stored ZIP evidence says `districtIdSource` is `zip_single_candidate` or `family_pick` for that same
  district, or (learners created before FX10 and never re-affiliated) `curriculum_source` is
  `nces_zip_district`.
- **other.** Everything else: no district, an explicit school-bound pick, an admin
  provisioning without a roster.
- **`curricula`.** What each learner's **most recent lesson in that subject within the
  window** actually followed, read from the stored lesson provenance. `noRecentLesson`
  counts learners with no lesson in the window. A learner counts once per subject.
- **`thisDistrict`.** null while `districtLeaid` is null. Say "Ask AIVO support to record
  your district's NCES id". Never guess.
- Copy says "learners in your AIVO account". It never says "families in your area".

**[deviation]** Learners created before FX10 whose affiliation was later changed without
a ZIP land in `other`. Their ZIP evidence was overwritten before evidence carry-forward
existed.

**[deviation]** Roster learners carry no schooling mode today. Brain resolves them on the
home chain, so their `curricula` show `framework_label` / `grade_level_fallback` /
`ccss_proxy`, not `district_curriculum`. The summary reports this truthfully (open
decision H13).

## 29. District LMS setup — registration, connection status, student-data basis (FX11 item 1) — new in FX-backend

**Status: lands with package INT** (integration-svc; the tenant-svc suite
is part of INT). Real now and unchanged: the routes of §29.1, §29.2 and
§29.7, and the existing `GET|POST /api/lti/platforms` and
`PUT|DELETE /api/lti/platforms/:id` without this section's changes. BFF
entries real now: `integrations` GET `/api/lti/tool-configuration`, POST
`/api/lti/dynamic-registration/tokens` and GET `/api/lti/platforms`, and the
new `tenant` key (§29.7). The browser cannot reach POST `/api/lti/platforms`
or PUT|DELETE `/api/lti/platforms/:param` yet; the BFF answers 404. Today
those handlers admit SCHOOL_ADMIN, and POST and PUT write no audit event.
INT adds these three BFF entries in the same change as the SCHOOL_ADMIN
refusal and the audits. Landing with INT: the `status` block (§29.3), the
manual-form validation, the SCHOOL_ADMIN write refusal and the three write
BFF entries (§29.4–§29.6), the audits on POST and PUT, `health.lms` (§29.8),
and the ingress rule that makes the tool URLs resolve. Build against banner
29.

Owning service: integration-svc (`src/routes/lti-dynamic-registration.ts`,
`src/routes/lti.ts`, new `src/lti/platform-validation.ts`,
`src/lti/platform-status.ts`, `src/passback/status.ts`; the classroom-sync
`health` route). The basis is owned by tenant-svc
(`src/routes/lms-consent.ts`).
- BFF: `integrations` and the new `tenant` key (see Mechanics).
- Contract tests:
  - `services/integration-svc/src/__tests__/fx11-contract-lms-setup.db.test.ts` (DB);
  - `services/tenant-svc/src/__tests__/fx11-contract-consent-db.test.ts` (DB;
    tenant-svc's own lane, not the DB manifest, C10).
- Switch on: `error`, plus `field` / `reason` for a 400.

Every body in this section carries counts, URLs and ids of registrations
only. It never carries a learner id, a name, an email or a score; the
suites check the serialized bodies.

### 29.1 `GET /api/lti/tool-configuration` — what the manual form shows (unchanged)

- **Auth:** an identity JWT with DISTRICT_ADMIN, SCHOOL_ADMIN or
  PLATFORM_ADMIN.
  - No token: 401 from the service auth hook (`{error: "Authentication required"}`).
  - Any other role: 403 `{error: "Admin access required"}`.
- **Response 200** (`FIXTURE_LTI_TOOL_CONFIGURATION`):
  ```json
  {
    "toolName": "AIVO Learning",
    "loginUrl": "https://app.aivolearning.com/api/lti/login",
    "launchUrl": "https://app.aivolearning.com/api/lti/launch",
    "redirectUris": ["https://app.aivolearning.com/api/lti/launch"],
    "jwksUrl": "https://app.aivolearning.com/api/lti/jwks",
    "deepLinkUrl": "https://app.aivolearning.com/lti/deep-link",
    "targetLinkUri": "https://app.aivolearning.com/lti/launch",
    "scopes": [
      "https://purl.imsglobal.org/spec/lti-ags/scope/lineitem",
      "https://purl.imsglobal.org/spec/lti-ags/scope/score",
      "https://purl.imsglobal.org/spec/lti-ags/scope/result.readonly",
      "https://purl.imsglobal.org/spec/lti-nrps/scope/contextmembership.readonly"
    ],
    "dynamicRegistration": { "tokenEndpoint": "/api/lti/dynamic-registration/tokens" }
  }
  ```
- **Semantics:**
  - Render every URL read-only with a copy button. The labels are "Login
    (OIDC initiation) URL", "Redirect URI", "Public keyset (JWKS) URL",
    "Target link URI" and "Deep linking URL".
  - The four `/api/lti/*` addresses resolve only once INT's ingress rule
    (`infra/k8s/overlays/hetzner/web-ingress.yaml`) is live. They are server
    truth, not decoration.
  - Never edit them client-side.

### 29.2 `POST /api/lti/dynamic-registration/tokens` — Dynamic Registration (unchanged)

- **Auth:** DISTRICT_ADMIN or PLATFORM_ADMIN. The tenant comes from the
  JWT. A SCHOOL_ADMIN gets 403.
- **Body:** `{label?: string}`, at most 200 characters.
  - We recommend putting the LMS name in it ("Canvas"), so the new row is
    recognizable.
  - 400 `{error: "invalid_request", field: "label"}`.
  - 400 `{error: "Token is missing a tenant"}`.
- **Response 201** (`FIXTURE_LTI_DYNREG_TOKEN`):
  `{registrationUrl: "https://app.aivolearning.com/api/lti/register?aivo_registration=<jwt>", expiresAt: "2026-11-02T15:00:00.000Z"}`.
- **Semantics:**
  - The URL is single-use, bound to the tenant and valid for 7 days. The
    district admin pastes it into the LMS's "register by URL" field.
  - The LMS shows AIVO's success or failure page inside its own dialog,
    with a machine code only: `registration_token_invalid`,
    `registration_token_used`, `openid_configuration_invalid`,
    `platform_registration_failed` or `platform_owned_by_another_tenant`.
  - **[deviation]** There is no token-state read. While the dialog is open,
    the screen polls §29.3 every 5 s for up to 10 minutes. It shows "Waiting
    for your LMS to finish…" until a platform with the same `label` and a
    later `createdAt` appears. After that it stops and says "If your LMS
    showed an error, start again."
- Which LMSs support DR is static frontend copy. The server is
  LMS-agnostic.

### 29.3 `GET /api/lti/platforms` — registrations with their status (changed: additive `status`)

- **Auth:** DISTRICT_ADMIN, SCHOOL_ADMIN or PLATFORM_ADMIN. Tenant from the
  JWT; 401 and 403 as in §29.1.
- Answers 503 `{error: "LTI registry not available (no database)"}` when no
  database is wired.
- **Response 200** (`FIXTURE_LTI_PLATFORMS`, abridged):
  ```json
  {
    "platforms": [{
      "id": "f1100000-0000-4000-8000-000000000101",
      "tenantId": "f1100000-0000-4000-8000-000000000001",
      "issuer": "https://canvas.instructure.com",
      "clientId": "10000000000123",
      "jwksUrl": "https://sso.canvaslms.com/api/lti/security/jwks",
      "authTokenUrl": "https://sso.canvaslms.com/login/oauth2/token",
      "authLoginUrl": "https://sso.canvaslms.com/api/lti/authorize_redirect",
      "label": "Canvas",
      "agsEndpoints": ["https://district.instructure.com"],
      "createdAt": "2026-10-20T14:00:00.000Z",
      "deployments": [{ "id": "f1100000-0000-4000-8000-000000000201", "deploymentId": "1:abc123", "label": null }],
      "status": {
        "state": "connected",
        "checks": { "ltiEnabled": true, "signingKeyConfigured": true, "studentDataConsent": true },
        "lastLaunchAt": "2026-10-26T13:58:00.000Z",
        "linked": { "teachers": 4, "learners": 87, "courses": 6 },
        "assignments": { "active": 12, "pendingLink": 1 },
        "passback": {
          "counts": { "posted": 140, "pending": 3, "retrying": 2, "failed": 1, "not_posted": 4 },
          "lastPostedAt": "2026-10-26T14:02:11.000Z",
          "lastError": { "code": "http_503", "at": "2026-10-26T14:05:00.000Z" }
        }
      }
    }],
    "count": 1
  }
  ```
- **`status.state`** is a closed enum `LTI_PLATFORM_STATES`, decided in this
  order:
  1. `lti_disabled`: `AIVO_FEATURE_LTI_13` is off, so no launch works.
  2. `signing_key_missing`: `LTI_PRIVATE_KEY` is not configured, so AIVO
     cannot sign deep-linking responses or AGS assertions.
  3. `awaiting_first_launch`: no launch from this registration yet
     (`lastLaunchAt` null).
  4. `connected`: otherwise.
- The "Connected" copy may be shown only for `connected`.
- **`checks.studentDataConsent`** is false while the district has no live
  basis (§29.7). Banner: "Students can't open AIVO from your LMS until you
  record your district's student-data basis."
- **`lastLaunchAt`:** `max(lti_context_memberships.last_launch_at)` over the
  registration's deployments, so teacher and learner launches both count.
- **`linked`:** `lms_user_links` rows for (tenant, `lti`, issuer), counted by
  `aivo_role` TEACHER and LEARNER; `courses` counts `lms_course_links` rows.
  These links are keyed by issuer, so two registrations with the same
  issuer in one tenant show the same `linked` counts.
- **`assignments`:** this registration's `lms_assignments` with status
  `active` and `pending_link`.
- **`passback`** (`LmsPassbackSummary`, shared with §29.8):
  - The newest ledger row per (assignment, learner), by `occurred_at` then
    `created_at`, over this registration's **active** assignments. Each row
    is counted under the state mapping of §31: `posted | pending |
    retrying | failed | not_posted`.
  - `lastPostedAt` is the newest `posted_at` over the registration's
    assignments.
  - `lastError` is the newest `failed` or `dead` row's `last_error` and
    `updated_at`. It appears only when that time is later than
    `lastPostedAt`, so "errors" means "currently failing". Otherwise it is
    null. The code is a machine code (`LMS_PASSBACK_MACHINE_CODE_RE`).
- `count` is unchanged.

### 29.4 `POST /api/lti/platforms` — the manual form (changed)

- **Auth:** DISTRICT_ADMIN or PLATFORM_ADMIN.
  - **[deviation]** SCHOOL_ADMIN is now 403 `{error: "Admin access required"}`.
    It matches DR minting and FX11's "the district registers once".
- **Body** (`FIXTURE_LTI_PLATFORM_REGISTER_REQUEST`). Every limit is checked
  before any write:

| field | form label | rule |
|---|---|---|
| `issuer` | "Issuer / Platform ID" | required, at most 2048 characters, an https URL |
| `clientId` | "Client ID" | required, 1–255 characters |
| `jwksUrl` | "Public keyset URL" (FX11's "key URL") | required, a platform URL (below) |
| `authLoginUrl` | "Authentication request URL" | required, a platform URL |
| `authTokenUrl` | "Access token URL" | required, a platform URL |
| `label` | "Name" | optional, at most 200 characters |
| `deployments[]` | "Deployment ID" | optional, at most 50; each `deploymentId` 1–255 characters, `label` at most 200 |
| `agsEndpoints[]` | (advanced) | optional, at most 20 https origins |

- **[deviation]** FX11 names four fields. The registration needs two more
  URLs (`authLoginUrl` and `authTokenUrl`). Per-LMS presets are frontend
  copy and stay editable.
- **A platform URL** passes the same `assertPlatformUrl` as Dynamic
  Registration. That means https, no credentials, and a public address under
  the SSRF guard. Off production only, an http or https loopback URL is
  accepted for local stub platforms.
- **Response 201** (`FIXTURE_LTI_PLATFORM_CREATED`):
  `{platformId: "f1100000-0000-4000-8000-000000000101", deploymentIds: ["f1100000-0000-4000-8000-000000000201"]}`.
  Re-registering the same (issuer, clientId) in the same tenant updates the
  row: idempotent, still 201.
- **Typed errors** (`FIXTURE_LTI_PLATFORM_REFUSALS`):
  - 400 `{error: "invalid_request", field, reason, index?}`.
    - `reason` is the closed enum `LTI_PLATFORM_FIELD_REASONS`: `required`,
      `too_long`, `invalid_url` (does not parse), `url_not_allowed` (not
      https, has credentials, or a private address), `too_many`.
    - `index` is given for `deployments` and `agsEndpoints` entries.
  - 403 `{error: "Admin access required"}`.
  - 409 `{error: "platform_already_registered", code: "lti.platform_tenant_conflict"}`:
    another district owns this (issuer, clientId).
  - 503 no database.
- Audited as `lti.platform.registered`. The details carry ids and counts
  only; no URL, label or client id.

### 29.5 `PUT /api/lti/platforms/:id` (changed) and 29.6 `DELETE /api/lti/platforms/:id` (changed)

- **Auth:** DISTRICT_ADMIN or PLATFORM_ADMIN. SCHOOL_ADMIN gets 403.
- **PUT body:** the §29.4 fields except `issuer` and `clientId`, all
  optional. They are immutable, so an issuer or client-id change means a new
  registration. `deployments` replaces the set; `[]` clears it.
  - Same 400 shape as §29.4.
  - 200 returns the `PlatformView` (no `status`).
  - **[deviation]** 404 is now `{error: "platform_not_found"}` (was the
    raw `PlatformNotFoundError` message).
  - Audited as `lti.platform.updated`.
- **DELETE:**
  - 204 on success; 404 `{error: "Platform not found"}`.
  - Audited as `lti.platform.deleted` (unchanged).
  - **Semantics the confirm dialog must say:** deleting cascades to the
    registration's deployments, contexts, resource links, line items **and
    its AIVO assignments with their passback history**
    (`lms_assignments.platform_id ON DELETE CASCADE`). The LMS's gradebook
    columns stay. Show `status.assignments.active` in the dialog (open
    decision H19: whether delete may cascade, or must refuse or archive while
    assignments exist).

### 29.7 tenant-svc `GET|PUT /api/lms/student-data-consent`, `POST /api/lms/student-data-consent/revoke` (unchanged, newly reachable)

- **Auth:** behind tenant-svc's user-auth hook.
  - `GET`: district_admin, school_admin or platform_admin.
  - `PUT` and revoke: **district_admin only**. A platform admin can read the
    basis but never assert it.
  - The tenant comes from the JWT, never from a parameter.
  - No token: 401 `{error: "Authentication required"}` from the hook.
    Wrong role: 403 `{error: "forbidden"}`.
- **PUT body** (`FIXTURE_STUDENT_DATA_CONSENT_PUT_REQUEST`):
  - `basis` is required, from the closed enum `LMS_STUDENT_DATA_CONSENT_BASES`:
    `ferpa_school_official` or `district_collected_parental_consent`.
  - `evidenceRef` is optional, 1–500 characters: a contract number, a board
    minute.
  - `dpaAcceptanceId` is an optional uuid that must be a DPA acceptance of
    this district.
- **Response** for all three (`StudentDataConsentPayload`):
  `{basis, recordedAt, evidenceRef, dpaAcceptanceId, revokedAt, live}`.
  - `live` means a row is present and `revokedAt` is null.
  - Fixtures: `FIXTURE_STUDENT_DATA_CONSENT_LIVE`, `…_NONE` (no row: every
    field null, `live: false`) and `…_REVOKED`.
- **Typed errors** (`FIXTURE_STUDENT_DATA_CONSENT_REFUSALS`):
  - 400 `{error: "invalid_request", field: "basis"|"evidenceRef"|"dpaAcceptanceId"}`.
  - 422 `{error: "dpa_acceptance_not_in_tenant"}`.
  - 404 `{error: "consent_not_found"}`: revoke with no record.
  - 503 `{error: "database_unavailable"}`.
- **Semantics:**
  - Without a live basis, learner launches show the `consent_basis_missing`
    state (§32), and identity-svc links no learner.
  - Revoking stops **future** provisioning only. Existing accounts, links and
    data are not deleted.
  - A PUT after a revoke records the basis again.
  - Revoke is idempotent; the first revocation's time stands.
  - Both writes append an `audit_events` row.
  - The two bases' on-screen wording is a legal statement the district
    makes (open decision H17).

### 29.8 `GET /api/classroom-sync/connections/:connectionId/health` → `lms` (changed: additive)

- **Auth and gating:** unchanged. SCHOOL_ROLES, the connection must be the
  caller's tenant's, and the route stays behind the `classroomSync` tenant
  flag (the `CLASSROOM_SYNC*` flags stay off in the base configmaps).
- **New field `lms`** (`FIXTURE_LMS_CONNECTION_HEALTH_LMS`). It is `null`
  for a connector that is not an LMS (Clever, ClassLink, OneRoster):
  ```json
  "lms": {
    "provider": "google_classroom",
    "gradebookWrite": "scope_missing_reauth",
    "linked": { "teachers": 3, "learners": 61, "courses": 4 },
    "assignments": { "active": 5, "pendingLink": 0 },
    "passback": {
      "counts": { "posted": 52, "pending": 0, "retrying": 0, "failed": 0, "not_posted": 2 },
      "lastPostedAt": "2026-10-25T19:40:00.000Z",
      "lastError": null
    }
  }
  ```
- **`gradebookWrite`** is a closed enum `LMS_GRADEBOOK_WRITE_STATES`:
  - `feature_off`: `classroomSync` and `classroomSyncSubmissions` are not
    both on, so nothing posts.
  - `scope_missing_reauth`: Google Classroom only. The stored grant lacks
    `classroom.coursework.students` (granted before writes were switched
    on). Copy: "Reconnect Google Classroom to let AIVO post grades." Use the
    existing Reconnect control.
  - `enabled`: otherwise.
- `GRADE_WRITEBACK` in `/capabilities` now resolves from the same function,
  so the chip and this field always agree **[deviation from ADR 0044's
  "never implemented"]**.
- **`linked`:**
  - `teachers` and `learners` are the classroom-sync roster mappings on this
    connection that resolve to an AIVO user (`integration_roster_mappings`
    with `externalType` teacher or student and `aivoId` not null).
  - `courses` counts `lms_course_links` rows for (tenant, provider, the
    connection's issuer).
- `assignments` and `passback` follow §29.3, over this connection's
  assignments.
- Google Classroom OAuth itself is unchanged and first-party:
  `POST /api/integrations/[id]/connect`, then
  `GET /api/integrations/oauth/complete`. The connection's status stays
  `GET /api/integrations/connection/:id`.

Closed enums: `LTI_PLATFORM_STATES` (4), `LTI_PLATFORM_FIELD_REASONS` (5),
`LMS_GRADEBOOK_WRITE_STATES` (3), `LMS_STUDENT_DATA_CONSENT_BASES` (2),
`LMS_PASSBACK_STATES` (6; aggregates use the first five), `LMS_PROVIDERS` (4).

## 30. The teacher's activity picker — deep linking with this week's class objective (FX11 item 2) — new in FX-backend

**Status: lands with packages INT (integration-svc) and LS-B (learning-svc's
internal week-objectives read, §30.3).** Today the activities response
carries no `classObjectives`, `gradeBand` filter or `gradingModes`, and
select is not audited. Build against banner 30 and switch over when both
land. No new BFF entry.

Owning service: integration-svc (`src/routes/lti-deep-linking.ts`,
`src/routes/lti.ts`, `src/lti/activity-catalog.ts`, new
`src/lti/class-objective-client.ts`). The class objective is resolved by
learning-svc (new internal `src/routes/internal-class-objectives.ts` over
`src/services/class-objective-week.ts`).
- BFF: unchanged (`GET /api/lti/deeplinking/activities` and
  `POST /api/lti/deeplinking/select` are listed).
- Contract tests:
  - `services/integration-svc/src/__tests__/fx11-contract-deep-linking.test.ts` (no DB);
  - `services/learning-svc/tests/fx11-week-objectives-internal.test.ts` (DB).
- Switch on: `error` (plus `field` / `index` / `reason` on a 400).

The picker runs at `/lti/deep-link?session=<deep_link_session>`, which the
session exchange forwards to after a verified teacher deep-linking launch.
Every call carries that token (30-minute expiry) plus the teacher's own
session token through the BFF.

### 30.1 `GET /api/lti/deeplinking/activities` (changed: additive)

- **Auth** (unchanged):
  - The `lti13` flag must be on, else 409 `{error: "feature_disabled", …}`.
  - `deep_link_session` must verify, else 401 `{error: "invalid_deep_link_session"}`.
  - The caller's JWT must be the session's AIVO teacher in its tenant:
    401 `{error: "missing_authorization"}` or `{error: "invalid_token"}`,
    403 `{error: "deep_link_session_mismatch"}`.
  - The registration must still belong to that tenant, else 401
    `invalid_deep_link_session`.
- **Query:**
  - `deep_link_session`: required.
  - `activityType`: `tutor_unit`, `skill_practice` or `homework`.
    `assessment` is accepted but lists nothing while skill checks are off.
  - `subject`: at most 64 characters, a catalogue subject key (`math`,
    `reading`, …).
  - **`gradeBand`** (new): 1–8 characters, matched exactly against the
    catalogue `gradeBand`.
  - `q`: at most 100 characters, a substring of the title or id.
  - `limit`: 1–200, default 200. `offset`: 0 or more.
  - A bad value is 400 `{error: "invalid_request", field}`.
- **Response 200** (`FIXTURE_LTI_DEEPLINK_ACTIVITIES`):
  ```json
  {
    "activities": [
      { "activityType": "tutor_unit", "activityId": "nova", "title": "Nova — Mathematics", "defaultScoreMaximum": 100, "gradingModes": ["graded", "completion"] },
      { "activityType": "skill_practice", "activityId": "ccss.math.4.nbt.b.4", "title": "Add and subtract multi-digit numbers", "defaultScoreMaximum": 100, "subject": "math", "gradeBand": "4", "gradingModes": ["graded", "completion"] },
      { "activityType": "homework", "activityId": "tutor:nova", "title": "Homework help with Nova", "defaultScoreMaximum": 100, "gradingModes": ["completion"] }
    ],
    "total": 3,
    "classroomId": "88888888-8888-4888-8888-888888888888",
    "assignable": true,
    "subject": "math",
    "classObjectiveWeek": { "start": "2026-10-26", "end": "2026-10-30", "timezone": "America/Chicago" },
    "classObjectives": [
      { "objectiveKey": "wp:99999999-9999-4999-8999-999999999999:0", "source": "weekly_plan",
        "text": "Fluently add and subtract multi-digit whole numbers (4.NBT.B.4)",
        "suggestedTitle": "Fluently add and subtract multi-digit whole numbers",
        "activity": { "activityType": "skill_practice", "activityId": "ccss.math.4.nbt.b.4", "title": "Add and subtract multi-digit numbers", "defaultScoreMaximum": 100, "subject": "math", "gradeBand": "4", "gradingModes": ["graded", "completion"] },
        "unassignableReason": null },
      { "objectiveKey": "wp:99999999-9999-4999-8999-999999999999:1", "source": "weekly_plan",
        "text": "Add and subtract fractions that have the same bottom number",
        "suggestedTitle": "Add and subtract fractions that have the same bottom number",
        "activity": null, "unassignableReason": "objective_unmapped" }
    ],
    "classObjectivesReason": null
  }
  ```
- When the course cannot take assignments (`FIXTURE_LTI_DEEPLINK_ACTIVITIES_UNASSIGNABLE`):
  - The response has `assignable: false` and
    `reason: "classroom_unresolved" | "deep_link_context_missing"`
    (unchanged).
  - It also has `classObjectives: []`, `classObjectiveWeek: null` and
    `classObjectivesReason: "classroom_unresolved"`.
- **Semantics the picker depends on:**
  - **`gradingModes`** is what `select` will honour. Homework is
    `["completion"]` only: homework help never posts a correctness score.
    Never offer "graded" for it.
  - **Points:** `scoreMaximum` must be in (0, 10000], rounded to cents.
    Default `defaultScoreMaximum` (100).
  - **`subject`** is the query's subject, else the classroom's own subject,
    else null. When it is null: `classObjectives: []`,
    `classObjectivesReason: "subject_required"`. The picker asks the teacher
    to pick a subject tab. LMS-created classes have none.
  - **This week's class objective** uses §12's rule:
    1. the classroom's READY weekly plan covering today in the class's zone;
    2. else the first paced unit of its active syllabus assignment for the
       ISO week;
    3. else `classObjectivesReason: "no_class_objective_this_week"`.

    There is no `week` parameter: deep linking assigns *this* week.
  - **`classObjectives[].activity`** is the assignable skill for that
    objective:
    - It is the first of the objective's **steering** skill refs (a
      `confirmed` mapping, or `proposed` under the tenant's opt-in, the same
      as §12's `steering`) whose curriculum id
      (`normalizeCurriculumSkillId`) is in the AIVO catalogue.
    - A non-steering objective has `activity: null`,
      `unassignableReason: "objective_unmapped"`. Copy: "Not linked to a
      skill yet. Map it in your curriculum workspace."
    - A steering objective with no catalogue skill has
      `unassignableReason: "skill_not_assignable"`.
  - **`suggestedTitle`** is the objective text with its standard-code tokens
    stripped (C9): the default title becomes the assignment's title, which
    the learner's assignment page shows (§32.2). `text` is the teacher's own
    objective text, verbatim. A title the teacher types is kept verbatim
    (open decision H20).
  - **Choosing the class objective is a normal `skill_practice` selection**
    with `activity.activityId`. The title defaults to `suggestedTitle`.
    - The assignment is pinned to that skill. If the teacher's plan changes
      later, the assignment does not move.
    - Nothing on the learner side calls this lesson "from your class".
      That claim comes only from the lesson payload's `objectiveBinding`
      (§16), and never on a break day.
  - **`classObjectivesReason: "class_objective_unavailable"`**: learning-svc
    did not answer within 3 s, or answered non-2xx. The catalogue is still
    served, and the picker says "This week's class objective isn't
    available right now."
  - `gradeBand` and `subject` are teacher-facing catalogue facts. They never
    reach a learner payload (§32).

### 30.2 `POST /api/lti/deeplinking/select` (existing contract; now audited)

- **Body** (`FIXTURE_LTI_DEEPLINK_SELECT_REQUEST`):
  `{deep_link_session, selections: [{activityType, activityId, gradingMode?: "graded"|"completion" (default "graded"), scoreMaximum?: number (default 100), title?: string (at most 500)}]}`,
  1–20 selections. Never send `content_items` together with `selections`.
- **Response 200** (`FIXTURE_LTI_DEEPLINK_SELECT_RESPONSE`):
  `{jwt: "<RS256 LtiDeepLinkingResponse>", return_url?: "https://district.instructure.com/courses/42/deep_linking_response"}`.
  - The picker then **auto-submits a POST form to `return_url`** with one
    field named `JWT`. That is the IMS form field.
  - When `return_url` is absent (the platform sent none), show "Done — you
    can close this window."
  - Each signed content item (`FIXTURE_LTI_DEEPLINK_CONTENT_ITEM`, decoded)
    is
    `{type: "ltiResourceLink", title, url: "<APP_URL>/lti/activities/<assignmentId>", lineItem: {scoreMaximum, label, resourceId: <assignmentId>, tag: "aivo:<activityType>"}, custom: {aivo_assignment_id, aivo_activity_type, aivo_activity_id, aivo_grading_mode, aivo_score_maximum}}`.
- **Typed errors** (`FIXTURE_LTI_DEEPLINK_REFUSALS`):
  - 400:
    - `{error: "platform_pinning_in_body"}`;
    - `{error: "ambiguous_selection"}`;
    - `{error: "deep_link_context_missing"}`;
    - `{error: "invalid_selections", field: "selections"}`;
    - `{error: "invalid_selection", index, field?: "activityType"|"activityId"|"gradingMode"|"scoreMaximum"|"title", reason?: "skill_check_not_server_scored"}`.
  - 401 `{error: "missing_deep_link_session"|"invalid_deep_link_session"}`: copy
    "This window expired. Close it and choose AIVO again from your course."
  - 403 `{error: "deep_link_session_mismatch"}`.
  - 409 `{error: "classroom_unresolved"}`: copy "Your school's AIVO admin
    needs to link this course first."
  - 500 `{error: "activity_url_not_allowed"}` or
    `{error: "LTI_PRIVATE_KEY not configured"}`: an operator state, so show
    a retryable "AIVO can't add activities right now."
- **Semantics:**
  - Each selection creates one `pending_link` assignment. It becomes
    `active` when the platform first launches the link and its line item
    binds.
  - A repeated select creates new rows.
  - Homework is stored as `completion` whatever was sent.
  - Audited as `lti.deep_link.selected`. The details carry the selection
    count and activity types only; no title.

### 30.3 (internal, not for the browser) learning-svc `GET /api/learning/internal/classes/:classroomId/week-objectives?subject=`

**Lands with package LS-B.**

- Service token only: `x-service-token` = INTERNAL_SERVICE_TOKEN, plus
  `x-tenant-id`.
  - A JWT caller gets 403 `{error: "internal_route"}`.
  - A classroom outside `x-tenant-id` gets 404 `{error: {code: "classroom_not_found", …}}`.
  - No subject gets 400 `subject_required`.
- Hard-denied by the BFF (the `internal` segment); it has no entry.
- Body:
  `{classroomId, subject, week: {start, end, timezone}, objectiveSource: "weekly_plan"|"syllabus_unit"|null, reason: "no_class_objective_this_week"|null, objectives: [{objectiveKey, objectiveId, text, mappingStatus, steering, skillRefs: string[]}]}`.
  - It is §12's resolution, through the same helpers
    (`resolveClassObjectiveWeek`).
  - `skillRefs` holds the **steering** refs only, as seed-graph ids; it is
    `[]` when the objective is not steering.
- Pinned by its own suite. It is not a frontend contract.

Closed enums: `LMS_ASSIGNABLE_ACTIVITY_TYPES` (3), `LMS_GRADING_MODES` (2),
`LTI_CLASS_OBJECTIVES_REASONS` (4), `LTI_CLASS_OBJECTIVE_UNASSIGNABLE_REASONS` (2).

## 31. Did it reach the gradebook — passback per student per assignment (FX11 item 3) — new in FX-backend

**Status: lands with package INT.** The route does not exist yet. Build
against banner 31 and switch over when INT lands. The BFF entry is real now.

Owning service: integration-svc (new `src/routes/lms-passback-status.ts`,
`src/passback/status.ts`, `src/lib/class-teacher.ts`).
- BFF, new: GET `integrations /api/lms/classrooms/:param/passback`.
- Contract test (DB): `services/integration-svc/src/__tests__/fx11-contract-passback.db.test.ts`.
- The district aggregate is §29.3 and §29.8 (`status.passback`,
  `lms.passback`). That is counts only, per connection.
- Switch on: `error` (plus `field` on a 400).

### `GET /api/lms/classrooms/:classroomId/passback?assignmentId=<uuid>`

- **Auth:** an identity JWT whose caller is the classroom's teacher of
  record (`classrooms.teacher_id`) or has an **active** `classroom_co_teachers`
  row, in the same tenant. This is the same rule as §12 and learning-svc
  `resolveClassroomAuthority` (open decision H18: whether a second LTI
  Instructor gets a co-teacher row).
  - Anyone else, including learners, parents and admins in v1, gets 403
    `{error: "not_class_teacher"}`.
  - An unknown classroom, or one in another tenant, is 404
    `{error: "classroom_not_found"}`.
  - No token or a bad token is 401 `{error: "unauthorized"}`.
- **Params:**
  - A malformed `classroomId` or `assignmentId` is 400
    `{error: "invalid_request", field}`.
  - `assignmentId` is optional and must be an assignment of this classroom,
    else 404 `{error: "assignment_not_found"}`. With it, the body holds that
    one assignment, even when archived.
- **Response 200** (`FIXTURE_LMS_CLASS_PASSBACK`, abridged):
  ```json
  {
    "classroomId": "88888888-8888-4888-8888-888888888888",
    "assignments": [{
      "assignmentId": "f1100000-0000-4000-8000-000000000301", "title": "Fluently add and subtract multi-digit whole numbers",
      "provider": "lti", "activityType": "skill_practice", "gradingMode": "graded", "scoreMaximum": 10, "status": "active",
      "counts": { "posted": 1, "pending": 1, "retrying": 1, "failed": 1, "not_posted": 1, "none": 1 }
    }],
    "students": [{
      "learnerId": "11111111-1111-4111-8111-111111111111", "displayName": "Ava",
      "cells": [{ "assignmentId": "f1100000-0000-4000-8000-000000000301", "state": "posted", "reason": null,
                  "scoreBasis": "mastery", "scoreGiven": 8, "attempts": 1, "nextAttemptAt": null,
                  "postedAt": "2026-10-26T14:02:11.000Z", "lastActivityAt": "2026-10-26T14:01:40.000Z" }]
    }]
  }
  ```
- **Rows:**
  - `assignments`: the class's `active` and `pending_link` assignments,
    newest first, at most 200. `archived` appears only via `assignmentId`.
  - `students`: learners with a **live** enrollment in this class
    (`classroom_enrollments.removed_at IS NULL`, same tenant), by name.
    There is one cell per student per listed assignment.
  - `counts` per assignment sum to the roster size.
- **State** (closed enum `LMS_PASSBACK_STATES`) comes from the newest ledger
  row for (assignment, learner), by `occurred_at` then `created_at`. The
  copy depends on it:

| state | ledger | copy |
|---|---|---|
| `posted` | `posted` | "Posted {postedAt}" |
| `pending` | `pending` | "Sending…" |
| `retrying` | `failed` (the drain will try again at `nextAttemptAt`) | "Couldn't reach {LMS} — retrying" |
| `failed` | `dead` (AIVO stopped trying) | "Couldn't post — {reason}" |
| `not_posted` | `skipped` | per `reason` (below) |
| `none` | no row | "Nothing to post yet" |

- **`reason`:**
  - `not_posted` uses the closed `LMS_PASSBACK_NOT_POSTED_REASONS`:
    - `learner_not_linked`: the LMS never identified this student to AIVO;
    - `assignment_inactive`: the assignment was archived;
    - `completion_unsupported_by_provider`: Google Classroom cannot take a
      completion-only homework mark;
    - `superseded`: a newer attempt replaced it.
  - `retrying` and `failed` carry the ledger's machine code (`http_503`,
    `network`, `timeout`, `lineitem_missing`, …; pattern
    `^[a-z0-9_.:-]{1,120}$`, `LMS_PASSBACK_MACHINE_CODE_RE`). Render the
    known ones and fall back to generic copy.
  - Every other state has `reason: null`.
- **`scoreBasis` and `scoreGiven`** are what AIVO posts or will post:
  - `mastery`: `scoreGiven` is the score.
  - `completion_credit`: `scoreGiven` equals `scoreMaximum`.
  - `completion_only`: `scoreGiven: null`. Homework help, or a graded
    assignment the work gave no mastery value for. The LMS shows it as
    needing a teacher's grade.
  - `none` cells carry `scoreBasis: null`, `attempts: 0` and nulls.
- **Other fields:**
  - `lastActivityAt` is the AIVO completion time (`occurred_at`).
  - `attempts` counts the tries so far.
  - `pending_link` assignments show every cell `none`. The assignment row
    says "Waiting for the first launch from your LMS."
- **Privacy:**
  - Rows exist only for live enrollments and only for the class's own
    teachers.
  - The body carries no accommodation, functioning level, delivery band or
    grade. The scores are the ones posted to this teacher's own gradebook.
  - Learner ids and names never appear in the district aggregate; the
    contract suite checks the serialized bodies of §29.

Closed enums: `LMS_PASSBACK_STATES` (6), `LMS_PASSBACK_NOT_POSTED_REASONS` (4),
`LMS_SCORE_BASES` (3).

**What counts (unchanged rule, one clarification).**
- AIVO work outside an assignment posts nothing.
- **[deviation, intake]** A lesson or homework session that `prepare`
  verified against an assignment (§32.3) satisfies **that** assignment
  even when the planner served a prerequisite rather than the assigned skill.
  - A graded skill assignment then posts the assigned skill's mastery when
    the event carries it, else `completion_only` / `no_mastery_value`.
  - So a child who did the work from the assignment never shows `none`.
- Skill ids are compared as curriculum ids (`normalizeCurriculumSkillId`) on
  both sides, so seed-graph ids from a lesson match catalogue ids from the
  picker.

## 32. From the LMS straight into the assigned activity — launch states, the learner's assignment, and a bound lesson (FX11 item 4) — new in FX-backend

**Status: lands with packages INT (§32.1–§32.2), LS-B (§32.3) and
WEB-MIRRORS (the web-local prepare refusal).** Today a refused browser
launch answers JSON, a learner's assignment read carries `activityId` and no
`launch`, and prepare records `lmsAssignmentId` in the lesson's provenance
without verifying it. Build against banner 32 and switch over when these
land. No new BFF entry.

Owning services: integration-svc (`src/routes/lti.ts` launch,
`src/routes/lms-assignments.ts`) and learning-svc
(`src/routes/lesson-shell.ts` prepare, new
`src/services/lms-assignment-launch.ts`).
- BFF: unchanged. `GET /api/lms/assignments/:param` and lesson-shell
  `prepare` are listed. The session exchange is first-party.
- Contract tests:
  - `services/integration-svc/src/__tests__/fx11-contract-learner-launch.db.test.ts` (DB);
  - `services/learning-svc/tests/fx11-contract-lms-prepare.test.ts` (DB).
- Switch on: the launch-state `code` (§32.1); `error` (§32.2); `code`
  (§32.3, `{error, code, retryable}`).

### 32.1 `POST /api/lti/launch` — designed refusals (changed)

- When the request's `Accept` header includes `text/html` (a browser form
  post), every refusal answers
  **`302 Location: <APP_URL>/lti/launch-state?code=<code>`** instead of
  JSON (`FIXTURE_LTI_LAUNCH_STATE_LOCATION`).
  - The query carries nothing else: no tenant, platform, user or LMS id.
  - Callers without `text/html` (stubs, tools, the IX04 journeys) keep the
    JSON bodies unchanged.
- `code` is a closed enum `LTI_LAUNCH_STATE_CODES`. The copy is for Devin;
  it never names "the AI":

| code | from | learner/teacher copy |
|---|---|---|
| `consent_basis_missing` | the consent gate; identity-svc's 403 | "Your school hasn't finished setting up AIVO. Let your teacher know." |
| `role_not_supported` | `role_not_supported` | "AIVO opens for students and teachers only." |
| `teacher_only` | `deep_linking_requires_teacher` | "Only teachers can add AIVO activities." |
| `platform_not_registered` | `unregistered_platform`, `unregistered_deployment`, `platform_tenant_unresolved` | "This class isn't connected to AIVO yet. Your school's AIVO admin can connect it." |
| `launch_expired` | missing, invalid, replayed, expired or unknown state or nonce | "This link expired. Go back to your class page and open it again." |
| `launch_invalid` | `malformed_id_token`, `missing_launch_parameters`, `invalid_id_token`, `missing_deployment_id`, `missing_nonce`, `*_platform_mismatch`, `missing_subject`, `invalid_target_link_uri`, `platform_pinning_in_body` | "AIVO couldn't open this link. Try again from your class page." |
| `account_conflict` | JIT 403/409 codes other than the consent one (`role_conflict`, `email_in_other_tenant`, `user_deactivated`, `identity_already_linked`, …) | "We couldn't match your account. Ask your teacher to contact your school's AIVO admin." |
| `service_unavailable` | `jit_provisioning_unavailable`, `assignment_binding_unavailable` | "AIVO couldn't open right now. Try again in a minute." |

- `AIVO_FEATURE_LTI_13` off is still the preHandler's 409 JSON. That is an
  operator state, and the district screen shows it as `lti_disabled`.
- `/lti/launch-state` is a public page with no session. It may be framed by
  any https origin (INT's `/lti/*` framing policy).

### 32.2 `GET /api/lms/assignments/:id` and `GET /api/lms/assignments` — the learner's view (changed)

- **Auth:** unchanged. A LEARNER reads only assignments of a classroom where
  they hold a live enrollment, in their tenant.
- **Changed for LEARNER callers:**
  - Only `active` rows. `pending_link` or `archived` is 404
    `{error: "not_found"}`, the same as unknown. Copy: "This activity isn't
    open. Ask your teacher."
  - **No `activityId`.** A skill id carries a grade (`ccss.math.4.…`).
    **[deviation]** Learners read `activityId` before FX-backend.
- **Added for every caller:** `launch`.
- **Response 200, learner** (`FIXTURE_LMS_ASSIGNMENT_LEARNER`):
  ```json
  { "id": "f1100000-0000-4000-8000-000000000301", "provider": "lti", "activityType": "skill_practice",
    "title": "Fluently add and subtract multi-digit whole numbers", "gradingMode": "graded", "scoreMaximum": 10, "status": "active",
    "classroomId": "88888888-8888-4888-8888-888888888888",
    "launch": { "tutorSlug": "nova", "mode": "lesson" } }
  ```
- Teachers and admins get the same body plus `activityId`
  (`FIXTURE_LMS_ASSIGNMENT_TEACHER`); all statuses are visible as before.
- **`launch`** is decided by the server, or null:
  - `tutor_unit` `<slug>[:<unit>]` gives `{tutorSlug: <slug>, mode: "lesson"}`;
  - `skill_practice` gives `{tutorSlug: <the tutor that owns the skill's
    subject>, mode: "lesson"}`;
  - `homework` `tutor:<slug>` gives `{tutorSlug: <slug>, mode: "homework"}`
    (`FIXTURE_LMS_ASSIGNMENT_LEARNER_HOMEWORK`);
  - `assessment`, or an id the catalogue does not know, gives `null`.
    Copy: "This activity isn't available in AIVO yet."
- `launch` never carries a skill, a grade or a band. The `title` is the
  stored title: by default §30's `suggestedTitle`, which carries no standard
  code (C9).

### 32.3 `POST /api/learning/lesson-shell/prepare` with `lmsAssignmentId` (changed)

- The page calls `prepare` with
  `{learnerId, tutorSlug: launch.tutorSlug, mode: launch.mode, lmsAssignmentId}`.
  It **never** sends `objectiveGraphSkillId`, `conceptId` or `openTopic`
  with an assignment.
- **The setup states come first and are unchanged:** `learner_inactive`,
  then `missing_brain`, then `baseline_required`, and so on.
  - A new LMS learner today gets `missing_brain {reason: "no_brain_state"}`.
  - On the LTI page, render it without the "grown-up" claim: "Your learning
    setup isn't finished yet. Let your teacher know." (Open decision H16:
    whether an LMS-created learner may start on a district-approved profile.)
- **Then the assignment is verified** (new). Typed errors
  (`FIXTURE_LESSON_SHELL_LMS_ASSIGNMENT_REFUSALS`):
  - 409 `{error: "lms_assignment_unavailable", code: "lms_assignment_unavailable", retryable: false}`:
    not this tenant's `active` assignment, or the learner has no live
    enrollment in its classroom. Copy: "This activity isn't open. Ask your
    teacher."
  - 409 `{error: "lms_assignment_mismatch", code: "lms_assignment_mismatch", retryable: false}`:
    the tutor or mode does not match the assignment's activity, the skill is
    not in this tutor's graphs, or the body also names another objective.
    This is a client bug, so the copy is generic: "AIVO couldn't open this
    activity."
- **Resume (C29).** A `resumeSessionId` sent with `lmsAssignmentId` must name
  a session whose persisted `curriculumProvenance.lmsAssignmentId` equals it,
  else 409 `lms_assignment_mismatch`. The resumed lesson's class line is the
  ordinary §16 verdict.
- **Semantics:**
  - A `skill_practice` assignment **pins the assigned skill as the lesson's
    objective**, exactly as an intake-resolved `objectiveGraphSkillId` does.
    The client never sends it.
  - The lesson is still taught at the child's level. Its class line follows
    `objectiveBinding` only (§16, §9), and never appears on a break day.
  - The assignment page shows the assignment's `title` as stored. It may say
    the teacher assigned it, which is server truth from the assignment row.
    It must not say "from your class this week".
  - The web-local `prepare` mirror refuses any `lmsAssignmentId` with the
    same 409 `lms_assignment_unavailable`. It fails closed and has no LMS
    (lands with WEB-MIRRORS).

Closed enums: `LTI_LAUNCH_STATE_CODES` (8), `LMS_LAUNCH_MODES` (2),
`LESSON_SHELL_LMS_ASSIGNMENT_ERRORS` (2).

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
- **FX-backend (sections 14–32): which package makes each section real.**
  Nothing in this block is real yet except what the table marks "now". The
  package names are the FX-backend work packages; P0-B (the shared scaffold:
  the four family audit event types, the `@aivo/db` effective-calendar twin
  with `breakInEffect`, and the summer-bridge helpers) lands first and is a
  prerequisite of FAM-MAP, FAM-PACE, FAM-HOL and LS-A.

  | § | Section | Lands with | Real now |
  |---|---|---|---|
  | 14 | Mapping review: suggestions, picker, grade scope, parse status | FAM-MAP | fixtures, BFF entries |
  | 15 | Pacing calendar | FAM-PACE + BR-PACE | fixtures, brain goldens, BFF entries |
  | 16 | The class claim on every lesson payload | LS-A (+ WEB-MIRRORS) | fixtures, `learnerClassClaim`, §9's `false` |
  | 17 | "In class this week" — the parent card | LS-A | fixtures, BFF entry |
  | 18 | Summer bridge beside `holidayLearning` | FAM-HOL (+ BR-PACE) | fixtures |
  | 19 | Holiday plan review | FAM-HOL (+ BR-PACE) | fixtures, BFF entries (flag off) |
  | 20 | Break mode on the learner home + plan-day card | LS-A (+ WEB-MIRRORS) | fixtures |
  | 21 | The teacher's family holiday summary | FAM-HOL | fixtures |
  | 22 | The scaffold rung's worked example | TU | fixtures |
  | 23 | The withheld-answer card | TU | fixtures |
  | 24 | Where the answer-request count may be shown | TU | the §13 route; the placement rules |
  | 25 | Learner create with a ZIP or a country | FX10-ID | fixtures |
  | 26 | ZIP → district: resolve, pick, confirm | FX10-ID | fixtures |
  | 27 | "Following …" on the parent hub | FX10-HUB | fixtures |
  | 28 | ZIP vs roster in the district console | FX10-ID | fixtures, BFF entry |
  | 29 | District LMS setup | INT | fixtures; §29.1/§29.2/§29.7 routes and their BFF entries (incl. the `tenant` key), the GET `/api/lti/platforms` entry; the three write entries land with INT |
  | 30 | The teacher's activity picker | INT + LS-B (§30.3) | fixtures |
  | 31 | Passback per student per assignment | INT | fixtures, BFF entry |
  | 32 | From the LMS into the assigned activity | INT + LS-B (§32.3) + WEB-MIRRORS | fixtures |

- **FX-backend contract suites** (each lands with its package):
  - real now: `packages/ui-state-contracts/src/__tests__/payloads.test.ts`
    (no DB): one test per section 14–32 plus the C25 re-key and copy-rule
    sweeps, and a pin that brain's three `fx06_pacing_view_*.wire.json`
    goldens equal the §15 fixtures (C22);
  - family-svc: `test/ix03-contract-mappings-and-settings.test.ts` (cases
    5–8, FAM-MAP), `test/fx06-mapping-review.test.ts` (DB + pure, FAM-MAP),
    `test/fx06-contract-pacing.test.ts` (DB, FAM-PACE),
    `test/fx06-unit-pacing-lib.test.ts` (no DB, FAM-PACE),
    `test/fx08-holiday-review.test.ts` and
    `test/fx08-teacher-holiday-summary.test.ts` (DB, FAM-HOL),
    `test/fx10-following.test.ts` (no DB) and
    `test/fx10-contract-following.test.ts` (DB, FX10-HUB);
  - learning-svc (LS-A): `tests/fx07-class-claim.test.ts` and
    `tests/fx07-parent-class-week-fold.test.ts` (no DB),
    `tests/fx07-parent-class-week.test.ts` and `tests/fx08-break-mode.test.ts`
    (DB), plus the edited `bx06-syllabus-steering`, `ix03-objective-coverage`,
    `ix03-contract-break-provenance` (values, not only keys) and
    `ix03-learner-payload-levels` suites; (LS-B)
    `tests/fx11-week-objectives-internal.test.ts` and
    `tests/fx11-contract-lms-prepare.test.ts` (DB);
  - integration-svc (INT): `src/__tests__/fx11-contract-lms-setup.db.test.ts`,
    `fx11-contract-deep-linking.test.ts` (no DB),
    `fx11-contract-passback.db.test.ts`, `fx11-contract-learner-launch.db.test.ts`;
  - tenant-svc (INT): `src/__tests__/fx11-contract-consent-db.test.ts`;
  - identity-svc (FX10-ID): `tests/fx10-learner-location.test.ts`,
    `fx10-contract-learner-location.test.ts`,
    `fx10-contract-affiliation-zip.test.ts`,
    `fx10-district-resolution-summary.test.ts`;
  - tutor-svc (TU): `tests/ix03-contract-answer-withholding.test.ts`,
    `bx07-answer-withholding.test.ts`, `ix03-answer-requests.test.ts`, and
    `packages/answer-withholding/src/__tests__/scaffolding-kind.test.ts`;
  - brain-svc (BR-PACE, FX10-HUB): `tests/test_fx06_unit_pacing_anchors.py`,
    `test_fx06_pacing_view_realdb.py`, `test_holiday_planner.py`,
    `test_fx08_summer_bridge_access.py`, `test_bx10_zip_tier.py`;
  - apps/web (WEB-MIRRORS, FX10-ID, INT):
    `src/server/__tests__/fx07-web-local-class-claim.test.ts`,
    `learner-mission-route.test.ts`, `q13-mirror-pinned-entry.test.ts`,
    `fx10-parent-learner-location.test.ts`, `lti-session-route.test.ts`.
- **FX-backend acceptance groups** (added to the DB certification manifest
  and `candidate-evidence-policy.json` `requiredSuites` when the suites
  land): family-svc `fx06-mapping-review-before-publish`,
  `fx06-pacing-calendar`, `fx08-holiday-review-and-settings`,
  `fx10-parent-following-line`; learning-svc `fx07-parent-class-week`,
  `fx08-learner-break-mode`, `fx11-district-lms-screens`; integration-svc
  `fx11-district-lms-screens`. **tenant-svc, identity-svc, tutor-svc and
  brain-svc are not DB-manifest services; their suites run in their own
  lanes** (C10).
- **FX-backend BFF entries** (real now; `node apps/web/scripts/extract-bff-calls.mjs --check`
  is green on both targets, and `bff-allowlist.test.ts` checks each entry is
  reachable):
  - family: POST `/api/teacher/curriculum/versions/:param/mappings/run`, GET
    `…/versions/:param/pacing`, POST `…/versions/:param/pacing/acknowledge`,
    POST `…/versions/:param/reparse`, GET `…/versions/:param/skill-options`,
    PATCH `…/versions/:param/units/:param/pacing`; PATCH
    `/api/family/learners/:param/holiday-plans/:param`, POST
    `/api/family/learners/:param/holiday-plans/:param/items/:param/move`;
  - identity: GET `/api/district/curriculum/resolution-summary`;
  - integrations: GET `/api/lms/classrooms/:param/passback`, POST
    `/api/lti/dynamic-registration/tokens`, GET `/api/lti/platforms`, GET
    `/api/lti/tool-configuration`. POST `/api/lti/platforms` and PUT|DELETE
    `/api/lti/platforms/:param` are not listed yet. INT adds them in the same
    change as their SCHOOL_ADMIN refusal and the `lti.platform.registered` /
    `lti.platform.updated` audits (§29);
  - the new service key `tenant` (`TENANT_SVC_URL` in
    `apps/web/src/lib/services/registry.ts`; the value is already in the
    `aivo-svc-urls` configmap): GET|PUT `/api/lms/student-data-consent`, POST
    `/api/lms/student-data-consent/revoke`;
  - learning: GET `/api/learning/learners/:param/class-week`.
  - No entry, by design: brain-svc (§15's browser path is family-svc); the
    learning-svc internal week-objectives route (§30.3; the `internal`
    segment is hard-denied); tutor-svc `GET …/session/:param/state` (a
    server-side record, §11); and the first-party routes
    `POST /api/parent/learners`, `POST /api/lesson-shell/prepare`,
    `GET /api/learner/mission` and `GET|POST /api/integrations/lti/session`.
    platform-admin's allowlist is untouched.
- **FX-backend RBAC and audit.** Every new mutating route carries its own
  role gate and emits an audit event: `CURRICULUM_OBJECTIVE_MAPPING_RUN`,
  `CURRICULUM_VERSION_REPARSE_REQUESTED` (§14), `CURRICULUM_UNIT_PACING_EDITED`,
  `CURRICULUM_PACING_RECOMPUTE_ACKNOWLEDGED` (§15), `lti.platform.registered`,
  `lti.platform.updated`, `lti.deep_link.selected` (§29–§30). brain-svc's
  internal teacher-start PUT is service-only and audited family-side.
- **api-client**: identity-svc and family-svc snapshots are regenerated once,
  after FX10-ID, FAM-MAP and FAM-HOL land (C21). Until then the fixtures and
  this text are the source of truth for sections 14–32.
