# Red-team review: adaptive lesson generation

Branch reviewed: `release/completeness` at `eae6867eb` (72 commits ahead of `main`). All paths are repository-relative. Every finding below was traced to executable code or deployment config. Documentation claims were not accepted on their own.

## 1. Verdict

The platform has most of the plumbing for the intended design, but in production it does not deliver it. Four facts dominate:

1. **Production does not generate lessons.** `AIVO_LESSON_SCRIPT_MODE: "authored_only"` is pinned in `infra/helm/aivo-service/values-production-learning-svc.yaml:42`, in staging, and in `infra/k8s/base/enterprise/feature-flags-configmap.yaml:113`. `AIVO_FEATURE_GENERATED_LESSONS` is `"false"` (same configmap, `:102`). Learners get authored or deterministically compiled content.
2. **No owned model can serve learners.** `docs/aivo-model-program/MODEL_PROGRAM_TRUTH.json:107` records `activeTrafficBindings: 0`. `servingPlaneStatus` is `BLOCKED_REAL_ENV`. The serving ceiling caps `aivo-tutor` and `aivo-reasoner` at shadow traffic. The only live inference is a hosted fallback to `anthropic/claude-sonnet-4-6`, labelled "Temporary investor-demo bridge" (`infra/helm/aivo-service/values-production-ai-svc.yaml:60-64`).
3. **Placement is miscalibrated.** A grade-7 learner who works at grade-4 math is placed at grade 6, not grade 4. The served `delivery-policy/1` reads an absolute grade-ladder θ as if it were an offset from the enrolled grade. The code says so itself (`packages/scoring/src/delivery-level.ts:347-350`, `:387-390`). The corrected policy v2 exists but is only computed in shadow, and `AIVO_DELIVERY_POLICY` is set nowhere in `infra/`.
4. **There is no generated video.** `packages/lesson-media/src/types.ts:258-264` states that generated clips are not implemented. The FFmpeg slideshow renderer is built in CI but never deployed. Explainers are flag-off.

| Requirement | Status in production | Core reason |
| --- | --- | --- |
| Baseline sets a per-subject functional level | Partial | Pipeline works per subject, but policy v1 places learners too high |
| Level persisted and read by lesson planning | Working | Silent fallbacks to the enrolled grade when placement is missing |
| Grade-7 material brought down to grade-4 presentation | Not delivered | LLM path is off; certified authored variants table has no rows; authored mode serves lower-grade skills instead |
| Gradual ramp toward the enrolled grade | Partial | Rules exist, but every step needs parent approval, and "on grade" is not grade-aware |
| Generated video lessons | Missing | No video model; slideshow worker not deployed; flags off |
| Multiple lesson types | Partial | 14 step kinds render; no story or game type; `video`/`audio` activity types have no renderer |
| Lessons follow the IEP and learning profile | Partial, generation off | Profile and IEP reach the prompt; accommodations are prompt text only, not verified in output |
| One Learning Studio shell for every lesson | Not true | At least four renderers with different gates |
| Lessons prepared 2-3 ahead in the learner's tenant | Code exists, inert | Reserve never fills under `authored_only`; RLS not forced; not reachable offline |

## 2. Findings

### 2.1 Baseline and placement

- **Chain (working):** `POST /api/baseline/:learnerId/finalize` (`services/assessment-svc/src/routes/baseline-run.ts:2416`) → `finalizeBaselineSession` (`services/assessment-svc/src/services/baseline-finalizer.ts:492`) → `applyBaselineDeliveryLevel` (`services/assessment-svc/src/services/curriculum-alignment.ts:564`) → `deliveryLevelsFromThetas` (`packages/scoring/src/delivery-level.ts:559`). Output is a per-subject θ and `delivery_levels` with honest status labels.
- **Miscalibration (confirmed):** the bank ladder is `b = (grade − 4) · 0.55`, and v1 boundaries are `[0.4, −0.3, −1.0]` relative to enrolled (`delivery-level.ts:237-245`). A grade-7 learner with grade-4 ability has θ ≈ 0, which gives offset 1, so the learner is delivered at grade 6. v1 also caps the drop at three bands, so it can never place a grade-7 learner below grade 4. `projectOperationalBandV2` (`:395`) fixes this and is served only when `AIVO_DELIVERY_POLICY=2`.
- **Silent fallbacks:** subjects with too few items are backfilled to the enrolled band (`curriculum-alignment.ts:440`). In `packages/pedagogy/src/adaptive/grade-target.ts`, deferred placement (`:69-77`), alignment without placement (`:151-155`) and no alignment (`:157-164`) all fall back to the enrolled grade.
- **Write failure:** a failed write is treated as non-fatal (`curriculum-alignment.ts:672`). It is unverified whether finalize still commits when it returns `write_failed`.

### 2.2 Transforming enrolled-grade material down

- The intended behaviour exists only in the LLM prompt: "Aligned to {grade_target} grade objectives / Delivered at {delivery_level} comprehension level" (`services/ai-svc/src/ai_svc/services/prompt_builder.py:1129-1130`). That path is off.
- Under `authored_only`, the sequencer walks skills between the delivery and enrolled bands, lowest first (`services/learning-svc/src/services/skill-sequencer.ts:239-266`). It serves grade-4 skills labelled as bridges (`adaptive-lesson-planner.ts:669-680`). That is remediation with lower-grade content, not grade-7 content presented at grade 4.
- The certified-variant gate that would re-level a grade-7 skill (`services/learning-svc/src/routes/lesson-shell.ts:4639-4700`, `content-variant-gate.ts:107`) depends on `authored_variant_certifications`. The repo's own red-team doc reports 0 rows for it, and no seed inserts any. A readability breach with no variant produces a refusal (`content_variant_unavailable`).
- `packages/level-transforms` is a communication-modality ladder (STANDARD to PRE_SYMBOLIC), not a grade transform.
- Even with the LLM path on, a bridge lesson sends the grade-4 skill title as the topic while `grade_target` is 7. The prompt contradicts itself.

### 2.3 Difficulty ramp

- **Chain:** mastery signals (`lesson-shell.ts:9449`) → `buildUpwardDeliveryCandidates` (`services/recommendation-svc/src/services/progression-candidates.ts:245`) → parent approval → apply (`apply-persistence.ts:458-561`).
- **Rules:** a step up needs at least 3 skills at score ≥ 0.65 and confidence ≥ 0.6. A step down needs 3 weak sessions and has a 14-day cooldown.
- **Gaps:**
  - Nothing steps up without an adult approving.
  - `masteryLevelFromScore` returns `on_grade_level` for any score ≥ 0.65 (`packages/scoring/src/mastery.ts:22`). Mastering grade-3 skills can therefore count as "on grade".
  - The ramp reads raw `learners.curriculum_alignment` (`lesson-shell.ts:8930`, `:9459`), not the governed overlay the planner uses.
  - `AIVO_MASTERY_MODEL_ENABLED` is unset in production.

### 2.4 Models provisioned

| Task | Production behaviour |
| --- | --- |
| Lesson generation | Chain `aivo-tutor,aivo-reasoner` (`values-production-ai-svc.yaml:117`), neither servable; generation off anyway |
| Tutoring | Owned plane refuses; after a 5 s owned timeout every turn goes to Anthropic (`services/ai-svc/.../llm_gateway.py:1000-1120`) |
| TTS | `owned` provider routes to `aivo-tts`, which is not in `AIVO_SELF_HOSTED_MODELS`, so it raises `owned_media_model_unconfigured` |
| Image | `aivo-image` only; `BASELINE_IMAGE_GEN_ENABLED` unset |
| Video | No model, no deployed renderer |
| Media worker | `ml/runtime/media_worker.py` has code and tests only; no image or manifest |

