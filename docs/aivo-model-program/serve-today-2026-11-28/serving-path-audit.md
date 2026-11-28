# H. Model serving, admission, routing and Anthropic backup (red team, AI/ML DevOps)

Audited: `origin/main` at `efa3aa0e14cc20452df04e1d2b6ebef8c3317481` (2026-11-28 11:33 -0600, "fix(media-worker): install CPU-only torch..."), read from a detached worktree. No repository file was changed on any branch.

Rule used throughout: a doc claim is not evidence of deployed behaviour. "Source says" means committed code or values. Nothing here was checked against a live cluster, Vault, RunPod or the Anthropic API.

## Headline findings

1. **`aivo-video` exists only as a target string in three candidate files.** `ml/model-stack-candidates/video/{wan,hunyuan,ltx}-video.json:11` set `"targetCanonicalModelId": "aivo-video"`. It is not in any model family list (TS, Python, SQL, CI), so the gateway answers 404 `unknown model id` for `/v1/aivo-video/invoke` (`services/model-serving-svc/src/model_serving_svc/routes/invoke.py:609-610`).
2. **The three video candidate records fail the repo's own validator, and no CI job runs it on them.** `validate_candidate_directory` globs only `*.json` at the top level (`ml/src/aivo_ml/acquisition/model_stack_intake.py:297`), so `video/` is skipped. When I ran it on `ml/model-stack-candidates/video`, it returned `valid: False` for all three: `invalid-role:'explainer_scene_clip_generator'` (the role is not in `CANDIDATE_ROLES`, lines 27-33), `artifact-unknown-hardwareProfileId:'runpod-l40s-48gb'` and the other video GPU ids, and `artifact-invalid-contextLimit:512` (the rule requires at least 4096, lines 154-156, which only makes sense for an LLM). The only test on these files is a field-shape check (`services/learning-svc/tests/ws7-explainer-worker-and-clips.test.ts:201-222`).
3. **The acquisition pipeline cannot take a diffusion repo as it stands.** `classify_runtime_file` returns `"unexpected"` for any path containing `/` (`ml/src/aivo_ml/acquisition/weights_validation.py:159`), and weight stems are limited to `model`/`consolidated` (`policy.py:198-207`). Diffusers video repos use subfolders (`transformer/`, `vae/`, `text_encoder/`). From upstream knowledge (not checked here), Wan2.1's native repo also ships `.pth` pickles. The only path that already allows subfolders is the media-worker bundle (`ml/runtime/media_worker.py:30-67`).
4. **The family lists have already drifted, which is the precedent for a new id.** `aivo-image` is in the TS list (`packages/aivo-intelligence-contracts/src/model-plane.ts:28`), the gateway twin (`services/model-serving-svc/src/model_serving_svc/contracts.py:58`) and CI (`scripts/ci/model-production-readiness.mjs:29`). It is missing from the PostgreSQL CHECK (latest re-assert `packages/db/drizzle/0367_model_binding_invariants_reassert_rerun.sql:45-48, 79-82`) and from the ML twin (`ml/src/aivo_ml/corpus/sft_corpus/example_contract.py:132-149`). A binding row for `aivo-image` would be refused by the database. `aivo-video` must be added to all of these at once, plus a new migration.
5. **Homework photos are sent to Anthropic for test-bridge tenants, against LJ-D4.** LJ-D4 says "Children's photos are never routed to a hosted model" (`docs/redteam-learner-journeys-2026-11-28/README.md:213`). `read_homework_image` calls `_try_test_bridge_ocr` when the gateway is unset, auth is blocked or the gateway is unreachable (`services/ai-svc/src/ai_svc/vision/aivo_ocr.py:270-283` and later), and that sends the image to Anthropic (`aivo_ocr.py:145-210`). A test asserts this: `ocr_body["served_by"] == "test_bridge"` (`services/ai-svc/tests/test_anthropic_test_bridge.py:503-519`). The capability endpoint says "unavailable" (`aivo_ocr.py:223-246`) while the upload path still uses the bridge. Staging turns the bridge on (`values-staging-ai-svc.yaml:57`).
6. **Moving the legacy fallback to `claude-opus-5-5` would break every fallback call.** `_thinking_config` returns `{"type": "disabled"}` for `anthropic/claude-opus-5-5` unless `AIVO_LLM_THINKING=adaptive` (`services/ai-svc/src/ai_svc/services/llm_gateway.py:207-231`; the set at 176-180 names opus-5-5). On Opus 5.5, `thinking: disabled` returns a 400 at every effort level. The failure is caught as `AnthropicFallbackUnavailable` (lines 1405-1410), so it would show up as silent degradation, not as a crash.
7. **Owned serving is not live anywhere in source.** Production kill-switches all three text pools (`values-production-model-serving-svc.yaml:124`). Signed ceilings cap `aivo-tutor` and `aivo-reasoner` at `shadow` with synthetic traffic only (`serving_ceiling.py:86-136`). RunPod pool images and digests are `<set-me:...>` (`infra/runpod/fleet.json`, 12 set-me values). k8s binding ids are `dep-aivo-tutor-PLACEHOLDER-shadow` (`infra/k8s/model-serving/dual-model-pools.yaml:199,214,323,338`). The truth file reads `servingPlaneStatus.status: BLOCKED_REAL_ENV` and `activeTrafficBindings: 0` (`docs/aivo-model-program/MODEL_PROGRAM_TRUTH.json:107,187-195`). "Deploy all learner-facing models today" is not reachable from the committed state without human-signed steps (section 6).
8. **All LJ wave work is on `origin/main`** (lead correction, confirmed). It was squash-integrated through `release/completeness` and merged by `0a11fdf8e`. The integration commits (`3342ec9fe`, `41cbb8658`, `1afdd3328`, `cdc1550de`, `161deb6e4`, `ebd653783`, `80768c849`) are ancestors of main. The old `wip/*` tips only look unmerged because they were squashed or cherry-picked. Every deploy-plan dependency below is described against main as it is. See section 7.

---

## 1. Model inventory

"Flags" lists the values that gate the model today. "Endpoint" is what the committed values route to. "Status" uses the repo's own words where they exist.

