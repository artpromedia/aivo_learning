# Running the CI checks locally before a push

What GitHub Actions runs on a push to `main` (and on pull requests), which of
it can be proven locally, and what has to be installed to do so. The aim is to
catch failures here instead of spending Actions minutes on them.

Inventory taken on 2026-11-04 from `.github/workflows/*.yml`. When a workflow
changes, this page is wrong until it is re-read.

## What fires on a push

| workflow | push trigger | what it runs |
| --- | --- | --- |
| `ci.yml` | `main`, PRs, `workflow_dispatch` | verify-static, verify-web-test (4 shards), verify-test, verify-build, six `db-certification-*` legs, coverage-matrix, migration-cycle, model-program-integration, model-plane-network-policy, billing-integration, infra-integration, admin-svc-district-certification, real-service-journeys, release-gate, python-validate (5 services + ml), explainer-render-worker-image, agent-eval-scope + agent-eval (PRs touching tutor/evaluation paths, and `workflow_dispatch`; never `main`) |
| `e2e.yml` | `main`, PRs, nightly, `workflow_dispatch` | api-lanes, ui-journeys (21 lanes), learning-loop, lms-passback, ix03-journeys |
| `e2e-realinfra.yml` | `main`, PRs, nightly, `workflow_dispatch` | Playwright `tests/realinfra`, reports-svc artifact-store test, k6 smoke |
| `gitleaks.yml` | every branch, PRs | gitleaks (required check `scan`) |
| `security.yml` | `main`, PRs, weekly | gitleaks (again), trivy fs/config, kubeconform + kube-linter, actionlint + zizmor, syft SBOM |
| `sbom-sign.yml` | `main`, PRs | syft, then keyless cosign (needs GitHub OIDC) |
| `build-artifacts.yml` | `main` | GHCR image builds, Trivy image scan, live agent eval, release manifest (needs secrets) |
| `mobile.yml` | `main` when mobile/web paths change; PRs | mobile validate |

Deploy, rollback, release and drill workflows are dispatch- or schedule-only.
`ci.yml` cancels an in-progress run for the same ref when a new push lands.

## What can run locally, by what it needs

### Nothing beyond the workspace (`pnpm install --frozen-lockfile`)

```bash
pnpm turbo typecheck
```

```bash
pnpm turbo lint
```

```bash
pnpm turbo test --filter=@aivo/web
```

```bash
pnpm turbo test --filter='!@aivo/web' && pnpm coverage:gate && pnpm --filter @aivo/web i18n:check
```

```bash
pnpm turbo build --concurrency=2 && pnpm --filter @aivo/family-svc run check:openapi-coverage
```

The verify-static job also runs about thirty `node scripts/ci/check-*.mjs`
and `node --test scripts/**/__tests__/*.test.mjs` steps plus the named audits
(`admin:separation`, `adaptive:no-bypass`, `main-brain:invariants`,
`model:scorecards`, `ports:contract`, `platform-admin:no-fixtures`,
`ci:design-system`, `subject:coverage`, `ci:web-feature-flags`,
`ci:flag-parity`, `assessment:bank:validate`). Read the job's `run:` steps in
`ci.yml` for the exact list; the release gate below overlaps most of it.

### helm, kustomize and kubeconform on PATH

```bash
scripts/dev/install-k8s-render-tools.sh
```

installs kustomize v5.6.0 and kubeconform v0.6.7 (the CI pins) and helm
v3.16.4 with its checksum verified. Then:

```bash
pnpm release:gate
```

```bash
pnpm ci:k8s-validate
```

```bash
pnpm audit:network-policy-render:selftest && pnpm audit:network-policy-render && pnpm audit:network-policy-render:test
```

```bash
pnpm audit:model-serving-manifests:selftest && pnpm audit:model-serving-manifests
```

```bash
pnpm audit:deployable-hold-markers:selftest && pnpm audit:deployable-hold-markers && pnpm audit:deployable-hold-markers:test
```

