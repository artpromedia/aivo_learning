# Branch Protection & Environment Protection

> Recommended GitHub configuration for `main` and the `staging` / `production`
> Environments. Required status-check names below use the **real workflow job
> names** read from the workflows in `.github/workflows/`. Apply via Settings →
> Branches (ruleset) and Settings → Environments.

## 1. Golden rule for required checks

A required status check name **must exactly match a job that actually runs** on
the PR/commit. GitHub blocks a PR forever if it waits on a check name that is
never reported.

- The CI job is named **`verify`** (in `ci.yml`). The ruleset's required
  context is the check-run name GitHub reports — **`verify`** (shown in the
  UI as `CI / verify`). A job that `uses:` a reusable workflow reports as
  `<caller job> / <called job>` (e.g. `migration-cycle / migration-cycle`).
- **Do NOT require path-filtered builds** as merge gates. `web-image.yml`
  ("Web image (GHCR)") and `help-center-image.yml` only run on pushes that touch
  `apps/web/**` / `apps/help-center/**` etc., and only on `main`/tags — they do not
  run on every PR. Requiring them would deadlock unrelated PRs. The same applies
  to the target `build-artifacts.yml` (runs post-merge on `main`) and any
  path-filtered job in `security.yml` / `mobile-build.yml`.
- Required checks should be the **always-run, PR-scoped** validations only.

## 2. `main` branch protection (ruleset)

- **Require a pull request before merging.**
- **Required approvals: 2** (minimum 1 for low-risk repos; 2 recommended given the
  blast radius of 30 services). Dismiss stale approvals on new commits.
- **Require review from Code Owners** (see `CODEOWNERS` — §5).
- **Require status checks to pass before merging** and **require branches up to
  date**. The required contexts are exactly the canonical list in
  `scripts/ci/check-branch-protection.mjs` (`REQUIRED_CHECKS`, mirrored in
  `docs/ops/branch-protection.md`; change all three together —
  `scripts/__tests__/check-branch-protection.test.mjs` fails when they drift):
  - `verify` — `ci.yml` fail-closed fan-in (static, test, build, the
    real-Postgres db-certification legs)
  - `release-gate` — `ci.yml`
  - `cross-platform-status` — `ci.yml` (asserts Mobile is green for the SHA)
  - `admin-svc-district-certification` — `ci.yml`
  - `migration-cycle / migration-cycle` — `migrations.yml`, called from `ci.yml`
  - `validate` — `mobile.yml`
  - `api-e2e` — `e2e.yml`
  - `security-gate` — `security.yml`, the fail-closed fan-in over gitleaks,
    dependency-review, trivy fs/config, kube policy, actions security and SBOM
  - `gitleaks` — `security.yml`
  - `scan` — `gitleaks.yml` (runs on pushes to every branch and on PRs)
  - **Dependency review is not a separate required check.** The standalone
    `dependency-review.yml` workflow was removed on 2026-11-04 (4f4b4785);
    the `dependency-review` job in `security.yml` feeds `security-gate` and,
    since SEC-3, FAILS (instead of reporting "NOT RUN") when GitHub does not
    serve dependency review on a PR that changes dependency manifests.
  - `commitlint.yml` still lints PR commits but is not a required context.
  - **SAST (CodeQL):** the workflow-based `codeql.yml` was removed because the
    repo has GitHub's **default code-scanning setup** enabled — running both
    yields "CodeQL job status was configuration error". Default setup scans on
    push/PR and reports to the Security tab. To make CodeQL a *required status
    check*, either keep default setup (and require its check if your plan exposes
    one) or switch the repo to **Advanced** setup and re-add a `codeql.yml`
    workflow. Do not run both at once.
  - When the remaining sub-gates land, also require their PR-scoped jobs, e.g.
    `CI / verify` extended checks (docker/helm/k8s validation, no-stub gate,
    i18n, a11y) — confirm each name matches the real reported check before adding.
  - **Do not** add `Web image (GHCR)`, `Help Center image (GHCR)`, or
    `build-artifacts` — they are not PR-scoped.
- **Require signed commits** (recommended).
- **Require linear history** (recommended; squash or rebase merges).
- **Do not allow bypassing the above settings** (no admin bypass for releases).
- **Restrict force-pushes and deletions** on `main`.

## 3. `production` Environment protection

- **Required reviewers:** at least one from the release/on-call group. This is the
  approval gate `deploy-production.yml` (and `reusable-deploy.yml` bound to
  `environment: production`) waits on before any cluster mutation.
- **Deployment branch rule:** allow only `main` (and `v*` tags if used). No
  feature branch can deploy to production.
- **Environment secrets:** `PRODUCTION_KUBE_CONFIG`, `PRODUCTION_DATABASE_URL`,
  production `ANTHROPIC_API_KEY`, apply-scoped `CLOUDFLARE_API_TOKEN` / `TF_API_TOKEN`
  live here (never as repo secrets) — see `environment-secret-matrix.md`.
- **Wait timer:** optional short timer (e.g. 0–5 min) to allow an abort window.

## 4. `staging` Environment protection

- **Required reviewers:** optional. Staging deploys are intended to be automatic
  after `build-artifacts.yml` succeeds.
- **Deployment branch rule:** `main`.
- **Environment secrets:** `STAGING_KUBE_CONFIG`, `STAGING_DATABASE_URL`,
  staging `ANTHROPIC_API_KEY`. Must not be production values.

## 5. CODEOWNERS

Maintain `/.github/CODEOWNERS` so Code Owner review is enforced on sensitive paths:

```
/.github/workflows/        @aivo/devops
/ci/components.json        @aivo/devops @aivo/platform
/infra/                    @aivo/devops
/infra/cloudflare/         @aivo/devops @aivo/security
/apps/platform-admin/      @aivo/platform-admin     # admin:separation boundary
/services/billing-svc/     @aivo/payments
/docs/devops/              @aivo/devops
/packages/db/              @aivo/platform @aivo/dba  # migration review
```

## 6. Gate-specific approval policy

| Action | Workflow | Gate |
|---|---|---|
| Merge to `main` | (branch protection) | 2 approvals + Code Owners + required checks |
| Deploy staging | `deploy-staging.yml` | `staging` Environment (optional reviewer); auto after build |
| Deploy production | `deploy-production.yml` | `production` Environment required reviewer **+** staging-certified digest gate |
| DB migration (prod) | `migrations.yml` | `production` Environment reviewer; backup-verify preflight; forward-only (no `db:push --force`) |
| Infra apply | `infra-deploy.yml` | `production` Environment reviewer; PR only ever runs `infra-plan.yml` (plan, no apply) |
| Rollback | `rollback.yml` | binds to the target Environment, so **production rollback requires the production reviewer**; shares the per-environment deploy concurrency lock |
| Mobile release | `mobile-release.yml` | `production` Environment reviewer for store submit; `mobile-build.yml` preview build is ungated |

## 7. Warnings

- Never require a check that is conditional (path filter, branch filter,
  `workflow_run`, or `if:`). It will block merges when it legitimately does not
  run. Validate the exact reported name in a real PR's "Checks" tab before adding
  it to the ruleset.
- Renaming a workflow `name:` or a job id changes the reported check name and
  silently drops it as a required gate. Treat workflow renames as protection
  changes and update the ruleset in the same PR.
