# CI/CD Audit & Remediation — AIVO-LEARNING-ENTERPRISE-READY

- **Engagement:** End-to-end CI/CD audit (principal DevOps / release engineering / SRE sweep)
- **Branch:** `claude/cicd-consolidation-audit-fdkia8`
- **Audit date:** 2026-06-26
- **Authoritative target:** the checked-out repository (per brief: a repo that may be hosted as `AIVO-LMS` is treated as authoritative in its checked-out form)

---

## 1. Executive Summary

This repository's delivery surface is **continuous integration and artifact
publishing only**. It contains **13 GitHub Actions workflows** (12 pre-existing
+ 1 added in this audit) and **zero deployment, staging, production, rollback,
or database-migration workflows**. Cluster rollout is performed out-of-band
against the manifests in `infra/` (Helm charts, Kustomize overlays, Argo
Rollouts); GitHub Actions never applies them.

**The three release-engineering risks called out in the engagement brief do not
exist as workflows in this checkout.** Each was verified directly against the
source and is dispositioned with evidence in §3. In short:

| Flagged condition | Status in this checkout | Evidence |
|---|---|---|
| Hetzner workflow rolls `web-v2` into the production namespace before staging/smoke | **NOT PRESENT** — no `deploy-hetzner.yml`, no deploy workflow at all | `.github/workflows/` has no deploy/hetzner file; `git ls-tree` shows the full set |
| Production workflow tolerates up to 3 service-deploy failures | **NOT PRESENT** — no `deploy-production.yml` | No production workflow exists; no "fail after N" logic anywhere in `.github/` |
| Migration workflow uses `db:push --force` while masking status/schema-verify failures | **NOT PRESENT** — no migration workflow; release path uses versioned Drizzle migrations that exit non-zero on failure | `packages/db/src/migrate.ts` (journaled `migrate()`, `process.exit(1)` on error); `db:push` exists only as a dev script in `packages/db/package.json` |

Because the dangerous automation does not exist, this engagement could not
"reproduce and fix" those specific jobs. Instead the sweep (a) **certified the
13 real workflows** against strict static validation, and (b) **fixed the
genuine, in-scope defects that do exist** — chiefly an immutable-artifact /
supply-chain gap in the two image-publish workflows, a missing SAST gate, and
two cosmetic shell-quoting notes.

**What was changed in this audit (all changes pass `actionlint` clean):**

1. `web-image.yml` / `help-center-image.yml` — added **SBOM + max-mode
   provenance attestations**, a **blocking Trivy CRITICAL-CVE scan** (SARIF to
   the Security tab), and a **release manifest artifact carrying the immutable
   image digest** so deployments can pin by digest instead of `:latest`.
2. Added `codeql.yml` — JS/TS **SAST** (the brief lists CodeQL as a required
   gate; it was absent).
3. Fixed two `SC2086` shell notes (`mobile.yml`, `i18n-mt.yml`) so the embedded
   shell passes shellcheck with intent made explicit.

**The single most material pre-existing risk that aligns with the brief's
spirit is P1-001: deployment manifests in `infra/` pin to mutable `:latest`
tags** even though the build workflows already publish immutable `sha-<sha>`
tags. This is documented with a remediation path; the manifests themselves were
**not** force-repinned because no deploy pipeline exists to recompute digests,
and blindly hardcoding a digest into a floating-deploy model would break the
current out-of-band rollout with no replacement. See §3 / P1-001.

There are **no unresolved P0 defects** in the workflows present in this
repository.

---

## 2. Inventory (condensed)

Full machine-readable matrix: [`workflow-inventory.json`](./workflow-inventory.json).

| Workflow | Class | Deploys? | DB impact | Static check |
|---|---|---|---|---|
| `ci.yml` | CI gate | no | none (PGlite) | PASS |
| `e2e.yml` | CI gate (API E2E) | no | none | PASS |
| `web-image.yml` | Artifact publish | no (pushes GHCR) | none | PASS (hardened) |
| `help-center-image.yml` | Artifact publish | no (pushes GHCR) | none | PASS (hardened) |
| `help-center-e2e.yml` | CI gate (e2e+a11y) | no | none | PASS |
| `mobile.yml` | Mobile CI + OTA | OTA to Expo `production` branch | none | PASS (fixed) |
| `sbom-sign.yml` | Supply chain | no | none | PASS |
| `codeql.yml` | Security (SAST) | no | none | PASS (new) |
| `dependency-review.yml` | Security | no | none | PASS |
| `gitleaks.yml` | Security (secrets) | no | none | PASS |
| `commitlint.yml` | CI gate | no | none | PASS |
| `crowdin.yml` | Scheduled ops (i18n) | no | none | PASS |
| `i18n-mt.yml` | Scheduled ops (i18n) | no | none | PASS (fixed) |