Without the tools the release gate fails `audit:network-policy-render` and
`audit:guardrail-flags-render` with `RENDER-TOOL-MISSING`; every other gate
still runs. `pnpm backup:restore:test` (part of the release-gate job) also
needs PostgreSQL 15 binaries and pgBackRest.

### A disposable local PostgreSQL

Use a throwaway database (Docker `postgres:16-alpine`, user and password
`postgres`). Never point these at a shared database. Most jobs read
`DATABASE_URL`; the exceptions are named.

```bash
pnpm --filter @aivo/db run build:if-stale && pnpm --filter @aivo/db run db:migrate
```

```bash
node scripts/ci/db-certification.mjs run --service family-svc --out db-certification
```

The other legs are `iep-svc` (reads `AIVO_TEST_DATABASE_URL`), `web`,
`learning-svc`, `integration-svc` and `assessment-svc` (run
`pnpm assessment:bank:import:v2` first). Provision the runtime role with
`node scripts/ci/db-certification.mjs provision-runtime-role --service <svc> --env-out <file>`
(the `--github-env` flag CI uses needs `GITHUB_ENV`). The family leg needs
`tesseract-ocr` and `poppler-utils`; the learning leg needs `ffmpeg` and
`fonts-dejavu-core`.

Also on PostgreSQL:

```bash
pnpm --filter @aivo/admin-svc test
```

```bash
pnpm --filter @aivo/learning-svc coverage:matrix --check
```

```bash
node packages/db/scripts/verify-migration-cycle.mjs --system packages-db --min-window 3
```

(reads `CYCLE_DB_URL` / `CYCLE_WEB_DB_URL`; the web system needs Redis too).
The binding-invariants database test in model-plane-network-policy reads
`AIVO_CC09_PG_ADMIN_URL`.

### PostgreSQL plus Redis / NATS (Docker)

- billing-integration: Redis (`AIVO_CERTIFICATION_TEST_REDIS_URL`) plus the
  billing, learning, tutor, comms, integration and identity service tests and
  the curriculum-svc / ai-svc pytest subsets (Python 3.12).
- infra-integration and real-service-journeys: NATS from
  `docker compose -f docker-compose.e2e.yml up -d --wait nats`
  (`NATS_URL`, `REDIS_URL`, `AIVO_TEST_DATABASE_URL`), then the integration-svc
  and db tests and the Playwright infra config.
- e2e-realinfra: compose NATS and PostgreSQL, a venv with `moto[server]`, k6.

### Python 3.11

python-validate installs each service's `requirements.txt` and
`requirements-dev.txt` (ai-svc, brain-svc, curriculum-svc, mastery-svc with
`requirements-dkt.txt`, model-serving-svc) and runs ruff/flake8, mypy and
pytest where configured. model-program-integration adds `ml/requirements.txt`,
`pip install -e ml` and the model-serving pytest set (needs PostgreSQL).

### Playwright (no database: the e2e lanes use PGlite)

```bash
cd e2e && npm install && npx playwright install --with-deps chromium
```

```bash
cd e2e && npm run typecheck && npx playwright test --project=api
```

```bash
cd e2e && npx playwright test tests/ui/<spec>.ui.spec.ts --project=ui-chromium
```

The ui-journeys matrix runs twenty-one explicit spec lists; the `specs:` entries
in `e2e.yml` name them. `pnpm e2e:iep-canonical`, `e2e:golden-journey`,
`e2e:learning-loop`, `e2e:lms-passback` and `e2e:ix03` (Python 3.11) are the
remaining e2e jobs.

### Security tooling

gitleaks (`docker run zricethezav/gitleaks:latest detect --no-git --source /repo -c /repo/.gitleaks.toml`),
trivy 0.71.2 (`trivy fs --severity CRITICAL --ignore-unfixed --exit-code 1 .`
and `trivy config`), kube-linter v0.7.1 on `infra/k8s`, actionlint,
`zizmor==1.30.0 --persona regular`, syft. `pnpm ci:validate` already wraps
actionlint, shellcheck, hadolint, helm lint/template, kubeconform and
`node --check`, reporting a missing tool as SKIP.