| Alias / slug | Role | Weights source, revision | License record | Status (source) | Serving endpoint / deployment id | Gating flags today |
|---|---|---|---|---|---|---|
| `aivo-tutor` (pool `default-tutoring`) | routine tutor, lesson script generation, leveling | `hf:Qwen/Qwen3.5-35B-A3B-FP8` rev `9d1823d2...` (`ml/model-registry/aivo-tutor.json:73-74`); bf16 parity ref rev `59d61f3c...` (:89-90) | apache-2.0, `reviewed: true`, legal rung signed 2026-09-13 (:51-58) | registry `readinessStatus: approved` (:120) but `approvedDeploymentEnvironments: []` (:114); role split `approved_for_adaptation`, `servingCeiling: internal_eval` (`owned-role-split.json:15-16`); signed ceiling max `shadow`, synthetic only (`serving_ceiling.py:88-113`) | prod `AIVO_MODEL_RUNTIME_AIVO_TUTOR_URL=http://aivo-runtime-balancer-tutor.aivo-prod...:9090` (`values-production-model-serving-svc.yaml:169`); k8s `deploymentId: "dep-aivo-tutor-PLACEHOLDER-shadow"`; RunPod `aivo-tutor-a/b` imageName and `AIVO_ARTIFACT_DIGEST` are `<set-me:...>` | prod kill switch on (:124); staging not kill-switched (`values-staging-model-serving-svc.yaml:90`); ai-svc `AIVO_DUAL_MODEL_ROLLOUT_STAGE: "internal_eval"` both envs |
| `aivo-reasoner` (pool `advanced-reasoning`) | deeper teaching, STEM, IEP adaptation | `hf:Qwen/Qwen3.8-27B` rev `1d4bf0f2...` (`aivo-reasoner.json:73-74`); FP8 variant `metadata_unverified` (:98) | apache-2.0 (:52) | ceiling `adaptation_only`, max `shadow` (`serving_ceiling.py:115-136`); "no serving-path evaluation has run for this pool" (`aivo-reasoner.json:130`) | prod/staging balancer-reasoner URL (prod :170, staging :137); RunPod image/digest set-me | kill-switched in prod and staging |
| `aivo-educore` | rollback target of both pools (`aivo-tutor.json:131`), first entry of the default lesson chain (`self_hosted_route.py:214-219`) | RunPod `aivo-general-a/b`: `Qwen/Qwen2.5-7B-Instruct` rev `a09a3545...`, digest `sha256:929b8f30...`, image `aivo-runtime-vllm:v0.8.5-aivo.1@sha256:a81c...`, NVIDIA L40S (`fleet.json` pods) | Apache-2.0 per fleet note | only a toy CPU artifact exists (`MODEL_PROGRAM_TRUTH.json:48`) | prod `AIVO_MODEL_RUNTIME_AIVO_EDUCORE_URL` balancer (:156) | kill-switched prod and staging; not in ai-svc `AIVO_SELF_HOSTED_MODELS` (`values-production-ai-svc.yaml:92`) |
| `omniedu-9b-routine-tutor` -> `aivo-tutor` | challenger | `hf:lhpku20010120/Omni-Edu-9B`, stack record `sourceRevision: null`; intent-only acquisition record rev `7fda599d...` (`ml/acquisition-candidates/omni-edu-9b.json`) | `unverified_pending_acquisition`; "Legal review must examine the frozen LICENSE..." | `challenger_pending_acquisition`, `servingCeiling: unacquired` (`owned-role-split.json:51-52`) | `infra/runpod/model-stack-2026-11/aivo-omniedu-9b-tutor-{a,b}.json` (A100 PCIe, US-KS-2/US-TX-3); `runpodPodsProvisioned: 0` (`trial-plan.json`) | trial plan `status: HOLD_PENDING_LIVE_GATES`, `enrollmentGateOpen: false` |
| `omniedu-27b-deeper-teaching` -> `aivo-reasoner` | challenger | `hf:lhpku20010120/Omni-Edu-27B`, `sourceRevision: null` | `unverified_pending_acquisition` | same as above | `aivo-omniedu-27b-reasoner-{a,b}.json` | same |
| `gemma-4-26b-a4b-optional` | eval-only visual latency comparison | `hf:google/gemma-4-26B-A4B-it`, rev null | `gemma-terms-of-use-pending-legal-review` | `eval_only`, validator forces it to stay eval-only (`model_stack_intake.py`, gemma block) | `aivo-gemma-4-26b-eval-only-a100.json` | not servable by rule |
| `aivo-math`, `aivo-code` | subject specialists (ADR 0023) | Qwen2.5-Math/Coder-7B via `runpod/worker-v1-vllm:stable` | not recorded | `provisioningLane: "retired-do-not-apply"` (`fleet.json` serverless) | none | none |
| `aivo-embed`, `aivo-kt`, `aivo-policy` | embeddings, knowledge tracing, policy ranker | trained in-repo (toy/fixture scale) | n/a | "HOLD at offline and shadow ... NO_GO at staging, canary and production" (`MODEL_PROGRAM_TRUTH.json:418`) | none | n/a |
| `aivo-rerank`, `aivo-safety`, `aivo-formative` | reserved names | none | none | reserved, "no build authorized" (`MODEL_FAMILY_PLAN.md:120-131`) | none | n/a |
| `aivo-vision` (OCR / photo homework) | homework photo reading | no registry record (`overlays/aivo-vision-ocr.disabled.yaml:7-12` says one is required) | none | reserved (`MODEL_FAMILY_PLAN.md:127`) | no runtime URL in any values file; overlay is commented out and "NOT referenced by any deploy workflow" (overlay :3-4) | not in `AIVO_SELF_HOSTED_MODELS` -> capability `model_not_served` (`aivo_ocr.py:237-240`) |
| `aivo-asr` | speech to text | offline bundle, faster-whisper (`media_worker.py:90-97`) | operator bundle, nothing committed | reserved (`MODEL_FAMILY_PLAN.md:128`) | media-worker staging only (`values-staging-media-worker.yaml`); no `AIVO_MODEL_RUNTIME_AIVO_ASR_URL` anywhere in `infra/` | not in `AIVO_SELF_HOSTED_MODELS`; staging values say do not add until bound (:8-18) |
| `aivo-tts` | narration, read-aloud | offline bundle, SpeechT5 + HiFiGan (`media_worker.py:99-111`) | voice-licensing review pending (`MODEL_FAMILY_PLAN.md:129`) | reserved | same as ASR; ai-svc route `POST /api/ai/v1/speech/synthesize` (`routes/speech_tts.py:23-50`) | `AIVO_OWNED_TTS_ENABLED: "true"` in staging learning-svc and render worker, but `aivo-tts` is not in staging `AIVO_SELF_HOSTED_MODELS` (`values-staging-ai-svc.yaml:84`), so the owned call is refused and narration falls back to local libflite |
| `aivo-image` | baseline/lesson images | offline bundle, `StableDiffusionPipeline` with a required safety checker (`media_worker.py:112-124, 230-269`) | not recorded | in TS/Py/CI family; **absent from SQL CHECK and ML twin** (finding 4); not even in the reserved table of `MODEL_FAMILY_PLAN.md` | no runtime URL | `BASELINE_IMAGE_MODEL` defaults to `aivo-image` (`services/ai-svc/src/ai_svc/services/image_generator.py:97`) |
| handwriting reader | turned-in ink (INK-04) | none | none | `AIVO_HANDWRITING_PROVIDER: "none"` both envs (`values-*-math-recognizer-svc.yaml:18`); provider refuses non-cluster URLs (`services/math-recognizer-svc/src/services/handwriting-provider.ts:14-17, 124-141`) | none | runbook `docs/runbooks/owned-handwriting-reader.md` |
| `wan-video` -> `aivo-video` | explainer scene clip generator | `hf:Wan-AI/Wan2.1-T2V-1.3B`, `sourceRevision: null`; artifacts 1.3B (L40S..H100) and Wan2.2 TI2V 14B (A100/H100 SXM); `runtimeBuild: "diffusers-wan-runtime-pending-pin"` | `Apache-2.0`, `pending_legal_verification`, digests null, `reviewed: false` (`wan-video.json:15-23`) | `challenger_pending_acquisition`; 5 blocking checklist items open (:97-143) | none; `targetCanonicalPool: "video-clip-reserve"` exists nowhere else | none (no alias in any family) |
| `ltx-video` -> `aivo-video` | same | `hf:Lightricks/LTX-Video`, rev null | "Apache-2.0 or Lightricks Open Weights terms depending on release" (`ltx-video.json:16-18`) | same | none | none |
| `hunyuan-video` -> `aivo-video` | same | `hf:tencent/HunyuanVideo`, rev null | Tencent Hunyuan Community License, "NOT a standard OSI permissive license ... MAU, geographic" (`hunyuan-video.json:16-18`) | same | none | none |
| Anthropic bridge (staging) | every role incl. lesson generation and OCR | `claude-opus-5-5` (`values-staging-ai-svc.yaml:58`, `anthropic_test_bridge.py:55`) | vendor | D7 interim | Anthropic API via official SDK | `AIVO_TEST_BRIDGE_ENABLED: "true"` staging only |
| Anthropic legacy fallback | text completions (not lessons) | prod `anthropic/claude-sonnet-4-6` (`values-production-ai-svc.yaml:64`), staging `anthropic/claude-opus-5` (`values-staging-ai-svc.yaml:61`) | vendor | "Temporary investor-demo bridge" (prod :59-61) | Anthropic via LiteLLM | `AIVO_ANTHROPIC_FALLBACK_ENABLED: "true"` both envs |

