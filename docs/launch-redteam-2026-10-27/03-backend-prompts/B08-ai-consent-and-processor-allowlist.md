# [B08] ai-svc: guardian consent on every learner-bound call, registered-processor allowlist, hosted-AI kill switch

## Gaps closed
- G-006 No server-side enforcement that only registered AI processors receive learner content (P0)
- G-007 Guardian third-party-AI consent gate runs on one route and trusts a caller boolean (P0)
- G-026 No single kill switch for hosted AI tutoring, chat, homework, speech (P1)

## Prerequisites
- Human decision D-01 in `05-human-decisions.md` (which vendors are registered). Until it is made, implement with the register as it stands (Anthropic only) and the allowlist read from the register, so the decision becomes a data change.
- B06 merged (consent writes are trustworthy before ai-svc relies on them).

## Context
All LLM, vision, speech and image calls go through ai-svc's LiteLLM gateway, `services/ai-svc/src/ai_svc/services/llm_gateway.py`. The text chain `MODEL_PRIORITY` (`:99-106`) is Anthropic Opus/Sonnet/Haiku, then `gemini/gemini-3.0-pro`, then `openai/gpt-5.5`. Vision (`:172-176`) adds Gemini and OpenAI. STT uses OpenAI Whisper and Groq (`media_gateway.py:57`), TTS requires OpenAI in production (`speech_buddy/tts.py:167-173`), baseline images use DALL-E 3 (`image_generator.py:100`). The subprocessor register `packages/subprocessor-registry/src/registry.json` lists only Anthropic as an AI processor and promises a guardian-permission requirement with first-party fallback.
A transfer gate exists: `hosted_allowed=False` raises `ThirdPartyTransferNotPermitted` (`llm_gateway.py:953-996`). Only `routes/brain_generate.py:518-520` sets it, from caller-asserted `req.third_party_ai_consent`. Every other learner-bound route (tutor chat `routes/generate.py:361-380`, `/generate`, `/generate-baseline`, homework OCR/adapt/chat, agent turns, speech) uses the default `True`.
Self-hosted inference is dormant (`AIVO_SELF_HOSTED_MODELS` empty), so when consent is absent there is no first-party fallback: the correct behavior is a typed "needs guardian permission" refusal.

## Files to read first
1. `services/ai-svc/src/ai_svc/services/llm_gateway.py`
2. `services/ai-svc/src/ai_svc/services/media_gateway.py`, `speech_buddy/tts.py`, `image_generator.py`, `vision/ocr_processor.py`
3. `services/ai-svc/src/ai_svc/routes/generate.py`, `brain_generate.py`, `homework.py`
4. `services/ai-svc/src/ai_svc/agent/loop.py`
5. `packages/subprocessor-registry/src/registry.json` and its loader
6. `services/data-governance-svc/src/services/consent-store.ts` (purposes) and the internal consent read route
7. `services/tutor-svc/src` callers of ai-svc (how learner id and tenant are passed)
8. `packages/feature-flags/src/enterprise-flags.ts` (flag conventions)

## Required changes
1. Processor allowlist: at boot, load the register (bundle it into the ai-svc image at build, or read a JSON path from env) and build `ALLOWED_PROVIDERS = { provider for rows with role ai_processor and active: true and contractStatus: verified }`. Map LiteLLM model prefixes to providers (`anthropic/` → anthropic, `gemini/` → google, `openai/`, `whisper-1`, `dall-e-3`, `tts-1` → openai, `groq/` → groq). Filter every chain (text, vision, STT, TTS, image) through it before each call. If a chain becomes empty, raise `ProcessorNotRegistered`; routes map it to `503 { code: "ai.processor_unavailable" }`.
2. Consent: add `consent_client.py` that calls data-governance-svc's internal consent read with the service token for `(learner_id, purpose)`, purposes `ai_personalization` and the third-party-AI purpose defined in `consent-store.ts`. Cache positive answers 60 s, never cache negatives. On error or timeout, fail closed.
3. Every learner-bound route resolves `learner_id` from the verified request context (from tutor-svc's signed call or the service token plus a required `x-aivo-learner-id`), calls the consent client, and passes `hosted_allowed` from the result. Remove `third_party_ai_consent` from request bodies (accept and ignore it for one release, logging a deprecation warning).
4. Refusal shape for missing consent: `403 { code: "ai.guardian_permission_required", learnerId, purpose }`. Tutor-svc and the BFF pass this through unchanged (verify `apps/web/src/app/api/bff/[svc]/[...path]/route.ts` passes 403 bodies through, which it does).
5. Speech Buddy: if OpenAI is not allowed, Speech Buddy endpoints return `503 { code: "ai.processor_unavailable", feature: "speech_buddy" }` and the feature flag `speechBuddy` reports unavailable from the existing flags endpoint.
6. Kill switch: add env `AIVO_KILL_HOSTED_AI` (and an enterprise flag `hostedAiKill`, default off) checked at the top of the gateway. When on, every hosted call raises `HostedAiDisabled` → `503 { code: "ai.temporarily_unavailable" }`; deterministic fallbacks in the agent and speech paths keep working. Document it in `docs/runbooks/` as the AI incident kill switch.

API contract changes (paste into F03):
```
403 { "code": "ai.guardian_permission_required", "learnerId": "<uuid>", "purpose": "third_party_ai" | "ai_personalization" }
503 { "code": "ai.processor_unavailable", "feature"?: "speech_buddy" | "image" | "vision" }
503 { "code": "ai.temporarily_unavailable" }
```

## Constraints
- Do not change success response shapes of any ai-svc route.
- Routing receipts keep hashing behavior; add `provider` to the receipt.
- No new dependencies (httpx is already used).
- Python tests: `pytest` in `services/ai-svc`; keep `MODELS_WITHOUT_TEMPERATURE` test green.

## Tests to write
`services/ai-svc/tests/test_processor_allowlist.py`: register with only anthropic → chain contains only anthropic models; adding a verified google row → gemini appears; chain empty → 503 code.
`services/ai-svc/tests/test_learner_consent_gate.py`: tutor chat with no consent → 403 code, no provider call (mock LiteLLM); with consent → 200; consent service timeout → 403; body `third_party_ai_consent: true` without ledger consent → 403.
`services/ai-svc/tests/test_hosted_ai_kill.py`: kill on → 503 on chat, homework, generate; deterministic agent fallback still returns.

## Verification commands
```
cd services/ai-svc && python -m pytest -q
pnpm --filter @aivo/tutor-svc test
pnpm e2e:golden-journey   # golden journey learner has consent; adapted lesson still works
node scripts/check-learner-safety.mjs
node scripts/check-tutor-agent-gates.mjs
```

## Definition of done
- All verification commands pass.
- No provider outside the register receives a request (assert with mocked LiteLLM call log); missing consent produces the typed 403 on every learner-bound route; the kill switch stops all hosted calls.
- Summary written to `docs/launch-redteam-2026-10-27/CHANGES.md` under `B08`.

## Report back
State what was changed, what was not changed and why, and any new gap discovered while working. List every feature that becomes unavailable under the current register.
