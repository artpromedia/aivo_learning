# Environment & Secret Matrix

> Target reference for every secret/variable the AIVO CI/CD pipeline consumes,
> across PR / staging / production. Names match the real workflows
> (`ci.yml`, `web-image.yml`, `help-center-image.yml`, `deploy-staging.yml`,
> `deploy-production.yml`, `reusable-deploy.yml`, `rollback.yml`, plus the target
> `build-artifacts.yml`, `migrations.yml`, `security.yml`, `infra-plan.yml`,
> `infra-deploy.yml`, `mobile-build.yml`, `mobile-release.yml`).
> Registry `ghcr.io/artpromedia`; namespaces `aivo-staging` / `aivo-prod`.

## Matrix

| Name | Type | Environment | Required by (workflow) | Required by (service/frontend) | Build-time? | Runtime? | GitHub source | K8s secret source | Rotation owner | Safe staging value | Prod value required? |
|---|---|---|---|---|---|---|---|---|---|---|---|
| `GITHUB_TOKEN` | secret | all | ci.yml, web-image.yml, help-center-image.yml, build-artifacts.yml, deploy-staging.yml, deploy-production.yml, security.yml | n/a (GHCR push/pull, deployments API) | Yes (push/pull images) | No | Auto-injected per job (`secrets.GITHUB_TOKEN`) | n/a | GitHub (automatic) | auto | Yes (auto) |
| `GHCR_PAT` | secret | all (CI) | build-artifacts.yml, web-image.yml, help-center-image.yml, platform-admin-image.yml, reusable-docker-build.yml, deploy-staging.yml, deploy-production.yml | n/a (GHCR push/pull for the `artpromedia` package namespace) | Yes (push/pull images) | No | repo secret (classic PAT, `write:packages` + `read:packages`, owned by `artpromedia`) | n/a | Platform/DevOps | same PAT (CI only) | Yes — required while `ghcr.io/artpromedia/aivo-*` packages are owned by the account but linked to a different repo (repo `GITHUB_TOKEN` gets 403). Login falls back to `GITHUB_TOKEN` when unset. |
| `STAGING_KUBE_CONFIG` | secret | staging | deploy-staging.yml, reusable-deploy.yml, rollback.yml, migrations.yml | n/a (cluster access) | No | Yes (CD runner) | n/a (it IS the cluster creds) | Platform/DevOps | base64 kubeconfig scoped to `aivo-staging` | n/a |
| `PRODUCTION_KUBE_CONFIG` | secret | production | deploy-production.yml, reusable-deploy.yml, rollback.yml, migrations.yml | n/a (cluster access) | No | Yes (CD runner) | n/a | Platform/DevOps | n/a — never put prod kubeconfig in staging | Yes — **Environment secret** scoped to `aivo-prod` |
| `STAGING_DATABASE_URL` | secret | staging | migrations.yml, deploy-staging.yml (migrate step) | all services with a DB (identity/learning/billing/…); web BFF | No | Yes | `staging` Environment secret | External Secrets → `aivo-staging` secret | Platform/DBA | staging Postgres DSN (isolated DB) | n/a |
| `STAGING_MIGRATOR_DATABASE_URL` | secret | staging | reusable-db-migrate.yml (staging journal-writing actions) | n/a | No | Yes (migration runner only) | `staging` Environment secret | n/a | Platform/DBA | dedicated staging-only migration login | n/a |
| `PRODUCTION_DATABASE_URL` | secret | production | migrations.yml, deploy-production.yml (migrate step) | all services with a DB; web BFF | No | Yes | `production` Environment secret | External Secrets → `aivo-prod` secret | Platform/DBA | n/a — never reuse prod DSN in staging | Yes |
| `ANTHROPIC_API_KEY` | secret | staging, production | build-artifacts.yml (none), deploy-*; i18n-mt.yml | ai-svc, brain-svc, tutor-svc, i18n-svc; brain falls back to deterministic output if absent (CI-safe) | No | Yes | Environment secret per env | External Secrets → env secret | AI Platform owner | separate low-quota staging key | Recommended (services degrade without it) |
| `CROWDIN_API_TOKEN` | secret | all (CI) | crowdin.yml | i18n-svc / web translation catalog | No | No (CI tooling only) | repo secret | n/a | Localization owner | scoped staging/sandbox token | Optional — gate inert if unset |
| `CROWDIN_PROJECT_ID` | var | all (CI) | crowdin.yml | i18n-svc / web | No | No | repo variable | n/a | Localization owner | sandbox project id | Optional |
| `EXPO_TOKEN` | secret | staging, production | mobile-build.yml, mobile-release.yml | apps/mobile (EAS) | Yes (EAS build/submit) | No | Environment secret per env (preview vs production channel) | n/a (EAS, not K8s) | Mobile owner | EAS token scoped to preview channel | Yes (for store submit) |
| `CLOUDFLARE_API_TOKEN` | secret | staging, production | infra-plan.yml (read), infra-deploy.yml (apply) | Cloudflare DNS/Access/ingress for hosts | No | No (IaC only) | repo secret (plan, read-only) + `production` Environment secret (apply) | n/a | Platform/DevOps | zone-scoped read+staging-record token | Yes (apply uses Environment-scoped token) |
| `CLOUDFLARE_ACCOUNT_ID` | var | all | infra-plan.yml, infra-deploy.yml | Cloudflare resources | No | No | repo variable | n/a | Platform/DevOps | same account id | Yes (same value) |
| `TF_API_TOKEN` | secret | staging, production | infra-plan.yml, infra-deploy.yml | Terraform Cloud/remote state backend | No | No (IaC only) | repo secret (plan) + `production` Environment secret (apply) | n/a | Platform/DevOps | workspace-scoped staging token | Yes (apply) |
| `SLACK_WEBHOOK_URL` | secret | all | deploy-staging.yml, deploy-production.yml, rollback.yml, security.yml (notifications) | n/a (release notifications) | No | No | repo secret (and/or per-env for distinct channels) | n/a | Platform/DevOps | staging/test channel webhook | Optional — must not skip a critical gate if missing |
| `NEXT_PUBLIC_API_URL` | var | staging, production | web-image.yml, help-center-image.yml, build-artifacts.yml (web apps) | web-learner, web-help-center (baked into bundle) | **Yes (build-time, public)** | exposed in client bundle | repo/Environment **variable** (not a secret) | baked at build; not a K8s secret | Frontend owner | `https://api.staging.aivolearning.com` | Yes (`https://api.aivolearning.com`) |
| `AIVO_APP_STORE_URL` / `AIVO_PLAY_STORE_URL` | var | staging, production | deploy-staging.yml, deploy-production.yml, reusable-deploy.yml ("Ensure app-links identity ConfigMap"), reusable-smoke.yml (store-listings smoke) | web-learner — App Store / Google Play actions (homepage, footer, mobile nav, auth) | No | Yes (ConfigMap `aivo-app-links-env`, read per request) | repo/Environment **variable** (public listing URLs, not secrets) | ConfigMap `aivo-app-links-env` (pipeline-materialized) | Mobile owner | empty (no store action renders — fail closed) | Optional — set only the verified LIVE listing (Apple numeric app id; Play `id=com.aivo.mobile`); malformed values fail the deploy |
| `SNYK_TOKEN` | secret | all (CI) | security.yml (optional SCA) | n/a | No | No | repo secret | n/a | Security owner | org-scoped token | Optional — absence must NOT skip CodeQL/Trivy/gitleaks/dependency-review |