`ml/configs` holds only bakeoff and recipe configs for Qwen3.5 and Ministral (`ml/configs/bakeoff/*`, `ml/configs/recipes/qwen3_5*-a100-80gb.json`). Nothing there covers video.

---

## 2. How a model is added (schemas, validators, gates, naming, enumerations)

### 2.1 Where the alias is declared (the closed family)

The `aivo-*` aliases are one closed family. Each copy below must agree:

- TS source of truth: `packages/aivo-intelligence-contracts/src/model-plane.ts:17-40` (`AIVO_MODEL_FAMILY`). It feeds Zod (`src/schema.ts:524,535,853,921`) and the generated JSON Schemas (`npm run schemas:generate` / `schemas:check` in `@aivo/aivo-intelligence-contracts`). Six generated schemas carry the enum: `schemas/ModelDeploymentBinding.schema.json:15-31,58-74` (plus one `allOf` "scorecard must describe the bound model" block per id, e.g. :356-456), `ModelScorecardRef`, `TutorAgentDecision`, `TutorAgentProfile`, `TutorAgentTurnEnvelope`, `AivoTutorTrainingExample`. The test `src/binding-invariants.test.ts:226` asserts `def.allOf.length === 1 + AIVO_MODEL_FAMILY.length + 2`.
- Gateway twin: `services/model-serving-svc/src/model_serving_svc/contracts.py:47-69`. The invoke route rejects anything else (`routes/invoke.py:609-610`).
- CI twin: `scripts/ci/model-production-readiness.mjs:26-30`. A parity test parses `contracts.py` (`scripts/ci/__tests__/model-production-readiness.test.mjs:1203-1204`).
- ML twin: `ml/src/aivo_ml/corpus/sft_corpus/example_contract.py:131-149`, used by `ml/src/aivo_ml/model_registry.py:257,404`. It already lacks `aivo-image`.
- PostgreSQL: the family CHECK and `model_binding_row_is_valid()` were re-asserted in `packages/db/drizzle/0263`, `0277`, `0354`, `0367`. Every one lists 14 ids and omits `aivo-image`. The latest migration file is `0470_lesson_studio_force_rls.sql`, so a new one would be `0471_...` plus `down/` and `meta/_journal.json`.
- Planning doc: `docs/aivo-model-program/MODEL_FAMILY_PLAN.md:120-131` (reserved table). `packages/aivo-intelligence-contracts/src/model-program.ts:27-32` (`PLANNED_MODEL_FAMILY_MEMBERS`) only gates training campaigns, not serving.

**`aivo-video` today:** only `ml/model-stack-candidates/video/*.json:11`. The same three files also name `targetCanonicalPool: "video-clip-reserve"` and role aliases `wan-video-scene-clip`, `ltx-video-scene-clip` and `hunyuan-video-scene-clip`. None of these appear anywhere else.

### 2.2 Records and validators a video model must pass

| Record | Schema / validator | Fits video? |
|---|---|---|
| `ml/model-stack-candidates/<slug>.json` (`aivo.model-stack-candidate/1`) | `ml/src/aivo_ml/acquisition/model_stack_intake.py:164-288`; CLI `ml/scripts/model_stack_intake.py`; test `ml/tests/test_model_stack_runpod_and_amd.py:62-65` asserts `count == 5` for the top-level directory | **No.** Role, hardware ids and contextLimit fail (finding 2), and the `video/` subdirectory is never scanned. |
| `ml/acquisition-candidates/<slug>.json` (specVersion 2) + `ml/approvals/<slug>/00-snapshot..04-release.json` | acquisition policy + offline weights validation (`ml/src/aivo_ml/acquisition/policy.py:195-245`, `weights_validation.py:155-180`); signing policy `ml/approvals/signing-policy.json`; `ml/scripts/review_rung.py`, `sign_approval.py` | **No** for the snapshot shape (top-level files only; finding 3). The 4-rung ladder itself is model-agnostic. |
| `ml/model-registry/<id>.json` (`aivo.model-registry/1`) | `ml/src/aivo_ml/model_registry.py:243-...`: `POOLS = ("default-tutoring","advanced-reasoning")` (:58), `MODALITIES = ("text","image","document")` (:64), LLM-only `contextWindow`, tokenizer, `identityKind` must be `approved_stock` | **No.** It is LLM-shaped. `aivo-tts`, `aivo-asr` and `aivo-image` have no registry record either. Their pattern is the media bundle manifest (`media_worker.py:30-67`: `modelId` in `TASKS`, `modelVersion`, file digests, `supportedLocales`). |
| Deployment binding (`ModelDeploymentBinding` contract 1.7.0) | registered through `POST /internal/deployments` (`services/model-serving-svc/src/model_serving_svc/routes/deployments.py:223`); invariants: real-data scorecard and rollback target for canary/production (`model-plane.ts:55-64`); no PLACEHOLDER id or all-zero digest (`model-plane.ts:85-102`); `approved_stock` requires `validate_stock_acquisition` (`contracts.py:136-...`) | Yes in shape, once the id is in every family list and the DB CHECK. |
| Signed serving ceiling | `serving_ceiling.py:86-136`. Only `aivo-tutor` and `aivo-reasoner` have entries. | A media id has **no** ceiling. Only the binding plus scorecard gate applies, unless an entry is added. |

### 2.3 Admission gates (as encoded, not as claimed)

