# Stale-Branch Reconciliation — `claude/aivo-educore-open-weight-production-6qq6b8`

- **Current main base:** `22a45266b1bfbb93537ec2dbd99dae5425be44bf`
- **Stale branch:** `origin/claude/aivo-educore-open-weight-production-6qq6b8`
- **Merge base:** `3feaa4928fec75d38be25d75d99e91175a7c93a8`
- **Divergence:** current `main` is **622 commits** ahead of the merge base;
  the stale branch changed **359 files** from it. There is therefore heavy
  supersession and conflict; almost nothing ports cleanly.

**Rule applied throughout (charter):** do NOT copy stale DB migrations,
contracts, routes, or generated files into current `main` until schema and
service-ownership compatibility is proven; do NOT make stale documentation
canonical merely because it is more detailed. The canonical model-program docs
are `docs/aivo-model-program/` + this audit — NOT `docs/aivo-educore-production/`.

## Classification legend

`PORT_WITHOUT_CHANGE` · `PORT_AFTER_HARDENING` ·
`REIMPLEMENT_AGAINST_CURRENT_MAIN` · `ALREADY_SUPERSEDED` · `DISCARD` ·
`NEEDS_HUMAN_DECISION`

**Per-file table:** every one of the 359 files is individually classified in
[`evidence/prompt-01/stale-classification.json`](./evidence/prompt-01/stale-classification.json)
(`completePerFile`). Tally: NEEDS_HUMAN_DECISION 162 ·
REIMPLEMENT_AGAINST_CURRENT_MAIN 71 · PORT_AFTER_HARDENING 54 ·
ALREADY_SUPERSEDED 47 · DISCARD 24 · PORT_WITHOUT_CHANGE 1 (the ported
`CORRECTION.md`). The table below explains the rationale per group.

## Summary by group (all 359 files covered)

