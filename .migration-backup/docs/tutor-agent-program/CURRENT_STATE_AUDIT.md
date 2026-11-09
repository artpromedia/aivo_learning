# All-Tutors Agentic Program — Current State Audit

> Audited starting SHA: `60e9c405a7046e6c1d6d7eccf02ad8b45a1ac5c3` (origin/main, 2026-08-12)
> Branch: `claude/all-tutors-agentic-adaptive-engine`
> Method: evidence from executable code only. A capability flag, comment, or doc
> claim without a runtime implementation is recorded as `declared_only`.

## Prior-branch check (no duplication)

- `claude/aivo-adaptive-engine-final-closure` and
  `claude/aivo-model-training-operationalization` are **merged** into main
  (PR #33) — their contracts, migrations (0214/0215), and services are the
  base this branch builds on, not parallel work.
- `claude/adaptive-agentic-lesson-runtime-76vtm9` and
  `claude/adaptive-lesson-shell-tutors-3ufoab` share **no merge base** with
  current main (disconnected pre-rewrite lineage, last commits 2026-07-03/05).
  They are stale history, not active branches; nothing was duplicated from
  them.

## What is real at the starting SHA

### Tutor identity and definitions — `wired`
All 14 canonical tutors have executable `TutorDefinition`s
(`services/tutor-svc/src/modes/*.ts`) registered in the type-checked
`TUTOR_REGISTRY` (registry.ts:36-51; TypeScript enforces exhaustiveness).
Each carries persona, capabilities, PRE_K–12 grade bands (Compass adds
ADULT), functioning levels, a per-level `actionPolicy` from
`standardActionPolicy()` (free-text `say` excluded at LOW_VERBAL and below;
NON_VERBAL/PRE_SYMBOLIC get surfaces+regulation only), a `memoryPolicy`
(STANDARD_MEMORY for nova/sage only), a coverage matrix, and policy gates.
The SDK validator (`packages/tutor-sdk/src/validate.ts`) is executable
enforcement, exercised against the registry in CI.

### Agent runtime — `wired`, OFF at rest
`services/tutor-svc` owns a real agent loop (`agent/orchestrator.ts`):
session state in `tutor_sessions.agent_state`, a sticky degradation ladder,
per-level action policy, executable-subset tool offering, ai-svc model turn
(`/api/ai/tutor-agent/turn`, X-Internal-Auth), ≤3 tool roundtrips, and a
`SessionMachine` mirror with the last word on every proposed action. Every
turn persists a `tutor_decision_traces` row. Bounded write tools
(`file_evidence` with ±0.05 clamped supplemental mastery,
`propose_recommendation` → PENDING + human approval + cooldown) and
consent-gated, parent-visible/deletable episodic memory exist with
per-session caps. The surface is dual-gated off by default: rollout flag
`AIVO_FEATURE_TUTOR_AGENTIC_MODE` AND a sha-verified, build-bound, live-model
scorecard (`agent/eval-gate.ts`); no scorecard artifact ships in the repo.

### Model plane — `wired` for hosted; `declared_only` for self-hosted
ai-svc's agent turn engine is real (closed 8-action vocabulary, validation
retry, quality gates on learner-visible text, typed fallbacks, tier chains
decision/teach/plan). Routing is a hosted LiteLLM cascade (Anthropic-first)
with cost accounting, budgets, circuit breakers, and durable routing
receipts. A self-hosted-first router exists with rollout %, tenant cohorts,
and SLO canary halt — inert until operators name models
(`AIVO_SELF_HOSTED_MODELS`, default empty). model-serving-svc is a complete
governance skeleton (receipt-gated deployment registry, closed 16-state
campaign machine with TS/Python digest parity, egress denylist for hosted
providers, shadow-invoke, per-model kill switch) with **no trained model and
no deployment binding anywhere in the repo**.

