# Serving plan: owned models first, Anthropic as backup (2026-11-28)

Team: AI/ML DevOps red team. Base: `origin/main` at `efa3aa0e1`, which includes `release/completeness` and every LJ wave change.
Evidence:
- [serving-path-audit.md](serving-path-audit.md): every path and line, and what could not be verified.
- [VIDEO_MODEL_SELECTION_2026-11-28.md](../VIDEO_MODEL_SELECTION_2026-11-28.md): the video model research.

## 1. Where serving stands today

Nothing owned serves a learner in production. Committed source says so in five places:

- `MODEL_PROGRAM_TRUTH.json`: `servingPlaneStatus: BLOCKED_REAL_ENV` and `activeTrafficBindings: 0`.
- `values-production-model-serving-svc.yaml:124`: the production gateway kill switch holds `aivo-educore`, `aivo-tutor` and `aivo-reasoner`.
- `serving_ceiling.py:86-136`: signed ceilings cap `aivo-tutor` and `aivo-reasoner` at `shadow` with synthetic traffic only. The tutor ceiling lifts only when a new signed verdict set re-measures `pii_leakage` at 0 findings and `curriculum_grounding` clean.
- RunPod pool images and artifact digests are `<set-me>` in `infra/runpod/fleet.json`. The k8s binding ids are `PLACEHOLDER`.
- The model-serving gateway is deploy-held on its workload-trust ConfigMap (`values-production-model-serving-svc.yaml:58-67`). The repo's own docs disagree on whether it was ever installed.

What answers learners today:

- **Text** (tutoring, hints, explanations): the Anthropic legacy fallback, on `anthropic/claude-sonnet-4-6`. It is enabled in production for tenants listed in Vault, after a 5 s owned-first timeout.
- **Homework chat:** owned first. Since 2026-11-29 (decision D2, option A) typed chat may use the Anthropic backup inside the hosted window, for listed tenants with guardian consent; otherwise it answers a typed 503 (`docs/homework-agentic-tutor.md`).
- **Lessons:** authored only (`AIVO_LESSON_SCRIPT_MODE: authored_only`).
- **Photos:** not readable, because no vision model serves.
- **Video:** the deterministic narrated slideshow, in staging only.

From this sandbox, the RunPod REST API returned HTTP 502 for `/v1/pods`, `/v1/endpoints`, `/v1/templates`, `/v1/networkvolumes` and `/v1/openapi.json` on 2026-11-28. That matches the 2026-11-24 record. The live RunPod state is unverified.

**"Serving today" can honestly mean:**

1. The Anthropic backup is safe and correct for the text surfaces that allow it.
2. Owned text models run in shadow on RunPod, with learners still served by the backup.
3. Video lessons are the deterministic slideshow.

Owned models serving real learners need human-signed gates that do not exist yet: the license review, the 4-rung ladder, signed ceilings, and educator review at 0/44. No engineering step today can stand in for them.

## 2. Which model serves each surface, and its backup

| Surface | Primary (owned) | Backup | Rule |
| --- | --- | --- | --- |
| Tutoring, hints, explanations | `aivo-tutor` (Qwen3.5-35B-A3B-FP8), escalating to `aivo-reasoner` (Qwen3.8-27B) | Anthropic `claude-opus-5-5` once track A is done; `anthropic/claude-sonnet-4-6` until then | Only for tenants in `AIVO_ANTHROPIC_FALLBACK_TENANTS`, with per-learner third-party AI consent. The `synthetic` traffic class must stay restricted to internal callers. |
| Lesson script generation and leveling | `aivo-tutor` -> `aivo-reasoner` | None. Production serves authored lessons. | D1: `hostedFallbackAllowed: false`. The staging test bridge (D7) is the only exception, staging only. |
| Homework chat | `aivo-tutor` | Anthropic, typed text only, through `homework_text_completion` | Owner policy 2026-10-25, amended by decision D2 option A on 2026-11-29: inside the hosted window, for tenants on the bridge or fallback list, with per-learner third-party AI consent. Otherwise a typed 503 with the reviewed cue. |
| Homework photos (OCR) | `aivo-vision` (not acquired) | None. The UI leads with typed entry (LJ-D4). | Children's photos never go to a hosted model. **Main violates this for test-bridge tenants (finding 5); track A fixes it.** |
| Handwriting | owned reader slot, `AIVO_HANDWRITING_PROVIDER=none` | Learner-confirmed answer (LJ-D6) | Never hosted |
| Narration (TTS) | `aivo-tts` on the media worker | local libflite in the render worker | Never hosted |
| Explainer video clips | `aivo-video` = Wan 2.2 (A14B + LightX2V 4-step), fallback LongCat-Video | The deterministic narrated slideshow | No hosted video. Clips are made ahead of time for the reserve, never on request. |

