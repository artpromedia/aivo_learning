# be-serving — contract notes (section 6)

Everything section 6 names is implemented with the names it gives. The points below are
the places where the contract is silent or where the implemented shape is more specific
than its one-line description. None removes or renames a contract field.

## 1. `GET /api/teacher/curriculum/versions/:versionId/application-status`

Implemented shape:

```ts
{
  versionId: string;
  pacing: { status: "applied" | "pending" | "failed" | "unknown"; receiptId: string | null; appliedAt: string | null };
  scopes: Array<{
    scopeType: string;
    scopeId: string;
    status: "applied" | "pending" | "failed" | "unknown";
    receiptId: string | null;   // contract lists `receiptId` untyped; it is null when no receipt exists
    detail: string | null;      // ADDITIVE, closed vocabulary (below)
  }>;
}
```

- **`scopes[].receiptId` can be `null`.** A live scope whose event brain-svc has not
  durably accepted has no receipt. The scope is still listed (with `pending` or
  `unknown`) rather than dropped, so a missing receipt is visible instead of looking
  like "nothing to apply".
- **`scopes[].detail` is additive.** One of: `fan_out_in_progress`,
  `awaiting_effective_date`, `refresh_failed_retrying`, `refresh_failed`,
  `no_affected_learners`, `assignment_superseded`, `assignment_ended`,
  `stale_event_after_end`, `event_queued`, `event_delivery_failed`, `no_receipt`, or
  `null`. Clients may ignore it; an unrecognised value should render neutral.
- **`scopes` lists live assignments only** (`active` / `scheduled`). A version with no
  live assignment (a draft, or everything ended) answers `pacing.status: "unknown"`,
  `scopes: []`.
- **Roll-up** is worst-first: any `failed` scope → `failed`; else any `pending` →
  `pending`; else any `unknown` → `unknown`; `applied` only when every live scope is
  applied. `pacing.receiptId` is the receipt that decided the roll-up; `appliedAt` is
  the latest scope's applied time and is `null` unless the roll-up is `applied`.
- **No receipt** maps from the publication outbox row: still queued / retrying →
  `pending` (`event_queued`); dead-lettered → `failed` (`event_delivery_failed`);
  delivered or absent → `unknown` (`no_receipt`). A delivered event (the publish
  acknowledgement) is never `applied`.
- **Errors:** 400 invalid id, 401, 403 non-teacher, 404 not found *or not owned* (same
  rule as the other version routes), 503 when the receipt store cannot be read (never a
  fabricated status).

## 2. Tutor agent session open — `rung`, `degradedReason`

`POST /api/tutor/agent/session/open` now returns:

```ts
rung: "full" | "conversation";
degradedReason:
  | null
  | "lesson_run_not_found" | "lesson_plan_not_ready" | "lesson_objective_missing"
  | "lesson_objective_outside_tutor" | "tutor_not_plannable" | "content_unavailable"
  | "plan_unavailable";
binding: {                       // ADDITIVE
  state: "lesson_objective" | "tutor_plan" | "conversation_only";
  planBound: boolean;
  lessonRunId: string | null;
  recoverable: boolean;          // retrying POST …/plan may bind a plan
};
```

- **`rung` values.** The contract names the field but not its values. `"full"` is
  returned only when a learning plan is bound to the session. When none is, the value
  is `"conversation"` — a new word, on purpose: the existing agent *ladder* words
  (`checkpoint`, `deterministic`) describe how often the model is consulted per turn,
  and a session without a plan still starts that ladder at `full`, so reusing
  `deterministic` would be untrue. Per-turn `rung` on `/turn` is unchanged (the ladder).
- **`binding.state: "tutor_plan"`** is tutoring opened without a lesson run (tutor-led
  practice). It is `rung: "full"` and explicitly not a lesson/curriculum claim.
- tutor-svc makes **no class-objective claim**. `lesson_objective` means "the plan
  teaches the objective of the lesson run this session was opened for"; whether that
  lesson is bound / bridge / unbound is the lesson's instruction contract.

## 3. Semantic alignment — `semanticAlignment` on the grounding receipt

"Rejected or marked `unverified`" is implemented as both, by case:

- recognised wrong concept → the script is **rejected** (`grounding_gate_failed`, hard
  gate `objective-alignment`), not cached and not served;
- cannot be judged (objective or content outside the gate's lexicon, non-English, no
  objective text) → the gate is `not-run` and the grounding receipt carries
  `semanticAlignment: "unverified"` (other values: `"consistent"`, `"mismatch"`).

The gate is a deterministic concept-family check (English, maths families). It is a
floor against id-echo, not a model-quality qualification.

## 4. Pacing receipts (migration 0395)

New table `pacing_application_receipts`, written only by brain-svc, read by family-svc.
Stored statuses are `pending | applied | failed | superseded`; `superseded` is never
surfaced as a pacing status (it maps to `unknown` on a live scope). brain-svc's
`POST /api/brain/pacing/internal/curriculum-event` response gains an additive
`pacingReceipt` object; a new service-only
`POST /api/brain/pacing/internal/pacing-receipts/reconcile` runs one reconciliation pass.

## 5. Cross-lane dependency — objective columns

The contract names the wire fields `teacherConstraints` / `sourceAnchor` but not their
storage. Serving reads them from `curriculum_unit_objectives.teacher_constraints`
(jsonb string array) and `curriculum_unit_objectives.source_anchor` (jsonb; `label`,
`page`, `locator` are read, any other key such as `charStart` / `charEnd` is ignored),
through `to_jsonb(row) -> '<column>'` so the query is valid on a database without the
columns (absent column = no constraints, no anchor — never invented).

Checked against the pushed `devin/1794335004-sca-be-ingestion` branch: its migration
0392 adds exactly these two columns, stores the anchor as
`{ label, page, locator, charStart, charEnd }`, and copies a unit's constraint lines onto
each of its objectives — so serving does not read `curriculum_version_units.teacher_constraints`
separately. The two branches have **not** been run together: the serving path is proven
with fixture rows only. The two reads are `fetchObjectiveDetail` in
`services/learning-svc/src/services/instructional-target.ts` and `_unit_objectives` in
`services/brain-svc/src/brain_svc/services/curriculum_resolver.py`.

One tolerance difference: family-svc treats a stored anchor without valid character
offsets as "no anchor"; serving accepts any anchor with a non-empty `label`.
