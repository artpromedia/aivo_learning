# Production Readiness Report — Residual Remediation (July 2026)

**Branch:** `claude/aivo-production-readiness-y261fq` (base: `main` @ `7c011cc1790cab343a4f0e85b1dca9f8cda95d01`)
**Audited tree:** `b682b54efb1c6947857a988cd215f3146c654de3` (2026-07-16; the final
release-candidate SHA is the branch HEAD at merge — every number below is
reproducible from the tree with the commands shown).
**Companion documents:** [`gap-ledger.md`](./gap-ledger.md) (historical finding
ledger), [release-readiness-report](../platform-completion/release-readiness-report.md)
(machine-generated from `.sweep/release-gate-report.json`),
[content authoring contract](../content/content-pack-authoring-contract.md),
[SLO persistence migration](../devops/slo-persistence-migration.md),
[migration testing](../devops/migration-testing.md),
[agent certification](../quality/agent-certification.md),
[credential matrix](../devops/environment-credential-matrix.json).

> Supersedes the July-12 deep-sweep report (branch `claude/fixes-4om3qk`,
> 31-gate era); that document remains available in git history. Gate count is
> now **36** and all evidence below is from the current tree.

## Decision

**NOT yet production-ready — and the pipeline now enforces that, instead of a
document asserting it.** Every code-level finding from the residual-remediation
scope is implemented end to end and verified locally (all counts below). What
remains are the *live* pipeline artifacts that can only be produced by
executing the now-blocking release DAG with real credentials: image digests,
the sealed post-image agent scorecard, staging smoke evidence, signed store
builds, and live credential validation. None of those can be honestly
fabricated from a workstation — and the release workflows now **fail closed**
when any of them is missing, so a production deploy is mechanically impossible
until each one exists for the exact release SHA.

## What changed in this pass (all verified on the audited tree)

### 1. Content: every pack is a complete instructional sequence

- All **36 seed packs** and all **14 tutor starter packs** were independently
  re-authored: instruction → guided practice → independent practice with
  formative checks → reteach → transfer → summative evidence (19–22 activities
  per pack, enforced minimums per phase and ordering rules).
- Explicit five-level adaptations everywhere: every activity declares its
  functioning levels; LOW_VERBAL / NON_VERBAL / PRE_SYMBOLIC claims require
  authored variants with non-verbal-compatible response modes; every pack
  authors `levelAdaptations` for all five levels. **Absence of metadata never
  implies support.**
- Rubrics (≥2 criteria × ≥3 observable levels) on every summative, free-form
  and draw activity; checksum-verified inline-SVG assets with accessibility
  descriptions (empty asset lists rejected); production publisher/reviewer
  identities (`.local` / example / test domains rejected); publish dates
  enforced (future-dated packs are neither publishable nor servable);
  standards ↔ skills alignment validated both directions.
- `REAL_AUTHORED_PACK_IDS` / `isRealAuthoredPack` are **deleted**. The seed
  registry throws at module load (`assertSeedRegistryValid`) if any pack is
  below the floor; `getSeededPack` date-gates serving. Import/seal/migrate
  tooling: `packages/content-pack/scripts/{author-validate,validate-pack,pack-tool}.mjs`.
- Verified: `packages/content-pack` **244 tests**, tutor-svc **230 tests**
  (incl. 9 starter-pack floor tests), tutor-runtime **23**, lesson-shell
  **75**, mobile **161**, web **1,089** — all green.

### 2. Persistence: no snapshot stores, no escape hatches

- alerts-proxy SLO state moved from in-memory Maps + `service_runtime_state`
  JSONB snapshots to normalized tables (`slo_definitions`, `slo_objectives`,
  `slo_observation_events`, `slo_observed_windows`) with tenant keys, FKs,
  CHECK constraints, indexes and optimistic locking; transaction-safe
  repository; observation-ingestion endpoint; reconciliation tooling
  (`services/alerts-proxy-svc/scripts/reconcile-slo.mjs`); forward + reviewed
  down migrations that carry data in both directions (hand `0054` + journaled
  `0160`). **51 PGlite-backed tests** cover CRUD, optimistic-lock races,
  50-op two-handle concurrency with exact totals, restart/multi-replica
  durability and the migration round trip.
