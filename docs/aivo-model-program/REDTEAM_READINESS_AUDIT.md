# Red-Team Readiness Audit — AIVO Open-Weight & Adaptive-Intelligence Program

- **Starting commit (branch base):** `22a45266b1bfbb93537ec2dbd99dae5425be44bf`
  (`origin/main` at audit time; this branch `claude/aivo-ali-redteam-foundation-qjhdob`).
- **Method:** evidence-based red-team over the model plane — nine parallel
  subsystem/threat audits reading source directly, cross-checked, then P0
  safeguards implemented and proven with repository-local tests. Every status
  uses the fixed vocabulary: `PASS`, `FAIL`, `HOLD`, `BLOCKED_REAL_ENV`,
  `NOT_APPLICABLE`.
- **Production decision:** **HOLD** (see §7).
- **Companion artifacts:** [`MODEL_PROGRAM_TRUTH.json`](./MODEL_PROGRAM_TRUTH.json),
  [`REDTEAM_GAP_LEDGER.json`](./REDTEAM_GAP_LEDGER.json),
  [`ARCHITECTURE_OWNERSHIP_MAP.md`](./ARCHITECTURE_OWNERSHIP_MAP.md),
  [`STALE_BRANCH_RECONCILIATION.md`](./STALE_BRANCH_RECONCILIATION.md),
  [`IMPLEMENTATION_SEQUENCE.md`](./IMPLEMENTATION_SEQUENCE.md),
  [`PRODUCTION_AUTH_MIGRATION.md`](./PRODUCTION_AUTH_MIGRATION.md).

## 1. Headline

The self-hosted model plane's **core** is genuinely strong and fail-closed:
`model-serving-svc` is the single governed inference boundary; the deployment
registry enforces a signed-receipt gate, a promotion ladder, real-data
scorecards and rollback targets; the egress module blocks hosted-provider calls
in code; and the binding contract has no per-learner/tenant dimension. The one
committed model artifact is a **real but toy** CPU proof that is honestly
labeled and over-claims nothing.

The real risk is **at the edges of the plane, not its core**: a second/third
generation path in `apps/web` (and to a lesser extent `brain-svc`) that reaches
a hosted provider outside the governed plane; the network-half of egress
enforcement not being wired; competing writers to mastery/Brain state; and a
handful of privacy leaks in the `ai-svc` image/speech paths. None of these is a
GPU or credential problem — they are repository-local and sequenced in the
ledger.

This prompt added the missing **repository-local P0 safeguards** and proved
them: a fail-closed production config validator, a machine-readable truth file,
a CI contradiction gate, and contract tests for all five model-authority
invariants.

## 2. Evidence map (what exists, verified at source)

| Plane element | Owner | State |
|---|---|---|
| Single inference gateway (`/v1/{model_id}/invoke`) | model-serving-svc | **PASS** — the only application inference boundary (no other service defines a model invoke route). |
| Deployment registry + receipt gate (ADR 0018) | model-serving-svc | **PASS** — signed receipt, stage ladder, real-data scorecard, rollback all enforced at registration. |
| Egress control (code half) | model-serving-svc/egress.py | **PASS** — hosted-provider denylist always wins; default-deny allowlist. |
| Self-hosted-first routing | ai-svc | **PASS** — operator-defined cascade, logged fallbacks, AIVO ids never sent to a vendor SDK. |
| Binding contract (family-level only) | aivo-intelligence-contracts | **PASS** — `.strict()`; no learner/tenant/adapter dimension representable. |
| Training/receipt/export machinery | ml/ (aivo-ml) | **PASS (toy)** — real fail-closed promotion gate; one toy CPU artifact with signed receipts. |
| Base-model approval | ml/config | **HOLD** — `APPROVED_BASE_MODELS = {}` (empty). |
| Baseline evaluation | ml/evals | **BLOCKED_REAL_ENV** — the toy scorecard ran 0/14 categories (runner bug); no real eval. |
| GPU qualification | ml/gpu | **BLOCKED_REAL_ENV** — no GPUs/credentials. |
| Production promotion | model-serving-svc | **HOLD** — zero active canary/production bindings; hosted is still the only serving path. |