| Group (files) | Classification | Why |
|---|---|---|
| `packages/db/drizzle/0225_educore_production.sql` (+down, `_journal.json`) | **NEEDS_HUMAN_DECISION** | `0225` **collides**: main's journal runs to `0242`; a stale `0225` cannot be applied. The EduCore registry tables must be re-cut as a NEW migration (`0243+`) after proving compatibility with the current schema (which already has `0201` bindings + `0215` receipt gate). |
| `packages/db/src/schema/model-deployments.ts` | **PORT_AFTER_HARDENING** | New typed registry mirror; useful (main lacks a Drizzle mirror — ledger `P1-DB-*`), but must be reconciled with the current `model-program.ts` schema and made immutable-where-required. |
| `packages/db/src/schema/model-program.ts`, `index.ts` | **REIMPLEMENT_AGAINST_CURRENT_MAIN** | Main's `model-program.ts` has diverged; re-apply the intended additions on top, don't overwrite. |
| `packages/aivo-intelligence-contracts/src/{model-plane,model-program,schema,index,fixtures,version}.ts` | **REIMPLEMENT_AGAINST_CURRENT_MAIN** (version.ts: **ALREADY_SUPERSEDED**) | Main's contract layer is mature and `.strict()`; stale edits conflict heavily. Re-apply intended new fields against current shapes with parity tests. |
| `packages/aivo-intelligence-contracts/src/educore-production.{ts,test.ts}` | **REIMPLEMENT_AGAINST_CURRENT_MAIN** | New EduCore contract surface; re-cut against current `model-plane.ts`/`schema.ts`. |
| **New** model-ops schemas (`BaseModel*`, `Candidate*`, `ModelRouting*`, `ModelSelection*`, `ModelTrainingRecipe`, `GpuExecutionProfile`, `AivoModelCard/Lineage/Artifact/Quantization/TrainingStageReceipt`, `ModelCandidateEvaluation`, `ModelCapacitySnapshot`, `AivoDeploymentQualification`) — ~20 files | **REIMPLEMENT_AGAINST_CURRENT_MAIN** | Genuinely useful model-ops vocabulary, but generated JSON Schemas must be regenerated from current-main Zod (main's generator differs; see ledger `P1-JSONSCHEMA-REFINEMENTS-DROPPED`) — never copied as generated artifacts. |
| **Existing** schemas modified by stale (`AssessmentEvidence`, `BrainIdentity`, `LearnerSkillState`, `TutorAgent*`, `PurposeGrant`, `TrainingCampaignRecord`, …) — ~35 files | **ALREADY_SUPERSEDED** | Main regenerated these from its own contract sources; the stale versions are behind. |
| `ml/src/aivo_ml/adapters/{base,llama,mistral,qwen,__init__}.py` | **NEEDS_HUMAN_DECISION** (→ PORT_AFTER_HARDENING) | Security-clean: `trust_remote_code=False` always, `local_files_only=True`, **per-architecture-family** classes (llama/mistral/qwen) — NOT the prohibited per-learner "family" adapter. Porting depends on the base-model-approval program decision (which bases to approve). |
| `ml/src/aivo_ml/acquisition/{service,providers,policy,cache,receipts,__init__}.py`, `ml/scripts/acquire_base_model.py` | **NEEDS_HUMAN_DECISION** | Fail-closed base-model acquisition (HF token never stored/logged, https-only, size-guarded, license-gated). Gated on the base-model approval decision + `APPROVED_BASE_MODELS` staying empty until real review. |
| `ml/src/aivo_ml/gpu/{device_plan,dist_checkpoint,fsdp,profiles,__init__}.py`, `ml/scripts/gpu_{smoke,qualification}.py` | **NEEDS_HUMAN_DECISION** | Honest CUDA-guarded GPU/FSDP2 lane (refuses to "qualify" on CPU or partial ranks). Real value is only provable on GPUs → `BLOCKED_REAL_ENV`; port with the GPU program. |
| `ml/src/aivo_ml/{recipes,bakeoff,training/track_a,corpus/{bias_analysis,edu_quality},evals/benchmarks}.py`, `ml/scripts/generate_tiny_fixture.py` | **PORT_AFTER_HARDENING** | Track-A recipes, bake-off, edu-quality/bias corpus checks, real benchmark suite. `track_a.py` keeps `trust_remote_code=False` and refuses `auto_map` custom code — strong. Harden + re-cut evals against the fixed runner (ledger `P1-EVAL-RUNNER-VOID`). |
| `ml/tests/*` (10 new test files) + `ml/tests/fixtures/*` (18) | **PORT_AFTER_HARDENING** | Genuine CPU tests, no network; several pin the security-posture strings verbatim. Port with their modules. |
| `ml/acquisition-candidates/{llama-3.1,mistral-7b,qwen2.5-*,qwen3-8b,educhat-reference}.json` | **NEEDS_HUMAN_DECISION** | Candidate base-model records. Must NOT auto-approve anything; `APPROVED_BASE_MODELS` stays empty until a documented compatibility+security+license review. |
| `ml/artifacts/aivo-educore-v0.1.0/CORRECTION.md` | **PORT_WITHOUT_CHANGE** (done, reference-adapted) | Honest immutable correction of `campaign.json`'s false "real evaluation" claim. **Ported on this branch** (references adapted to `REDTEAM_GAP_LEDGER.json`). |
| `ml/requirements-adaptation.txt`, `ml/README.md` (mod) | **PORT_AFTER_HARDENING** | Adaptation deps for Track-A; README already corrected on this branch. |
| `services/model-serving-svc/src/model_serving_svc/{main,contracts,routes/invoke,routes/deployments}.py` (mod) | **ALREADY_SUPERSEDED** (core) / **REIMPLEMENT_AGAINST_CURRENT_MAIN** (any EduCore-specific addition) | Main's versions are more complete (receipt gate, egress, stage ladder) — do not overwrite. If the stale edits carried an EduCore-specific hook, re-apply only that additively. |
| `services/model-serving-svc/src/model_serving_svc/{educore_contracts.py,routes/educore.py}` + `tests/test_educore_*.py` | **REIMPLEMENT_AGAINST_CURRENT_MAIN** | New EduCore API surface; re-cut against current contracts + registry. |
| `services/model-serving-svc/runtime-vllm/**` (server, verify, qualify, Dockerfile) + `tests/test_vllm_runtime_contract.py` | **PORT_AFTER_HARDENING** | Security-clean runtime (`trust_remote_code=False` hardcoded, digest-pinned `AIVO_ARTIFACT_DIGEST`, init-container bundle verify, NO LoRA). Harden: add an ingress NetworkPolicy on the runtime port and output bounds (ledger `P2-INVOKE-UNBOUNDED`, ingress-NP). |
| `services/ai-svc/src/ai_svc/services/{llm_gateway,routing_receipts,self_hosted_route}.py` (+tests) (mod) | **ALREADY_SUPERSEDED** (core) / **REIMPLEMENT_AGAINST_CURRENT_MAIN** (intended addition) | Main's routing is mature (rollout %, cohorts, SLO halt, receipts). Stale edits are behind; re-apply only a genuine addition additively. |
| `infra/k8s/inference/**` (vllm manifest, networkpolicy, external-secret, kustomization, alerts) | **PORT_AFTER_HARDENING** | Serving manifests; port WITH a kustomize-render CI gate so nothing is orphaned (the lesson of ledger `P1-NETPOLICY-ORPHAN`). |
| `infra/k8s/training/**` (job, overlays, pvcs, networkpolicy, namespace, external-secret) | **PORT_AFTER_HARDENING** | Training-job manifests; GPU-bound (`BLOCKED_REAL_ENV`); port with the GPU program + render gate. |
| `infra/helm/aivo-service/templates/networkpolicy.yaml`, `values*.yaml` (mod) | **PORT_AFTER_HARDENING** | Fills ledger `P1-HELM-NETPOL-DEAD` (main declares egress values but ships no template). Review + render-check before adopting. |
| `docker/Dockerfile.{ml-runner,model-serving}`, `infra/terraform/.../object-storage/main.tf`, `ci/components.json` | **PORT_AFTER_HARDENING** | Build/infra; validate with `hadolint`/`helm lint` before adopting. |
| `.github/workflows/{codeql}.yml` | **PORT_AFTER_HARDENING** | CodeQL is a straightforward security add. |
| `.github/workflows/{gpu-training-smoke,gpu-runtime-qualification,gpu-release-qualification,ml-runner-image}.yml` | **NEEDS_HUMAN_DECISION** | Require real GPU runners (`BLOCKED_REAL_ENV`); adopt with the GPU program + runner provisioning. |
| `scripts/ci/check-no-large-weights.mjs` | **PORT_AFTER_HARDENING** | Fills ledger `P2-NO-LARGE-WEIGHTS-GATE`; add with a self-test in the house pattern. |
| `.github/workflows/ci.yml` (mod), `CODEOWNERS` | **NEEDS_HUMAN_DECISION** | ci.yml conflicts with main's; re-apply the intended job additively. CODEOWNERS needs org confirmation. |
| `apps/platform-admin/src/app/platform/model-ops/**` + `components/model-ops/**` + `lib/platform-api/model-ops*.ts` + `lib/rbac/model-ops.ts` (+tests) — ~90 files | **NEEDS_HUMAN_DECISION** | The consoles are HONESTLY built ("NO fixtures", truthful `not_configured`/`unavailable`/`empty` states — not mocked). BUT current main already ships `apps/platform-admin/.../intel/**` (campaigns, datasets, deployments, evals). `model-ops/` vs `intel/` is a **duplicate-surface decision**: pick one canonical model-ops surface, then REIMPLEMENT the chosen one against current main. |
| `apps/platform-admin/.../intel/*` (mod), `nav`, `copy.ts`, `rbac/{roles,intel}.ts` (mod) | **REIMPLEMENT_AGAINST_CURRENT_MAIN** | Main's intel/nav/rbac diverged; re-apply intended edits additively. |
| `design_handoff_aivo_educore/**` (specs, prototypes, 18 screens PNGs) — 40 files | **NEEDS_HUMAN_DECISION** | Design artifacts tied to the model-ops-vs-intel decision above. Adopt (PORT_WITHOUT_CHANGE) only if the model-ops surface is chosen canonical; otherwise DISCARD. |
| `docs/aivo-educore-production/**` (14 docs + subsystem-audits) | **DISCARD / ALREADY_SUPERSEDED** | Do NOT make canonical. `docs/aivo-model-program/` + this audit is authoritative. Mine any still-true detail into the canonical set; the base-pinned claims are stale. |
| `docs/tutor-agent-program/{FINAL_REPORT,FOURTEEN_TUTOR_MATRIX}.md` (mod) | **ALREADY_SUPERSEDED** | Main's tutor-program docs diverged. |

## Highest-risk reconciliation items (do not port mechanically)

1. **DB migration `0225`** — collides with the current chain (`0242`). Re-cut
   the EduCore registry tables as `0243+`, proven reversible, only after
   confirming they do not duplicate `model_deployment_bindings`/`model_scorecards`.
2. **Generated JSON Schemas** — never copy the stale `schemas/*.json`;
   regenerate from current-main Zod (and fix the refinement-drop, ledger
   `P1-JSONSCHEMA-REFINEMENTS-DROPPED`).
3. **`model-ops` vs `intel` admin surface** — a genuine product decision; both
   are honest, but shipping both is duplicate authority.
4. **GPU workflows + training/serving manifests** — value is only real on GPUs
   (`BLOCKED_REAL_ENV`); adopt with a kustomize-render gate so no resource is
   orphaned.
5. **Base-model candidates + acquisition** — porting must not imply approval;
   `APPROVED_BASE_MODELS` stays empty until a real review.

## Already actioned on this branch

- `ml/artifacts/aivo-educore-v0.1.0/CORRECTION.md` — **ported** (the honest
  correction of the false "real evaluation" claim, reference-adapted to the
  canonical ledger).
- The stale branch's good ideas that map to current-main gaps are captured as
  ledger items with the stale file named as a port candidate:
  `check-no-large-weights.mjs` (`P2-NO-LARGE-WEIGHTS-GATE`), the Helm
  NetworkPolicy template (`P1-HELM-NETPOL-DEAD`), the inference NetworkPolicy +
  render gate (`P1-NETPOLICY-ORPHAN`, `P2-KUSTOMIZE-RENDER-GATE`).
