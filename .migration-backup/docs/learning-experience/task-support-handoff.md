# task-support@v1: comprehension, word problems, sentence building and tense

This is the backend contract handoff for Prompt 1 of *AIVO Comprehension,
Word Problems, Sentence Building and Tenses* (red-team review, 21 Oct 2026).

- **Backend, contracts and server-side integration:** Claude (this document).
- **Web and mobile frontend:** Devin (Prompt 2). Build against the exact
  exports, routes and fixtures below.
- **Final integration and coverage qualification:** Prompt 3.

| | |
|---|---|
| Base | `main` @ `2bac2db3ba77870ad865d6783af14909fb30c784` (the audited commit) |
| Branch | `claude/happy-hamilton-9c8u8f` |
| Contract version | `task-support@v1` |
| Scorer version | `task-support-scorer@v1` |

Status vocabulary, kept separate on purpose:

- **implemented**: source on the branch.
- **integrated**: real routes and real Postgres in one process, with
  executed tests.
- **reviewed curriculum available**: needs a named human reviewer. Not done.
- **device-verified**: not done.
- **learning outcomes demonstrated**: not done.

Only the first two apply here. Nothing was deployed. No content is
educator-approved. No learner outcome is claimed.

## 1. Inventory and classification of existing capability

The paths are the ones the red-team review named, plus what the trace
found.

| Capability | Where | Class | Notes |
|---|---|---|---|
| Keyword-free story-problem pedagogy (`nova.operation_selection`, `nova.math_vocabulary_gap`) | `services/tutor-svc/src/agent/pedagogy/nova.pedagogy.ts` | implemented (agent guidance) | Kept. It is now backed by a deterministic relationship scorer, so the guidance is no longer prompt text alone. |
| Story tasks in seed packs (crayons, stickers, …) | `packages/content-pack/src/seeds/math-1-fall-2026.ts` | implemented, but incomplete as evidence | A final-number choice. It cannot show question/relationship/strategy separately. Kept as-is. NOVA-WP@v1 adds the stage-level evidence. |
| Two-step scratchpad baseline template | `services/ai-svc/.../baseline_item_templates.py` | implemented (baseline) | Not touched. |
| Sentence building / combining activities | `writing-k-fall-2026.ts`, `speech-6-fall-2026.ts`, `lesson-shell/src/templates/lingua.ts` | implemented, but evidence classification incompatible | `writing-k-ind-03` and `speech-6-ind-03` (LOW_VERBAL) claimed more than they elicit. Repaired with explicit `evidenceClaim` (§9). |
| Tense recognition and correction items | `item-bank/src/seed-speech.ts`, `seed-writing.ts`, `seed-world-languages-depth.ts` | implemented (recognition / correction) | Recognition only. LANG-TENSE@v1 adds a meaning → model → contrast → guided → produce → revise path with per-dimension evidence. |
| Domain-task boundary (`step.domainTask`, `DomainSurfaceSlot`) | `lesson-shell/src/domain-tasks.ts`, web/mobile `domain/*` | implemented, but incomplete | No planner bound a banked `itemRef` into any lesson. Binding is added here: approved and objective-aligned only, flag-gated. |
| Domain scorer registry | `learning-svc/src/services/domain-scorers.ts` | implemented (8 schemas) | No SAGE-WRI, LING-* or per-dimension scorer existed. The task-support scorer is a separate, typed path (§4). |
| Coverage gate (≥3 authored items per band) | `tutor-svc/scripts/curriculum-coverage-check.ts` | implemented, but insufficient here | Counts items, not demand × method × language. Extended by the generated task-support matrix (§11). |
| Language availability (Spanish starter only) | `tutor-svc/src/agent/domain/language-activities.ts` | implemented | Respected. Sentence/tense target languages are `en`, and `es` for Lingua only. Every other language is an explicit `unavailable_language`. |
| Assistance vs access vocabulary (`SupportClass`, `EvidenceEffect`) | `pedagogy/src/adaptive/adaptive-action-policy.ts` | implemented | Reused. `ASSISTANCE_EFFECTS` maps the six assistance kinds onto it. |
| Retention / delayed review | mastery-svc `retention.py` (`next_review_at`) | implemented (owner) | Reused through the one existing observation emitter. No new queue. |
| Export/erasure of `domain_item_responses` | `packages/db/src/learner-lifecycle-inventory.ts` | incompatible, now fixed | Was `review_required`, which fails a learner's export/erasure closed once rows exist. learning-svc now owns export+erase for it, with its review rows as children. |