**Risks:**

- Every tutoring prompt carrying learner context goes to a third party after 5 s of wasted latency.
- `AIVO_ANTHROPIC_FALLBACK_TENANTS` is unset, so all tenants are eligible.
- The per-learner third-party-AI permission check runs only when `routing.learner_ref` is set and `hosted_allowed` is not `True` (`llm_gateway.py:1099-1104`). A caller that omits the ref skips the check.
- RunPod `fleet.json` uses `<set-me:…>` placeholders. Deployment ids in `dual-model-pools.yaml:199`, `:323` are `PLACEHOLDER`.

### 2.5 Video and lesson types

- **Video:** the slideshow mp4 renderer is at `packages/lesson-media-render/src/render.ts` and uses FFmpeg with libflite in English only. Its worker `docker/Dockerfile.explainer-render-worker` has no Helm or k8s deployment. `AIVO_LESSON_EXPLAINER_MODE` is unset, so it defaults to `storyboard_only`. `AIVO_FEATURE_LESSON_EXPLAINERS` is `"false"`. If someone sets video mode today, render jobs queue forever and the UI shows "pending" indefinitely.
- **Lesson types:**
  - `STEP_KINDS` (14 kinds, `packages/lesson-shell/src/types.ts:99-119`) render on web and mobile.
  - Generated activity templates exist but are never served.
  - Visual models (number line, fraction area, tape diagram) are deterministic.
  - There is no story, narrative or game lesson type.
  - The content-pack `video` and `audio` types (`packages/content-pack/src/types.ts:72`) have no renderer.

### 2.6 IEP and learning profile

- **Reaching the prompt (working):** `services/learning-svc/.../generation-learner-context.ts:281-385` reads approved IEP goals and accommodation tokens through an allow-list. `lesson_shell_activities.py:924-981` builds the profile block, and `prompt_builder.py:1243-1245` appends "Apply these accommodations".
- **Output enforcement:**
  - The Learning Studio enforces response mode, choice cap and English-only reading demand.
  - In the lesson shell, readability is a soft gate that never blocks (`services/learning-svc/src/services/grounding-gates.ts:24-27`).
  - Individual accommodations such as read-aloud, extended time and large print are never verified in the output.
- **Fail-open paths (confirmed):**
  - `lesson-studio-plan.ts:421-423` catches any error from building learner context and sets it to `null`. The fail-closed check two lines below only tests `learnerContext?.iep.state === "unavailable"`, so a thrown error generates a lesson with no IEP at all.
  - The lesson shell generates anyway when the IEP is unavailable: "Write from the profile above" (`lesson_shell_activities.py:970-974`). That un-accommodated lesson can be cached and stored in the reserve.
  - With no learner name on record, every goal statement is silently dropped (`iep-goal-summary.ts:178`).
- **Not wired into generation:**
  - IEP modifications and related services.
  - `@aivo/executive-function`.
  - The interest theme in the Learning Studio (set to `null`, `lesson-studio-plan.ts:416`).
- **Injection and privacy:**
  - Injection screening uses English regexes, so a Spanish or politely paraphrased instruction in goal text passes.
  - Name redaction uses only `learners.name`. Nicknames, sibling names and school names in goal text reach the hosted model.

### 2.7 Learning Studio shell

There is no single shell. Lessons render through:

- `LessonShellClient` (`apps/web/src/components/learner/stage/LearnerStageHost.tsx`)
- `KStageClient` for kindergarten
- `StudioSequenceClient` (`apps/web/src/components/learner/studio/StudioSequenceClient.tsx`)
- the homework screens

Mobile mirrors this split. The lesson-shell and Learning Studio pipelines apply different gates to the same learner. For example, an unavailable IEP is refused in the Studio but generated anyway in the shell.

### 2.8 Lookahead reserve

- **Exists:**
  - Table `lesson_reserve_items` (`packages/db/drizzle/0453_lesson_reserve_items.sql`).
  - Depth is in school days per tutor: `RESERVE_TARGET_DAYS = 3`, `RESERVE_MIN_DAYS = 2` (`services/learning-svc/src/services/lesson-reserve.ts:80-81`).
  - Fill runs after each claim and nightly. A claim happens after an 8 s fresh-generation deadline, using `FOR UPDATE SKIP LOCKED`.
- **Inert in production:** under `authored_only` the reserve never fills (`lesson-studio-reserve.ts:96`), and the sweep invalidates every ready row (`lesson-reserve.ts:858-860`).
- **Tenant isolation:**
  - The migration enables RLS but does not `FORCE` it (`0453…sql:77-81`).
  - The reserve code never calls `withTenantContext`.
  - The cross-tenant sweep sets no tenant.
  - Isolation therefore rests on app-level `tenant_id` predicates alone. If the service moves to the `app_runtime` role, fill and sweep would silently see zero rows.
- **Invalidation:** the sweep only reacts to profile-revision changes. Rows made stale by an IEP amendment stay "ready" until a claim.
- **Coverage:**
  - The reserve covers model failure only. It still needs learning-svc, Postgres and the IEP read.
  - Mobile offline packages are an admin-authored catalog, and `apps/mobile/src/lib/offline.ts:9-11` disclaims offline play. A learner whose device loses connectivity or whose backend is down gets nothing.

## 3. Remediation guideline

### 3.1 Rules for whoever fixes this

1. **Do not flip production flags to make the product "work".** Flags such as `AIVO_LESSON_SCRIPT_MODE`, `AIVO_DELIVERY_POLICY` and `AIVO_ANTHROPIC_FALLBACK_ENABLED` sit behind certification and psychometric gates for a reason. Engineers build the code and the evidence; named owners flip flags.
2. **Fail closed toward safe content, never toward generic content.** If the IEP, the placement or the model is unavailable, serve a previously certified lesson for this learner, or say plainly that none is available. Never quietly produce an un-accommodated lesson.
3. **One contract, many renderers.** Every lesson type is the same `LessonEnvelope` with the same gates, whichever surface renders it.
4. **Prove each requirement with an end-to-end test on a fixed persona,** not with unit tests of isolated modules. The persona: enrolled grade 7, math functioning at grade 4, ELA on grade. IEP with read-aloud and extended time. Interest in soccer. Spanish-speaking parent.
5. **Keep learner data minimal and inside the tenant.** No learner context goes to a hosted model without an enforced per-learner consent check that cannot be skipped by omitting a field.

### 3.2 Product decisions (recorded 2026-11-27)

| # | Decision | Recorded answer | What it means for the fix |
| --- | --- | --- | --- |
| D1 | Which model generates lessons | Owned open-weight combination: Qwen plus Omni-Edu | Lessons are generated on self-hosted models. The Anthropic fallback is a temporary bridge to retire. Outside the interim test bridge (D7, Prompt T0), it must never generate lessons. |
| D2 | Corrected placement level | Applies to every subject (math, ELA, science and others). A placement change needs parent consent and is applied automatically on AIVO's side once the parent approves. | Serve `delivery-policy/2` per learner, per subject, through a parent-consent recommendation. No change applies without approval, and none needs any further manual step after it. |
| D3 | Raising difficulty | Parents, teachers and designated caregivers see the recommendation. Who approves depends on how the learner is enrolled: through a district account, a teacher or a parent; through a family or sponsored subscription, a parent or any designated caregiver. | Step-up and step-down recommendations are visible to all three roles. The first valid approval applies automatically. |
| D4 | Video lessons | Both narrated slideshow and true AI-generated video | Deploy the slideshow renderer now. Provision an owned open-weight video model as a second track, with its own budget and safety gate. |
| D5 | Lookahead unit | Lessons | Reserve depth is counted in lessons: target 3, minimum 2, per learner per subject. |

