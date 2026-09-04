# CC-07 follow-up — verification

Closes five FAIL rows of `docs/aivo-model-program/REDTEAM_GAP_LEDGER.json`
(ledger itself untouched — see "Ledger actions" for what the orchestrator writes).

- Base SHA (audited `origin/main` head): `1118c73a3d206b7e4e6f977187fa5679efc1ab5e`
- Working-tree HEAD when the mission started: `407f9fb03ede51755869d060054b3fe0657d9c06`
- Branch: `claude/implement-prompts-2uba3c`
- Program UTC start: `2026-09-01T19:55:22Z` · this mission's edits: `2026-09-02T04:0xZ` → `2026-09-02T04:21Z`
- Environment: no GPU / no hosted-provider credentials / no cluster; every provider call in these
  tests is stubbed at the SDK boundary (`litellm.atranscription` / `aspeech` / `acompletion`,
  `image_generator._call_image_api`) or replaced by an injected fetch (speech-eval-svc).
  Nothing here is a real-environment measurement and nothing below is reported as one.
- Not run: `npx vitest run` — neither `services/tutor-svc` nor `services/speech-eval-svc` has vitest
  installed; both packages' `test` script is `tsx --test tests/*.test.ts`, which is what was run.

## Status per gap

| gapId | status | one-line reason |
|---|---|---|
| NEW-AI-SVC-CALLS-WITHOUT-TENANT-BUDGET | **PASS** | every `generate_completion`/`generate_chat_completion` call site in `services/ai-svc/src` names `tenant_id=` (AST-scanned, no allowlist); the five ledger sites refuse (typed envelope) or, for the term parser, run the local deterministic parser and say so when no tenant is available; gateway strict switch added (default off — see HOLD-1). |
| NEW-AI-SVC-STREAM-PATH-UNRECEIPTED | **PASS** | the `stream=True` raw-provider-stream branch is deleted; `stream` is no longer a parameter (TypeError), no gateway call passes `stream` (AST pin); no caller existed. |
| NEW-AI-SVC-MEDIA-PATHS-UNGOVERNED | **PASS** | `services/media_gateway.py` governs transcribe / speech-buddy STT / TTS: tenant required before egress, ledger `check` before and `record` after, routing receipt via the one writer (`emit_routing_receipt`) with modality/provider/model/tenant/byte counts — never payload; image generation now emits the same receipt (its ledger charge already existed). CC-10 media authorization tests unchanged and green. |
| NEW-SPEECH-EVAL-DIRECT-HOSTED-ASR | **PASS** (code) — deployment action required (HOLD-3) | OpenAI Whisper / Azure Speech providers deleted; the only live provider is `AiSvcTranscribeProvider` → ai-svc `POST /api/ai/transcribe` over `X-Internal-Auth` + `X-Internal-Service` + `X-Tenant-Id`; `openai`/`azure` selector values resolve to NullProvider (`direct_hosted_asr_removed_use_ai_svc`) and are refused by the boot contract; no vendor key/host remains in the module (source-pinned test). |
| NEW-TUTOR-AGENT-MODEL-WRITES-GRADEBOOK | **PASS** | `file_evidence` records the model's delta on the evidence row only (`proposedMasteryDelta`, `status: "proposed"`, still clamped ±0.05); `applySupplementalMastery` removed from `WriteToolDeps` and from `agentSession.ts` (the `UPDATE gradebook_entries` is gone); test with the real Drizzle deps + recording db proves a proposed delta never touches the gradebook. Column note in HOLD-4. |

## What changed (by gap)