Model ids: the 10-member `AIVO_MODEL_FAMILY`; 4 are `PLANNED`
(`aivo-educore`, `aivo-embed`, `aivo-kt`, `aivo-policy`), the rest reserved.
Registry tables: `model_deployment_bindings` (0201, receipt-gate columns 0215),
`model_scorecards` (0176). Latest migration on main: `0242`.

## 3. Red-team findings (highest-severity first)

- **P0 — `apps/web` brain is an ungoverned second/third generation path.**
  It selects a hosted provider (Anthropic) directly and, on a legacy opt-in,
  serves a per-student LoRA — outside `ai-svc` routing and the model-serving
  gateway, and outside the receipt/budget governance. The per-student LoRA half
  is already retired to `legacy-opt-in` (returns null by default); the direct
  hosted path remains. Ledger `P0-WEB-BRAIN-THIRD-INFERENCE-PATH`.
- **P0 (moderated to P1) — the egress NetworkPolicy is orphaned.** The
  network-half fail-closed policy exists but no kustomization applies it.
  Moderated because the **application-half** (egress.py) already makes a hosted
  call impossible from the gateway; the residual risk is defense-in-depth.
  Ledger `P1-NETPOLICY-ORPHAN`, `P1-HELM-NETPOL-DEAD`.
- **P0 — static shared token is the sole production auth.**
  `INTERNAL_SERVICE_TOKEN` gates both inference and deployment registration.
  Dev-acceptable, production-not. Migration designed (no production change
  this prompt). Ledger `P0-AUTH-STATIC-TOKEN` / `PRODUCTION_AUTH_MIGRATION.md`.
- **P1 — competing mastery/Brain writers.** `learning-svc` and
  `recommendation-svc` write `brain_states`/mastery directly; four mastery
  systems of record coexist. Held pending governed-projection-vs-competing
  classification per writer. Confirmed clean today: model/tutor-agent output
  cannot write these directly — it proposes; deterministic/human paths
  adjudicate. Ledger `P1-COMPETING-MASTERY-WRITERS`,
  `P1-LEARNING-COMPLETE-CLIENT-MASTERY`.
- **P1 — JSON-Schema drops cross-field refinements**; **DB has no CHECK
  constraints**; **`model_scorecards` lacks `data_origin`.** The traffic-stage
  real-data + rollback invariants live only in app code and the Zod layer.
  Mitigated by the Python `validate_binding` and the new config validator.
  Ledger `P1-JSONSCHEMA-REFINEMENTS-DROPPED`, `P1-DB-NO-CHECK-CONSTRAINTS`,
  `P1-SCORECARD-TABLE-NO-ORIGIN`.
- **P1 — eval runner is void.** The toy scorecard's 0/14 not-run is a real
  harness bug (dict output indexed as a tensor); the eval stage measured
  nothing. Ledger `P1-EVAL-RUNNER-VOID`.
- **P2 — tenant/privacy at the ai-svc edges.** Baseline-image endpoint trusts
  a spoofable `tenant_id`; the generated-image cache is shared and not
  tenant-keyed (cross-tenant reuse + existence oracle); speech-buddy events and
  raw baseline concepts are logged. The model-plane core is clean on tenant
  isolation (stateless serving, one-way cohort hash, hashed routing receipts).
  Ledger `P2-BASELINE-IMAGE-TENANT-SPOOF`, `P2-SHARED-MEDIA-CACHE`,
  `P2-LEARNER-PAYLOAD-IN-LOGS`.
- **P2 — gateway has no request/output/queue bounds** (only a 30s timeout);
  **no ingress NetworkPolicy** on the runtime port; **no large-weights gate**;
  **no kustomize-render or egress-monitoring gate.** Ledger `P2-*`.

### Truthfulness — what was NOT found (important)

No fabricated benchmark, deployment id, digest, receipt, or scorecard. The toy
artifact's hashes are internally consistent and its scorecard honestly reports
zero categories run. No model is approved on a bare license string. No
`trust_remote_code` in the serving path. The dynamic-LoRA / per-learner-adapter
patterns exist only in the retired `apps/web`/`infra/lora` legacy path, not in
the canonical gateway. The stale docs that claimed "nothing trained" were
corrected (they now contradicted a present toy artifact).

