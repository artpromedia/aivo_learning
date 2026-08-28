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
