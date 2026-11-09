# Child-Profile Adaptive Teaching — wire contract for the frontend (Prompt F handoff)

Owner of this contract: backend + routing (Prompts B/R). Consumer: web + native
(Prompt F). Every field below is served by `learning-svc` today on branch
`claude/zen-curie-rxuemn`; types live in `@aivo/lesson-shell`
(`PrepareLessonResponse`, `AdaptiveShellLedger`) and `@aivo/pedagogy`
(`LearnerSignal`, `AdaptiveActionKind`, `ConceptResolution`). All examples use
**synthetic** learners and ids.

Ground rules for the UI (from the pack, restated as wire facts):

- The server decides every action, score, mastery effect and grade-related
  label. The client renders `learnerMessage` / `support.text` /
  `replacementSteps` verbatim and never invents a success state.
- `servingQualification`, `profileStatus`, `reasonCodes`, `policyVersion`,
  `adultExplanation`, `blockingChecks` are **adult/operator data** — never
  learner copy.
- Access (read-aloud, response-method change, break) is never shown or
  counted as a hint. Instructional support (another way, break it down,
  show me, try with me) is.

---

## 1. Concept intake — `POST /api/learning/learners/:learnerId/concepts/resolve`

Body: `{ "text": string (≤200 chars), "tutorSlug"?: string }`. The text is
untrusted task content; it is matched, never followed.

**Resolved** (`"plant and animal cells"`, tutor `spark`):

```json
{
  "status": "resolved",
  "registryVersion": "concept-registry/2026-10-19.1",
  "matchedPhrase": "plant and animal cells",
  "concept": {
    "conceptId": "science.cells.plant-animal",
    "label": "Plant and animal cells",
    "subjectKey": "science",
    "reviewStatus": "draft_pending_review",
    "hasReviewedContent": false,
    "contentAvailable": true,
    "contentUnavailableReason": null,
    "objectiveRefs": [{ "framework": "NGSS", "code": "MS-LS1-2", "gradeBand": "6-8", "applicability": "illustrative" }]
  },
  "entryCheck": { "available": true, "domain": "science", "conceptId": "science.cells.plant-animal", "policyVersion": "EC-SCI-CELLS@v1", "bound": 6 },
  "next": { "action": "prepare_lesson", "tutorSlug": "spark", "conceptId": "science.cells.plant-animal" }
}
```

`objectiveRefs[].applicability: "illustrative"` must never be rendered as
"your school's standard".

**Ambiguous** (`"cells"` in Spark) — show the question and the options;
nothing durable changed:

```json
{
  "status": "ambiguous",
  "question": "Which one do you mean?",
  "options": [
    { "conceptId": "science.cells.plant-animal", "label": "Plant and animal cells", "subjectKey": "science", "clarificationLabel": "Cells in living things (plants and animals)" },
    { "conceptId": "science.electricity.battery-cells", "label": "Battery cells and circuits", "subjectKey": "science", "clarificationLabel": "Cells in a battery or circuit" }
  ]
}
```

Picking an option = calling `resolve` again with the option's label (or
preparing directly with `conceptId` when `contentAvailable`).

**Unresolved** — honest "not yet"; a coverage request was recorded
(tenant-scoped, no learner identity):

```json
{
  "status": "unresolved",
  "reason": "no_mapping",
  "coverageRequest": { "id": "…", "status": "open", "requestCount": 1 },
  "otherDomainOptions": [],
  "learnerMessage": "I don't have a lesson on that yet. I've asked for one to be made."
}
```

`reason: "outside_tutor_domain"` → `otherDomainOptions` names the sense in
another tutor (e.g. spreadsheet cells → Pixel). `400 concept_request_invalid`
for empty/oversized text.

---

## 2. Prepare — `POST /api/learning/lesson-shell/prepare`

New optional body field: `"conceptId"` (from §1). Server re-validates it.

