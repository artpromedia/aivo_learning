# [B08] ai-svc: self-hosted-only inference, AI-processing consent on every learner call, hosted-AI kill switch

Revised 2026-10-25: the owner confirmed AIVO serves only its own open-weight models through model-serving-svc. No learner content may go to Anthropic, Google, OpenAI, Groq or any other model vendor, and there is no hosted fallback.

## Gaps closed
- G-005 Production config and code still send learner content to hosted vendors (P0)
- G-006 Self-hosted plane failure silently falls back to hosted vendors (P0)
- G-007 AI-processing consent checked on one route from a caller boolean (P0)
- G-026 No single kill switch for AI tutoring, chat, homework, speech (P1)
- G-106 Release certification evaluates the agent against Anthropic (P1)

## Prerequisites
- B06 merged (consent writes are trustworthy before ai-svc relies on them).
- B13 merged (it also edits homework-svc OCR input; this prompt edits the engine registry).
- Decision D-23 governs whether AI is enabled at launch. This prompt does not depend on it: it makes "no certified self-hosted binding" produce an honest unavailable state instead of a vendor call.

## Context
All model calls go through ai-svc. Text: `services/ai-svc/src/ai_svc/services/llm_gateway.py` with LiteLLM and `MODEL_PRIORITY` (`:99-106`), all hosted; vision chain `:172-176`. Self-hosted routing: `services/self_hosted_route.py` tries the model-serving-svc gateway (`AIVO_MODEL_GATEWAY_URL`) for ids in `AIVO_SELF_HOSTED_MODELS`, and on any failure, canary halt, rollout below 100% or missing workload token falls back to the hosted cascade (module docstring `:20-60`; `llm_gateway.py:448-451`). Agent tiers: `agent/tiering.py` (`MODEL_TIERS`, Anthropic then Gemini; production does not override it, `infra/helm/aivo-service/values-production-ai-svc.yaml:52-70`). Speech Buddy: `speech_buddy/stt.py`, `tts.py` (OpenAI required in production, `:167-173`), `llm_judge.py`, `planner.py`. Media: `media_gateway.py:57` (OpenAI Whisper, Groq), `image_generator.py:100` and `routes/baseline_images.py` (DALL-E 3). Homework OCR engines: `services/homework-svc/src/services/ocr/engines/index.ts` registers AWS Textract and Google Vision when credentials exist, plus local Tesseract. responsible-ai-svc's model registry records `provider: "anthropic"` (`services/responsible-ai-svc/src/registry/store.ts:109,209`). Production values carry `OPENAI_API_BASE_URL` (`values-production.yaml:194`), Speech Buddy providers (`:243-244`) and ESO keys (`:384-387`); the ai-svc release's `ai-common-secrets` prerequisite names `ANTHROPIC_API_KEY` and `OPENAI_API_KEY` (`values-production-ai-svc.yaml:10-13`).
model-serving-svc already refuses vendor egress (`services/model-serving-svc/src/model_serving_svc/egress.py:35-39`) and enforces strict guardrails, so the self-hosted plane is the correct and only path. Registry state: `ml/model-registry/aivo-tutor.json` and `aivo-reasoner.json` have `approvedDeploymentEnvironments: []` and null safety and curriculum scorecards; `aivo-educore` is offline. Until a binding exists in the gateway, every AI call must end in a typed unavailable response.
Consent: `routes/brain_generate.py:518-520` is the only route that checks consent, from `req.third_party_ai_consent`. brain-svc requires `child_data_collection` and `ai_personalization` (`services/brain-svc/src/brain_svc/services/clone_job_worker.py:138-139`). The release workflow certifies the agent against `anthropic/claude-opus-5` (`.github/workflows/build-artifacts.yml:54,68,582,650`; `agent-certification.yml:58`).