### 1. NEW-AI-SVC-CALLS-WITHOUT-TENANT-BUDGET
- `services/ai-svc/src/ai_svc/services/budget_caps.py` — `TenantBudgetRequired` (typed), `require_tenant_budget(tenant_id, *, purpose)`, `tenant_budget_required_envelope(exc, code=…)` (closed contract vocabulary: `validation-failed` 400 for a service caller that omitted the tenant, `tenant-scope-violation` 403 for a verified principal without tenant scope; `details.reason = "tenant-budget-required"`). There is NO system/service budget concept in the ledger (spend is only ever tenant-attributed), so the gateway refuses instead of inventing one.
- `services/ai-svc/src/ai_svc/services/llm_gateway.py` — `_preflight_tenant_budget` on both entry points; `AIVO_LLM_REQUIRE_TENANT_BUDGET=1` makes the gateway itself refuse an empty tenant (default off — HOLD-1).
- Call sites plumbed: `routes/curriculum.py` (body `tenant_id`, refuses 400 without it, passes it into `process_ocr` and the parse call), `routes/baseline_presentation.py` (body `tenantId`, refuses 400 without it; typed error contract in the module docstring; also passes `prompt_version`), `services/term_syllabus_parser.py` + `routes/term_syllabus.py` (body `tenant_id`; the LLM path is taken only with a tenant, otherwise the deterministic parser runs and the response carries `parser: "heuristic"`, `llm_skipped_reason: "tenant-budget-required"`), `vision/homework_adapter.py` (explicit `tenant_id` or `brain_context.tenant_id`, typed refusal before the fallback-wrapping try), `vision/ocr_processor.py` (tenant required for the image / image-only-PDF vision paths; pasted text and text-bearing PDFs need none), `routes/homework.py` (`tenant_id` on OCR/adapt bodies, refusal → 400 envelope, budget 429; `/chat` now passes `brain_context.tenant_id`), `routes/generate.py` (optional `tenant_id` on the five request models that lacked it, passed through), `services/quality_gate.run_semantic_safety(…, tenant_id=)`.
- Callers in scope updated: `services/tutor-svc/src/routes/curriculum.ts` (sends the verified `authUser.tenantId` / learner tenant), `services/tutor-svc/src/routes/homework.ts` (resolves `learners.tenant_id` and sends it on OCR + adapt). Callers outside scope (family-svc parse-term, assessment-svc present-item) are listed under orchestrator actions.
- Regression pin: `services/ai-svc/tests/test_tenant_budget_call_sites.py` (AST scan of every call site incl. `**kwargs` forwarders, planted-defect check, stream removal, strict mode, envelope, route refusals).

### 2. NEW-AI-SVC-STREAM-PATH-UNRECEIPTED
- `llm_gateway.generate_chat_completion` no longer has a `stream` parameter; the `if stream: return litellm.acompletion(**chat_kwargs, stream=True), model` branch and the stream-only self-hosted skip are removed. Grep at base: the only `stream=True` user was `tests/test_default_first_routing.py::test_streaming_requests_skip_the_plane_honestly`, replaced by `test_streaming_requests_are_refused_not_shimmed`.

