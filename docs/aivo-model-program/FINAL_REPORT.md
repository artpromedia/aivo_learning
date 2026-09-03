# Model Training Operationalization — Final Report

- **Mission:** turn the existing `ml/` training pipeline and
  `model-serving-svc` gateway into a complete, governed, reproducible
  model-development and deployment system.
- **Starting base:** `2d6779f1a07f58be52f8748c617fc2eede5392ad` (head of
  the Global Curriculum Authority Synchronization branch).
- **Dependency caveat (flagged at start, still true):** the mission brief
  said to begin only after the curriculum-sync work merged into `main`;
  it had not merged (main at `39a0a5b`), so this work branches from the
  sync head — it depends on the sync contract's training-rights semantics
  and must land after (or with) it.
- **Companion documents:** `CURRENT_STATE_AUDIT.md` (what was real),
  `MODEL_FAMILY_PLAN.md`, `DATA_RIGHTS_PLAN.md`,
  `TRAINING_AND_PROMOTION_RUNBOOK.md`, `GAP_LEDGER.md` (per-gap
  verification), `PER_STUDENT_LORA_MIGRATION.md`, ADR 0018.

## Verdict: machinery **PASS** (repository-local); program decision **HOLD** — authoritative status in [`MODEL_PROGRAM_TRUTH.json`](./MODEL_PROGRAM_TRUTH.json) (independently certified HOLD by CC-37, 2026-09-03)

**GO** on the system: every phase's machinery is landed, tested and
blocking in CI. The governed chain — rights-evidenced dataset manifests,
human approvals that sign what they saw, a closed campaign state machine
whose completion must be PROVED with a signed receipt, a registration
gate that refuses unevidenced artifacts, versioned education eval suites
whose scorecards bind everything that determined the measurement, rollout
controls with an automatic SLO halt, a shadow-only trained policy ranker,
and the retirement of per-student weights — runs end to end,
reproducibly, in CI, from an approved manifest to a version-attributed
response.

**CONDITIONAL** on what only operations and time can supply — the
conditions, each tracked in `GAP_LEDGER.md`:

1. **No production AIVO model exists** (MTO-1). The E2E's artifact is a
   pipeline proof. A production candidate needs corpus at scale under the
   Phase-2 governance, GPU capacity (MTO-18), sustained training, and
   eval suites grown beyond pipeline-proof probes (each growth is a new
   frozen suite version).
2. **No training-eligible curriculum source exists** (MTO-16,
   blocked-external): every synchronized authority ships
   `modelTrainingUseAllowed=false`. Early manifests are repository-owned
   + open-license + governed synthetic data — which caps their claims
   exactly as invariant 19 intends.
3. **Hosted fallback stays.** It was disabled only inside the E2E test.
   Removing it in any environment requires the sustained production
   criteria in the runbook, and is its own decision.
4. **This branch merges after the curriculum-sync branch** (dependency
   above).

## What was delivered (per phase, all verified by tests)

| Phase | Delivered | Evidence |
|---|---|---|
| 1 | Program definition: audit, family plan (planned vs reserved names), data-rights model, runbook, gap ledger | 5 docs; every claim source-verified |
| 2 | Durable dataset governance: migration 0214 (12 tables), sources/grants/manifests/shards/reports/approvals/revocations APIs, content-addressed immutable manifests, synthetic item provenance gate, mmap shard store | 11 DB-backed lifecycle tests; shard equivalence pinned; up→down→up on PG16 |
| 3 | Base-model registry: candidate→evaluating→approved/rejected, two-person approvals, "downloadable ≠ approved"; `APPROVED_BASE_MODELS` stays empty | registry gate tests; track-a refuses unapproved bases |
| 4 | Campaign state machine: closed transition map (twin TS/Python literals, pinned digest), human-only edges token-separated from the runner protocol, SKIP LOCKED leases, receipt-verified completion, runner CLI + K8s Job | 19 contract + lifecycle tests; runner suite vs a verifying stub |
| 5 | Toolchain completion: tokenizer↔manifest binding, int8 quantization with measured cost, SFT (masked), DPO (frozen reference), tamper-refusing export bundles, version-attributing runtime | 21 tests |
| 6 | Versioned education eval suites: `edu-eval/1.0.0`, 14 categories, content-addressed probes+thresholds, `not_run` blocks, scorecards binding artifact+receipt+manifests+suite+code+runtime; wired into qualification | 18 eval tests + service gate tests |
| 7 | Registration receipt gate (ADR 0018): `evaluate_promotion` consulted fail-closed at `POST /internal/deployments`; explicit `unverified_legacy` backfill (0215); ladder climbs verified rungs only; one-call rollback | 10 receipt-gate tests |
| 8 | Rollout controls: per-model percentages with deterministic tenant cohorts, allowlist-pinned canaries, sliding-window fallback telemetry, automatic SLO halt | 12 rollout tests; ai-svc 797 green |
| 9 | aivo-policy trainer: allowlist-only features + sensitive-attribute denylist, leakage-safe temporal/learner-disjoint splits, IPS training, SNIPS OPE, ECE calibration, tamper-refusing artifacts; shadow-only TS consumption with kill switch | 8 + 5 tests; planner untouched |
| 10 | Per-student LoRA retired from the canonical path behind an explicit `legacy-opt-in`; privacy impact + migration runbook | 3 default-off tests + legacy suite green |
| 11 | Blocking CI (`ml-validate`, `model-program-integration`) + the reproducible E2E | E2E green locally and wired into CI |

## Constraint compliance (the brief's hard rules)

| Constraint | Status |
|---|---|
| Curriculum retrieval and training remain separate; synchronized curriculum is not training data | ✅ sync consumes no training right; a synchronized source enters training ONLY via class + agreement + grant + human approval (machinery tested; zero sources qualify today) |
| Eligibility = modelTrainingUseAllowed + verified + license effective + agreement + human approval into a manifest | ✅ enforced at registration/build/approval; fail-closed issue lists |
| Personalization via governed state, not per-student weights; no per-student LoRA in the canonical gateway | ✅ retired (Phase 10); gateway has no learner dimension |
| Production promotion fails closed | ✅ receipt gate + real-data + contamination requirements; legacy rows can't justify promotion |
| Hosted fallback remains until gates pass | ✅ untouched in every environment; disabled only inside the E2E test |
| No training in API request processes | ✅ runners claim over HTTP with a narrow token; the service only flips states and verifies evidence |
| No AIVO id to a hosted SDK | ✅ pre-existing guard preserved; rollout controls added around it |
| Planner not replaced alongside the trainer | ✅ ranker is shadow-only with kill switch; deterministic planner untouched |
| No trained-model claims without artifact+digest+receipt+scorecard+binding | ✅ this report claims a pipeline proof, nothing more; ml/README still opens with "no model has been trained" for production purposes |

## Honest remainders

Tracked as open/blocked-external in `GAP_LEDGER.md`: MTO-1 (no production
model), MTO-16 (no training-eligible curriculum source — external
agreement), MTO-18 (GPU/infra provisioning), MTO-17-ops (runtime
deployment), distributed training above world_size 1 unexercised, and the
eval suites' pipeline-proof probe scale. None are hidden in a green
checkmark; each names its external requirement.