## Files to read first
1. `services/ai-svc/src/ai_svc/services/llm_gateway.py`
2. `services/ai-svc/src/ai_svc/services/self_hosted_route.py`
3. `services/ai-svc/src/ai_svc/agent/tiering.py`, `agent/loop.py`
4. `services/ai-svc/src/ai_svc/services/media_gateway.py`, `image_generator.py`, `routes/baseline_images.py`, `vision/ocr_processor.py`
5. `services/ai-svc/src/ai_svc/speech_buddy/stt.py`, `tts.py`, `llm_judge.py`, `planner.py`, `safety.py`
6. `services/ai-svc/src/ai_svc/routes/generate.py`, `brain_generate.py`, `homework.py`; `main.py` (boot checks)
7. `services/model-serving-svc/src/model_serving_svc/` gateway API used by ai-svc (bindings, invoke, error shapes)
8. `services/homework-svc/src/services/ocr/engines/index.ts`
9. `services/responsible-ai-svc/src/registry/store.ts`
10. `infra/helm/aivo-service/values-production.yaml`, `values-production-ai-svc.yaml`, `values-staging*.yaml`, `docs/devops/kubernetes-secrets-template.yaml`
11. `.github/workflows/build-artifacts.yml`, `agent-certification.yml`, `ai_svc/certification/verify.py`
12. `services/data-governance-svc/src/services/consent-store.ts` and its internal consent read route

## Required changes
1. Inference mode. Add `AIVO_INFERENCE_MODE` with values `self_hosted_only` and `hybrid`. Default `self_hosted_only` everywhere; `hybrid` allowed only when `AIVO_ENV=local` (developer machines). In `self_hosted_only`:
   - `MODEL_PRIORITY`, the vision chain and agent `MODEL_TIERS` resolve only to `aivo-*` ids served through the gateway. LiteLLM is never called with a non-`aivo-*` id (assert in the single function that invokes LiteLLM; raise `HostedProviderForbidden` if violated).
   - Self-hosted failure, canary halt, rollout bucket outside the canary, missing workload token, or "no binding for this model" raise `SelfHostedUnavailable` instead of falling back. Routes map it to `503 { "code": "ai.temporarily_unavailable" }`. Keep the breaker, halt and counters; only the destination of the fallback changes.
   - Rollout below 100% means tenants outside the cohort get `ai.temporarily_unavailable`, not a vendor.