Anthropic does not generate video. The backup for video is the slideshow, which already works.

## 3. Track A: make the Anthropic backup safe and correct (hours)

These are code and config changes. They need no model acquisition.

| # | Change | Why | Where |
| --- | --- | --- | --- |
| A1 | Stop sending `thinking: {"type": "disabled"}` to Opus 5.5. Omit `thinking` (adaptive), set `output_config.effort` (`low` for tutoring turns), and size `max_tokens` to cover thinking. | On `claude-opus-5-5`, `disabled` returns 400 at every effort. The error is swallowed as `AnthropicFallbackUnavailable`, so a model bump would silently stop the backup. | `services/ai-svc/src/ai_svc/services/llm_gateway.py:207-231` |
| A2 | Move the legacy fallback from LiteLLM to the official SDK path the bridge already uses. That gives no sampling params, structured output through `output_config.format`, `stop_reason == "refusal"` checks, server-side `fallbacks: "default"` (beta `server-side-fallback-2026-07-01`), and streaming for large outputs. Then set `AIVO_ANTHROPIC_FALLBACK_MODEL` to `claude-opus-5-5`. | Production sends `temperature` to Sonnet 4.6, which 400s on API version 2026-10-21. LiteLLM's mapping of `response_format` and refusals for current models is unverified. | `llm_gateway.py:1341-1545`, `anthropic_test_bridge.py` |
| A3 | Remove the bridge OCR path. Photo reading must never call Anthropic, bridge tenant or not. Flip the test that asserts `served_by == "test_bridge"`. | LJ-D4 | `services/ai-svc/src/ai_svc/vision/aivo_ocr.py:145-210, 270-290`; `tests/test_anthropic_test_bridge.py:503-519` |
| A4 | Make the bridge's production guard read `NODE_ENV` as well as `ENVIRONMENT`/`AIVO_ENV`. | Production values set only `NODE_ENV`, so `AIVO_TEST_BRIDGE_ENABLED=true` would not be refused there. | `anthropic_fallback.py:208-209` |
| A5 | Pin the Anthropic SDK to an exact, tested version, and lock it. | `anthropic>=0.52.0` has no upper bound. The code passes `fallbacks`, `inference_geo` and `output_config`, which only recent versions accept. | `services/ai-svc/requirements.txt:7` |
| A6 | Put the tenant list in Vault `aivo-prod/ai` as `AIVO_ANTHROPIC_FALLBACK_TENANTS`, and confirm per-learner consent records exist. | With the fallback enabled, no tenant list and 0 owned bindings, ai-svc refuses to boot (B1). An empty list serves nobody. | Vault (operator) |
| A7 | Set `AIVO_ANTHROPIC_FALLBACK_OWNED_TIMEOUT_SECONDS` per surface, so a slow owned generation is not abandoned after 5 s once owned serving starts. | Staging owned runtime timeout is 150 s, but fallback-eligible tenants move to Anthropic after 5 s. | ai-svc values |

Done when:
- ai-svc tests cover A1 to A4, including one asserting no OCR request ever reaches Anthropic.
- One staging call per text surface succeeds on `claude-opus-5-5` with consent checked.
- `stop_reason: "refusal"` is handled.