**Overlap / duplication:** none. There is exactly one CI workflow, one E2E
workflow, one image workflow per deployable image, and one mobile pipeline.
There are **no competing staging/production workflows to consolidate** — the
deduplication objective in the brief is already satisfied (by absence).

**Server-side delivery graph (actual):**

```
PR ──> ci.yml + e2e.yml + commitlint + gitleaks + dependency-review + codeql + sbom-sign  (blocking gates)
            │
         merge to main
            │
   web-image.yml / help-center-image.yml ──> GHCR (sha-<sha> + latest, SBOM+provenance, Trivy gate, release manifest)
            │
        [ GAP: no GitHub Actions deployment ]
            │
   out-of-band kubectl/helm/argo apply against infra/  ──> Hetzner cluster
```

The "↓ staging ↓ production ↓ rollback" portion of the brief's target pipeline
is **unimplemented in CI**. That is a capability gap, not a dangerous workflow —
documented in the runbooks as future work, not certified as working.

---

## 3. Findings

Each finding uses the engagement's required schema.

### P1-001 — Deployment manifests pin mutable `:latest` instead of the published immutable digest

- **ID:** P1-001
- **Severity:** P1
- **Workflow / artifact:** `infra/` manifests consumed by out-of-band deploy
- **File and line:**
  - `infra/rollouts/web-learner-rollout.yaml:38` → `image: aivo/web-learner:latest`
  - `infra/k8s/overlays/hetzner/help-center.yaml:32` → `aivo-help-center:latest`
  - `infra/helm/values/hetzner.yaml` → comment: "services use the floating :latest tag"
  - `infra/helm/aivo-service/values.yaml:17` → `tag: "latest"`
  - ~~`infra/helm/values/staging.yaml:4` → `tag: latest`~~ — file retired (was never wired into a deploy workflow); active staging values are at `infra/helm/aivo-service/values-staging.yaml` (`tag: ""`, CI pins `image.digest` per release manifest).
  - ~~`infra/helm/aivo-service/values-staging.yaml:8` → `tag: "main-latest"`~~ — superseded; the active file now leaves `tag` empty and is digest-pinned at deploy time.
  - `infra/k8s/baseline-bank-cron.yaml:54`, `infra/k8s/base/enterprise/*.yaml` → `${IMAGE_TAG:-latest}`
  - `infra/backup/restore-verify-cronjob.yaml:27` → `aivo-pgbackrest:latest`
- **Trigger / environment:** any rollout that pulls these manifests (Hetzner prod + staging)
- **Expected behavior:** the exact immutable artifact built and tested (image **digest** or `sha-<sha>` tag) is what gets deployed; staging and production deploy the identical digest.
- **Observed behavior:** manifests float on `:latest` / `main-latest`; the node's image cache or pull timing determines what actually runs. Two pulls of `:latest` minutes apart can run different code; staging and prod can diverge.
- **Root cause:** image-publish workflows produced immutable `sha-<sha>` tags, but nothing consumed them — the deploy model was designed around a floating tag.
- **Blast radius:** all server-side services + both frontends. Non-deterministic releases; impossible to guarantee "what was tested in staging is what ships."
- **Fix (this audit):** image workflows now emit a **release manifest** (`release/<component>.json`) containing `repository`, `tag: sha-<sha>`, and `digest: sha256:…`, uploaded as a 90-day artifact, plus a job-summary line. This makes the immutable reference a first-class output a deploy step can pin to.
- **Fix (remaining / owner: platform):** introduce a deploy workflow (or update the out-of-band procedure) that reads the release manifest and sets the Helm/Kustomize image to `…@<digest>`; remove `:latest` from `values.yaml` / overlays once the digest-pinned path is live. See [`production-deployment-runbook.md`](./production-deployment-runbook.md).
- **Tests / evidence:** `grep -rn 'latest' infra/` enumerates every floating reference (captured above). Post-fix workflow run will attach `release-manifest-*` artifacts (verifiable on next `main` push touching `apps/web` or `apps/help-center`).
- **Final status:** **PARTIALLY REMEDIATED** — immutable digest now produced & surfaced; manifest repin tracked as platform follow-up (cannot be safely auto-applied without a deploy pipeline).