- License: `weightLicenseRecord.reviewed` plus `licenseTextDigest`/`noticeDigest` are enforced only under `require_pinned_for_execution=True` (`model_stack_intake.py:205-209`). For video, the checklist names a legal reviewer and K-12 commercial rights (`wan-video.json:105-113`). Hunyuan's license is a likely blocker for a K-12 commercial deployment, per its own note.
- Four-reviewer ladder `01-security`, `02-legal`, `03-educational`, `04-release` (`wan-video.json:121-134`); precedent `ml/approvals/qwen3.5-35b-a3b-fp8/00..04`.
- Bakeoff and educator review: the trial plan requires "44/44 educator-review-records.json entries human-approved (currently 0/44)" and signed bakeoff runs (`trial-plan.json` `operatorGatesRequiredBeforeEnrollmentOpens`). Video has its own gate, `clipSafetyAndWs9VisionGateQualification` (`wan-video.json:135-142`).
- Canary: `services/model-serving-svc/src/model_serving_svc/canary.py`, roster migration `packages/db/drizzle/0422_model_serving_canary_roster.sql`, allowlist `infra/k8s/model-serving/canary-allowlist.yaml` (empty until a signed approval).
- Workflows: `.github/workflows/model-intake.yml` runs acquisition and ladder pytest suites on `ml/**` changes. It does **not** run `model_stack_intake` on the candidate directories. `model-runtime-qualification.yml` runs on `ml/**`, `infra/runpod/**`, `infra/k8s/model-serving/**`, `services/model-serving-svc/**` and `values-*-model-serving-svc.yaml`; its GPU preflight runs only on dispatch. `runpod-omniedu-operations.yml` only accepts `omni-edu-9b | omni-edu-27b | gemma-4-26b-a4b-it` (workflow `candidate` choice; `infra/runpod/scripts/omniedu_live_ops.py:86` `_SAFE_CANDIDATES`).

### 2.4 Tests and fixtures that enumerate the model list (each must change with a new alias)

- `packages/aivo-intelligence-contracts/src/binding-invariants.test.ts` (allOf count), plus `model-program.test.ts`, `redteam-foundation.test.ts` and `aivo-tutor-training-example.test.ts` (all import the family).
- `packages/aivo-intelligence-contracts/schemas/golden/binding-invariants.json` (shared corpus for TS, Python and SQL).
- `services/model-serving-svc/tests/test_readiness.py:39` (explicit list).
- `scripts/ci/__tests__/model-production-readiness.test.mjs:1203`.
- `apps/platform-admin/src/lib/platform-api/__fixtures__/operator-status/blocked-real-env.json` and `registry-unavailable.json` (one entry per model, e.g. :135 `aivo-image`).
- `ml/tests/test_sft_corpus_contract.py:257` (loops the ML family) and `ml/tests/test_serving_qualification.py:211`.
- `ml/tests/test_model_stack_runpod_and_amd.py:64` (`count == 5`).
- `services/learning-svc/tests/ws7-explainer-worker-and-clips.test.ts:201-222` (the three video files).

---

## 3. Video path today

- **Contract.** `packages/lesson-media/src/types.ts:258-347` defines `GeneratedClipSpec` (5-10 s, `scriptDerivedPrompt`, `containsPersonalData: false`, `modelSlug` "wan-video" / "hunyuan-video" / "ltx-video"), the four gate checks (`frame_safety_classification`, `no_realistic_people_or_children_faces`, `on_screen_text_script_match`, `ws9_vision_review_agent`) and `GeneratedClipGateReceipt`. The comment at :78-80 says "no generative provider exists in v1", yet `IMPLEMENTED_EXPLAINER_MODES` (:380-385) lists `deterministic_plus_generated_clips` as implemented. ADR 0017 says it "never claims a generated clip (none is implemented)" (`docs/adr/0017-personalized-lesson-explainer.md:163-165`), and the learning-svc header agrees (`services/learning-svc/src/services/lesson-explainer.ts:9-12`). The types file overstates what works.
- **Clip machinery** (`packages/lesson-media-render/src/generated-clips.ts`). `generateOrReuseReserveClip` (:477) refuses on-request generation, checks cache and budget, and calls an **injected** `generateClip` plus **injected** gate hooks (:168-190). No non-test caller exists anywhere in the repo, and no hook has a real implementation. `ReserveGeneratedClipStore` (:422) and `TenantVideoBudgetTracker` (:696) are in-memory maps. The GPU cost table (:596-642) is marked `rateIsEstimate: true`.
- **Renderer.** `renderExplainerVideo` splices `options.approvedClips` when `explainerMode` is `deterministic_plus_generated_clips` (`packages/lesson-media-render/src/render.ts:420-432`). The worker calls `renderFn(script, { ...opts.renderOptions, signal })` (`services/learning-svc/src/workers/explainer-render-worker.ts:278-281`) and never sets `explainerMode` or `approvedClips`, so in practice the slideshow is the only output.
- **Modes and flags.** `AIVO_LESSON_EXPLAINER_MODE` falls back to `storyboard_only` when invalid (`lesson-explainer.ts:76-86`). Staging sets `AIVO_FEATURE_LESSON_EXPLAINERS: "true"` and `AIVO_LESSON_EXPLAINER_MODE: "deterministic_video"` (`values-staging-learning-svc.yaml:37-39`, `values-staging.yaml:84-86`). The base config maps have `AIVO_FEATURE_LESSON_EXPLAINERS: "false"` (`infra/k8s/base/enterprise/feature-flags-configmap.yaml:171`). Kill switch: `AIVO_KILL_LESSON_EXPLAINERS`.
- **Render queue and worker.** Table `lesson_explainer_render_jobs` (`packages/db/drizzle/0333_explainer_render_pipeline.sql`); image `docker/Dockerfile.explainer-render-worker` (ffmpeg with libflite/librsvg, `CMD ["node","dist/workers/explainer-render-worker.js"]`); Helm `values-staging-explainer-render-worker.yaml` (HPA 1-4, 300 s job timeout, dead-letter on, `AIVO_OWNED_TTS_URL: "http://ai-svc:3000"`). There is no production values file for the render worker or the media worker.
- **Storage.** `services/learning-svc/src/services/explainer-media-storage.ts:112-177` (private S3, `EXPLAINER_MEDIA_S3_BUCKET`; staging `aivo-staging-explainer-media`, prod `aivo-prod-explainer-media` in `values-production-learning-svc.yaml:54`).
- **Where a video model plugs in.** model-serving-svc's NetworkPolicy caller set is closed: ai-svc, web-platform-admin and the training runner (`values-production-model-serving-svc.yaml:9-19`). learning-svc and the render worker cannot call the gateway directly. The working precedent is TTS: render worker -> `ai-svc POST /api/ai/v1/speech/synthesize` -> `owned_media.invoke_owned_media` -> `model-serving-svc /api/model-serving/v1/aivo-tts/invoke` -> media worker (`routes/speech_tts.py:1-6`, `services/owned_media.py:22,58-80`). A video route would follow the same chain with `aivo-video`. It runs into these committed limits:
  - ai-svc media client: `httpx.AsyncClient(timeout=30)` and `MAX_RESPONSE_BYTES = 12 MiB` (`owned_media.py:24,73`);
  - gateway: default `total_deadline_seconds: 30.0` (ceiling 600) and `max_request_bytes` 1 MiB (`request_controls.py:90,103,456-469`); runtime timeout default 30 s (`routes/invoke.py:172-180`); production sets no override;
  - media worker: refuses `x-aivo-deadline-ms` above 60000 (`media_worker.py:301-303`), 8 MiB request cap, CPU device, and a CPU-only torch image (`docker/Dockerfile.media-worker:36-44`, HEAD commit);
  - the repo's own estimate is 6-18 GPU-seconds per second of video (`generated-clips.ts:596-642`), so a 5-10 s clip needs 30-180 s. That is above every synchronous default. Video has to be an ahead-of-time job with a raised deadline, or an async job, which the D4 "reserve only" rule already implies.
- **Guardrails.** Gateway post-invoke guardrails analyse output **text** only (`guardrail_hook.py:349-...`, `_output_text`). Frame safety lives only in the unimplemented render-side hooks.

---

## 4. Serving and routing

