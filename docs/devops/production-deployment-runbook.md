# Production Deployment Runbook (TARGET DESIGN — not yet implemented in CI)

> **Status:** This describes the *intended* canonical promotion path. As of
> 2026-06-26 there is **no GitHub Actions deployment workflow**; cluster rollout
> is performed out-of-band against `infra/`. Treat this as the build spec for the
> CD pipeline, not a description of current automation.

## Principles (non-negotiable)

1. **Build once, promote the digest.** The exact image digest tested in staging
   is the one deployed to production. Never rebuild between environments.
2. **Pin by digest, never `:latest`.** Source of truth is the
   `release-manifest-<component>.json` artifact emitted by `web-image.yml` /
   `help-center-image.yml` (`{ repository, tag: sha-<sha>, digest }`).
3. **Fail closed.** Any required service/frontend rollout failure fails the
   release. No "fail after N" tolerance. No masked migration/smoke failures.
4. **Production is gated** behind a GitHub Environment with required reviewers,
   a verified backup, and a successful staging gate.

## Promotion sequence

```
main build ──> web-image.yml / help-center-image.yml
   │            (sha-<sha> + digest + SBOM + provenance + Trivy CRITICAL gate)
   ▼
release manifest artifact (digest)
   │
   ▼  deploy-staging.yml  (workflow_dispatch or auto on main)
   ├─ resolve digest from release manifest
   ├─ db migrate (pnpm --filter @aivo/db run db:migrate) + advisory lock + backup verify
   ├─ helm upgrade --install --atomic <release> --set image.digest=@<digest>
   ├─ verify rollout (kubectl rollout status, fail-closed)
   ├─ smoke + a11y + host-routing synthetic checks (fail if any required host wrong)
   ▼
   require production Environment approval
   ▼  deploy-production.yml
   ├─ verify backup readiness (fail closed)
   ├─ apply production-compatible migrations (expand/contract)
   ├─ deploy the SAME digest (no rebuild)
   ├─ verify every rollout (fail closed — no N-failure tolerance)
   ├─ non-destructive production smoke + synthetic
   ├─ publish release metadata (SHA, digest, migration version) to Sentry/Grafana
   └─ monitor rollback window
```

## Migration safety (already satisfied at code level)

`packages/db/src/migrate.ts` applies **versioned, journaled Drizzle migrations**
and exits non-zero on failure. The deploy job must call it directly (not
`db:push`), wrap it in a Postgres advisory lock with a lock + statement timeout,
and verify a backup exists before applying. Breaking changes use
expand-and-contract.

## Required GitHub Environment configuration

- `production` environment: required reviewers, deployment branch rule = `main`,
  environment secrets (kubeconfig, registry pull) — never repository secrets,
  never exposed to PR jobs.
- Concurrency group `deploy-production` to prevent overlapping rollouts and
  rollback races.