- The alerts-proxy allowlist entry was removed from
  `scripts/check-persistence-stubs.mjs`; the auditor passes with **zero
  findings** and no new entries. Two further allowlisted seams were found to
  mask real problems and were fixed, not re-allowlisted:
  - step-up token replay protection → durable `consumed_step_up_jtis` ledger
    (atomic conflict-based consume; fail-closed in prod/staging; migration
    `0055`/`0161`);
  - whats-working rate limiting → shared durable `invite_rate_limits` bucket
    (replica-safe atomic upsert; fail-closed in prod/staging).
- `AIVO_ALLOW_PGLITE` and `AIVO_SEED_DEMO` are **gone**. Production *and*
  staging unconditionally reject PGlite, local-file stores and demo seeding;
  PGlite remains only in development and test-only entry points
  (`createTestDb`), which production images never execute.

### 3. Agent certification is post-image, automatic, and load-bearing

- `build-artifacts.yml` builds and pushes images **first** (the pre-image eval
  no longer gates builds and is labeled a PR signal), captures the immutable
  GHCR digests, then automatically calls `agent-certification.yml` with those
  exact digests. Certification boots the images **by digest** in an isolated
  docker network (postgres + nats + ai-svc + tutor-svc), waits for health, and
  drives the live-model behavioral suite through the production HTTP surface
  (`POST /api/ai/tutor-agent/turn` → the agent orchestrator loop), deriving
  assertions exclusively from live responses. Evidence binds Git SHA, both
  image digests, provider, model, corpus/scenario/orchestrator hashes and the
  raw evidence digest; raw evidence uploads to the KMS-backed store before
  sealing; independent verification rejects anything but `executionMode:
  post-image-http`.
- The release manifest embeds the sealed scorecard digest, evidence-manifest
  digest, provider/model and certification run id;
  `verify-release-manifest.mjs` fails without them. `deploy-staging.yml` and
  `deploy-production.yml` gate every deploy job on `verify-certification`;
  Helm mounts the scorecard and injects each service's expected digest; both
  services refuse to boot on missing/null/pre-image/stale/mismatched digests.
- Regression coverage proving release is blocked: **62** node tests
  (scorecard/manifest/DAG seams: unsafe responses, provider fallback via
  served-model checks, wrong model, wrong SHA, wrong digest per service,
  missing evidence, tampered files, pre-image scorecards), **37**
  certification pytest (incl. evidence-store/KMS unavailability never
  sealing), **18** tutor-svc verifier tests, and 4 new seams in
  `check-agentic-release.mjs` (mutation-tested).

### 4. Infrastructure and credentials: automation, not templates

- `infra/terraform/` (3 roots, 7 modules; `fmt`/`validate` clean): CloudNativePG
  HA PostgreSQL, authenticated Redis, JetStream NATS with required authz,
  MinIO object storage (per-class buckets with versioning, retention, WORM
  and lifecycle rules), Vault-KES KMS keys for transcript/DSAR/report/
  agent-evidence data, Vault core config and External Secrets Operator.
- ESO is **enabled in staging and production** helm values with complete
  remoteRef blocks; the last static Kubernetes Secret template was replaced
  by an ExternalSecret; zero `kind: Secret` manifests remain outside
  documented bootstrap exceptions.
- `secret-preflight` is no longer presence-only: full-matrix semantic checks
  plus **live authenticated probes** (Postgres privileges, Redis AUTH, NATS,
  S3 canary + SSE-KMS, Stripe mode-vs-environment, Postmark, Twilio, APNs
  token mint, FCM OAuth, Sentry, PagerDuty/Opsgenie, Google/Clever/ClassLink,
  Vault, agent-eval model pinning) — never printing values; skip-live honored
  only in development; **22 unit tests** green.
- Credential matrix: **zero `requires_decision` rows remain.** Every one of
  the 46 unresolved production rows now carries an explicit decision,
  rationale and concrete automation (Vault path, Terraform resource, ESO
  target, generation command). Rows flip to `present` **only** via
  `scripts/ops/validate-credential.mjs` after successful live validation with
  recorded evidence — none were flipped by hand, so the matrix remains an
  honest inventory (production: 28 present · 39 missing-with-automation ·
  7 unsafe_default pending Vault-generated replacements).