New response fields on `status: "ready"` (all optional/additive):

```json
{
  "servingQualification": { "status": "unqualified_practice", "cellState": "unsupported", "blockingChecks": ["objective_equivalence"] },
  "profileStatus": "approved",
  "concept": {
    "conceptId": "science.cells.plant-animal",
    "label": "Plant and animal cells",
    "bundleId": "bundle.science.cells.plant-animal",
    "reviewStatus": "draft_pending_review",
    "diagrams": [
      {
        "id": "plant-cell-model",
        "kind": "plant_cell_model",
        "title": "Model of a plant leaf cell",
        "modelDisclaimer": "This is a model of a leaf cell. Real plant cells vary — root cells, for example, usually have no chloroplasts.",
        "labels": [
          { "id": "wall", "label": "Cell wall", "description": "Stiff outer layer; support and shape", "revealOrder": 1 },
          { "id": "membrane", "label": "Cell membrane", "description": "Just inside the wall; controls what goes in and out", "revealOrder": 2 }
        ],
        "accessibleDescription": "…full description naming every part…",
        "checkSafeDescription": "…description that names NO part (use on independent checks)…"
      }
    ]
  },
  "planVersion": 0
}
```

Diagram rendering rules (F3): render with code/vector shapes keyed by
`kind`; reveal labels in `revealOrder`; always show `modelDisclaimer`; on a
step with `isCheck` use `checkSafeDescription` for alt text and do **not**
reveal labels.