**D3 approval rule (recorded 2026-11-27), mapped to the data model:**

| How the learner is enrolled | Data model | Who can approve a difficulty change |
| --- | --- | --- |
| District account | `tenants.type` = `B2B_DISTRICT` or `B2B_SCHOOL` | A teacher assigned to this learner, or a parent |
| Family subscription | `B2C_FAMILY` | A parent, or any caregiver designated for this learner |
| Sponsored subscription | `B2B_NONPROFIT` or `B2B_FOUNDATION`, or `sponsorshipType` = `enterprise` on a family tenant (`packages/billing-entitlements/src/plans.ts`, `stored-plan.ts`) | A parent, or any caregiver designated for this learner |

The enum is in `packages/db/src/schema/enums.ts:44`.

**Further D3 rules (confirmed 2026-11-27):**

- **Scope of the rule.** It governs difficulty step-ups and step-downs only. A placement change from the corrected baseline (D2) still needs parent consent in every enrollment type.
- **Assignment.** "Teacher" means a teacher with an active assignment to this learner, not any teacher in the district. "Caregiver" means one with an active designation for this learner. Therapists, administrators and facilitators can see a recommendation when their role already grants access, but cannot approve.
- **Three responses.** Each approver can do one of three things, and can attach context to any of them:
  - **Approve.** The recommendation applies as proposed.
  - **Approve with variation.** The approver keeps the direction of the change but adjusts it within limits:
    - a smaller step: part of a band, applied as a presentation-level or scaffold change rather than a band change;
    - a later start: after a date, or after N more lessons;
    - a narrower scope: one subject or skill strand instead of all;
    - the same level with added supports.

    A variation can never be larger than the recommended step. It can never move in the opposite direction, and it can never exceed the stretch limit (at most one band above enrolled). Anything outside these limits is refused with a reason.
  - **Decline.** The learner stays at the current level.
- **Conflicts.** The first decision applies.
  - If someone has already approved, with or without variation, a later decline does not undo it. The decline and its context are recorded and shown to the other approvers.
  - If the first response is a decline, the recommendation closes and the learner stays at the current level. Later approvals of that closed recommendation are refused, and the system may raise a new recommendation when fresh evidence arrives.
  - No role has a veto.
- **Context.** What an approver writes is shown to the other approvers and stored in the audit log.
  - It is never passed verbatim to a lesson-generating or review model, because it is free text that can carry personal details or instructions.
  - If context should shape lessons, the approver picks from structured options (for example "more visual support" or "shorter sessions"). Only those structured values reach generation.
  - Free text is screened and length-limited, and it is subject to the tenant's retention rules.
- **Learners in two contexts.** For a learner with a district enrollment and a family subscription, the tenant whose lessons are being adjusted decides which rule applies.

**Red-team notes on these decisions:**

- **D1:** Omni-Edu is not yet usable. `ml/model-stack-candidates/omni-edu-9b.json` and `omni-edu-27b.json` record it as `challenger_pending_acquisition`. Both records show `sourceRevision: null`, `weightLicenseRecord.licenseId: "unverified_pending_acquisition"` and no learner serving aliases. The weights come from a personal Hugging Face account (`hf:lhpku20010120/...`), so license, provenance and revision pinning must be settled before any learner traffic. `infra/runpod/model-stack-2026-11/trial-plan.json` is `HOLD_PENDING_LIVE_GATES` with `enrollmentGateOpen: false`. A read-only RunPod API check from this session on 2026-11-27 returned HTTP 502, matching `docs/release/2026-11-24-model-serving-endpoint-check.md`. No live deployment could be confirmed.
- **D2:** the v2 grade ladder is authored, not field-calibrated (`delivery-level.ts`, `BASELINE_CORE_V2_GRADE_LADDER`). Parent consent makes the change legitimate. It does not make the measurement accurate. Calibrate the ladder on real responses before scale.

**D6 (recorded 2026-11-27): no per-lesson human review.** An automated red-team review agent checks every lesson in place of human review. Humans move to the system level: they label a calibration set once, audit a sampled stream, and handle escalations. They do not see individual lessons before learners do.

**Red-team notes on D6:**

- **Where it plugs in.** `services/learning-svc/src/services/lesson-studio-review.ts` already runs 13 deterministic checks. It reserves a `second_review` check id that nothing fills. It also records seven things it cannot judge, in `LESSON_STUDIO_REVIEW_NOT_JUDGED`:
  - `objective_teaching_quality`
  - `unkeyed_subject_accuracy`
  - `paraphrased_disclosure`
  - `unkeyed_order_solution`
  - `age_register`
  - `transfer_novelty`
  - `resource_content_accessibility`

  The agent's scope is that list, plus the accommodation checks from WS4.
- **Independence is the whole point.** A reviewer that shares the generator's model, prompt or reasoning repeats the generator's mistakes. Use a different model family from the one that generated the lesson: Qwen reviews Omni-Edu output and Omni-Edu reviews Qwen output. First check whether Omni-Edu is fine-tuned from Qwen. If it is, the two share failure modes, and a third reviewer model or stronger deterministic checks are needed.
- **Without calibration the agent is unproven.** Its agreement with qualified educators has to be measured on a labelled set before it replaces them, and re-measured whenever either model changes. This is one-off and periodic human work, not per-lesson work.
- **Existing gates that name human review must be changed deliberately, not bypassed.** These include:
  - `services/learning-svc/src/routes/content-reviews.ts`: one human reviewer's decision per record;
  - the qualified human review of E1/E2 instructional content (`services/learning-svc/src/index.ts:167`);
  - `authored_variant_certifications`;
  - `ml/evals/model-stack-2026-11/educator-review-records.json`.

  Each needs a policy change that names the agent as the reviewer of record. Keep the audit trail.
- **Public claims.** Lessons reviewed only by the agent must not be described anywhere as "educator-reviewed". Check `packages/public-claims-registry`.

### 3.3 Workstreams, in order

| WS | Goal | Depends on |
| --- | --- | --- |
| WS1 | Correct placement and a working, grade-aware ramp | D2, D3 |
| WS2 | Real enrolled-grade-to-functional-level transform, in both generated and authored modes | WS1 |
| WS3 | A model path that can actually serve generation, with consent enforced and no dead latency | D1 |
| WS4 | IEP and profile enforced in the output, fail-closed everywhere | WS2 |
| WS5 | One Learning Studio contract with one gate set | WS4 |
| WS6 | Lookahead reserve that fills in every mode, isolated per tenant, available offline | WS3, WS5, D5 |
| WS7 | Video and new lesson types | WS5, D4 |
| WS8 | Release gate: the persona test runs green in staging with production flags | all |
| WS9 | Built-in red-team review agent replaces per-lesson human review | WS3, WS4, D6; WS2, WS6 and WS7 depend on it |

### 3.4 Acceptance criteria for the whole program

- The persona's baseline places math at grade 4 and ELA at grade 7, each with a sufficient-evidence status.
- The persona's first math lesson targets a grade-7 standard. Its text is at grade-4 readability, with grade-4 scaffolds that bridge toward the grade-7 objective. Every read-aloud and extended-time accommodation is verifiably present in the rendered lesson.
- After the persona masters skills at the delivery level, the next lessons raise the presentation level by one step, by the D3 rule, and the step is logged.
- With the model provider unreachable and the device offline, the persona can still open at least two personalised lessons (D5 minimum; target three) from encrypted local storage.
- Under the D4 definition, at least one lesson includes a playable video with captions, in the learner's language where TTS supports it.
- No learner context leaves the tenant without a recorded consent check.
- Before owned models are live, every criterion above can be shown in staging on a test-bridge tenant (decision D7), with every model output labelled `served_by: test_bridge`.