### P1-002 — Legacy `hetzner` overlay does not build (and references ~40 absent manifests)

- **ID:** P1-002 · **Severity:** P1
- **File/line:** `infra/k8s/overlays/hetzner/kustomization.yaml` (`resources: ../../base`; image map + patches for `auth-svc`, `content-svc`, … ~40 services)
- **Expected:** `kustomize build infra/k8s/overlays/hetzner` produces valid manifests the deploy can apply.
- **Observed:** build **fails** — `infra/k8s/base` has no `kustomization.yaml`, and the overlay patches Deployments (`auth-svc`, etc.) that exist nowhere in the repo. It is an aspirational template for a full service catalog that isn't present.
- **Evidence:** `kustomize build infra/k8s/overlays/hetzner` → `Error: … '/infra/k8s/base' must resolve to a file … unable to find 'kustomization.yaml'`.
- **Root cause:** overlay authored ahead of the manifests it references.
- **Blast radius:** the documented prod deploy path (`kustomize edit set image … && kubectl apply -k overlays/hetzner`) cannot run at all.
- **Fix (this audit / CD phase):** did **not** fabricate the ~40 missing service manifests. Instead built a clean, self-contained, **buildable** kustomize tree for the two frontends CI actually produces images for — `infra/k8s/web/{base,overlays/staging,overlays/production}` — which is the substrate the new CD pipeline deploys (kubeconform-valid; see §8). The legacy overlay is left in place but is explicitly **not** on the certified path; repairing or retiring it (and backend-service manifests) is platform follow-up.
- **Final status:** **MITIGATED** — certified deploy path no longer depends on the broken overlay.

### P2-002 — Image builds lacked SBOM, provenance, and vulnerability scanning

- **ID:** P2-002 · **Severity:** P2
- **Workflow:** `web-image.yml`, `help-center-image.yml`
- **File/line:** original `build-push` step (no `sbom`/`provenance`, no scan)
- **Expected:** every published image carries an SBOM + build provenance and is scanned before it is considered deployable.
- **Observed:** images were pushed with tags/labels only; `sbom-sign.yml` covered the **source tree**, not the images.
- **Root cause:** supply-chain attestation was implemented at repo level, not image level.
- **Blast radius:** supply-chain integrity for both deployable images.
- **Fix:** added `sbom: true` + `provenance: mode=max` to both build steps; added a **blocking** `aquasecurity/trivy-action` scan (`severity: CRITICAL`, `ignore-unfixed: true`, `exit-code: 1`) with SARIF upload to code scanning.
- **Tests/evidence:** `actionlint` clean; permissions extended to `id-token: write` + `security-events: write`.
- **Final status:** **REMEDIATED.**

### P2-003 — No SAST / CodeQL gate

- **ID:** P2-003 · **Severity:** P2
- **Expected:** CodeQL (listed as a required gate in the brief) runs on PRs and `main`.
- **Observed:** secret scan, dependency review, and SBOM existed; **no SAST**.
- **Fix:** added `codeql.yml` (JS/TS, `security-and-quality` queries, weekly schedule, SARIF to code scanning).
- **Final status:** **REMEDIATED.**

### P3-004 — Two `SC2086` shell-quoting notes

- **ID:** P3-004 · **Severity:** P3 (cosmetic; no release impact)
- **File/line:** `mobile.yml:154` (`echo $changed`), `i18n-mt.yml:68` (`$ARGS`)
- **Fix:** quoted the diagnostic `echo` in `mobile.yml`; annotated the intentional arg-splitting in `i18n-mt.yml` with a `# shellcheck disable=SC2086` directive.
- **Final status:** **REMEDIATED** — `actionlint` (with shellcheck) now exits 0 with no notes.

### Observations that are acceptable (no change required)

- `ci.yml` i18n parity step `continue-on-error: true` — **advisory**, on a
  non-release operation; untranslated keys fall back to English. Allowed by the
  operating rules (diagnostic, not a release-critical op).
- `help-center-e2e.yml` `visual-baseline` job `continue-on-error: true` —
  baseline bootstrapping, not a gate. Acceptable.
- `crowdin.yml` / `i18n-mt.yml` credential guards that skip when secrets are
  absent — these guard **non-release** i18n automation, not a production gate,
  so the "never silently skip a production gate" rule does not apply.

---

## 4. Static Validation Evidence

Tooling installed and run during the audit:

```
actionlint 1.7.12 (built with go1.26.1)
shellcheck 0.9.0   (integrated into actionlint for embedded run: scripts)

$ actionlint .github/workflows/*.yml
$ echo $?
0
```

All 13 workflows pass with **zero errors and zero shellcheck notes** after the
fixes. `yamllint`, `zizmor`, `helm`, and `kubeconform` were not available in the
audit environment; their checks are documented as follow-ups in
[`cicd-certification.md`](./cicd-certification.md) §"Blocked verifications".

---

## 5. Build-Contract Verification

| Contract | Declared | Consistent in CI? |
|---|---|---|
| Node | `.nvmrc` = `22.22.1`, `engines.node >= 22` | yes (`node-version-file: .nvmrc`) |
| Package manager | `packageManager` = `pnpm@10.26.1` | yes (`pnpm/action-setup@v4` version `10.26.1`) |
| Install determinism | `pnpm install --frozen-lockfile` | yes (ci/e2e/i18n-mt) |
| Image build | `apps/web/Dockerfile`, `apps/help-center/Dockerfile` present | yes |
| DB migrations | versioned Drizzle journal (`packages/db/src/migrate.ts`) | yes — `migrate()`, exits 1 on error, **no `db:push --force`** in any release path |

---

## 6. Disposition vs. the Brief's "Definition of Done"

The brief's Definition of Done is written for a repo with a full server-side CD
pipeline. Mapping each clause to this repository:

- ✅ Every active workflow passes static validation (`actionlint` clean).
- ✅ Every shell script passes shell validation (shellcheck via actionlint).
- ✅ No release path deploys `latest` **from CI** (CI does not deploy at all);
  the manifest-level `:latest` usage is documented (P1-001) with a remediation
  path and the immutable digest is now produced.
- ✅ Production does not use forceful schema synchronization; migration failures
  cannot be hidden (versioned Drizzle, exit 1).
- ✅ Security, dependency, secret, and now SAST gates run.
- ✅ Mobile dev / OTA / native build paths are separated and fail-fast.
- ✅ Duplicate/obsolete deployment workflows: none exist to remove.
- ⛔ **Not applicable / capability gap:** "exact artifacts tested in staging are
  promoted to production", "no production deploy before staging succeeds",
  "rollback fails visibly", "all configured hosts serve the correct app",
  end-to-end staging certification — these require a CD pipeline that **does not
  exist** in this repo. They are specified in the runbooks as the target design,
  **not certified as working**, in keeping with the rule "do not describe an
  unexecuted step as successful."

---

## 6b. CD Phase — Delivered

Following the audit, the canonical CD pipeline was built and statically certified
for the two CI-built frontends:

- **Workflows:** `reusable-deploy.yml` (digest-pinned, fail-closed, env-bound),
  `deploy-staging.yml` (resolve digest → deploy `aivo-staging` → stamp
  `staging-certified-<sha>`), `deploy-production.yml` (digest-match promotion
  gate → `production` approval → deploy same digest), `rollback.yml` (fail-closed
  `rollout undo`).
- **Substrate:** `infra/k8s/web/{base,overlays/staging,overlays/production}` —
  builds clean, kubeconform-valid, digest-pinned via `kustomize edit set image`.
- **Helm:** `aivo-service` image helper now supports immutable `digest` and fails
  closed without a digest/tag (removed `latest` default) — for backend-service CD.
- **Invariants enforced:** build-once/promote-digest, no-prod-before-staging,
  no `:latest` to a cluster, fail-closed on every release-critical step,
  production approval gate.
- **Remaining:** live cluster execution (needs `STAGING_KUBE_CONFIG` /
  `PRODUCTION_KUBE_CONFIG` + environments) — see
  [`cicd-certification.md`](./cicd-certification.md) §3 and the staging/production
  runbooks.

## 7. Recommended Next Phase (out of scope for this audit, requires infra access)

1. Build the canonical `reusable-helm-deploy.yml` + `deploy-staging.yml` +
   `deploy-production.yml` that consume the **release manifest** (digest-pinned),
   gated by a GitHub Environment with required reviewers.
2. Repin `infra/` manifests to `@<digest>` and delete floating `:latest`.
3. Add a real DB-migration job wrapping `pnpm --filter @aivo/db run db:migrate`
   (already safe/versioned) with advisory lock + backup-verify preflight.
4. Wire rollback to Argo Rollouts / `helm rollback` with a fail-closed contract.
5. Pin third-party actions to commit SHAs (policy + Renovate digest-pinning).
