# [B17] Ops: Alertmanager routing, env validation in CI, staging network fence, probes and PDBs, backup drill coverage

## Gaps closed
- G-034 (code half) No committed Alertmanager routing (P1)
- G-035 (code half) Credential matrix not validated anywhere; missing vars (P1)
- G-036 (code half) Staging and production share a flat network; staging can reach prod DB (P1)
- G-039 (code half) Backup drill covers one of two chains; web DB excluded; PG major drift (P1)
- G-078 PDB and probe gaps (P2)
- G-045 (code half) `NEXT_PUBLIC_APPLE_TEAM_ID` and Android fingerprints absent from the matrix

## Prerequisites
None. Operator actions that follow this prompt are in `07-launch-checklist.md`.

## Context
Prometheus rules in `infra/prometheus/*.yaml` (~69 alerts) carry `severity: page|ops|triage` and `team` labels, but no Alertmanager configuration is committed; only an example block in `infra/grafana/README.md:105-120`. App-level paging (alerts-proxy-svc → PagerDuty, dead-man's switch `infra/k8s/ops-alerts-external-monitor.yaml`) is real but covers only app-emitted pages.
`scripts/env/check-env.mjs` validates the declared source of truth `docs/devops/environment-credential-matrix.json` (94 production-required entries, 42 `missing`, 7 `unsafe_default`) but runs in no workflow (`package.json:34-37` only). Code reads vars absent from the matrix: `BILLING_PREVIEW_SIGNING_SECRET`, `AI_SVC_TOKEN`, `NEXT_PUBLIC_APPLE_TEAM_ID` (`apps/web/src/app/.well-known/apple-app-site-association/route.ts:53`), Android cert fingerprints (`app-links.ts`).
`networkPolicy.enabled: false` in `infra/helm/aivo-service/values-staging.yaml:380` and `values-production.yaml:486`; `docs/devops/server-inventory.md:55+` says staging pods can reach the production Postgres at 10.0.0.1:5432.
Backups: CNPG barman (`infra/terraform/envs/production/main.tf:71-79`) and pgBackRest (`infra/backup/pgbackrest.sh`) both exist; the drill (`infra/backup/verify-restore.sh`, `restore-verify-cronjob.yaml`) verifies pgBackRest only; `REQUIRED_TABLES` excludes the separate apps/web DB; `pgbackrest.sh:3` says PG16 while the runbook (`docs/devops/production-deployment-runbook.md:153-157`) records PG 15.15.
Raw kustomize workloads (`infra/k8s/base/enterprise/*`, NATS, web apps) have no PDBs; `infra/k8s/base/enterprise/integration-svc-worker.yaml` has no probes.

## Files to read first
1. `infra/prometheus/*.yaml`, `infra/grafana/README.md`
2. `scripts/deploy/configure-pagerduty.sh`, `infra/k8s/ops-alerts-external-monitor.yaml`
3. `scripts/env/check-env.mjs`, `docs/devops/environment-credential-matrix.json`, `docs/devops/env-validation-runbook.md`
4. `.github/workflows/ci.yml` (`verify-static`), `deploy-staging.yml`, `deploy-production.yml` preflight jobs
5. `infra/helm/aivo-service/templates/networkpolicy.yaml` (or equivalent), `values-*.yaml`
6. `infra/k8s/base/model-serving-networkpolicy*.yaml` (existing policy pattern)
7. `infra/backup/*`, `.github/workflows/backup-restore-drill.yml`, `backup-restore-bootstrap.yml`
8. `infra/k8s/base/enterprise/*.yaml`, `infra/k8s/web/**`

## Required changes
1. Alertmanager: commit `infra/prometheus/alertmanager/alertmanager-config.yaml` as an `AlertmanagerConfig` CRD (or the kube-prometheus-stack values the cluster uses; detect which from `infra/`). Routes: `severity=page` → PagerDuty (integration key from ESO secret `aivo-prod/pagerduty`), `severity=ops` → Slack ops channel, `severity=triage` → Slack triage; `group_by: [alertname, team]`; inhibit triage when page fires for the same alertname. Add a `Watchdog` always-firing alert routed to the existing dead-man's switch. Add a workflow step (dispatch) that fires a synthetic alert and asserts PagerDuty receipt, extending `ops-drill-alert-routing.yml`.
2. Env validation: add all code-referenced vars missing from the matrix (run a grep for `process.env.` and `os.environ` across services and apps; add those that are required in prod). Wire `node scripts/env/check-env.mjs --inventory` into `ci.yml` `verify-static` (matrix structure, no live env needed), and `--env production --strict` against the rendered ESO key list in `deploy-production.yml` preflight (fail closed; waiver via the existing waiver input pattern).
3. Staging fence: add a default-deny ingress+egress NetworkPolicy for the staging namespace, allowing DNS, intra-namespace, the staging DB endpoint, the staging Redis/NATS, and egress 443 to the internet; explicitly no egress to 10.0.0.1/32 port 5432 unless 10.0.0.1 is also the staging DB (if it is, stop and report: that is a human decision). Do the same for production in audit-only mode (labels and policies committed, `enabled: false` gate) so it can be turned on post-launch.
4. Probes and PDBs: add liveness/readiness to `integration-svc-worker.yaml` (exec or HTTP health on the worker); add `PodDisruptionBudget` (`maxUnavailable: 1`) for every raw kustomize Deployment with replicas ≥ 2; change helm production `podDisruptionBudget` to `maxUnavailable: 1` instead of `minAvailable: 2`.
5. Backups: extend the drill to also verify the CNPG barman chain when that cluster is in use (detect from env), add the apps/web DB to the drill with its own `REQUIRED_TABLES` (`learners` equivalent tables in that schema; read `apps/web/src/server/db/schema`), and align the PG major version in `pgbackrest.sh` and the restore image to the version the runbook records, with a check that refuses to run on a mismatch.

## Constraints
- No secret values committed; only ESO references.
- Do not enable production NetworkPolicies in this prompt.
- Keep `pnpm ci:helm-validate`, `ci:k8s-validate`, `ci:docker-validate` green.
- No new npm dependencies; container images pinned by digest.

## Tests to write
- `scripts/ci/__tests__/alertmanager-config.test.mjs`: every `severity` value in `infra/prometheus/*.yaml` has a route.
- `scripts/env/__tests__/matrix-covers-code.test.mjs`: every required var referenced in code is in the matrix.
- `kube-linter` / `kubeconform` pass on new manifests (existing `ci:k8s-validate`).
- Drill script unit test for version mismatch refusal.

## Verification commands
```
pnpm ci:helm-validate
pnpm ci:k8s-validate
pnpm env:inventory
node scripts/env/check-env.mjs --env production --strict   # expected to fail until D-07 reconciles Vault; report the list
node --test scripts/ci/__tests__/*.test.mjs scripts/env/__tests__/*.test.mjs
pnpm ci:validate
```

## Definition of done
- All verification commands pass except the strict production check, whose failing list is in the report.
- Every alert severity has a committed route; staging cannot open a TCP connection to the prod DB once applied (operator verifies with `kubectl exec ... nc -zv 10.0.0.1 5432`).
- Summary written to `docs/launch-redteam-2026-10-27/CHANGES.md` under `B17`.

## Report back
State what was changed, what was not changed and why, and any new gap discovered while working. Include the strict env check's failing variable list.