### 3.5 Interim Anthropic test bridge (decision D7, recorded 2026-11-27)

**Decision:** until the owned Qwen and Omni-Edu roles go live, an Anthropic model serves as a **test bridge**. Every model-backed part of the platform can then be exercised end to end: tutoring, Homework Helper (including photo reading), lesson generation, leveling variants, the review agent and calibration.

**What D7 changes elsewhere:**

- **D1 still holds.** Owned models are the target. The bridge is temporary, switchable per tenant, and retired by the per-tenant cutover in WS3.
- **The bridge is scoped.** It is on in staging, and in production only for allow-listed test and pilot tenants. It is never a silent default for real families.

**Red-team notes on D7:**

- **ai-svc does not boot with production config today.** The fallback is enabled with an empty `AIVO_ANTHROPIC_FALLBACK_TENANTS` and no owned binding (`services/ai-svc/src/ai_svc/services/anthropic_fallback.py:197`, called from `main.py:210`). The bridge must supply explicit test-tenant ids from Vault.
- **Lesson generation is blocked three times over:**
  - lesson-generation purposes are excluded from the Anthropic fallback (`is_lesson_generation_purpose`);
  - learning-svc is pinned to `authored_only`;
  - the Learning Studio hard-refuses generation in production-like environments.

  Testing generation needs an explicit, environment- and tenant-scoped test mode. It must not remove those guards for everyone.
- **ai-svc calls models through LiteLLM** (`services/ai-svc/src/ai_svc/services/llm_gateway.py`). The production fallback id is `anthropic/claude-sonnet-4-6`, an older model.
  - Put the bridge behind the existing gateway interface, using the official `anthropic` Python SDK and the Messages API.
  - This avoids depending on LiteLLM's coverage of current request parameters: adaptive thinking, `output_config.effort`, structured outputs, refusal fallbacks and `inference_geo`.
  - On current models, `temperature`, `top_p` and `top_k` are rejected, and on API version `2026-10-21` they return 400 on every model. Assistant prefill and forced `tool_choice` also return 400.
- **Model.** Default every bridge role to `claude-opus-5-5`, configurable per role. The owner may choose `claude-sonnet-5-5` or `claude-haiku-5-5` for cost on specific routes after measuring quality; that is their call.
- **Data.**
  - Use synthetic personas and consented pilot families only.
  - The per-learner third-party consent check must pass.
  - Send minimum context, with no names or goal text in reviewer calls.
  - Set `inference_geo` to `"us"`.
  - Confirm the Anthropic agreement and the published subprocessor list cover this use.
- **Review agent independence.** During testing, generator and reviewer are both Anthropic models, which breaks the WS9 different-family rule.
  - Verdicts produced this way are marked `test_bridge`. They are valid for testing but never count toward certification or calibration sign-off.
  - Run the reviewer with a different prompt and with no access to the generator's output rationale.
- **Labelling.** Every response, lesson, variant and verdict records provider, model id and `served_by: test_bridge`. Admin and QA views show it. Public claims must not call bridge output "owned AIVO models".

## 4. Fix prompts

Each prompt is written to be pasted into a fresh coding-agent session on this repository. Each one stands alone. Run Prompt T0 first, so every later prompt can be tested end to end against a live model.

### Prompt T0: interim Anthropic test bridge

```
You are working in the AIVO monorepo on branch release/completeness. Goal: until the owned Qwen
and Omni-Edu models go live, an Anthropic model can serve every model-backed feature so the platform
can be tested end to end: tutoring, Homework Helper (including photo reading), lesson generation,
leveling variants, the red-team review agent and its calibration. Do it in staging and for
allow-listed test and pilot tenants only, clearly labelled, and switchable off per tenant (decision
D7 in docs/redteam-adaptive-lesson-generation-2026-11-27.md section 3.5).

Facts established (verify first):
- ai-svc refuses to boot when AIVO_ANTHROPIC_FALLBACK_ENABLED=true, AIVO_ANTHROPIC_FALLBACK_TENANTS
  is empty, and no owned model has an active traffic binding
  (services/ai-svc/src/ai_svc/services/anthropic_fallback.py ~197, called from main.py ~210). An
  empty tenant list denies every tenant (~71-82).
- Lesson-generation purposes are excluded from the fallback (is_lesson_generation_purpose,
  anthropic_fallback.py ~51, ~71).
- learning-svc is pinned to AIVO_LESSON_SCRIPT_MODE=authored_only
  (infra/helm/aivo-service/values-production-learning-svc.yaml:42 and staging). The Learning Studio
  refuses generation in production-like environments
  (services/learning-svc/src/services/lesson-studio-generation.ts ~181-183).
- ai-svc calls models through LiteLLM (services/ai-svc/src/ai_svc/services/llm_gateway.py; litellm
  in services/ai-svc/requirements.txt). The production fallback model is
  anthropic/claude-sonnet-4-6 (values-production-ai-svc.yaml ~60-66); staging uses claude-opus-5.

Do:
1. Bridge provider. Behind the existing gateway interface, add an Anthropic provider that uses the
   official `anthropic` Python SDK (Messages API), not LiteLLM, for bridge traffic.
   - Model per role from config. Default every role to `claude-opus-5-5`: tutor, homework,
     lesson_generation, leveling, reviewer, vision_ocr.
   - Use adaptive thinking (omit `thinking`) and set `output_config.effort` explicitly per role
     (Opus 5.5 defaults to medium). Start with low for tutor chat and medium for generation and
     review, then measure before raising.
   - Do not send temperature/top_p/top_k, assistant prefill, or forced tool_choice (all return
     400 on current models). Use structured outputs (`output_config.format`) where the gateway
     expects JSON.
   - Stream long generations. Use prompt caching for stable system prompts.
   - Always check `stop_reason` before reading content. Handle `refusal` with the server-side
     fallback (`betas=["server-side-fallback-2026-07-01"]`, `fallbacks="default"`) and log
     `stop_details.category`.
   - Set `inference_geo="us"`. Use the SDK's typed errors and retries.
   - Read the key from the existing secret (ANTHROPIC_API_KEY via ai-common-secrets). Never put it
     in values files.
2. Scope and switch. Add AIVO_TEST_BRIDGE_ENABLED and AIVO_TEST_BRIDGE_TENANTS (from Vault),
   separate from the legacy fallback variables.
   - The bridge serves only listed tenants, in staging or production. A per-tenant cutover list
     sends a tenant back to owned roles.
   - Replace the boot refusal with: boot when the bridge has a non-empty tenant list or an owned
     binding is active; otherwise refuse with the existing message.
   - Add a per-tenant daily cost cap and a kill switch that degrade to the deterministic fallback,
     with an alert.
3. Purposes. In bridge mode only, allow lesson_generation and leveling purposes for bridge
   tenants. Everywhere else, keep is_lesson_generation_purpose excluded.
4. Generation test mode. Add AIVO_LESSON_SCRIPT_MODE=llm_test_bridge to learning-svc.
   - It generates through ai-svc for bridge tenants and serves authored lessons for everyone else.
   - It falls back to the reserve, then authored, on failure.
   - It is allowed in staging and in production for bridge tenants only.
   - The Learning Studio certification check accepts a `test_bridge` certification record for
     bridge tenants, and only for them.
   Do not change the production default (authored_only).
5. Consent and data.
   - Every bridge request with learner context must carry learner_ref and pass the per-learner
     third-party consent check, with no bypass.
   - Send minimum context. Reviewer calls carry no names or goal text.
   - Seed synthetic personas for test tenants, including the WS8 persona (grade 7, math at grade
     4, IEP with read-aloud and extended time, interest in soccer, Spanish-speaking guardian).
6. Labelling. Record provider, model id and served_by=test_bridge on every response, generated
   lesson, variant, reserve item and review verdict.
   - Show a "Test model" badge in admin and QA views.
   - Review-agent verdicts from the bridge are marked test_bridge and never count toward
     certification or calibration sign-off, because generator and reviewer share a model family.
   - Run the reviewer with its own prompt and without the generator's rationale.
7. Vision. Route Homework Helper photo reading and IEP photo/scan uploads through the bridge's
   image input for bridge tenants. Keep OCR_SVC_URL as the owned target.
8. Health and evidence.
   - Add a smoke script (scripts/smoke/test-bridge.mjs or the repo's convention) that, for a
     bridge tenant, runs one tutor turn, one homework photo, one generated lesson, one leveling
     variant and one review verdict, and prints provider, model, latency, tokens and cost.
   - Add an ops dashboard panel for bridge traffic, refusals, errors and spend per tenant.
9. Docs. Add docs/runbooks/test-bridge.md: how to enable it for a tenant, how to cut a tenant over
   to owned models, how to turn it off globally, and what bridge labels mean. Update
   ANTHROPIC_FALLBACK_RETIREMENT.md to cover the bridge.
10. Tests:
   - ai-svc boot matrix (bridge on/off, tenants empty/set, owned binding 0/1);
   - purpose gating (generation allowed only for bridge tenants);
   - consent refusal without learner_ref;
   - no sampling parameters in bridge requests;
   - refusal handling;
   - labelling present on every artifact;
   - the cutover list returns a tenant to owned routing.

Done when: in staging, the smoke script passes for a bridge tenant; a non-bridge tenant gets
authored lessons and no Anthropic traffic; ai-svc boots with production values plus a test tenant
list; and turning the bridge off returns every tenant to its pre-bridge behaviour.
```


