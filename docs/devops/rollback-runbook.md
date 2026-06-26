# Rollback & Recovery Runbook (TARGET DESIGN — not yet implemented in CI)

> **Status:** No rollback workflow exists as of 2026-06-26. This is the required
> contract for the rollback job when the CD pipeline is built.

## Contract

- A rollback **fails visibly** if any requested component fails to roll back. It
  must **not** print a warning and exit green.
- Rollback targets the **previous immutable digest** (from the prior release
  manifest / `helm history`), never a floating tag.
- Database changes prefer **roll-forward recovery**. A migration that makes
  application rollback unsafe must be flagged at author time (expand/contract)
  and is never auto-reverted destructively.

## Per-target rollback

| Target | Mechanism | Fail-closed check |
|---|---|---|
| Single service | `helm rollback <release> <prev-rev>` or Argo `kubectl argo rollouts undo` | `kubectl rollout status` must succeed |
| Multiple services | iterate; **abort the whole job on first failure** | aggregate must be all-green |
| Frontend (web-v2 / help-center) | redeploy previous digest | health marker matches previous SHA |
| Config / ingress | revert manifest revision | synthetic host check passes |
| Database | roll-forward; do **not** auto-revert | manual approval required |

## Evidence to record per rollback

previous image digest · previous Helm revision · previous config version ·
migration compatibility · initiator · approver · result.

## Recovery testing

Backup restore (`infra/backup/verify-restore.sh`,
`infra/backup/restore-verify-cronjob.yaml`) must be exercised in a
**non-production** namespace before being relied on. This was not executed in
the audit (no cluster access) and is a blocked verification.
