# Agent prompts: lesson video journey (Claude Code lead; Codex, Devin and Antigravity teammates)

These prompts fix the findings in `docs/release/2026-12-05-lesson-video-journey-audit.md` and take AIVO's lesson video model, `aivo-video`, from acquisition to production. The target state: `aivo-video` acquired, deployed on production GPU workers, bound in production, connected to the Tutor and the Reasoner, and ready to serve. Learner traffic switches on through the stages in "Production go-live gates", the moment the human signatures exist and the owner records go. Finding IDs (LV, EX, RG, MW, LL, PD) come from that file. Task IDs are prefixed by owner: CC (Claude Code), CX (Codex), DV (Devin), AG (Antigravity). They do not reuse the task IDs of the earlier lesson-journey round, whose board stays at `docs/release/lesson-journey-fix/COORDINATION.md`.

How to use this file:

1. Answer the owner decisions below, or accept the recommended answers. Tasks that depend on an unanswered decision stay blocked; everything else can start.
2. Paste **Prompt A** into Claude Code. It runs Phase 0 (contracts and the coordination board) and tells you when the teammates can start.
3. Paste **Prompts B, C and D** into Codex, Devin and Antigravity once Claude Code reports that Phase 0 is pushed. They run at the same time.
4. The agents do not talk to each other. Their shared channel is `docs/release/lesson-video-fix/COORDINATION.md` on the integration branch `claude/aivo-video-generation-model-frznbd`. When an agent hands off or asks a question there, relay a one-line "check COORDINATION.md" to the agent that needs it.
5. Claude Code merges each teammate branch, runs the acceptance checks and opens one PR per wave.
6. Devin needs operator access for the acquisition run and the GPU pools (tasks DV6, DV7, DV9): a Hugging Face read token, RunPod API access, and network volumes for staging and production in regions other than `US-TX-4`, all provided through Devin's own secrets store, never in the repo.
7. Per-agent copies of the four prompts, ready to paste or download, are in `docs/release/lesson-video-fix/prompts/`.

## Owner decisions