## 2. Shared contract

Exports from `@aivo/lesson-shell` (source in `packages/lesson-shell/src/task-support/`):

| Module | Exports (stable) |
|---|---|
| `vocabulary.ts` | `TASK_SUPPORT_CONTRACT_VERSION`, `TASK_SUPPORT_SCORER_VERSION`, `TASK_SUPPORT_SCHEMAS`, `isTaskSupportSchema`, `TASK_FAMILIES`, `FAMILY_FOR_SCHEMA`, `TASK_DEMANDS`, `DEMAND_LADDER`, `demandRank`, `weakerDemand`, `CONSTRUCT_ROLES`, `WORD_PROBLEM_DIMENSIONS`, `LANGUAGE_DIMENSIONS`, `FORM_SENSITIVE_DIMENSIONS`, `EVIDENCE_DIMENSIONS`, `DIMENSION_STATUSES`, `ASSISTANCE_KINDS`, `SUPPORT_CATEGORIES`, `LANGUAGE_DEMANDS`, `COMPOSITION_METHODS`, `WORD_PROBLEM_STAGES`, `STAGE_DIMENSION`, `WORD_PROBLEM_STAGE_GROUPS`, `WORD_PROBLEM_REPRESENTATIONS`, `WORD_PROBLEM_STRUCTURES`, `UNSUPPORTED_WORD_PROBLEM_STRUCTURES`, `WORD_PROBLEM_UNKNOWNS`, `UNRESOLVED_REASONS`, `TIME_REFERENCES`, `ASPECTS`, `TENSE_TEACHING_PHASES`, `SENTENCE_PROGRESSION`, `TASK_SUPPORT_CAPABILITY_STATES`, `TASK_SUPPORT_ERROR_CODES`, `DIMENSION_REASON_CODES` |
| `schemas.ts` | client payloads `wordProblemPayloadSchema`, `sentencePayloadSchema`, `tensePayloadSchema`; client responses `wordProblemResponseSchema`, `languageTaskResponseSchema`; requests `taskBindingSchema`, `taskSupportRequestSchema`, `taskDraftRequestSchema`, `TASK_DRAFT_MAX_BYTES`; records `assistanceRecordSchema`, `dimensionResultSchema`, `taskEvidenceReceiptSchema`, `TASK_EVIDENCE_RESULTS`, `domainTaskSupportBindingSchema`; maps `TASK_SUPPORT_PAYLOAD_SCHEMAS` / `_RESPONSE_SCHEMAS` / `_KEY_SCHEMAS`; leak scan `taskSupportKeyPaths`, `TASK_SUPPORT_SERVER_HELD_FIELDS` |
| `understanding.ts` | `taskUnderstandingSchema`, `taskUnderstandingFor`, `annotateLessonTaskUnderstanding` |
| `subject-policy.ts` | `SUBJECT_TASK_SUPPORT_POLICIES` (16 rows), `TASK_SUPPORT_APPROVED_LANGUAGES`, `resolveTaskSupportCapability`, `recommendSupports`, `subjectPolicyIssues` |
| server-side only in practice | `scoreTaskSupportAttempt`, `validateTaskSupportItem`, the rubric/equation/meaning helpers. These need the server-held key, which no client receives. **Clients must never grade.** |

Additive fields on existing lesson-shell types. All are optional, and old
payloads parse byte-identical:

- `Step.domainTask.taskSupport`: `{contractVersion, capability: "usable"|"practice_only", entryStage, role}`.
- `Step.taskUnderstanding`: cross-subject anchors over the step's own prompt (§7).
- `AnswerRequest.taskBinding`: `{itemKey, itemVersion, planVersion}`. **Required** on task-support steps.
- `AnswerResponse.taskEvidence`: the per-dimension receipt.
- `StepOutcome.taskEvidence`, `LessonShellState.taskSupport`, `PrepareLessonResponse.taskSupport`, `SessionSummary.taskEvidence`.
- `PracticeGuidedReason` gains `task_support_assistance`.
- `ResponseInterpretation` gains `{version: "task-support-interpretation/v1", status: "needs_clarification", reason}`.
- `SHELL_EVENT_TYPES` appends the runtime-owned `task_support_served`, which clients cannot post.

