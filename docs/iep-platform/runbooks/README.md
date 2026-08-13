# IEP platform runbooks

Operational procedures for the canonical IEP plane (`services/iep-svc`,
`sped_*` tables, the IEP Agent). Every runbook assumes the reader has
operator access, the audit trail is append-only, and **no procedure ever
edits a learner's legal record outside the governed write paths**.

| Runbook | Covers |
| --- | --- |
| [district-migration.md](./district-migration.md) | Vendor/legacy import: dry run → conflicts → apply → receipt → rollback |
| [state-pack-rollout.md](./state-pack-rollout.md) | Importing, conformance-testing, legally reviewing, activating a compliance pack |
| [legal-rule-change.md](./legal-rule-change.md) | Mid-year regulatory change without a code deploy |
| [incident-response.md](./incident-response.md) | Data-plane incidents: wrong-learner data, scope leak, corrupted read model |
| [model-failure.md](./model-failure.md) | ai-svc outage/degradation; deterministic mode; kill switch |
| [source-document-recovery.md](./source-document-recovery.md) | Recovering originals/extractions after storage failure |
| [edfi-upgrade.md](./edfi-upgrade.md) | Ed-Fi data-standard/adapter version upgrades |
| [rollback.md](./rollback.md) | Release rollback and per-tenant cutover reversal without record corruption |
