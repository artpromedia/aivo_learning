# AIVO EduCore Open-Weight Production — FINAL REPORT

Program branch: `claude/aivo-educore-open-weight-production-6qq6b8`.
Audited starting SHA: **`3feaa4928fec75d38be25d75d99e91175a7c93a8`**
(origin/main at program start; the commissioning prompt named `babc630d…`,
which main had already passed).

This report follows the claim-language discipline of the prior program
reports: a release-state word is used only where a named, executable
receipt backs it. Every "exists" claim below is test-backed at HEAD;
everything that requires GPUs, humans, lawyers, or money is in the
blocked-external register and is not claimed.

## 1. Current-state matrix (delivered vs. blocked)

| Program surface | State at HEAD | Evidence |
|---|---|---|
| Audit + gap ledger + 9 program plans | delivered | `CURRENT_STATE_AUDIT.md`, `GAP_LEDGER.md` (EP-1..46 closed on this branch; EP-X1..X11 blocked-external), plans in this directory |
| Contracts (21 new, TS+Zod+JSON Schema+fixtures) | delivered | contracts 1.3.0; 244 package tests; 58 schema artifacts; Python twin parity-pins 33 tuples (76 tests) |
| Registry migration 0225 (+down, journal, drizzle mirrors incl. EP-44) | delivered | 12 new tables, DB-level two-person CHECKs, hand-reviewed down file |
| Controlled acquisition | delivered (mechanics) | policy/cache/receipts/providers; HF capture is an operator act (EP-X1) |
| Candidate registry: 6 intent specs | delivered, truthfully empty | revision-null, `metadataVerified:false`, license `unverified`; EduChat commercially blocked by default; **no exact revisions exist and none were invented** |
| REAL Track A loading | delivered | 4 reviewed adapters; 14-step fail-closed gate; tensor-byte random-init refusal; tokenizer/architecture/remote-code refusals; 49 tests on repo-owned fixtures; `APPROVED_BASE_MODELS` stays `{}` (test-pinned) |
| Recipes (9, versioned, promotion ceilings) | delivered | `ml/src/aivo_ml/recipes.py` |
| CUDA / BF16 / FSDP2 / distributed checkpoint | delivered (code + CPU-provable proofs) | DevicePlan fails closed without CUDA (asserted on this CPU container); DCP save/resume roundtrip proven single-rank; multi-rank execution is GPU-lane work (EP-X5) |
| GPU profiles (7) in campaigns/receipts/scorecards | delivered | profile registry; `TrainingRun.gpu_profile` is SIGNED; staging+ registration refuses `cpu-proof` receipts |
| GPU Kubernetes training stack | delivered (manifests) | namespace/PVCs/secret/egress-fence/overlays; cluster application EP-X9 |
| Training-data readiness machinery | delivered; **data itself fails the floor, honestly** | named re-review workflow (delegated rows cap at shadow), 10k floor (shipped datasets: 303 blockers), rights-blind quality signal, bias gate (4/6 dimensions not_measured → blocks) |
| Bake-off domain | delivered (machinery) | structural disqualification, two-person selection, DB routes; **no bake-off has run** (EP-X6) |
| Evaluation repair + suite v2 | delivered | the `KeyError:(0,-1)` bug fixed with regression proof; edu-eval/2.0.0 (28 categories); iep-agent-eval/1.0.0 (14 hard-fail); per-tutor exact-count certification; placeholder digests refused |
| Stage receipts, bundle v2, quantization report | delivered | chain validator; NOTICE + fail-closed lineage required at export |
| vLLM serving | delivered (contract + manifests + image def) | verified-bundle runtime, 11 contract tests; k8s inference stack; digest-verifier init container; execution requires GPU (EP-X5) |
| Gateway hardening | delivered | runtime-digest cross-check (502 on mismatch), deterministic canary cohort split, usage passthrough |
| Routing policies + receipts | delivered | versioned policy store with sensitive-predicate rejection; `model_route` receipt block in ai-svc; **ai-svc does not yet consume the policy store** (see §6) |
| Observability | delivered (definitions) | runtime `/metrics`, PrometheusRule alert pack, capacity snapshot contract; live telemetry needs a deployed runtime (EP-X8) |
| Platform Admin Model Operations | delivered | 13 consoles per the design handoff; 505 admin tests; `ADMIN_ACCEPTANCE.md` (11/12 checklist items implemented or server-side; 1 open residual recorded) |
| Security/supply chain | delivered | CODEOWNERS, codeql.yml, no-weights-in-Git gate, model-plane images buildable, WORM models bucket, helm NetworkPolicy template un-deadened; branch-protection settings documented REQUIRED, **not claimed enabled** (EP-X10) |
| CI | delivered | Track A refusal proofs PR-blocking (`ml-validate` + adaptation deps); 3 GPU lanes defined (no runner registered — EP-X5) |
| E2E acceptance | delivered (mapping + tests) | `E2E_ACCEPTANCE.md` — every chain mapped to CPU-CI / DB-CI / GPU-LANE / EXT |

