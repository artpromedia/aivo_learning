---
status: current
owner: ai-platform
last_verified: 2026-11-27
---

# Tutor Model Provider

How tutor-facing AI calls reach a model: the owned serving gateway, the bounded single-model Anthropic fallback, fail-closed boot checks, output validation, safety gates, and the deterministic floor.

> Gateway: [`services/ai-svc/src/ai_svc/services/llm_gateway.py`](../services/ai-svc/src/ai_svc/services/llm_gateway.py) · Fallback policy: [`services/ai-svc/src/ai_svc/services/anthropic_fallback.py`](../services/ai-svc/src/ai_svc/services/anthropic_fallback.py) · Embedded web brain: [`apps/web/src/server/brain/llm.ts`](../apps/web/src/server/brain/llm.ts)

## Two runtimes, one doctrine

| Runtime | Abstraction | Serving path |
| --- | --- | --- |
| `ai-svc` (services topology) | Owned model gateway first (`model-serving-svc`), bounded single-model Anthropic fallback | Owned `model-serving-svc` (`aivo-tutor`, `aivo-reasoner`; currently `activeTrafficBindings: 0` in `MODEL_PROGRAM_TRUTH.json`) → bounded single-model Anthropic fallback (`anthropic/claude-sonnet-4-6` in production, `anthropic/claude-opus-5` in staging; **excludes lesson generation and high-impact IEP**) → deterministic floor |
| `apps/web` embedded brain | `GenerateInput → GenerateResult` (`apps/web/src/server/brain/llm.ts`) | Tier 1 governed `ai-svc` route (`AI_SVC_URL`) → Tier 2 deterministic localized floor (`canned.ts`, 10 locales). Per-student LoRA and direct multi-vendor LiteLLM cascades have been removed. |

## Configuration & fail-closed rules

- **No direct hosted SDKs outside `ai-svc`:** enforced by `pnpm audit:no-hosted-sdk-imports`. Services (`brain-svc`, `speech-eval-svc`, `apps/web`) route through `ai-svc` using `AI_SVC_URL` + internal auth rather than calling vendor SDKs directly.
- **Anthropic fallback fails closed:** `AIVO_ANTHROPIC_FALLBACK_TENANTS` denies every tenant when unset, excludes lesson generation and high-impact IEP tasks, requires per-learner active `third_party_ai` consent (`consents`), and is verified at boot by `assert_anthropic_fallback_boot_viable()` in `services/ai-svc/src/ai_svc/main.py` (see [`docs/aivo-model-program/ANTHROPIC_FALLBACK_RETIREMENT.md`](./aivo-model-program/ANTHROPIC_FALLBACK_RETIREMENT.md)).
- **Mock providers are dev/test only:** `assert_no_mock_provider_in_production()` refuses production boot with `AI_MOCK=1`. There is no mock path for child-facing generation.
- **Kill switch & budgets:** `AIVO_AI_KILL_SWITCH` aborts all model calls immediately; per-tenant daily budget caps preflight every call (`BudgetExceeded` → 429).
- **Safety circuit breaker:** `moderation_client.is_model_disabled` skips models under moderation lockout.

## Production lesson delivery note

In production, `AIVO_LESSON_SCRIPT_MODE` is pinned to `"authored_only"` and `AIVO_FEATURE_GENERATED_LESSONS` is `"false"` (`infra/helm/aivo-service/values-production-learning-svc.yaml` and `infra/k8s/base/enterprise/feature-flags-configmap.yaml`). Learner lessons are served from authored or deterministically compiled templates rather than live LLM lesson generation.

## Readiness

`GET /health/llm` (also under `/api/ai`) reports owned-gateway configuration, fallback posture, circuit-breaker state, prompt versions, and mock flag without issuing a live LLM call per scrape. Kubernetes liveness remains on `/health`.

## Output validation (nothing raw reaches a child)

| Path | Validation |
| --- | --- |
| Agent turn | Strict discriminated union (`extra="forbid"`), one bounded retry-with-feedback, typed fallback, 4-gate quality gate on learner-visible text, and `tutor-svc` `SessionMachine` transition guard |
| `LESSON_SHELL` scripts | When LLM generation is enabled in non-prod/certified environments: quality gates → strict `lessonSchema` validation → cache status gate; any failure falls back to the authored template (`fallback_lesson_used`) |
| `/tutor/chat` + `/homework/chat` | 4-gate quality gate (`safety`, `pii_leak`, `readability`, `compliance`); safety/PII failures substitute the deterministic safe line (`chat_safety.py`, 10 locales) |
| RAI policy verdicts | `tutor-svc` enforces `allowed: false` — flagged replies are substituted before persist/return and audited (`raiBlocked`) |
| Homework input | Always-on in-process injection guard (`injection_guard.py`); flagged messages get a deterministic redirect with no LLM call |
| Baseline / IEP drafts | Pydantic schema validation + one repair retry (adult-facing, human sign-off required) |

## Deterministic fallback (the floor)

No AI outage or missing consent degrades to a blank screen:

1. Lesson script generation disabled or unavailable → authored curriculum-aligned template serves (`authored_only` / `fallback_lesson_used`).
2. Agent turn unavailable or missing `third_party_ai` consent → typed `fallback` → `tutor-svc` deterministic rung progression (`kind: "deterministic"`) or embedded localized floor (`canned.ts`, 10 locales).
3. No safe lesson composable → explicit `tutor_unavailable` state — never ungrounded free-form chat.

## Sensitive-data minimization

Prompts carry the resolved presentation contract (access plan, delivery level, persona) — never raw clinical diagnoses or full IEP records. Decision traces store rationales and digests, not raw learner transcripts.