Resume (`ready` via `resumeSessionId`) additionally returns
`planVersion` (the session's current adaptive version) and
`reconciliation: { profileRevisionChanged: boolean, requiredAccommodations: string[] }`
(null for sessions prepared before this release). When
`profileRevisionChanged` is true, apply the listed required accommodations
— never the stale set.

### New / changed states (map to existing envelopes)

| Situation | Wire | Learner-safe rendering |
|---|---|---|
| Profile read failed (after one retry) | `503 { code: "profile_temporarily_unavailable", retryable: true, state: "preparing", languageState }` | "Getting your lesson ready…" + retry; no technical detail |
| Consent withdrawn / expired | `200 { status: "missing_brain", stateContext.reason: "consent_withdrawn" \| "consent_expired" }` | adult-action screen |
| Guardian requested profile changes | `200 { status: "missing_brain", stateContext.reason: "guardian_changes_requested" }` | adult-action screen |
| Draft concept content not allowed here | `200 { status: "empty_curriculum", stateContext.reason: "concept_content_pending_review", conceptId }` | "This lesson isn't ready yet" |
| Concept has no content | `200 { status: "empty_curriculum", stateContext.reason: "concept_content_unavailable", conceptId }` | same; never redirect to another lesson |
| Unknown concept | `404 { code: "concept_unknown" }` | — |
| Concept belongs to another tutor | `409 { code: "concept_outside_tutor_domain", conceptSubjectKey }` | offer the right tutor |
| Contract refused under an enforcing policy | `200 { status: "empty_curriculum", stateContext.reason: "objective_unverified", failedChecks, blockingChecks }` | "This lesson isn't ready yet" |

Homework (`mode: "homework"`) now returns `lessonGoal`, `profileStatus`,
`servingQualification` and `planVersion` like a lesson.

---

## 3. Adaptive actions — `POST /api/learning/lesson-shell/:sessionId/adapt`

Body:

```json
{ "signal": "explain_another_way", "stepId": "cl7", "requestId": "adapt-7f3c…", "basePlanVersion": 0, "term": "boundary" }
```

- `signal` ∈ `explain_another_way · explain_again · break_it_down · show_me ·
  read_aloud · try_with_me · ready_to_try · need_break · term_unclear ·
  says_understands · no_response_timeout · input_failure`
  (`incorrect_attempt` is server-only — correctness comes from `/answer`).
- `requestId`: client idempotency key, same charset rule as attempt keys (no
  `:`); retrying the same `requestId` replays the stored result
  (`replayed: true`).
- `basePlanVersion`: the `planVersion` the client last saw.
- `term`: only for `term_unclear` (≤80 chars).

Control → signal mapping (F4): "Explain another way" → `explain_another_way`;
"Explain again" → `explain_again`; "Break it down" → `break_it_down`; "Show
me" → `show_me`; "Read aloud" → `read_aloud`; "Try with me" → `try_with_me`;
"I'm ready to try" → `ready_to_try`; "Take a break" → `need_break`; tapping a
word → `term_unclear`; mic/recognition failure → `input_failure`; a measured
no-response timeout → `no_response_timeout`.

**Structural response** (second "another way" on `cl7`, membrane vs wall):

```json
{
  "accepted": true,
  "replayed": false,
  "revision": {
    "requestId": "adapt-7f3c…",
    "basePlanVersion": 0,
    "newPlanVersion": 1,
    "disposition": "inserted",
    "action": "concrete_example",
    "signal": "explain_another_way",
    "reason": "representation_ineffective",
    "supportClass": "instructional",
    "evidenceEffect": "supported",
    "exposesAnswer": false,
    "targetStepId": "cl7",
    "insertedStepIds": ["cl7~a1-example"],
    "cursorStepId": "cl7~a1-example",
    "returnStepId": "cl7",
    "policyVersion": "adaptive-action-policy/1"
  },
  "support": null,
  "replacementSteps": [ { "id": "cl7~a1-example", "kind": "teach", "…": "…" }, { "id": "cl7", "…": "…" } ],
  "learnerMessage": "Let's look at a real example.",
  "nextActions": null,
  "planVersion": 1,
  "shellState": { "stars": 2, "masteryEst": 54, "…": "…" }
}
```

Apply `replacementSteps` exactly like the `/answer` continuation: they
replace the lesson from the current cursor. The learner returns to
`returnStepId` after the inserted instruction.

**In-place response** (`disposition: "in_place"`): `support: { kind, text }`
and `replacementSteps: null` (alternate explanation, read-aloud script, a
term definition). `access_read_aloud` must read **exactly** `support.text`.

**Other actions**: `response_mode_change` → `nextActions.responseMethods`
lists the permitted methods (offer them; never show "wrong");
`pause` → open the break UI, the cursor is saved; `adult_help` →
`nextActions.options: ["pause","ask_adult"]`, no further reteach is offered
(bounded work); `independent_check` → a fresh item is inserted.
`disposition: "refused"` (`accepted: false`) means no material existed for
that action — show `learnerMessage`, keep the current step.

**Conflicts** (re-read the session, then retry with the new version):

| Status | Body |
|---|---|
| 409 | `{ code: "plan_version_conflict", currentPlanVersion, cursorStepId }` |
| 409 | `{ code: "stale_cursor", cursorStepId, currentPlanVersion }` |
| 409 | `{ code: "lesson_completed" }` |
| 400 | `invalid_signal` (with `allowed`), `invalid_request_id`, `invalid_request` |
| 500 | `{ error: "adapt_not_saved", retryable: true, requestId }` — nothing saved; retry with the same `requestId` |

Evidence effect the UI must preserve: when `exposesAnswer` is true the
current item becomes guided practice server-side (it is never re-presented
as an independent check); `evidenceEffect: "access_only"` changes nothing
about independence.

### Legacy `/event` route (existing clients)

`another_way_requested` keeps its first-request behaviour (serves the stored
alternate, charges one rung; nothing when none exists). **Repeated**
requests on the same item and `explain_again_requested` now return a
DIFFERENT representation as `support.text` (never the same text twice) and
record it; they never change steps under a client that cannot apply
`replacementSteps`. New clients should call `/adapt`.

---

## 4. Concept entry check — existing `/entry-check` routes

`POST /api/learning/learners/:learnerId/entry-check` body gains
`"conceptId"`: `{ "domain": "science", "conceptId": "science.cells.plant-animal" }`.
`session.conceptId` is echoed. The access-check PATCH is unchanged
(`audio: "ok"` → read-aloud available, `modality: "read_aloud"`).

New task projection kind (render with tap/keyboard selection; read the
prompt aloud when `modality === "read_aloud"`):

```json
{
  "taskId": "sc1",
  "kind": "concept_choice",
  "modality": "read_aloud",
  "prompt": "Which of these is made of cells?",
  "options": [
    { "id": "a", "label": "An oak tree" },
    { "id": "b", "label": "A glass marble" },
    { "id": "c", "label": "A metal spoon" },
    { "id": "unsure", "label": "I'm not sure yet" }
  ],
  "unsureOptionId": "unsure"
}
```

Attempts post `{ attemptKey, taskId, choiceId }` as today. "I'm not sure
yet" is a valid response (never shown as wrong). Present it as "Let's see
where to start"; skip/pause stay available. New construct ids needing
labels: `living_things_made_of_cells`, `part_has_function`, `boundary_idea`.
`{ status: "unavailable", reason: "content_pending_review" }` when draft items
may not serve.

---

## 5. Adult read models (F7)

- `GET /api/learning/learners/:learnerId/adaptive/frontiers` — per goal:
  `status` (`clear · diagnose · teach_prerequisite · unresolved ·
  adult_review_recommended`), ordered `frontier[]` (`action: teach|probe`,
  `returnPath`), `unresolvedReferences`, `cyclesDetected`, `budget`. Learner
  callers get 403.
- `GET /api/learning/learners/:learnerId/adaptive/revisions?sessionId=` —
  "what was retaught and why": `action`, `reason`, `supportClass`,
  `evidenceEffect`, `exposesAnswer`, `adultExplanation`, versions. Learner
  callers get 403.

Use these exact labels; never infer "understands cells" from completion.

---

## 6. Agent plan, replan and outcome (platform follow-up PF02–PF06)

`POST /api/learning/lesson-shell/prepare` now returns the `agentic` block on
ready lessons from learning-svc too (it used to come only from the web-local
mirror). Keep treating it exactly as before: open the agent session only on
`available: true` with a `sessionRoute`, send `lessonRunId` = the prepare
`sessionId`. The agent plan is bound to that lesson's own objective; when it
cannot be, the session opens with no plan — never show a plan goal the
lesson does not teach.

The tutor-svc agent routes changed shape in the follow-up pack; the full
request/response fixtures and every typed error are in
[platform-promise-followup-oct-2026.md §3](./platform-promise-followup-oct-2026.md#3-contracts-fixtures-typed-errors-and-version-rules).
What the UI must do with them:

- **Response methods.** Offer only a segment's `responseMethodOptions`; they
  are already the intersection of what the item accepts and what this learner
  can use. An empty set never reaches the client — the server refuses or
  replans instead. Let the learner choose among them; never add one.
- **Replan.** Send your own `requestId` and the `basePlanVersion` you rendered.
  Render the returned segment (`activityRefs`, `representation`, `supports`)
  and move the cursor to `cursorSegmentId`. `changes` lists only what really
  changed — show "here's another way" only when it contains `activity` +
  `representation`/`response_method`/`prerequisite`. On `plan_version_conflict`
  re-read the plan; on `pinned_content_unavailable` show the recoverable
  "let's start a fresh plan" state; a `refused` revision is not a success.
- **Mastery summary (adult views only).** Render each criterion's `status`
  verbatim: `pending` retrieval is "review scheduled", not mastered;
  `unavailable` is "we can't tell yet", not failed. `progress` is the only
  allowed headline (`supported_progress` ≠ "mastered"). Modality rows are
  observations with counts — never "learns best by …".
- **Session end.** Closing a session writes a provisional record; it is not a
  completion or mastery signal.
