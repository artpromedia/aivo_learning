# Running the CI checks locally before a push

What GitHub Actions runs on a push to `main` (and on pull requests), which of
it can be proven locally, and what has to be installed to do so. The aim is to
catch failures here instead of spending Actions minutes on them.

Inventory taken on 2026-11-04 from `.github/workflows/*.yml`. When a workflow
changes, this page is wrong until it is re-read.

## What fires on a push

| workflow | push trigger | what it runs |
| --- | --- | --- |
| `ci.yml` | `main`, PRs, `workflow_dispatch` | verify-static, verify-web-test (4 shards), verify-test-shard (16 shards, `scripts/ci/test-shards.json`), verify-test (fan-in + coverage + i18n), verify-build-target (packages + one per Next.js app), verify-build (fan-in), six `db-certification-*` legs, coverage-matrix, migration-cycle, model-program-integration, model-plane-network-policy, billing-integration, infra-integration, admin-svc-district-certification, real-service-journeys, release-gate, python-validate (5 services + ml), explainer-render-worker-image, agent-eval (non-main pushes only) |
| `e2e.yml` | `main`, PRs, nightly, `workflow_dispatch` | api-lanes, ui-journeys (21 lanes), learning-loop, lms-passback, ix03-journeys |
| `e2e-realinfra.yml` | `main`, PRs, nightly, `workflow_dispatch` | Playwright `tests/realinfra`, reports-svc artifact-store test, k6 smoke |
| `gitleaks.yml` | `main`, PRs | gitleaks (required check `scan`) |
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

CI runs that first command as the parallel `verify-test-shard` matrix, one
runner per entry of `scripts/ci/test-shards.json`; `verify-test` is the
fail-closed fan-in that then runs the coverage and i18n gates. To run one
shard exactly as CI does:

```bash
node scripts/ci/workspace-shards.mjs check   # the shard table; fails if a suite is unmapped
mapfile -t args < <(node scripts/ci/workspace-shards.mjs test-args tutor-svc)
pnpm turbo test --continue=dependencies-successful "${args[@]}"
```

A new package with a `test` script must be added to a shard in
`scripts/ci/test-shards.json`; `scripts/ci/__tests__/workspace-shards.test.mjs`
(verify-static) fails until it is.

```bash
pnpm turbo build --concurrency=2 && pnpm --filter @aivo/family-svc run check:openapi-coverage
pnpm --filter @aivo/api-client run api:check   # regenerated contracts must equal the committed ones
```

CI splits that build into `verify-build-target`: `packages` (every workspace
package that is not a Next.js app, then the OpenAPI gate and `api:check`) and one runner per
Next.js app (`node scripts/ci/workspace-shards.mjs build-args @aivo/web` prints
`--filter=@aivo/web...`), each restoring its own `.next/cache`; `verify-build`
is the fail-closed fan-in.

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

gitleaks (`docker run zricethezav/gitleaks:v8.30.1@sha256:c00b6bd0aeb3071cbcb79009cb16a60dd9e0a7c60e2be9ab65d25e6bc8abbb7f detect --no-git --source /repo --redact -c /repo/.gitleaks.toml`, the digest both workflows pin),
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

## Where CI runs the checks a session could not (S23 map)

The checks below need Docker, helm, kustomize, more memory, PostgreSQL 15 with
pgBackRest, or the Expo toolchain, so a work session often could not run them
and could only say "CI runs it". This table names the step that does, and
whether a required status context (`scripts/ci/check-branch-protection.mjs`)
depends on its job, directly or through `needs`. `scripts/ci/__tests__/ci-check-map.test.mjs`
(verify-static) fails when a row names a workflow, job or step that does not
exist or when the last column is wrong, so this table cannot silently drift.
Recorded 2026-11-15 (item S23).

<!-- ci-check-map:start -->
| check | workflow | job | step | required via |
| --- | --- | --- | --- | --- |
| `learning-migration-compatibility.integration.test.ts` (testcontainers, Docker on the runner; no skip path) | ci.yml | verify-test-shard | Test (workspace suites — shard ${{ matrix.shard }}) | verify |
| the same suite again, beside a real Postgres 16 | ci.yml | infra-integration | packages/db suite vs real Postgres (RLS policies, audit chain) | not required |
| identity-svc helm-render cases (`tests/web-origin-deployment.test.ts`; `helm` from the runner image) | ci.yml | verify-static | identity-svc canonical-origin render and boot contract | verify |
| Dockerfile build-context probe | ci.yml | verify-static | Verify tracked Dockerfile build contexts | verify |
| Dockerfile build-context gate self-test (added for S23) | ci.yml | verify-static | Dockerfile build-context gate self-test | verify |
| admin-svc render gate | ci.yml | verify-static | admin-svc rendered-deployment gate | verify |
| admin-svc render gate self-test | ci.yml | verify-static | admin-svc render gate self-test | verify |
| guardrail-flag render gate | ci.yml | verify-static | ai-svc / tutor-svc guardrail-flag render gate | verify |
| guardrail-flag render gate self-test | ci.yml | verify-static | guardrail-flag render gate self-test | verify |
| `pnpm ci:k8s-validate` (renders the staging values, e.g. the `LOG_LEVEL` change) | ci.yml | model-plane-network-policy | Kubernetes deploy-target render + kubeconform (incl. model plane + gateway) | not required |
| actionlint on every workflow, the staging fixture workflow included (added for S23) | ci.yml | verify-static | actionlint (every workflow, pinned) | verify |
| `pnpm --filter @aivo/learning-svc coverage:matrix --check` | ci.yml | coverage-matrix | Re-measure the 14×K-12 coverage matrix against the committed baseline | not required |
| whole-app web typecheck at an 8 GB heap (`turbo typecheck`, `NODE_OPTIONS=--max-old-space-size=8192`) | ci.yml | verify-static | Typecheck (incl. the frozen contract schemas) | verify |
| full Metro export (`expo export --platform all`) | mobile.yml | validate | Bundle check (Metro export — proves the OTA payload builds) | validate |
| pgBackRest restore suites (`pnpm backup:restore:test`, `AIVO_REQUIRE_RESTORE_DRILL_TESTS=1`) | ci.yml | release-gate | Backup restore-drill gates (C08 — safety, manifest pin, real restore incl. pgBackRest) | release-gate |
<!-- ci-check-map:end -->

Three of these run on every PR but block nothing: infra-integration,
model-plane-network-policy (`ci:k8s-validate`) and coverage-matrix are not
required contexts and no required job needs them, so a red run there does not
stop a merge. Making them required is an open choice for the CI owner (add
each to `verify`'s `needs`, or to the required contexts).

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
  start no workflow. A PR against `main` runs the full suite; `ci.yml`,
  `e2e.yml` and `e2e-realinfra.yml` also accept `workflow_dispatch` for an
  on-demand run of any branch. The ci.yml agent-eval job (the live pre-merge
  gate) runs on such a dispatch; on `main` the exact-SHA evaluation belongs to
  build-artifacts.
- `dependency-review.yml` was removed: `security.yml` runs the identical
  dependency-review job on every PR and feeds it into `security-gate`.
- gitleaks still runs twice on a push to `main` and on PRs, because BOTH
  `gitleaks / scan` and `Security & Supply-Chain / gitleaks` are required
  status checks on `main` (`scripts/ci/check-branch-protection.mjs`
  REQUIRED_CHECKS, mirrored in `docs/ops/branch-protection.md`). Removing one
  needs the ruleset edited first; otherwise every PR waits on a check that
  never reports.
