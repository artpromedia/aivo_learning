# Runbook — data-plane incident response

Scope: suspected wrong-learner data, authorization/scope leak, corrupted
read model, duplicate observations, or an agent output that should have been
blocked. Severity default: any child-data exposure is P0.

## Triage (first 15 minutes)

1. Classify: exposure (who saw what), integrity (what was written), or
   availability. Capture correlation ids from the report.
2. For exposure: pull the audit trail for the affected learner(s) — every
   child-level read is audited (drilldowns audit BEFORE render, so the trail
   is complete even for aborted renders). Identify actors, roles,
   relationship bases, purposes.
3. For integrity: identify the write path. Only iep-svc writes `sped_*`;
   any other writer is itself a P0 finding (file it, then contain).

## Containment

- Exposure via a projection bug: disable the affected read-model route
  (feature flag), not the whole service. Parent/teacher/provider
  projections are separate routes by design.
- Suspect agent output: tenant kill switch for model turns (see
  model-failure.md); the turn records hold the full envelope + policy
  verdicts for review.
- Integrity: pause the outbox consumers for the affected family
  (dead-letter is safe: replay recovers), snapshot the affected rows, then
  remediate through governed paths — corrections append with lineage;
  NEVER update/delete legal-record rows in place. If a version was created
  from bad inputs, void it through supersession (records preserved), never
  by row deletion.

## Legal-record obligations

- Exposure of IEP records may trigger FERPA/state breach duties: notify the
  district's designated officer with the audit extract (who/what/when/basis)
  the same day. The parent/eligible-student access log will show the
  exposure to the family if they request it — never scrub it.
- Do not communicate legal conclusions; provide facts and the audit trail.

## Recovery & follow-up

- Replay dead-lettered events after the fix; verify consumer dedupe kept
  observations exactly-once (`sped_event_consumers`).
- Re-run the affected read-model rebuilds; verify against canonical rows.
- Post-incident: add the failure mode to the evaluation corpus or CI gates
  (a leak class without a gate is an open action item), update
  GAP_LEDGER.md, and file the incident record with scorecard bindings
  (SHA, model, prompt, pack versions) if the agent was involved.
