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
So is `gitleaks-history.yml` (weekly, `workflow_dispatch`): gitleaks over the
whole git history with the same pinned image and `.gitleaks.toml`, minus the
reviewed `.gitleaks-history-baseline.json`. It is report-only
(`GITLEAKS_HISTORY_ENFORCE: "false"`) until a person triages its first run;
it is never a required check.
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

Every `*.test.mjs` under `scripts/ci/__tests__/` and `scripts/__tests__/`, and
every Python unittest file there (`test_*.py`, `*_test.py`), must be run by a
workflow job. verify-static enforces that with
`scripts/ci/check-script-tests-wired.mjs`, which resolves what each job runs
(`package.json` scripts, shell and Node globs, working directories) and fails
on a test file that no job runs:

```bash
node scripts/ci/check-script-tests-wired.mjs          # the check; --list shows which job runs each file
node --test --test-concurrency=1 "scripts/ci/__tests__/*.test.mjs" "scripts/__tests__/*.test.mjs"   # both folders, about 17 minutes
python3 -m unittest scripts/ci/__tests__/test_agent_certification_access.py
```

A new test file fails the check until a workflow step names it or a glob
covers it. `node --test <directory>` runs nothing on Node 22, so a directory
argument does not count; unittest discovery and pytest are not resolved, so
name a Python file with `python3 -m unittest <file>`. A test that no job can
run (it needs a tool or a service that no job provides) is recorded with its
reason in `scripts/ci/script-tests-not-in-ci.json`; the check prints every
such entry on each run, and the list is empty today. Run both folders one
file at a time, as above: `scripts/__tests__/auditor-mutation.test.mjs` plants
probe files in the checked-out tree while it runs, and the suites that scan
the tree should not run beside it. Five cases skip without their tool or
database (three pgBackRest restore cases, the gitleaks canary without
`GITLEAKS_BIN`, the mastery reconciliation without
`AIVO_CC08_RECONCILE_DATABASE_URL`); CI provides them in `release-gate`,
`gitleaks.yml` and `model-program-integration`.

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
| `pnpm ci:k8s-validate` (renders the staging values, e.g. the `LOG_LEVEL` change) | ci.yml | model-plane-network-policy | Kubernetes deploy-target render + kubeconform (incl. model plane + gateway) | verify |
| actionlint on every workflow, the staging fixture workflow included (added for S23) | ci.yml | verify-static | actionlint (every workflow, pinned) | verify |
| `pnpm --filter @aivo/learning-svc coverage:matrix --check` | ci.yml | coverage-matrix | Re-measure the 14×K-12 coverage matrix against the committed baseline | verify |
| whole-app web typecheck at an 8 GB heap (`turbo typecheck`, `NODE_OPTIONS=--max-old-space-size=8192`) | ci.yml | verify-static | Typecheck (incl. the frozen contract schemas) | verify |
| full Metro export (`expo export --platform all`) | mobile.yml | validate | Bundle check (Metro export — proves the OTA payload builds) | validate |
| pgBackRest restore suites (`pnpm backup:restore:test`, `AIVO_REQUIRE_RESTORE_DRILL_TESTS=1`) | ci.yml | release-gate | Backup restore-drill gates (C08 — safety, manifest pin, real restore incl. pgBackRest) | release-gate |
<!-- ci-check-map:end -->

model-plane-network-policy (`ci:k8s-validate`) and coverage-matrix are in
`verify`'s `needs`, so a red run there fails the required `verify` context
(the owner accepted this default on 2026-11-15, after both passed in main CI
run 43711721296). infra-integration still runs on every PR but blocks
nothing: it is not a required context and no required job needs it, by
the same decision.

## Runner memory budget

GitHub-hosted runners for this repository have 2 cores, 7,931 MB of memory
and 3,071 MB of swap; `free -m` shows about 6,900 MB available when a step
starts. A step that outgrows that loses its runner ("The runner has received a
shutdown signal") and leaves no failing test behind, so each heavy step prints
`free -m` before and after and `/usr/bin/time`'s "largest process peaked at
… kB". Read that line in the step's log; past the threshold, make the change
named before the runner is lost. "Local" peaks are the RSS of the step's
process tree sampled every 2 s on a 4-core machine. Recorded 2026-11-15.

| job · step | heap ceiling | beside it | measured peak | threshold and next move |
| --- | --- | --- | --- | --- |
| ci.yml verify-build-target (@aivo/web) · Build | 5120 MB, `NEXT_BUILD_CACHE=off` | turbo's dependency builds | 6,102,896 kB in 580 s (CI 43684510183), about 1.0 GiB under the memory available; 9.1 GB and a lost runner at 8192 MB with the cache (CI 43676636033) | 6,500,000 kB: measure 4608 and 4096 (4.8 GB cold under 4096; 3072 runs out of heap); a heap error there means a larger runner |
| ci.yml verify-build-target (platform-admin, packages, help-center, shop) · Build | 8192 MB | turbo's dependency builds | 2,177,444 / 1,925,696 / 756,556 / 692,464 kB (CI 43684510183) | none near the limit |
| ci.yml real-service-journeys · Build the production web app for the public enquiry browser journey | 5120 MB, `NEXT_BUILD_CACHE=off` | Postgres, NATS and Redis containers | 6.25 GB, 347 s (local); the first CI number is this step's first run | as the web build above |
| ci.yml real-service-journeys · Public enquiry form → platform lead queue | web `next start` 2048 MB; platform-admin `next dev` 4096 MB | comms-svc, admin-svc, Chromium, Postgres, NATS, Redis | 4.24 GB in all: web 1.16 GB, platform-admin 1.32 GB, Chromium 0.8 GB (local). With web as `next dev`, its server alone reached 8,062,432 kB and was killed (local); CI 43681613449 lost its runner | 6,000,000 kB: platform-admin's dev server is the remaining compiler; build it as the web app is |
| ci.yml verify-static · Typecheck | 8192 MB, `--concurrency=2` | one other package's tsc | web's tsc alone 5,794,784 kB in 159 s (local); no CI peak yet | 6,500,000 kB or a lost runner: run web's typecheck on its own |
| ci.yml infra-integration · Real-infra event-chain E2E | web `next dev --turbopack`, 6144 MB (e2e/playwright.config.ts's default webServer) | Redis, Postgres and NATS containers; an API-only spec, no browser | none yet; the next run prints it | 6,000,000 kB or a lost runner: run it on a production build as real-service-journeys does |
| ci.yml verify-web-test · Full web unit suite (4 shards) | none set | nothing | none yet; the next run prints it | a lost runner, or a peak near 6,500,000 kB |
| e2e.yml · Build production web; e2e-realinfra.yml · Build the web app for k6 | 5120 MB, `NEXT_BUILD_CACHE=off` | Postgres, NATS, object storage (k6) | 5.6 GB in 223 s (k6, CI 43369814778) | as the web build above |
| e2e.yml api-lanes · API E2E shards (`next dev`) | 4 GB | the suite's services | 1.8 / 3.3 / 4.9 / 6.0 GB dev-server peaks over four shards; one dev server for the whole suite reached 10.7 GB | split a shard further |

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