## 4. Cross-check resolutions (why some agent P0s were moderated)

- **"ai-svc is a second model gateway selecting providers" (agent P0) →
  PASS.** ai-svc is the sanctioned prompt-orchestration layer with a fixed,
  operator-defined hosted cascade and self-hosted-first routing — not
  prohibited per-request provider selection. Its charter explicitly allows
  orchestration; it does not select providers independently. The genuine
  second/third path is `apps/web`, which is kept as the P0.
- **"NetworkPolicy orphan" (agent P0) → P1.** The code-half egress block holds
  regardless, so the reachable-prohibited-outcome test puts this at P1
  (defense-in-depth), with the fix deferred because wiring an applied manifest
  is an active network-config change this prompt must not make.

## 5. P0 safeguards implemented on this branch (repository-local, proven)

| Safeguard | File(s) | Proof |
|---|---|---|
| Fail-closed production config validator (7 conditions) | `services/model-serving-svc/src/model_serving_svc/config_validator.py`, wired at `main.py` lifespan | `tests/test_config_validator.py` (32 tests) + `--self-test`; raises `ProductionConfigError` in production |
| Machine-readable truth file | `docs/aivo-model-program/MODEL_PROGRAM_TRUTH.json` | consumed + verified by the CI gate |
| CI contradiction gate | `scripts/ci/check-model-program-truth.mjs` (+ `pnpm audit:model-program-truth`, release-gate GATES, `ci.yml`) | 8 contradiction classes, 16-case mutation-proof self-test |
| Contract tests (5 invariants) | `packages/aivo-intelligence-contracts/src/redteam-foundation.test.ts` (18), `services/model-serving-svc/tests/test_redteam_contracts.py` (22) | green |
| Production-auth migration design | `docs/aivo-model-program/PRODUCTION_AUTH_MIGRATION.md` | design only; no production change |

The seven conditions the config validator fails closed on, in production:
hosted endpoint on the self-hosted plane; unpinned model revision; runtime
remote code; dynamic runtime LoRA; missing rollback target; synthetic-only
traffic scorecard; per-learner/tenant adapter registration.

## 6. What is BLOCKED_REAL_ENV (cannot be proven here)

Real GPU training of a production-grade artifact; GPU qualification (smoke +
FSDP2); real baseline evaluation across the 14 educational-quality and safety
categories; production-scale license-cleared corpus acquisition; serving proven
against a real vLLM/ONNX runtime under load; and cryptographic verification of
the shipped receipts' HMAC signatures (no signing key present). Each is marked
`BLOCKED_REAL_ENV`, never `PASS`.

## 7. Production decision: HOLD

No model is promoted; hosted providers remain the only working inference path;
the toy artifact proves engineering behavior only; and open P0/P1 edge-of-plane
gaps remain. The plane's governed core is safe to keep building on. Promotion
to any traffic stage stays **HOLD** until a production-grade artifact clears
real GPU training, a real baseline evaluation, and the sequenced gaps in
`REDTEAM_GAP_LEDGER.json` are closed.

## 8. Re-audit at 1118c73 (CC-01, 2026-09-01)

- **Base SHA re-audited:** `1118c73a3d206b7e4e6f977187fa5679efc1ab5e` (`origin/main` at
  the start of the RunPod adaptive-model red-team pack). Every line reference in this
  section was read with `git show <base>:<path>`; the working tree was concurrently
  dirty from other missions and was not used as evidence.
- **Method:** full inference-path trace (28 paths, `evidence/cc-01/inference-paths.json`),
  full write-authority trace (34 writes, `evidence/cc-01/write-authority-map.json`), and a
  per-gap delta (`evidence/cc-01/audit-delta.json`). Suites run on the clean base tree:
  `check-model-program-truth.mjs` PASS total=0 (+ self-test PASS); contracts vitest
  213/213; model-serving-svc 140 passed / 38 skipped; `ml` 459 passed.
- **Production decision:** **HOLD** (unchanged). Zero traffic bindings, no base model
  approved, evaluation categories run = 0/14, every RunPod/image digest null.

### 8.1 Status changes (no upgrades; six HOLD → FAIL where the pending investigation is complete)

