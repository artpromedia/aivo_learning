# Source-Repo CI/CD Comparison

**Deliverable:** AIVO migration — CI/CD pipeline comparison of the two source repos against the target.
**Date:** 2026-06-26
**Repos compared:**
- `AIVO-LMS` (`/home/user/AIVO-LMS`) — inventory: `scratchpad/inv/aivo-lms.md`
- `aivo-platform` (`/home/user/aivo-platform`) — inventory: `scratchpad/inv/aivo-platform.md`
- `AIVO-LEARNING-ENTERPRISE-READY` (target, this repo) — inventory: `scratchpad/inv/target.md`, registry: `ci/components.json`

Machine-readable per-workflow matrix: `docs/devops/source-pipeline-matrix.json` (22 workflows).

---

## 1. Executive Summary

Both source repos ship to **k3s on Hetzner** via **GHCR (`ghcr.io/artpromedia`)** and share AIVO's service taxonomy, but they sit at opposite ends of the safety/coverage trade.

- **AIVO-LMS** has the **deepest test coverage** (custom code ratchets, a11y, RBAC/data-isolation, journey + sprint e2e, persistence-contract) and a complete end-to-end `build → staging → smoke → migrate → prod` shape — but its **deploy safety is the worst** of the three: staging ships mutable `:latest`, production can fall back to `:latest`, migrations run `db:push --force` driven by a Python PTY with no backup, and production tolerates up to **3 service failures**.
- **aivo-platform** has the **strongest production-deploy patterns** in the entire estate: **canary-first** rollout (5-min observation + restart gate), **wave-based gradual rollout** (6 services/wave), **migration-as-K8s-Job**, **crane-based re-tag-by-digest** for release minting, **7-tool security scanning that scans final images**, and **SOC2 weekly evidence**. It is undermined by pervasive `continue-on-error: true` on required gates, emergency bypass flags (`skip_tests`/`skip_approval`/`skip_canary`), service lists duplicated in 6+ places, mutable `:latest`, and **no automated rollback**.
- **The target** already has the single thing **neither source has**: a **fail-closed, digest-pinned promotion model** — production literally cannot run an image staging did not certify (`staging-certified-<commit>` marker), with cosign keyless signing, SBOM + provenance, and blocking Trivy CRITICAL on its frontend images. The target's gap is **breadth**: 28 of 30 backend services are not built or deployed by CI at all, even though the shared `docker/Dockerfile.{service,python-service,webapp}` and `ci/components.json` registry already exist.

**Conclusion:** carry the target's promotion model forward as the spine, graft aivo-platform's production-rollout and security patterns onto it, adopt AIVO-LMS's test ratchets, and reject both sources' tagging, migration, and failure-tolerance patterns.

---

## 2. AIVO-LMS Pipeline Summary

| Workflow | File | Purpose | Trigger | Deploy target | Notes |
|---|---|---|---|---|---|
| CI | `ci.yml` | Lint/typecheck, repo+Python+mobile tests, i18n parity, BFF e2e, a11y, bundle budget, RBAC/data-isolation, journey e2e, custom ratchets | push/PR `main`,`develop` | none | Deepest test coverage of any source workflow. Leaks: codecov `continue-on-error` (ln 80/665), ai-svc tests `|| true` (ln 696-700), mobile `tsc/expo || true` (ln 757) |
| Security Scan | `security-scan.yml` | pnpm audit, pip-audit, Trivy fs CRITICAL, TruffleHog, Bandit, Ruff | push/PR | none | Trivy is **source-only**, never scans the built image; SARIF upload `continue-on-error`; no cosign/SBOM |
| CodeQL | `codeql.yml` | SAST JS/TS + Python (`security-and-quality`) | push/PR + weekly | none | Clean; Python matrix arm worth adopting |
| Deploy Staging | `deploy-staging.yml` | Build Node+Python images, Helm-deploy ~19 svcs + web-admin | push `develop`, dispatch | `aivo-staging` | Pushes **`:latest`** (mutable, ln 92-96); no digest pinning; no certification marker |
| Deploy Production | `deploy-production.yml` | `prod:check --strict`, Helm-deploy all svcs, alerts-proxy smoke gate | release, dispatch | `aivo` (prod) | `sha-<12>` tag but **falls back to `:latest`** (ln 120); **allows >3 failures** (ln 204) |
| Deploy Hetzner (E2E) | `deploy-hetzner.yml` (1324 ln) | build matrix → push → staging → smoke → **migrate prod DB** → prod → health | push `main`, dispatch | staging + prod | Correct end-to-end *shape*; **`db:push --force` via Python PTY** (ln 851-904, 862), no backup, allow-3-failures |
| Rollback | `rollback.yml` | Per-/all-service `helm rollback`; prod-approval gate | dispatch | staging/prod | K8s only; **DB not rolled back**; no post-rollback smoke |
| Migrations | `migrations.yml` | `db:push --force` or drizzle-kit studio | dispatch | per-env | **No dry-run, no approval-scoped diff, no backup** |
| Smoke Tests | `smoke-tests.yml` | Reusable (`workflow_call`) post-deploy smoke | called | per-env | Reusable smoke pattern target lacks |
| Infra Deploy | `infra-deploy.yml` | Helm apply on `infra/helm/**` change | path push | prod | **Auto-apply to prod, no plan/approval** |
| Mobile Release | `mobile-release.yml` (+`mobile-build`,`browserstack-upload`) | EAS build/release + BrowserStack QA | release/dispatch | stores/OTA | BrowserStack arm worth adapting |