### 3. NEW-AI-SVC-MEDIA-PATHS-UNGOVERNED
- New `services/ai-svc/src/ai_svc/services/media_gateway.py` — `run_governed_media_call(modality, tenant_id, purpose, models, attempt, input_bytes, input_chars)`; order of operations: `require_tenant_budget` → `ledger.check` → provider attempt(s) → conservative cost (`ceil`, min 1 ¢; STT from provider-reported duration else a byte-based over-estimate at 2 KB/s; TTS per 1K chars; unknown models bill at the dearest known rate; env overrides `AIVO_STT_COST_CENTS_PER_MINUTE_<MODEL>`, `AIVO_TTS_COST_CENTS_PER_1K_CHARS_<MODEL>`, `AIVO_STT_ASSUMED_BYTES_PER_SECOND`) → `ledger.record` → `emit_routing_receipt` (route entries carry `modality`, `provider`, `input_bytes`, `input_chars`, `output_bytes`, per-attempt `outcome`/error class; `prompt_sha256` = hash of the versioned template label `media-receipt/v1:<modality>:<purpose>`; transcripts bound by SHA-256 only; binary outputs by size only) plus a structured `media_egress` log line with a tenant pseudonym. The module imports no hosted-provider SDK — the allowlisted modules keep the `litellm` call and hand it in as `attempt(model)` (keeps `check-no-hosted-sdk-imports` honest).
- `routes/transcribe.py` — `resolve_media_principal`: internal-service credential (`X-Internal-Auth` + `X-Internal-Service`, tenant from `X-Tenant-Id`, 400 without) first — a presented-but-wrong credential is a 401, never a fall-through — else bearer JWT (tenant from the verified `tenantId` claim, 403 `tenant-scope-violation` without). Budget 429 envelope; every attempt receipted.
- `speech_buddy/stt.py` (`WhisperSTT`), `speech_buddy/tts.py` (`LitellmTTS`) — `tenant_id` keyword on the adapter protocol (mocks accept and ignore it); hosted calls run through the gateway; `orchestrator_impl.py` passes `rec.session.tenant_id` at the STT call and all three TTS calls.
- `services/image_generator.py` — `emit_media_receipt` on every fresh generation (cache hits never egress and carry no receipt).
- Tests: `services/ai-svc/tests/test_media_gateway.py`, `tests/test_transcribe_auth.py` (tenant-bearing token, tenant-less refusal, internal-service path, wrong-credential 401).

### 4. NEW-SPEECH-EVAL-DIRECT-HOSTED-ASR
- `services/speech-eval-svc/src/services/asr-provider.ts` — rewritten: `AiSvcTranscribeProvider` (base64 JSON body to `${AI_SVC_URL}/api/ai/transcribe`, headers `x-internal-auth` / `x-internal-service: speech-eval-svc` / `x-tenant-id`; refuses with `tenant_required` before any call when the tenant is empty; every non-2xx / empty transcript / transport error → `unavailable`), `NullProvider` kept; `RETIRED_DIRECT_PROVIDERS` (`openai`, `openai-whisper`, `azure`, `azure-speech`) → NullProvider with reason `direct_hosted_asr_removed_use_ai_svc`. `AsrInput.tenantId` added.
- `src/routes/evaluate.ts` passes `auth.tenantId`; `src/routes/require-auth.ts` reads the canonical `x-tenant-id` on the service-token path; `src/boot-env.ts` requires `AI_SVC_URL` + `INTERNAL_AI_TOKEN` in production and rejects a retired `ASR_PROVIDER` value at boot; `README.md` documents the provider.
- Tests: `tests/asr-provider.test.ts` (selection, retired values not selectable, source pin for vendor hosts/keys, request shape, tenant refusal, failure mapping), `tests/boot-env.test.ts`.
- tutor-svc peer: `src/agent/tools.ts` `score_pronunciation` now sends `tenantId` in `internalServiceHeaders` (`x-tenant-id`); `src/agent/orchestrator.ts` passes `ctx.tenantId` into the domain-tool context.

### 5. NEW-TUTOR-AGENT-MODEL-WRITES-GRADEBOOK
- `services/tutor-svc/src/agent/write-tools.ts` — `EvidenceRowInput { proposedMasteryDelta, status: "proposed" }` (replaces `masteryDelta`), `WriteToolDeps` no longer has `applySupplementalMastery`, tool result `{ proposed_mastery_delta, status: "proposed", applied_mastery_delta: 0 }`, tool description says "proposal, never an applied change". Clamp ±0.05 kept as the proposal bound.
- `services/tutor-svc/src/routes/agentSession.ts` — `makeWriteToolDeps` keeps only `insertEvidence` (persists `proposedMasteryDelta` into the existing `tutor_session_evidence.mastery_delta` column, enforces `status === "proposed"`) and `proposeRecommendation`; the `gradebookEntries` import, `clamp01`, and the `UPDATE gradebook_entries` are removed. No human-approval path existed for this write (none to keep).
- Tests: `services/tutor-svc/tests/agent-write-tools.test.ts` — "a model-proposed delta NEVER changes gradebook mastery (real deps, recording db)" (one INSERT into `tutorSessionEvidence`, zero UPDATEs, gradebook row unchanged, no such dep on the surface) + source pin.