| Gap | Prompt-01 | At 1118c73 | Why |
|---|---|---|---|
| `P0-AUTH-STATIC-TOKEN` | HOLD | **FAIL** | `internal_context.py` shipped (14 tests) but no route imports it; `invoke.py:71-88` / `deployments.py:38-46,101,235` enforce only the static token; `INFERENCE_SECURITY_RUNBOOK.md:35-42` asserts otherwise. |
| `P1-SCORECARD-TABLE-NO-ORIGIN` | HOLD | **FAIL** | `model_scorecards` gates decisions: mastery-svc `dkt.py:131-148`, recommendation-svc `monitor-agent.ts:284-294`; no `data_origin` (0176:386-410). |
| `P1-COMPETING-MASTERY-WRITERS` | HOLD | **FAIL** | 5 writers / 3 formulas on `brain_states.mastery_levels`; two recommendation-effect appliers (recommendation-svc + family-svc); assessment-svc writes `learner_skill_mastery`; tutor-agent tool writes `gradebook_entries` (below). |
| `P1-LEARNING-COMPLETE-CLIENT-MASTERY` | HOLD | **FAIL** | `sessions.ts:1174-1434` persists client `masteryUpdates`/counts to three official stores and emits them as governed signals; `/api/learning/gradebook/update` accepts absolute scores. |
| `P1-BRAIN-SVC-HOSTED-GATEWAY` | HOLD | **FAIL** | Five learner-bound routes (`routes/curriculum.py:39,124,187`, `routes/analysis.py:55,148`, `pacing.py:32`) use the ungoverned hosted chain; `curriculum.py:92-110` writes LLM output into `brain_states`. |
| `P2-GAP-LEDGER-OVERSTATE` | HOLD | **FAIL** | `GAP_LEDGER.md:11` still claims "real eval results"; the truth gate does not read it. |

All PASS rows re-verified (`P0-CONFIG-FAILCLOSE` 32 tests + self-test, `P0-TRUTH-FILE`,
`P0-CI-TRUTH-GATE`, `P0-CONTRACT-TESTS` 18 TS + 23 Python, `P2-DOCS-STALE-CORRECTED`).
All FAIL rows remain FAIL with the proof strengthened (e.g. `kustomize build
infra/k8s/overlays/hetzner` fails because `infra/k8s/base` has no kustomization; `helm
template` renders zero `NetworkPolicy`; `run_tutor_engine_campaign.py:277-278` indexes the
`{"logits": …}` dict returned by `model.py:107-127`).

### 8.2 New findings at 1118c73 (recorded in `audit-delta.json`; ledger rows to be added by CC-37)

- **P1 `NEW-RUNBOOK-OVERCLAIMS-AUTH-AND-BOUNDS`** — `INFERENCE_SECURITY_RUNBOOK.md` §3/§6 and
  `COST_MODEL.md:59-62` claim enforcement the gateway routes do not perform
  (`request_controls.AdmissionController` is also unwired). The truth gate's
  `DOC_CLAIM_RULES` do not cover these phrases.
- **P1 `NEW-TUTOR-AGENT-MODEL-WRITES-GRADEBOOK`** — the LLM agent's `file_evidence` tool
  passes a model-chosen `mastery_delta` (clamped ±0.05, ≤5/session) straight into
  `gradebook_entries.mastery_score` (`tutor-svc/src/agent/write-tools.ts:155-184`,
  `routes/agentSession.ts:345-364`). Model output writes official mastery state without
  adjudication — the Prompt-01 "confirmed clean" note was wrong.
- **P1 `NEW-DUAL-RECOMMENDATION-EFFECT-APPLIERS`** — recommendation-svc `apply-persistence.ts`
  and family-svc `routes/recommendation-effects.ts` both apply approved effects to
  `brain_states` with different field sets and versioning.
