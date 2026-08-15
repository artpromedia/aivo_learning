# CURRENT_STATE_AUDIT — Infra / CI / Ops lane
Repo `/home/user/AIVO-LEARNING-ENTERPRISE-READY` @ `3feaa49` (branch `claude/aivo-educore-open-weight-production-6qq6b8` == origin/main). All paths relative to repo root.

---

## INVENTORY

### K8s manifests relevant to training/serving

| File | What it is |
|---|---|
| `infra/k8s/training-campaign-job.yaml` | The ONLY training manifest. `batch/v1 Job` (generateName `training-campaign-`, ns `aivo-ml`). Runs `python -m aivo_ml.campaign --once` from image `ghcr.io/artpromedia/aivo-ml-runner:latest` (L51 — **mutable tag; "pin by digest at deploy time" is a comment, not enforcement**). Resources: req 4 CPU/16Gi, lim 8 CPU/32Gi; **`nvidia.com/gpu: "1"` is COMMENTED OUT** (L77) — "template is valid on CPU (the pipeline-proof path)" (L21–22). Security: `runAsNonRoot`, uid 10001, seccomp RuntimeDefault, `automountServiceAccountToken: false`, `readOnlyRootFilesystem`, drop ALL caps (L42–47, 78–82). Mounts: RO PVC `aivo-corpus-store` → `/corpora`, RW PVC `aivo-training-work` → `/work`, emptyDir `/tmp` (L83–100). Secrets via `envFrom: secretRef aivo-training-runner` (runner token + receipt-signing HMAC keyring `AIVO_TRAINING_RECEIPT_KEY_V*` — plain k8s Secret, not KMS/HSM). **Neither PVC nor the `aivo-ml` namespace nor the Secret is defined anywhere in the repo** (grep: only references at L94/L98). |
| `infra/k8s/base/model-serving-networkpolicy.yaml` | Egress default-deny for pods `app: model-serving-svc` in `aivo-prod`: allows DNS (53), `app: postgres`:5432, and pods labeled `app.aivo.dev/role: model-runtime`:8000 only (L25–56). Header states this is the network half of the no-hosted-LLM guarantee. **The label is an ASSUMPTION (L13–15): no vLLM/ONNX/Triton runtime Deployment exists anywhere in the repo, and no `model-serving-svc` Deployment exists either** — the policy selects pods that no manifest creates. |
| `infra/k8s/base/enterprise/*.yaml` (14 svc manifests + pre-migrate job + kustomization + flags CM) | Plain Deployments/Services for node services (e.g. `subject-brain-svc.yaml`: image `aivo/subject-brain-svc:${IMAGE_TAG:-latest}` placeholder, replicas 2, strict securityContext, requests/limits, /healthz probes, emptyDir /tmp). Placeholders are overwritten with `@sha256` via `kustomize edit set image` at deploy (documented in `.kube-linter.yaml`). No AI-runtime or model-serving deployment among them. |
| `infra/k8s/web/**`, `infra/k8s/overlays/hetzner/**` | web-learner / help-center / platform-admin Deployments + ingresses; `platform-admin-networkpolicy.yaml` (ingress-nginx-only ingress; egress: DNS + 4 backend svcs + 443/0.0.0.0/0 for Cloudflare JWKS). |
| `infra/k8s/base/external-secrets/`, `infra/k8s/external-secrets/{staging,production}/` | `ClusterSecretStore k8s-secret-store` → in-cluster Vault (KV v2, k8s auth); per-env ExternalSecrets. `infra/k8s/ops-alerts-external-monitor.yaml`: out-of-band `platform-ops` namespace, ESO-sourced paging secret. |
| `infra/backup/restore-verify-cronjob.yaml` | Daily 04:00 UTC restore-proof CronJob, image `ghcr.io/artpromedia/aivo-pgbackrest:latest` (**mutable tag**), secrets via `backup-dr-secrets` (BACKUP_BUCKET, KMS_KEY_ID, AWS_*). |
| `infra/chaos/*` | Chaos-Mesh: pod-kill, db-partition, **llm-provider-outage** NetworkChaos. |
| `infra/rollouts/*` | Argo Rollouts analysis templates + web-learner canary rollout. |