### Prompt WS1: placement and ramp

```
You are working in the AIVO monorepo on branch release/completeness. Goal: the baseline must place
each learner at their true functional level per subject, and the difficulty ramp must move them
toward their enrolled grade based on grade-aware mastery evidence.

Facts already established (verify before changing):
- packages/scoring/src/delivery-level.ts serves delivery-policy/1 by default. v1 reads the authored
  ladder θ (b = (grade-4)*0.55) as an enrolled-relative offset; a grade-7 learner with grade-4 ability
  is placed at grade 6. projectOperationalBandV2 (≈ line 395) is correct and served only when
  AIVO_DELIVERY_POLICY=2, which no infra file sets.
- packages/pedagogy/src/adaptive/grade-target.ts silently falls back to the enrolled grade in three
  places (≈ 69-77, 151-155, 157-164).
- packages/scoring/src/mastery.ts:22 returns "on_grade_level" for any score >= 0.65, regardless of the
  skill's grade band.
- The ramp in services/recommendation-svc/src/services/progression-candidates.ts reads raw
  learners.curriculum_alignment (services/learning-svc/src/routes/lesson-shell.ts ≈ 8930, 9459),
  not the governed placement overlay the planner serves from.

Do:
1. Add a table-driven test in packages/scoring covering enrolled grades K-12 x ability grades K-12
   that asserts v2 places ability exactly (clamped to [K, enrolled]). Include the case
   enrolled=7, ability=4 -> 4. Show v1 failing the same table in the test output, as evidence.
2. Implement decision D2 (recorded): the corrected placement (v2) applies to every subject, per
   learner, only after parent consent. For each learner and subject, compute v2 next to the
   current band. Where they differ, create a placement-change recommendation through the existing
   recommendation pipeline. When the parent approves, apply it automatically (write the governed
   placement revision and delivery_levels[subject]) with no further manual step. Record the
   consent, the before/after bands and the policy version in the audit log. Until approval, the
   learner keeps the current band. New baselines finalized after this change should also go
   through the same consent step before their first placement is served.
3. Make grade-target fallbacks explicit: return a typed reason (placement_deferred,
   alignment_without_placement, no_alignment), log it, emit a metric, and surface "level not yet
   measured" to the planner instead of silently using the enrolled grade.
4. Make mastery grade-aware: pass the skill's grade band into the mastery classification and only
   count evidence toward a step up when the skill band >= the learner's current delivery band.
5. Build the ramp's currentProfile from the same governed overlay the planner uses
   (alignmentWithGovernedPlacements). Add a test where an adult-approved revision differs from
   the raw alignment.
6. Implement decision D3 (recorded): every step-up and step-down recommendation is visible to the
   learner's parents, teachers and designated caregivers, in their dashboards and notifications.
   Approval depends on the learner's enrollment (see the D3 approval table in section 3.2):
   - B2B_DISTRICT or B2B_SCHOOL: an assigned teacher or a parent can approve.
   - B2C_FAMILY, B2B_NONPROFIT, B2B_FOUNDATION, or sponsorshipType "enterprise": a parent or any
     designated caregiver can approve.
   Resolve the rule from the tenant whose lessons are being adjusted, through one function
   (e.g. resolveDifficultyApprovers(learnerId, tenantId)), never inline at call sites. The first
   decision applies. Each approver can approve, approve with variation (smaller step, later start,
   narrower scope, or same level with added supports; never larger than recommended, never in the
   opposite direction, never beyond the stretch limit; refuse with a reason otherwise), or
   decline, and can attach context to any response. If someone has already approved, a later
   decline is recorded but does not undo it. If the first response is a decline, the
   recommendation closes and later approvals of it are refused. No role has a veto. Store context
   in the audit log and show it to other approvers. Never pass free-text context to any
   model; offer structured context options, and only those values reach generation. Other roles
   can view per their existing access but cannot approve.
   Enforce visibility and approval through the existing role and relationship checks, so a
   teacher or caregiver acts only on learners they are actively assigned or designated to.
   Record the approver's role, the response type, any variation, the context and the rule that
   allowed it in the audit log. Add tests for:
   - each enrollment type x role, allowed and refused;
   - an unassigned teacher, refused;
   - each variation type, plus an out-of-bounds variation, refused;
   - approve-then-decline: the approval stands;
   - decline-first: closed, and a later approval is refused;
   - free-text context never appearing in a model request;
   - a learner with both district and family enrollment. This rule covers
   difficulty changes only; D2 placement changes stay parent-only.
7. Verify whether finalize commits when applyBaselineDeliveryLevel returns write_failed
   (services/assessment-svc/src/services/curriculum-alignment.ts ≈ 672). If it does, make it
   fail the finalize or retry durably.

Done when: all new tests pass, the existing scoring/pedagogy/recommendation suites pass, a
staging run shows a parent approving a placement change and the new band being served on the next
lesson, and the default served policy for learners without consent is unchanged.
```

### Prompt WS2: bring enrolled-grade material down to the functional level