### Mobile

```bash
cd apps/mobile && npm ci && npm run typecheck && npm run lint && npm test && npm run test:components && npm run audit:copy && npm run audit:design && npm run audit:e2e
```

followed by the `node scripts/check-mobile-*.mjs` parity checks and
`npx expo export --platform all --output-dir dist`.

### Cannot run locally

build-artifacts (GHCR and model API secrets), mobile-e2e (staging, Maestro
credentials, macOS for iOS), native EAS builds (`EXPO_TOKEN`), cosign signing
(GitHub OIDC), agent-eval (`AGENT_EVAL_*` secrets), dependency-review and the
`cross-platform-status` fan-in (GitHub API), infra-plan (Cloudflare), the
image and translation workflows.

## A practical pre-push sequence

For a typical change, in this order, stopping at the first failure:

1. `pnpm turbo typecheck` and `pnpm turbo lint`.
2. The unit tests for the packages you touched, then `pnpm turbo test --filter=@aivo/web` if the web app changed.
3. `pnpm release:gate` (about two minutes with the render tools installed).
4. `pnpm ci:k8s-validate` if anything under `infra/` or `helm` changed.
5. The PostgreSQL-backed suite for any service whose schema or queries changed.
6. The e2e lane that owns the route family you changed.

## Trigger policy (since 2026-11-04)

- Pushes to working branches (`claude/**`, `devin/**`, anything but `main`)
  start no suite workflow — except `gitleaks.yml`, which scans pushes to every
  branch (SEC-3: a secret pushed to a branch is caught before a PR exists). A
  PR against `main` runs the full suite; `ci.yml`, `e2e.yml` and
  `e2e-realinfra.yml` also accept `workflow_dispatch` for an on-demand run of
  any branch.
- The ci.yml live tutor-agent evaluation (`agent-eval`, the pre-merge gate)
  runs on every PR whose diff touches tutor or evaluation paths
  (`scripts/ci/agent-eval-scope.mjs`, decided by the `agent-eval-scope` job)
  and on a `workflow_dispatch` of a branch; on `main` the exact-SHA
  evaluation belongs to build-artifacts.
- `dependency-review.yml` was removed: `security.yml` runs the identical
  dependency-review job on every PR and feeds it into `security-gate`. When a
  PR changes dependency manifests and GitHub does not serve dependency review
  for the repository (no Dependency graph / Advanced Security), the job now
  FAILS rather than recording "NOT RUN" and passing.
- gitleaks still runs twice on a push to `main` and on PRs, because BOTH
  `gitleaks / scan` and `Security & Supply-Chain / gitleaks` are required
  status checks on `main` (`scripts/ci/check-branch-protection.mjs`
  REQUIRED_CHECKS, mirrored in `docs/ops/branch-protection.md`). Removing one
  needs the ruleset edited first; otherwise every PR waits on a check that
  never reports.

## Required checks on `main`

The ruleset requires exactly these contexts (canonical list:
`scripts/ci/check-branch-protection.mjs` `REQUIRED_CHECKS`):

| Context | Workflow |
| --- | --- |
| `verify` | `ci.yml` |
| `release-gate` | `ci.yml` |
| `cross-platform-status` | `ci.yml` |
| `admin-svc-district-certification` | `ci.yml` |
| `migration-cycle / migration-cycle` | `migrations.yml` (called from `ci.yml`) |
| `validate` | `mobile.yml` |
| `api-e2e` | `e2e.yml` |
| `security-gate` | `security.yml` (fan-in, includes dependency-review) |
| `gitleaks` | `security.yml` |
| `scan` | `gitleaks.yml` |

`agent-eval`, `commitlint` and the path-filtered image workflows are not
required contexts.