### GPU / LoRA scaffold — `infra/lora/**` (NOT k8s; docker-compose on a manual GPU host)
- `docker-compose.yml`: trainer (:8081, built from `trainer/Dockerfile`, `FROM nvidia/cuda:12.4.1-cudnn-runtime-ubuntu22.04`, cu124 torch) + serving `ghcr.io/predibase/lorax:latest` (**mutable tag**), both with `driver: nvidia, count: all` device reservations; shared `adapters` volume. `serving/serve.sh` = `docker run --gpus all` LoRAX alternative; README Option B describes vLLM `--enable-lora` (docs only).
- `trainer/app.py` (178 L): FastAPI; **self-declared "SCAFFOLD: job store is in-process, training in a background thread"** (L22–23); auth is optional — `TRAINER_API_KEY` unset ⇒ `_auth` no-ops (L65–67); FERPA adapter-delete endpoint. `trainer/train.py` (98 L): real PEFT SFT loop; `bf16 if cuda.is_available() else float32` — runs on CPU too. `requirements.txt` uses ranges ("Pin exact versions in your deployment" — comment, not enforcement). `.env.example` ships `change-me-*` keys.
- README sizes it for a single Hetzner GEX44 20 GB GPU. **No k8s manifests, no CI, no image build workflow for any of this.**

### Helm
- `infra/helm/aivo-service/` — the single backend chart. `values.yaml`: image `repository`/`digest`/`tag` all empty ⇒ render fails closed (L14–24); strict pod+container securityContext (L44–58); `agentScorecard` mount + `AGENT_IMAGE_DIGEST` requiring `image.digest` (templates/deployment.yaml L82–87, 155–179); ESO ExternalSecret template; HPA/PDB/ServiceMonitor. **`networkPolicy:` values exist (values.yaml L264–279, values-production.yaml L307+) but the chart has NO networkpolicy template — the block is metadata-only, never rendered**; default egress values even say `Allow all egress (restrict in production)`.
- `values-production-ai-svc.yaml`: mounts sealed scorecard Secret; **hardcodes `AIVO_AGENT_MODELS_DECISION: "gemini/gemini-3.1-flash-lite"`** (hosted provider pin in production values, with a "restore Anthropic credits" comment) — tension with the open-weight/no-hosted-egress program.
- `infra/helm/values/hetzner.yaml`: **legacy path — `:latest` floating tags with `pullPolicy: Always`** (L1–6), contradicting digest-pinning; still in tree.
- `infra/helm/vault/values.yaml`, `infra/helm/external-secrets/values.yaml` — Vault HA raft + ESO installs.

### Object storage
- `infra/terraform/modules/object-storage/main.tf`: MinIO buckets per env (`avatars`, `compliance-evidence` **with Object-Lock COMPLIANCE (WORM)**, `speech-buddy-transcripts`, `dsar-exports`, `reports`, `pg-backups`), SSE-KMS via 4 KES key names/env, per-consumer MinIO service accounts, credentials written to Vault KV — never to outputs. Consumed by `envs/{shared,staging,production}/main.tf` alongside `postgres-cnpg` (pgbackrest → S3), `redis`, `nats`, `vault-core`, `minio-server`. **No `training-corpora`/model-artifact bucket exists.** Applied only via dispatch-only `infra-deploy.yml`.
- CI's "real S3" proof is **moto (mock S3)** in `e2e-realinfra.yml` L90–113 — object-storage behavior in CI is a mock, not MinIO.

### Docker
- `docker/Dockerfile.service` (node:22-alpine, USER nodejs), `Dockerfile.python-service` (python:3.12-slim, USER appuser, GIT_COMMIT cache-bust), `Dockerfile.webapp` (node:22-alpine, USER nextjs). **Base images tag-pinned, not digest-pinned.** `docker-compose.enterprise.yml`, `docker-compose.iep.yml` — dev/e2e stacks. **No Dockerfile builds `aivo-ml-runner` or model-serving-svc.**

