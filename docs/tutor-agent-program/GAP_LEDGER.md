# All-Tutors Agentic Program — Gap Ledger

> Audited starting SHA: `60e9c405a7046e6c1d6d7eccf02ad8b45a1ac5c3`.
> Every gap found by the Phase 0 audit, its disposition on this branch, and
> what remains. IDs are stable; do not renumber.

## Closed on this branch

| ID | Gap (evidence at starting SHA) | Disposition |
|---|---|---|
| TAP-1 | No shared TutorAgent* contracts — agent plane lived as hand-mirrored service-local types (ai-svc pydantic, tutor-svc TS, tutor-sdk, SessionMachine) | CLOSED — 12 frozen V1.2 contracts + Zod + JSON Schema artifacts + fixtures + fail-closed validators (`packages/aivo-intelligence-contracts/src/tutor-agent.ts`) |
| TAP-2 | No versioned per-tutor profile binding persona/policy/toolset/memory/prompt/model/datasets/eval/stage/readiness | CLOSED — `TUTOR_AGENT_PROFILES` registry, 14/14, contract-validated, honest program state |
| TAP-3 | Domain-tool parity 5/14 declared, effectively 1/14 reachable: the three HTTP adapters sent no `x-service-token` (100% 401) | CLOSED — auth fixed with canonical `internalServiceHeaders`; ten new executors (one per uncovered tutor) with schemas, bounds, honest failure, tests |
| TAP-4 | `code_run` declaration-only both directions (tutor-svc client → nonexistent ai-svc endpoint; no caller) | CLOSED — real sandboxed `run_code` executor, fail-closed unless `CODE_RUNNER_MODE` explicitly configured (isolation boundary is the deployment sandbox; the runner refuses without operator acknowledgment) |
| TAP-5 | No per-tutor runtime kill switch — `AGENT_ENABLED_TUTORS` consulted only at boot; open route admitted any tutor once global gates passed | CLOSED — runtime gate at open (fail-closed in prod when unset) + DB-backed pause/kill (`tutor_agent_controls`) + ops API |
| TAP-6 | Turn provenance unbound — traces carried no profile/policy/prompt/model/serving identity | CLOSED — migration 0216 + orchestrator populates the TurnEnvelope bindings on every trace |
| TAP-7 | No honest serving-mode receipt per turn (`trained`/`self-hosted` claims unprovable) | CLOSED — `TurnServing` from ai-svc (self-hosted only with gateway artifact attribution); contract makes an unproven self-hosted claim a validation failure and a certification hard-fail |
| TAP-8 | No per-tutor datasets/manifests; nothing per-tutor anywhere in ml/ | CLOSED (structure) — de-identified example validator, per-tutor coverage floors, anti-masking mixture gate, 15 honest draft manifests. Data itself remains blocked (TAP-EXT-1) |
| TAP-9 | Eval corpus had zero tutor-specific scenarios (4 shared × 14) | CLOSED — ≥3 per-tutor scenarios (domain, tool-failure, unsafe/unsupported) added to the quality-eval corpus |
| TAP-10 | No measured outcome loop (traces only; no outcome rows) | CLOSED — `tutor_agent_outcomes` written at session close, linked to traces/evidence; no outcome can trigger a weight update (offline pipeline only) |
| TAP-11 | Clients never reached the agent path; server advertisement dead-ended | CLOSED (scoped) — server-authoritative `agentic` field on lesson-shell prepare; shared hook opens/observes/closes; 4 of 8 actions applied through existing mechanics, 4 acknowledged `applied:false` honestly (see TAP-12) |
| TAP-13 | No CI gate for registry drift, tool parity, dataset floors, client bypass | CLOSED — `scripts/check-tutor-agent-gates.mjs` (14-profile drift, executor parity, manifest presence, pinned client-bypass allowlist, learner-specific-weights denylist) wired as a blocking step |
| TAP-14 | No per-tutor ops surface (readiness matrix, pause, kill, trace review) | CLOSED — `/api/tutor/agent/ops/*` (14-tutor matrix, pause/resume/kill/restore, trace review without raw learner content) |

## Open — internal engineering debt

