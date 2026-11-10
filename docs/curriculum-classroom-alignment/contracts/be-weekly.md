# be-weekly — differences from CONTRACT.md §5

Everything in §5 is implemented with the contract's names. The points below
are the exact places where behaviour is narrower, wider or more specific than
the contract text.

## Deviations

1. **`expectedRevision` is optional on PATCH and withdraw** (contract: "body
   adds `expectedRevision: number`").
   - Sent → enforced: stale answers 409 `revision_conflict`.
   - Omitted → the request is still served, compared against the revision the
     request itself read (PATCH) and recorded as `revisionBound: false` in the
     plan's `statusEvents` and the audit event. With
     `CURRICULUM_REQUIRE_REVISION=1` (the switch §1 defines for publish) an
     omitted revision answers 428 `{ code: "revision_required" }`.
   - Why: these two routes predate the contract and released clients call
     them without it. `retry` and `resolve-conflict` are new shapes and
     **require** it.

2. **`resolve-conflict` no longer accepts `{ keep: "this" | "existing" }`.**
   That body now answers 400. The contract defines only the two-plan body;
   a one-sided pick cannot carry the other plan's revision, so it is refused
   rather than guessed at.

3. **409 body carries extra fields.** `{ code: "revision_conflict",
   currentRevision, plan }` as specified, plus `error: "revision_conflict"`
   (this service's existing error key) and `planId` (which of the two plans is
   stale, for resolve-conflict). A PATCH that loses the in-UPDATE compare also
   keeps its previous `error: "plan_concurrently_modified", retry: true`.

4. **Extra `needsCorrection.reason` value: `"missing_objectives"`** — a
   readable document (or no document) with no objective lines. The contract
   lists `"extraction_failed" | "missing_week" | …`. Precedence when several
   apply: `extraction_failed` (objectives missing because the file was
   unreadable) → `missing_week` → `missing_objectives`. `missing` still lists
   every missing field.

5. **Objectives carry more than `{ id, orderIndex, text }`**: `sinceRevision`
   (revision the wording first appeared in; `null` for objectives that predate
   ids) and `supersedesId` (the id a reworded objective replaced), next to the
   existing mapping fields.

6. **State transitions bump `revision`**: withdraw and resolve-conflict now
   increment it (they did not before), so a client holding the pre-transition
   snapshot is stale. The plan that is *kept unchanged* by resolve-conflict is
   not rewritten and keeps its revision.

## Additions the contract does not name

- `GET /api/teacher/weekly-plans/:planId` → `{ plan, readOnly }` (the "read"
  of "list/read responses").
- `resolve-conflict` response: `{ plan, keptPlan, otherPlan }` (`plan` is the
  route's plan, as before).
- `retry` response also returns `mapping: { state }` like PATCH.
- `retry` errors: 409 `plan_terminal`, 409 `plan_not_retryable` (a READY plan
  is corrected with PATCH), 422 `plan_has_no_document`, 404 for a replacement
  document the caller did not upload.
- Audit event `WEEKLY_PLAN_RETRIED`.

## Behaviour worth knowing

- **`readOnly` is `false` on every successful read today.** These routes only
  answer callers who hold write authority over the context (class owner, or a
  teacher with a live canonical link to the learner); everyone else gets 404.
  No read-only viewer class (for example classroom co-teachers) was added —
  that would be a new grant of authority, which is not in §5.
- **`inUse`** is true for at most one plan per (context, subject): READY, the
  current date in the plan's timezone inside its week, at least one objective,
  for a LEARNER plan the author still teaches the learner, then the shared
  precedence (`compareWeeklyPlanPrecedence`). For a CLASSROOM context it means
  "served to the class"; a learner with their own plan for that subject is
  served that one instead.
- **A pick settles one pair.** If the kept plan still overlaps a third live
  plan, it stays `CONFLICT` with `conflictWithId` pointing at that plan.
- **Retry does not write `curriculum_documents`.** It re-reads the stored file
  and extracts in memory; the document row stays the ingestion pipeline's.
  Retry keeps what the teacher typed when the extraction yields nothing; lines
  that came from a *replaced* file are dropped.
- **Evidence equivalence policy** (`currentObjectiveForEvidence`): id + wording
  digest → wording (pre-0394 evidence) → position only within the same
  revision. Wording is compared case-, whitespace- and NFKC-insensitively.
  Evidence that matches no current objective is counted as `historical` and
  left on its session untouched.

## Integration notes

- `bridgeDocumentIntoWeeklyPlans(db, documentId, { extractionSource })` must be
  called whenever a document's extraction ends, readable or not; a plan
  created on a pending document waits in `PROCESSING` for it. On a document
  that is still pending the bridge now does nothing (it used to move the plan
  to `NEEDS_CORRECTION`).
- The bridge reads `extractionFidelity`, `extractionOrigin` and
  `extractorVersion` when the row has them (migration 0392) and works without
  them.
- A database migrated to 0394 before 0391–0393 exist will skip those on the
  next `db:migrate` (their journal `when` is earlier). Only affects a local
  database that ran this branch alone; recreate it after the merge.
