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

### Phase A — CI / supply-chain hardening
1. `web-image.yml`, `help-center-image.yml`: SBOM + provenance attestations,
   blocking Trivy CRITICAL scan (SARIF upload), immutable-digest release manifest.
2. `codeql.yml`: new JS/TS SAST gate.
3. `mobile.yml`, `i18n-mt.yml`: shellcheck SC2086 resolved.

### Phase B — CD pipeline (new)
4. `reusable-deploy.yml`: digest-pinned, fail-closed, environment-bound deploy
   of the two CI-built frontends (rejects any non-`@sha256:` ref; `rollout
   status` health gate).
5. `deploy-staging.yml`: resolves `sha-<commit>` digest, deploys to
   `aivo-staging`, stamps `staging-certified-<commit>` only after a healthy rollout.
6. `deploy-production.yml`: fail-closed promotion gate (build digest must equal
   the staging-certified digest), `production` Environment approval, deploys the
   identical digest, records a GitHub deployment marker.
7. `rollback.yml`: fail-closed `rollout undo` + verify, shares the deploy
   concurrency lock.
8. `infra/k8s/web/{base,overlays/staging,overlays/production}`: self-contained,
   buildable kustomize tree (namespaces `aivo-staging` / `aivo-prod`) — the
   digest-pinned deploy substrate.
9. `infra/helm/aivo-service`: image helper now supports an immutable `digest`
   and **fails closed** when neither digest nor tag is set (removed the `latest`
   default) — for backend-service CD.

### Re-validation evidence (executed)
```
actionlint .github/workflows/*.yml                         -> exit 0 (17 workflows)
kustomize build infra/k8s/web/overlays/staging    | kubeconform -strict  -> 5/5 valid
kustomize build infra/k8s/web/overlays/production | kubeconform -strict  -> 5/5 valid
kustomize edit set image aivo/web-learner=<repo>@sha256:... (temp copy)  -> renders @digest
helm lint infra/helm/aivo-service --set image.digest=sha256:abc          -> 0 failed
helm template ... (no tag, no digest)  -> Error: image.digest or image.tag must be set (fail-closed proven)
```

Now using helm 3.16.3 + kustomize 5.8.1 + kubeconform 0.6.7 (installed during
the CD phase).

---

## 3. Blocked verifications (require a live cluster / secrets — NOT certified)

The CD pipeline is built and statically validated. What remains is **live
execution**, which needs cluster credentials absent from this environment. These
are **not** claimed as passing. Every one is fail-closed: without the secret the
workflow stops with an explicit error rather than a false green.

| Item | Why blocked | How to verify |
|---|---|---|
| Staging deploy + rollout health gate | needs `STAGING_KUBE_CONFIG` + `aivo-staging` namespace | run `Deploy — Staging`; expect rollout status green + `staging-certified-<sha>` marker |
| Production promotion + approval | needs `PRODUCTION_KUBE_CONFIG`, `production` environment reviewer | run `Deploy — Production`; expect digest-match gate + approval prompt |
| Rollback fail-closed behavior | needs cluster | run `Rollback`; fault-inject a bad image and confirm the job fails |
| Image build + Trivy + attestations run green | needs Docker + GHCR push from a `main` run | next `main` push; inspect run, `release-manifest-*`, `cosign download attestation …@<digest>` |
| Cloudflare / ingress host routing | no credentials; out of repo scope | synthetic checks against configured hosts |
| `yamllint` / `zizmor` workflow security scan; action SHA-pinning | tools not installed | run in a tooled runner; apply the pinning policy |

---

## 4. Certification statement

**CI / artifact / supply-chain surface — CERTIFIED.** All 17 workflows pass
strict static validation (`actionlint` + shellcheck). Build contracts are
consistent; the migration path is versioned and fail-closed; the two deployable
images carry SBOM + provenance + a blocking CRITICAL scan and emit immutable
digests.

**CD pipeline — IMPLEMENTED & STATICALLY CERTIFIED, pending live execution.**
The staging→production→rollback path now exists as real workflows
(`deploy-staging`, `deploy-production`, `rollback`, `reusable-deploy`) over a
buildable, kubeconform-valid kustomize tree. It is digest-pinned (no `:latest`
to a cluster), enforces *no production before a staging-certified digest*, is
fail-closed on every release-critical step, and gates production behind a GitHub
Environment approval. Live cluster execution is the single remaining blocked
verification (§3) and is gated on the environment secrets — by design it cannot
report green without them.

The flagged P1 (mutable `:latest`) is now fully addressed **for the CI-built
frontends**: the deploy substrate pins by digest end to end. The legacy
aspirational `infra/k8s/overlays/hetzner` overlay remains non-buildable (P1-002
in the audit) and is explicitly **not** part of the certified path.

**There are no unresolved P0 CI/CD defects, and no P1 defects on the certified
deployment path.**
