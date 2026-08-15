# AIVO EduCore Open-Weight Production — CURRENT STATE AUDIT

Audited starting SHA: **`3feaa4928fec75d38be25d75d99e91175a7c93a8`** (origin/main,
fetched 2026-08-15). The prompt that commissioned this program named
`babc630db105995ac92fb1ac28ec422a2316d02d`; main has moved past it — this audit
is against the SHA above, per the program's own instruction to fetch and record
the actual head.

Method: ten parallel subsystem audits over the working tree, crediting only
executable evidence (code that runs, tests that pass, artifacts whose bytes are
in the tree). Comments, ADRs, and type declarations are cited as claims, never
as capabilities. Full subsystem reports: [`subsystem-audits/`](subsystem-audits/).

Test baselines executed during this audit (CPU, this container):

| Suite | Result |
|---|---|
| `ml/` (pytest) | 262 passed, 15.6 s |
| `packages/aivo-intelligence-contracts` (vitest) | 161 passed |
| `services/ai-svc` (pytest) | 863 passed, 9 skipped (live-model + DB-gated) |
| `services/tutor-svc` (node test) | 627 passed, 2 skipped (live-model) |
| `apps/platform-admin` (vitest) | 240 passed |
| `services/model-serving-svc` infra-free suites | 36 passed (DB-gated suites run only in CI's `model-program-integration` job) |

## 1. Verification matrix (the program's required checklist)

| Item | State | Evidence |
|---|---|---|
| Current main SHA | `3feaa4928fec` | `git rev-parse origin/main` |
| Current model artifacts | **One**: `ml/artifacts/aivo-educore-v0.1.0/` — ~1.4 M-param decoder (hidden 160, 4 layers, vocab 640), `pretrain/model.pt` + `sft/model.pt` (5.6 MB each, committed to git), HMAC-signed receipts (`status: completed`, track-b, real data), trained 2026-08-12 in 84 s on CPU by `ml/scripts/run_tutor_engine_campaign.py`. A pipeline proof, not a production model. | `ml-python.md` §BEHAVIOR(3),(5) |
| Current training campaigns | No `training_campaigns` DB rows exist (fail-closed empty). The artifact above was produced by the **local CLI path**, not the governed service path. The governed path (draft→approve→queue→claim→run→complete with signed receipt) is fully implemented and CI-proven at toy scale (`test_e2e_model_program.py`). | `model-serving.md` §BEHAVIOR; `tests-evidence.md` |
| Current dataset manifests | `ml/datasets/licensed-corpus/` (35 sources: 21 Gutenberg public-domain, 14 Simple-Wikipedia CC-BY-SA-4.0; 3,072 docs ≈ 8.6 M chars) + `ml/datasets/tutor-agent/` (14 × 620 examples + shared mixture = 8,680; deterministic synthetic trajectories, seed 20260812). All 15 approvals are **delegated session-directed approvals** (`REVIEW_LEDGER.jsonl` reviewer: "platform-operator (session-directed approval, 2026-08-12)") — every manifest's `review_basis` says so; independent review is an open condition. | `ml-python.md` §INVENTORY, (7) |
| Base-model registry | Table `base_model_registry` (migration 0214) with `candidate\|evaluating\|approved\|rejected` lifecycle, two-person decision in service code, **zero rows**. Cannot represent: tokenizer/config/model-card/license-text digests; typed license flags (commercial/derivative/redistribution/output-training); attribution, naming, geographic, field-of-use, scale restrictions; approval expiration; security review; compatibility report; revocation; immutable decision history (single mutable row, updated in place). | `db-schema.md` §base_model_registry |
| GPU support | **None anywhere.** No `.to(device)`/`.cuda()` on any model or batch in `ml/src`; fp32 only; no FSDP; no AMP; DDP wiring exists but unexercised above world_size 1 and would run on CPU regardless. `nvidia.com/gpu` is a commented-out line in the training Job. No GPU terraform, no device plugin, no GPU CI runner. `infra/lora/` is an out-of-cluster docker-compose scaffold (explicitly self-declared) unrelated to the model program. | `ml-python.md` §BEHAVIOR(2); `infra-ci.md` §GAPS 1,3,6 |
| Track A behavior | **Metadata-only, fail-closed, unimplementable.** `APPROVED_BASE_MODELS: dict[str,str] = {}` (`ml/src/aivo_ml/training/config.py:32`); `track` is derived from `base_model` presence and validation rejects everything (empty allowlist). No transformers/peft/safetensors/HF dependency exists; nothing anywhere loads external weights. Track-A receipts require `baseModel`/`baseModelLicense` as **strings**. | `ml-python.md` §BEHAVIOR(1); `tests-evidence.md` §GAPS row 1 |
| Runtime device behavior | `ml/src/aivo_ml/runtime.py`: stdlib ThreadingHTTPServer, CPU torch, greedy/temperature decoding, loads verified export bundles from local disk, stamps attribution on every response. Self-described pipeline proof ("a production GPU runtime (vLLM et al.) replaces the process, not the contract"). No vLLM/Triton/ONNX code exists in the repo. | `model-serving.md` §BEHAVIOR |
| Evaluation failures | The shipped scorecard has **all 14 categories `status: "not_run"`** — 11 from a runner crash (`KeyError: (0, -1)`: `scripts/run_tutor_engine_campaign.py:277` indexes the model's output dict as a tensor; correct is `model(x)["logits"]`), 3 from unsupplied assets (loss_fn/secrets/canaries). `qualification_blockers.json` honestly blocks; `campaign.json`'s "real evaluation" honesty string overstates (nothing was measured). Suite `edu-eval/1.0.0` has 1–2 probes per category — mechanism proof, not evaluation. `not_run` is first-class and blocking (`evals/suite.py:227-251`). | `ml-python.md` §BEHAVIOR(6); `docs-adr.md` §divergence |
| Deployment bindings | Table + receipt-gated registration + ladder-predecessor enforcement + one-call rollback + `unverified_legacy` quarantine all implemented and tested. **Zero rows.** No drizzle mapping for the table (raw-SQL consumers only). Gateway serves the most-recently-activated canary/production binding — no percentage split at this layer; canary activated after production takes 100 % of gateway traffic. Attribution is stamped from the DB row and **not cross-checked against the runtime's self-reported digest**. | `model-serving.md` §BEHAVIOR, §GAPS 2, RISKS |
| Tutor readiness | 14 profiles (`services/tutor-svc/src/agent/profiles.ts`), all hardwired `readinessState:"trained"`, `deploymentStage:"offline"`, `rolloutPercent:0`, reason codes `cpu_scale_demonstration_artifact`, `not_evaluated_against_artifact`, `dataset_approval_delegated_pending_ratification`, `aivo_artifact_not_deployed` — honest. Readiness API + pause/kill + stage ladder + recert holds + step-up + hash-chained audit all executable (627 tests). Agentic mode is dual-gated OFF: no sealed scorecard is committed, boot verification refuses. | `tutor-stack.md` |
| IEP Agent readiness | Separate governed domain (iep-svc owns execution; ai-svc owns the stateless turn; `packages/iep-contracts`). No eligibility/diagnosis/placement decisions representable; `/api/ai/eligibility-suggest` is a hard 410 with output guards. No hidden chain-of-thought persisted by shape. Not routed to any self-hosted model; no IEP-specific certification suite against an AIVO artifact exists. | `tutor-stack.md` §INVENTORY; `ai-svc.md` |
| Hosted fallback | **Operational and the only live model path.** LiteLLM cascade `claude-opus-5 → opus-4-8 → sonnet-4-6 → haiku-4-5 → gemini-3.0-pro → gpt-5.5`; safety circuit breaker; per-call timeout; budget caps; routing receipts on every served completion. No client-supplied model id exists on any route (server-controlled chains only). | `ai-svc.md` §routing |
| Deterministic fallback | **Operational.** `planSession` (pure, no LLM) is the authoritative planner; `SessionMachine.proposeTransition` rejects out-of-policy actions with `deterministicNext`; `AgentLadder` degrades sticky (full → checkpoint → deterministic); injection-guard and safety trips serve deterministic content with zero LLM calls. | `tutor-stack.md` §BEHAVIOR |
| GPU infrastructure | None (see GPU support). External prerequisites (node pools, drivers, device plugin, buckets, KMS signing) exist nowhere in `infra/terraform`. | `infra-ci.md` §GAPS 1 |
| Object storage | MinIO module with per-env buckets (avatars, compliance-evidence WORM, transcripts, dsar-exports, reports, pg-backups), SSE-KMS, Vault-held credentials. **No corpus or model-artifact bucket.** CI's S3 evidence is moto (mock). | `infra-ci.md` §object storage |
| CI protection | 45 workflows. Blocking, executable: verify/typecheck/vitest, `ml-validate` (full ml suite, CPU torch), `model-program-integration` (real Postgres + governed chain + receipt gate + gateway, CPU), `migration-cycle` (up/down/up with real runner), security gates (gitleaks, trivy fs/config/image, kubeconform+kube-linter, actionlint+zizmor, syft SBOM). **`security.yml` claims SAST is owned by `codeql.yml` — that file does not exist.** `dependency-review` can be permanently NOT RUN on this repo class (explicitly designed). Zero GPU lanes. `model-serving-svc` and the ml runner are absent from `ci/components.json` — **no image is ever built for the model plane**. | `infra-ci.md` §workflows, §GAPS |
| Branch protection | References only (required check names, environment reviewers in comments). GitHub settings are not in-tree and **cannot be verified from this audit**; nothing here claims they are enabled. | `infra-ci.md` §protection |
| Release gates | Fail-closed and executable on the release path: digest-only deploys (every deploy surface rejects non-`@sha256` refs), staging-certified marker digest comparison, sealed live-model agent certification bound to image digests, production environment approval. Certification runs against **hosted** providers — the release gate itself depends on Anthropic/Gemini/OpenAI, not on any self-hosted runtime. | `infra-ci.md` §workflows |

## 2. What is real and must be preserved (verified executable)

1. **Training-data governance domain** (migration 0214, `model-serving-svc/routes/model_program.py`): sources with frozen license snapshots; grant-gated manifest builds; content-addressed immutable manifests/shards/reports; approvals binding the digests the approver saw; revocation tombstones; two-person rules (campaign approval has a DB CHECK; base-model approval is service-code).
2. **Campaign state machine**: closed transition map, TS+Python twin literals pinning the same digest `sha256:dd7314b9…`; human-only edges structurally unreachable with the runner token; SKIP-LOCKED lease claims; append-only event log.
3. **Receipt discipline**: every training exit writes a receipt; HMAC-SHA256 keyring signing fails closed; registration requires verified receipts; `unverified_legacy` rungs cannot justify promotion; one-call rollback.
4. **Promotion ladder** offline→shadow→staging→canary→production with predecessor enforcement, synthetic-data ceiling (staging+ requires real-data scorecards), contamination-digest requirement at canary+.
5. **Egress fences**: hosted-provider suffix denylist unconditional in code + default-deny NetworkPolicy; AIVO-family model ids never reach vendor SDKs.
6. **Tutor plane**: 14 profiles, closed action/tool vocabularies triple-restated with lockstep tests, deterministic planner authority, per-tutor pause/kill/stage/recert with step-up and hash-chained audit, honest readiness metrics (null ≠ zero).
7. **Contracts package**: 37 frozen contracts + Zod + JSON Schema artifacts + golden fixtures + drift gates; twin-literal parity tests on both Python services.
8. **Hosted + deterministic fallback** (see matrix) — the program's rules 26–27 are satisfied today by construction.
9. **Platform-admin conventions**: RSC console pattern, `OverviewSourceResult` envelope, adapter-throws-on-unknown-wire, step-up, honest freshness/unavailable states.

## 3. What does not exist (verified absences)

1. Any mechanism to load, hash, or verify external model weights (no HF stack, no safetensors dependency, no acquisition tooling).
2. Any approved — or even registered — base-model candidate row.
3. Registry columns for terms/digests/security/compatibility/revocation/history on base models.
4. GPU execution of any kind (device placement, BF16, FSDP, distributed checkpoint), anywhere, ever — including CI.
5. A production inference runtime (vLLM or otherwise), its container image, or any k8s Deployment for model-serving-svc or a runtime.
6. Rollout-percentage/cohort logic at the serving gateway (exists only upstream in ai-svc, and only self-hosted-vs-hosted).
7. A measured evaluation verdict of any category against any artifact.
8. Independent (non-delegated) human review of the 14 tutor datasets or the licensed corpus.
9. A candidate bake-off domain; specialist model routes; routing-policy storage; capacity/cost telemetry; model-ops incident records.
10. `/platform/model-ops/**` — no route, navKey, RBAC row, or feed module.
11. CODEOWNERS; `codeql.yml`; GPU CI lanes; image builds for the model plane; a model-artifact object-storage bucket; KMS/HSM-backed signing (receipts use symmetric HMAC env keys).
12. Any IEP-agent certification suite against a self-hosted artifact.

## 4. Honesty findings (claims vs evidence at HEAD)

- `ml/README.md` says "Nothing in this repository has been trained" and "170 tests" — **stale understatement** (a CPU-toy artifact exists; 262 tests).
- `ml/artifacts/aivo-educore-v0.1.0/campaign.json` honesty string says "real evaluation" — **overstatement** (all categories crashed to `not_run`).
- `scorecard.json.runtimeImageDigest` is the placeholder string `"local-cpu-run (no container image)"`.
- `docs/tutor-agent-program/FINAL_REPORT.md` contains both "all 14 tutors trained" (2026-08-12 update) and "no artifacts exist" (stale paragraph) — internally contradictory.
- `security.yml` header claims CodeQL ownership by a workflow that does not exist.
- Helm chart `networkPolicy` values render nothing (no template) — dead config that reads as enforcement.
- Committed receipts cannot be re-verified from the checkout (HMAC session key not recorded — by design, but it means the artifact's signatures are unverifiable evidence).

These are recorded as gaps EP-40..EP-46 in [GAP_LEDGER.md](GAP_LEDGER.md).