## Commands and results (exact)

### services/ai-svc
```
$ cd services/ai-svc && ruff check .
All checks passed!

$ ruff format --check src/ai_svc/services/media_gateway.py src/ai_svc/services/budget_caps.py src/ai_svc/services/llm_gateway.py src/ai_svc/routes/transcribe.py src/ai_svc/speech_buddy/stt.py src/ai_svc/speech_buddy/tts.py src/ai_svc/speech_buddy/orchestrator_impl.py src/ai_svc/services/image_generator.py src/ai_svc/routes/curriculum.py src/ai_svc/routes/baseline_presentation.py src/ai_svc/services/term_syllabus_parser.py src/ai_svc/routes/term_syllabus.py src/ai_svc/vision/homework_adapter.py src/ai_svc/vision/ocr_processor.py src/ai_svc/routes/homework.py src/ai_svc/routes/generate.py src/ai_svc/services/quality_gate.py tests/test_term_syllabus_parser.py tests/test_tenant_budget_call_sites.py tests/test_baseline_presentation.py tests/test_media_gateway.py tests/test_transcribe_auth.py tests/test_default_first_routing.py tests/test_homework_adapter_grade.py tests/baseline_presentation_eval/runner.py
25 files already formatted
  (note: 15 of the touched source files were NOT format-clean at HEAD; `ruff format` was applied to
   the touched files so the gate holds for them — whole-file reformat, no semantic change)

$ python -m mypy
Success: no issues found in 99 source files

$ python -m pytest -q
1117 passed, 15 skipped, 2 warnings in 15.55s
  (baseline before this mission, same command with the two eval dirs excluded: 1050 passed, 13 skipped)
  targeted: tests/test_tenant_budget_call_sites.py tests/test_media_gateway.py tests/test_transcribe_auth.py
            tests/test_baseline_presentation.py tests/test_default_first_routing.py
            tests/test_homework_adapter_grade.py tests/test_term_syllabus_parser.py
            tests/test_generate_homework_auth.py → 95+ passed, 0 failed (final run inside the full suite)
```

### services/tutor-svc
```
$ cd services/tutor-svc && npx tsc --noEmit -p tsconfig.json
(no output) exit 0

$ npx tsx --test tests/*.test.ts
# tests 668
# suites 156
# pass 663
# fail 0
# cancelled 0
# skipped 5
```

### services/speech-eval-svc
```
$ cd services/speech-eval-svc && npx tsc --noEmit -p tsconfig.json
(no output) exit 0

$ npx tsx --test tests/*.test.ts
# tests 13
# pass 13
# fail 0
```

### repository gates (repo root)
```
$ node scripts/check-no-hosted-sdk-imports.mjs
check-no-hosted-sdk-imports: scanned 4526 file(s) under apps, services, packages, ml (root: …)
PASS: total=0 p0=0 p1=0
$ node scripts/check-mastery-write-authority.mjs
[check-mastery-write-authority] PASS — only owning services mutate canonical Brain/mastery fields; no route accepts client mastery.
$ node scripts/check-agentic-release.mjs
PASS: total=0 P0=0 P1=0 P2=0 P3=0
$ node scripts/check-tutor-agent-gates.mjs
PASS: total=0 P0=0 P1=0 P2=0 P3=0
```

## Remaining HOLD items (none blocks the five rows' acceptance criteria; all are named honestly)