### CI config / governance files
- `ci/components.json` + schema: 27 node-services, 4 python-services (`ai-svc, brain-svc, curriculum-svc, mastery-svc`), 3 webapps, mobile. **`model-serving-svc` and the ml runner are ABSENT — no image is ever built for the model plane despite its tests being blocking in CI.**
- `renovate.json`: recommended config, no automerge, security PRs any time, Python/Node grouping, `.nvmrc` regex manager. **Does not enable `helpers:pinGitHubActionDigests`** (named in `zizmor.yml` L18 as the intended migration).
- `zizmor.yml` L24–28: `unpinned-uses` relaxed to `ref-pin` (tag-pinning allowed); hash-pinning explicitly acknowledged as the desired end state (L13–19). Blocking via security.yml.
- `.kube-linter.yaml`: excludes `latest-tag` (digest-placeholder design) + `no-anti-affinity`.
- **No CODEOWNERS anywhere** (only a node_modules vendored one).
- `.github/actions/`: setup-node-pnpm, setup-python-service, setup-trivy, collect-k8s-diagnostics, publish-release-evidence.

---

## BEHAVIOR (what actually executes)

### GitHub workflows — all 45 files, `ubuntu-latest` unless noted. **Zero GPU runners anywhere; every test lane is CPU.**