Test totals at HEAD (all executed during this program on this container):
ml **507** · contracts **244** · model-serving **126 + 56 DB-gated** (DB
suites run in the blocking `model-program-integration` CI job) · ai-svc
**874** · tutor-svc **627** · platform-admin **505**.

## 2. What DOES NOT exist (nothing below is claimed)

- **No exact candidate revisions, no captured digests, no license/terms
  conclusions** — the license & terms matrix and the security-review
  matrix are STRUCTURES with zero verified rows. Every field that a
  human or a credentialed fetch must fill is `unverified`/null.
- **No approved base model** (`APPROVED_BASE_MODELS == {}`; registry has
  no approved row).
- **No bake-off results, no candidate scorecards, no comparison report,
  no human selection decision, no selected primary foundation.**
- **No production-scale AIVO EduCore campaign, artifact, digest, model
  card, or measured scorecard.** The only artifact remains the 2026-08-12
  CPU demonstration (~1.4 M params, shadow-ceilinged, evaluation now
  REPAIRED but not re-run against it at scale; see its `CORRECTION.md`).
- **No per-tutor certification against an AIVO artifact; the IEP Agent is
  separately BLOCKED** (the honest default the machinery enforces).
- **No vLLM deployment, no load-test results, no GPU utilization, no cost
  evidence, no shadow/staging/canary/production evidence.**
- **No GPU runner, node pool, or CUDA execution anywhere, ever** —
  including this program.

## 3. Candidate registry / license & terms / security-review matrices

| Candidate | Revision | Digests | Terms | Security review | State |
|---|---|---|---|---|---|
| Qwen/Qwen3-8B | null | none | unverified (upstream claims Apache-2.0; not captured) | none | candidate |
| meta-llama/Llama-3.1-8B-Instruct | null | none | unverified + CUSTOM (Meta community license: 700M-MAU clause, "Built with Llama" naming, AUP — named for review, not concluded) | none | candidate |
| mistralai/Mistral-7B-Instruct-v0.3 | null | none | unverified (upstream claims Apache-2.0; not captured) | none | candidate |
| Qwen/Qwen2.5-Math-7B-Instruct | null | none | unverified (per-repo license verification required) | none | candidate (specialist) |
| Qwen/Qwen2.5-Coder-7B-Instruct | null | none | unverified (per-repo license verification required) | none | candidate (specialist) |
| EduChat (reference) | null | none | unverified | none | candidate, **commercially blocked by default** |

Filling any cell requires the acquisition CLI run by a credentialed
operator (EP-X1) followed by human terms/security review (EP-X2). The
registry, tooling, and fail-closed gates for every cell exist and are
tested.

## 4. Unresolved blockers (all external; none resolvable by software)

EP-X1 official metadata capture · EP-X2 human base approvals (legal +
security) · EP-X3 independent dataset re-review (shipped approvals are
delegated; posture caps at shadow) · EP-X4 10k+/tutor production data
(current 620/tutor fails the floor with 303 blockers) · EP-X5 GPU
hardware and runners · EP-X6 bake-off runs + human selection · EP-X7
production campaign + measured scorecard · EP-X8 rollout evidence ·
EP-X9 infra applies (buckets, KMS, node pools) · EP-X10 GitHub
protection verification · EP-X11 CC-BY-SA share-alike vs open-weight
counsel review.

## 5. Rollout and rollback