Domain-task schemas added to `DOMAIN_TASK_SCHEMAS`: `NOVA-WP@v1`,
`LANG-SENT@v1`, `LANG-TENSE@v1`. `LANG-*` is a shared family served by Sage,
Echo and Lingua. The item's own `language.target` decides the rubric; the UI
locale never does.

## 3. How a task-support step reaches the learner

```
prepare ─► compose lesson ─► bindTaskSupportStep (flag + approved + aligned) ─► annotate task understanding ─► project ─► client
            (unchanged)        services/learning-svc/src/services/task-support/runtime.ts
```

A step is bound only when **all** of the following hold:

- `AIVO_FEATURE_TASK_SUPPORT_BINDING` is on (default off).
- The item is `approved`.
- One of its `subjects` is taught by the serving tutor.
- Its `gradeBand` matches the learner's band.
- Its target language is in the reviewed scope.
- Its `alignment` matches the lesson's own `skillCode`.

Homework mode never binds. A bound step has:

- `kind: "teach"`, `stage: "practice"`, `objectiveRole: "target"`, `constructId` = the item construct.
- `domainTask: {schema, construct, scored, payload, itemRef, taskSupport}`.
- `prompt`: the problem text or task prompt.

A client that doesn't know the schema renders a readable card. A plain
`{acknowledged: true}` on it is recorded as `reasonCode: "task_not_attempted"`
and is never evidence.

## 4. Routes and envelopes

The envelopes below are **captured from the real routes** by
`tests/task-support-runtime.test.ts` (see §10).

### POST `/api/learning/lesson-shell/:sessionId/answer` (existing route, new branch)

On a task-support step, send:

```jsonc
{
  "stepId": "ts-nova.wp.compare-smaller.k2-001@1",
  "response": {},
  "hintsUsed": 0,
  "clientEventId": "<attempt key: no ':' or whitespace>",
  "domainResponse": { "schema": "NOVA-WP@v1", "value": { /* wordProblemResponseSchema */ } },
  "taskBinding": { "itemKey": "nova.wp.compare-smaller.k2-001", "itemVersion": 1, "planVersion": 0 }
}
```

The verdict adds `taskEvidence` (a `TaskEvidenceReceipt`), `validity`,
`reasonCode`, `countsTowardMastery` and `practice`. On a miss it also carries
the targeted component feedback in `revealHint`. Replays (same
`clientEventId`) return the committed receipt verbatim and never re-score.

| Receipt `result` | Ladder `result` | `advance` | `validity` / `reasonCode` | Client shows |
|---|---|---|---|---|
| `correct` | `correct` | true | `valid` / `null`, or `task_support_assistance` if help touched a target dimension | Name the strongest demonstrated component (`feedback`). Never show mastery unless `countsTowardMastery`. |
| `incorrect`, 1st try | `incorrect` | **false** | `valid` | One focused suggestion (`revealHint`). Re-open the workspace at `taskEvidence.nextStage`. Keep the learner's draft. |
| `incorrect`, 2nd try | `support` | true | `valid` | Solve together: `revealAnotherWay` is the worked solution, and the item is now exposed. |
| `needs_clarification` | `accepted` + `responseInterpretation.status = needs_clarification` | **false** | `inconclusive` / `recognition_unconfirmed` \| `scorer_unavailable` \| `presentation_not_approved` | Not a knowledge attempt (attempt count unchanged). Ask the learner to confirm, or retry later with a **new** key. Work is saved. |
| `needs_review` | `recorded` | true | `unscored` / `adult_review_pending` \| `outside_rubric` \| `recognition_may_normalize_form` | "Saved." Never show it as wrong or right. |
| `not_scored` | `recorded` | true | `unscored` / `item_not_approved` \| `not_elicited` | "Saved." Practice only. |

Refusals roll back and save nothing:

| Status | `error` | Meaning | Client action |
|---|---|---|---|
| 400 | `invalid_task_response` | The value fails the strict schema (e.g. a smuggled `independence`) | Fix the client. Do not retry the same body. |
| 400 | `task_binding_required` | `taskBinding` is missing | Send `{itemKey, itemVersion, planVersion}` from the step and session. |
| 400 | `domain_schema_mismatch` | `domainResponse.schema` ≠ the step's schema | Client defect. |
| 409 | `stale_task_binding` | Item version or plan version changed (`current` echoed) | Re-read the session (GET) and re-bind. The late response never lands. |
| 409 | `step_out_of_order` / `idempotency_key_reused` / `attempt_key_collision` | Existing C04 semantics | Unchanged. |
| 422 | `response_method_not_permitted` | The item can't evidence its construct through that method (`permitted` echoed) | Offer a permitted method. Never mark it wrong. |
| 500 | `answer_not_saved` | Commit failed | Retry with the **same** key. |

### POST `/api/learning/lesson-shell/:sessionId/task-support`

Request: `{stepId, supportId, requestId, binding}`. `requestId` is an attempt-key-shaped id.

The server looks up the support in the item's server-held definition,
classifies it, records it in `state.taskSupport.assistance[stepId]` plus a
runtime-owned `task_support_served` event, and returns:

```jsonc
{ "accepted": true, "replayed": false,
  "support": { "id", "category", "content", "presentation": null | {id, kind, text} },
  "assistance": { "kind", "supportClass": "access"|"instructional", "evidenceEffect": "access_only"|"supported", "affects": "all"|[dims], "exposesAnswer" },
  "planVersion": 0, "shellState": { … "hintsUsed" } }
```

- Access (`accommodation`) never charges a hint.
- Instructional help charges one rung.
- A complete model or reveal also marks the item exposed.
- The same `requestId` replays without a second charge.

Errors: `400 invalid_task_support_request | invalid_request_id`, `404 support_unknown`, `409 stale_cursor | stale_task_binding | not_a_task_support_step | lesson_completed | content_unavailable | support_not_permitted`.

### PUT `/api/learning/lesson-shell/:sessionId/task-draft`

Request: `{stepId, binding, baseRevision, stage, draft}`. The `draft` is
validated against the partial response schema and is ≤ 16 KiB.

- Success: `{saved, replayed, revision, savedAt}`.
- A stale writer gets `409 draft_conflict` with the stored draft in
  `current`. It never overwrites.
- Re-sending the exact stored content is a replay.
- Other errors: `409 stale_cursor | stale_task_binding`, `413 draft_too_large`.
- Drafts are never scored.
- They come back on `GET /api/learning/lesson-shell/:sessionId` and on resume,
  as `taskSupport: {drafts, served}`.
- GET now also returns `planVersion`.

### GET `/api/learning/task-support/capabilities?subject=&gradeBand=&targetLanguage=&method=`

Any authenticated caller. Returns one row per canonical subject, each with:

- its policy (adapter, anchors, expression, grammar scoring, preserves, never-graded);
- per family: `state` (`usable | practice_only | awaiting_reviewed_content | unavailable_language | unavailable_method | not_applicable`), `reasonCode` and content facts.

An unknown subject, band or method returns 400.

### GET `/api/learning/task-support/learners/:learnerId/evidence?limit=`

The authorized-adult view. Allowed relationships: guardian, caregiver,
teacher, therapist, case manager, school admin, SpEd lead, district admin,
platform support. A learner token gets 403; another tenant gets 404.

Returns receipts newest first: component observed, the demand actually
evidenced, independence and access conditions per dimension, method,
uncertainty, item review status and the learner's own response. It also
returns `supportRecommendations`: offers of the same anchoring support in
other subjects, with `basis` = observation ids. These are never mastery and
never a diagnosis.

### Item-bank governance (existing routes)

`POST /api/learning/domain-items`, `…/:id/submit` and `…/:id/approve` run
`validateTaskSupportItem` for task-support schemas and return `400
invalid_task_support_item` with issues. Four-eyes approval is unchanged.

## 5. Word-problem workspace (NOVA-WP@v1)

Stage groups for labels: **Understand** = `understand` + `facts`; **Show it** = `represent` + `strategy`; **Solve** = `solve`; **Check** = `check`.

