# Runbook — baseline runs, finalize fails ("We couldn't build the learning profile")

The learner finished every item, the answers are saved item-by-item, and the
final step failed. **Never ask the learner to repeat the assessment.** The
session is designed to be finalized idempotently: identify the failure class,
repair the environment or data, and retry the SAME session (or let the
reconciliation worker retry it).

## 1. Classify the failure from the client

The mobile/web clients now render a typed state with a sanitized support
reference (`AIVO-BL-…` from the server, else `AIVO-SVC-<status>`):

| Response | Meaning | Recovery |
| --- | --- | --- |
| `409 baseline_prerequisites_incomplete` | Pinned readiness policy no longer satisfied | Contributors resolve required inputs; retry re-checks the gate |
| `409 bank_integrity_error` | Frozen item-bank/session snapshot mismatch | Support escalation — never restart silently |
| `409 baseline_grade_unresolvable` | Enrolled grade can't anchor a profile | Set the learner's grade; retry the same session |
| `401` | Access session expired | Sign in again |
| `403` | Adult not authorized for the learner/session | Switch accounts |
| `404` | Learner or session not found | Support escalation |
| `500 finalize_failed` | Transaction rolled back (retryable) | §2 below |
| `502/503` | assessment-svc/BFF unavailable | Retry later |

## 2. `500 finalize_failed` — operator investigation

Search assessment-svc logs in a ±10 minute window around the device timestamp
for:

```
baseline_finalize_transaction_failed
BASELINE_FINALIZE_BLOCKED
baseline_finalize_refused_unresolvable_grade
baseline_finalize_failed        (bank integrity)
```

`baseline_finalize_transaction_failed` now carries the fields that answer
"which write failed":

```
request_id · session_id · learner_ref (hashed) · stage · sqlstate ·
constraint · table · build_sha · ref (AIVO-BL-…)
```

`stage` is one of: `readiness_recheck, readiness_snapshot, learner_profile,
adaptive_profile, curriculum_alignment, profile_change, mastery_seed,
clone_job, session_finalize, outbox, audit`. Prometheus:
`baseline_finalize_failure_total{stage=…}` and
`baseline_finalize_outcome_total{outcome=…}`.

Never log or paste the learner's name, school, parent email, or item
responses.

## 3. Database first — this exact class has happened before

A prior production incident had this same shape: baseline runs, finalize 500s,
root cause was partially-applied / mis-journaled migrations (RLS policies,
triggers, functions). Treat database object drift as the FIRST hypothesis:

```bash
# read-only: verifies every finalization table/column, flags RLS-without-
# policies wedges, and checks the drizzle journal against this database
DATABASE_URL=… pnpm --filter @aivo/db run verify:finalize-objects

# full journal heal (plan first, then apply after review)
DATABASE_URL=… node packages/db/scripts/backfill-drizzle-journal.mjs
DATABASE_URL=… node packages/db/scripts/backfill-drizzle-journal.mjs --apply --heal-gaps
```

## 4. Inspect the canonical rows

```sql
SELECT id, learner_id, status, finalized_at, requirement_set_id,
       started_at, updated_at
  FROM adaptive_baseline_sessions
 WHERE learner_id = :learner_id
 ORDER BY started_at DESC LIMIT 5;

SELECT can_start, can_finalize, blockers, trigger, created_at
  FROM baseline_readiness_snapshots
 WHERE baseline_session_id = :session_id
 ORDER BY created_at DESC;

SELECT id, profile_version, review_status, created_at
  FROM learner_adaptive_profiles
 WHERE learner_id = :learner_id
 ORDER BY profile_version DESC;
```

Expected shape of a failed-but-recoverable session:

```
adaptive_baseline_sessions.status       = completed
adaptive_baseline_sessions.finalized_at = NULL
learner_adaptive_profiles               = no new revision
answers                                 = preserved
```

## 5. Recovery

After the environment is repaired, either:

- the parent presses **Try again** (same session; finalize is idempotent), or
- the reconciliation worker (`baseline-finalize-reconcile`, every 5 minutes,
  10-minute grace) retries automatically. It re-checks readiness policy,
  never re-scores answers, and can't duplicate profile revisions.

Backlog probe: `GET /internal/outbox-backlog` (service token) now includes
`unfinalizedBaselines: { pending, oldestUpdatedAt }`.

Success is verified end-to-end: finalize answers 200 only when the
`learner_profiles` upsert AND a `learner_adaptive_profiles` revision
committed, the revision read back inside the transaction, and
`finalized_at` was set — and the response carries
`adaptiveProfileId / adaptiveProfileVersion / finalizedAt`. The mobile client
additionally verifies a profile revision by read-back before advancing to
Brain Review.
