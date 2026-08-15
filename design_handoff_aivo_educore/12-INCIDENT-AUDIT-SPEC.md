# Incident & Audit Specification

## Incidents
Types (17): safety regression · PII exposure · cross-tenant concern · prompt-injection breach · curriculum hallucination · invalid action · fabricated tool result · model outage · GPU outage · latency breach · fallback spike · corrupted artifact · digest mismatch · revoked dataset · revoked base · license change · failed rollback.

Record fields: severity (SEV-1..4) · affected model + artifact digest · tutor(s) · tenant count · active-session impact (aggregate; live read or unavailable) · timeline (system vs operator events, UTC) · operator actions (each with receipt ref) · kill-switch state · rollback (target + whether taken) · evidence (trace refs, digests) · resolution · post-incident review ref (required before related traffic raises resume).

Learner-impact language: states continuity ("lessons continued on fallback — no error screens, no fabricated responses"), never euphemism about what degraded.

## Audit
Event fields: actor · role · action (dot-namespaced verb) · target · before · after · reason · timestamp (UTC) · correlation id · receipt ref · signature state. Records immutable, signature-chained; chain-verification status shown in the console header. Human vs service actors distinguished; every production decision traces to a human approver. Export only through the audited export-job queue (no synchronous download). Failed audit delivery blocks further high-risk operations for that operator until acknowledged (opens an ops incident).

States: loading, empty ("Nothing here yet"), unavailable, filtered-empty, stale, permission denied (auditor role always has read).