### 5. Migration and release testing is blocking

- New `migration-cycle` CI (in `migrations.yml`, called from `ci.yml` on every
  push, migration-path PRs, and nightly): sanitized production-like snapshot
  at the previous release point → upgrade to head → data/constraint/FK/
  schema-drift verification → rollback through the reviewed down migrations →
  restored-schema equality (catalog + normalized dump diff) with data
  survival → upgrade again → DB-backed application suites. Covers **all four
  migration systems** (packages/db journal — 178 down files; hand SQL chain;
  apps/web journal — 41 newly generated + reviewed down files; service-local
  SQL dirs). Missing, irreversible or unexercised down migrations fail CI.
  Independently re-executed on this tree: `packages-db` PASS (baseline 159 +
  3-migration window incl. `0160`/`0161`) and `web` PASS (38 + 3).
- Full Node and Python suites, real Postgres/Redis/NATS/object-storage
  integration jobs, browser E2E with explicit negative-RBAC/cross-tenant
  steps, and the jest-expo mobile persona suite are required jobs with no
  `continue-on-error` and no skipped-equals-green paths.
- Signed production-profile iOS/Android EAS builds are required for release:
  missing `EXPO_TOKEN`, missing store credentials, or quota exhaustion now
  **fail** (`mobile-build.yml` / `mobile-release.yml` assert real signed
  artifacts and emit `mobile-release-evidence.json`).

## Release-gate state (regenerated from this tree)

`pnpm release:gate` → **36/36 PASS, zero findings at every severity** (see
[release-readiness-report](../platform-completion/release-readiness-report.md),
regenerated by `scripts/ci/generate-readiness-report.mjs` from the same run).

## Local verification evidence (this tree)

| Suite | Result |
| --- | --- |
| Release gate (36 auditors, zero-tolerance) | 36/36 PASS |
| `@aivo/content-pack` | 244 pass |
| tutor-svc (`tsx --test`) | 228 pass / 2 db-gated skips |
| tutor-runtime / lesson-shell / mobile | 23 / 75 / 161 pass |
| apps/web (vitest) | 1,089 pass (142 files) |
| alerts-proxy-svc (PGlite integration) | 51 pass |
| identity-svc | 205 pass / 116 db-gated skips |
| ai-svc certification + eval harness (pytest) | 43 pass / 1 offline skip |
| release-DAG script tests (node) | 62 pass |
| secret-preflight logic tests | 22 pass |
| migration cycle (packages-db, web) | PASS / PASS |
| down-file coverage | 178/178 + 41/41 |
| `check-persistence-stubs` / `check-prod-no-demo` / `check-no-coming-soon` | 0 findings each |

## What must still happen before a production GO (produced by the pipeline, not this document)

1. **Terraform apply + Vault seeding** (operator-run, fully automated by
   `infra/terraform` + `scripts/ops/vault-seed-paths.sh`), then
   `node scripts/ops/validate-credential.mjs --env production --all` until the
   credential matrix shows **zero** missing/unsafe_default production rows —
   the only mechanism that can flip rows to `present`.
2. **A release run of `build-artifacts.yml`** on the release SHA: immutable
   image digests, automatic post-image certification (sealed scorecard +
   evidence digests) and the certification-bound release manifest.
3. **Staging deploy + smoke** via `deploy-staging.yml` (which now hard-gates
   on certification and live secret preflight) with recorded smoke evidence.
4. **Signed production iOS/Android builds** via `mobile-release.yml`
   (`mobile-release-evidence.json` with store build ids).
5. Branch protection: mark `migration-cycle`, `verify-certification` and the
   full suites as required checks (repository settings; not controllable from
   the repo).

Nothing in this report claims a capability that is not covered by an
executable check named here, and no gate, matrix row, or allowlist was
weakened to make a number green: the persistence-auditor allowlist shrank by
three entries (one migrated, two fixed), the release gate grew stricter, and
the credential matrix still tells the truth.