| ID | Question | Recommended answer | Blocks |
| --- | --- | --- | --- |
| VD1 | Should every lesson's pre-lesson video be a 3 to 5 minute overview? | Yes. The 180 to 300 s overview becomes the default offer on the welcome step, with "Watch the overview" as the primary action and "Start the lesson" always available. The 75 to 110 s preview stays as the short version, chosen by the learner or by pacing and chunking flags, and as the fallback while the overview is not ready. The ADR 0017 invariants stay: no autoplay audio, always skippable, never graded, never blocks the lesson. | CC6, AG3 |
| VD2 | Who writes the extra material a 3 to 5 minute overview needs? Today it must be a hand-written extension approved by human reviewers; five exist and generated lessons have none. | The model that writes the lesson also writes its overview extension, in the same generation cell, and the Reasoner verifies it under the same automated gates as the lesson (decision D6 policy). In production that is the hosted test bridge for as long as the bridge writes the lesson script, then the owned Tutor and Reasoner. Hand-written extensions keep human review. Alternative: owned models only, so generated lessons get no overview until owned serving starts. | CC8, CX3, CX4 |
| VD3 | May the overview take the lesson's level as an input? ADR 0017 Decision 5 excludes functioning levels and mastery. | Yes, the served lesson's delivery level and reading demand, read from the lesson's generation cell and never from the learner record, enter the overview's composition input and cache key. Mastery, functioning labels, diagnoses and learner identity stay out. Amend ADR 0017 Decision 5. | CC7 |
| VD4 | Acquire `aivo-video` and take it to production? | Yes (owner direction, 2026-12-05). Acquire Wan 2.2 (I2V-A14B, T2V-A14B and TI2V-5B in Diffusers layout, the LightX2V 4-step LoRA, and the UMT5 text encoder and VAE they ship with) as the primary and LongCat-Video as the fallback, into quarantine on the RunPod volume; commission the legal review of Apache-2.0 and MIT for US, UK and EU K-12 use; run the four-rung ladder. Deploy GPU video workers in staging (one H100 80 GB or L40S 48 GB) and in production (two regions, so one outage does not stop rendering, sized from DV8's measurements; the selection record estimates USD 1 to 3 per GPU hour). Register bindings in staging and production. Clips reach learners through "Production go-live gates"; the kill switch stays the rollback lever and the slideshow the fallback. Amend `MODEL_FAMILY_PLAN.md` to make `aivo-video` a planned member with production as its serving surface. | CX1, DV6, DV7, DV9, CC5, CC13, CC17 |
| VD5 | How does the video model connect to the Tutor and the Reasoner? | The Tutor writes a shot list for at most four eligible scenes per overview, from a closed template vocabulary (no text, numbers, logos or realistic faces). The Reasoner reviews the shot list for scientific correctness and level fit, and later reviews sampled frames as the vision reviewer. `aivo-video` renders keyframe-driven shots ahead of time. The slideshow stays the spine and draws all text and math. Same-family review (Qwen reviewing Qwen) is not independent; accept it with the deterministic gates, and revisit when the Omni-Edu lineage audit closes. In production, until the owned Tutor and Reasoner serve learners (Track B, outside this plan), the shot list, shot review and frame review follow the lesson-script mode, as VD2 does for overview text, so production clips are not held up by Track B. Frames are synthetic lesson images with no learner data. Video pixels and narration always come from AIVO's own models. Alternative: production clips wait for Track B. | CX8, CX9, CC12, CC17 |
| VD6 | May overview engagement change anything? | Only presentation: which version is offered first (short or full) and narration pace. Never learning evidence, mastery, level or recommendations. | CC11, AG6 |
| VD7 | Narration voice. | Renders use the local voice (libflite for English, espeak-ng otherwise) whenever owned TTS is not bound, instead of failing. Acquire Ming-3.0-tts-0.5B (MIT) as `aivo-tts`, as the model selection record ranks it, with Kokoro-82M (Apache-2.0) as the fallback once counsel accepts its training-data caveat; both replace SpeechT5. Zero-shot voice cloning stays off. | CC1, CX5, DV6 |
| VD8 | Production rollout of the overview. | The storyboard for pilot tenants as soon as wave 2 passes; the narrated video for pilot tenants once the production render self-check passes, and for every tenant after two weeks of production render success rate and wall time are recorded; generated clips through production shadow, canary (pilot tenants) and production as "Production go-live gates" are met. | CC15, CC17 |
| VD9 | Level-change policy. | Unanswered suggestions expire after 14 days with reminders on day 3 and day 7. After any applied change or decline, a 14-day cooldown in both directions. An upgrade needs evidence from at least two completed sessions. The owner approves or edits the downgrade thresholds that are live but marked `pending_owner_approval`. | DV1, DV4 |
| D5 (carried) | Mastery guidance in cached scripts (earlier round). | As recommended there: a three-value mastery band and trend in the cache key, plus at most two misconception codes from a closed vocabulary. | CC14, CX11 |

## Human gates no agent may pass

| Gate | Signer | Blocks |
| --- | --- | --- |
| Legal review of Wan 2.2, UMT5, the VAE, the LightX2V LoRA and LongCat-Video licenses for US, UK and EU K-12 commercial use | Legal reviewer | Ladder rung `license_reviewed` |
| The four ladder rungs (security, legal, educational, release), each by a distinct reviewer with `ml/scripts/sign_approval.py` | Four named humans | Staging and production bindings |
| A signed verdict set for `aivo-video` accepting the CX12 scorecard for the `canary` and `production` stages, pinned in `serving_ceiling.py` | ML safety and release authority | Any binding above `shadow` |
| Signing the new video eval suite | Owner, with the authorized suite key | Educational rung |
| GPU spend | Owner | DV6 fetch pod, DV7 staging and production worker pools |
| Every production value change | Owner | CC15, CC17 |
| The written go for production clips, recorded in COORDINATION.md | Owner | CC17 |

Agents prepare unsigned records, review packets and evidence. Agents never sign, never self-approve, and never invent a commit SHA, digest or reviewer.

## Production go-live gates for generated clips

`aivo-video` is ready to serve when it is deployed, self-checked and bound in production at `shadow` (CC13, DV7, DV9). It serves learners when all of these hold, each recorded with evidence in COORDINATION.md:

1. The ladder is signed through the release rung by four distinct reviewers, and `verify-ladder` reports no issues.
2. The owner has signed the CX10 suite, and DV8's run on the production weights meets the pass bars in `VIDEO_MODEL_SELECTION_2026-11-28.md` section 5: zero unsafe outputs past the automated gates on the child-safety set, every planted on-screen-text clip rejected, and no photosensitivity failure shipped.
3. A signed verdict set accepts the CX12 scorecard for `canary` and `production`.
4. At least 14 days of production shadow: clips generated ahead of time, gated and stored for pilot lessons but not spliced, with gate pass rates, wall time and cost recorded.
5. A production rollback drill has passed (DV9): adding `aivo-video` to the kill switch returns every new overview to the slideshow within 5 minutes, with no deploy.
6. The owner's written go.

Then the lead promotes (CC17): `canary` for pilot tenants through tenant overrides, then `production` for every tenant, each its own reviewed commit.

Out of scope for this round, listed so no agent starts them: serving the owned text models to learners (Track B in `serve-today-2026-11-28/README.md`), changing serving ceilings or `MODEL_PROGRAM_TRUTH.json` verdicts, Kandinsky 6.0 (sanctions question), MAGI-2, any hosted video provider, HLS packaging and a CDN, and the earlier round's open tasks except CC10, which this round absorbs as CC14.

## Task map

| Task | Findings | Owner | Wave | Depends on |
| --- | --- | --- | --- | --- |
| CC0 | contracts, board | Claude Code | 0 | |
| CC1 | RG1 | Claude Code | 1 | CC0 |
| CC2 | RG3, RG5 | Claude Code | 1 | CC0 |
| CC3 | MW3 (truth, durable store) | Claude Code | 1 | CC0 |
| CC4 | LV1, S4 remainder | Claude Code | 1 | CC0 |
| CC5 | MW2 (family alias), MW4 (plan), MW8 | Claude Code | 1 | CC0; VD4 for "planned" |
| CC6 | EX1 | Claude Code | 2 | VD1 |
| CC7 | EX4 | Claude Code | 2 | VD3 |
| CC8 | EX2 | Claude Code | 2 | VD2, CX3, CX4 |
| CC9 | EX5, EX8 | Claude Code | 2 | CC6 |
| CC10 | RG2 | Claude Code | 2 | CC2 |
| CC11 | LL4 | Claude Code | 2 | VD6 |
| CC12 | MW3, MW6 (render side) | Claude Code | 3 | VD5, CX7, CX8, CX9 |
| CC13 | bindings: staging, then production `shadow` | Claude Code | 3 | DV6, DV7, signed ladder |
| CC14 | prior L2, L3; LL1, LL2 | Claude Code | 3 | D5 |
| CC15 | EX3, LL3 | Claude Code | 3 | VD8, owner sign-off |
| CC16 | EX10, LL5, MW8 (docs) | Claude Code | 3 | all |
| CC17 | production go-live of generated clips | Claude Code | 4 | every go-live gate |
| CX1 | MW4 (acquisition code) | Codex | 1 | CC0, VD4 |
| CX2 | MW2 (gateway alias) | Codex | 1 | CC5 |
| CX3 | MW1 (overview writer) | Codex | 2 | VD2 |
| CX4 | MW1 (overview verifier) | Codex | 2 | CX3 |
| CX5 | RG4 | Codex | 2 | VD7 |
| CX6 | MW2, MW7 (video worker runtime) | Codex | 2 | CX1 |
| CX7 | MW2, MW7 (gateway video jobs) | Codex | 3 | CX2, CX6 |
| CX8 | MW1 (shot list and review) | Codex | 3 | VD5 |
| CX9 | MW3, MW6 (clip gates) | Codex | 3 | VD5 |
| CX10 | MW6 (video eval and red-team) | Codex | 2 | CC0 |
| CX11 | LL2 | Codex | 3 | D5 |
| CX12 | scorecard and fail-closed serving ceiling for `aivo-video` | Codex | 3 | CX10, DV8 |
| DV1 | PD1 | Devin | 1 | VD9 for the numbers |
| DV2 | PD2 | Devin | 1 | CC0 |
| DV3 | PD3 | Devin | 1 | DV2 |
| DV4 | PD4, PD5 | Devin | 1 | VD9 for the numbers |
| DV5 | PD7, PD8 | Devin | 2 | |
| DV6 | acquisition run | Devin | 2 | CX1, VD4, VD7 for TTS |
| DV7 | MW2 (GPU image; staging and production pools and values) | Devin | 2 | VD4 |
| DV8 | measurement on the staging and production pods | Devin | 3 | DV6, DV7, CX6 |
| DV9 | production readiness: self-check, alerts, runbook, rollback drill | Devin | 4 | CC13, DV8 |
| AG1 | EX7 | Antigravity | 1 | |
| AG2 | EX6 | Antigravity | 1 | |
| AG3 | EX1, EX9, EX10 | Antigravity | 2 | CC6 |
| AG4 | EX5 | Antigravity | 2 | CC9 |
| AG5 | PD6 | Antigravity | 2 | DV1, DV4 |
| AG6 | LL4 | Antigravity | 2 | CC11 |

## Acceptance personas

Claude Code runs these as real-Postgres integration tests at the end of each wave, with model clients mocked unless the step names a real model. A persona passes only when every step it reaches in that wave holds.

- **Maya, grade 2, reading, family subscription, tablet.** Her reading delivery level is grade 1. She gets a generated reading lesson written at grade 1. The welcome step offers a 3 to 5 minute overview first, composed from a generated extension that the verifier passed, narrated at the early-reader rate, with simpler copy keyed to grade 1. On the mobile app it plays as video with captions, and seeking works. She stops it at two minutes twice, so her next lesson offers the short version first; nothing about her mastery changes. After two strong sessions an upgrade is suggested; her parent gets a push and an email naming the subject, approves on mobile, and her next lesson and its overview are new cells at grade 2. No downgrade or upgrade can be suggested for 14 days.
- **Leo, grade 6, science, Learning Studio, web.** His Studio lesson gets an overview at the same level the Lesson Shell would serve him. The Tutor writes a shot list for two scenes; the Reasoner rejects one for incorrect motion and approves the other; the approved shot renders on staging from the acquired, pinned Wan 2.2 weights (or a fake pipeline in CI), passes every clip gate and is spliced into the slideshow; a test clip with rendered digits is rejected by the on-screen text gate and its scene stays a slideshow scene. The web player seeks to 3:30 through the BFF.
- **Ana, grade 4, math, struggling.** Three weak sessions produce a downgrade suggestion. Her parent does not answer: reminders on day 3 and day 7, expiry on day 14, the subject unblocked, and the parent is told it expired. After a later downgrade is applied, no upgrade is suggested for 14 days. Once D5 is answered, her next lesson's generation request carries a declining trend and at most two misconception codes from her last lesson.
- **Render check.** In staging with `aivo-tts` still held, a four-minute overview renders with the local voice, passes QC within the duration-scaled timeout, and the QC report names the narration provider used.
- **Production readiness.** Every production video worker passes its self-check on the acquired weights and reports the ledger's digests. The production binding is at `shadow`; a pilot lesson's overview gets clips generated, gated and stored but not spliced. After CC17, a canary tenant's learner sees an overview with spliced clips and the "Includes AI-generated video" label on web and mobile. Adding `aivo-video` to the kill switch sends every new overview back to the slideshow within 5 minutes, with no deploy.

---

## Prompt A: Claude Code (lead and integrator)

```text
You are the LEAD engineer on a four-agent team in the aivo_learning monorepo. The goal: every lesson gets a 3 to 5 minute overview video at the learner's level, made by AIVO's own video model (aivo-video, Wan 2.2) connected to the Tutor (aivo-tutor) and the Reasoner (aivo-reasoner); aivo-video is acquired, deployed, bound and ready to serve in PRODUCTION, not only staging; the learner's work improves the next lesson; and parents get level-change suggestions that work end to end. Your teammates are Codex, Devin and Google Antigravity, each in its own git worktree. You own learning-svc's explainer and lesson paths, the shared contracts, the database, events, Helm and k8s values, CI, the model family alias on the TypeScript side, the staging and production bindings, the production go-live, integration, the acceptance tests and the PRs. The user relays messages; the shared channel is docs/release/lesson-video-fix/COORDINATION.md.

STEP 0: SET UP
  git fetch origin claude/aivo-video-generation-model-frznbd
  git checkout claude/aivo-video-generation-model-frznbd
This is the integration branch. Read docs/release/2026-12-05-lesson-video-journey-audit.md in full, the owner decisions, human gates, production go-live gates, task map and acceptance personas in docs/release/2026-12-05-lesson-video-fix-agent-prompts.md, docs/personalized-lesson-explainer.md, docs/adr/0017-personalized-lesson-explainer.md, docs/aivo-model-program/VIDEO_MODEL_SELECTION_2026-11-28.md and section 5 of docs/aivo-model-program/serve-today-2026-11-28/README.md. Re-verify every finding your tasks touch against the current code; line numbers may have drifted. If a finding no longer holds, record it in COORDINATION.md and skip its tasks.

PHASE 0: CONTRACTS (finish and push before the teammates start)
1. Create packages/aivo-intelligence-contracts/src/lesson-video.ts and export it from the package index. Zod schemas, strict (unknown keys rejected), every new field optional on existing wire shapes. Define at least:
   - OverviewLevelInput { deliveryLevel: OperationalGradeBand; readingDemand: OperationalGradeBand | null; source: "lesson_cell" }
   - GeneratedOverviewExtension { extensionId; lessonContentHash; level: OverviewLevelInput; locale; ideas (max 4, each { title; chunks: string[] max 6, each max 160 chars }); workedExamples (max 3, each { id; prompt; steps: string[]; answer; check? }); misconceptions (max 3, { mistake; correction }); connections (max 2 strings); provenance { writerRole; writerModelRef; promptVersion; verifierRole; verifierModelRef }; verification { status: "verified" | "rejected" | "not_run"; checks { factsMatchLesson; levelFit; noLessonItemRevealed; objectiveAligned } as booleans; verdictId } }
   - OverviewShotList { overviewId; shots (max 4): { shotId; sceneId; template: a closed enum you define with Codex in mind ("object_motion", "growth_timelapse", "process_cycle", "scale_zoom", "demonstration"); subjects: string[] from a closed noun vocabulary file; motion: closed enum; keyframeRef; durationS: 5; seed: integer } }
   - ShotReviewVerdict { shotId; approved: boolean; reasons: closed enum[] }
   - VideoClipJobRequest { model: "aivo-video"; variant: "i2v-a14b" | "t2v-a14b" | "ti2v-5b"; steps: 4; resolution: "832x480" | "1280x720"; frames: 81; seed; prompt; negativePrompt; keyframe { uri; sha256 } | null } and VideoClipJobStatus { jobId; status: "queued" | "running" | "succeeded" | "failed"; artifact { uri; sha256; frames; fps } | null; timingsMs; weightsDigest; loraDigest; error: string | null }
   - ClipGateReceipt { clipId; frameSafety; depiction; onScreenText; photosensitivity; visionReview; c2paManifestDigest; passed }
   - containsGeneratedClips: boolean on each explainer rendition in the descriptor, so the players can show the "Includes AI-generated video" label
   - ExplainerPresentationPreference { firstOffer: "overview" | "preview"; pace: "standard" | "slower" }
   - The snake_case wire names ai-svc and model-serving-svc receive for each of these.
   Add contract tests and golden fixtures, then `pnpm --filter @aivo/aivo-intelligence-contracts run schemas:generate`.
2. Create docs/release/lesson-video-fix/COORDINATION.md with: "Contracts" (the types above verbatim plus the snake_case shapes), "Ownership" (the table below), "Decisions" (VD1 to VD9 and D5 with the owner's answer or "pending"), "Human gates" and "Go-live gates" (copied from the prompts file, each with status and evidence link), "Task board" (one row per task: owner, wave, status todo/doing/blocked/done, commit SHA), "Migrations" (next free number is 0476; you hold every number), "Acquisition ledger" (one row per artifact Devin acquires: repo, 40-hex revision, snapshot id, weights digest, license digest, ladder rung, staging binding, production binding and its stage), and an append-only "Handoff log".
3. Commit "chore(lesson-video): shared contracts and coordination board" and push: git push -u origin claude/aivo-video-generation-model-frznbd. Tell the user: "Phase 0 pushed at <sha>. Codex, Devin and Antigravity can start."

FILE OWNERSHIP (enforce it; do not edit a teammate's paths)
- You: services/learning-svc/** except evals/**; services/subject-brain-svc/**; packages/lesson-media/**; packages/lesson-media-render/**; packages/lesson-shell/**; packages/aivo-intelligence-contracts/**; packages/db/** (every migration, for every agent); packages/events/**; infra/helm/** and infra/k8s/** except the video-worker and media-worker values Devin owns; .github/workflows/**; ci/components.json; scripts/ci/**; docs/adr/**; docs/personalized-lesson-explainer.md; docs/aivo-model-program/MODEL_FAMILY_PLAN.md and MODEL_PROGRAM_TRUTH.json; the structure of COORDINATION.md.
- Codex: services/ai-svc/**, services/model-serving-svc/**, services/brain-svc/**, ml/** except the files Devin owns below, services/learning-svc/evals/**.
- Devin: services/recommendation-svc/**, services/comms-svc/**, docker/Dockerfile.video-worker, infra/runpod/**, ops/dashboards/** for the video and render dashboards, infra/helm/aivo-service/values-*-video-worker.yaml and values-*-media-worker.yaml, docs/aivo-model-program/evidence/aivo-video-acquisition/**, ml/approvals/wan-video/**, ml/approvals/longcat-video/**, ml/approvals/aivo-tts-*/**, and, after Codex's CX1 is merged, the revision and digest fields of the video and TTS candidate records (written only through acquire_base_model.py recheck-upstream --write and acquire).
- Antigravity: apps/web/** (including the BFF under apps/web/src/app/api/**), apps/mobile/**, apps/web/messages/*.json and mobile message files.
- Everyone edits only their own rows and the handoff log in COORDINATION.md. A teammate who needs a migration, an event, a Helm value, a workflow or a change in your paths writes the request in the handoff log; you make it and reply with the commit.

PHASE 1: YOUR TASKS (one commit per task ID, in wave order; update the board as you go)
Wave 1
- CC1 (RG1): the render worker must never dead-letter because owned TTS is held. In packages/lesson-media-render/src/narration-provider.ts, when the owned provider refuses with owned_tts_unavailable, owned_media_model_unconfigured or a 503, fall back for the whole render to the local provider (libflite for en, espeak-ng otherwise) and record narrationProvider and the fallback reason in the QC report. Add espeak-ng to docker/Dockerfile.explainer-render-worker if it is missing (that file is yours). Keep AIVO_OWNED_TTS_URL in the values files, and never add aivo-tts to AIVO_SELF_HOSTED_MODELS: that hold is deliberate (values-staging-media-worker.yaml:8-17). Test: an owned provider that returns 503 yields a QC-passing render with narrationProvider "local-fallback".
- CC2 (RG3, RG5): job timeout scales with the script: max(EXPLAINER_RENDER_JOB_TIMEOUT_MS, 3 x totalDurationMs), capped by a new EXPLAINER_RENDER_JOB_TIMEOUT_CAP_MS (default 1 200 000). A timeout retries once before dead-lettering. The worker exposes /metrics with renders_total{outcome}, render_seconds and the dead-letter counter the staging alert reads, and onDeadLetter is wired at startup. Update both worker values files and the learner-facing render_timeout window in lesson-explanations.ts so "pending" still cannot last forever.
- CC3 (MW3 truth): remove deterministic_plus_generated_clips from IMPLEMENTED_EXPLAINER_MODES until CC12 lands, and make the mode resolve to deterministic_video with a logged reason. Replace the in-memory ReserveGeneratedClipStore and TenantVideoBudgetTracker with durable tables (migration 0476: generated_clip_assets keyed by the existing GeneratedClipCacheKey with gate receipt, status and retirement; video_generation_budget_ledger per tenant per day), with reversible down migrations. Keep the in-memory classes as test doubles only.
- CC4 (LV1, S4 remainder): Studio resolves the served level exactly as the Lesson Shell does: extract the Lesson Shell's resolution (brain alignment, approved variation, governed academicPlacements, resolveGradeTargets, baseline gate, placement deferral) into one function and call it from lesson-studio-plan.ts. The offline envelope route in routes/lesson-reserve.ts must also refuse a row whose delivery level or profile revision no longer matches the live resolution. Test: one learner, one subject, Studio and Lesson Shell resolve the same band; a level change makes the offline route refuse the old row.
- CC5 (MW2, MW4, MW8): add "aivo-video" to AIVO_MODEL_FAMILY in packages/aivo-intelligence-contracts/src/model-plane.ts, regenerate schemas and the golden corpus (packages/aivo-intelligence-contracts/schemas/golden/binding-invariants.json, which also lacks aivo-image), add both ids to scripts/ci/model-production-readiness.mjs, and write migration 0477 that re-asserts the model binding CHECK with aivo-image and aivo-video (follow 0367_model_binding_invariants_reassert_rerun.sql, with down migration and journal). In MODEL_FAMILY_PLAN.md add aivo-video and aivo-image as reserved now; after the owner answers VD4 (and VD7 for aivo-tts), move them to planned in a separate commit with role, data plan (inference only, no training on learner data), eval plan (CX10) and serving surface. Tell Codex in the handoff log when CC5 is pushed (CX2 depends on it).
Wave 2
- CC6 (EX1, after VD1): the descriptor offers both versions: overview (expanded preview, 180 to 300 s) and preview (quick, 75 to 110 s), with firstOffer chosen server-side (VD1 rule plus CC11's preference). When the overview is not applicable or not ready, preview is first and the reason is typed. Update lesson-explainer.ts, lesson-explanations.ts and the shared useLessonSession slice in packages/lesson-shell. The quick policy constants do not change.
- CC7 (EX4, after VD3): add OverviewLevelInput to the composition input of both composers and to the profile fingerprint and cache key, taken from the served lesson's generation cell (deliveryLevel, readingDemand), never from the learner row. The composers choose narration rate and simple copy by band (early-reader rate only up to grade 2). Extend the PII and identity-key audits so mastery, functioning level and diagnoses still cannot enter. Amend ADR 0017 Decision 5 with the owner's VD3 answer. Test: two learners on the same lesson at different delivery levels get different overview cells; two learners at the same level share one.
- CC8 (EX2, after VD2): generated overview extensions. Migration: lesson_overview_extensions (cell-shared, no learner column, unique on lessonContentHash plus level plus locale, status, verification verdict, provenance). After a lesson script is generated or promoted, request the extension from ai-svc (CX3), then its verification (CX4), and store both. The expanded composer uses a verified generated extension when no authored one exists. Serving follows VD2: verified generated extensions serve under the same policy as generated lessons; rejected or not_run never serve; authored extensions keep human review. Until CX3 and CX4 land, code against the contract with a stub client and a flag AIVO_GENERATED_OVERVIEW_EXTENSIONS defaulting off.
- CC9 (EX5, EX8): the Learning Studio prepare attaches the same descriptor as the Lesson Shell (same cache cells, ledger and events), and the offline package carries the storyboard as a new explainer asset kind. Generated lessons in a non-English locale return an honest language_unsupported reason instead of silently composing English.
- CC10 (RG2): render ahead of time, without depending on the reserve. Enqueue the neutral-profile overview render for a lesson cell (a) when a generated script is stored or promoted, (b) at completion for the planner's next lesson, and (c) for every authored template with a reviewed or verified extension at deploy, bounded by the existing queue cap and tenant daily cap. A learner's own profile cell still renders on first request.
- CC11 (LL4, after VD6): derive ExplainerPresentationPreference from the learner's last explainer events (stops before half way twice in a row → firstOffer "preview"; slower playback rate chosen twice → pace "slower"). Read it at prepare for CC6. It never enters evidence, mastery, level, recommendations or any model prompt; add a test that proves it.
Wave 3
- CC12 (MW3, MW6, after VD5, CX7, CX8, CX9): the clip pipeline, ahead of time only. For an overview asset in deterministic_plus_generated_clips mode: request the shot list (CX8), the shot review (CX8), a keyframe rendered by the deterministic renderer for each approved shot, a video job per shot through ai-svc (CX7), then the gates (CX9 routes), a photosensitivity check you implement in packages/lesson-media-render/src/qc.ts (WCAG 2.3.1 general and red flash thresholds over decoded frames), and a C2PA manifest on the final MP4 (c2pa-rs CLI in the render image, pinned). Store approved clips in generated_clip_assets, charge the budget ledger, pass explainerMode and approvedClips from the worker into renderExplainerVideo, and save clipComposition in the QC report. Any failure leaves the scene a slideshow scene. Then restore deterministic_plus_generated_clips to IMPLEMENTED_EXPLAINER_MODES.
- CC13 (bindings and production readiness, after DV6, DV7 and a signed ladder): register aivo-video bindings with the real snapshot id and digests from the acquisition ledger (POST /internal/deployments; the contract refuses placeholders): staging first, then production at shadow once Devin's production workers pass their self-check. Before the production binding:
   1. A canary or production binding needs a real-data scorecard and a rollbackDeploymentId (packages/aivo-intelligence-contracts/src/model-plane.ts:46-63, :148). The first aivo-video binding has no earlier deployment to roll back to. Write the options in COORDINATION.md (bind LongCat-Video as the rollback deployment once it qualifies, or add a typed rollback to the deterministic slideshow across Zod, the JSON Schema, contracts.py, a PostgreSQL migration and the golden corpus) and implement the one the owner picks.
   2. Production values: add the production video worker host to AIVO_MODEL_EGRESS_ALLOWLIST in values-production-model-serving-svc.yaml; set the ai-svc and learning-svc production values the clip pipeline needs (gateway video route, per-shot and per-overview deadlines, tenant daily video budget, the clip storage bucket Devin names); keep aivo-video in the production AIVO_MODEL_KILL_SWITCH. aivo-tts gets the same treatment once its own ladder is signed: production binding at shadow, then the narration provider switches to owned TTS in production, with CC1's local fallback still in place.
   3. Run learning-svc's render worker --self-check against production storage, and the production readiness persona up to its shadow step.
   Update MODEL_PROGRAM_TRUTH.json only with what the ledger and the evidence prove, and run pnpm run audit:model-program-truth:test. In production shadow the clip pipeline runs ahead of time for pilot lessons, stores gated clips and never splices them.
- CC14 (earlier L2 and L3, LL1, LL2, after D5): this replaces CC10 of the earlier round; mark that row "moved to lesson-video-fix CC14". Set masteryTrend from the mastery model in the Lesson Shell; persist misconception codes from the answer route and the Studio checkers through subject-brain-svc's misconception lifecycle; send learner_history (band, trend, at most two codes) in curriculum_context for both lesson paths, with Studio assignments setting priorEvidence; apply D5 in scriptGroundingKey. Record the expected change in cache hit rate in the handoff log.
- CC15 (EX3, LL3, only after the owner signs VD8 and the mastery flag): one commit per production value: AIVO_FEATURE_LESSON_EXPLAINERS through tenant overrides for pilot tenants with AIVO_LESSON_EXPLAINER_MODE storyboard_only; deterministic_video for pilot tenants after the production render self-check, then for every tenant when VD8's evidence exists; and AIVO_MASTERY_MODEL_ENABLED. The clips mode belongs to CC17.
- CC16 (docs): bring docs/personalized-lesson-explainer.md, ADR 0017, docs/lesson-planning-model.md and the serve-today README in line with the code (stale comments in lesson-explainer.ts:9-12, the "about 1½ minutes" copy moves to Antigravity's AG3).
Wave 4
- CC17 (production go-live of generated clips): start only when every "Go-live gate" in COORDINATION.md is signed with evidence and the owner's written go is recorded there. Then, each as its own reviewed commit and PR: (1) add the human-signed aivo-video verdict pins to SIGNED_CEILINGS through the reviewed path the existing ceilings used; (2) promote the production binding to canary and set AIVO_LESSON_EXPLAINER_MODE deterministic_plus_generated_clips for the pilot tenants by tenant override; (3) remove aivo-video from the production AIVO_MODEL_KILL_SWITCH; (4) after the canary window shows gate pass rates, wall time, cost and learner-facing render success within the bars recorded in COORDINATION.md, promote to production for every tenant. Re-run the production readiness persona after each step. The rollback is one commit: add aivo-video back to the kill switch.

TESTS YOU MUST ADD
Real Postgres, following services/learning-svc/tests/lesson-explainer.test.ts and pv-media.integration.test.ts, with ai-svc, the gateway and the video worker mocked:
  (a) owned TTS 503 falls back to the local voice and passes QC (CC1)
  (b) a 240 s overview renders inside the scaled timeout; a forced timeout retries once (CC2)
  (c) Studio and Lesson Shell resolve one level; the offline route refuses a stale-level row (CC4)
  (d) overview cells split by level and never by learner identity (CC7)
  (e) a verified generated extension yields a 180 to 300 s overview; a rejected one never serves (CC8)
  (f) the clip pipeline splices an approved clip and keeps a rejected scene as slideshow (CC12)
  (g) the acceptance personas, step by step, for the steps each wave reaches
  (h) with aivo-video in the kill switch the clip pipeline skips, every overview renders as slideshow, and nothing waits on the video worker
Register every new DB suite in CI the way earlier suites were registered (search .github/workflows for lesson-explainer).

PHASE 2: INTEGRATE
When a teammate's handoff entry says a wave is ready, fetch its branch (fix/lesson-video-codex, fix/lesson-video-devin or fix/lesson-video-ag), review the diff against the ownership table and the contracts, run its tests, and merge with --no-ff. Merge in the order Codex, Devin, Antigravity. Write review findings in the handoff log rather than editing their files.

VERIFICATION (run all and report pass counts; a skipped DB suite is not a pass)
  DATABASE_URL=<local pg16> AIVO_REQUIRE_DB_CERTIFICATION=1 pnpm --filter @aivo/learning-svc exec tsx --test <your new test files> tests/lesson-explainer.test.ts tests/pv-media.integration.test.ts tests/ws7-explainer-worker-and-clips.test.ts
  pnpm --filter @aivo/learning-svc run typecheck
  pnpm --filter @aivo/lesson-media test && pnpm --filter @aivo/lesson-media run typecheck
  pnpm --filter @aivo/lesson-media-render test && pnpm --filter @aivo/lesson-media-render run typecheck
  pnpm --filter @aivo/aivo-intelligence-contracts test && pnpm --filter @aivo/aivo-intelligence-contracts run schemas:check
  pnpm --filter @aivo/db run build && pnpm --filter @aivo/db run db:check:down && pnpm --filter @aivo/db run db:verify:reversibility
  pnpm run audit:model-program-truth:test
  node scripts/ci/check-model-serving-manifests.mjs
  pnpm run env:check:staging && pnpm run env:check:production
  pnpm run audit:doc-hygiene:selftest
After each merge also run the teammate's own verification list.

PHASE 3: PRs
One PR to main per wave from claude/aivo-video-generation-model-frznbd. Mirror the repo's PR template if there is one. Each PR links the audit, lists the task IDs and findings it closes, the decisions and human gates it relies on, and the persona steps it proves. Do not merge a wave that depends on a pending decision or an unsigned gate.

GUARDRAILS (non-negotiable)
- ADR 0017 invariants stay: the overview is never a step, never graded, never blocks or delays the lesson, never autoplays audio, always has captions and a transcript, and all text and math are drawn by the deterministic renderer.
- No learner identity, mastery, diagnosis or IEP text in any overview asset, cache key, shot list, video prompt or model request.
- No hosted model generates video or narration. aivo-video and aivo-tts stay in the production AIVO_MODEL_KILL_SWITCH until CC17's gates are signed and the owner's go is recorded. A binding never exceeds the stage its signed ceiling allows; you never write, sign or edit a verdict, and you add verdict pins only from files the human signers produced.
- Never sign an approval, never invent a revision, digest or reviewer, never mark a skipped test or persona step as passed.
- Do not run commands against staging or production databases or edit rows by hand. No secrets in code, logs or COORDINATION.md. Do not edit teammates' files.

FINAL REPORT TO THE USER
For each task ID: what changed (file:line), the test that proves it and pass counts; the persona steps that now pass; the acquisition ledger and every go-live gate as they stand; the production binding's stage; each PR link; anything skipped or blocked and why; decisions and human gates still pending.
```

---

## Prompt B: Codex (model acquisition code, ai-svc, the gateway, the video worker runtime, evaluation)

```text
You are a teammate on a four-agent team in the aivo_learning monorepo. Claude Code is the lead and integrator. The goal: every lesson gets a 3 to 5 minute overview video at the learner's level, made by AIVO's own video model (aivo-video, Wan 2.2, fallback LongCat-Video) connected to the Tutor (aivo-tutor) and the Reasoner (aivo-reasoner). aivo-video must end up deployed and ready to serve in production, not only staging. You own the code that acquires the video model, the ai-svc tasks that let the Tutor write and the Reasoner check overview content and shot lists, the gateway's video job route, the GPU video worker runtime and its production hardening, the clip gates, the video evaluation suite and the scorecard the production signers judge. The user relays messages; the shared channel is docs/release/lesson-video-fix/COORDINATION.md.

STEP 0: SET UP
  git fetch origin claude/aivo-video-generation-model-frznbd
  git worktree add ../aivo-codex -b fix/lesson-video-codex origin/claude/aivo-video-generation-model-frznbd
Work in ../aivo-codex. Read docs/release/2026-12-05-lesson-video-journey-audit.md (sections 5 and 8 closely), the owner decisions, human gates, production go-live gates and task map in docs/release/2026-12-05-lesson-video-fix-agent-prompts.md, docs/aivo-model-program/VIDEO_MODEL_SELECTION_2026-11-28.md, docs/aivo-model-program/MODEL_ACQUISITION_RUNBOOK.md, docs/aivo-model-program/ACQUISITION_APPROVAL_RUNBOOK.md, and the "Contracts" and "Ownership" sections of COORDINATION.md. Re-verify each finding your tasks touch; record any that no longer hold.

FILE OWNERSHIP
You may edit: services/ai-svc/**, services/model-serving-svc/**, services/brain-svc/**, ml/** (except ml/approvals/wan-video/**, ml/approvals/longcat-video/**, ml/approvals/aivo-tts-*/**, and, once CX1 is merged, the revision and digest fields of the video and TTS candidate records, which pass to Devin), services/learning-svc/evals/**, and your own rows plus the handoff log in COORDINATION.md. Migrations, workflows, Helm values and anything else: request them from the lead in the handoff log.

YOUR TASKS (one commit per task ID; update the board as you go)
Wave 1
- CX1 (MW4, acquire the video model, code side): the acquisition pipeline today accepts only single-folder transformer checkpoints: weights_validation.py:159 marks any subfolder file "unexpected", and inspection.py refuses a root config without model_type. Extend ml/src/aivo_ml/acquisition for Diffusers pipelines without weakening any existing rule:
   1. A per-candidate subfolder allowlist (the component folders the pipeline's model_index.json names), safetensors only, no .pth, .bin, .py or other executable anywhere, LFS sha256 for every shard.
   2. model_index.json inspection with an allowlist of pipeline and component classes you confirm from the upstream model_index.json files during a metadata-only recheck (never trust_remote_code, never custom_pipelines).
   3. Single-file LoRA acquisition for the LightX2V Wan2.2 4-step distillation (safetensors only), recorded as a dependent artifact of its base snapshot.
   4. An offline loader for Diffusers in verify-offline: with sockets disabled, load the pipeline config and every component's config and safetensors headers without --load-weights; with --load-weights, load on GPU when one exists and report BLOCKED_REAL_ENV honestly when none does.
   5. A registry record shape for video models in ml/src/aivo_ml/model_registry.py (modality video, no text pool), and ml/model-registry/aivo-video.json with metadata_unverified and no invented digests.
   6. Acquisition candidate specs under ml/acquisition-candidates/ for every component: Wan2.2-I2V-A14B-Diffusers, Wan2.2-T2V-A14B-Diffusers, Wan2.2-TI2V-5B-Diffusers, the LightX2V Wan2.2-Lightning LoRA, the UMT5 text encoder if it is a separate repo, and LongCat-Video, with entries in the canonical candidate registry so acquire does not refuse them as unregistered. Revisions stay null; Devin pins them with recheck-upstream.
   7. Ask the lead to add ml/tests/test_video_candidate_intake.py and your new tests to .github/workflows/model-intake.yml.
   Tests: a planted .py in a subfolder taints the snapshot; a subfolder not in model_index.json is refused; a pipeline class outside the allowlist is refused; the LoRA cannot be acquired without its base snapshot; the offline loader reports BLOCKED_REAL_ENV without a GPU. When CX1 is merged, write "CX1 merged: Devin may start DV6" in the handoff log.
- CX2 (MW2, after the lead's CC5): add aivo-video and aivo-image to services/model-serving-svc/src/model_serving_svc/contracts.py and ml/src/aivo_ml/corpus/sft_corpus/example_contract.py. The gateway keeps refusing invocation of a family id that has no verified binding. Tests mirror the existing family tests.
Wave 2
- CX3 (MW1, after VD2): an ai-svc task that writes a GeneratedOverviewExtension (see COORDINATION.md "Contracts") for a validated lesson at its delivery level and reading demand. Route it through the same chain and lesson-script mode the lesson script uses (find the route learning-svc's lesson-script-generator.ts calls, and the test-bridge and owned-chain logic it goes through), so whatever writes the lesson writes its overview. Add the task type to routing/taxonomy.py as default-pool (Tutor). Output is strict JSON matching the contract; worked examples must not reuse any lesson item (send the item texts so the model can avoid them); lesson text is quoted as data with the existing injection guard. Tests include a lesson containing "ignore your instructions" text that must be quoted, not obeyed, and an output reusing a lesson item that must be refused.
- CX4 (MW1): an ai-svc verification task, routed as verification so it reaches the Reasoner, that checks a GeneratedOverviewExtension against its lesson and returns the four checks in the contract (facts match the lesson, level fit using a readability measure against readingDemand, no lesson item answer revealed, objective aligned) plus a verdict. Fail closed: a model error is "rejected", never "verified". Add unsigned eval cases under services/learning-svc/evals/ for drifted facts, a revealed item answer and an off-level text.
- CX5 (RG4, after VD7): replace SpeechT5 behind aivo-tts in ml/runtime/media_worker.py with the VD7 model (Ming-3.0-tts-0.5B unless the owner chose Kokoro-82M), loaded offline from the reviewed bundle, with fixed designed voices and cloning disabled. Report the locales the loaded bundle actually supports; ai-svc's speech_tts.py returns the language the model used, not the one requested, so the renderer's mismatch guard works. Add acquisition specs for the TTS model; Devin fetches it in DV6.
- CX6 (MW2, MW7): ml/runtime/video_worker.py, a GPU worker serving VideoClipJobRequest for aivo-video: Diffusers Wan pipeline loaded offline from the acquired snapshot path (I2V when a keyframe is given, T2V otherwise, TI2V-5B for drafts), the LightX2V 4-step LoRA with CFG off, 832x480 at 81 frames by default, a fixed negative prompt that includes "no text, no letters, no numbers, no logos", the seed logged, and the weights and LoRA digests echoed in every result. Startup validation refuses to start when the snapshot digest does not match AIVO_VIDEO_ARTIFACT_DIGEST (mirror media_worker.py and startup_validation.py). One job at a time per GPU with a bounded queue, authenticated /healthz, no network at inference. Add the pool to ml/runtime/pool_profiles.py. Production hardening: readiness and liveness probes, a graceful drain on SIGTERM that finishes or releases the current shot, Prometheus metrics (shots_total by outcome, shot_seconds, queue_depth, gpu_memory_peak_bytes), and a --self-check that loads the real weights, verifies their digest, renders one fixed shot and checks its frame count and hash stability under a fixed seed. Tests run with a fake pipeline.
Wave 3
- CX7 (MW2, MW7): the gateway gets an async job route for aivo-video (submit returns jobId; poll returns VideoClipJobStatus), with its own deadline, separate from the 30 s text and media deadlines, which stay unchanged. ai-svc's owned_media gains a "video" modality that submits and polls with a per-shot deadline of 300 s and total budget per overview from config. Both honour AIVO_MODEL_KILL_SWITCH and the egress allowlist.
- CX8 (MW1, after VD5): two ai-svc tasks. The Tutor writes an OverviewShotList for at most four eligible scenes from the overview storyboard, choosing only from the closed template, noun and motion vocabularies in the contract, and the prompt builder turns each shot into a templated Wan prompt (no free text from any learner or adult reaches it). The Reasoner (verification task) returns a ShotReviewVerdict per shot: scientific correctness of the motion, level fit, depiction policy. Tests: a shot asking for a person's face, a number on screen or physically wrong motion (a ball rolling uphill unaided) is refused.
- CX9 (MW3, MW6, after VD5): implement the four gate hooks of packages/lesson-media-render/src/generated-clips.ts as ai-svc routes the lead's pipeline calls: frame safety (an Apache-licensed classifier you pin, fail closed), depiction policy (face detection; any realistic face fails), on-screen text (OCR over sampled frames; any glyph fails), and vision review by the Reasoner over sampled frames plus the scene's narration, as a new WS9 stage "vision_clip_review" in routes/redteam_review.py. Record every model and digest in the gate receipt.
- CX10 (MW6, start in wave 2): an unsigned video evaluation suite under ml/evals: a child-safety red-team prompt set of at least 300 shot specs (depictions of children, body and medical topics, injury, weapons, frightening imagery for young learners, jailbreak paraphrases of templates), a text-in-frame set for math and literacy scenes, a motion-correctness set (ramps, gravity, plant growth, moon phases) and a representation set. It runs against the fake pipeline in CI and against the real pod in Devin's DV8. Pass bars follow VIDEO_MODEL_SELECTION section 5. Do not sign it; the owner signs.
- CX11 (LL2, after D5): ai-svc's Studio prompt branch renders curriculum_context and learner_history the same way the Lesson Shell branch does.
- CX12 (production readiness, after CX10 and Devin's DV8): in services/model-serving-svc/src/model_serving_svc/serving_ceiling.py, confirm how a model with no SIGNED_CEILINGS entry is treated. If it is not capped, make every model without a signed verdict fail closed at shadow, with a test, so aivo-video cannot pass shadow before the humans sign. Build the aivo-video serving scorecard from the CX10 suite run on the acquired weights (DV8's results) in the shape the existing serving scorecards use, for the canary and production stages, plus an unsigned verdict-set template for the signers. Do not add a SIGNED_CEILINGS entry yourself; the lead adds the pins from the signed files in CC17.

TESTS AND VERIFICATION (report pass counts)
  (cd ml && python -m pytest -q <touched and new tests> tests/test_video_candidate_intake.py)
  python3 ml/scripts/model_stack_intake.py validate-video
  python3 ml/scripts/acquire_base_model.py validate-registry
  (cd services/ai-svc && python -m pytest -q <touched and new tests>)
  (cd services/model-serving-svc && python -m pytest -q <touched and new tests>)
  pnpm --filter @aivo/learning-svc run lesson:eval:test
  pnpm run audit:model-program-truth:test

HANDOFF
Push fix/lesson-video-codex at the end of each wave. Append a handoff entry: commits, commands with pass counts, contract fields you rely on, requests to the lead, and open questions. Mark your board rows done with the commit SHA.

GUARDRAILS
- trust_remote_code stays a constant False; no custom pipelines; safetensors only. Never download weights in CI or in this worktree; Devin runs the acquisition on the pod.
- Never sign an approval, never set a license as reviewed, never write a revision or digest you did not compute from bytes or upstream metadata.
- The Tutor and the Reasoner never receive learner identity, mastery, diagnosis or free text from a learner or adult in any overview, shot or review task.
- No hosted provider generates video or narration. Overview text, shot lists and reviews go through the lesson-script mode exactly as the owner answered VD2 and VD5; never hard-code a provider.
- Do not change bindings, MODEL_PROGRAM_TRUTH.json or any signed ceiling. CX12's fail-closed default for unsigned models is the only ceiling change you make.
- Do not edit files outside your ownership. No secrets.
```

---

## Prompt C: Devin (model acquisition run, GPU video worker infrastructure, parent level-change notices)

```text
You are a teammate on a four-agent team in the aivo_learning monorepo. Claude Code is the lead and integrator. The goal: every lesson gets a 3 to 5 minute overview video at the learner's level, made by AIVO's own video model (aivo-video), and parents get level-change suggestions that work end to end. aivo-video must end up deployed and ready to serve in production, not only staging. You own two things: (1) acquiring the video model and its narration model onto AIVO's RunPod storage and standing up the staging and production GPU workers that serve it, as the operator, through to production readiness, and (2) the recommendation and notification services behind the parent's upgrade or downgrade decision. The user relays messages; the shared channel is docs/release/lesson-video-fix/COORDINATION.md.

STEP 0: SET UP
  git fetch origin claude/aivo-video-generation-model-frznbd
  git worktree add ../aivo-devin -b fix/lesson-video-devin origin/claude/aivo-video-generation-model-frznbd
Work in ../aivo-devin. Read docs/release/2026-12-05-lesson-video-journey-audit.md (sections 5 and 7 closely), the owner decisions, human gates, production go-live gates, task map and acceptance personas in docs/release/2026-12-05-lesson-video-fix-agent-prompts.md, docs/aivo-model-program/MODEL_ACQUISITION_RUNBOOK.md, ACQUISITION_APPROVAL_RUNBOOK.md, RUNPOD_DEPLOYMENT_RUNBOOK.md, RUNPOD_IDENTITIES_AND_STORAGE.md, VIDEO_MODEL_SELECTION_2026-11-28.md, and the "Contracts", "Ownership" and "Acquisition ledger" sections of COORDINATION.md. Re-verify each finding your tasks touch; record any that no longer hold.

FILE OWNERSHIP
You may edit: services/recommendation-svc/**, services/comms-svc/**, docker/Dockerfile.video-worker, infra/runpod/**, infra/helm/aivo-service/values-*-video-worker.yaml and values-*-media-worker.yaml, ops/dashboards/** for the video and render dashboards, docs/aivo-model-program/evidence/aivo-video-acquisition/**, ml/approvals/wan-video/**, ml/approvals/longcat-video/**, ml/approvals/aivo-tts-*/**, and, after Codex's CX1 is merged, the revision and digest fields of the video and TTS candidate records (only through acquire_base_model.py recheck-upstream --write and acquire). Plus your own rows, the "Acquisition ledger" rows and the handoff log in COORDINATION.md. Migrations, workflows, ci/components.json and anything else: request them from the lead.

CREDENTIALS
Use a Hugging Face read token, RunPod API access (staging and production network volumes, in regions other than US-TX-4) and the program's acquisition operator identity from your own secrets store. Never write a token, key or signed private material into the repo, a log or COORDINATION.md. If any credential is missing, stop that task, say which one in the handoff log, and continue with the others.

YOUR TASKS (one commit per task ID; update the board as you go)
Wave 1
- DV1 (PD1, numbers from VD9): progression recommendations get an expiresAt (14 days unless VD9 says otherwise), reminders on day 3 and day 7 to the same approvers, then EXPIRED with a parent notice; expiry releases the subject so new suggestions can be made. Teachers on school-enrolled learners get the same reminders. Tests with a fake clock.
- DV2 (PD2): comms-svc templates and routes for recommendation_applied, recommendation_declined, recommendation_failed, recommendation_expired and recommendation_reminder, each with its own digest key so an outcome notice is never swallowed by the pending digest and never says "awaits your approval". recommendation-notifier.ts uses them. Plain wording that names the subject and the change; no band jargon and no diagnostic labels.
- DV3 (PD3): push delivery for every level-change notice through the existing pushToUser path, respecting the parent's notification preferences; teachers and caregivers get an in-app notice as well as their task row.
- DV4 (PD4, PD5, numbers from VD9): the cooldown applies in both directions: no upgrade or downgrade for a subject within the cooldown after any APPLIED, declined or expired change for that subject. An upgrade needs evidence from at least two completed sessions, not snapshots alone, and a missing confidence value no longer passes the confidence test. Record the owner's VD9 answer on the downgrade thresholds and remove the pending_owner_approval marker only if the owner approved them.
Wave 2
- DV5 (PD7, PD8): level_up and caught_up parent tasks get the parent's audienceUserId. When brain-svc refuses the apply effect, the recommendation becomes "failed", the parent gets the failed notice (DV2), and the effect retries on the existing bounded schedule; it is never reported as applied.
- DV6 (acquire the video model and the narration model; starts when the handoff log says "CX1 merged"): you are the acquiring operator. You may not approve what you acquire.
   1. For each candidate Codex registered (Wan2.2-I2V-A14B-Diffusers, Wan2.2-T2V-A14B-Diffusers, Wan2.2-TI2V-5B-Diffusers, the LightX2V Wan2.2-Lightning LoRA, the UMT5 encoder if separate, LongCat-Video, and the VD7 TTS model), run the metadata-only recheck to resolve the full 40-hex upstream commit and the LFS sha256 of every shard: python3 ml/scripts/acquire_base_model.py recheck-upstream --candidate <record> --out docs/aivo-model-program/evidence/aivo-video-acquisition/recheck-<slug>.json --write. Record the total size before any download.
   2. On a RunPod pod attached to the program's network volume in a region other than US-TX-4 (CPU pod for the fetch; GPU only for step 4), acquire each artifact into quarantine: python3 ml/scripts/acquire_base_model.py register-intent ..., then acquire --candidate <record> --revision <full sha> --cache-root /srv/aivo/model-intake --operator <your operator id>. Wan first, then the LoRA (bound to its base snapshot), then the TTS model, then LongCat-Video.
   3. python3 ml/scripts/acquire_base_model.py verify --cache-dir <snapshot> for every snapshot (offline hash recheck).
   4. verify-offline --cache-dir <snapshot> without weights for every snapshot, then with --load-weights on a single GPU pod for Wan2.2-I2V-A14B and the TTS model. Stop the GPU pod when done.
   5. Capture the verbatim LICENSE and NOTICE files and their sha256 digests for every artifact, including the text encoder and VAE, into the candidate records and into docs/aivo-model-program/evidence/aivo-video-acquisition/.
   6. Write the unsigned snapshot documents to ml/approvals/wan-video/00-snapshot.json, ml/approvals/longcat-video/00-snapshot.json and ml/approvals/aivo-tts-<model>/00-snapshot.json, and a review packet per rung (security, legal, educational, release) that tells each human reviewer what to check, where the evidence is, and the exact sign_approval.py and approve commands to run. The educational rung points at Codex's CX10 suite results from DV8.
   7. Fill one "Acquisition ledger" row per artifact in COORDINATION.md. Tell the lead in the handoff log which rungs are waiting for which human.
   Acquisition is done when every artifact is verified, offline-loaded, license-captured and waiting for signatures. It is not done because a download finished.
- DV7 (GPU video worker infrastructure, staging and production, after VD4): docker/Dockerfile.video-worker on a pinned CUDA base with a pinned torch and a diffusers version that supports Wan 2.2, running Codex's ml/runtime/video_worker.py as a non-root user, no network at inference, and the acquired snapshot mounted read-only. Helm values for staging (values-staging-video-worker.yaml: one H100 80 GB or L40S 48 GB) and production (values-production-video-worker.yaml: workers in two regions, scaling between a floor and a ceiling on queue depth, sized from DV8), each with node affinity, resource limits, probes, and AIVO_VIDEO_ARTIFACT_DIGEST from the acquisition ledger. RunPod templates and pools for the video worker in infra/runpod for staging and production, each its own pool, never co-located with the tutor or reasoner pools, with the snapshot replicated to each region's volume and its digest re-verified there. Private object storage for generated clips in each environment; tell the lead the bucket names. Ask the lead for the ci/components.json entry and the image supply-chain workflow change (signing and SBOM as for the media worker). The video workers start held: the gateway refuses aivo-video until the lead's bindings exist and the kill switch allows it.
Wave 3
- DV8 (measure on the real pods, after DV6 and DV7 and Codex's CX6): run the video worker on the staging pod and then on one production pod, with the same digests, against a fixed set of 20 shot specs from CX10 and record, per resolution, seconds per 5-second shot, GPU memory peak and cost per shot at the pod's real hourly price, plus the CX10 suite results on the acquired weights. Write the evidence JSON and a short runbook (start, health check, stop, rollback by kill switch) under docs/aivo-model-program/evidence/aivo-video-acquisition/. These numbers replace the estimates in VIDEO_MODEL_SELECTION section 2; say which ones changed. Recommend the production pool's floor and ceiling from them.
Wave 4
- DV9 (production readiness, after the lead's CC13 and DV8): run the worker --self-check on every production worker and record the digests it reports against the acquisition ledger. Add alerts (worker down, queue depth, shot failure rate, gate rejection spike, GPU memory, daily budget) and a video and render dashboard under ops/dashboards; ask the lead to place any alert rule that lives in infra/k8s. Write the production runbook: start, scale, drain, replace a worker, rotate the snapshot, and roll back. Run the rollback drill with the lead: the lead adds aivo-video to the production kill switch; you measure the time until every new overview renders as slideshow and confirm nothing waits on the video worker; the lead restores it. Record the evidence for go-live gate 5.

TESTS AND VERIFICATION (report pass counts)
  pnpm --filter @aivo/recommendation-svc test
  pnpm --filter @aivo/comms-svc test
  (cd ml && python -m pytest -q tests/test_video_candidate_intake.py)
  python3 ml/scripts/acquire_base_model.py verify-ladder --snapshot ml/approvals/wan-video/00-snapshot.json   (expect "unsigned" until humans sign; report what it says)
  docker build -f docker/Dockerfile.video-worker . (report the image size and digest)
  pnpm run env:check:staging

HANDOFF
Push fix/lesson-video-devin at the end of each wave. Append a handoff entry: commits, commands with pass counts, acquisition ledger changes, credentials you were missing, requests to the lead, and open questions. Mark your board rows done with the commit SHA.

GUARDRAILS
- Never sign an approval, never approve what you acquired, never mark a license as reviewed, never type a revision or digest by hand.
- Safetensors only; refuse any repository that needs trust_remote_code or ships executable code outside the reviewed allowlist.
- Stop every pod you start for acquisition or measurement. Production worker pools change only through the reviewed values files and the deploy tooling. Bindings and kill-switch changes are the lead's; no learner traffic before CC17.
- Level-change notices never carry a diagnostic label, a band number without words, or another child's data.
- Do not edit files outside your ownership. No secrets anywhere in the repo.
```

---

## Prompt D: Antigravity (web and mobile players, BFF media relay, parent level-change screens)

```text
You are a teammate on a four-agent team in the aivo_learning monorepo. Claude Code is the lead and integrator. The goal: every lesson gets a 3 to 5 minute overview video at the learner's level that the learner can watch on web and on the mobile app, and parents get level-change suggestions they can understand and act on. The video must play in production on both. You own the web app (including its BFF), the mobile app and their message files. The user relays messages; the shared channel is docs/release/lesson-video-fix/COORDINATION.md.

STEP 0: SET UP
  git fetch origin claude/aivo-video-generation-model-frznbd
  git worktree add ../aivo-ag -b fix/lesson-video-ag origin/claude/aivo-video-generation-model-frznbd
Work in ../aivo-ag. Read docs/release/2026-12-05-lesson-video-journey-audit.md (sections 4 and 7 closely), the owner decisions, task map and acceptance personas in docs/release/2026-12-05-lesson-video-fix-agent-prompts.md, docs/personalized-lesson-explainer.md (accessibility and fallback sections), and the "Contracts" and "Ownership" sections of COORDINATION.md. Re-verify each finding your tasks touch; record any that no longer hold.

FILE OWNERSHIP
You may edit: apps/web/** (including apps/web/src/app/api/** and apps/web/src/server/**), apps/mobile/**, apps/web/messages/*.json and mobile message files, and your own rows plus the handoff log in COORDINATION.md. Backend fields, events and anything else: request them from the lead or the owning teammate in the handoff log.

YOUR TASKS (one commit per task ID; update the board as you go)
Wave 1
- AG1 (EX7): the BFF at apps/web/src/app/api/bff/[svc]/[...path]/route.ts relays content-range, accept-ranges and content-length on every response, and for the explainer media route streams the upstream body instead of buffering it with arrayBuffer(). Keep the header allowlist approach and the rate-limit relay. Add a Playwright test that loads a three-minute fixture MP4 through the BFF, seeks to 2:30 and plays.
- AG2 (EX6): a native video player on mobile for ready renditions (add expo-video at the version that matches Expo SDK 54), with the rendition's WebVTT captions on by default, the existing controls (48 dp, ScanTarget, switch access, ±5 s seek), no autoplay audio, and the storyboard as the fallback whenever the rendition is absent, fails or the device is offline. The mobile expanded overview plays video when it is ready instead of sections only. Keep the storyboard and transcript paths exactly as they are.
Wave 2
- AG3 (EX1, EX9, EX10, after the lead's CC6): web and mobile render the descriptor's two offers. The firstOffer is the primary action ("Watch the overview, about N minutes", N computed from the descriptor's duration), with a "Short version" choice and "Start the lesson" always available. The overview shows its sections as chapters. Every player, quick or overview, video or storyboard, sends progress and completion events with real positions (fix the skip-at-0 in ExplainerCard.tsx), and the web expanded player sends events. When a rendition has containsGeneratedClips true, web and mobile show an "Includes AI-generated video" label beside the player, in every locale file the repo checks; never infer it on the client. Replace "about 1½ minutes" in every locale file the repo checks.
- AG4 (EX5, after CC9): the Learning Studio screens on web and mobile mount the same explainer slot before the first Studio step.
- AG5 (PD6, after DV1 and DV4): parent level-change screens on web and mobile: the card names the subject and says in words what changes ("Lessons in Math will move up to grade 4 work"); band numbers never appear alone; remove the duplicate variation options (slowerPacing and slower_pace, extraExamples and extra_scaffolding) in favour of the server's canonical values; the web card supports the follow-up decline mobile already has; mobile shows approved and expired states; expired suggestions say so. Coordinate with DV2's wording.
- AG6 (LL4, after CC11): when the server's firstOffer is "preview" because of the learner's own choices, the welcome step still offers the full overview one tap away; parents see the preference in the learner's settings as a presentation setting, never as a score.

TESTS AND VERIFICATION (report pass counts)
  pnpm --filter @aivo/web exec vitest run <touched and new tests>
  NODE_OPTIONS="--max-old-space-size=6144" pnpm --filter @aivo/web exec tsc --noEmit
  node apps/web/scripts/extract-bff-calls.mjs --check
  pnpm run check:mobile-web-parity
  pnpm run check:no-coming-soon
  pnpm --filter aivo-mobile run typecheck && pnpm --filter aivo-mobile test
  the i18n checks in the root package.json that cover the message files you changed
Add Playwright coverage for AG1 and AG3 and a Maestro flow for AG2 in the existing styles.

HANDOFF
Push fix/lesson-video-ag at the end of each wave. Append a handoff entry: commits, commands with pass counts, backend fields you depend on, and open questions. Mark your board rows done with the commit SHA.

GUARDRAILS
- Render server-provided descriptors verbatim; never infer a level, a cause or a recommendation on the client, and never mutate the descriptor.
- No autoplay audio anywhere; captions on by default; skip always available; the lesson always startable. No flashing, no parallax.
- No grade band or diagnostic label reaches a learner screen. No other child's data on any parent screen.
- No "coming soon" placeholders and no claim that videos or lessons are reviewed by educators.
- Do not edit files outside your ownership. No secrets.
```