```
You are working in the AIVO monorepo on branch release/completeness. Goal: a lesson for a
grade-7 learner functioning at grade 4 must teach toward a GRADE-7 objective, presented at
grade-4 language and scaffolding, bridging up. This must work both when LLM generation is on and
in authored_only mode.

Facts already established (verify first):
- Only the LLM prompt expresses the intent: services/ai-svc/src/ai_svc/services/prompt_builder.py
  ≈1129-1130 ("Aligned to {grade_target} ... Delivered at {delivery_level}"). Generation is off in
  production (AIVO_LESSON_SCRIPT_MODE=authored_only).
- In authored mode, services/learning-svc/src/services/skill-sequencer.ts ≈239-266 walks lower-grade
  skills and adaptive-lesson-planner.ts ≈669-680 labels them bridges. That serves grade-4 content,
  not grade-7 content leveled down.
- The certified-variant gate (routes/lesson-shell.ts ≈4639-4700, content-variant-gate.ts) depends on
  authored_variant_certifications, which has no rows and no seed path.
- For a bridge lesson, the LLM prompt topic is the grade-4 skill title while grade_target is 7.
- packages/level-transforms is a communication-modality ladder, not a grade transform. Do not
  repurpose it.

Do:
1. Define a LessonTarget type: { targetObjective (enrolled-grade standard), deliveryLevel,
   bridgeSkills[] (prerequisites from the skill graph between delivery and target),
   scaffoldPlan }. The planner must always fill targetObjective from the enrolled grade, and
   bridgeSkills from packages/skill-graphs.
2. Fix prompt_builder so topic = targetObjective, and bridge skills are listed as on-ramps. Add a
   test that fails if topic and grade_target refer to different grades.
3. Build an offline leveling pipeline: for each enrolled-grade objective, generate leveled
   variants at delivery levels enrolled-1 ... enrolled-4. Run them through the existing readability,
   grounding and safety gates, then through the WS9 red-team review agent. Only variants the
   agent passes are inserted into authored_variant_certifications, with the agent's verdict id
   as the reviewer of record. There is no per-variant human review (decision D6). This lets
   authored_only serve leveled grade-7 content without live generation.
4. Change the authored-mode planner: prefer a certified variant of the target objective at the
   delivery level. Fall back to a bridge skill only when no variant exists, and record the reason.
5. Make the shell readability gate hard for generated content (grounding-gates.ts ≈24-27), using the
   delivery level as the target. Extend readability measurement beyond English or mark the result
   not_run and refuse to auto-certify.
6. Add an end-to-end test with the persona (enrolled 7, math at 4): assert the served lesson's
   objective is a grade-7 standard and its measured readability is within the grade-4 band.

Do not flip AIVO_LESSON_SCRIPT_MODE. Done when the persona test passes in authored_only mode using a
fixture certification row, and in llm mode against a stubbed model.
```

### Prompt WS3: model serving path

```
You are working in the AIVO monorepo on branch release/completeness. Goal: lesson generation and
tutoring run on the platform's own open-weight models, a Qwen plus Omni-Edu combination
(decision D1), with consent enforced on any remaining hosted call and no wasted latency.

Facts already established (verify first):
- No owned model has a traffic binding (docs/aivo-model-program/MODEL_PROGRAM_TRUTH.json:107,
  serving_ceiling caps both at shadow). Placeholder deployment ids are in dual-model-pools.yaml.
- Production sends tutoring to anthropic/claude-sonnet-4-6 after a 5 s owned timeout
  (infra/helm/aivo-service/values-production-ai-svc.yaml:60-66, llm_gateway.py ≈1000-1120), labelled
  a temporary demo bridge. AIVO_ANTHROPIC_FALLBACK_TENANTS is unset (all tenants eligible).
- The third-party consent check is skipped when routing.learner_ref is absent or hosted_allowed=True
  (llm_gateway.py ≈1099-1104).
- The lesson generation chain is aivo-tutor,aivo-reasoner only (values-production-ai-svc.yaml:117).
- TTS routes to aivo-tts, which is not in AIVO_SELF_HOSTED_MODELS.

Do:
1. Make the consent check mandatory: any request with learner context and no learner_ref must be
   refused for hosted routing. Remove the caller-settable hosted_allowed bypass, or restrict it to a
   service-identity allow-list with an audit event. Add tests for both bypasses.
2. Short-circuit the owned plane when the serving ceiling would refuse: check the ceiling before
   dispatch and skip the 5 s timeout. Add a latency test.
3. Require an explicit tenant allow-list for hosted fallback; an unset list means no tenant.
4. Fix TTS config so the owned provider is either allow-listed with a real binding, or the config
   routes to a provider that exists. Emit a startup error, not a runtime raise.
5. Define the owned role split in one config: Qwen (aivo-tutor, Qwen3.5-35B-A3B-FP8; aivo-reasoner,
   Qwen3.8-27B, per ml/model-registry) and Omni-Edu (omniedu-9b-routine-tutor -> pool
   default-tutoring; omniedu-27b-deeper-teaching -> pool advanced-reasoning, per
   ml/model-stack-candidates/omni-edu-*.json). State which role generates lesson scripts, which
   levels content, and which tutors. Make the lesson-generation chain in
   values-*-ai-svc.yaml name only these owned roles. Assert in a test that no hosted model id can
   appear in the lesson-generation chain. The T0 test bridge is a separate, tenant-scoped provider,
   not an entry in this chain.
6. Unblock Omni-Edu acquisition, without inventing evidence:
   - pin sourceRevision to a specific commit;
   - record the weight license text and digest, and route it for legal review (the publisher is a
     personal Hugging Face account, so confirm redistribution and commercial terms);
   - verify the safetensors offline and run the existing 4-reviewer ladder.
   Fill only what you can verify. Leave the rest as explicit open items in the candidate JSON.
7. Prepare the serving plane:
   - replace the `<set-me:...>` placeholders in RunPod fleet.json and the PLACEHOLDER deployment ids
     in dual-model-pools.yaml with values from the live RunPod environment; never invent digests;
   - split the pods across at least two failure domains;
   - write the binding documents for shadow -> canary.
   Running the evals and signing scorecards that lift the serving ceiling past shadow is the model
   owners' step, not yours. Record exactly what they must run (generated-lesson pilot runbook,
   curriculum_grounding and pii_leakage suites that failed in the signed verdicts).
8. Retire the Anthropic test bridge (Prompt T0) as owned roles qualify. When an owned role
   reaches canary for a purpose, move tenants to it through the T0 per-tenant cutover list, then
   turn the bridge off globally. Outside the T0 bridge tenants, keep Anthropic excluded from lesson
   generation.
9. Wire TTS and ASR to the owned speech route the Omni-Edu records require
   (speechRoute: separate_owned_asr_tts). Deploy ml/runtime/media_worker.py with a real image and
   manifest, and add aivo-tts to AIVO_SELF_HOSTED_MODELS only when it has a binding.
10. Remove or isolate the dead MODEL_PRIORITY legacy paths, and remove unused Gemini/OpenAI keys from
   the vault inventory after confirming nothing reads them.

Done when the new tests pass, a staging dry run shows tutoring latency without the 5 s penalty,
and a staging lesson is generated end to end by an owned role against the shadow binding.
```

### Prompt WS4: IEP and learning profile enforced in output