2. Boot guard. In production and staging, refuse to start if any of `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `GEMINI_API_KEY`, `GOOGLE_API_KEY`, `GROQ_API_KEY`, `OPENAI_API_BASE_URL` is set, or if `AIVO_INFERENCE_MODE != self_hosted_only`. Log the variable name only.
3. Speech Buddy. STT, TTS, LLM judge and planner have no self-hosted implementation for audio. In `self_hosted_only`: STT and TTS return `503 { "code": "ai.processor_unavailable", "feature": "speech_buddy" }`; the judge and planner, if they only need text, route through the gateway like other text calls (keep the existing fail-safe pause when the judge is unavailable). Remove the "OpenAI TTS required in production" boot assertion and replace it with: Speech Buddy feature flag reports unavailable when no self-hosted speech provider is configured.
4. Images. `image_generator.py` and `routes/baseline_images.py`: return `ai.processor_unavailable` with `feature: "image"`; baseline presentation must already tolerate missing images (verify; if not, fall back to the existing non-image presentation and report it).
5. Vision and OCR. ai-svc vision calls use the gateway only if a bound `aivo-*` model declares the `image` modality (the registry lists `["text","image","document"]` for aivo-tutor); otherwise `ai.processor_unavailable` with `feature: "vision"`. In `services/homework-svc/src/services/ocr/engines/index.ts`, register only the local Tesseract engine unless `HOMEWORK_OCR_ALLOW_CLOUD=1` (refused in production at boot). Do not delete the Textract or Google Vision files.
6. Consent. Add `consent_client.py` that calls data-governance-svc's internal consent read with the service token for `(learner_id, "ai_personalization")` (confirm the purpose and type names in `consent-store.ts`). Cache positives for 60 s; never cache negatives; on error or timeout, deny. Every learner-bound route resolves the learner id from verified context (calling service's signed request plus required `x-aivo-learner-id`), checks consent, and on denial returns `403 { "code": "ai.guardian_permission_required", "learnerId": "<uuid>", "purpose": "ai_personalization" }`. Remove `third_party_ai_consent` from request bodies (accept and ignore for one release, logging a deprecation warning). Update tutor-svc and every other ai-svc caller to send `x-aivo-learner-id` (`grep -rn "AI_SVC_URL" services apps`).
7. Kill switch. Add `AIVO_KILL_AI` (and enterprise flag `aiKill`, default off) checked at the top of the gateway and the speech and image entry points. When on, return `503 { "code": "ai.temporarily_unavailable" }` immediately; deterministic agent and speech fallbacks keep working. Document it in `docs/runbooks/ai-kill-switch.md`.
8. Config. Remove `ANTHROPIC_API_KEY`, `OPENAI_API_KEY` ESO entries and `OPENAI_API_BASE_URL` from `infra/helm/aivo-service/values-production.yaml` and the staging equivalents; set `SPEECH_BUDDY_STT_PROVIDER` and `SPEECH_BUDDY_TTS_PROVIDER` to `none`; set `AIVO_INFERENCE_MODE: self_hosted_only` for ai-svc in staging and production; update the `ai-common-secrets` prerequisite comment and `docs/devops/kubernetes-secrets-template.yaml`; remove the vendor keys from `docs/devops/environment-credential-matrix.json` production requirements. Keep `values-production-brain-svc.yaml` consistent (it lists the keys at `:46-47`).
9. responsible-ai-svc registry: change the recorded provider for any model used in production to the self-hosted model id and provenance "self-hosted via model-serving-svc"; do not invent scorecards.
10. Certification (G-106). Make the agent certification workflows read the model from `vars.AGENT_EVAL_MODEL` with no Anthropic default; when the value is not an `aivo-*` id, fail the release job with an explicit error ("agent certification must target the serving model"). Add the gateway URL input needed to call the self-hosted model from the runner (or document that certification must run from a runner with gateway network access, if it cannot reach it). Do not fabricate a scorecard; if certification cannot run until the gateway is reachable, the job fails closed and the report says so.

API contract changes (paste into F03):
```
403 { "code": "ai.guardian_permission_required", "learnerId": "<uuid>", "purpose": "ai_personalization" }
503 { "code": "ai.processor_unavailable", "feature": "speech_buddy" | "image" | "vision" }
503 { "code": "ai.temporarily_unavailable" }   (no certified binding, plane down, outside canary, or kill switch)
```
Service-to-service: every caller of ai-svc learner-bound routes sends `x-aivo-learner-id`.

## Constraints
- Do not change success response shapes of any ai-svc route.
- Do not weaken model-serving-svc guardrails or egress rules.
- Routing receipts keep hashing; add `provider: "self_hosted"` and the model id.
- No new dependencies.
- `pytest` in ai-svc must stay green; update tests that assumed hosted fallback to assert the new fail-closed behavior and list them in the report.

## Tests to write
`services/ai-svc/tests/test_self_hosted_only.py`: in `self_hosted_only`, a gateway timeout yields 503 `ai.temporarily_unavailable` and LiteLLM is never called with a hosted id (mock and assert the call log); canary halt → 503, not hosted; rollout bucket outside → 503; boot with `ANTHROPIC_API_KEY` set in production → refuses; agent tier resolves to `aivo-*` only.
`services/ai-svc/tests/test_speech_image_unavailable.py`: STT, TTS and image routes → 503 `ai.processor_unavailable` with the right `feature`.
`services/ai-svc/tests/test_learner_consent_gate.py`: tutor chat with no ledger consent → 403 and no gateway call; with consent → gateway called; consent service timeout → 403; body `third_party_ai_consent: true` without ledger consent → 403.
`services/ai-svc/tests/test_ai_kill.py`: kill on → 503 on chat, homework, generate; deterministic agent fallback still returns.
`services/homework-svc/src/__tests__/ocr-engines-local-only.test.ts`: AWS creds present, no allow flag → only Tesseract registered.
`scripts/ci/__tests__/agent-eval-model.test.mjs` (or the workflow's existing test location): non-`aivo-*` model fails the check.

## Verification commands
```
cd services/ai-svc && /home/user/venvs/ai-svc/bin/python -m pytest -q
pnpm --filter @aivo/tutor-svc test
pnpm --filter @aivo/homework-svc test
pnpm --filter @aivo/responsible-ai-svc test
pnpm ci:helm-validate
node scripts/check-learner-safety.mjs
node scripts/check-tutor-agent-gates.mjs
node scripts/check-no-hosted-sdk-imports.mjs
grep -rn "ANTHROPIC_API_KEY\|OPENAI_API_KEY" infra/helm   # expect no ESO or env entries for ai-svc
pnpm e2e:golden-journey   # deferred to integration; adapted lesson must still work with AI unavailable
```

## Definition of done
- All verification commands pass.
- With every vendor key unset and no gateway binding, every AI route returns a typed unavailable response, nothing calls a vendor, and lessons still run.
- Summary written to `docs/launch-redteam-2026-10-27/changes/B08.md`.

## Report back
State what was changed, what was not changed and why, and any new gap discovered while working. List every feature that is unavailable until a certified self-hosted binding exists, and every test you changed from "falls back to hosted" to "fails closed".