| Workflow | Triggers | What runs |
|---|---|---|
| `ci.yml` (CI) | push main/claude/**, PR | `verify` (typecheck/lint/12 bespoke gates/vitest/coverage-ratchet/build), `release-gate` (zero-tolerance auditors + tutor-agent gates w/ self-test), `python-validate` matrix incl. **`model-serving-svc`** (ruff/mypy/pytest), `ml-validate` (ml/ package, **"requirements.txt pins the torch CPU wheel index"** L322–323), `model-program-integration` (real Postgres, **"CPU torch for the E2E"** L385 — the manifest→train→receipt→ladder→eval→gateway proof is explicitly CPU-only), `billing-integration`, `infra-integration` (Redis+NATS JetStream+real Postgres RLS), `agent-eval` (live model, push-only), `python-validate-complete` (matrix completeness guard — scans `services/*` only, so `infra/lora/trainer` python is ungated), `migration-cycle`, `cross-platform-status`. |
| `security.yml` (Security & Supply-Chain) | push/PR main, weekly cron, dispatch | Blocking: gitleaks (docker, full tree), trivy-fs (fixable CRITICAL), trivy-config over infra/+docker/ (CRITICAL), kube-policy (kubeconform `-strict` on every static manifest + kube-linter blocking), actions-security (actionlint + zizmor blocking), sbom-validate (syft non-empty); dependency-review PR-only with an explicit **NOT RUN verdict when GitHub refuses the API (403/404)** — a permanently-not-run gate on private repos w/o GHAS (L109–140). Aggregate `security-gate` = the single intended required check (L352–355). **Header claims SAST is owned by `codeql.yml` (L26–29) — `codeql.yml` DOES NOT EXIST in the tree. SAST is a doc claim with no executable backing.** |
| `build-artifacts.yml` | push main, dispatch, call | Matrix build of ALL components from components.json → GHCR `sha-<40hex>` only; buildx `sbom: true, provenance: mode=max` (L320–321); blocking Trivy image CRITICAL scan per leg (L328–336); per-component digest artifacts; `certification-inputs` (provider probe, fail-closed w/ disclosed fallback to `anthropic/claude-opus-5`); `certify` → agent-certification.yml against exact digests; `manifest` builds+verifies release-manifest embedding the sealed scorecard — no partial/uncertified manifest possible. |
| `agent-certification.yml` | call from build; dispatch | Boots exact ai-svc/tutor-svc images BY DIGEST in an isolated docker network, drives live-model eval over production HTTP, uploads evidence to S3 with **required SSE-KMS or SSE-C** (`AGENT_EVAL_EVIDENCE_ENCRYPTION` default `sse-kms`, L384–405), seals + independently verifies scorecard. Certification model = hosted provider (anthropic/openai/gemini) — not an open-weight runtime. |
| `deploy-staging.yml` | dispatch, workflow_run of build | Verifies build run has manifest+cert, deploys by digest to `aivo-staging`, smoke, then tags `staging-certified-<sha>` marker. Binds `staging` Environment (5 uses). |
| `deploy-production.yml` | dispatch only | Fail-closed promotion: staging-certified marker digest == build digest (L111–149); `verify-certification` (sealed post-image scorecard binds commit+digests); `verify-mobile-evidence` (waivable only with recorded reason); `publish-scorecard-secret` (kubectl Secret in aivo-prod, `production` Environment approval); `deploy`/`deploy-backend` via reusable workflows; read-only smoke; deployment marker. 6 `environment:` bindings. |
| `reusable-helm-deploy.yml` | call | **Refuses any non-`@sha256` image ref in the manifest (L123–135)**; delegates to `scripts/deploy/deploy-from-manifest.sh`; `helm upgrade --atomic --wait`; k8s diagnostics on failure. Binds caller's Environment (L64). |
| `reusable-deploy.yml` | call | Frontends: rejects non-digest refs (L118–119), `kustomize edit set image` with digests (L211–219, 272). |
| Others | — | `migrations.yml` (workflow_call from CI + nightly; full up/down/up cycle, staging Environment for remote actions), `reusable-db-migrate`, `reusable-smoke` (in-cluster curl of /healthz via kubectl run alpine), `secret-preflight` (deploy vs full scope secret audit), `secrets-infra`, `infra-plan.yml` (PR: fmt/validate; plans only cloudflare root — terraform roots are cluster-bound so PR lane is validate-only L100–118), `infra-deploy.yml` (dispatch-only apply, per-env Environment + Vault/MinIO env secrets), `rollback.yml`, `e2e.yml`, `e2e-realinfra.yml` (JetStream + **moto** S3 + k6 load-smoke; nightly), `help-center-e2e`, `mobile*.yml` (mobile-e2e uses `macos-15`; release binds `mobile-internal`/`mobile-production` Environments), `web-image`/`help-center-image`/`platform-admin-image` (per-app GHCR builds via reusable-docker-build: SBOM+provenance+blocking Trivy, digest outputs), `sbom-sign.yml`, `gitleaks.yml`, `dependency-review.yml`, `commitlint`, `crowdin`, `i18n-mt`, `content-certification` (dispatch; seal requires image digests), `curriculum-live-connectors` (dispatch-only live scrape), `import-assessment-bank`, `provision-staging-e2e-fixtures`, `aivoos-ci.yml` (PR validation lanes on ubuntu; full AOSP build is **dispatch-only on self-hosted label `[self-hosted, aosp-build]`** (L197) which the header admits may not be registered — the only self-hosted reference in the repo, and it is not a GPU runner). |

### Signing / SBOM / scanning — executable reality
- **Cosign: keyless (Sigstore OIDC) `sign-blob` of SBOMs only** — `sbom-sign.yml` L33–40 and `aivoos-ci.yml` L172–178. **No cosign image signing, no `cosign attest`, no KMS/HSM-backed signing anywhere.** Image provenance/SBOM come from BuildKit attestations (`docker/build-push-action` `sbom: true, provenance: mode=max` + `id-token: write`).
- KMS appears only as: S3 SSE-KMS for cert evidence + MinIO/KES bucket keys + backup `KMS_KEY_ID`. Training-receipt signing is an HMAC keyring delivered as a plain k8s Secret (training-campaign-job.yaml L11–14).
- SBOM: syft (SPDX+CycloneDX) repo-level, per-image via BuildKit, AivoOS source SBOM. Vuln: Trivy fs/config/image (CRITICAL blocking, HIGH reported), gitleaks, kubeconform+kube-linter, actionlint+zizmor, dependency-review (may be NOT RUN).

### Branch/environment protection (references only — settings are not in-tree, unverifiable)
- Environments referenced: `staging`, `production` (required reviewer asserted in comments, deploy-production.yml L14–15), `mobile-internal`, `mobile-production`. Required checks referenced: `Security & Supply-Chain / security-gate` (security.yml L4–5, 353), migration-cycle (migrations.yml L60). These are claims in comments; the tree cannot prove GitHub settings match.

---

## CONVENTIONS (to follow when extending)

1. **Single source of truth for deployables**: add a component to `ci/components.json` (schema-validated) — build matrix, manifest completeness, and helm deploy all derive from it. A new Python service must also be added to `ci.yml` `python-validate` matrix or `python-validate-complete` fails the build.
2. **Digest-only release path**: images tagged only `sha-<40hex>`; every deploy surface rejects non-`@sha256` refs; base manifests use `:latest`/`${IMAGE_TAG}` placeholders overwritten by `kustomize edit set image` (documented in `.kube-linter.yaml`).
3. **Fail-closed idiom**: `set -euo pipefail`, no `continue-on-error` on gates, explicit `::error title=…` annotations, "NOT RUN is not a pass" verdicts, env-indirection of all `${{ }}` expansions into scripts (template-injection hardening), `persist-credentials: false` on checkout unless git ops are needed.
4. **Secrets**: never inline; Vault KV → ESO `ClusterSecretStore k8s-secret-store` → non-optional secretRef; called workflows get explicit secret lists, never `secrets: inherit`.
5. **Workflow hygiene**: least-privilege `permissions:` at workflow level with job-level elevation; tag-pinned actions (`@v4`) per zizmor.yml policy; concurrency groups per ref; reusable workflows bind the GitHub Environment of the caller.
6. **Pod hardening baseline** (both helm chart and static manifests): runAsNonRoot + numeric UID, readOnlyRootFilesystem, drop ALL, no privilege escalation, emptyDir `/tmp`, probes, requests+limits; training job additionally `automountServiceAccountToken: false`.
7. Heavy/one-shot compute = a k8s `Job` with `backoffLimit: 0` and app-level retry state (training-campaign-job.yaml L32), not a daemon.

---

## GAPS (vs GPU node pools, digest-pinned images, egress restrictions, GPU CI lanes)

1. **GPU node pools: ABSENT.** No terraform GPU/node-pool resources (grep `gpu` over `infra/terraform/**` = zero hits); no NVIDIA device-plugin/RuntimeClass manifests; no GPU nodeSelector/taints/tolerations in any values file; the only k8s GPU touchpoint is the **commented-out** `nvidia.com/gpu: "1"` (training-campaign-job.yaml L77). All actual GPU support lives in `infra/lora/` docker-compose targeting a hand-provisioned Hetzner box outside the cluster.
2. **GPU serving plane: metadata-only.** `model-serving-networkpolicy.yaml` legislates for `app.aivo.dev/role: model-runtime` pods, but no vLLM/Triton/ONNX Deployment, Service, PVC, or image exists in-tree; `model-serving-svc` itself has tests + a NetworkPolicy but **no Dockerfile entry in components.json, no image build, no Deployment/Helm values** — it cannot currently be deployed by the release pipeline at all.
3. **Training job not runnable as committed**: image `aivo-ml-runner:latest` is built by no workflow and has no Dockerfile; PVCs `aivo-corpus-store`/`aivo-training-work`, namespace `aivo-ml`, and Secret `aivo-training-runner` are referenced but defined nowhere. The Job is a template, CPU-proof only.
4. **Digest pinning holes** (release path is clean; periphery is not): training job `:latest` (L51); `restore-verify-cronjob.yaml` `aivo-pgbackrest:latest`; `infra/helm/values/hetzner.yaml` `:latest` + `pullPolicy: Always`; LoRAX `ghcr.io/predibase/lorax:latest`; Dockerfile base images tag-pinned (`node:22-alpine`, `python:3.12-slim`, `nvidia/cuda:12.4.1`); GitHub Actions tag-pinned not SHA-pinned (self-acknowledged deviation, zizmor.yml L13–19, Renovate digest-pin preset not enabled).
5. **Egress restrictions: two pods only.** Exactly two NetworkPolicies exist (model-serving egress; platform-admin). No namespace default-deny; the training Job's "talks ONLY to the campaign service" claim (L40–41) has **no NetworkPolicy enforcing it** — a compromised runner can egress anywhere; the helm chart's `networkPolicy` values are dead config (no template renders them), and the default values literally allow-all egress.
6. **GPU CI lanes: none.** Every ML/E2E lane installs CPU torch by design (ci.yml L309–311, 322–323, 385–392). No workflow requests a GPU runner label; the only self-hosted label (`aosp-build`) is for AOSP, dispatch-only, and possibly unregistered. Training-loop, eval, and model-program E2E are CPU pipeline-proofs — no evidence any GPU code path (bf16, device_map, vLLM serving) has ever executed in CI.
7. **SAST gap**: security.yml delegates CodeQL to a `codeql.yml` that does not exist.
8. **No CODEOWNERS**; review routing is unenforced.
9. **No image signing** (cosign covers SBOM blobs only) and no KMS/HSM key custody for the training-receipt keyring (plain Secret).
10. **Open-weight tension in executable config**: production ai-svc values hardcode a hosted Gemini model pin, and release certification (the gate that decides deployability) runs exclusively against hosted anthropic/openai/gemini endpoints — the "self-hosted model plane" exists today as a NetworkPolicy + service tests, not as running serving infra.
11. Object storage for the model program: no corpus/model-artifact/adapter bucket in the object-storage module; CI's S3 proof is moto (mock); lora adapters sit on an unencrypted local docker volume.

## RISKS

- **Illusion of enforcement**: three separate "guarantee" surfaces are metadata-only (chart networkPolicy values with no template; model-serving NetworkPolicy selecting nonexistent pods; training job GPU/digest guidance in comments). Reviewers reading values/comments will over-estimate the deployed posture.
- **Tag-rewrite exposure**: zizmor `ref-pin` policy + tag-pinned actions + `curl | sh` installer patterns (syft install from `main`, helm `get-helm-3` from `main`, kubeconform/kube-linter release curls) give several unpinned supply-chain edges inside blocking security jobs themselves.
- **`staging-certified-<sha>` marker is a mutable tag**; the production gate mitigates by comparing its resolved digest to the build digest (deploy-production.yml L125–137), so the residual risk is registry-side tag+digest tampering with a valid GHCR_PAT.
- **dependency-review can be permanently NOT RUN** on this repo class (explicitly designed, security.yml L109–140) — new vulnerable deps are then gated only by Trivy severity thresholds (CRITICAL-fixable).
- **LoRA scaffold in production-adjacent tree**: optional auth (`TRAINER_API_KEY` unset ⇒ open trainer), in-process job store, PII datasets on disk during jobs, no rate limiting; nothing prevents it being deployed as-is.
- **Runner-token + receipt-signing keys co-located** in one `aivo-training-runner` Secret; compromise of the runner pod yields both claim and attestation capability (no network egress fence, see Gaps #5).
- Environment/branch protections, GHCR package ACLs, and the repo variables that can silently change the certified model (`AGENT_EVAL_PROVIDER/MODEL` outrank the in-tree default, build-artifacts.yml L426–431) all live in GitHub settings — invisible to tree-based audit and drift-prone.
- Certification/eval budget fragility is real and acknowledged in-code (provider probe + disclosed fallback added after Gemini credit depletion broke run #292+; the hardcoded Gemini decision-model pin in production values is another artifact of that incident).