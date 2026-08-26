# Activation v2 — analytics event map

Pipeline: none (repo convention — code-owned ring, crash breadcrumbs, test
assertions; see `src/navTelemetry.ts`). Implementation: `analytics/events.ts`.
PII policy is structural: the payload type admits only the keys below — child
names, assessment answers, diagnoses, IEP data and learner free text cannot be
captured by construction.

| Event | When | Payload |
| --- | --- | --- |
| activation_step_viewed | screen mount | step |
| activation_step_completed | step commit | step, elapsedMs |
| activation_consent_granted | server grant confirmed | policyVersion, aiAllowed |
| activation_consent_declined | decline tap | stage: coppa \| ai |
| activation_consent_reaffirmed | G1 re-grant | policyVersion |
| activation_snapshot_answered | answer submit (index only, NEVER the value) | questionIndex |
| activation_snapshot_saved_for_later | save & exit | questionIndex |
| activation_preview_result | poll terminal | status, waitedMs |
| activation_plan_viewed | plan mount | placement: "after_preview" |
| activation_plan_resolved | server-confirmed outcome | plan, rail, outcome |
| activation_handoff_started | parent starts session | — |
| activation_gate_result | gate attempt | method, passed |
| activation_first_session_done | recap mount | skipped |
| activation_resumed | cursor/projection resume | step, source |
| activation_blocked | guard fired | reason: offline \| consent_stale \| backend \| auth_expired |
| activation_duplicate_learner | G2 detect/resolve | resolution? |

## Funnel definitions (for the ring's test assertions)
- **Time-to-preview** = welcome `step_viewed` → `preview_result{status:ready}` — budget < 4 min.
- **Time-to-first-activity** = welcome → `first_session_done{skipped:false}` — budget < 5 min.
- **Value-before-plan** = `plan_viewed` must always be preceded by a `preview_result` in the ring.