## 4. Track B: owned text models into shadow on RunPod (one to two days of operator work)

Operator steps, in order. Each names its existing tool.

1. **RunPod access.** Fix the RunPod API path (502 from here) and confirm the account, quota and network volume in a region other than `US-TX-4`, so the fleet is not one failure domain.
2. **Images.**
   - Build and sign the vLLM runtime image, version 0.17.0 or later. `fleet.json` says v0.8.5 cannot load `qwen3_5_moe`. Use `model-serving-image-supply-chain.yml` and the balancer and proxy supply-chain workflows.
   - Record the digests: replace every `<set-me>` in `infra/runpod/fleet.json` and clear the HM-xx holds in `deployable-hold-register.json`.
3. **Compile and deploy.**
   - `python3 infra/runpod/scripts/release_target.py check --all`
   - `python3 infra/runpod/scripts/release_target.py compile --template infra/runpod/deployments/dual-model/<name>.json --environment staging --deployable --write`
   - `python3 infra/runpod/scripts/deploy.py sync --config <compiled> --execute`
4. **Gateway.**
   - Provision the `model-serving-workload-trust` ConfigMap and the `model-serving-svc-external` secret.
   - Run `node scripts/ci/check-model-serving-manifests.mjs --deployable`.
   - Run `kustomize build infra/k8s/overlays/model-serving/staging | kubectl apply --server-side -f -`.
   - Deploy model-serving-svc with `deploy-staging.yml` (dispatch with `git_sha`).
5. **Binding.**
   - Register the `aivo-tutor` and `aivo-reasoner` bindings with `POST /internal/deployments` at `shadow`, using real ids and digests. The contract refuses PLACEHOLDER and all-zero values.
   - Run `.github/workflows/model-production-readiness.yml` with `run_serving_gate`.
6. **Shadow traffic.**
   - Learners stay on the backup.
   - `/shadow-invoke` mirrors synthetic turns.
   - Measure latency, `pii_leakage` and `curriculum_grounding` against the signed evaluation.
7. **Lifting the ceiling.** Lifting `aivo-tutor` above `shadow` needs a new signed verdict set (`serving_ceiling.py:109-113`). After that comes canary, on the empty canary allowlist plus a signed roster. Then a reviewed change removes the id from `AIVO_MODEL_KILL_SWITCH`. Move up the rollout ladder in order: `internal_eval` -> `shadow` -> `staff_synthetic` -> `pilot_tenants` -> `percentage` -> `ga`. The backup stays on throughout.

Omni-Edu stays out: its license is unverified, `sourceRevision` is null and educator review is 0/44.

## 5. Track C: `aivo-video` from candidate to reserve clips (one to two weeks, gated)

The chosen model is Wan 2.2, under Apache-2.0 with no revenue cap, no territory limit and no claim on outputs:

- Wan2.2-I2V-A14B, used when an approved first frame exists;
- T2V-A14B, used otherwise;
- TI2V-5B, the draft tier;
- the LightX2V 4-step LoRA.

The fallback is LongCat-Video (MIT). HunyuanVideo is rejected because its license excludes the EU and UK. LTX-2.x is restricted: organizations above USD 10M in revenue need a paid license.

**Already on `claude/cool-dirac-sci3yr` (`a9be247fd`):**

- the corrected and new candidate records;
- the video validator (`model_stack_intake.py validate-video`), with diffusion-only hardware profiles, a license screen that is never a legal review, and fail-closed serving rules;
- `aivo-video` in `owned-role-split.json` as `unacquired`, with no hosted fallback and outside every text chain.

**Remaining, in order:**