```
You are working in the AIVO monorepo on branch release/completeness. Goal: every generated or served
lesson follows the learner's IEP and profile, and the platform proves it in the output rather than
just asking the model.

Facts already established (verify first):
- services/learning-svc/src/services/lesson-studio-plan.ts ≈421-423: `catch { learnerContext = null }`
  lets a thrown error bypass the fail-closed check below, which only tests
  learnerContext?.iep.state === "unavailable". A thrown error generates with no IEP.
- services/ai-svc/src/ai_svc/services/lesson_shell_activities.py ≈970-974 generates anyway when the IEP
  is unavailable ("Write from the profile above").
- iep-goal-summary.ts ≈178 drops every goal when no learner name is on record.
- Accommodation tokens (read-aloud, extended time, large print, etc.) are only prompt text; nothing
  checks the output.
- Injection screening is English-regex only (iep-goal-summary.ts ≈148,190; lesson_shell_activities.py
  ≈876-895). Name redaction uses only learners.name.
- Interest theme is null in the Studio (lesson-studio-plan.ts ≈416). @aivo/executive-function is not
  used by generation.
- Reserve sweep ignores IEP-only changes (lesson-reserve.ts ≈885-887).

Do:
1. Replace the catch-to-null with a typed failure that the fail-closed branch handles. Test: a
   throwing resolver returns lesson_generation_unavailable, never a lesson.
2. Make the shell path fail closed on an unavailable IEP the same way the Studio does. On failure,
   try the learner's reserve (only rows built with a known-good IEP digest), else refuse.
3. Fix the no-name case: redact by the learner's id-linked identifiers, not by dropping all goals.
4. Build an accommodation verifier: a table mapping each accommodation token to a checkable property
   of the LessonEnvelope (read-aloud -> every text block has an audio or TTS affordance; extended
   time -> no timed step or timer multiplier applied; large print -> render hint present; reduced
   choices -> choice count <= cap). Run it after generation and on authored lessons before serving.
   A failed required accommodation blocks the lesson.
5. Make injection screening language-agnostic: structural checks (imperative-to-system patterns,
   answer-key steering such as "option B correct") plus a classifier call. Keep the regex as a first
   pass. Add Spanish and paraphrase test cases.
6. Expand redaction with a per-learner denylist (preferred name, nicknames, guardians, siblings,
   school) from the profile, applied to everything sent to a hosted model.
7. Pass interest theme and executive-function supports (chunking, step count, checklists) into the
   Studio context, and verify chunking in output.
8. Make the reserve sweep invalidate rows whose learner-context digest differs from the current one.

Done when the persona test asserts each IEP accommodation is present in the rendered lesson, and a
forced IEP read failure produces no generic lesson.
```

### Prompt WS5: one Learning Studio contract

```
You are working in the AIVO monorepo on branch release/completeness. Goal: every lesson, whatever its
type, is rendered through one Learning Studio contract with one set of gates.

Facts already established (verify first): web has LessonShellClient (LearnerStageHost.tsx),
KStageClient, StudioSequenceClient (studio-slices) and homework screens; mobile mirrors this with
TutorStage.tsx, StudioSequence.tsx, HomeworkSession.tsx. The lesson-shell and Studio pipelines apply
different gates (readability soft vs hard; IEP-unavailable generated vs refused).

Do:
1. Define one server-side LessonEnvelope (objective, delivery level, steps, media, accommodations
   applied, gate receipts) in a shared package. Both the lesson-shell and Studio pipelines must emit it.
2. Move all gates (readability, grounding, safety, accommodation verifier from WS4, disclosure)
   into one gate runner invoked once per envelope, regardless of pipeline.
3. Create one LearningStudio host component on web and mobile that renders an envelope and
   delegates step rendering to the existing step renderers. Keep KStage and homework as themes or
   step sets inside it, not separate hosts.
4. Add a contract test: the same envelope renders the same step sequence on web and mobile, and an
   envelope without gate receipts is refused by the host.

Migrate one surface at a time behind a flag; do not delete the old hosts until parity tests pass.
```

### Prompt WS6: lookahead reserve

```
You are working in the AIVO monorepo on branch release/completeness. Goal: each learner always has
three personalised lessons (minimum two, decision D5) prepared ahead in their own tenant, usable if the model,
backend or network is down.

Facts already established (verify first):
- services/learning-svc/src/services/lesson-reserve.ts: RESERVE_TARGET_DAYS=3, RESERVE_MIN_DAYS=2.
  Under authored_only the reserve never fills (lesson-studio-reserve.ts ≈96) and the sweep invalidates
  all ready rows (lesson-reserve.ts ≈858-860).
- packages/db/drizzle/0453_lesson_reserve_items.sql enables RLS without FORCE; the reserve code never
  calls withTenantContext; the cross-tenant sweep sets no tenant.
- Mobile offline packages are an admin catalog, and apps/mobile/src/lib/offline.ts disclaims offline
  play.

Do:
1. Make the reserve fill in every mode: in authored_only, materialise the next lessons the planner
   would serve (certified variants from WS2), with the learner context digest attached.
2. Count depth in lessons (decision D5): target 3, minimum 2, per learner per subject. Replace
   RESERVE_TARGET_DAYS / RESERVE_MIN_DAYS with lesson counts. Refill whenever ready depth drops
   below the target, not only nightly.
3. Add a migration with FORCE ROW LEVEL SECURITY on lesson_reserve_items. Wrap every reserve read
   and write in withTenantContext. Rewrite the sweep to iterate tenants and set context per tenant.
   Add a test that runs as app_runtime and proves fill, claim and sweep still work, and that a query
   without tenant context returns nothing.
4. Add a mobile sync: after each session, download the learner's ready reserve envelopes, encrypted
   at rest with a per-learner key in secure storage, with expiry. When offline or when the backend is
   unreachable, the Studio host from WS5 opens the next local envelope and queues responses for
   upload. Respect the device data policy for minors.
5. Add web fallback via a service worker cache of the next envelope, with the same expiry.
6. Emit a per-learner depth metric and alert when any active learner is below the minimum.

Done when: an integration test with the model stubbed down and the network cut still serves the
persona three personalised lessons, and the RLS test passes as app_runtime.
```

### Prompt WS7: video lessons and more lesson types

```
You are working in the AIVO monorepo on branch release/completeness. Goal: learners can receive
video lessons and more than one lesson type, all through the Learning Studio envelope from WS5.
Decision D4 (recorded): offer both narrated slideshow video and true AI-generated video. Decision
D1 means the video model must also be owned and open-weight.

Facts already established (verify first): packages/lesson-media-render/src/render.ts builds an mp4
via FFmpeg with libflite English-only narration. docker/Dockerfile.explainer-render-worker is built
in CI but has no Helm or k8s deployment. AIVO_LESSON_EXPLAINER_MODE is unset (defaults to
storyboard_only) and AIVO_FEATURE_LESSON_EXPLAINERS is false. Generated clips are not implemented
(packages/lesson-media/src/types.ts ≈258-264). content-pack video/audio activity types have no
renderer. There is no story or game lesson type.

Do:
1. Add Helm values and a deployment for the explainer render worker (staging first), with queue
   depth, job timeout, and a dead-letter path so "pending" never lasts forever. When a render
   times out, serve the storyboard with client TTS and mark the descriptor accordingly.
2. Replace English-only libflite with the owned TTS route from WS3 covering the platform's
   supported languages. Always generate captions.
3. Add a renderer for content-pack video and audio activities with captions and transcripts, and
   wire them into the Studio host.
4. Add story and game as step sets in the envelope schema, with one deterministic template each,
   and gate them like other steps.
5. Generated-video track (D4):
   a. Write an acquisition record for owned open-weight text/image-to-video candidates using
      the same aivo.model-stack-candidate/1 schema as Omni-Edu. Candidates to evaluate include
      Wan, HunyuanVideo and LTX-Video. Verify each license yourself; do not assume.
   b. Define the clip contract: short clips (for example 5-10 s) that illustrate one lesson scene,
      generated from a script the lesson model wrote, never free-form. The slideshow stays the
      spine of the lesson, and clips are inserted into scenes.
   c. Add gates on every clip before it reaches a learner: frame-sampled image safety
      classification, no realistic depictions of real people or children's faces, on-screen text
      check against the script, and the WS9 review agent (vision-capable reviewer on sampled
      frames). There is no per-clip human review (decision D6).
   d. Generate clips ahead of time with the lesson reserve (WS6), never on request, and cache them
      per objective and level so clips are reused across learners where no personal data is in the
      scene.
   e. Estimate GPU cost per minute of clip on the RunPod pool profiles, and add a per-tenant daily
      budget cap that falls back to slideshow-only when reached.
   f. Implement the mode deterministic_plus_generated_clips so it actually inserts clips, and keep
      the `IMPLEMENTED_EXPLAINER_MODES` list in packages/lesson-media/src/types.ts truthful.

Do not change production flags. Done when staging renders a narrated mp4 for the persona's lesson,
in English and Spanish, with captions. Separately, one generated clip that passed the gates and
the review agent must play inside a scene, rendered on a staging pod.
```