- **HOLD-1 (gateway strict mode default-off).** `AIVO_LLM_REQUIRE_TENANT_BUDGET` is implemented and tested but ships OFF: routes whose tenant is a caller-asserted body field (`routes/generate.py` `brain_context.tenant_id`, `req.tenant_id`) may still receive `None` from an un-updated caller at runtime, exactly as before this mission. Every call site now *names* the tenant (the ledger criterion) and the five remediated surfaces refuse at their boundary; flipping the switch on is the operator step once the remaining internal callers are audited to always send a tenant. Owner: CC-07 / application-security-engineer.
- **HOLD-2 (cross-service callers of the remediated routes).** `services/family-svc/src/lib/curriculum-parse.ts` (`callTermParser`) does not send `tenant_id` → ai-svc now answers with the deterministic parser (`parser: "heuristic"`, `llm_skipped_reason: "tenant-budget-required"`) instead of the LLM until family-svc sends it (`doc.tenantId` is in scope at the call site). `services/assessment-svc/src/services/baseline-item-presenter.ts` does not send `tenantId` → ai-svc answers 400 (typed) and assessment-svc's existing non-2xx fallback serves the bank item un-individualized until it sends `input.learner.tenantId` (in scope). Both are outside this mission's file scope; exact snippets are in the orchestrator actions.
- **HOLD-3 (speech-eval-svc deployment config).** `infra/helm/aivo-service/values-production.yaml:249` still sets `ASR_PROVIDER: "openai"`. With this change that value is refused at boot (`assertBootEnv`) and the provider resolves to Null, so production speech-eval-svc FAILS CLOSED until the chart sets `ASR_PROVIDER: "ai-svc"`, `AI_SVC_URL`, and syncs `INTERNAL_AI_TOKEN` to speech-eval-svc. Snippet in orchestrator actions. `OPENAI_API_KEY` / `AZURE_SPEECH_KEY` are no longer read by speech-eval-svc (no code reference to `AZURE_SPEECH_KEY`/`AZURE_SPEECH_REGION` remains anywhere under services/apps/packages).
- **HOLD-4 (evidence-ledger column naming).** `tutor_session_evidence` has no `status`/`proposed_mastery_delta` column and this mission holds no migration number; the proposal is persisted in the existing `mastery_delta` column (documented in `agentSession.ts`, `status` enforced in code as the only value). An optional follow-up migration renaming/adding the columns needs a number from the orchestrator (`packages/db` is out of scope here).
- **Learner JWTs without a `tenantId` claim** now get 403 `tenant-scope-violation` on `/api/ai/transcribe` (previously served unattributed). identity-svc mints `tenantId` for tenant users; a token without it cannot be charged and is refused by design.

## Rollback
Revert the files listed in `artifact-digests.json` (all additive code; no migrations, no data changes, no new dependencies). Env: `AIVO_LLM_REQUIRE_TENANT_BUDGET` is opt-in and can simply be left unset. Reverting speech-eval-svc restores the direct hosted providers — do not do that without also reverting the helm change in HOLD-3.