- **Gateway.** `POST /v1/{model_id}/invoke` and `/shadow-invoke` (`routes/invoke.py:604,811`). Order: auth -> family check -> kill switch -> admission -> serving ceiling (`trafficDataClass`) -> guardrails -> registry binding -> canary roster -> scorecard authority -> runtime URL -> egress allowlist (:609-720). The runtime URL comes from `AIVO_MODEL_RUNTIME_<ID>_URL`, the canary twin and the shadow twin (:158-170, 917), with hop token `AIVO_MODEL_RUNTIME_<ID>_TOKEN`. Unavailable responses always carry `"fallback": "none"` (:96-108).
- **Kill switches.**
  - Gateway: `AIVO_MODEL_KILL_SWITCH` (env, durable) plus the registry-backed runtime lever (`kill_switch.py:89-200`; `POST /internal/kill-switch`, `routes/deployments.py:691`). Prod: `"aivo-educore,aivo-tutor,aivo-reasoner"`. Staging: `"aivo-educore,aivo-reasoner"`.
  - ai-svc: `AIVO_AI_KILL_SWITCH` (`ai_kill_switch.py:35`), `AIVO_KILL_DUAL_MODEL_ROUTING`, `AIVO_SELF_HOSTED_FIRST=off` (rollback lever, `self_hosted_route.py:146-151`).
- **ai-svc routing env.** Both envs set `AIVO_SELF_HOSTED_MODELS: "aivo-tutor,aivo-reasoner"`, `AIVO_SELF_HOSTED_DEFAULT_MODEL: "aivo-tutor"`, `AIVO_FEATURE_DUAL_MODEL_ROUTING: "true"`, `AIVO_DUAL_MODEL_ROLLOUT_STAGE: "internal_eval"`, `AIVO_DUAL_MODEL_ROLLOUT_PERCENT: "0"`, `AIVO_SELF_HOSTED_ROLLOUT_PERCENT: "100"`, `AIVO_SELF_HOSTED_TENANTS: "*"` and `AIVO_LESSON_GENERATION_MODEL_CHAIN: "aivo-tutor,aivo-reasoner"` (`values-production-ai-svc.yaml:88-117`, `values-staging-ai-svc.yaml:82-98`). Rollout ladder: `routing/flags.py:44-52` (`disabled, internal_eval, shadow, staff_synthetic, pilot_tenants, percentage, ga`).
- **Signed ceilings.** Both pools max `shadow`, synthetic only (`serving_ceiling.py:86-136`). The docstring says no env var or rollout flag can lift a ceiling (:30-38). ai-svc short-circuits before calling the plane when every target is ceiling-refused (`llm_gateway.py:1136-1155`).
- **Health.**
  - Gateway: `/healthz` and `/readyz`, plus the audit `.github/workflows/model-production-readiness.yml` (`scripts/ci/model-production-readiness.mjs`).
  - Media worker: `/healthz` requires `x-aivo-runtime-token`, so kubelet uses TCP probes (`values-staging-media-worker.yaml:40-43`).
  - RunPod serverless: `ml/runtime/serverless_health.py`.
- **Autoscaling and GPUs.**
  - k8s pools: four Deployments, each `replicas: 1` (`dual-model-pools.yaml:361,614,867,1119`), one `nvidia.com/gpu`, node affinity `["NVIDIA-A100-PCIE-80GB","NVIDIA-A100-SXM4-80GB"]` (:391-393). Images are pinned to `aivo-ali-inference@sha256:fff30b90...`. `inference-replicas.yaml` images are `sha256:0000...` (:115,181,229,365,414,458). No GPU HPA exists.
  - RunPod fleet: L40S (general), A100 80GB PCIe (pools); `dataCenterIds: ["US-TX-4"]` puts all pods in one failure domain (fleet note).
  - Serverless entries are `retired-do-not-apply`.
  - `provision.mjs apply` is retired. The canonical lane is `infra/runpod/scripts/release_target.py` plus `deploy.py sync` (`provision.mjs:45-49,69-80`).
- **Egress.** Production `AIVO_MODEL_EGRESS_ALLOWLIST` names only the inference replicas and the three balancers (`values-production-model-serving-svc.yaml:99`). A media or video worker host would have to be added, or `config_validator` refuses production boot (HOSTED-ENDPOINT, :92-98 comment).

---

## 5. Anthropic backup

### 5.1 Two separate paths

| | Legacy fallback | Interim test bridge (D7) |
|---|---|---|
| Code | `services/ai-svc/src/ai_svc/services/anthropic_fallback.py`, `llm_gateway.py:1341-1545` | `services/ai-svc/src/ai_svc/services/anthropic_test_bridge.py`, `llm_gateway.py:1549-1790` |
| Client | LiteLLM `litellm.acompletion` (`llm_gateway.py:1404`), `litellm>=1.83.7` | official SDK `anthropic.AsyncAnthropic(...).beta.messages.create/stream` (`anthropic_test_bridge.py:580-585, 694-698`), `anthropic>=0.52.0` (`services/ai-svc/requirements.txt:7`, no upper bound, no lock) |
| Model | prod `anthropic/claude-sonnet-4-6`, staging `anthropic/claude-opus-5` | `claude-opus-5-5` default (:55), per-role `AIVO_TEST_BRIDGE_MODEL_<ROLE>` |
| Enable | `AIVO_ANTHROPIC_FALLBACK_ENABLED` (`anthropic_fallback.py:104-108`); model must start `anthropic/` and be in `COST_PER_1K_TOKENS` (:109-113) | `AIVO_TEST_BRIDGE_ENABLED` (+ `ANTHROPIC_API_KEY`), refused in production (:207-213) |
| Tenants | `AIVO_ANTHROPIC_FALLBACK_TENANTS` (empty denies all), `..._CUTOVER_TENANTS` (:73-86, 130-131) | `AIVO_TEST_BRIDGE_TENANTS` minus `..._CUTOVER_TENANTS` |
| Owned-first timeout | `AIVO_ANTHROPIC_FALLBACK_OWNED_TIMEOUT_SECONDS` default 5, max 60 (:128); prod and staging set "5" | `AIVO_TEST_BRIDGE_OWNED_TIMEOUT_SECONDS` default 5, used only when legacy config is None (`llm_gateway.py:1175-1184`) |
| Provider timeout / retries | `AIVO_ANTHROPIC_FALLBACK_TIMEOUT_SECONDS` default 30, max 120; `"num_retries": 0` (`llm_gateway.py:1383-1384`) | `AIVO_TEST_BRIDGE_TIMEOUT_SECONDS` default 60, max 300; `AIVO_TEST_BRIDGE_MAX_RETRIES` default 2 (:235-246) |
| Sampling | sends `temperature` unless the model is in `MODELS_WITHOUT_TEMPERATURE` (:1386-1387); that set covers opus-5-5, sonnet-5-5, haiku-5-5, opus-5, opus-4-8, opus-4-7 (:162-172). sonnet-4-6 **gets temperature** | "NEVER sends temperature, top_p, top_k, assistant prefill, or forced tool_choice" (:17-18, 576); trailing assistant turns are popped (:528-531) |
| Thinking / effort | `_thinking_config`: `{"type": "disabled"}` for opus-5-5 and opus-5 unless `AIVO_LLM_THINKING=adaptive` (:207-231) | thinking omitted (adaptive); `output_config.effort` per role, low for tutor/homework/vision_ocr, medium for lesson_generation/leveling/reviewer (:14-16, 68-72) |
| Structured output | `response_format` passed to LiteLLM (:1390-1391) | `output_config.format` json_schema (:551-555) |
| Refusals | treats `finish_reason in {"length","refusal","content_filter"}` as not served (:1487-1491) | checks `stop_reason == "refusal"` before content, logs `stop_details.category` (:740-775) |
| Server fallback | none | `betas=["server-side-fallback-2026-07-01"]`, `fallbacks="default"`, `inference_geo="us"` (:56-57, 560-566) |
| Streaming | no | `beta.messages.stream` for lesson_generation/leveling or `max_tokens >= 2048` (:95-96, 686-696) |
| Caching | none | ephemeral `cache_control` on the system prompt (:567-574) |

