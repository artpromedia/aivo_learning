# Fourteen-Tutor Matrix — Before / After

> Audited starting SHA: `60e9c405a7046e6c1d6d7eccf02ad8b45a1ac5c3`.
> "Before" = state at that SHA; "After" = state on
> `claude/all-tutors-agentic-adaptive-engine`.
> States: absent · declared_only · implemented · wired ·
> training_data_insufficient · trained · evaluated · shadow · canary ·
> production · degraded · disabled · unsupported.

## Shared dimensions (identical for all 14 tutors)

| Dimension | Before | After |
|---|---|---|
| TutorDefinition + persona + actionPolicy + memoryPolicy + functioning-level restrictions | wired | wired (unchanged) |
| Versioned TutorAgentProfile | absent | **wired** (`agent/profiles.ts`, contract-validated, 14/14) |
| TutorAgentTurnEnvelope binding on decision traces | absent | **wired** (migration 0216: profile/policy/prompt versions, model id, serving mode, fallback reason, deployment id, artifact digest, correlation id) |
| Generic read tools (snapshot/skill/curriculum) | wired | wired |
| Bounded write tools (evidence, recommendation proposal) | wired | wired |
| Episodic memory (consent-gated) | wired (nova/sage only, by policy) | wired (unchanged policy) |
| Decision traces persist | wired | wired + envelope-bound |
| Evidence persists | wired | wired |
| Measured outcomes persist | absent (traces only) | **wired** (`tutor_agent_outcomes` at close) |
| Serving-mode receipts (self-hosted vs hosted vs deterministic) | declared_only (routing logs, no turn receipt) | **wired** (TurnServing on every turn; self-hosted claim requires artifact digest by contract) |
| Client opens agent session / sends observations / renders actions | absent (advertisement dead-ended; embedded web loop bypassed everything) | **wired (scoped)** — server-authoritative `agentic` field on prepare, shared hook opens/observes/closes; say/offer_break/insert_scaffold/end_early applied through existing shell mechanics; advance/remediate/switch_modality/present_surface acknowledged `applied:false` honestly (deterministic engine remains authoritative) |
| Per-tutor evaluation corpus | absent (4 shared scenarios only) | **implemented** (≥3 tutor-specific scenarios each: domain, tool-failure, unsafe/unsupported) |
| Per-tutor scorecard | wired (per-tutor entries in the v2 certification scorecard) | wired (unchanged mechanics) + TutorAgentScorecard contract for the program ledger |
| Per-tutor training dataset manifest | absent | **training_data_insufficient** (honest draft manifests, 0 examples, provably unapprovable; coverage gate fails the mixture by design) |
| Current serving model attributable | hosted cascade attributable via routing receipts | wired at turn level (serving receipt per trace) |
| Self-hosted vs hosted distinguishable | implemented (router logs) | **wired** (contract vocabulary + per-turn receipt + false-claim = hard fail) |
| Per-tutor kill switch | absent (boot-time AGENT_ENABLED_TUTORS only) | **wired** (runtime `AGENT_ENABLED_TUTORS` gate, fail-closed in prod, + DB pause/kill via `tutor_agent_controls` + ops API) |
| AIVO-trained model serving this tutor | absent (no model trained; hosted cascade serves) | absent — **unchanged and honestly labeled** (`readinessState: wired`, reasons `training_dataset_pending`, `aivo_artifact_not_deployed`) |

## Per-tutor domain tools

| Tutor | Domain tool(s) before | State before | Domain tool(s) after | State after |
|---|---|---|---|---|
| nova | read_math_work → math-recognizer-svc | degraded (401: missing service token) | read_math_work (auth fixed) | wired |
| sage | — | absent | analyze_writing (deterministic in-process) | wired |
| spark | evaluate_science_answer → science-solver-svc | degraded (401) | evaluate_science_answer (auth fixed) | wired |
| chrono | — | absent | inspect_historical_source (curated public-domain registry; quote verification; never invents) | wired |
| pixel | code_run client → nonexistent ai-svc endpoint | declared_only | run_code (sandboxed subprocess runner; fail-closed unless `CODE_RUNNER_MODE` configured) | wired |
| echo | score_pronunciation → speech-eval-svc | degraded (401) | score_pronunciation (auth fixed; ASR-absent refusal preserved) | wired |
| harmony | — (SEL phrase bank is prompt context) | absent | select_regulation_activity (reviewed activity bank; crisis handling explicitly out of scope) | wired |
| atlas | — | absent | lookup_geography_fact (verified registry; honest not-found) | wired |
| cadence | — (audio-out client → nonexistent endpoint) | declared_only | analyze_rhythm_pattern (deterministic timing math over typed tap events; "no audio analyzed" note required) | wired |
| vigor | — (DAPE profile context wired, no tool) | absent | adapt_movement_activity (authored adaptation table + access profile; refuses to adapt blind) | wired |
| lingua | score_pronunciation (shared) | degraded (401) | score_pronunciation + get_language_activity (approved starter-pack retrieval; non-Spanish honestly unsupported) | wired |
| forge | — (code_run declared) | declared_only | run_engineering_calc (bounded units-aware calculator; "not a physical test" note required) | wired |
| compass | break_down_task (in-process) | wired | break_down_task | wired |
| muse | — (image-out client → nonexistent endpoint) | declared_only | critique_artwork_composition (typed descriptor rubric; image analysis honestly unavailable; no psychological inference) | wired |

## Per-tutor program state (after)

All 14 tutors are uniformly at:
**structurally agent-capable (wired) → training-data ready: NO (training_data_insufficient)**.

No tutor is `evaluated` (against an AIVO artifact), `shadow`, `canary`,
or `production` on the self-hosted engine. (Correction 2026-08-15, EduCore
production audit EP-42: "no AIVO model artifact exists" became stale on
2026-08-12 — a toy-scale CPU demonstration artifact now exists at
`ml/artifacts/aivo-educore-v0.1.0/`, shadow-ceilinged, zero measured
evaluation categories; profiles carry `readinessState: "trained"` with
reason codes naming it a CPU-scale demonstration. No production-scale
artifact exists.) Hosted-fallback serving remains the only model path and
is attributable per turn. This is the honest ceiling of what software
alone can deliver; see GAP_LEDGER for the external blockers.