### ML training program — `implemented`, never run on real data
`ml/` has a real Track-A/Track-B pipeline for aivo-educore
(pretrain/SFT/DPO/distill/quantize, export bundles, HTTP runtime), a
complete stdlib linear-ranker for aivo-policy (shadow-only), and **zero
trainer code** for aivo-embed / aivo-kt (reserved names). The corpus
manifest layer is content-addressed and fail-closed (license allowlist, no
assume-permissive path, signed receipts that refuse incomplete runs,
offline-only training enforcement). `ml/README.md` states honestly: *no
model has been trained*. **Zero dataset manifests existed; nothing was
per-tutor.** Every synchronized curriculum source ships
`modelTrainingUseAllowed=false` — there is no licensed training corpus.

### Certification — real, per-tutor in structure
`agent-certification.yml` boots the exact pushed images by digest, drives a
live-model behavioural suite over the production HTTP surface for all 14
tutors, seals a per-tutor scorecard (v2: per-tutor status/hardFail, 0.75
threshold, zero-unacceptable rule), uploads encrypted evidence, and both
deploy workflows hard-gate on it; both services re-verify at pod boot
(`AGENT_ENABLED_TUTORS` per-tutor boundary at boot). Limitation at the
starting SHA: the eval corpus was **4 shared scenarios × 14 tutors — no
tutor-specific scenarios**, and `AGENT_ENABLED_TUTORS` was never consulted
at runtime (open route), only at boot.

### Domain tools — 5 of 14 tutors, with a fleet-wide auth defect
Real executors existed for: nova `read_math_work` (math-recognizer-svc),
spark `evaluate_science_answer` (science-solver-svc), echo/lingua
`score_pronunciation` (speech-eval-svc), compass `break_down_task`
(in-process EF). **Defect:** the three HTTP adapters sent no
`x-service-token` while every backing route requires one — every call would
401 at runtime (`agent/tools.ts` vs `require-service-token.ts`), masked only
because the agentic surface is gated off. Nine tutors (sage, chrono, pixel,
harmony, atlas, cadence, vigor, forge, muse) had **no domain tool**; pixel's
`code_run` capability pointed at an ai-svc endpoint that does not exist
(declaration-only both directions), as did cadence's `audio-out` and muse's
`image-out` clients.

### Clients — the canonical agent path was UNREACHABLE
Web and mobile share one canonical lesson runtime (Adaptive Lesson Shell +
`useLessonSession` hook; mobile imports the web hook). But **no client code
calls the tutor-svc plan route, reads the server's agentic advertisement, or
opens an agent session** — the advertisement dead-ends. The only AI path
clients use is `api.tutorTurn` → an **embedded orchestrator inside apps/web**
that calls the Anthropic SDK directly (bypassing ai-svc and both agentic
gates), plus an OpenAI-compatible per-student LoRA endpoint
(`LORA_SERVING_URL`, `apps/web/src/server/brain/llm.ts`). Clients discard
the typed action and render only the utterance; none of the 8 actions has an
action-keyed renderer. The embedded loop's "domain tools" run on empty
inputs and one (task breakdown) returns a **fabricated success summary**
(`apps/web/src/server/brain/subjectBrain.ts:62-64`).

### Deterministic authority — solid
mastery-svc (idempotent BKT, catalogue-enforced; DKT gated off, no
checkpoint), brain-svc approval contract with enforced teach gate,
recommendation-svc human-only accept/amend/decline with tutor-proposable
policy + dedupe + cooldown, SessionMachine structural guard, learning-svc
settlement receipts. Agent writes are clamped and receipted.

### Marketing claims — mostly honest
No user-facing "AIVO-powered"/"agentic"/self-hosted claims; admin surfaces
render the truthful hosted-fallback state. Strongest risk: the about-page
principle "every feature is powered by [AI]" overstates the default
configuration (deterministic engine is the live path).

## Verdict at the starting SHA

Structurally strong, honestly gated, and materially incomplete against the
mission: no shared TutorAgent contracts, no per-tutor profiles, 5/14 domain
tools (effectively 1/14 reachable due to the auth defect), no per-tutor
runtime kill switch, no per-tutor datasets, no trained AIVO model, no client
on the canonical agent path, and one governance-parity violation (the
web-embedded loop bypassing both agentic gates with direct provider calls
and per-student LoRA).