- Any stage may be skipped. Only `solve` (a value or `notEnoughInfo`) is required to submit.
- `domainTask.taskSupport.entryStage` is where to open the workspace, derived from this learner's last receipt on the same construct. Null means the start.

| Stage | Dimension | Scored from | Qualified when |
|---|---|---|---|
| understand | question | `questionChoices` choice or question `segmentIds` | Always (keyed) |
| facts | quantities | `{segmentId, value, unit}` + `irrelevantSegmentIds` + `missingInfo` | Always (keyed). Distractors and missing data are checked. |
| represent | relationship | `equations[]` (structural, never eval) or `bar` (part_whole / compare / equal_groups) | Equations and bar models. `number_line`, `table` and `objects` → `uncertain`. |
| strategy | strategy | `strategyChoices` choice | When the key has accepted strategies |
| solve | calculation | `value` (+ tolerance) or `notEnoughInfo` | Always |
| check | interpretation | `checkChoices` choice, unit agreement, not-enough-info | Choices. A free-text explanation is `uncertain` unless the item has an explanation rubric (then companion language dims). |

Transition after an incorrect attempt (`WORD_PROBLEM_TRANSITIONS`): re-open
at the first stage whose dimension is `not_demonstrated`. If that stage
depends on a stage the learner skipped, open the earliest skipped
prerequisite instead. Probes are bounded by the existing two-attempt ladder.
For the T01 example (relationship missed, understand/facts skipped),
`nextStage` is `understand`.

## 6. Sentence and tense items (LANG-SENT@v1, LANG-TENSE@v1)

**Response shape**

- `{method, tokens?, text?, choiceId?, connectiveId?, slots?, recognition?}`.
- `tokens` are chip/AAC **instance** ids. Repeated words are distinct
  instances, and the same instance used twice → 400.
- `slots` fill `frame` parts.
- `recognition.confirmedByLearner` is required for handwriting.

**Evaluation order**

1. Choice (recognition).
2. Connector-only: connector evidence, and the sentence is `not_assessed`.
3. Copy of the displayed `model` → `reconstruction`.
4. Accepted token orders.
5. Accepted patterns.
6. Reviewed error patterns: the named dimension is `not_demonstrated` with
   targeted feedback, and dimensions the error preserves stay demonstrated.
7. Anything else → `uncertain` (review). Never wrong, and never credited by
   word overlap.

**Dimensions**

- Only those in `rubric.measures` are evaluated: meaning, completeness,
  agreement, morphology, connective, punctuation, spelling, time_meaning,
  verb_form, consistency.
- Punctuation is only elicited by `text`/`handwriting`.
- Dictation makes form-sensitive dimensions `uncertain`, because the
  transcript may have normalised the inflection.

**Rules the payload states**

- The payload's `model` is an instructional model **deliberately shown**.
- A hidden answer never lives in the payload.
- `guides` (who/action/detail) appear only when the item's pattern supports them.
- Word order is per language: Spanish items carry Spanish patterns.

## 7. Cross-subject task understanding

`step.taskUnderstanding = {contractVersion, subject, adapter, language, source: "prompt", question: {start,end}|null, anchors: [{demand, start, end, text}]}`.

- Every non-task-support step in a non-homework lesson gets it, when the
  subject's policy anchors anything in that prompt.
- Offsets index the original `prompt`, and the text is never rewritten.
  Code, historical claims, scientific facts and musical directions are
  untouched.
- Only the relation kinds the subject's policy names are anchored. Lexicons
  exist for `en`/`es`; any other language gets no annotation.
- Use it for "what is it asking?" and "show me the important words" in
  science, history, maps, coding, engineering, life skills and so on.
- **It is not scored and never required.**

Per-subject policy (all 16 rows): see the coverage matrix §11. In summary:

- Music, art, PE and SEL are `expression: unscored_only` and `grammarScoring: never`.
- SEL never grades feelings or disclosure.
- PE never infers motor competence from text.
- Science, social studies, geography, coding, engineering, executive function and life skills never score grammar.
- No subject requires a written sentence for its non-language work.

## 8. Assistance classification (server-owned)

