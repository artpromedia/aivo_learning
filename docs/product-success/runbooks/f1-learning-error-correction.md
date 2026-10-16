# Runbook — F1 learning-error correction and content/scorer recall

Owner: learning platform (learning-svc) with mastery-svc as the evidence owner. Contract: [feature-contracts.md § F1](../feature-contracts.md#f1--learning-error-correction-and-recall).

## When to open an incident

A served content version, generated script, grading rubric or scorer version is found to have graded learner responses incorrectly. Examples: an answer key inverted on a check beat (`content_version`), a defective generated lesson (`generated_script`), a rubric that mis-scored a response kind (`rubric_version`), a scorer model that mis-scored (`scorer_version`).

Do **not** open an incident for: a learner disputing a correct grade (use the existing teacher workflow), a safeguarding concern (existing safety process), a content quality issue with no grading impact (content CMS review).

## Lifecycle (operator steps)

1. **Identify** — `POST /api/learning/corrections/incidents` with the exact `affectedRef`, the serving window, the reason and (ideally already) the `authoritativeRefs` (corrected keys, replacement version, approval reference). Status `identified`. Replay-safe on `incidentKey`.
2. **Impact preview** — `POST …/impact-preview` (dry run). Read `coverage`: a `partial` report hit the scan cap and must be re-run with a larger `scanCap` before any claim of complete coverage. Counts separate `knownAffected`, `uncertainLineage`, `alreadyCorrected`, `unaffected`. Review `impact-records?classification=uncertain_lineage` — these cannot be auto-corrected and need a human decision.
3. **Quarantine** — `POST …/quarantine` with a `replacementRef` where one exists. From this moment new sessions never receive the scope (409 `content_quarantined`), resumed clients see `contentStatus.quarantined = true` and the client revalidation endpoint answers `quarantined` with the `savedWorkPolicy`. Already displayed offline content is **not** erased; completions against it are saved as work without scoring evidence.
4. **Adjudicate** — `POST …/adjudications` with one entry per piece of evidence: `retract` (never count), `correct` with `corrected.correct` (re-graded truth) or `null` (truth unknown ⇒ routed to review), `annotate`, `uphold`. Requires `authoritativeRefs`. Original attempts are never modified.
5. **Recompute** — `POST …/recompute`. The job delivers each learner's adjudications to mastery-svc, which replays the (learner, skill) log from the cold-start prior and rewrites canonical mastery; receipts: `retracted`, `recomputed`, `review_required`, `failed`. Resumable: a failed pass keeps its checkpoint; `POST /jobs/:id/run` re-runs; a `dead_letter` job is replayed with `{ replayDeadLetter: true }` after fixing the cause.
6. **Reconcile** — `POST …/reconcile`. Re-derives learning-svc projections (gradebook subject entry from the re-folded brain projection; receipts `recomputed` / `skipped_unaffected` / `review_required`) and announces the correction to recommendation-svc (outbox `learning.evidence_corrected`) which supersedes stale findings, withdraws undecided recommendations and suppresses their notification tasks. **Applied** recommendations, accommodations, approvals and teacher grades are never touched.
7. **Close** — `POST …/close` with a `closureReason`. Refused while any job is incomplete; refused while `review_required` receipts exist unless `acknowledgeReviewRequired: true` (the review is routed, not dropped). Lifts the quarantine.

Every step is audited (`CORRECTION_*` events, hash-chained). Refused executions are audited as `CORRECTION_EXECUTION_REFUSED`.

## Explaining to adults

`GET …/explanation?learnerId=` gives a guardian/teacher/caregiver with an active relationship a child-neutral explanation for ONE learner (affected or not, which skills were recomputed, whether a human review is pending). It never names other learners and never blames the child. Use the incident's `adultExplanation` to customise the wording.

## Monitoring

- `learning-correction-jobs` cron (every 60 s, advisory-locked) drives pending jobs; a `partial` tick means a job failed or dead-lettered.
- Incident list: `GET /api/learning/corrections/incidents` — any `recomputing`/`reconciling` incident older than a day needs a look.
- Active quarantines gauge: `activeQuarantineCount` (quarantine.ts) — long-lived quarantines mean an incident is stuck.

## Rollback

Migration `0310` is additive; its down file drops only the new tables. Cancelling an incident (`POST …/cancel`) lifts its quarantines. A completed recompute can be reversed only by a new incident that adjudicates `correct` with the previous truth (the ledger keeps both).

## Local verification

```
# mastery-svc owner replay (SQLite)
cd services/mastery-svc && python -m pytest -q tests/test_recompute.py
# learning-svc lifecycle on real Postgres
cd services/learning-svc && DATABASE_URL=postgres://… INTERNAL_SERVICE_TOKEN=test-internal-token npx tsx --test tests/f1-learning-corrections.test.ts
# recommendation-svc owner supersede
cd services/recommendation-svc && pnpm exec vitest run src/__tests__/internal-evidence-corrections.test.ts
```
