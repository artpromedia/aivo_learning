# Lesson video journey audit: from the learner's level to the overview video to the parent's decision

- Date: 2026-12-05
- Code audited: `claude/aivo-video-generation-model-frznbd` at `fbbe8401` (equal to `main` after PR #550)
- Companion: `docs/release/2026-12-05-lesson-video-fix-agent-prompts.md` (three-agent fix plan; Codex lead, Devin and Antigravity teammates)
- Earlier round: `docs/release/2026-12-05-lesson-journey-e2e-audit.md` and its board `docs/release/lesson-journey-fix/COORDINATION.md`. Findings fixed there are not repeated. Findings still open there are listed in section 9 because this journey depends on them.

Method: five traces through executable code and committed deployment config, one per stage. Every P0 and P1 finding below was re-checked at the cited lines. P2 findings come from the traces and the owning agent must re-verify them before changing code. Design documents were read for intent only.

## 1. What the product has to do

The owner's design, in order:

1. AIVO knows each learner's learning level.
2. Each lesson is served at that level.
3. Before the lesson, the learner gets a 3 to 5 minute explainer video that gives an overview of the lesson at their level.
4. A video model, dedicated to lesson video, makes that video. It is connected to the Tutor and the Reasoner, the two owned text model roles.
5. The learner engages with the lesson, and the system captures how they did.
6. That evidence improves the next lesson and lesson planning.
7. The system suggests to parents an upgrade or a downgrade of the learner's level, and the parent's decision takes effect.

"The Tutor and the Reasoner" means the owned roles in `ml/model-registry/owned-role-split.json`: `aivo-tutor` (Qwen3.5-35B-A3B-FP8) and `aivo-reasoner` (Qwen3.8-27B), each with an Omni-Edu challenger. The same file already declares `aivo-video` (Wan2.2-I2V-A14B, fallback LongCat-Video) as `challenger_pending_acquisition` with serving ceiling `unacquired`.

## 2. Verdict

| Stage | Question | Verdict |
| --- | --- | --- |
| 1. Level | Is there one level per learner and subject that every lesson path reads? | Mostly. The Lesson Shell and the Learning Studio resolve it differently (LV1). |
| 2. Lesson at level | Does the level change the lesson? | Yes for generated lessons, through the cache key and the prompt. |
| 3. Overview video | Does every lesson get a 3 to 5 minute overview at the learner's level? | No. The default preview is 75 to 110 s, the 3 to 5 minute version exists for five authored lessons only, the level is not an input, and the feature is off in production (EX1 to EX7). |
| 4. Video production | Do the Tutor, the Reasoner and a video model make the video? | No. No model writes, checks or draws any part of it. Narration fails in the committed staging and production config (MW1 to MW7, RG1 to RG4). |
| 5. Delivery | Can the learner watch it on every device? | Web only, and long videos probably cannot seek there. Mobile has no video player (EX5, EX6). |
| 6. Feedback loop | Does the learner's work change the next lesson and planning? | Partly. The planner reads mastery, but the generator still gets no trend or misconception, misconceptions are never stored, and two loop features are off in production (LL1 to LL4, prior L2 and L3). |
| 7. Parent decision | Are upgrades and downgrades suggested, decided and applied? | Decisions are applied correctly. Unanswered suggestions never expire, outcome notices are worded as approval requests, and nothing stops an upgrade straight after a downgrade (PD1 to PD8). |

The overview video is where the design and the code are furthest apart. The parts that exist are careful: the storyboard is composed only from the validated lesson, captions and transcript are mandatory, the render worker is leased and idempotent, delivery is relationship-checked, and the explainer can never block a lesson. What is missing is the content and the model: nothing produces 3 to 5 minutes of reviewed material for a generated lesson, and nothing connects a video model to the Tutor or the Reasoner.

One fact frames every fix. In production the owned text models serve no learner: `AIVO_MODEL_KILL_SWITCH` holds `aivo-educore,aivo-tutor,aivo-reasoner` (`infra/helm/aivo-service/values-production-model-serving-svc.yaml:124`), there are zero active traffic bindings (`docs/aivo-model-program/MODEL_PROGRAM_TRUTH.json`), and lessons are written by the hosted test bridge (`infra/helm/aivo-service/values-production-learning-svc.yaml:54`). "Connect the video model to the Tutor and the Reasoner" can be built and proven in code and staging now. It can serve learners only when owned serving does, or under an owner decision on what writes the overview in the meantime (decision VD2 in the prompts file).

## 3. Stage 1 and 2: the learner's level and the lesson at that level

Generated lessons follow the level. The brain's `curriculum_alignment` (`grade_band`, per-subject `delivery_levels`) is read at Lesson Shell prepare (`services/learning-svc/src/routes/lesson-shell.ts:2786-2795`), overlaid with an approved parent variation and the governed profile's placements, and resolved by `packages/pedagogy/src/adaptive/grade-target.ts:61-215`. The generated-script cache key includes delivery level, reading demand and functioning level (`services/learning-svc/src/services/lesson-script-generator.ts:456-471`), and the prompt states them (`services/ai-svc/src/ai_svc/services/prompt_builder.py:1263-1267`). A new learner starts at the enrolled band and moves to the baseline result after a parent consents (`services/assessment-svc/src/services/baseline-finalizer.ts:911-955`).

**LV1. The Learning Studio serves a different level from the Lesson Shell for the same learner and subject.** (P1)
Studio reads the raw `delivery_levels[subject]`, then `delivery_level`, then the target grade, and applies only the parent variation (`services/learning-svc/src/services/lesson-studio-plan.ts:749-776`). It never calls `resolveGradeTargets` and never applies the governed `academicPlacements` overlay that the Lesson Shell applies (`services/learning-svc/src/services/adaptive-lesson-planner.ts:583-704`). The governed level is the supported band, while `delivery_levels` is the independent band, so the two paths can disagree. The overview inherits whichever level its lesson was written at, so the disagreement reaches the video too.

**LV2. The planning summary's per-subject bands are always empty.** (P2)
`subjectDeliveryBands` reads `functioning_level_profile.subject_levels` (`services/brain-svc/src/brain_svc/routes/planning_summary.py:166-175`), which no service writes.

## 4. Stage 3: the overview video

**EX1. The default pre-lesson video is 75 to 110 seconds, not 3 to 5 minutes.** (P0)
`EXPLAINER_TARGET_DURATION_MS = 90_000`, `MIN = 75_000`, `MAX = 110_000` (`packages/lesson-media/src/schema.ts:18-21`), enforced by the schema and by the composer, which fails closed above 110 s. The composer builds one concept scene, one worked example, one hint and a recap from the lesson, so raising the bounds alone would only add silence. ADR 0017 Decision 9 records the 90-second policy as a design choice.

**EX2. The 3 to 5 minute version cannot be built for almost any lesson.** (P0)
An "expanded preview" with a 180 to 300 s window already exists (`packages/lesson-media/src/expanded.ts:65-70`). Below 180 s it returns `not_applicable` rather than padding (`expanded.ts:637-643`). The extra material must come from a hand-written explanation extension matched by authored template id and version (`packages/lesson-shell/src/templates/explanation-extensions.ts:266`). Five extensions exist for 32 authored templates, and generated lessons never match one. An extension serves only after human reviewers approve its digest; production refuses drafts because `AIVO_DRAFT_EXPLANATION_CONTENT` is set in no committed config (`services/learning-svc/src/services/lesson-explanations.ts:46-58`). Generated lessons, by contrast, serve without per-lesson human review under decision D6 of 2026-11-27. The two policies conflict, and the conflict leaves every generated lesson without a 3 to 5 minute overview. The expanded preview is also an optional second offer, not the default (`lesson-explanations.ts:5-8`).

**EX3. Explainers are off in production.** (P0)
No production Helm file sets `AIVO_FEATURE_LESSON_EXPLAINERS`, `AIVO_LESSON_EXPLAINER_MODE` or `AIVO_KILL_LESSON_EXPLAINERS`; the base config maps set the flag to `"false"` (`infra/k8s/base/enterprise/feature-flags-configmap.yaml:171`, `infra/k8s/web/base/feature-flags-configmap.yaml:137`). Staging runs `deterministic_video`. This is an owner switch, recorded so no plan assumes learners see an overview today.

**EX4. The learner's level is not an input to the overview.** (P1)
`deriveExplainerProfile` accepts render flags, pacing, locale, tutor, accessibility and an interest theme (`packages/lesson-media/src/profile.ts:49-56`). ADR 0017 Decision 5 excludes functioning levels and mastery on privacy grounds. The level reaches the overview only through the already-levelled lesson text, and the cache key (content hash, flag fingerprint, locale, tutor) has no level field. The composer swaps in a simpler prompt for three lines and uses one narration rate for every grade. A grade 1 reader and a grade 5 reader served the same lesson cell hear the same overview.

**EX5. Learning Studio lessons have no overview.** (P1)
No `lesson-studio*` route or service references the explainer; Studio has its own prepare (`services/learning-svc/src/routes/lesson-studio.ts:470`). The offline package's asset kinds have no explainer kind either.

**EX6. Mobile never plays the video.** (P1)
`ExplainerCardNative` always plays the storyboard with the device voice and never reads `media` (`apps/mobile/src/components/explainerShell.tsx:8-10`). The mobile expanded overview says "this app has no in-app video player" (`apps/mobile/src/components/requiredSupports.tsx:109-112`), and `apps/mobile/package.json` has no video player dependency.

**EX7. Web playback of a long video probably cannot seek.** (P1, needs a browser test)
The web player fetches the MP4 through the BFF (`apps/web/src/lib/api/profile-visibility.ts:102-105`). The BFF forwards the `Range` request header (`apps/web/src/lib/services/bff-headers.ts:38`) but buffers the whole upstream body (`apps/web/src/app/api/bff/[svc]/[...path]/route.ts:279`) and relays only content type and cache headers (`route.ts:35`, `:307-313`). A 206 reply reaches the browser without `content-range`, `accept-ranges` or `content-length`. Browsers treat that as an invalid partial response, so seeking, and possibly playback, fails for anything longer than one range.

**EX8. Overviews are English only for generated lessons.** (P2)
The expanded composer forces `locale: "en"` (`lesson-explanations.ts:271`).

**EX9. Web engagement events are incomplete.** (P2)
The web expanded player sends no events, and the quick player's video branch reports position 0 on skip (`apps/web/src/components/learner/lesson-shell/explainer/ExplainerCard.tsx:267`).

**EX10. Copy and comments describe the old feature.** (P2)
"About 1½ minutes" (`apps/web/messages/en.json:7973`), the "~90-second" flag description (`packages/feature-flags/src/enterprise-flags.ts:1024`), and the `lesson-explainer.ts:9-12` comment saying `media[]` stays absent.

## 5. Stage 4: making the video

### 5.1 Render pipeline

The worker claims a job, synthesizes narration cue by cue, rasterizes one SVG per scene, writes WebVTT captions, encodes 1280x720 H.264 plus a 640x360 low-data copy, runs ten QC checks and uploads to private storage (`packages/lesson-media-render/src/render.ts:337-526`, `qc.ts:145-224`). A test renders a 175 s video with the local voice inside the default timeout. A production values file for the worker exists (`infra/helm/aivo-service/values-production-explainer-render-worker.yaml`).

**RG1. Every render in the committed staging and production config fails at narration.** (P0)
Both worker values files set `AIVO_OWNED_TTS_URL: "http://ai-svc:3000"` (`values-production-explainer-render-worker.yaml:59-60`, `values-staging-explainer-render-worker.yaml:54-55`). With that set, the worker uses only the owned TTS provider and has no local fallback (`packages/lesson-media-render/src/narration-provider.ts:463-481`). ai-svc refuses `aivo-tts` unless it is listed in `AIVO_SELF_HOSTED_MODELS` (`services/ai-svc/src/ai_svc/services/owned_media.py:65`), and both environments list only `aivo-tutor,aivo-reasoner` (`values-production-ai-svc.yaml:123`, `values-staging-ai-svc.yaml:103`). That hold is deliberate: `values-staging-media-worker.yaml:8-17` forbids adding `aivo-tts` until a reviewed bundle is bound. The defect is the worker config, which points at a voice that is held on purpose and then dead-letters.

**RG2. Videos are rendered when the first learner asks, not ahead of time, and the reserve cannot pre-render in production.** (P1)
The only render requests come from Lesson Shell prepare and the learner's expanded request (`lesson-shell.ts:7058`; `lesson-explanations.ts:365`). The reserve filler, which the serve-today plan expects to carry pre-made clips, skips every fill in production because `AIVO_TEST_BRIDGE_AUTHORED_FALLBACK: "true"` (`values-production-learning-svc.yaml:64`) makes `servesGeneratedLessonsOnly` false (`services/learning-svc/src/services/lesson-script-mode.ts:175-178`; `lesson-reserve-runner.ts:344`). A 3 to 5 minute render therefore lands minutes after the learner has started.

**RG3. A 3 to 5 minute render must finish in one 300-second job, and a timeout is never retried.** (P1)
`EXPLAINER_RENDER_JOB_TIMEOUT_MS: "300000"` (`values-production-explainer-render-worker.yaml:63`) covers narration, both encodes and QC. A timeout dead-letters immediately (`services/learning-svc/src/workers/explainer-render-worker.ts:290-306`). With owned TTS each cue costs an ai-svc call and two gateway calls (`aivo-safety`, then `aivo-tts`).

**RG4. The narration model is not the one the model selection chose, and its language claim cannot be checked.** (P1)
The media worker serves `aivo-tts` with SpeechT5, trained on English (`ml/runtime/media_worker.py:99-111`). `VIDEO_MODEL_SELECTION_2026-11-28.md` recommends Ming-3.0-tts with Kokoro-82M as fallback. ai-svc echoes the requested language back (`services/ai-svc/src/ai_svc/routes/speech_tts.py:92`), so the renderer's language-mismatch guard can never fire, and ten languages are admitted when owned TTS is configured.

**RG5. Render failures are not observable.** (P2)
The worker exposes no `/metrics` and the dead-letter metric an alert reads is never emitted (`explainer-render-worker.ts:493-508`).

**RG6. No HLS or CDN.** (P2)
Every byte goes through learning-svc and then the BFF.

### 5.2 The video model and its connection to the Tutor and the Reasoner

**MW1. No model writes or checks any part of the overview.** (P0)
ai-svc has 20 task types (`services/ai-svc/src/ai_svc/routing/taxonomy.py:16-37`) and none writes an overview, an explanation extension, a scene list or a video prompt. `LESSON_EXPLAINER_STORYBOARD`, named as deferred in `docs/personalized-lesson-explainer.md`, exists nowhere. The composer is deterministic (`packages/lesson-media/src/compose.ts:1-16`). No task asks the Reasoner to verify an overview or a clip: the WS9 review transport accepts only text stages (`services/ai-svc/src/ai_svc/routes/redteam_review.py:39`), and `reviewGeneratedVideoClip` (`services/learning-svc/src/services/redteam-review-agent.ts:2108`) is called only by its test. The role split gives `explainerSceneClips` a primary of `aivo-video` and no Tutor or Reasoner role (`owned-role-split.json:147-154`).

**MW2. Nothing can call a video model.** (P0)
`aivo-video` is absent from the model family (`packages/aivo-intelligence-contracts/src/model-plane.ts:17-40`), the gateway's contracts (`services/model-serving-svc/src/model_serving_svc/contracts.py:47-69`) and the latest binding CHECK (`packages/db/drizzle/0367_model_binding_invariants_reassert_rerun.sql:80-82`), so the gateway would refuse it. ai-svc's owned media client maps only transcription, speech and image (`owned_media.py:22`). The media worker is CPU-only and has no video task (`docker/Dockerfile.media-worker:36-44`; `ml/runtime/media_worker.py:27`). There is no GPU video worker image, no RunPod pool (`infra/runpod/fleet.json` has the tutor and reasoner pools only) and no Helm values for one.

**MW3. The clip gates and clip storage are scaffolding.** (P0)
`packages/lesson-media-render/src/generated-clips.ts` defines four gate hooks (frame safety, depiction policy, on-screen text, vision review, `:168-190`) and a fail-closed runner, but no implementation of any hook exists outside tests. The clip store and the tenant budget tracker are in-memory maps (`:422`, `:696`). The worker calls the renderer with timeouts only and never passes `explainerMode` or `approvedClips` (`explainer-render-worker.ts:278-281`, `:503-506`). `IMPLEMENTED_EXPLAINER_MODES` nonetheless lists `deterministic_plus_generated_clips` as implemented (`packages/lesson-media/src/types.ts:379-384`).

**MW4. `aivo-video` cannot be acquired yet.** (P0, governance)
The acquisition pipeline accepts only single-folder transformer checkpoints. The weights validator rejects any file in a subfolder (`ml/src/aivo_ml/acquisition/weights_validation.py:159`), and metadata inspection refuses a root config without `model_type` (`ml/src/aivo_ml/acquisition/inspection.py:141-145`). A Diffusers video pipeline such as Wan 2.2 has `model_index.json` at the root and every component in its own subfolder, so it cannot pass either check, and the offline load verifier has no Diffusers loader. `ml/model-stack-candidates/video/wan-video.json` has no pinned revision or digests and a `pending_legal_verification` license status. There is no `ml/approvals/wan-video/` ladder. `docs/aivo-model-program/MODEL_FAMILY_PLAN.md` does not list `aivo-video` and lists `aivo-tts` as reserved, so neither may be built under that plan's own rules until it is amended.

**MW5. The Tutor and the Reasoner serve no learner traffic in production.** (P0, context)
See section 2. Any step where the Tutor writes or the Reasoner checks overview content needs either owned serving or an owner decision on the interim writer.

**MW6. No video safety or quality evaluation exists.** (P1)
No video eval, child-safety red-team prompt set, photosensitivity (WCAG 2.3.1) check or C2PA provenance step exists in `ml/evals`, the render QC or the worker. The model selection record lists all of these as conditions before learner traffic.

**MW7. Every deadline on the media path is shorter than one generated shot.** (P1)
ai-svc's owned media client waits 30 s (`owned_media.py:73`), the gateway 30 s, the media worker at most 60 s (`ml/runtime/media_worker.py:301-303`). The selection record estimates 26 to 72 s per 5-second shot on an H100 with 4-step distillation.

**MW8. The serve-today plan has drifted.** (P2)
Migration 0471, which it reserves for the video CHECK, is taken; the next free number is 0476. The production render-worker values file it says is missing now exists. `aivo-image` is still missing from `ml/src/aivo_ml/corpus/sft_corpus/example_contract.py`, the binding CHECK and `MODEL_FAMILY_PLAN.md`. The per-PR model intake workflow does not run `ml/tests/test_video_candidate_intake.py`.

## 6. Stage 5 and 6: engagement, the next lesson and planning

The Lesson Shell loop is complete within a lesson, and the earlier round's CC4 fix gives Studio completions the same effects: brain fold, mastery signals, observations, the completion event and the adult summary (`services/learning-svc/src/services/lesson-completion-effects.ts:432-570`). The deterministic planner reads the last 50 completed sessions' mastery (`lesson-shell.ts:3734-3781`). The gaps are in what reaches the generator and what is switched on.

**LL1. Misconceptions are never stored, so no later lesson can address them.** (P1)
subject-brain-svc has a misconception lifecycle (`services/subject-brain-svc/src/routes/misconceptions.ts:10-16`) that no service calls. The Lesson Shell keeps a `misconceptionId` only inside an event payload. The earlier round's CC10 plans to send `recent_misconceptions` to the generator, but there is no durable source to read them from.

**LL2. Studio generation receives no learner history.** (P1)
Planner-created Studio assignments never set `priorEvidence` (`lesson-studio-plan.ts:1144-1150`), and the Studio prompt branch ignores `curriculum_context` (`prompt_builder.py:1233-1245`), so CC10 as scoped would not reach Studio lessons.

**LL3. Two loop features are off in production.** (P1)
Mastery-model observations are written only when `AIVO_MASTERY_MODEL_ENABLED` is on, which is set in staging only (`infra/helm/aivo-service/values-staging.yaml:92`). The reserve, which refills after a completion with the planner's next lesson, skips every fill in production (RG2).

**LL4. Overview engagement informs nothing.** (P1 against the owner's design)
Watched, skipped and fallback events are recorded and shown to adults as one summary row, and are "never learning evidence" by ADR 0017. They do not affect the next overview's length or pace either, which is a presentation choice, not evidence. Decision VD6 asks whether they should.

**LL5. Minor loop gaps.** (P2)
Studio completion never requests a reserve refill (`lesson-shell.ts:1101-1118` needs a field Studio sessions lack). The mastery-derived difficulty band is stamped after generation and is absent from the grounding key (`lesson-script-generator.ts:756`). `docs/lesson-planning-model.md:21` says production is `authored_only`; it runs `llm_test_bridge`.

## 7. Stage 7: the parent's decision

Upgrades and downgrades are both generated. Upgrades come from mastery signals (`services/recommendation-svc/src/services/progression-candidates.ts:262-386`); downgrades from three weak sessions with at least eight independent responses each and a 14-day cooldown (`:600-681`). Approvers are resolved by enrollment, web and mobile both have decision screens, and an approval reaches the Lesson Shell, the Studio and the reserve. Because a new level changes the lesson's content hash, it also gives the next overview a new cache cell.

**PD1. An unanswered level change never expires and blocks the subject.** (P1)
Progression rows get no `expiresAt` and nothing sets them to EXPIRED. Reminders run for placement cards only. An open row blocks every new proposal for that subject (`progression-candidates.ts:497-505`).

**PD2. "Applied", "declined" and "failed" notices reach parents as approval requests.** (P1)
Outcome notices go through the same comms route and template as pending ones (`services/recommendation-svc/src/services/recommendation-notifier.ts:228-262`, `:305-362`), whose text says "awaits your approval" and "Nothing changes until you approve it" (`services/comms-svc/src/lib/templates.ts:695-745`), and they share its 24-hour digest, so many are suppressed.

**PD3. No push for level-change notices.** (P1)
The recommendation route inserts the in-app row and sends email, without a push call (`services/comms-svc/src/routes/notifications.ts:1330-1385`). Teachers and caregivers get only a task row.

**PD4. An upgrade can be proposed straight after a downgrade is applied, or after a plain decline.** (P1)
`APPLIED` is not in `OPEN_STATUSES` (`progression-candidates.ts:497-505`), the upgrade path checks only open rows and `cooldownUntil`, and `cooldownUntil` is stamped only for a decline reason starting with `not_now`, which the difficulty form never sends.

**PD5. The evidence bars are uneven, and the live downgrade thresholds are not owner-approved.** (P2)
One lesson plus snapshot signals can raise a level; lowering needs three sessions. The downgrade policy is marked `pending_owner_approval` and is live (`progression-candidates.ts:174-179`).

**PD6. Parent copy and parity.** (P2)
The upgrade card does not name the subject and says "delivery level"; the form shows bare band numbers; two variation options duplicate two others; the web card shows pending rows only, so a follow-up decline is mobile-only; mobile lists approved rows without saying so.

**PD7. Level-up and caught-up parent tasks have no recipient.** (P2)
They are written without `audienceUserId` (`apply-persistence.ts:1237-1255`), so the task center never shows them.

**PD8. A refused brain update is reported to the parent as applied.** (P2)
If brain-svc refuses the effect, the refusal is only logged (`brain-command-delivery.ts:185-211`), and both lesson paths keep reading the old level from the brain row.

## 8. Target design: one video model, connected to the Tutor and the Reasoner

This is the shape the prompts file builds toward. It keeps every invariant of ADR 0017: the overview is never a step, never graded, never blocks the lesson, always has captions and a transcript, and all text and math are drawn by the deterministic renderer, never by generated pixels.

```
validated lesson at the learner's level (delivery band, reading demand)
  │
  ├─► Tutor (aivo-tutor): overview extension writer
  │     ideas, worked examples that are not lesson items, misconceptions, connections
  │     ▼
  │   Reasoner (aivo-reasoner): overview verifier
  │     facts match the lesson, level fit, no item answer revealed, objective alignment
  │     ▼
  │   deterministic composer → 3 to 5 minute storyboard (captions = cues, transcript)
  │     ▼
  ├─► Tutor: shot list for at most a few eligible scenes, closed template vocabulary
  │     ▼
  │   Reasoner: shot list review (scientific correctness of the motion, depiction policy)
  │     ▼
  │   aivo-video (Wan 2.2 I2V from an approved keyframe, 4-step) via the gateway, async job, GPU worker
  │     ▼
  │   clip gates: frame safety, no realistic faces, OCR no-text, photosensitivity,
  │               Reasoner vision review of sampled frames, C2PA manifest
  │     ▼
  └─► render worker: slideshow spine + approved clips + narration → MP4 + captions → private storage
        ▼
      pre-rendered ahead of the lesson → web and mobile players (storyboard fallback always available)
```

The Tutor and the Reasoner are connected to the video model by the shot list and the reviews, never by a free-text prompt. The video model draws pictures only. If any clip fails a gate, its scene stays a slideshow scene. If the whole video is not ready, the storyboard plays.

Engagement with the overview may set a presentation preference (short or full, pace) if the owner allows it (VD6). Lesson evidence, not overview engagement, drives mastery, the next lesson and level suggestions to parents.

## 9. Open findings from the earlier round that this journey depends on

From `docs/release/lesson-journey-fix/COORDINATION.md`, still open at `fbbe8401`:

- L2 and L3 (CC10, blocked on decision D5): the next lesson's generator gets no mastery trend or misconception. Re-checked: `lesson-shell.ts` never sets `masteryTrend`, and no learning-svc code sends `learner_history`. This is the core of "the feedback improves the next lesson".
- V3 (CC12, blocked on D3): no semantic reviewer runs on served lessons in production. A generated overview extension would face the same gap.
- S4 remainder: the offline envelope route checks the curriculum pin but not the learner's level or profile revision.
- CC7 (D1), CC8 (D4), AG1, AG6 and AG8 are open; AG8 matters here because `curriculum_setup_needed` cards would show Approve and Amend buttons that return 409 next to level-change cards.

## 10. Checked and found sound

The explainer composer adds no facts outside the validated lesson. The storyboard cache key carries no learner identity. The render worker's lease, idempotency and late-result discard work as documented. The media route checks the relationship, the asset scope, the session binding and readiness. Parent approval variations reach both lesson paths, the first decision wins, and a level change produces a new lesson cell and therefore a new overview cell. The `aivo-tts` hold in `AIVO_SELF_HOSTED_MODELS` is correct and must stay until a reviewed bundle is bound.
