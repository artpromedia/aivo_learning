# Tutor Model Provider

How tutor-facing AI calls reach a model: the provider abstraction, configuration, fail-loud rules, output validation, safety gates, and the deterministic floor.

> Date: 2026-07-05 · Branch: `claude/adaptive-agentic-lesson-runtime-76vtm9`
> Gateway: `services/ai-svc/src/ai_svc/services/llm_gateway.py` · embedded web: `apps/web/src/server/brain/llm.ts`
> Companions: [agentic-tutor-runtime](./agentic-tutor-runtime.md) · [agentic-tutor-tools](./agentic-tutor-tools.md)

## Two providers, one doctrine

| Runtime | Abstraction | Providers |
|---|---|---|
| ai-svc (services topology) | LiteLLM gateway with a model-priority cascade | `anthropic/claude-opus-5` → `claude-opus-4-8` → `claude-sonnet-4-6` → `claude-haiku-4-5` → `gemini/gemini-3.0-pro` → `openai/gpt-5.5` (vision has its own chain) |
| apps/web embedded brain (self-contained topology) | `GenerateInput → GenerateResult` contract (`llm.ts`) | Tier 1 per-student LoRA (`LORA_SERVING_URL`) → Tier 2 Anthropic (`ANTHROPIC_API_KEY`/`ANTHROPIC_MODEL`) → Tier 3 deterministic floor |

The prompt-spec's `TutorModelProvider` interface is decomposed across these seams: `generateLessonStep` ≡ the agent turn + `LESSON_SHELL` generation, `evaluateResponse` ≡ the agent evaluation tools + server scoring, `generateHint` ≡ `insert_scaffold`, `generateSummary` ≡ `compose_parent_summary`.

## Configuration & fail-loud

- Keys come from environment only (`ANTHROPIC_API_KEY`, `GEMINI_API_KEY`, `OPENAI_API_KEY` via the aivo-common-env secret). No keys in code, no keys in logs.
- **Production boots refuse to run keyless** — `assert_llm_keys_configured()` raises at import; `AIVO_ALLOW_KEYLESS_AI=1` is the explicit opt-out for demo topologies.
- **Mock providers are dev/test only** — `assert_no_mock_provider_in_production()` refuses a production boot with `AI_MOCK=1` (same opt-out), and the IEP-draft mock short-circuit re-checks at request time. There is no mock path for child-facing generation at all.
- Per-tenant daily budget caps pre-flight every call (`budget_caps`); `BudgetExceeded` → 429.
- Safety circuit breaker (`moderation_client.is_model_disabled`) skips models under moderation lockout.

## Readiness

`GET /health/llm` (also under `/api/ai`) reports per-provider key presence, the model priority list, circuit-breaker-disabled models, prompt versions, and the mock flag — `status: "degraded"` when keyless or fully disabled. Deliberately **no live LLM call** per scrape (a probe that spends tokens is a cost bug); k8s liveness stays on `/health`.

## Model + prompt identification

Every completion logs an `llm_completion` event with model, tokens, cost, and cache metrics. Prompt templates are versioned in `ai_svc/prompts/versions.py` (`content-generation/…`, `tutor-chat/…`, `tutor-personas/…`, `agent-turn/…`, `baseline/…`, `iep-draft/…`); versions flow into `AI_CONTENT_GENERATED` audit details, the `tutor_agent.turn` decision trace, and `/health/llm`. **Bump the family version whenever prompt text changes.**

## Output validation (nothing raw reaches a child)

| Path | Validation |
|---|---|
| Agent turn | Strict discriminated union (`extra="forbid"`), retry-with-feedback once, typed fallback; then the 4-gate quality gate on learner-visible text; then tutor-svc's SessionMachine transition guard |
| `LESSON_SHELL` generation | ai-svc quality gates → strict `lessonSchema` validation → cache status gate; ANY failure serves the authored template |
| `/tutor/chat` + `/homework/chat` | 4-gate quality gate (`safety`, `pii_leak`, `readability` vs delivery level, `compliance`); safety/PII failure **replaces** the reply with the deterministic safe line (`chat_safety.py`, 10 locales); soft failures get one corrective regeneration; responses carry `quality_gate_passed`/`gated` |
| RAI policy verdicts | tutor-svc **enforces** `allowed: false` — flagged replies are substituted before persist/return and audited (`raiBlocked`) |
| Homework input | Always-on in-process injection guard (`injection_guard.py`, mirror of responsible-ai-svc's pattern set) on the learner message and OCR'd problem text; flagged messages get a deterministic redirect with **no LLM call** |
| Baseline / IEP drafts | Pydantic schema validation + one repair retry (adult-facing, human sign-off) |

## Deterministic fallback (the floor)

Because this is a child learning product, **no AI failure degrades to a blank chat**:

1. Leveled-script generation fails → authored curriculum-aligned template serves unchanged (`fallback_lesson_used`).
2. Agent turn fails (gateway error, schema exhaustion, envelope, ladder) → typed `fallback` → deterministic tutor behavior; embedded web serves the localized canned floor (`canned.ts`, 10 languages, labeled `model: "deterministic"`, `grounded: true`).
3. No safe lesson composable at all → explicit `tutor_unavailable` setup state — never generic chat, never invented content.

## Sensitive-data minimization

Prompts carry the resolved presentation contract (access plan, delivery level, persona) — not raw diagnoses or IEP text. Learner responses are not logged by default; moderation events persist through the moderation client. Decision traces store rationales and digests, not transcripts.