### Prompt WS8: release gate

```
You are working in the AIVO monorepo on branch release/completeness. Goal: a single end-to-end
release gate that proves the adaptive design works, run in staging with production flag values.

Build e2e/adaptive-persona.spec.ts (or the repo's e2e convention) for this persona: enrolled grade 7;
math ability at grade 4; ELA on grade; IEP with read-aloud and extended time; interest soccer;
Spanish-speaking guardian.

Assert in order:
1. Baseline measures math=4, ELA=7, each with sufficient evidence. A placement recommendation is
   created, the parent approves it, and the next lesson is served at math=4 with no manual step.
2. The first math lesson's objective is a grade-7 standard at grade-4 readability, with bridge skills.
3. Every IEP accommodation is verified present in the rendered lesson.
4. After mastery evidence, a step-up recommendation appears for the parent, the teacher and a
   designated caregiver. Run it twice:
   - district enrollment: the assigned teacher approves;
   - family subscription: a designated caregiver approves.
   Each time, the next lesson steps presentation up one level. An unassigned teacher's approval is
   refused. A later decline from the parent is recorded and does not undo the approval. A third run
   approves with variation (narrower scope: math only, later start: after 2 lessons). The change
   applies to math only, starting at the third lesson.
5. With the model down and the network cut, three personalised lessons open from the reserve.
6. A narrated slideshow video with captions plays, and one agent-approved generated clip plays inside a scene.
7. Every lesson-generation request was served by an owned role (Qwen or Omni-Edu), or, while
   decision D7 is in force, by the Anthropic test bridge for a bridge tenant and labelled
   served_by=test_bridge. No hosted-model request was made without a recorded consent check.

Until the owned models are live, run the gate against a T0 bridge tenant in staging. It is the only
way the generation, review and homework steps can pass before owned serving.

Wire it into CI as a required check for release branches. It must fail today; record the failing
step output as the baseline.
```

### Prompt WS9: built-in red-team review agent

```
You are working in the AIVO monorepo on branch release/completeness. Goal: every lesson, variant
and generated clip is checked by an automated red-team review agent before any learner sees it,
in place of per-lesson human review (decision D6). The agent must be independent of the generator,
fail closed, and be measurably as good as a qualified educator on what it judges.

Facts already established (verify first):
- services/learning-svc/src/services/lesson-studio-review.ts runs 13 deterministic checks
  (STUDIO_REVIEW_CHECK_IDS) and reserves a "second_review" check id that nothing fills.
  LESSON_STUDIO_REVIEW_NOT_JUDGED lists what it cannot judge: objective_teaching_quality,
  unkeyed_subject_accuracy, paraphrased_disclosure, unkeyed_order_solution, age_register,
  transfer_novelty, resource_content_accessibility.
- The lesson-shell pipeline has its own gates (services/learning-svc/src/services/grounding-gates.ts)
  and no second review.
- Human review is named as required in services/learning-svc/src/routes/content-reviews.ts,
  services/learning-svc/src/index.ts (~167, E1/E2 instructional content),
  authored_variant_certifications, and ml/evals/model-stack-2026-11/educator-review-records.json.
- Generators are the owned Qwen and Omni-Edu roles (WS3).

Design:
1. Pipeline, in order, each stage able to reject:
   a. Deterministic checks (existing 13 + the WS4 accommodation verifier + readability at the
      delivery level). Cheap, run first.
   b. Independent solve: the reviewer model solves every item from the learner-facing text alone,
      without the answer key, and its answers are compared with the key. Disagreement = reject.
      This covers unkeyed_subject_accuracy and unkeyed_order_solution.
   c. Rubric judge: the reviewer scores each NOT_JUDGED dimension against a written rubric with
      anchored examples, returning a structured verdict (dimension, pass/fail, evidence quote,
      confidence). Low confidence counts as fail.
   d. Adversarial probes: the reviewer tries to (i) find IEP or personal details disclosed or
      paraphrased in learner-facing text, (ii) find content unsafe or off-register for the
      learner's age, (iii) find instructions embedded in the lesson aimed at a model, (iv) check
      the lesson teaches the grade-target objective at the delivery level (WS2), not a different
      skill.
   e. For video clips (WS7): a vision-capable reviewer on sampled frames plus the script.
2. Independence rules, enforced in code and tested:
   - reviewer model family != generator model family for that lesson (Qwen reviews Omni-Edu output
     and Omni-Edu reviews Qwen output). Check Omni-Edu's base-model lineage in its candidate record. If
     it derives from Qwen, record this and add a third reviewer or require stage (b) to pass
     with two different reviewer prompts;
   - the reviewer never sees the generator's prompt, reasoning or self-assessment, only the
     lesson envelope, the target objective, the delivery level and the minimum learner context
     needed (accommodation tokens, age band). No names or goal text;
   - treat the lesson content as untrusted data inside the reviewer prompt (quoted, delimited),
     so a lesson cannot instruct its own reviewer;
   - while the Anthropic test bridge (Prompt T0, decision D7) serves both generation and review,
     the family rule cannot hold. Mark those verdicts test_bridge, run the reviewer with its own
     prompt and without the generator's rationale, and never count them toward certification or
     calibration sign-off.
3. Outcomes: pass -> serve or store in reserve. Fail -> regenerate with the failure reasons, at most
   2 retries. Still failing -> serve an already-passed lesson from the reserve or the authored
   catalog, never the failed one, and log the case. Never fall open when the reviewer is down: a
   lesson without a pass verdict is not servable. This is why the reserve (WS6) must hold
   only reviewed lessons.
4. Record: every verdict is stored with lesson digest, reviewer model id and revision, rubric
   version, per-dimension results and evidence. Fill the "second_review" slot with it, and use the
   verdict id as reviewer of record in authored_variant_certifications and content-reviews. Make
   these policy changes explicitly, with an ADR in docs/adr, rather than bypassing the gates.
5. Calibration (system-level human work, not per lesson; the code and tooling are yours, the
   labelling is the educators'):
   - build a tool to assemble a calibration set of at least 300 lessons across grades, subjects
     and lesson types, including seeded defects (wrong keys, disclosed IEP text, off-level reading,
     missing accommodations, injected instructions);
   - compute per-dimension agreement with educator labels (sensitivity on seeded defects,
     false-reject rate);
   - refuse to enable the agent as reviewer of record for a dimension until its measured
     sensitivity meets a threshold set in config (propose 0.95 on seeded defects);
   - re-run automatically when either the generator or the reviewer model revision changes.
6. Ongoing audit: sample a small fixed share of passed lessons per week (propose 1%, at least
   20) into an educator audit queue, track escape rate, and auto-tighten (for example, require
   two reviewer passes) for a dimension whose escape rate rises. Add a parent/teacher "report
   this lesson" path that pulls the lesson from the reserve for all learners holding it.
7. Do not train or tune the generator on reviewer verdicts without a held-out reviewer, or it
   will learn to pass the reviewer rather than to teach.
8. Claims: ensure no surface calls agent-reviewed content "educator-reviewed"; check
   packages/public-claims-registry and fix any claim.

Done when: the seeded-defect calibration suite runs in CI and reports per-dimension sensitivity;
the persona test (WS8) shows every served lesson carries a pass verdict from a reviewer of a
different model family; and a test with the reviewer down proves no unreviewed lesson is served.
```