| Kind | Typical support | Independence of the dimensions it touches | Demand cap | Exposes answer |
|---|---|---|---|---|
| accommodation | read-aloud, repeat, a reviewed meaning-preserving presentation | **unchanged** (adds an access condition) | — | no |
| strategy_prompt | "What is it asking?"; the verdict's own targeted feedback | supported | — | no |
| linguistic_cue | "more than" gloss, verb hint, connector supplied | supported | cued_formulation | no |
| partial_model | frame, first step, labelled bar | supported | cued_formulation | no |
| complete_model | model sentence, full worked model | guided | reconstruction | yes |
| answer_reveal | worked solution / solve-together | guided | reconstruction | yes |

The input device (tap, switch, partner, eye gaze, AAC chips) is **not**
assistance and never changes scoring.

The effect is derived at scoring time from the durable ledger:

- the task-support ledger;
- adaptive exposure (`/adapt` worked example or try-with-me);
- explainer narration / co-learning practice classification.

So hiding a model before submitting cannot launder it. Only `target` rows,
when independent and qualified, count toward mastery. Bridge and companion
rows are recorded beside them.

## 9. Authoring and evidence claims

- **task-support items:** `validateTaskSupportItem` (`authoring.ts`) refuses:
  - a falsely generative claim (the answer is in the prompt, stimulus or
    ordered chip bank, or a shown model or frame sits on a generation item);
  - key smuggling and unclassified supports;
  - meaning-changing presentations: numbers, units, negation, comparison
    frames (who is compared to whom), time order, conditions, named referents;
  - read-aloud classified as help;
  - examples the real scorer doesn't reproduce, or no counterexample;
  - a subject that doesn't teach the family;
  - approval without a reviewer.

  It runs at item-bank create, submit and approve, and in CI.
- **content packs:** `Activity.evidenceClaim` and
  `LevelVariant.evidenceClaim` are new. `validateContentPack` adds:
  - `answer_supplied_in_prompt`: an independent / transfer / summative
    activity that prints its own answer must declare `reconstruction` or
    `recognition`;
  - `claim_exceeds_elicited_demand`;
  - `variant_changes_demand_unclaimed`: a sentence task whose low-verbal
    variant narrows to a word or selection, only where language is the
    construct.

  All 36 seed packs and 14 starter packs were scanned. The 24 findings got
  honest claims. Examples:
  - `writing-k-ind-03` → `reconstruction`.
  - `speech-6-ind-03` LOW_VERBAL → `recognition` (connector selection).
  - `stem35-ind-01` → `reconstruction` (the steps are listed in the prompt).

  The tutor-svc planner now leads independent segments with activities that
  don't supply their answer, and labels a reconstruction-only segment as
  such.

## 10. Fixtures

- `docs/learning-experience/task-support/fixtures/*.json`: **generated** from
  the real contracts (client projection, scorer, content keys) by `pnpm
  --filter @aivo/learning-svc task-support:fixtures`. The drift guard is
  `tests/task-support-coverage.test.ts`.
  - One full word-problem example, one sentence-construction example and one
    tense example.
  - Connector-only, outside-rubric generation, dictation-uncertain,
    unconfirmed handwriting and after-model cases.
  - Spanish accent, the companion-agreement math case, and invalid
    smuggling/method cases.
- `docs/learning-experience/task-support/envelopes/*.json`: **captured from
  the real routes** against real Postgres. Command:
  `TASK_SUPPORT_CAPTURE_DIR=… tsx --test tests/task-support-runtime.test.ts`.
  Ids and timestamps are scrubbed. Covers:
  - prepare's bound step;
  - every answer refusal (400/409/422);
  - incorrect → retry, replay, correct-but-supported;
  - needs-clarification, scorer-unavailable → recovery, connector-only, item-not-approved;
  - draft saved / replayed / conflict / stale cursor, and the GET resume payload;
  - task-support access / cue / model / replay / unknown;
  - the summary rollup, the adult evidence view (and the learner-token 403), and capabilities.

## 11. Coverage matrix and gaps

[task-support/coverage-matrix.md](./task-support/coverage-matrix.md) is
generated (JSON beside it). It covers all 16 subjects; every explicit
subject × family × band × language cell with its state, demands, methods and
missing methods; and word-problem structures × unknown positions. It also
lists the explicit gaps. Every cell is `practice_only` or
`awaiting_reviewed_content`, because **no item is approved**.

