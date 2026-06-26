# Rollback & Recovery Runbook

> **Status (2026-06-26):** Implemented for the CI-built frontends
> (`rollback.yml`) and statically validated. Live execution pending the
> environment kubeconfig secrets.

## Implemented workflow (`rollback.yml`)

`workflow_dispatch` inputs: `environment` (staging|production), `target`
(`web-learner` | `web-help-center` | `both`). It:

- binds to the chosen GitHub **Environment** (production needs reviewer approval);
- shares the `deploy-<environment>` **concurrency group**, so a rollback can
  never race an in-flight deploy;
- runs `kubectl rollout undo` then `kubectl rollout status --timeout=300s` for
  each target — **fail closed**: if any undo or its health verification fails,
  the job fails. It never warns-and-finishes-green.

For digest-level rollback (pin a specific previous digest rather than the
previous ReplicaSet), re-run `Deploy — Production` with an earlier
staging-certified `git_sha`.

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