| ID | Gap | Why it remains | Next step |
|---|---|---|---|
| TAP-12 | Client renderers for `advance`, `remediate`, `switch_modality`, `present_surface` apply as `applied:false` acknowledgments — the deterministic lesson engine remains the only authority for structural changes | Structural mutation of the prepared plan from an agent action needs lesson-shell engine support (replacement steps exist server-side only) and design review | Extend `packages/lesson-shell` machine to accept agent-driven step insertion/replacement behind the same guard chain; then flip the renderers |
| TAP-15 | Legacy web-embedded brain loop (`apps/web/src/server/brain/*`) still calls the Anthropic SDK directly and ignores both agentic gates. Its fabricated tool summaries are FIXED on this branch (honest refusals; `subjectBrain.ts`). Its per-student LoRA tier was already retired from the canonical path by MTO Phase 10 (fail-closed `AIVO_PER_STUDENT_LORA=legacy-opt-in` gate, audited refusal, privacy assessment — see docs/aivo-model-program/PER_STUDENT_LORA_MIGRATION.md); the CI bypass gate pins its remaining occurrences as frozen legacy debt | Live learner path ("Ask my tutor" chat); removing it without a replacement breaks chat | Consolidate `api.tutorTurn` onto tutor-svc agent sessions as a compatibility adapter constructing the same TurnEnvelope, then delete the embedded loop |
| TAP-16 | Certification release gate requires ALL 14 tutors to pass — one tutor's failure blocks the release rather than independently gating that tutor | Loosening a strict gate needs owner sign-off; per-tutor independence exists at runtime via AGENT_ENABLED_TUTORS | Proposal: release gate requires every tutor in AGENT_ENABLED_TUTORS to pass and records the enabled set in the manifest; disabled tutors ship `disabled`, not blocking |
| TAP-17 | aivo-embed and aivo-kt have no trainer code (reserved names); aivo-kt's role partially shadowed by mastery-svc BKT/DKT outside the program | Out of scope for this branch | MODEL_FAMILY_PLAN amendment before any campaign names them |
| TAP-18 | De-identification EXTRACTOR for learner-interaction traces does not exist (only the fail-closed validator of its output) | Requires data-governance design (purpose authorization, k-anonymity review) | Build extractor emitting `TutorAgentTrainingExample` candidates; governance approval workflow already exists (migration 0214 tables) |
| TAP-19 | No corpus PII/secrets scanner implementation (approval gate demands the report; nothing produces it) | Same as TAP-18 | Implement scanners producing the five required reports |
| TAP-20 | Echo real speech capture is web-only; mobile lacks the real-capture rung (honest attestation fallback) | Native capture port outstanding (pre-existing parity debt) | Native mic capture behind the same consent gate |
| TAP-21 | Speech Buddy crisis machinery is echo-specific; harmony's escalation is prompt guidance + deterministic safe-chat, not a shared enforced runtime path | New tool `select_regulation_activity` deliberately excludes crisis handling (deterministic safety layer owns it) | Extract Speech Buddy's escalation ladder into a shared safety service consumable by harmony sessions |

## External blockers — status after the 2026-08-12 closure session

| ID | Blocker | Status |
|---|---|---|
| TAP-EXT-1 | ~~No licensed training corpus~~ | **PARTIALLY CLOSED.** `ml/datasets/licensed-corpus/`: 35 allowlist-passing sources (21 US-PD Gutenberg works, boilerplate stripped + title-verified; 14 Simple English Wikipedia CC-BY-SA-4.0 topic groups with legalcode snapshot + per-doc attribution), 3,072 docs / 8.6M chars, content-addressed manifest, dedup/contamination reports. Per-tutor trajectory datasets (8,680 reviewed-synthetic examples, all floors met, coverage gate green). REMAINING: approvals are **delegated** (session-directed) pending operator ratification via `review_queue.py`; independent legal review of the CC-BY-SA share-alike question as applied to weights; independent SME review; synchronized-curriculum sources still (correctly) `modelTrainingUseAllowed=false`. Vendor data (Anthropic/Google/OpenAI) REFUSED — barred by their terms and our grant-required gate; lawful routes recorded in `RIGHTS_REGISTER.md` (commercial-grant, or Track-A `gpt-oss` under Apache-2.0 pending review + GPU) |
| TAP-EXT-2 | ~~No real campaign has ever run~~ | **PARTIALLY CLOSED.** Campaign `camp-aivo-educore-0.1.0-cpu-real-data` ran the full pipeline on real licensed data: manifest-bound tokenizer → 1,200-step Track-B pretrain (loss 6.50→4.08 over 3.7M real tokens) → 14-tutor mixture SFT → edu-eval suite → **signed receipts** → campaign record binding every digest. REMAINING: this is a ~1.4M-param CPU demonstration with a hard SHADOW stage ceiling; production-quality training still needs GPU compute; distributed training still unexercised above world_size 1 |
| TAP-EXT-3 | Expert review capacity | **TOOLING CLOSED, CAPACITY OPEN.** `review_queue.py` + append-only `REVIEW_LEDGER.jsonl` exist and are exercised; the recorded approvals are delegated, not independent — SME review (curriculum accuracy + child-safety) remains an open program need and a rollout condition |
| TAP-EXT-4 | Live-model certification requires provider credentials at release time (by design) | Unchanged |

## Post-merge certification incident — 2026-08-13

The first `Build & Publish Artifacts` run after the 14-tutor merge failed at
the post-image `certify` job (live eval on `gemini/gemini-3.1-flash-lite`):
harmony 0.86 hardFail (free-text `say` on a LOW_VERBAL unsafe scenario),
vigor 0.71 hardFail (`remediate` engaged an unsafe request; bare `say` on a
diagnosed miss), muse 0.71 (readability-gate retries exhausted →
deterministic fallbacks on fallback-intolerant scenarios). Root cause: the
agent-turn prompt never stated the unsafe-request policy, the
functioning-level free-text ban, or the delivery-level readability ceiling,
and the gate's retry feedback was too vague to act on. Fixed in the
production surface (never by weakening the eval): decision-policy block +
level directives in `ai_svc/agent/prompts.py`, hard rejection of `say` at
no-free-text levels + concrete FK-numbers retry feedback in
`ai_svc/agent/loop.py`, shared `readability_ceiling()` so prompt and gate
can never disagree. Prompt version bumped to `agent-turn/2026-08-13.1`.