Content set: `services/learning-svc/src/services/task-support/content-*.ts`.
There are 21 items: 9 word problems, 5 English sentence items, 4 English
tense items, and 3 Spanish (2 tense, 1 word order). All are `in_review`,
authored by `engineering:task-support`, with no reviewer named.

## 12. Operator procedure

1. **Migrate:** `pnpm --filter @aivo/db run db:migrate`. This applies
   `0331_task_support_evidence` (two nullable columns plus an index). The
   down is `drizzle/down/0331_task_support_evidence.down.sql`, which is
   lossy and exported first (`destructive-exports.json`).
2. **Load content:** `DATABASE_URL=… pnpm --filter @aivo/learning-svc
   task-support:seed`. It validates every item, then inserts `in_review`
   rows idempotently.
3. **Review:** a qualified reviewer (not the author) approves each item
   through `POST /api/learning/domain-items/:id/approve`. The validator
   re-runs at that step.
4. **Check:** `GET /api/learning/task-support/capabilities` per scope. Only
   `usable` cells bind.
5. **Enable:** set `AIVO_FEATURE_TASK_SUPPORT_BINDING=true`. It is in
   `infra/k8s/base/enterprise/feature-flags-configmap.yaml` and defaults to
   `"false"`.
6. **Restore prior behaviour:** set the flag back to `false`, or set
   `AIVO_KILL_TASK_SUPPORT_BINDING=true`. New lessons stop binding. Sessions
   already bound keep their drafts, supports and receipts. Retire an item to
   stop it binding anywhere.

## 13. Version compatibility

- Every new field is optional and additive. Old sessions, verdicts and
  summaries parse unchanged.
- New semantics apply only to steps whose `domainTask.schema` is a
  task-support schema. Every other domain response keeps D02/§A behaviour.
- The web-local (PGlite) runtime has no task-support scorer. A task-support
  response there records as an unscored domain response (`scorer_pending`).
  That is honest, but it is not equivalent.
- Clients must treat a missing `taskEvidence` as "no task-support claim".

## 14. Tests and commands (executed in this session)

Local Postgres 16 was migrated with `pnpm --filter @aivo/db run db:migrate`
(including 0331).

| Command | Result |
|---|---|
| `pnpm --filter @aivo/lesson-shell exec vitest run` | 38 files, 445 tests passed (includes the new `task-support-scoring.test.ts`, 53 cases) |
| `pnpm --filter @aivo/content-pack exec vitest run` | 11 files, 329 tests passed (includes `evidence-claims.test.ts`); seed registry valid with the new rule |
| `pnpm --filter @aivo/feature-flags exec vitest run` | 138 passed |
| `DATABASE_URL=… tsx --test tests/*.test.ts src/routes/__tests__/*.test.ts evals/__tests__/*.test.ts` (learning-svc) | 778 / 778 passed against real Postgres on the final tree, including `task-support-runtime.test.ts` (4 DB cases) and `task-support-coverage.test.ts` (6) |
| `tsx --test tests/task-support-coverage.test.ts` (learning-svc) | 6 / 6 |
| tutor-svc planner suites (`agent-learning-plan`, `starter-content-packs`, `curriculum-coverage-gate`, `learning-plan-route`, `replan-route`) | 76 / 76 |
| `node packages/db/scripts/generate-down-migrations.mjs --check` | OK (349 migrations) |
| `node scripts/ci/db-certification.mjs check-manifest` | OK (`task-support-runtime.test.ts` registered, minCases 4) |
| `node scripts/ci/check-flag-parity.mjs` | OK (49 flags) |
| `tsc --noEmit` for lesson-shell, content-pack, db, feature-flags, learning-svc, tutor-svc, admin/assessment/family/identity/integration/tenant-svc, level-transforms, stage-engine, tutor-capability-packs, tutor-runtime | clean |

Environment limits, reported rather than claimed as passing:

- `packages/db` `learning-migration-compatibility.integration.test.ts` needs a
  container runtime. It fails identically on the untouched base.
- `problem-session-svc` typecheck needs an unbuilt `@aivo/audit-svc`. This
  is pre-existing.