API key: Vault `aivo-<env>/ai` property `ANTHROPIC_API_KEY`, delivered through ExternalSecret `ai-common-secrets` with `dataFrom.extract` (`infra/k8s/external-secrets/staging/externalsecrets.yaml:180-190`, production twin :181-188; also `values-production.yaml:419-420`). Because `dataFrom.extract` copies every property, tenant lists are expected to sit in the same Vault path. I could not verify that they do. The staging-only `aivo-test-bridge-secrets` ExternalSecret (:302-318) is mounted into learning-svc and data-governance-svc, not ai-svc. model-serving-svc and brain-svc explicitly exclude `ANTHROPIC_API_KEY` (`values-production-model-serving-svc.yaml:517`).

Boot guard: `main.py:212` calls `assert_anthropic_fallback_boot_viable`. Production has the fallback enabled and no tenant list in values. If Vault has none and `activeTrafficBindings` is 0, ai-svc refuses to boot (release blocker B1, `anthropic_fallback.py:225-240`; also noted in `docs/redteam-adaptive-lesson-generation-2026-11-27.md`, section 3.5). The owned-binding count can be faked with `AIVO_OWNED_TRAFFIC_BINDINGS` (any CSV, counted, not verified) (:145-147). Otherwise it is read from `docs/.../MODEL_PROGRAM_TRUTH.json` found by walking up from the module, which probably does not exist in the container image, so the count is 0.

### 5.2 Consent

- Legacy path: when `routing` is not synthetic, a missing `learner_ref` refuses (`third_party_ai_learner_ref_missing`, `llm_gateway.py:1247-1252`), and `has_third_party_ai_permission` is required unless `hosted_allowed=True` **and** `routing.caller_service` is in `AIVO_HOSTED_BYPASS_SERVICE_IDENTITIES`, which is empty by default and audit-logged (:1253-1288). On main, omitting `learner_ref` no longer bypasses consent.
- Remaining bypass: `routing.is_synthetic`. It skips consent entirely (:1247), and it is set from a caller-supplied `traffic_data_class == "synthetic"` (`routes/generate.py:525-526, 1213-1214`, `agent/loop.py:339`). Today the only producer is learning-svc `content-generator.ts:116,182,327,351` (type `"synthetic"`); I found no production caller that sets it. The same declaration also unlocks the `internal_eval` ceiling.
- Bridge path: `learner_ref` and the consent check are required, with no bypass (`llm_gateway.py:1207-1222`; OCR bridge `aivo_ocr.py:167-179`).

### 5.3 Surfaces that must never fall back, and what the code does

| Surface | Decision | Code on main |
|---|---|---|
| Lesson generation | D1 / BX03; `owned-role-split.json:84,97` `hostedFallbackAllowed: false`; `forbiddenHostedPrefixes` includes `anthropic/` | Legacy path excludes it (`is_lesson_generation_purpose`, `anthropic_fallback.py:20-59`; `llm_gateway.py:1119-1131`). **The bridge does not check purpose or high-impact** (`bridge_eligible`, :1107-1112) and maps purpose to role `lesson_generation` (`anthropic_test_bridge.py:280-310`). D7 allows this in staging (`docs/redteam-adaptive-lesson-generation-2026-11-27.md`, sections 3.5 and 142); staging sets `AIVO_LESSON_SCRIPT_MODE: "llm_test_bridge"` (`values-staging-learning-svc.yaml:30`). Production is `authored_only`. |
| Homework photos (OCR) | LJ-D4 "never routed to a hosted model" | **Violated for bridge tenants** (finding 5). |
| Homework chat | owner policy 2026-10-25 | `generate_completion = self_hosted_completion`, `hosted_allowed=False` (`routes/homework.py:108-112`). |
| Handwriting | LJ-D6 | math-recognizer provider is cluster-only and `none` in both envs. No Anthropic path found. |
| Guardrail refusals | C11 | terminal, never re-sent to hosted (`llm_gateway.py:321-350, 575-576`). |

### 5.4 What breaks when moving the fallback to a current model (e.g. `claude-opus-5-5`)

1. Legacy path: `thinking: {"type":"disabled"}` returns 400 on Opus 5.5 at every effort (finding 6). `AIVO_LLM_THINKING=adaptive` fixes the 400, but thinking then spends from `max_tokens` (small JSON callers truncate, see the comment at :207-221). The code comment "disabled is accepted only at effort high or below" (:228-230) is true for Opus 5, not for Opus 5.5.
2. Legacy path: structured output goes through LiteLLM's `response_format`. I could not verify whether the installed LiteLLM maps json_schema to a forced `tool_choice`, which returns 400 on Opus 5.5 and Sonnet 5.5, or to `output_config.format`. Needs a pinned-version check.
3. Legacy path: no server-side `fallbacks` and no `inference_geo`. A refusal ends the request (handled as not served). LiteLLM's mapping of `stop_reason: "refusal"` is unverified.
4. Legacy path: `claude-sonnet-4-6` currently receives `temperature`. Through LiteLLM's own anthropic-version header this works. Any caller on the `2026-10-21` API version would 400.
5. Cost table: `COST_PER_1K_TOKENS` overstates current prices (opus-5-5 0.005/0.025 against $4/$20 per MTok; haiku-5-5 0.001/0.005 against $0.10/$0.50) (:187-199). This errs toward safety for budgets. The bridge table (:85-92) is correct.
6. Bridge: `anthropic>=0.52.0` has no upper bound and no lock. A build resolves whatever is latest. The code passes `fallbacks`, `inference_geo` and `output_config` as top-level kwargs, which exist only in recent SDKs, and a future major could change them. Pin the version.
7. Bridge production guard: it checks only `ENVIRONMENT`/`AIVO_ENV` (`anthropic_fallback.py:208-209`). Production values set only `NODE_ENV: production` (`values-production.yaml:70`), and the chart templates inject neither. Unless `aivo-common-env` carries one (unverified), `AIVO_TEST_BRIDGE_ENABLED=true` would not be refused in production. `self_hosted_route.is_production_like()` does check `NODE_ENV` (:104-112).
8. Owned timeout interplay: staging gateway runtime timeout is 150 s (`values-staging-model-serving-svc.yaml:143-144`), while the owned-first timeout for fallback-eligible tenants is 5 s. Any owned generation over 5 s for those tenants goes to Anthropic.

---

## 6. Deploy path and recorded blockers

