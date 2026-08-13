# All-Tutors Agentic Program — Implementation Plan

> Base: `60e9c405a7046e6c1d6d7eccf02ad8b45a1ac5c3` (origin/main).
> Branch: `claude/all-tutors-agentic-adaptive-engine`.
> Phases mirror the program charter. ✅ = landed on this branch,
> ◐ = landed scoped (debt recorded in GAP_LEDGER), ☐ = future work with
> its blocker named.

## Phase 1 — Freeze the contract ✅
Extend `@aivo/aivo-intelligence-contracts` (V1.1 → V1.2, additive): 12
TutorAgent* contracts (Profile, TurnEnvelope, Observation, ActionCandidate,
Decision, ToolCall, ToolResult, Outcome, Trajectory, TrainingExample,
Scorecard, Readiness), strict Zod schemas registered in CONTRACT_SCHEMAS,
JSON Schema artifacts, golden fixtures, issue-list validators. Fail-closed
invariants by shape: closed 8-action vocabulary; closed tool vocabulary;
self-hosted claims require artifact digests; training examples are
de-identified by shape; adapters are tutor-domain-scoped only; passed
scorecards cannot carry hard-fail codes.

## Phase 2 — Canonical runtime ◐
- ✅ Per-tutor gate at session open (profile validity + AGENT_ENABLED_TUTORS
  fail-closed in prod + DB pause/kill), layered after the untouched global
  gates (rollout flag + evidence gate).
- ✅ TurnEnvelope bindings persisted on every decision trace (migration 0216).
- ✅ Honest serving receipts end to end (gateway → ai-svc TurnServing →
  trace `serving_mode`).
- ◐ Legacy chat consolidation: the web-embedded loop is pinned by the CI
  bypass gate (no new occurrences) but still serves `api.tutorTurn`
  (GAP TAP-15). Consolidation onto the agent-session path as a
  compatibility adapter is the next runtime milestone.
- ✅ Action vocabulary unchanged (8 kinds), lockstep-tested across
  contracts / tutor-sdk / ai-svc.

## Phase 3 — Domain tool parity ✅
Ten new executors (`services/tutor-svc/src/agent/domain/*`), one per
previously-uncovered tutor, each: input/output schemas, bounded outputs,
deterministic backends, honest unavailable states, no fabricated success,
node:test coverage. Auth defect on the three existing HTTP adapters fixed.
All 14 toolsets now declare ≥1 executor-backed domain tool (profile
validator + CI gate enforce this permanently).

## Phase 4 — Model family binding ✅ (binding), ☐ (artifact)
Every profile binds `modelFamilyBinding: "aivo-educore"`; aivo-kt/aivo-policy
roles unchanged (kt never chooses actions; policy is shadow-first). No new
foundation models. The artifact itself is blocked externally (TAP-EXT-1/2).

## Phase 5 — Outcome loop ✅
`tutor_agent_outcomes` written at session close (kind, evidence channel,
evidence ids, completion, fallback, latency), linked to envelope-bound
traces. Prohibited reward proxies remain governed by the frozen
`EXCLUDED_REWARD_PROXIES`. No outcome can trigger a weight update; the only
path to training is: trace → outcome → de-identification (TAP-18) →
governance approval → immutable manifest → offline campaign.

## Phase 6 — Per-tutor datasets ✅ (structure), ☐ (data)
`ml/src/aivo_ml/corpus/tutor_agent.py`: Python twin of the example schema,
per-tutor coverage floors (identical floors by design — anti-masking),
`evaluate_tutor_coverage` gate (any tutor absent/below-floor/missing
tool-call/fallback/safety/supported slices fails the whole campaign; >50%
single-tutor share fails), balanced `mixture_weights` that refuse failing
coverage. 15 honest draft manifests (zero examples, provably unapprovable).

## Phase 7 — Train and package ☐
The educore pipeline (pretrain/SFT/DPO/distill/quantize + receipts) exists
and remains unexercised on real data. Blocked by TAP-EXT-1 (rights),
TAP-EXT-2 (compute), TAP-EXT-3 (review capacity). The campaign binding
already refuses: unapproved manifests, non-real data origins at traffic
stages, unsigned receipts.

## Phase 8 — Per-tutor evaluation ✅ (corpus), ☐ (AIVO-artifact scorecards)
Per-tutor scenarios (domain, tool-failure, unsafe/unsupported) added to the
agent quality eval; certification remains per-tutor with the
zero-unacceptable hard-fail rule. Scorecards against an AIVO artifact
require the artifact (TAP-EXT-2). TAP-16 tracks the all-pass release-gate
policy question.

## Phase 9 — Client wiring ◐
Server-authoritative `agentic` availability on lesson-shell prepare
(default unavailable; tutor-svc availability route combines global + per-
tutor gates). Shared hook (web + mobile via alias) opens the agent session,
sends typed observations from real shell state, applies say / offer_break /
insert_scaffold / end_early through existing mechanics, acknowledges the
four structural actions `applied:false` (TAP-12), closes on cleanup. No
client hardcodes availability; every agent call is best-effort and the
deterministic engine remains authoritative.

## Phase 10 — Ops ✅
`/api/tutor/agent/ops/readiness` (14-tutor matrix: profile/version bindings,
control state, gate decision, 7-day trace metrics incl. serving-mode
histogram, honest no-traffic zeros), pause/resume/kill/restore per tutor,
trace review without raw learner content. Global shutdown unchanged.

## Phase 11 — E2E ◐
All-tutor matrix test at the service layer (14× open → tool roundtrip →
action → envelope-bound trace → close; kill-switch/enabled-list/fail-closed
refusals). Full real-infrastructure E2E (Postgres/Redis/NATS/object storage
+ real service processes for all 14 journeys) remains to be wired into
`docker-compose.e2e.yml` topology — the certification workflow already
boots real images per release and covers the 14-tutor behavioural matrix.

## CI gates ✅
`scripts/check-tutor-agent-gates.mjs`: exactly-14 profile/registry drift,
executor parity, dataset-manifest presence, pinned client-bypass allowlist
(no new direct provider calls), learner-specific-weights denylist. Wired as
a blocking workflow step beside the existing certification gates.

## Sequencing for the remaining work
1. Delete the fabricated tool summaries + LoRA client (TAP-15, immediate).
2. Consolidate `api.tutorTurn` onto agent sessions (TAP-15).
3. Structural action renderers via lesson-shell engine (TAP-12).
4. De-identification extractor + PII/secrets scanners (TAP-18/19).
5. Rights acquisition + expert review program (TAP-EXT-1/3) — external.
6. First real educore campaign on the approved mixture (TAP-EXT-2).
7. Shadow → canary → production per the existing ladder, per tutor.