## Ledger actions (for the orchestrator — the ledger file was not edited)
- `NEW-AI-SVC-CALLS-WITHOUT-TENANT-BUDGET` → `PASS`; evidence: "CC-07 follow-up (2026-09-02): services/ai-svc/src/ai_svc/services/budget_caps.py (TenantBudgetRequired / require_tenant_budget / tenant_budget_required_envelope), llm_gateway.py:_preflight_tenant_budget + AIVO_LLM_REQUIRE_TENANT_BUDGET, routes/curriculum.py, routes/baseline_presentation.py, services/term_syllabus_parser.py + routes/term_syllabus.py, vision/homework_adapter.py, vision/ocr_processor.py, routes/homework.py, routes/generate.py plumb tenant_id; tutor-svc callers send it. Tests: tests/test_tenant_budget_call_sites.py (test_every_gateway_call_site_names_tenant_id, test_scanner_catches_a_planted_unbudgeted_call, test_strict_mode_refuses_an_empty_tenant_before_any_provider_call, route refusal tests), tests/test_baseline_presentation.py::TestAvailabilityAndAuth::test_missing_tenant_is_refused_before_any_llm_call. Residual: strict gateway switch default-off; family-svc/assessment-svc must send tenant (HOLD-2)."
- `NEW-AI-SVC-STREAM-PATH-UNRECEIPTED` → `PASS`; evidence: "CC-07 follow-up (2026-09-02): services/ai-svc/src/ai_svc/services/llm_gateway.py generate_chat_completion — stream parameter and raw-stream branch removed. Tests: tests/test_tenant_budget_call_sites.py (test_chat_completion_has_no_stream_parameter, test_gateway_source_has_no_streaming_provider_call, test_stream_keyword_is_a_type_error_and_never_reaches_the_provider), tests/test_default_first_routing.py::test_streaming_requests_are_refused_not_shimmed."
- `NEW-AI-SVC-MEDIA-PATHS-UNGOVERNED` → `PASS`; evidence: "CC-07 follow-up (2026-09-02): services/ai-svc/src/ai_svc/services/media_gateway.py (run_governed_media_call / emit_media_receipt), routes/transcribe.py (resolve_media_principal + governed call), speech_buddy/stt.py WhisperSTT, speech_buddy/tts.py LitellmTTS, speech_buddy/orchestrator_impl.py (session tenant), services/image_generator.py (receipt). Tests: tests/test_media_gateway.py (test_transcription_requires_a_tenant_before_any_egress, test_budget_is_checked_before_the_provider_is_called, test_served_transcription_charges_and_receipts_without_payload, test_fallback_chain_records_the_failed_attempt, test_whisper_stt_refuses_without_tenant_and_receipts_with_one, test_litellm_tts_refuses_without_tenant_and_receipts_with_one, test_orchestrator_hands_the_session_tenant_to_stt_and_tts, test_image_generation_emits_a_receipt_with_byte_counts_only), tests/test_transcribe_auth.py (test_transcribe_refuses_a_valid_token_without_a_tenant, test_transcribe_accepts_internal_service_with_tenant_header, test_transcribe_internal_service_without_tenant_is_refused, test_transcribe_wrong_internal_token_never_falls_through_to_bearer); tests/test_tenant_media_authorization.py unchanged and green."
- `NEW-SPEECH-EVAL-DIRECT-HOSTED-ASR` → `PASS` (or `HOLD` until HOLD-3's helm change lands — orchestrator's call); evidence: "CC-07 follow-up (2026-09-02): services/speech-eval-svc/src/services/asr-provider.ts (AiSvcTranscribeProvider; OpenAI/Azure providers deleted, selector values retired), src/routes/evaluate.ts, src/routes/require-auth.ts (x-tenant-id), src/boot-env.ts; tutor-svc src/agent/tools.ts sends x-tenant-id. Tests: tests/asr-provider.test.ts (the retired direct hosted providers are NOT selectable; the provider module holds no hosted-vendor key or host; ai-svc provider posts base64 audio … with the internal credential + tenant; ai-svc provider refuses without a tenant and never calls out; ai-svc refusals and failures surface as unavailable, never as scores), tests/boot-env.test.ts (forbids the retired direct hosted ASR providers in production). Deployment: infra/helm/aivo-service/values-production.yaml ASR_PROVIDER must become ai-svc (+ AI_SVC_URL, INTERNAL_AI_TOKEN)."
- `NEW-TUTOR-AGENT-MODEL-WRITES-GRADEBOOK` → `PASS`; evidence: "CC-07 follow-up (2026-09-02): services/tutor-svc/src/agent/write-tools.ts (file_evidence records proposedMasteryDelta/status=proposed only; applySupplementalMastery removed from WriteToolDeps), services/tutor-svc/src/routes/agentSession.ts (makeWriteToolDeps has no gradebook writer; UPDATE gradebook_entries removed). Tests: tests/agent-write-tools.test.ts (a model-proposed delta NEVER changes gradebook mastery (real deps, recording db); the tool's write path has no gradebook writer (source pin); writes the ledger row with the clamped delta as a PROPOSAL only). Gates: check-mastery-write-authority PASS, check-agentic-release PASS, check-tutor-agent-gates PASS. Residual: proposal persisted in the existing mastery_delta column (HOLD-4)."
