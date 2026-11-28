---
status: current
owner: model-program
last_verified: 2026-11-27
---

# Architecture Ownership Map — Model & Adaptive-Intelligence Plane

- **Purpose:** the authoritative map of which service owns which authority in
  the model / adaptive-intelligence plane, and where each ownership boundary is
  actually enforced in code. "Enforced" means a code path refuses the violation;
  "convention" means only documentation or review protects it.

## 1. Ownership boundaries (no duplicate authority)

| Authority | Owner | Enforcement (verified) |
|---|---|---|
| Assessment evidence + assessment-derived profile | `assessment-svc` | Sole writer of assessment evidence/score; model-serving-svc carries no assessment write client (`test_redteam_contracts.py::test_model_serving_has_no_mastery_or_assessment_write_client`). |
| Mastery state + progression | `mastery-svc` | Local BKT/DKT writer; model output has no path to a mastery write route (same contract test). **CC-08:** the only writer of `learner_skill_mastery`; clients and services submit OBSERVATIONS to `POST /api/mastery/observations/intake` (`mastery_observation_intake` ledger: idempotent on `<session>:<attempt>`, tamper-evident on `evidence_hash`, closed refusal codes) — `scripts/check-mastery-write-authority.mjs`. |
| Governed Brain representation + adaptive learner context | `brain-svc` | Owns the governed Brain; not a second learner-state DB or mastery writer. **CC-08:** the only writer of `brain_states`; learning-svc (scaffold ladder, session mastery fold) and recommendation-svc (approved effects) send typed commands to `POST /api/brain/inbox/commands` (`brain_state_commands`: idempotent, replayed in observed order, monotonic `brain_states.state_seq`) through the transactional outbox — `docs/brain/MASTERY_WRITE_AUTHORITY.md`. **CC-07:** not a model gateway — no provider SDK/credential; every completion goes through ai-svc's governed Brain generation route via `services/ai_svc_client.py` behind purpose/tenant/consent/readiness/minimized-context gates (§4a; `test_llm_gateway.py`, `test_ai_svc_client.py`, `check-no-hosted-sdk-imports.mjs`). |
| Safe candidate learning activities | `learning-svc` | Proposes candidates; deterministic planner remains the decision-maker (shadow ranker is shadow-only). |
| Prompt orchestration + response-quality workflows | `ai-svc` | Orchestrates; does **not** select external providers independently — routes self-hosted-first to the gateway, with a bounded single-model Anthropic fallback (fail-closed tenant allowlist + per-learner `third_party_ai` consent; excludes lesson generation and high-impact IEP). |
| **The only** model-inference boundary | `model-serving-svc` | `POST /api/model-serving/v1/{model_id}/invoke` is the single gateway; no other service defines a model `/invoke` route (`test_no_other_service_defines_a_model_invoke_gateway`). |
| Approved curriculum content | curriculum / content services | Curriculum sync ships `modelTrainingUseAllowed=false`; retrieval ≠ training data. |
| Safety / policy authority | safety / policy services | Authoritative; unchanged by the model plane. |
| Tenant identity | existing tenant identity system | No second tenant identity system is introduced. |

### 1a. Mastery / Brain write authority (CC-08)