- `apps/mobile` dependencies are not installed here.
- No browser, native or device run was done.

These tests prove contract and route behaviour on synthetic learners.
**They do not show learning efficacy or production behaviour.**

## 15. Remaining qualification gaps (for Prompt 3 and the content owners)

1. **No reviewed curriculum.** All 21 items are engineering-authored and
   `in_review`. Every capability state is `practice_only` until a named
   reviewer approves items.
2. **Binding reach.** Binding needs the lesson's own `skillCode` to match an
   item's alignment. Generated lessons carry `ccss-*` codes that match. Most
   authored templates (`K.OA.A.5`, `3.NF.d`, …) do not, so they bind
   nothing.
3. **Entry paths not wired.** Homework (including photo/OCR word problems:
   "treat unconfirmed OCR as an interpretation problem") and teacher
   assignment entry don't bind task-support items yet. The tutor-svc agentic
   session path doesn't use them either.
4. **Unqualified scoring.** Free-text generation has no qualified open-response
   scorer. Anything outside the reviewed patterns is `needs_review`, and goes
   to adult review only when the item's `scoringMode` is `adult_review`.
   Number-line, table and object representations are `uncertain`.
5. **Spoken inflection.** No verbatim ASR is qualified, so dictated tense and
   agreement are always `uncertain`. This is by design.
6. **Language scope.** Lexicons, meaning checks and patterns exist for `en`
   and `es` only. Spanish is limited to the item bank's stated scope. Other
   languages are an explicit `unavailable_language`.
7. **Structures.** `rate` has no item. Fraction operations, ratio/proportion,
   percent and algebraic systems are declared unsupported.
8. **Transfer.** No item claims `transfer` yet. Delayed review is the
   existing mastery-svc `next_review_at` on the observation. No transfer-item
   scheduling exists.
9. **Cross-domain recommendations.** These are computed on read. They are
   not persisted and never applied automatically.
10. **Web-local runtime.** It doesn't score task-support schemas (§13).
11. **No device evidence.** No browser, native, accessibility or device
    journeys have run. That is Prompt 2 / Prompt 3.
12. **Offline.** Offline learning packages (E4) do not carry task-support
    items. Drafts are server-side session state. A client may keep a local
    draft while disconnected and PUT it on reconnect with its `baseRevision`;
    `draft_conflict` then protects newer server work.
13. **Attempt-row payload.** The attempt event row keeps storing the raw
    `domainResponse`, as every domain response already does. Telemetry and
    metrics carry codes only, never learner text.

## 16. Notes for the frontend (Prompt 2)

- Render task-support steps from `domainTask.schema` ∈ `TASK_SUPPORT_SCHEMAS`.
  Do not show `StepActivity`'s "Got it" for them; that acknowledgement is
  recorded as "not attempted".
- Always send `taskBinding`. On `409 stale_task_binding`, GET the session and
  re-bind. Never resend the stale body.
- Save drafts with `PUT task-draft` and `baseRevision`. Restore them from
  `GET …/:sessionId` → `taskSupport.drafts[stepId]`.
- Request supports only through `POST task-support`. Never infer a support's
  class; render `assistance.kind` / `supportClass` only for adults.
- Chips need stable **instance** ids. Repeated words are separate chips.
  Insertion, removal, reorder and undo are client-side; submit the ordered
  instance ids.
- Never grade client-side. Show correct, wrong, stars or mastery only from a
  server receipt. A pending offline submission is not a result.
- Do not show `payload.model` on an item that has none. Don't add a
  verb/model hint unless the learner requested it through the support route.
- Use `step.taskUnderstanding` anchors for highlights and "what is it
  asking?" in any subject. Never rewrite the prompt text.
- Respect `payload.readAloud`. When it is `"not_permitted"` (the construct
  is reading itself), never offer read-aloud for that task, including the
  shell's generic read-aloud control. When it is `"permitted"`, read-aloud
  is access: request it through the `read_aloud` support so the receipt
  records the access condition.
- Adults: `GET /api/learning/task-support/learners/:id/evidence`. Phrase the
  demand rows as "chose the form", "rebuilt a model", "built with a frame",
  "made their own sentence" and "used it somewhere new". Keep uncertainty
  visible.