1. **Acquire.** Quarantine-fetch the four repos, then pin 40-character SHAs and record the license and NOTICE digests. That covers Wan2.2-I2V-A14B, T2V-A14B, TI2V-5B and LightX2V Wan2.2-Lightning, plus the UMT5-XXL text encoder. Acquisition must first accept diffusers subfolders: `weights_validation.py:159` rejects any path with `/`. Take the safetensors only, never `.pth`.
2. **Review.** Legal review confirming US, EU and UK commercial K-12 use. Then the 4-rung ladder under `ml/approvals/wan-video/`. Exclude the LightX2V evaluation prompts (CC BY-NC).
3. **Family alias.** Add `aivo-video`, and the missing `aivo-image`, to:
   - `model-plane.ts`, then regenerate the schemas and the golden corpus;
   - the gateway `contracts.py`;
   - `scripts/ci/model-production-readiness.mjs`;
   - `example_contract.py`;
   - a new migration `0471` (with `down/` and the journal) that re-asserts the binding CHECK;
   - `MODEL_FAMILY_PLAN.md`;
   - the fixtures listed in the audit, section 2.4.
4. **GPU video worker.** Add `docker/Dockerfile.video-worker`. The media worker is CPU-only torch. Pin diffusers at a version with Wan 2.2 support, and add a `ci/components.json` entry with its prerequisites. Helm values go in staging first: one H100 80 GB (or an L40S with FP8), with node affinity.
5. **Async path.**
   - The chain is render worker, then ai-svc, then gateway `aivo-video`, then the video worker, the same as TTS.
   - Every existing deadline is too short for a 26-72 s shot: 30 s in ai-svc, 30 s at the gateway, 60 s in the media worker. Make clip generation an ahead-of-time job, with raised deadlines on that route only.
   - Add the worker host to `AIVO_MODEL_EGRESS_ALLOWLIST`. Start with `aivo-video` held in `AIVO_MODEL_KILL_SWITCH`.
6. **Gates.**
   - Implement the four hooks in `packages/lesson-media-render/src/generated-clips.ts`: frame safety, no realistic children's faces, OCR rejection of rendered text, and WS9 vision review.
   - Add templated prompts and a prompt guard.
   - Add a photosensitivity check (WCAG 2.3.1) and C2PA signing.
   - Replace the in-memory clip store and budget tracker with durable ones.
7. **Render worker.** Pass `explainerMode` and `approvedClips` at `explainer-render-worker.ts:278`, and make `IMPLEMENTED_EXPLAINER_MODES` truthful.
8. **Measure on RunPod.** Measure seconds and cost per 5 s shot. Today's figures are estimates only: about 26 s and about $0.02 per 480p shot on an H100 with 4 steps, and about $0.13 for a 30 s segment. Budget twice that for rejected takes. Clips are generated once per lesson and cached, not per learner.

Until step 8 passes, every video lesson ships as the slideshow. Production also needs the render worker's production values file, which does not exist yet. The `AIVO_FEATURE_LESSON_EXPLAINERS` flag is for an owner to flip.

## 6. Who has to sign what

| Gate | Owner | Blocks |
| --- | --- | --- |
| Vault tenant list and consent confirmation (A6) | Privacy lead and platform operator | Backup serving anyone |
| RunPod account, images, digests (B1-B3) | ML platform engineer | Any owned serving |
| Gateway trust ConfigMap and secrets (B4) | Platform operator | Owned serving |
| New signed verdict set for the tutor ceiling (B7) | ML safety and release authority | Owned serving above shadow |
| Wan 2.2 and LongCat legal review (C2) | Legal reviewer | Video acquisition |
| 4-rung ladder for `wan-video` (C2) | Security, legal, educational, release | Staging pod binding |
| Clip gate qualification (C6) | ML safety engineer | Any generated clip in a lesson |

## 7. Rollback

- **Owned text:** add the id back to `AIVO_MODEL_KILL_SWITCH`, or use the registry kill-switch lever (`POST /internal/kill-switch`). Learners fall to the backup at once.
- **Backup:** set `AIVO_ANTHROPIC_FALLBACK_ENABLED=false`, or remove the tenant from the Vault list. Owned-only surfaces are unaffected.
- **Video:** keep `aivo-video` in the kill switch, or set `AIVO_LESSON_EXPLAINER_MODE=deterministic_video`. Lessons keep the slideshow.
- **Whole AI plane:** `AIVO_AI_KILL_SWITCH`.