Notes on classification:

- `GITHUB_TOKEN` is the build-time identity for GHCR push (build) and pull
  (deploy) and for writing GitHub Deployment records; it is auto-scoped per job
  via `permissions:`.
- `GHCR_PAT` overrides `GITHUB_TOKEN` for GHCR login (`secrets.GHCR_PAT ||
  secrets.GITHUB_TOKEN`). It is needed because the `ghcr.io/artpromedia/aivo-*`
  packages already exist under the `artpromedia` account linked to another source
  repo, so this repo's per-repo `GITHUB_TOKEN` is denied (`403 Forbidden`) on the
  blob write even with `packages: write`. A classic PAT owned by the namespace
  account can write every package the account owns. If the packages are instead
  re-linked to this repo (package → Manage Actions access → add repo, Write) or
  deleted/recreated by this repo, `GHCR_PAT` can be removed and login falls back
  to `GITHUB_TOKEN` automatically.
- `NEXT_PUBLIC_API_URL` is a **public build-time variable**, not a secret. It is
  compiled into the web bundle, so it differs per environment and is set on the
  build that produces the per-env image. (Today's web images use one build; under
  build-once-promote, env-specific public config that must differ should be read
  at runtime where possible, or the env must be part of the build matrix — keep
  truly-immutable public values identical across envs.)
- `ANTHROPIC_API_KEY` is consumed at runtime by AI services; `brain-svc` is
  designed to fall back to deterministic output when it is absent, which is why CI
  needs no key.

## Rules

1. **Production secrets are GitHub Environment secrets, never repo secrets.**
   `PRODUCTION_KUBE_CONFIG`, `PRODUCTION_DATABASE_URL`, the production
   `ANTHROPIC_API_KEY`, and the apply-scoped `CLOUDFLARE_API_TOKEN` / `TF_API_TOKEN`
   live on the `production` Environment so the required-reviewer approval and
   branch rules gate access. `reusable-deploy.yml` and `infra-deploy.yml` bind to
   `environment: production`, so a job cannot read them until approval is granted.
2. **PRs cannot access production or any Environment secrets.** PR-triggered jobs
   never bind to an Environment, so they only see repo-level secrets/vars. This is
   what makes `infra-plan.yml` (plan, read-only) safe on PRs while `infra-deploy.yml`
   (apply) is Environment-gated.
3. **Staging must NOT reuse production secrets** unless explicitly approved and
   documented here. Staging gets its own kubeconfig (`STAGING_KUBE_CONFIG`),
   database (`STAGING_DATABASE_URL`), low-quota API keys, sandbox Cloudflare/Terraform
   tokens, and EAS preview channel. Reuse is a finding.
4. **Missing required secrets fail early.** `reusable-deploy.yml` already fails
   closed when `KUBE_CONFIG` is empty; `migrations.yml` fails when its
   `*_DATABASE_URL` is unset; `build-artifacts.yml` requires `GITHUB_TOKEN`.
   Preflight rejects empty required secrets before any cluster/DB mutation.
5. **Optional secrets must not skip critical gates.** `SNYK_TOKEN`,
   `SLACK_WEBHOOK_URL`, and `CROWDIN_*` are optional: their absence may disable a
   notification or an *advisory* scan, but it must never cause CodeQL, gitleaks,
   dependency-review, Trivy CRITICAL, the digest/promotion gate, migrations, or the
   host-routing smoke gate to be skipped. Critical gates are unconditional.
