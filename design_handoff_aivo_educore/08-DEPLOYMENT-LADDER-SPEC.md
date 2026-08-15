# Deployment-Ladder Specification

Stages: Registered → Shadow → Staging → Canary → Production. One column per stage; an empty stage renders an explicit empty card (e.g. "No active shadow" + last completed shadow report ref), never a hidden column.

Per-deployment card fields: model + version · artifact digest · runtime image · GPU pool · replicas · rollout % · eligible tenants · eligible tutors (n of 14; exclusions named) · active sessions (live count or honest unavailable) · p95 latency · throughput · GPU memory · fallback rate · error rate · safety incidents · rollback target (named deployment id) · kill state.

Actions (manage roles only; all guarded): begin shadow · promote to staging · begin canary · increase traffic · halt canary · promote to production · pause · kill · roll back. Kill and roll back are reachable in ≤2 clicks and never blocked by promotion gates.

Promotion modal contract (12 fields): current stage → proposed stage · unmet gates (listed first, red, with measured values) · scorecard ref · soak evidence · incident count · performance SLOs · affected tenants · affected tutors · fallback behavior · rollback target · required approvers (second distinct human) · resulting audit event. Client shows gates; server re-evaluates and refuses independently. Gate exception requires a Release Approver recorded exception (EX- ref) that lands on the receipt.

Rollout semantics: learner-hash admission — raising only adds learners; lowering removes above the new percent at next session open; running sessions always finish. Raising canary to 100% IS the production promotion (no separate action). IEP-class routes ignore canary percent entirely (certified artifact only).

States: loading, empty, unavailable (per-stage read), degraded, paused, killed, rolled_back, awaiting human approval.