Per `ROLLOUT_PLAN.md` and `ROLLBACK_PLAN.md` (this directory): the
preserved DRAFT→…→PRODUCTION ladder with no automatic promotion,
per-stage human approval, learner-hash canary admission
(canary→100% IS production promotion), IEP routes ignoring canary
percent, hosted fallback retained after production (its removal is a
separate future decision), and a rollback ladder ordered by blast
radius (env kill switch → binding rollback → per-tutor rollback →
campaign demotion) in which data, receipts, and audit are never rolled
back.

## 6. Residuals honestly recorded (in-repo, not external)

1. ai-svc consumes routing policy from env configuration; the versioned
   policy store (model-serving) is not yet read by ai-svc at request
   time. Receipts carry `policyVersion` as absent — never fabricated.
2. The learner-surface response-allowlist test (design checklist item 11)
   lives outside platform-admin and was not added to the learner apps.
3. Receipt signing remains symmetric HMAC (keyring); the KMS/HSM signer
   is an interface with no production keys (EP-X9). Cosign covers SBOM
   blobs; image/bundle signing is defined in the GPU/release lanes, not
   yet exercised.
4. The `dependency-review` CI gate can be permanently NOT RUN on this
   repository class (pre-existing, documented in security.yml).

## 7. Final recommendations

Vocabulary: GO / CONDITIONAL GO / HOLD, per the program rubric — a
software-complete implementation with no production-scale artifact is
CONDITIONAL GO for infrastructure and HOLD for self-hosted production.
Nothing here is based on the CPU demonstration artifact.

| Surface | Recommendation | Basis |
|---|---|---|
| **Software infrastructure** | **CONDITIONAL GO** | Every phase's machinery is landed, fail-closed, and test-backed (2,800+ passing tests across the touched surfaces). Conditions: external prerequisites EP-X9/EP-X10 applied and verified; the two in-repo residuals (§6.1, §6.2) closed before first real campaign traffic. |
| **Training-data readiness** | **HOLD** | Delegated approvals cap at shadow by machine-enforced posture; production floor fails 303 blockers; bias gate blocks (4/6 dimensions unmeasured); zero curriculum sources carry model-training rights. Lifting requires EP-X3/EP-X4 and the named-review workflow now in place. |
| **Trained AIVO EduCore artifact** | **HOLD** | No approved base, no bake-off, no selection decision, no production campaign. The path is fully machined (Track A loads real weights and refuses everything it must); the artifact does not exist. |
| **Self-hosted shadow** | **HOLD** | Even shadow requires an approved base → completed campaign → signed receipts → scorecard; none exist. The CPU demonstration artifact must not be deployed to shadow as if it were evidence. |
| **Self-hosted canary** | **HOLD** | Requires shadow evidence plus a measured, passing scorecard (not_run/insufficient_evidence block) plus GPU-profile receipts (cpu-proof structurally refused at staging+). |
| **Self-hosted production** | **HOLD** | Requires the full chain through canary with human approvals at every rung. |
| **IEP Agent production** | **HOLD (separately blocked)** | The separate iep-agent-eval suite exists and hard-fails on all 14 prohibited behaviors; no artifact has been certified against it. The primary model reaching tutor production would NOT unblock the IEP Agent — that is a separate certification by design. |

## 8. What unblocks what (the shortest honest path)

1. Credentialed operator runs the acquisition CLI against the six specs
   → revisions pinned, digests captured (EP-X1).
2. Legal + security humans review terms/security per candidate → zero or
   more `approved_base` rows (EP-X2; Llama needs custom-license review;
   EduChat stays blocked absent an agreement).
3. GPU capacity provisioned; the three GPU lanes run green (EP-X5/X9).
4. Independent SMEs re-review the 14 datasets; data program scales
   toward the floor (EP-X3/X4) — floor is necessary, never sufficient.
5. Bake-off screening + finalists on approved bases → human selection
   (EP-X6).
6. Production campaign (BF16, FSDP2, 4×H100 profile) → signed stage
   receipts → measured edu-eval/2.0.0 scorecard → per-tutor + IEP
   verdicts (EP-X7).
7. Shadow → staging → canary → production, each rung human-approved,
   with hosted and deterministic fallback operational throughout
   (EP-X8) — both are operational today and stay configured.