| Store / field | Owner | Everyone else | Enforcement (verified) |
|---|---|---|---|
| `learner_skill_mastery`, `mastery_observations` | `mastery-svc` | observation batches only | intake endpoint (`observation_intake.py`), gate rule `ts_skill_mastery`, `test_observation_intake.py` |
| `brain_states` canonical fields (profiles, `scaffold_levels`, `active_accommodations`, `approval_status`, alignment) | `brain-svc` | typed commands only | inbox (`services/inbox.py`, `routes/inbox.py`), gate rules `ts_brain` / `sql_brain`, `test_inbox_realdb.py` |
| `brain_states.mastery_levels` | projection — content authority `mastery-svc`, interim owner-adjudicated session fold | read only | canonical mean supersedes the fold (`brain.mastery_projection.fold` → `superseded`); the fold carries BOTH the family projection key (`ela`) and mastery-svc's canonical key (`reading`) so precedence is looked up under the right key (`test_ela_session_fold_is_superseded_by_canonical_reading_rows`); the lookup runs in a SAVEPOINT; mastery-svc projection sync may set `mastery_levels` only (gate `mustOnlySet`) |
| `gradebook_entries`, `web_skill_masteries` | projections written by `learning-svc` from server-derived evidence | read only; `POST /api/learning/gradebook/update` is service-identity only | `sessions.client-mastery.test.ts`, gate rule `client_mastery_read` |
| Session completion (`/api/learning/sessions/:id/complete`) | `learning-svc` adjudicates OBSERVATIONS (`LessonCompletionObservation` v2) and derives mastery ONLY from items it re-graded against the answer keys it served (`source: server_verified`); the legacy count-only body and advisory `correct` flags on unverifiable items are XP/quality signals that never move mastery (`AIVO_LEGACY_COMPLETION_COUNTS=deny` refuses the legacy body). The wire body (observation + `beatsCompleted`/`beatsTotal`) is split on the contract key list before the strict schema. **HOLD (disclosed):** the stage plan served today carries no answer key, so stage completions are accepted with `servedGradableItems: 0` and move no mastery — only the lesson-shell path moves mastery (`docs/brain/MASTERY_WRITE_AUTHORITY.md` §4, NEEDS_HUMAN_DECISION) | the web stage runtime submits responses, timings, attempt id, content version, evidence hash — never mastery, and never its own tally next to an observation; mobile completes through the server-graded lesson-shell path (empty body) | `CLIENT_MASTERY_REJECTED` (400) before any read; `sessions.client-mastery.test.ts` (MALICIOUS CLIENT cases: legacy 100/100 and unverifiable `correct:true` → no fold / no projection write); `mastery-observation-contract.test.ts`; brain-svc refuses non-server fold sources (`MASTERY_FOLD_SOURCES`); `check-mastery-write-authority.mjs` |
| Human-approved recommendation effects on `brain_states` | `brain-svc` folds DELTAS (`effects[]`: `list_add` / `list_remove` / `merge` / `mastery_nudge` ±0.1 in the stored leaf's scale) onto the row it locks | `recommendation-svc` enqueues the command in the same transaction as its governed-profile revision; an owner refusal (422) is written onto the recommendation receipt (`details.brainEffect: refused`) and dead-lettered — never a green receipt | `apply-persistence.test.ts`, `brain-command-delivery.test.ts`, `test_inbox_realdb.py::test_two_effects_approved_before_either_is_delivered_both_land`, `::test_mastery_nudge_lands_in_the_rows_scale_on_pct_and_nested_rows` |

Reconciliation (`scripts/reconcile-mastery-authority.mjs`, dry-run, read-only session) compares
canonical stores with every projection and explains each divergence. Writers outside CC-08's remit
that still compete are ratcheted as HOLDs in the gate (`KNOWN_VIOLATIONS`) and classified in
`docs/aivo-model-program/evidence/cc-08/write-authority-inventory.json`.

## 2. Model output is a proposal, never a writer

Model outputs may **propose** explanations, hints, examples, activities, and
structured candidates. They may **not** directly write official mastery,
assessment, diagnosis, IEP, authorization, entitlement, or billing state.

- The invoke gateway returns a **receipted proposal**: `{modelId, deploymentId,
  modelVersion, artifactDigest, stage, output}` — the model output plus its
  version attribution. It performs no write of learner state
  (`invoke.py`; `test_invoke_response_is_a_receipted_proposal_not_a_write`).
- The write authorities (mastery, assessment, IEP, entitlement, billing) live
  behind their owning services' own authorization; the gateway holds no client
  to any of them.

## 3. Single shared portfolio + one control plane (no proliferation)

The charter prohibits: a second model gateway; another learner-state DB;
another mastery writer; another curriculum API; another safety service; another
tenant identity system; one model per tutor; one adapter per learner / family /
school / district / tenant.

Verified holds:

- **One gateway.** `model-serving-svc` is the only inference boundary
  (§1, contract tests).
- **Family-level artifacts only.** The deployment binding contract
  (`model-plane.ts`, `.strict()` Zod schema; Python twin `contracts.py`) has
  **no** learner / tenant / adapter dimension; `modelId` is constrained to the
  10-member `AIVO_MODEL_FAMILY` enum. A binding carrying `learnerId`/`tenantId`/
  `adapterId` is rejected (`redteam-foundation.test.ts`).
- **No per-learner weights.** Per-student LoRA serving has been removed from
  `apps/web/src/server/brain/llm.ts`, and the config validator refuses any
  per-learner/per-tenant adapter registration (`config_validator.py` →
  `PER-LEARNER-ADAPTER`).
- **14 tutor experiences are configurations, not models.** Tutors are
  capability-pack configurations over the shared governed portfolio and the one
  adaptive control plane; there is no per-tutor model.

## 4. The model-inference call graph

```
learner request
   → ai-svc (prompt orchestration, response quality)
        → self_hosted_route: should_try_self_hosted(model, tenant)?
             yes → model-serving-svc  POST /v1/{model_id}/invoke   [the ONE boundary]
                        → workload-identity / internal-token auth
                        → model-family membership + kill-switch
                        → active canary/production binding (real scorecard + rollback + verified receipt)
                        → egress check (denylist always wins; default-deny allowlist)
                        → runtime (vLLM/ONNX) via AIVO_MODEL_RUNTIME_<M>_URL
                        ← receipted proposal {output, deploymentId, artifactDigest, stage}
             no / unavailable / halted → bounded single-model Anthropic fallback
                (fail-closed tenant allowlist + per-learner third_party_ai consent;
                 excludes lesson generation & high-impact IEP) → deterministic floor
   → proposal is adjudicated by the governed services; model never writes official state
```

## 4a. brain-svc generation (CC-07, `P1-BRAIN-SVC-HOSTED-GATEWAY`)

`brain-svc` is a profile/state authority. Until CC-07 it also carried its own
hosted-provider gateway (a vendor-SDK cascade in `services/llm_gateway.py`)
and an operator playground that called the vendor SDK directly — generation
outside ai-svc routing, receipts and budget. Every brain-svc model call is
now classified (`evidence/cc-07/call-classification.json`) and routed:

```
brain-svc route (analysis / curriculum / pacing / operator playground)
   → access_control: verify relationship + resolve learner tenant  → LearnerGrant
   → consent store: granted, unrevoked consent                     → ConsentEvidence
   → brain_states: latest row in a TEACHING status (ADR 0042)      → ReadinessEvidence
   → minimize_context (PII scrub) + governed size caps
   → GenerationScope(purpose ∈ closed vocabulary).validate()   [refuses BEFORE any byte]
   → services/ai_svc_client.generate  → ai-svc POST /api/ai/brain/generate (aivo.brain-generate.v1)
        X-Internal-Auth (INTERNAL_AI_TOKEN), X-Tenant-Id == body.tenant_id, X-Request-Id
        surface=brain-svc, purpose=brain_generic, prompt_version=brain-svc/<purpose>/v1
        model_family: AIVO family only (vendor selection refused)
        → ai-svc: central budget → self_hosted_route → model-serving-svc (the ONE boundary)
                                                    ↘ bounded Anthropic fallback (when eligible & consented)
   ← text + provider-neutral routing receipt (receipt id, route, family|hosted, version hash,
     fallback class) → receipt_hash stored/returned with the artefact; prompts hashed, never kept
```

- **Deterministic stays deterministic.** Clone pipeline, master brain,
  adaptation profile, regression assessment, recommendation generator,
  consolidation, inbox adjudication, pacing/holiday planners import no
  generation client, provider SDK or entropy (`test_generation_determinism.py`).
- **Provider failure cannot mutate Brain.** Timeout, 5xx, malformed/partial
  answers, budget refusal and contract rejection leave no row, no commit, no
  outbox event and no served receipt; a failing job is requeued under the
  same job id and dead-letters after its retry budget
  (`test_generation_failure_isolation.py`). The client never retries.
- **Operator playground** is admin-only, kill-switchable, refuses vendor
  ids, and is charged to an isolated operator budget tenant
  (`AIVO_PLAYGROUND_BUDGET_TENANT`), never a learner tenant's cap.
- **Callers outside the route layer** (`services/curriculum_engine.py`,
  reached from `routes/curriculum.py` and `routes/pacing.py`) keep the
  `generate_completion` name; the adapter refuses until the route
  establishes `with generation_scope(...)` — fail closed, no egress.
- **Contract dependency (HOLD):** ai-svc's closed `SURFACES` vocabulary must
  admit `brain-svc` (two-token extension in CC-06's `routes/brain_generate.py`,
  pinned by the strict-xfail in `test_llm_gateway_parity.py`).

## 4b. Content translation pipeline (K-T2)

`scripts/i18n/content-translate.mjs` drafts translations of English
learning content (`@aivo/content-variants/server`, `src/server/translate/`).
It is an operator tool, not a serving path. It is the brain route's third
governed caller, on a content surface
(`docs/i18n/kt2-translation-pipeline-design.md`, section 3a):

```
content-translate --live (operator; --limit, budget tenant, AI_SVC_URL, token)
   → assertContentOnlyRequest: every string is the unit's own English [refuses BEFORE any byte]
   → gateway-provider → ai-svc POST /api/ai/brain/generate (aivo.brain-generate.v1)
        surface=content-pipeline, purpose=brain_generic, prompt_version=content-translate/v1
        learner_id=null, governed_context=null, third_party_ai_consent=false, model_family=null
        → ai-svc: CONTENT_SURFACES refuses any learner-shaped field (422) before lookup/budget/gateway
                  routing context is_synthetic → trafficDataClass "synthetic" to the plane
                  central budget (isolated operator tenant) → self_hosted_route → model-serving-svc
                                                          ↘ hosted cascade = CENTRAL fallback decision
   ← text + routing receipt → machine_draft variant files (never reviewed) + run cost summary
```

- **Default is a dry run** with a deterministic fake provider; `--live` is
  refused without its flag, configuration, budget tenant, unit limit and a
  checkout whose ai-svc admits the surface as a content surface.

## 5. Enforcement surfaces (where the boundaries live in code)

| Boundary | File |
|---|---|
| Single inference gateway + receipted proposal | `services/model-serving-svc/src/model_serving_svc/routes/invoke.py` |
| Deployment registration: receipt gate + stage ladder + real+rollback | `services/model-serving-svc/src/model_serving_svc/routes/deployments.py`, `contracts.py` |
| No hosted egress on the self-hosted plane | `services/model-serving-svc/src/model_serving_svc/egress.py` |
| Fail-closed production config (hosted endpoint, unpinned rev, remote code, dynamic LoRA, per-learner adapter, rollback, synthetic) | `services/model-serving-svc/src/model_serving_svc/config_validator.py` |
| Self-hosted-first routing, no independent provider selection | `services/ai-svc/src/ai_svc/services/self_hosted_route.py` |
| Family-level binding contract (no learner/tenant dimension) | `packages/aivo-intelligence-contracts/src/model-plane.ts`, `schema.ts` |
| Per-student weights retired from the canonical path | `docs/aivo-model-program/PER_STUDENT_LORA_MIGRATION.md`, `apps/web/src/server/services/brain/personalization.ts` |
| Machine-readable truth + CI contradiction gate | `docs/aivo-model-program/MODEL_PROGRAM_TRUTH.json`, `scripts/ci/check-model-program-truth.mjs` |
| Brain/mastery write authority (owner inboxes, client-mastery refusal, ratchet baseline) | `services/brain-svc/src/brain_svc/services/inbox.py`, `services/mastery-svc/src/mastery_svc/services/observation_intake.py`, `services/learning-svc/src/services/mastery-observation-contract.ts`, `scripts/check-mastery-write-authority.mjs` |
| brain-svc generation behind the governed plane (no provider SDK; gates before egress; receipt on every artefact) | `services/brain-svc/src/brain_svc/services/ai_svc_client.py`, `services/llm_gateway.py` (thin adapter), `services/access_control.py` (grant/consent/readiness/minimize), `routes/analysis.py`, `routes/playground.py` |
| No hosted SDK / provider dependency re-enters application code (brain-svc included) | `scripts/check-no-hosted-sdk-imports.mjs` |
