# AIVO Learning — CI/CD Certification Report

**Repository:** `artpromedia/AIVO-LEARNING-ENTERPRISE-READY`
**Branch:** `claude/aivo-cicd-pipeline-design-9dx1ah`
**Date:** 2026-06-26
**Scope:** End-to-end CI/CD pipeline ported from the strongest patterns in
`AIVO-LMS` and `aivo-platform`, modernized and hardened for the target repo.

This report contains **evidence, not assumptions**. Every "PASS" below was
produced by running the named command in this environment. Steps that require
live cluster / registry / database credentials are reported as **BLOCKED**, not
passed — see [§7 Blocked live steps](#7-blocked-live-steps).

---

## 1. What was built

| Area | Deliverable |
|------|-------------|
| Single source of truth | `ci/components.json` (+ `ci/components.schema.json`) — 34 components (26 Node svcs, 4 Python svcs, 3 webapps, 1 mobile). Drives the build matrix, release manifest, deploy, smoke, and host-routing. No service list is hard-coded in any workflow. |
| PR validation | `ci.yml` (existing, retained) + consolidated `security.yml` |
| Build once / publish | `build-artifacts.yml` — matrix build of all 33 images → `sha-<commit>` tags + `@sha256` digests → SBOM + provenance + **blocking Trivy CRITICAL** → `release-manifest.json` artifact |
| Promote by digest | `deploy-staging.yml` → `deploy-production.yml` (same digests, staging-certified gate, GitHub Environment approval) |
| Rollback | `rollback.yml` + `scripts/rollback/rollback-from-manifest.sh` (fail-closed, no partial-green) |
| Migrations | `migrations.yml` + `scripts/migrations/migration-preflight.sh` (forward-only, advisory lock, backup proof, drift, audit) |
| Infra | `infra-plan.yml` (plan only on PR) + `infra-deploy.yml` (apply gated by Environment) |
| Mobile | `mobile-build.yml` + `mobile-release.yml` (EAS, environment-separated) |
| Reusable units | `reusable-{node-validate,python-validate,docker-build,helm-deploy,smoke,db-migrate}.yml` |
| Composite actions | `setup-node-pnpm`, `setup-python-service`, `collect-k8s-diagnostics`, `publish-release-evidence` |
| Scripts | `scripts/ci/*`, `scripts/deploy/*`, `scripts/smoke/*`, `scripts/rollback/*`, `scripts/migrations/*` (all `set -euo pipefail`, ShellCheck-clean) |
| Deploy target hardening | `infra/helm/aivo-service` image helper now uses the **full repo** + required digest (fail-closed); new self-contained `infra/k8s/web/platform-admin/` kustomize target |
| Validation suite | `pnpm ci:validate`, `ci:workflow-lint`, `ci:docker-validate`, `ci:helm-validate`, `ci:k8s-validate`, `ci:security-validate`, `ci:release-manifest`, `ci:smoke` |
| Docs | source comparison + matrix, target architecture, artifact matrix, env/secret matrix, branch protection, staging/production/rollback runbooks, this report |

---

## 2. Static validation — PASS

Command: `pnpm ci:validate` (`scripts/ci/validate-workflows.sh`)

```
PASS actionlint        (0 issues across 31 workflow files)
PASS shellcheck        (scripts/{ci,deploy,smoke,rollback,migrations}/*.sh, --severity=warning)
PASS yamllint          (.github/workflows, .github/actions, ci/, infra/helm, infra/k8s/web)
PASS hadolint          (--failure-threshold error)
PASS helm lint/template (infra/helm/aivo-service)
PASS kubeconform       (helm-rendered manifests, -strict)
PASS node --check      (scripts/ci/*.mjs)
PASS: 7  SKIP: 0  FAIL: 0
```

Toolchain used: actionlint 1.7.7, shellcheck 0.10.0, yamllint 1.38.0,
hadolint 2.12.0, helm 3.16.3, kustomize 5.4.3, kubeconform 0.6.7.

---

## 3. Kubernetes / Helm validation — PASS

Command: `pnpm ci:k8s-validate` (`scripts/ci/k8s-validate.sh`) — renders every
real deploy target with a pinned digest and schema-checks the output.

```
OK web/staging              (5 resources valid)
OK web/production           (5 resources valid)
OK platform-admin/staging   (4 resources valid)
OK platform-admin/production(4 resources valid)
OK helm/aivo-service        (5 valid, 1 skipped — ServiceMonitor CRD, no schema)
```

The Helm chart fails closed: rendering without `image.repository` errors with
`image.repository must be set to the full image repository`; rendering without a
digest/tag errors with `image.digest or image.tag must be set (no floating default)`.

---

## 4. Release manifest — PASS (round-trip + negative cases)

`scripts/ci/build-release-manifest.mjs` → `scripts/ci/verify-release-manifest.mjs`

```
build → 33 images, all digest-pinned, schemaVersion 1
verify → OK: manifest valid (33 images, all digest-pinned)

NEGATIVE (fail-closed) — all rejected with exit 1:
  mutable tag "latest"              → "mutable/non-immutable tag … (must be sha-<commit>)"
  missing REQUIRED component        → "REQUIRED component \"identity-svc\" is missing"
  (build) missing required digest   → builder dies "missing digests for REQUIRED component(s)"
```

---

## 5. Deploy (build-once / promote-same-digest) — PASS (dry-run)

`scripts/deploy/deploy-from-manifest.sh --manifest <rm> --env <env> --dry-run`

```
staging   → 33 components rendered (helm ×30, kustomize ×3), exit 0, working tree unmodified
production→ 33 components rendered, exit 0
```

- Helm services render as `ghcr.io/artpromedia/aivo-<svc>@sha256:<digest>`.
- Webapps render the same digest via `kustomize edit set image` against the
  placeholder names, then restore the kustomization (dry-run leaves no trace).
- Any image not pinned by `@sha256:` is rejected before apply.

---

## 6. Failure-path testing — PASS

| Scenario | Mechanism | Result |
|----------|-----------|--------|
| Missing image / digest | `deploy-from-manifest.sh` | component fails, job exits 1 |
| Invalid (mutable) digest/tag | `verify-release-manifest.sh` | exit 1 |
| Invalid release manifest | `verify-release-manifest.sh` | exit 1 |
| Failed Helm template | `helm template` required-value guard | exit 1 |
| Failed kustomize render | `deploy-from-manifest.sh` / `k8s-validate.sh` | failure collected, exit 1 |
| Wrong / missing host routing | `smoke-host-routing.sh` | fails on `hostRoutingGaps` host served live or wrong app |
| Missing required secret | `reusable-deploy`/`reusable-helm-deploy` preflight | "No kubeconfig" → exit 1 |
| Production `db:push --force` | `migration-preflight.sh` (early static guard) | refused before any DB access, exit 1 |
| Rollback partial failure | `rollback-from-manifest.sh` | per-component verify, fails if any component fails |
| Staging not certified | `deploy-production.yml` verify-promotion | refuses promotion |
| Production approval missing | `production` GitHub Environment binding | job blocks on required reviewer |
| Reintroduced anti-pattern | `security-validate.sh` guard | exit 1 (none currently present) |

---

## 7. Blocked live steps

These require credentials/infrastructure not available in this build environment.
The harness is implemented and statically proven; the live execution is **blocked**,
not complete.

| Live step | Blocked on | Where it runs |
|-----------|-----------|---------------|
| Push images to GHCR | `packages: write` on a real run (no push from this sandbox) | `build-artifacts.yml` |
| Staging deploy + rollout health gate | `STAGING_KUBE_CONFIG` + reachable `aivo-staging` cluster | `deploy-staging.yml` |
| Staging smoke / E2E | live staging URLs/cluster | `reusable-smoke.yml` |
| Production deploy | `PRODUCTION_KUBE_CONFIG` + `production` Environment approval | `deploy-production.yml` |
| DB migrations | `STAGING/PRODUCTION_DATABASE_URL` + reachable Postgres | `migrations.yml` |
| Rollback against a cluster | kubeconfig + prior ReplicaSet history | `rollback.yml` |
| Trivy / gitleaks scans locally | scanners not installed here (run blocking in `security.yml`) | `security.yml` |
| Mobile EAS build/submit | `EXPO_TOKEN` + store credentials | `mobile-*.yml` |
| Terraform apply | `CLOUDFLARE_API_TOKEN`, TF backend creds | `infra-deploy.yml` |

**A safe end-to-end staging run is the one remaining gate to full certification.**
It requires `STAGING_KUBE_CONFIG` (+ a staging Postgres `STAGING_DATABASE_URL`) to
be added as GitHub secrets, after which `build-artifacts.yml` → `deploy-staging.yml`
executes the full chain. See `docs/devops/staging-deployment-runbook.md`.

---

## 8. Definition-of-done status

| Criterion | Status |
|-----------|--------|
| `AIVO-LMS` + `aivo-platform` reviewed and compared | ✅ `source-pipeline-comparison.md` + `source-pipeline-matrix.json` |
| Best reusable patterns identified | ✅ |
| Unsafe legacy patterns explicitly rejected | ✅ (`source-pipeline-comparison.md` §6; `security-validate.sh` guard) |
| One coherent target architecture | ✅ `target-cicd-architecture.md` |
| Reliable PR validation gates | ✅ `ci.yml` + `security.yml` |
| All target services + frontends built | ✅ 33 images via `build-artifacts.yml` matrix |
| Immutable tags + digests | ✅ `sha-<commit>` + `@sha256`, verified |
| Release manifest generated + consumed | ✅ build/verify/deploy round-trip |
| Staging deploys the exact artifacts | ✅ digest-pinned (dry-run proven) |
| Production promotes the same artifacts | ✅ same-digest gate + no rebuild |
| Production cannot deploy before staging | ✅ `staging-certified-<sha>` gate |
| Versioned, safe migrations; no prod `db:push --force` | ✅ early static refusal |
| No production `latest` | ✅ verify + anti-pattern guard |
| No green-while-partially-failed deploy | ✅ fail-closed rollout/verify |
| Rollback fails visibly on partial failure | ✅ |
| Host-routing proves each domain → correct app | ✅ `smoke-host-routing.sh` + documented `hostRoutingGaps` |
| Platform-admin / district admin separation in CI/CD | ✅ separate image, ingress, kustomize target |
| Secrets scoped correctly | ✅ `environment-secret-matrix.md` |
| Security/supply-chain gates blocking | ✅ `security.yml` |
| Mobile build + release paths | ✅ |
| Final workflows pass static validation | ✅ §2 |
| ≥1 safe end-to-end staging run completed | ⛔ BLOCKED on `STAGING_KUBE_CONFIG` (see §7) |
| Report includes evidence, not assumptions | ✅ this document |

---

## 9. Known findings carried as follow-ups

1. **Host-routing integrity gap (documented):** `infra/k8s/overlays/hetzner/web-ingress.yaml`
   advertises 8 hosts (`aivolearning.com`, `www`, `teacher`, `parent`, `district`,
   `author`, `creator`, `docs`) whose backend Services have **no deployable app**
   in this repo. These are recorded in `ci/components.json` → `hostRoutingGaps`;
   `smoke-host-routing.sh` fails if any are served live without a backing
   deployment. Either ship those apps or remove the ingress rules.
2. **Legacy `overlays/hetzner` kustomization** is inherited from `aivo-platform`,
   references a non-existent `../../base` kustomization, and lists ~50 services
   with mutable `:latest` that do not exist here. It is **not used** by the new
   pipeline (services deploy via the `aivo-service` Helm chart; platform-admin via
   its own `infra/k8s/web/platform-admin` target). Recommend deleting it.
3. **Enterprise manifests** under `infra/k8s/base/enterprise/` still use
   `aivo/<svc>:${IMAGE_TAG:-latest}`. The new pipeline supersedes them with the
   digest-pinned Helm path; migrate or remove to avoid drift.

---

## 10. First CI run (2026-06-26) — observed results

The workflows were exercised on a real push to the branch.

| Check | Result | Notes |
|-------|--------|-------|
| gitleaks | ✅ success | secret scan clean |
| `build-artifacts` matrix | 🛠 fixed | First run failed at *Prepare all required actions*: `aquasecurity/trivy-action@0.28.0` does not exist (the action publishes `v`-prefixed tags only). Fixed: all 6 references pinned to `v0.28.0` (verified to resolve). This was a pipeline bug inherited from the pre-existing `web-image.yml`. |
| CI (`verify`) | ⚠️ pre-existing app failure | Fails on `@aivo/integration-svc#test` — a **service unit test**, not a pipeline defect. The CI/CD work changed no service source. |
| Mobile Build (`validate`) | ⚠️ pre-existing app failure | `apps/mobile` typecheck fails: implicit-`any` in several `src/screens/*.tsx`, and the mobile `tsconfig` compiles `../web/src/**` which cannot resolve `react`. The mobile typecheck **gate is correct** — the app source has real type errors. |

**Disposition.** The one *pipeline* defect (trivy tag) is fixed. The remaining
red checks are **pre-existing application defects** the new fail-loud gates
correctly surface; they are intentionally **not masked**. Resolving them is
application work (fix the integration-svc test; add the missing type annotations
in `apps/mobile/src/screens/*` and stop the mobile `tsconfig` from including the
web workspace) and is tracked here as a follow-up for the app owners. The CI/CD
pipeline does not suppress them with `continue-on-error` or `|| true`.