*(Plus ~30 specialized marketing/a11y/load/drift/no-stub workflows — out of migration scope.)*

---

## 3. aivo-platform Pipeline Summary

| Workflow | File | Purpose | Trigger | Deploy target | Notes |
|---|---|---|---|---|---|
| CI Unified | `ci-unified.yml` | install, lint, typecheck, test (PG15/Redis7), security, E2E, turbo build, parallel docker build (max 4) | PR/release/dispatch | wired | Docker retry/backoff good. typecheck/Prettier/E2E all **`continue-on-error: true`** (ln 264/223/446); `skip_tests` input |
| Deploy Hetzner Staging | `deploy-hetzner-staging.yml` | CI → push 43 images → staging waves → smoke → release re-tag (crane) → approval → **canary** → full rollout → prod smoke → Prisma Job migrations | push `main`, dispatch | staging + prod | **Strongest prod patterns** (canary, waves, crane re-tag, migration-Job). UNSAFE: `:latest` (ln 193-195/294/382-386), no rollback, `skip_*` flags, service lists ×6 |
| Deploy Hetzner Production | `deploy-hetzner-production.yml` | **Validate all 43 images exist** → approval → canary → waves → smoke → migrations | release, dispatch | `aivo-prod` | Image-existence precheck is excellent. `skip_approval`/`skip_canary` flags; `cancel-in-progress:false` (correct) |
| Deploy Multi-Region | `deploy-hetzner-multiregion.yml` | [FUTURE] multi-region canary (DISABLED) | dispatch | inert | Dead; target is single-region |
| Auth-Svc Migrations | `auth-svc-migrations.yml` | Prisma `migrate deploy`; staging auto/prod manual; drift diff | path PR/dispatch | per-env | Forward-ordered migrations (sound). **Drift check non-fatal** `|| echo warning` (ln 86); no backup/rollback |
| Security Scan | `security-scan.yml` | **7 tools**: pnpm audit, Snyk, Trivy (fs + **per-image**), CodeQL, Semgrep, Gitleaks, TruffleHog | daily + PR/dispatch | none | Only source workflow that **scans final images**. Most jobs `continue-on-error: true` (advisory only) |
| SOC2 Evidence | `soc2-evidence.yml` | Weekly SOC2 control evidence; alert <80% healthy | weekly/dispatch | none | Unique enterprise value; needs compliance-svc |
| E2E Testing | `e2e-testing.yml` (+`e2e-tests.yml`) | Playwright (web) + Patrol (Flutter) | push/PR | none | E2E `continue-on-error: true` defeats the gate |
| Mobile CI | `mobile-ci.yml` | Flutter build/test iOS/Android/web | push/PR | none | **Flutter** — stack mismatch with target Expo |
| Create Release | `create-release.yml` | GH release + **crane re-tag main-<sha> → v X.Y.Z** | dispatch | GHCR | crane re-tag-by-digest = correct release minting |
| Build and Push | `build.yml` | Ad-hoc manual build (disabled) | dispatch | GHCR | Pipeline escape hatch — reject |

