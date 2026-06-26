# CI/CD Certification — AIVO-LEARNING-ENTERPRISE-READY

- **Branch:** `claude/cicd-consolidation-audit-fdkia8`
- **Date:** 2026-06-26
- **Scope of certification:** the 13 GitHub Actions workflows in this repository.

This certification reports **only what was actually executed**. Steps that could
not be run in the audit environment are listed as *blocked verifications*, not as
passes — per the engagement rule "do not describe an unexecuted step as
successful."

---

## 1. Certified — executed with evidence

| Check | Tool / command | Result |
|---|---|---|
| Workflow lint (all 13) | `actionlint 1.7.12` | **PASS** (exit 0) |
| Embedded shell lint | `shellcheck 0.9.0` via actionlint | **PASS** (0 notes after fixes) |
| Node/pnpm contract consistency | manual diff of `.nvmrc`, `package.json`, workflow pins | **PASS** (Node 22.22.1, pnpm 10.26.1 everywhere) |
| Dockerfiles exist for both images | `ls apps/web/Dockerfile apps/help-center/Dockerfile` | **PASS** |
| Migration path is versioned & fail-closed | read `packages/db/src/migrate.ts` | **PASS** (journaled `migrate()`, `exit(1)` on error; no `db:push --force` in release path) |
| No deploy/prod/rollback/migration workflow with masked failures | enumerated `.github/workflows/**`; `grep` for `|| true`, `continue-on-error`, `db:push` in release ops | **PASS** (the 3 flagged dangerous workflows do not exist; the only `continue-on-error` uses are advisory non-release steps) |

### Flagged-condition disposition (re-verified)

| Brief's flagged risk | Verdict | Evidence command |
|---|---|---|
| Hetzner rolls `web-v2` to prod before staging | **does not exist** | no deploy workflow in `.github/workflows/` |
| Production tolerates 3 service failures | **does not exist** | no production workflow |
| Migration `db:push --force` masking failures | **does not exist** | `grep -rn 'db:push' .github/` → none; `migrate.ts` is versioned |

---

## 2. Changes applied and re-validated

1. `web-image.yml`, `help-center-image.yml`: SBOM + provenance attestations,
   blocking Trivy CRITICAL scan (SARIF upload), immutable-digest release manifest.
2. `codeql.yml`: new JS/TS SAST gate.
3. `mobile.yml`, `i18n-mt.yml`: shellcheck SC2086 resolved.

Re-validation: `actionlint .github/workflows/*.yml` → exit 0 (no errors, no shell notes).

---

## 3. Blocked verifications (NOT certified)

These require credentials, a cluster, or tools absent from the audit
environment. They are **not** claimed as passing.

| Item | Why blocked | How to verify |
|---|---|---|
| `helm lint` / `helm template` / `kubeconform` on `infra/helm` | `helm`, `kubeconform` not installed; no cluster | run `helm lint infra/helm/aivo-service && helm template … \| kubeconform -strict` in a tooled runner |
| Image build + Trivy scan actually runs green | requires Docker + GHCR push from a `main` run | next `main` push to `apps/web`/`apps/help-center`; inspect run + `release-manifest-*` artifact |
| Provenance/SBOM attestation present on image | requires the pushed image | `cosign download attestation ghcr.io/artpromedia/aivo-web-learner@<digest>` |
| Staging end-to-end promotion | **no staging deploy pipeline exists** | build it per `production-deployment-runbook.md`, then run |
| Rollback fail-closed behavior | no rollback workflow exists | implement per `rollback-runbook.md`, then fault-inject |
| Cloudflare / ingress host routing | no credentials; out of repo scope | synthetic checks against configured hosts |
| `yamllint` / `zizmor` workflow security scan | not installed | run in a tooled runner; pin actions to SHAs per policy |

---

## 4. Certification statement

The **continuous-integration and artifact-publishing surface** of this
repository is certified: all 13 workflows pass strict static validation, the
build contracts are internally consistent, the migration path is versioned and
fail-closed, and the supply-chain posture of the two deployable images has been
materially hardened (SBOM, provenance, blocking vulnerability scan, immutable
digest output).

The repository has **no continuous-deployment pipeline**; the server-side
staging→production→rollback path described in the brief is therefore **not
certified** and is documented as target design in the runbooks. No P0 defects
exist in the workflows present. The one material P1 (mutable `:latest` in deploy
manifests) is partially remediated — the immutable digest is now produced and
surfaced — with the manifest repin tracked as a platform follow-up that cannot
be safely auto-applied absent a deploy pipeline.

**There are no unresolved P0 CI/CD defects in this repository.**