**Workflows.**
- `deploy-staging.yml`: `workflow_dispatch` (`git_sha`) or `workflow_run` of "Build & Publish Artifacts". It calls `reusable-deploy.yml` and `reusable-helm-deploy.yml`, then smoke tests.
- `deploy-production.yml`: `workflow_dispatch`, `git_sha` must be staging-certified. Waivers: `require_mobile`, `accept_clerk_waiver`, `accept_governance_waiver`, `require_restore_drill`. For model scope it needs the exact-SHA `model-runtime-qualification` attestation, and "nothing in this workflow creates a traffic binding" (:34-39).
- Helm per service goes through `scripts/deploy/deploy-from-manifest.sh` (values pattern `values-<env>-<service>.yaml`; header of `values-production-model-serving-svc.yaml:4-5`).
- Model plane: `node scripts/ci/check-model-serving-manifests.mjs --deployable` then `kustomize build infra/k8s/overlays/model-serving/<env> | kubectl apply --server-side -f -` (`infra/k8s/model-serving/kustomization.yaml:17-23`).
- RunPod: `python3 infra/runpod/scripts/release_target.py check|compile ...` and `python3 infra/runpod/scripts/deploy.py sync --config infra/runpod/deployments/dual-model/<name>.json [--execute]` (`provision.mjs:45-49`).
- Readiness: `.github/workflows/model-production-readiness.yml` (+ `reusable-model-serving-gate.yml`). Other relevant workflows: `infra-deploy.yml`, `secrets-infra.yml`, `model-serving-image-supply-chain.yml`, `model-runtime-{balancer,proxy}-supply-chain.yml`, `model-snapshot-publish.yml`, `ops-drill-model-rollback.yml`. Terraform (`infra/terraform/envs/{staging,production,shared}`) has nothing for GPUs or RunPod.

**Hold.** `values-production-model-serving-svc.yaml:58-67`: "The release is DEPLOY-HELD until the operator provisions the `model-serving-workload-trust` ConfigMap". The same prerequisite appears in `ci/components.json` (`model-serving-svc.deployPrerequisites`, "BLOCKED_REAL_ENV BRE-AUTH-CUTOVER"). The same file says P02 "has never been installed in aivo-prod" (:108-111). It also says the trust ConfigMap was published 2026-09-16 (:144-147). `GATEWAY_FIRST_INSTALL_RUNBOOK.md` records a failed first install on a missing `model-serving-svc-external` secret. These doc statements conflict, and the live state is unverified.

**Blockers recorded in source and docs:**
- `servingPlaneStatus: BLOCKED_REAL_ENV`, `runpodResourcesCreated: 0`, `inferenceImageBuilt: false`; `activeTrafficBindings: 0` (`MODEL_PROGRAM_TRUTH.json:107,187-195`).
- Signed ceilings: tutor `internal_eval`, lifted only when "pii_leakage re-measures 0 findings AND curriculum_grounding is clean ... in a NEW signed verdict set"; reasoner `adaptation_only` (`serving_ceiling.py:109-113, 131-135`).
- `aivo-tutor` edu-eval failed pii_leakage and curriculum_grounding (`aivo-tutor.json:129`).
- Prod kill switch on all text pools (:124).
- Production `MODEL_SERVING_STATIC_TOKEN_SUNSET_UTC: "2026-10-14T00:00:00Z"` (:147) is in the past, so static-token callers are refused. ai-svc must present workload identity (`AIVO_WORKLOAD_TOKEN_FILE`, `values-production-ai-svc.yaml:80`).
- RunPod pool images: `vLLM >= v0.17.0 is required for qwen3_5_moe; v0.8.5 cannot load this model` (`fleet.json`, set-me imageName); `AIVO_ARTIFACT_DIGEST` set-me; single failure domain US-TX-4.
- Hold register entries HM-01 to HM-16, e.g. "REPLACE_WITH_SIGNED_BALANCER_IMAGE_DIGEST" (`docs/aivo-model-program/deployable-hold-register.json`).
- RunPod REST 502s: `GET rest.runpod.io/v1/pods`, `/v1/endpoints` and `/v1/templates` all HTTP 502 through the session proxy on 2026-11-24 (`docs/release/2026-11-24-model-serving-endpoint-check.md:16-20`). The doc itself says this is "evidence about each request, not about the service".
- Omni-Edu: license `unverified_pending_acquisition`, `sourceRevision: null`; trial plan `HOLD_PENDING_LIVE_GATES` with educator review 0/44 and `runpodPodsProvisioned: 0`.
- Media worker: staging only, needs operator Secret `aivo-media-worker-auth`, ConfigMap `aivo-media-worker-bundle` and PVC `aivo-media-bundle-staging` (`ci/components.json` media-worker prerequisites; `docs/runbooks/staging-platform-works.md:31-33`). No runtime URLs for media ids in model-serving values.
- Production learning-svc `AIVO_LESSON_SCRIPT_MODE: "authored_only"` (`values-production-learning-svc.yaml:42`).

---

## 7. LJ wave work (present on origin/main)

Correction from the lead, verified here: all LJ wave work (Claude Code WS1-WS7 incl. the regenerated api-client, Antigravity WS1-WS7, Devin WS6) was squash-integrated into `release/completeness` and merged into main by `0a11fdf8e`. `3342ec9fe` is an ancestor of `origin/main`. The `wip/*` tips are not ancestors only because of the squash. A file comparison agrees: for example, all 15 files of `devin-lj-ws6` are byte-identical on main, and the few that differ were edited again after integration. The deploy plan therefore depends on main as it is:

- **`aivo-vision` capability reporting (LJ-D4): present.** `GET /api/ai/homework/capabilities` is at `services/ai-svc/src/ai_svc/routes/homework.py:741-752`, and `ocr_availability` at `vision/aivo_ocr.py:223-246`. It reports `model_not_served` because `aivo-vision` is in no `AIVO_SELF_HOSTED_MODELS`. Gap still on main: the OCR upload path still uses the Anthropic test bridge for allow-listed tenants (finding 5). The capability endpoint and the actual upload behaviour disagree.
- **Handwriting provider slot (LJ-D6): present.** `services/math-recognizer-svc/src/services/handwriting-provider.ts` (cluster-only URLs), `AIVO_HANDWRITING_PROVIDER: "none"` in both `values-*-math-recognizer-svc.yaml:18`, runbook `docs/runbooks/owned-handwriting-reader.md`. Turning it on needs `AIVO_HANDWRITING_MODEL_URL` and `AIVO_HANDWRITING_QUALIFICATION_ID` from a qualified owned model, and none exists.
- **Measure flags: present.** `AIVO_LESSON_SHELL_ENVELOPE_GATE_MEASURE: "false"` and `AIVO_STUDIO_ENVELOPE_GATE_MEASURE: "false"` in `values-production-learning-svc.yaml:50,52`, read by `services/learning-svc/src/services/served-lesson-gate.ts`. The runbook is `docs/runbooks/envelope-gate-measure-mode.md`.
- **Scratch pad storage (INK-03): present.** `SCRATCH_PAD_S3_BUCKET: "aivo-prod-scratch-pad"` (`values-production-learning-svc.yaml:68`).
- **Generated-lesson mode:** production stays `AIVO_LESSON_SCRIPT_MODE: "authored_only"` (:42); staging is `llm_test_bridge`.

## Files that must change to add an `aivo-video` alias