*(Plus integration/performance/coverage/accessibility/tenant-isolation/dependency-update — secondary.)*

---

## 4. Head-to-Head Comparison

| Category | Winner | Justification |
|---|---|---|
| **Strongest PR validation** | **AIVO-LMS** (`ci.yml`) | Deepest, most domain-specific gates: custom ratchets (bare-fetch, admin-destructive-confirm, audited-writes, file-length), i18n parity, a11y axe, RBAC + data-isolation + learner-under-parent privacy, persistence-contract, journey/sprint12 e2e. aivo-platform's `ci-unified.yml` is broad but neuters itself with `continue-on-error` on typecheck/Prettier/E2E. **Caveat:** strip LMS's `|| true` leaks before adopting. |
| **Strongest build matrix** | **aivo-platform** (`deploy-hetzner-staging.yml`) | Builds **all 43** TS/Python/web images in one pass with bounded parallelism (max 4) and 2-attempt retry/backoff. LMS serializes Node-after-Python on a single Docker daemon (90 min) and side-loads web-v2 via `k3s ctr import` (non-uniform). Neither is manifest-driven — both hard-code service lists (the flaw the target's `ci/components.json` fixes). |
| **Strongest Docker build/push** | **aivo-platform** | Uniform `Dockerfile.service`/`Dockerfile.webapp` + per-svc Python Dockerfiles, retry/backoff, **crane re-tag-by-digest** for release tags (`create-release.yml`). LMS's web-v2 local-build/side-load is a one-off. Both still publish mutable `:latest` — neither is acceptable as-is. |
| **Safest staging deploy** | **Neither — target wins** | Both sources deploy mutable `:latest` to staging (LMS ln 92-96; platform ln 193-195). Only the target's `deploy-staging.yml` resolves a digest, deploys via kustomize, runs a health gate, then stamps `staging-certified-<commit>`. Of the two sources, aivo-platform is marginally better (also emits immutable `sha-<full>`), but neither certifies. |
| **Safest production deploy** | **aivo-platform** (`deploy-hetzner-production.yml`) | Validates every release image exists in GHCR, then **canary (5-min observe, fail if restarts>2)** before **wave-based** full rollout. Far safer than LMS's all-at-once Helm deploy that tolerates 3 failures. But it still ships tagged (not digest-pinned) images and exposes `skip_canary`/`skip_approval`. The target's digest-pinned promotion is the safer *gate*; aivo-platform owns the safer *rollout mechanics*. The winning design merges both. |
| **Safest DB migration** | **aivo-platform** (`auth-svc-migrations.yml` + Job in staging pipeline) | Forward-ordered **Prisma `migrate deploy`** run as an ephemeral **K8s Job** against the direct `:5432` port (bypassing PgBouncer for advisory locks), executed **after** smoke. Decisively safer than LMS's **`db:push --force`** driven by a fragile Python PTY with no backup and non-reversible diffs. Neither has rollback or a mandatory pre-migration backup — both must be added. |
| **Best rollback** | **AIVO-LMS** (`rollback.yml`) | LMS at least *has* a rollback workflow: per-/all-service `helm rollback` with a production-approval gate. aivo-platform has **no automated rollback at all** (manual re-tag/re-apply). Both omit DB rollback and post-rollback smoke. |
| **Best security / supply-chain gates** | **Split: aivo-platform (breadth) + target (supply-chain)** | aivo-platform runs **7 tools and scans the final image** (Trivy per-service post-build) — the exact gap in LMS and target, which both scan source only. But aivo-platform's gates are advisory (`continue-on-error`). The target uniquely has **cosign keyless signing, SBOM, provenance, and *blocking* Trivy CRITICAL** on web/help-center. Winner = combine: target's signing/attestation + aivo-platform's tool breadth + final-image scanning, all fail-closed. |
| **Best smoke / E2E strategy** | **AIVO-LMS** (`smoke-tests.yml` reusable + `ci.yml` e2e) | Reusable `workflow_call` smoke parametrized by env/version, plus the alerts-proxy health gate and rich e2e in CI. aivo-platform's smoke is inline and its E2E is `continue-on-error`. The target has a health gate but **no functional smoke** — LMS's reusable pattern fills that gap directly. |
| **Workflows that should NOT be reused** | — | `deploy-hetzner-multiregion.yml` (dead/disabled), `mobile-ci.yml` (Flutter vs target Expo), `build.yml` (ad-hoc pipeline bypass), LMS `migrations.yml` and the `db:push --force` paths in `deploy-hetzner.yml`, LMS `infra-deploy.yml` (auto-apply to prod, no plan), and both sources' staging-`:latest` deploy jobs. |

---

## 5. Strongest Reusable Patterns to Carry Forward

**From aivo-platform:**
- **Canary-first production rollout** — 5 canary pods, 5-min observation, fail if restarts > 2 or status != Running (`deploy-hetzner-staging.yml` ln 1020-1160).
- **Wave-based gradual rollout** — 6 services/wave with pauses, fail if too many incomplete (ln 1165-1372). Bounds blast radius.
- **Migration-as-K8s-Job** — Prisma `migrate deploy` as an ephemeral Job on direct `:5432`, run after smoke (ln 1443-1523).
- **Release minting by digest** — `crane`-based re-tag `main-<sha> → v X.Y.Z` without rebuild (`create-release.yml`); same digest, new name.
- **Image-existence validation gate** before deploy (`deploy-hetzner-production.yml`) — refuse to start if any required image is missing.
- **Final-image vulnerability scanning** — Trivy on each built image, not just source (`security-scan.yml`).
- **SOC2 weekly evidence collection** (`soc2-evidence.yml`) for enterprise/compliance posture.
- **Bounded-parallelism Docker build with retry/backoff** (`ci-unified.yml` ln 657-692).

**From AIVO-LMS:**
- **Custom code ratchets** — bare-fetch, admin-destructive-confirm, answer-choice-caps, file-length, audited-writes (`ci.yml`).
- **Domain test gates** — i18n parity, a11y axe (critical/serious block), RBAC + data-isolation + learner-under-parent privacy, persistence-contract, journey/sprint12 e2e.
- **Reusable `workflow_call` smoke** parametrized by environment + version (`smoke-tests.yml`).
- **Service-specific deploy-time health gate** — alerts-proxy port-forward `/api/alerts/health` blocks the release (`deploy-production.yml`).
- **A rollback workflow that exists** — per-/all-service with production-approval (`rollback.yml`).
- **CodeQL Python matrix arm** (`codeql.yml`).

**From the target (already present — keep):**
- **Build-once, promote-by-digest**, fail-closed `staging-certified-<commit>` marker; cosign keyless signing; SBOM + provenance; blocking Trivy CRITICAL; `ci/components.json` single source of truth.

---

## 6. Unsafe / Obsolete Patterns to REJECT

| Pattern | Where it lives | Why unsafe | Replacement |
|---|---|---|---|
| Mutable `:latest` deploys | LMS `deploy-staging.yml` ln 92-96, `deploy-hetzner.yml`; platform `deploy-hetzner-staging.yml` ln 193-195/294/382-386 | Tag silently re-points; pods pull unexpected code; no traceability; breaks rollback | Deploy by `sha256` **digest** resolved from `ci/components.json`; `:latest` never referenced by a manifest |
| `db:push --force` (Drizzle) | LMS `migrations.yml`, `deploy-hetzner.yml` ln 862 | Non-reversible auto-diff, no dry-run, no backup; driven by a fragile Python PTY matching prompt substrings | Versioned forward migrations applied as a pre-deploy **K8s Job** (adapt platform's Prisma-Job model) + mandatory `pg_dump` backup |
| `continue-on-error: true` on required gates | platform `ci-unified.yml` ln 264/223/446, all `security-scan.yml` jobs; LMS codecov (ln 80/665), `ai-svc || true` (ln 696-700), mobile `tsc/expo || true` (ln 757) | Failures are logged but ignored; the gate is theater — broken code/vulns proceed | Gates **fail-closed**; remove `|| true`; only genuinely-optional steps may be non-fatal, and explicitly labeled |
| Allow-N-failures in deploy | LMS `deploy-hetzner.yml` ln 204 / `deploy-production.yml` (`>3` fails) | Ships a partially-broken cluster; inconsistent service mesh state | Any service failure **fails the deploy** and triggers rollback; use canary + waves to bound blast radius, not to tolerate failure |
| No digest pinning in K8s | LMS Helm values; platform kustomize `edit set image` (tags) | Re-pushed tag changes content without K8s re-pull; rollback may load different code than expected | `kustomize`/Helm pinned to `image@sha256:…`; CI writes the digest from the release manifest |
| Emergency skip flags | platform `skip_tests`, `skip_approval`, `skip_canary` (staging/prod workflows) | Bypass tests, human approval, and canary with no enforced logging or second approver | Remove. If a break-glass path is unavoidable, gate it behind a separate approver + immutable audit record; never the default workflow |
| Duplicated service lists | platform service matrices in 6+ places (`deploy-hetzner-staging.yml` ln 155/256/355, `-production.yml` ln 104-121, release-tag ln 906-923); LMS hard-coded job lists | Drift: a new service is silently un-built or un-deployed; hard to audit coverage | **Single source of truth** `ci/components.json` drives every matrix, deploy, smoke, and host-routing check |
| Source-only image scanning | LMS `security-scan.yml` (Trivy fs only); target (frontend source) | Runtime CVEs in the final image layers are never detected | Trivy/Grype on the **built image** post-build, blocking on CRITICAL (adopt platform's per-image scan, make it fatal) |
| Auto-apply infra to prod | LMS `infra-deploy.yml` (path-triggered apply) | Infra change reaches prod with no plan diff or approval | `infra-plan.yml` (plan on PR) + `infra-deploy.yml` (apply on approval) |

---

## 7. Target Requirements Present in NEITHER Source

These are required by the target architecture and are **absent from both AIVO-LMS and aivo-platform**:

1. **Build-once, promote-by-digest across ALL services.** Both sources rebuild/re-tag per environment and deploy by *tag*. The target requires the *same `sha256` digest* built once to flow staging → production for every one of the 30 services + 3 webapps (extending the model already working for web-learner/help-center).
2. **Single source-of-truth component registry.** `ci/components.json` already exists and declares all components, build args, Dockerfiles, ports, health paths, deploy method, and host routing. Neither source has this — both hard-code service lists in multiple workflows. **No workflow may hard-code a service list.**
3. **Staging-certified promotion gate.** The `staging-certified-<commit>` marker + digest-mismatch refusal in `deploy-production.yml` means **production cannot run what staging did not certify**. Neither source enforces this; both can deploy a tag to prod that never passed staging.
4. **Host-routing verification.** `ci/components.json` records that 8 hosts in `infra/k8s/overlays/hetzner/web-ingress.yaml` (`aivolearning.com`, `www`, `teacher`, `parent`, `district`, `author`, `creator`, `docs`) route to apps **not present in this repo** (`hostRoutingGaps`). A smoke gate must fail if any such host is advertised live without a backing deployment — a deployment-integrity check neither source performs.
5. **Platform-admin / district separation, enforced.** The target's `admin:separation` CI gate keeps platform-admin code out of the customer app, and platform-admin sits behind Cloudflare Access (One-time PIN, staff email allowlist, with the app's own password + MFA behind it) + CF-IP allowlist on a dedicated ingress. (Note: target's `platform-admin-image.yml` is currently built **without Trivy**; a gap to close, not a pattern to copy.)
6. **Keyless cosign signing + SBOM + provenance as a release gate.** Present in target (`sbom-sign.yml`, web/help-center attestations); absent in both sources.

---

## 8. Recommended Target Architecture

The migrated pipeline keeps the target's fail-closed promotion spine and extends it from 2 webapps to all 33 components, grafting in aivo-platform's rollout/migration patterns and AIVO-LMS's test depth.

**`ci/components.json` is the root of truth.** Every workflow below derives its matrix and deploy parameters from it — no hard-coded service lists anywhere.

1. **`build-artifacts.yml`** — on push to `main`/tags, reads `components.json`, builds each component once via its declared `dockerfile`/`buildArgs` (shared `docker/Dockerfile.{service,python-service,webapp}` and the app Dockerfiles already in-repo), runs **Trivy CRITICAL on the built image (blocking)**, generates **SBOM + provenance**, **cosign keyless-signs**, pushes by **digest** under `sha-<commit>`. Bounded parallelism + retry (from aivo-platform).
2. **`scripts/ci/build-release-manifest.mjs`** → **release manifest** — captures the `sha256` digest of every component for the commit. This manifest is the *only* thing downstream deploys consume.
3. **`deploy-staging.yml`** (extend existing) — resolves digests from the manifest, deploys each component by its declared `deploy` method (`helm` for services, `kustomize-web`/`kustomize-overlay` for apps) to `aivo-staging`, runs the **health gate**, then a **reusable functional smoke** (`smoke.yml`, adapted from LMS `smoke-tests.yml`) keyed off each component's `health` path, then stamps **`staging-certified-<commit>`**.
4. **`deploy-production.yml`** (extend existing) — **image-existence/digest precheck** (from aivo-platform), **refuses to promote** unless `sha-<commit>` and `staging-certified-<commit>` resolve to the **same digest**; requires GitHub Environment approval; deploys the **identical digests** via **canary-first → wave-based** rollout (from aivo-platform); **any** failure aborts and triggers rollback.
5. **`smoke.yml`** — reusable `workflow_call`, parametrized by environment, iterating `components.json` health endpoints + the **host-routing verification** (fail on advertised-but-unbacked hosts from `hostRoutingGaps`).
6. **`rollback.yml`** (extend existing beyond web/help-center) — `kubectl rollout undo` / `helm rollback` per component, with a **post-rollback health/smoke gate** and a GitHub Deployment status record (the audit gap noted in target).
7. **`security.yml`** — consolidated, fail-closed: pnpm/pip audit, CodeQL (JS/TS **+ Python**), Semgrep, Gitleaks + TruffleHog, and **final-image Trivy** for every component (closes the platform-admin no-scan gap).
8. **`migrations.yml`** — versioned forward migrations as a **pre-deploy K8s Job** (Prisma-Job model), **fatal** drift check, **mandatory `pg_dump` backup** before apply, and a documented `migrate resolve --rolled-back` path.
9. **`infra-plan.yml` / `infra-deploy.yml`** — Terraform/Helm **plan on PR**, **apply on approval** (replacing LMS auto-apply).
10. **`mobile.yml`** (keep) — Expo EAS OTA with `runtimeVersion`; add native-build scanning.

---

## 9. Migration Plan (Phased)

**P0 — Keep the working frontend pipeline (no regressions).**
Freeze and protect the target's existing, *correct* pipeline: `web-image.yml`, `help-center-image.yml`, `deploy-staging.yml` (+certify), `deploy-production.yml` (digest-pinned), `rollback.yml`, `sbom-sign.yml`, `codeql.yml`, `gitleaks.yml`, `e2e.yml`, `mobile.yml`. Land `ci/components.json` as canonical (done). Deliverable: nothing breaks; web-learner/help-center continue to promote by certified digest.

**P1 — Backend image build matrix + release manifest.**
Implement `build-artifacts.yml` driven by `components.json` for all 30 services + 3 webapps using the existing shared Dockerfiles; add blocking image Trivy + SBOM + cosign for each; emit the release manifest. **Add the missing Trivy scan to `platform-admin-image.yml`** here. Exit criteria: every required component produces a signed, scanned, digest-addressed image on `main`.

**P2 — Helm-based multi-service deploy.**
Extend `deploy-staging.yml`/`deploy-production.yml` to deploy all components by their declared `deploy` method, consuming the manifest's digests. Add canary-first + wave-based rollout (aivo-platform). Wire the `staging-certified` gate across the full set. Exit criteria: a backend service can be promoted staging → prod by certified digest with bounded-blast-radius rollout.

**P3 — Migrations, security, infra, mobile.**
Ship `migrations.yml` (Job-based, fatal drift, mandatory backup), consolidated fail-closed `security.yml` (7 tools + final-image scan), `infra-plan.yml`/`infra-deploy.yml` (plan/approve/apply), and reusable `smoke.yml` with host-routing verification. Adapt aivo-platform `soc2-evidence.yml` once a compliance evidence source is deployed. Exit criteria: migrations, infra, and security are all gated and reproducible.

**P4 — Branch protection + certification enforcement.**
Make all gates **required** branch-protection checks (CI, security, e2e, image scans). Enforce production environment approval + the digest-mismatch refusal. Remove every `continue-on-error` on a required gate and every emergency `skip_*` flag (or move break-glass behind a second approver + audit record). Exit criteria: it is structurally impossible to ship an unscanned, un-certified, or un-tested image to production.