- **P2** `NEW-AI-SVC-MEDIA-PATHS-UNGOVERNED`, `NEW-SPEECH-EVAL-DIRECT-HOSTED-ASR`,
  `NEW-AI-SVC-CALLS-WITHOUT-TENANT-BUDGET`, `NEW-AI-SVC-STREAM-PATH-UNRECEIPTED` (latent),
  `NEW-TORCH-LOAD-PICKLE` (eight `torch.load(weights_only=False)` sites incl. mastery-svc
  `dkt.py:182`); **HOLD** `NEW-MASTERY-SVC-INPROCESS-DKT` (documented, flag-gated second
  inference path) and `NEW-DUAL-IEP-STORES` (parallel `sped_*`/`iep_*` stores by design;
  brain-svc `iep_progress_sync.py:83-100` writes IEP progress from Brain mastery).

### 8.3 What still holds (verified at source)

`model-serving-svc` remains the only self-hosted gateway with the receipt gate, egress
denylist and family-only contract intact; ai-svc skips `aivo-*` ids before any vendor SDK
(`llm_gateway.py:311-319,486-490`); the deterministic planner is the only writer of
`adaptive_next_action_decisions` and the shadow ranker writes nothing; no active traffic
binding, approved base model, real evaluation result, built image or RunPod resource
exists — all `BLOCKED_REAL_ENV`/`HOLD`, never PASS.

## 9. CC-37 independent final certification (2026-09-03, HEAD `feca6ca27ff96561f5ed560d1c7f7ab107cb0b1f`)

Certified by an independent release authority (implemented none of CC-01..CC-36) from four
independent verification lenses, with every status-changing result re-executed first-hand.
Full evidence: `evidence/cc-37/` (`certification-report.md`, `decisions.json`,
`evidence-chain.json`, `reverification-results.json`, `remaining-blockers.json`).

### 9.1 Supersession notes for earlier snapshot statements in this document

Sections 1–8 are **dated snapshots**; the following statements were true when written and
are superseded at HEAD (they are deliberately left in place as history):

- **§2 "Baseline evaluation … BLOCKED_REAL_ENV — the toy scorecard ran 0/14 categories
  (runner bug)"** and **§3 "P1 — eval runner is void"**: superseded by CC-04 — scorecard
  revision 2 ran **all 14 categories** on the toy CPU artifact (10 passed / 4 failed /
  0 not_run, 0 runner errors). This is a harness proof at toy scale, NOT a baseline; the
  status stays `BLOCKED_REAL_ENV` for a real baseline. See
  `MODEL_PROGRAM_TRUTH.json#baselineEvaluationStatus`.
- **§2 "Latest migration on main: 0242"**: the journaled chain now runs to `0258`
  (all with reviewed down files; 276/276 down migrations present).
- **§8.2 "ledger rows to be added by CC-37"**: satisfied — all 10 `NEW-*` rows exist in
  `REDTEAM_GAP_LEDGER.json` (added at the orchestrator reconciliation; verified by CC-37).
- **§3 statements about the static token, unwired NetworkPolicy, unbounded gateway,
  missing gates**: closed by CC-05/CC-09/CC-10 et al. — the gap ledger rows carry the
  per-item proof; 32 of 42 ledger rows are PASS at HEAD.

### 9.2 Certification result

**Program decision: HOLD (unchanged).** Every reachable repository gate passes at HEAD
with working planted-defect self-tests; zero product-code test failures across the full
suites; no fabricated evidence, approval, or rights grant anywhere; no public claim exceeds
the certified stage (`check-public-claims` PASS, 0 findings). Per family and stage:
aivo-educore / aivo-embed / aivo-kt / aivo-policy are each **HOLD** at offline and shadow
(machinery proven on fixtures/toy scale only) and **NO_GO** at staging, canary and
production (no reproducible artifact → receipt → scorecard → binding → runtime chain can
exist without GPU training, a rights-cleared corpus, human approvals and a deployed serving
plane — all `BLOCKED_REAL_ENV`/`HOLD`).

Open items at HEAD: 10 HOLD ledger rows (7 pre-existing re-confirmed + 3 new CC-37 P2 rows:
ruff-format drift on 2 program-touched files; an order-dependent ai-svc test exposing
silent pseudonymization of the receipt log digest; the Python `validate_binding`
scorecard-key-set residual) and the 6 `BLOCKED_REAL_ENV` program blockers. Exact owners,
rollback and next permitted actions: `evidence/cc-37/remaining-blockers.json`.