Family and contract:
1. `packages/aivo-intelligence-contracts/src/model-plane.ts:17-40`, then `npm run -w @aivo/aivo-intelligence-contracts schemas:generate` to regenerate the six `schemas/*.schema.json` files; update `schemas/golden/binding-invariants.json`.
2. `services/model-serving-svc/src/model_serving_svc/contracts.py:47-69`.
3. `scripts/ci/model-production-readiness.mjs:26-30`.
4. `ml/src/aivo_ml/corpus/sft_corpus/example_contract.py:132-149` (also add the missing `aivo-image`).
5. New `packages/db/drizzle/0471_model_family_video.sql`, plus `down/` and `meta/_journal.json`, re-asserting `model_binding_row_is_valid()` and the `model_id` CHECK the way 0367 does (also add the missing `aivo-image`).
6. `docs/aivo-model-program/MODEL_FAMILY_PLAN.md` reserved table (role, data-rights class, eval suite).

Candidate intake and acquisition:
7. `ml/src/aivo_ml/acquisition/model_stack_intake.py`: add `explainer_scene_clip_generator` to `CANDIDATE_ROLES` (:27-33), make `contextLimit` modality-aware (:154-156), and recurse into or explicitly scan `video/` (:297).
8. `ml/src/aivo_ml/acquisition/hardware_profiles.py`: video GPU profile ids, or change the candidate files to existing ids. The existing ids are `*-vllm-cuda`, and vLLM does not serve diffusion.
9. `ml/model-stack-candidates/video/<chosen>.json`: pin `sourceRevision`, license digests, `reviewed`, artifact digests, and a pinned `runtimeBuild`.
10. `ml/src/aivo_ml/acquisition/policy.py` / `weights_validation.py` for subfolder diffusers snapshots, or acquire as a media bundle with its own manifest.
11. `ml/approvals/<slug>/00-snapshot.json ... 04-release.json` (human-signed).
12. `infra/runpod/scripts/omniedu_live_ops.py:86` and `.github/workflows/runpod-omniedu-operations.yml` candidate choices, if that lane does the acquisition.

Runtime and serving:
13. `ml/runtime/media_worker.py` (`TASKS` :27, `load`, a `video()` method, the 60 s deadline cap :301-303, the 8 MiB cap) and `ml/runtime/requirements-media.txt`. Or a new video worker module.
14. A GPU image: `docker/Dockerfile.media-worker` is CPU-only torch, so a new `docker/Dockerfile.video-worker` plus a `ci/components.json` component with `deployPrerequisites`.
15. `infra/helm/aivo-service/values-staging-<video-worker>.yaml` (and production), modelled on `values-staging-media-worker.yaml`, with GPU resources and node affinity.
16. `values-<env>-model-serving-svc.yaml`: `AIVO_MODEL_RUNTIME_AIVO_VIDEO_URL`, hop token via `externalSecrets.extraData`, `AIVO_MODEL_EGRESS_ALLOWLIST`, `AIVO_MODEL_KILL_SWITCH` (start held), `AIVO_MODEL_RUNTIME_TIMEOUT_SECONDS`, `AIVO_GATEWAY_TOTAL_DEADLINE_SECONDS`, `AIVO_GATEWAY_MAX_*` byte limits; plus `ci/components.json` `requiredSecretKeys`.
17. `services/model-serving-svc/src/model_serving_svc/serving_ceiling.py`: a signed ceiling entry, if the reviewers cap it.
18. NetworkPolicy render checks `scripts/ci/check-network-policy-render.mjs` (egress peer for the worker).

Caller and product:
19. `services/ai-svc/src/ai_svc/services/owned_media.py` (`MODELS` :22, the 30 s timeout :73, the 12 MiB response cap :24), a new route modelled on `routes/speech_tts.py`, and `values-<env>-ai-svc.yaml` `AIVO_SELF_HOSTED_MODELS` (add only after a binding exists).
20. `packages/lesson-media-render/src/generated-clips.ts`: real `generateClip` and gate-hook implementations, and a durable clip cache and budget store in place of the in-memory ones.
21. `services/learning-svc/src/workers/explainer-render-worker.ts:278`: pass `explainerMode` and `approvedClips`.
22. `packages/lesson-media/src/types.ts:78-80, 380-385`: make the implemented-modes list truthful.
23. Optional disabled overlay modelled on `infra/helm/aivo-service/overlays/aivo-vision-ocr.disabled.yaml`.

Tests and fixtures to update: those in section 2.4, plus `ml/tests/test_model_stack_runpod_and_amd.py:64` and `services/learning-svc/tests/ws7-explainer-worker-and-clips.test.ts`.

## Commands / workflows to deploy

1. Contracts: `npm run -w @aivo/aivo-intelligence-contracts schemas:generate`, then `schemas:check`.
2. Candidate check: `PYTHONPATH=ml/src python3 -c "from pathlib import Path; from aivo_ml.acquisition.model_stack_intake import validate_candidate_directory as v; print(v(Path('ml/model-stack-candidates/video'), require_pinned_for_execution=True))"` (or `ml/scripts/model_stack_intake.py`).
3. PR gates: `.github/workflows/model-intake.yml` and `model-runtime-qualification.yml` (dispatch with `candidate_sha` for the GPU preflight).
4. Images: `model-serving-image-supply-chain.yml` and the balancer/proxy supply-chain workflows (signed digests to clear HM-xx holds).
5. Staging deploy: `deploy-staging.yml` (dispatch `git_sha`), after the operator creates the prerequisites (trust ConfigMap; media/video worker Secret, ConfigMap and PVC).
6. Model plane: `node scripts/ci/check-model-serving-manifests.mjs --deployable`, then `kustomize build infra/k8s/overlays/model-serving/staging | kubectl apply --server-side -f -`.
7. RunPod, if used: `python3 infra/runpod/scripts/release_target.py check --all`, `... compile --template infra/runpod/deployments/dual-model/<name>.json --environment staging ... --deployable --write`, `python3 infra/runpod/scripts/deploy.py sync --config ... --execute`.
8. Binding: `POST /internal/deployments` with a register-scoped workload identity (offline or shadow first; canary needs a real-data scorecard and rollback target).
9. Readiness: `.github/workflows/model-production-readiness.yml` with `run_serving_gate`.
10. Production: `deploy-production.yml` (dispatch with the staging-certified `git_sha`), then a separate reviewed change that removes the id from `AIVO_MODEL_KILL_SWITCH`.
11. Anthropic backup: set Vault `aivo-<env>/ai` `AIVO_ANTHROPIC_FALLBACK_TENANTS` (and `AIVO_TEST_BRIDGE_TENANTS` in staging); keep `AIVO_LLM_THINKING=adaptive` set if the legacy model moves to `anthropic/claude-opus-5-5`.

## What I could not verify

- Any live state: cluster objects (trust ConfigMap, ExternalSecrets, the media bundle PVC), Vault contents (tenant lists, whether `aivo-common-env` sets `ENVIRONMENT`/`AIVO_ENV`), registry rows, RunPod resources and the Anthropic account.
- Installed LiteLLM and Anthropic SDK versions, and how LiteLLM maps `response_format` and refusals for current Claude models.
- Upstream video repo file layouts, licenses and diffusers support (Wan needs a newer diffusers than `>=0.32`). Those statements come from general knowledge, not from fetching the repos.
- I did not run the repo test suites. The only code I ran was the read-only candidate validator and `deploy.py --help`.
