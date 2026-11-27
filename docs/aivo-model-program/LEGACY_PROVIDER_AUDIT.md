# Legacy Provider Path & Unused API Key Audit (WS3 Item 10)

## 1. Isolation of Dead `MODEL_PRIORITY` / `VISION_MODEL_PRIORITY` Paths

### Verified Code State (`services/ai-svc/src/ai_svc/services/llm_gateway.py`)
- All live completion entry points (`generate_completion`, `generate_completion_self_hosted`, `generate_chat_completion`, `_anthropic_fallback_completion`) are **completely isolated** from `MODEL_PRIORITY`, `VISION_MODEL_PRIORITY`, `_generate_completion_legacy`, and `_generate_chat_completion_legacy`.
- Live text inference routes exclusively to AIVO's owned plane (`model-serving-svc`), with an optional, strictly bounded single-model Anthropic fallback (`AIVO_ANTHROPIC_FALLBACK_MODEL`, explicit tenant allow-list, cutover exclusion, lesson-generation exclusion, mandatory learner consent).
- `MODEL_PRIORITY` and `VISION_MODEL_PRIORITY` remain exported ONLY with explicit `DEPRECATED / ISOLATED (WS3)` markers for backward compatibility with:
  - `services/ai-svc/src/ai_svc/routes/health.py` (readiness diagnostic surface)
  - `services/ai-svc/src/ai_svc/services/multimodal_capabilities.py` (capability discovery)
  - Existing unit tests (`test_llm_model_registry.py`, `test_multimodal_capabilities.py`, `test_default_first_routing.py`, `test_llm_gateway_plane_contract.py`, `test_term_syllabus_self_hosted.py`).
- Enforced by automated AST/static test in `services/ai-svc/tests/test_ws3_model_serving_path.py` confirming no live generation function references `MODEL_PRIORITY`, `VISION_MODEL_PRIORITY`, or `_*_legacy`.

---

## 2. Audit of `GEMINI_API_KEY` and `OPENAI_API_KEY` Across Code, Manifests & Tests

### `GEMINI_API_KEY`

| Location | Usage Category | Live Runtime Inference? | Action Taken |
|---|---|---|---|
| `services/ai-svc/src/ai_svc/routes/health.py:36` | Diagnostic boolean (`providersConfigured.gemini`) | No | Retained for readiness schema compatibility |
| `infra/vault/README.md:30` & `scripts/ops/vault-seed-paths.sh:471` | Optional Vault field documentation / seeder (`optional`) | No | Retained (documented optional; candidate for removal once agent-eval CI retires Gemini) |
| `infra/runpod/aivo_runpod/podsecurity.py:117` | **Security denylist** (forbids key on RunPod pods) | No (defensive) | **Keep permanently** |
| `scripts/ci/__tests__/release-dag-seams.test.mjs:137-141` & `scripts/ops/set-gemini-key.ps1` | CI agent-certification workflow contract tests & GitHub Actions secret helper | No (CI evals only) | **Retained** — CI test explicitly asserts `GEMINI_API_KEY` seam |
| `services/learning-svc/evals/cli.ts:79`, `e2e/**`, `services/ai-svc/tests/**`, `services/brain-svc/tests/**` | Negative assertions / self-hosted-only preflight checks (asserting key is unset) | No (defensive) | **Keep permanently** |
| `infra/helm/aivo-service/values-production.yaml:22` & `values-staging.yaml:26` | Legacy comment only (no ESO secretKey entry) | No | Documented for comment cleanup on final provider exit |

**Verdict for `GEMINI_API_KEY`:** Zero live production inference paths read `GEMINI_API_KEY`. It is NOT removed from Vault docs/CI yet because `release-dag-seams.test.mjs` and `scripts/ops/vault-seed-paths.sh` still reference it for CI agent-certification evals and optional seeding.

### `OPENAI_API_KEY`

| Location | Usage Category | Live Runtime Inference? | Action Taken |
|---|---|---|---|
| `services/ai-svc/src/ai_svc/speech_buddy/tts.py` (`LitellmTTS`) | Non-production opt-in TTS (`SPEECH_BUDDY_TTS_PROVIDER=openai`; **forbidden in production** at startup via `validate_tts_startup_config`) | Dev/non-prod only | Retained for dev fallback; blocked in prod |
| `services/ai-svc/src/ai_svc/routes/health.py:37` | Diagnostic boolean (`providersConfigured.openai`) | No | Retained for readiness schema compatibility |
| `infra/helm/aivo-service/values-production.yaml:421` & `values-staging.yaml:376` | ESO `externalSecrets` mapping from `aivo-<env>/ai#OPENAI_API_KEY` | Mounted (not used in prod text/speech/image) | **Not removed yet** — requires coordinated Vault/ESO + credential matrix (`docs/devops/environment-credential-matrix.json`) update after `aivo-tts`/`aivo-asr`/`aivo-image` bindings go live |
| `infra/helm/aivo-service/values-*-brain-svc.yaml:47` & `values-*-model-serving-svc.yaml:491,518` | Explicit secret exclusion lists | No (defensive) | **Keep permanently** |
| `infra/runpod/aivo_runpod/podsecurity.py:113` | **Security denylist** (forbids key on RunPod pods) | No (defensive) | **Keep permanently** |
| `services/ai-svc/tests/agent_quality_eval/test_agent_quality_eval.py:76` | Optional local eval test gate | No (test only) | Retained |

**Verdict for `OPENAI_API_KEY`:** Zero live production text-generation, tutoring, or lesson-generation paths read `OPENAI_API_KEY`, and production TTS forbids `openai` at startup (`TTSConfigurationError`). Because `OPENAI_API_KEY` is still referenced by `LitellmTTS` (non-prod), ESO manifests, `docs/devops/environment-credential-matrix.json`, and tests, it was **not** unilaterally deleted from Vault/ESO manifests; removal is gated on binding `aivo-tts` / `aivo-asr` / `aivo-image` via `media-worker` and updating the credential matrix in lockstep.

---

## 3. Clean Key-Removal Checklist (Post-Media-Worker Binding)

1. Confirm `aivo-asr`, `aivo-tts`, and `aivo-image` have verified bindings in `model-serving-svc` and `media-worker` is Ready in staging + production.
2. Confirm `AGENT_EVAL_PROVIDER` no longer uses `gemini` or `openai` in `.github/workflows/` and update `scripts/ci/__tests__/release-dag-seams.test.mjs`.
3. Remove `OPENAI_API_KEY` from `infra/helm/aivo-service/values-{staging,production}.yaml` ESO data lists and mark `OPENAI_API_KEY` / `GEMINI_API_KEY` retired in `docs/devops/environment-credential-matrix.json`, `infra/vault/README.md`, and `scripts/ops/vault-seed-paths.sh`.
4. Keep all defensive denylists (`podsecurity.py`, `learning-svc/evals/cli.ts`, `no-hosted-sdk-source-invariant.test.ts`, `e2e/` guards) permanently in place.
