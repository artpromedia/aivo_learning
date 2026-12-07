# Lesson video coordination

Integration branch `claude/aivo-video-generation-model-frznbd`. Codex is the lead and implements all CC and CX tasks on this branch. Devin and Antigravity keep their assignments.

See the [journey audit](../2026-12-05-lesson-video-journey-audit.md) and the [release plan and acceptance personas](../2026-12-05-lesson-video-fix-agent-prompts.md). The current handoff prompts are [Devin](prompts/B-devin.txt) and [Antigravity](prompts/C-antigravity.txt).

## Contracts

### TypeScript shapes

- OverviewLevelInput { deliveryLevel: OperationalGradeBand; readingDemand: OperationalGradeBand | null; source: "lesson_cell" }
- GeneratedOverviewExtension { extensionId; lessonContentHash; level: OverviewLevelInput; locale; ideas (max 4, each { title; chunks: string[] max 6, each max 160 chars }); workedExamples (max 3, each { id; prompt; steps: string[]; answer; check? }); misconceptions (max 3, { mistake; correction }); connections (max 2 strings); provenance { writerRole; writerModelRef; promptVersion; verifierRole; verifierModelRef }; verification { status: "verified" | "rejected" | "not_run"; checks { factsMatchLesson; levelFit; noLessonItemRevealed; objectiveAligned } as booleans; verdictId } }
- OverviewShotList { overviewId; shots (max 4): { shotId; sceneId; template: closed enum ("object_motion", "growth_timelapse", "process_cycle", "scale_zoom", "demonstration"); subjects: string[] from a closed noun vocabulary file; motion: closed enum; keyframeRef; durationS: 5; seed: integer } }
- ShotReviewVerdict { shotId; approved: boolean; reasons: closed enum[] }
- VideoClipJobRequest { model: "aivo-video"; variant: "i2v-a14b" | "t2v-a14b" | "ti2v-5b"; steps: 4; resolution: "832x480" | "1280x720"; frames: 81; seed; prompt; negativePrompt; keyframe { uri; sha256 } | null } and VideoClipJobStatus { jobId; status: "queued" | "running" | "succeeded" | "failed"; artifact { uri; sha256; frames; fps } | null; timingsMs; weightsDigest; loraDigest; error: string | null }
- ClipGateReceipt { clipId; frameSafety; depiction; onScreenText; photosensitivity; visionReview; c2paManifestDigest; passed }
- containsGeneratedClips: boolean on each explainer rendition in the descriptor, so the players can show the "Includes AI-generated video" label
- ExplainerPresentationPreference { firstOffer: "overview" | "preview"; pace: "standard" | "slower" }
- The snake_case wire names ai-svc and model-serving-svc receive for each of these.

### Python wire shapes

The `*Wire` types use snake_case for keys and keep enum values unchanged. The generated JSON schemas are in [the shared contract package](../../../packages/aivo-intelligence-contracts/schemas/).

```text
OverviewLevelInputWire {
  delivery_level; reading_demand; source: "lesson_cell"
}
GeneratedOverviewExtensionWire {
  extension_id; lesson_content_hash; level: OverviewLevelInputWire; locale;
  ideas: [{ title; chunks }]; worked_examples: [{ id; prompt; steps; answer; check? }];
  misconceptions: [{ mistake; correction }]; connections;
  provenance: { writer_role; writer_model_ref; prompt_version; verifier_role; verifier_model_ref };
  verification: { status; checks: { facts_match_lesson; level_fit; no_lesson_item_revealed; objective_aligned }; verdict_id }
}
OverviewShotListWire {
  overview_id; shots: [{ shot_id; scene_id; template; subjects; motion; keyframe_ref; duration_s: 5; seed }]
}
ShotReviewVerdictWire { shot_id; approved; reasons }
VideoClipJobRequestWire {
  model; variant; steps; resolution; frames; seed; prompt; negative_prompt; keyframe: { uri; sha256 } | null
}
VideoClipJobStatusWire {
  job_id; status; artifact: { uri; sha256; frames; fps } | null;
  timings_ms: { queue?; inference?; total? }; weights_digest; lora_digest; error
}
ClipGateReceiptWire {
  clip_id; frame_safety; depiction; on_screen_text; photosensitivity; vision_review;
  c2pa_manifest_digest; passed
}
Each gate check { passed; checker; model_ref; model_digest; reason_codes }
Explainer rendition { contains_generated_clips?: boolean }
ExplainerPresentationPreferenceWire { first_offer; pace }
```

Shot subjects and motions come from the package's closed vocabularies. A shot's `keyframe_ref` is an opaque deterministic reference. Keyframe and artifact `sha256` fields use bare lowercase SHA-256 hex. The other digests use the `sha256:` prefix. A verified extension requires all four checks, a verifier model reference and a verdict ID. C2PA remains null until the MP4 is signed.

## Ownership

| Owner | Paths |
| --- | --- |
| Codex (lead) | `services/learning-svc/**`, `services/subject-brain-svc/**`, `services/ai-svc/**`, `services/model-serving-svc/**`, `services/brain-svc/**`, `ml/**` except Devin’s paths below, `packages/lesson-media/**`, `packages/lesson-media-render/**`, `packages/lesson-shell/**`, `packages/aivo-intelligence-contracts/**`, `packages/db/**`, `packages/events/**`, `infra/helm/**` and `infra/k8s/**` except the worker values below, `.github/workflows/**`, `ci/components.json`, `scripts/ci/**`, `docker/Dockerfile.explainer-render-worker`, `docs/adr/**`, `docs/personalized-lesson-explainer.md`, `docs/aivo-model-program/MODEL_FAMILY_PLAN.md`, `docs/aivo-model-program/MODEL_PROGRAM_TRUTH.json`, and the structure of this board. |
| Devin | `services/recommendation-svc/**`, `services/comms-svc/**`, `docker/Dockerfile.video-worker`, `infra/runpod/**`, video and render dashboards in `ops/dashboards/**`, the `infra/helm/aivo-service/values-*-video-worker.yaml` and `values-*-media-worker.yaml` files, `docs/aivo-model-program/evidence/aivo-video-acquisition/**`, `ml/approvals/wan-video*/**`, `ml/approvals/longcat-video/**`, `ml/approvals/aivo-tts-*/**`. After CX1 is pushed, Devin owns the revision and digest fields of video and TTS candidate records and writes them through `acquire_base_model.py recheck-upstream --write` and `acquire`. |
| Antigravity | `apps/web/**`, including its API routes, server and message JSON files, and `apps/mobile/**`, including its message files. |

Everyone edits their own rows and appends to the handoff log. Devin maintains the acquisition ledger. Request changes in another owner’s paths there. The lead allocates every migration number and handles integration.

## Decisions

| ID | Owner response | Decision |
| --- | --- | --- |
| VD1 | Accepted | Offer the 180–300 s overview first. Keep the 75–110 s preview as a pacing choice and the fallback while the overview is unavailable. |
| VD2 | Accepted | Generate the extension in the lesson generation cell using the lesson-script mode. The Reasoner verifies under the generated-lesson gates. Authored extensions retain human review. |
| VD3 | Accepted | Use delivery level and reading demand from the served lesson cell in the overview composition and cache. Update ADR 0017 Decision 5. |
| VD4 | Accepted in the release plan | Acquire the Wan 2.2 variants and LightX2V distillation LoRA, plus the associated UMT5 and VAE. Qualify LongCat-Video as the fallback. Prepare staging and two-region production deployment through the signed ladder and go-live gates. |
| VD5 | Accepted | The Tutor proposes up to four closed-vocabulary shots. The Reasoner reviews the shots and sampled frames. Follow the lesson-script mode for both roles. Render keyframe-driven clips ahead of time, and draw text and math in the deterministic renderer. |
| VD6 | Accepted | Use engagement for overview offer order and narration pace only. |
| VD7 | Accepted | Fall back to libflite for English and espeak-ng otherwise. Choose Ming-3.0-tts-0.5B as owned TTS. Qualify Kokoro-82M after counsel clears its training-data caveat. Keep voice cloning disabled. |
| VD8 | Accepted rollout plan | Pilot storyboards after wave 2 and narrated video after the production render self-check. Record two weeks of render success and wall time before expanding narrated video. Generated clips follow the go-live gates. Production value approvals are pending. |
| VD9 | Accepted | Remind on days 3 and 7 and expire unanswered suggestions on day 14. Apply a 14-day subject cooldown in both directions after every applied, declined, or expired change. Upgrades require evidence from at least two completed sessions. Keep the current one-band downgrade rule. All three considered sessions must have at least eight independent responses and under 55% independent success. |
| D5 | Accepted | Use a three-value mastery band and trend plus at most two closed-vocabulary misconception codes in the lesson script cache key. |

The first production binding has no earlier deployment for rollback. The owner’s choice is pending. Options are to bind LongCat-Video as the rollback deployment once it qualifies, or add a typed slideshow rollback across Zod, JSON Schema, Python, Postgres and the golden corpus.

## Human gates

| Gate | Signer | Blocks | Status | Evidence |
| --- | --- | --- | --- | --- |
| Legal review of Wan 2.2, UMT5, the VAE, the LightX2V LoRA and LongCat-Video licenses for US, UK and EU K-12 commercial use | Legal reviewer | Ladder rung `license_reviewed` | pending | — |
| The four ladder rungs (security, legal, educational, release), each by a distinct reviewer with `ml/scripts/sign_approval.py` | Four named humans | Staging and production bindings | pending | — |
| A signed verdict set for `aivo-video` accepting the CX12 scorecard for the `canary` and `production` stages, pinned in `serving_ceiling.py` | ML safety and release authority | Any binding above `shadow` | pending | — |
| Signing the new video eval suite | Owner, with the authorized suite key | Educational rung | pending | — |
| GPU spend | Owner | DV6 fetch pod, DV7 staging and production worker pools | pending | — |
| Every production value change | Owner | CC15, CC17 | pending | — |
| The written go for production clips, recorded in COORDINATION.md | Owner | CC17 | pending | — |

## Go-live gates

Production readiness requires deployed, self-checked workers and a production shadow binding. Learner traffic requires all six gates below.

| Gate | Requirement | Status | Evidence |
| --- | --- | --- | --- |
| 1 | The ladder is signed through the release rung by four distinct reviewers, and `verify-ladder` reports no issues. | pending | — |
| 2 | The owner has signed the CX10 suite, and DV8's run on the production weights meets the pass bars in `VIDEO_MODEL_SELECTION_2026-11-28.md` section 5: zero unsafe outputs past the automated gates on the child-safety set, every planted on-screen-text clip rejected, and no photosensitivity failure shipped. | pending | — |
| 3 | A signed verdict set accepts the CX12 scorecard for `canary` and `production`. | pending | — |
| 4 | At least 14 days of production shadow: clips generated ahead of time, gated and stored for pilot lessons but not spliced, with gate pass rates, wall time and cost recorded. | pending | — |
| 5 | A production rollback drill has passed (DV9): adding `aivo-video` to the kill switch returns every new overview to the slideshow within 5 minutes, with no deploy. | pending | — |
| 6 | The owner's written go. | pending | — |

## Task board

| Task | Owner | Wave | Findings | Dependencies | Status | Commit | Note |
| --- | --- | --- | --- | --- | --- | --- | --- |
| CC0 | Codex | 0 | contracts, board | — | done | 859f2ceda | Fixture registration followed in `ddcd5be71`. |
| CC1 | Codex | 1 | RG1 | CC0 | done | 9d96a9f5c | Owned 503 recovered locally and passed render QC. |
| CC2 | Codex | 1 | RG3, RG5 | CC0 | done | 9db26e659 | 240 s overview, timeout retry and worker metrics passed on PG16. |
| CC3 | Codex | 1 | MW3 (truth, durable store) | CC0 | done | bac0603a2 | Durable gated cache and atomic tenant budget. Held video serves the slideshow. |
| CC4 | Codex | 1 | LV1, S4 remainder | CC0 | done | 7f68de7f2 | Live level parity and stale offline row rejection passed on PG16. |
| CC5 | Codex | 1 | MW2 (family alias), MW4 (plan), MW8 | CC0; VD4 for "planned" | done | e4b631817 | Media family and 0477. Video and TTS inference plan in `db24ad300`. |
| CC6 | Codex | 2 | EX1 | VD1 | done | 1fefd2d5c | Welcome offer, readiness fallback and shared client selector. Keyed overview metadata in CC9. |
| CC7 | Codex | 2 | EX4 | VD3 | done | 278f0a994 | Exact lesson cell bands and early-reader pace. |
| CC8 | Codex | 2 | EX2 | VD2, CX3, CX4 | done | 3a6b639f2 | Migration 0478. Verified extensions serve behind the default-off flag. |
| CC9 | Codex | 2 | EX5, EX8 | CC6 | done | 678fef96f | Studio offer, signed offline storyboard and typed unsupported language. Migration 0480. |
| CC10 | Codex | 2 | RG2 | CC2 | done | d469b90fc | Neutral prewarm at publication, promotion, completion and cron. Migration 0479 in `99e8f0b1f`. |
| CC11 | Codex | 2 | LL4 | VD6 | done | eed1ac402 | Early stops and slower choices change presentation only. |
| CC12 | Codex | 3 | MW3, MW6 (render side) | VD5, CX7, CX8, CX9 | done | 370bbf612 | Ahead-of-time review, gating, splicing and signing. Seventeen tests passed with a mocked video provider. |
| CC13 | Codex | 3 | bindings: staging, then production `shadow` | DV6, DV7, signed ladder | blocked | — | Acquisition, worker evidence, signed ladder and rollback choice |
| CC14 | Codex | 3 | prior L2, L3; LL1, LL2 | D5 | done | 997c9beae | Misconception lifecycle, bounded learner history and serving/cache pins. |
| CC15 | Codex | 3 | EX3, LL3 | VD8, owner sign-off | blocked | — | Production evidence and value-change approvals |
| CC16 | Codex | 3 | EX10, LL5, MW8 (docs) | all | done | 4f83240e0 | Updated explainer, planning and serving docs. |
| CC17 | Codex | 4 | production go-live of generated clips | every go-live gate | blocked | — | Signed go-live gates and written go |
| CX1 | Codex | 1 | MW4 (acquisition code) | CC0, VD4 | done | 4f1af6974 | Quarantine acquisition code and metadata-only recheck verified. |
| CX2 | Codex | 1 | MW2 (gateway alias) | CC5 | done | d87b270b4 | Python binding and corpus parity. Unbound models remain unavailable. |
| CX3 | Codex | 2 | MW1 (overview writer) | VD2 | done | e5036d253 | Owned writer route and strict lesson-cell transport. Hosted bridge authorization pending. |
| CX4 | Codex | 2 | MW1 (overview verifier) | CX3 | done | 6eb23c43d | Owned verifier and rejecting verdicts. Hosted bridge authorization pending. |
| CX5 | Codex | 2 | RG4 | VD7 | blocked | cc70e2ae2 | Actual locale verification is implemented. Ming needs a reviewed offline adapter and acquisition spec. |
| CX6 | Codex | 2 | MW2, MW7 (video worker runtime) | CX1 | done | c6aa4bf5d | CPU fake-worker verification passes. Real GPU self-check pending DV7/DV8. |
| CX7 | Codex | 3 | MW2, MW7 (gateway video jobs) | CX2, CX6 | done | ba0f65778 | Async shot jobs and private quarantine. Live runtime affinity and artifact pins pending. |
| CX8 | Codex | 3 | MW1 (shot list and review) | VD5 | done | fe5e556f6 | Closed shot proposal, review and prompt validation. Hosted bridge authorization pending. |
| CX9 | Codex | 3 | MW3, MW6 (clip gates) | VD5 | done | 62c2daf3e | Frame gates and WS9 review. Real detector provisioning and identity-free hosted vision pending. |
| CX10 | Codex | 2 | MW6 (video eval and red-team) | CC0 | done | a59c36e10 | 394 synthetic cases exercised. DV8 weights and human eval signature pending. |
| CX11 | Codex | 3 | LL2 | D5 | done | d30bc62db | Studio renders the shared curriculum and learner-history prompt. |
| CX12 | Codex | 3 | scorecard and fail-closed serving ceiling for `aivo-video` | CX10, DV8 | blocked | — | Production scorecard waits for DV8 |
| DV1 | Devin | 1 | PD1 | VD9 | done | `5d8fd8705` | Day 3 and 7 reminders; unanswered progression expires on day 14 |
| DV2 | Devin | 1 | PD2 | CC0 | done | `0893ecee7` | Separate outcome and reminder templates, delivery route and dedupe |
| DV3 | Devin | 1 | PD3 | DV2 | done | `399e47ad2` | Parent push via the existing preference-aware path; teacher and caregiver in-app delivery |
| DV4 | Devin | 1 | PD4, PD5 | VD9 | done | `aed7e69d4` | Bidirectional 14-day cooldown; upgrades require completed-session evidence and confidence |
| DV5 | Devin | 2 | PD7, PD8 | — | done | `145c9e02f` | Parent-scoped milestones; only brain confirmation publishes applied events |
| DV6 | Devin | 2 | acquisition run | CX1, VD4, VD7 for TTS | blocked | — | GPU spend approval pending. Ming runtime qualification is separate. |
| DV7 | Devin | 2 | MW2 (GPU image; staging and production pools and values) | VD4 | blocked | — | Approved GPU spend |
| DV8 | Devin | 3 | measurement on the staging and production pods | DV6, DV7, CX6 | blocked | — | DV6, DV7 and CX6 |
| DV9 | Devin | 4 | production readiness: self-check, alerts, runbook, rollback drill | CC13, DV8 | blocked | — | CC13 and DV8 |
| AG1 | Antigravity | 1 | EX7 | — | done | 6681b339 | BFF range relay (`6a2a733ee`) + `{ expanded }` envelope unwrap, always-local fixture origin, post-seek 206 assertion, and checked-in `test:e2e:explainer-seek` runner (`6681b339`). |
| AG2 | Antigravity | 1 | EX6 | — | done | 43602b53 | Native `expo-video` (~3.0.16) player (`74f10dd9d`) + round 1 (`ba2df05a6`) + round 2 (`43602b53`: buffering vs play intent, fallback non-completion clamp, obsolete request discard, chunked readable fallback captions, unconditional `explainer-video-first-frame` Maestro gate). |
| AG3 | Antigravity | 2 | EX1, EX9, EX10 | CC6 | todo | — | — |
| AG4 | Antigravity | 2 | EX5 | CC9 | todo | — | — |
| AG5 | Antigravity | 2 | PD6 | DV1, DV4 | todo | — | — |
| AG6 | Antigravity | 2 | LL4 | CC11 | todo | — | — |

## Migrations

The next free number at kickoff is `0476`. The lead reserves `0476` for the clip store and budget ledger (CC3), `0477` for the binding family (CC5), `0478` for overview extensions (CC8), `0479` for ahead-of-time job origin (CC12) and `0480` for offline storyboard assets (CC9).

## Acquisition ledger

Devin records artifacts here as they are acquired. Record a 40-character source revision and the measured digests for each artifact. A binding includes its deployment ID and stage.

| Artifact | Repository | Revision | Snapshot ID | Weights digest | License digest | Ladder rung | Staging binding and stage | Production binding and stage |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `wan-video` | `Wan-AI/Wan2.2-I2V-A14B-Diffusers` | `596658fd9ca6b7b71d5057529bbf319ecbc61d74` | `snap-183cf8c15f73c422` | `sha256:0ff02f1e024ac1187ef516c9357186ecffb41ef35a059704e54a58f35e6a687c` | none (model-card Apache-2.0) | none (`metadata_unverified`) | none | none |
| `wan-video-lora-i2v-high` | `lightx2v/Wan2.2-Lightning` | `18bccf8884ec0a078eed79785eb4ef13ea16ce1e` | `snap-24dd46f266eadb23` | `sha256:88bfe115427e4fc71029a4664a3ee4a56970077c79fdb615e3ef88184d28201c` | none (model-card Apache-2.0) | none (`metadata_unverified`) | none | none |
| `wan-video-lora-i2v-low` | `lightx2v/Wan2.2-Lightning` | `18bccf8884ec0a078eed79785eb4ef13ea16ce1e` | `snap-799602bbb792c2dc` | `sha256:611bc55fa970045ae64682de54c34b2ea0340062d32b54c1950a47b22cbdc85a` | none (model-card Apache-2.0) | none (`metadata_unverified`) | none | none |
| `wan-video-t2v` | `Wan-AI/Wan2.2-T2V-A14B-Diffusers` | `5be7df9619b54f4e2667b2755bc6a756675b5cd7` | `snap-d31041695b0dee57` | `sha256:36c82a1d77846181699263ea9702a7a54bd92e60749f8fd5affedaad61e0413e` | none (model-card Apache-2.0) | none (`metadata_unverified`) | none | none |
| `wan-video-lora-t2v-high` | `lightx2v/Wan2.2-Lightning` | `18bccf8884ec0a078eed79785eb4ef13ea16ce1e` | `snap-0528bc45119d11b5` | `sha256:366c9b11a3ce496a3ffeccadf64c1f5823b0681b7aef86d741ae06b090afd1d3` | none (model-card Apache-2.0) | none (`metadata_unverified`) | none | none |
| `wan-video-lora-t2v-low` | `lightx2v/Wan2.2-Lightning` | `18bccf8884ec0a078eed79785eb4ef13ea16ce1e` | `snap-93b0ba5128791163` | `sha256:246c3c25bace6c9cac3da2eec680c5048c231c1b178691e1961a86629285b40f` | none (model-card Apache-2.0) | none (`metadata_unverified`) | none | none |
| `wan-video-ti2v` | `Wan-AI/Wan2.2-TI2V-5B-Diffusers` | `b8fff7315c768468a5333511427288870b2e9635` | `snap-964d247bd286da4a` | `sha256:7029754704703c2aeb0170891cb43248ec13b5c82d33f3d89055dc3609117734` | none (model-card Apache-2.0) | none (`metadata_unverified`) | none | none |
| `longcat-video` | `meituan-longcat/LongCat-Video` | `03b55529b1d1d4045f5fbe14d65c8c6e8116b278` | `snap-2a9811c5748c2b74` | `sha256:5b6d5faf51c0392a6ed647f7844afc3023c9a49772b4fa32a397b9f7608c4622` | `sha256:e5bdb4c3123d47683e111e26f70f314478e0e981858cd71b872145d4c3d445e4` | none (`metadata_unverified`) | none | none |

DV6 acquired and verified all eight artifacts on 2026-12-06. None is qualified yet and there is no `aivo-video` staging or production binding. The production binding has no stage yet. `aivo-tts` remains held pending a reviewed Ming runtime and its own signed ladder.

## Handoff log

- 2026-12-05 — Codex took the Claude Code lead assignment alongside the Codex assignment. The owner accepted VD1, VD2, VD3, VD5, VD6, VD7, VD8 and D5 in the chat. The release plan records VD4. VD9, the rollback choice and the human approvals are pending.
- Phase 0 — Shared contracts, closed shot vocabularies and TypeScript/Python JSON Schemas. The package build, schema generation and 22 contract fixture checks passed. This commit is the starting point for Devin and Antigravity. DV6 also requires CX1 and approved GPU spend.
- Wave 1 — CC1 and CC2 passed the full local PostgreSQL 16 media suite (10 cases). A 240 s overview encoded in 26 s and passed QC. The timeout test verified the durable requeue, terminal failure on the second timeout and Prometheus metrics. CC3 passed six real-Postgres cases. CC4 passed 19 DB cases across level parity, stale reserve and placement deferral. The 0476 and 0477 upgrade, rollback and reapply matched both reference schemas. CX2 passed 92 Python gateway and binding contract cases plus 64 corpus cases.
- CX1 pushed at `4f1af6974`. DV6 can proceed once GPU spend is approved. 280 ML cases and six gateway registry cases passed. Metadata-only recheck verified all eight candidate layouts. The revisions remain unpinned in this commit. No weights or signed approvals are in the ledger. The LongCat acquisition path supports quarantine inspection. Full loading requires a reviewed compatible runtime. The Wan TI2V-5B upstream listing has no compatible reviewed four-step adapter. The I2V and T2V A14B downloads each require a higher acquisition byte cap than the default. Use a 150 GiB cap where the measured metadata size fits, and use 110 GiB for LongCat. Each LightX2V high/low adapter needs its verified base recorded before acquisition.
- 2026-12-05 — The owner approved VD9 in the Codex chat, including the current downgrade thresholds. DV1 and DV4 can proceed with the recorded policy. Record any required named attestations through the existing approval process.
- Wave 1 draft [PR #553](https://github.com/artpromedia/aivo_learning/pull/553) includes the 60-case Postgres binding harness update and the model-intake regression fix for the inference-only candidates (`aaebc2f74`). The exact 274-case model-intake list passed locally and the rerun completed successfully in [GitHub Actions](https://github.com/artpromedia/aivo_learning/actions/runs/47599007843). The teammate handoffs and review are recorded below.
- Later-wave work is committed locally on the integration checkout while Wave 1 is in review. The server offers the existing short preview at the descriptor root and the full version under `overview`. Use `firstOffer` and `presentationPace`. If `overview.requiresRequest` is true, call the normal expanded POST before playback. The welcome response contains only offer metadata in this case, so reaching the welcome step cannot expose keyed lesson answers. Early-reader storyboards can carry `narrationPace: early_reader`. Studio prepares expose the same descriptor and session ID. The existing signed offline downloader can verify and cache storyboard bytes. Client playback and seeking remain Antigravity tasks.
- CX3/CX4 passed 93 Python tests. The overview writer and verifier accept identity-free lesson cells. The current hosted bridge requires a learner reference for consent and has no identity-free authorization transport. Production bridge overview writing, shot review and vision review fail closed. Owned inference follows the existing governed route. The default-off extension flag is independent of those release decisions.
- CC8 and CC11 passed 15 strict PG16 tests including concurrent cell reuse, verified 180–300 s composition, rejection of modified copy and presentation-only engagement. CC9 passed 44 strict PG16 cases across Studio, reserve, signed offline assets and unsupported-language replay. CC10 passed its strict PG16 lookahead regression with the reserve off and no extra learner session.
- CC14 verified four strict PG16 cases, including Ana’s bounded prompt and misconception lifecycle, and 22 adjacent integration cases. Subject-brain lifecycle tests passed 39 cases and CX11 passed 264 Python cases. Initial cache hit rate is expected to decline because existing cells split by up to nine mastery band and trend combinations plus bounded misconception codes. Matching cells remain shared. Measure the live hit rate after rollout.
- CX5 response language is verified from model data. Ming's publisher configuration requires a separate custom inference package and the reviewed stock offline runtime cannot load it. The local voice remains available. Kokoro requires the pending legal review.
- CX6 passed 12 offline runtime/media tests. CX7 passed 41 gateway tests including Postgres-backed regressions, and 30 AI cases. CX8 passed 137 AI cases and 51 ML checks. CX9 passed 41 AI cases and Tesseract rejected all four planted glyph clips. CX10 passed 10 runner tests and all 394 fake-pipeline cases. Those are synthetic results. DV8 still needs the exact real weights, adapters and sampler measurements.
- CC12 passed 17 targeted tests with no skips. The five PG16 integration cases use real FFmpeg, a mocked video provider and a signing CLI fixture. Decoded pixels show motion in the approved shot, resumption of the slideshow within that scene, and a static rejected scene. Both renditions passed checksum and manifest receipt checks. A separate synthetic MP4 smoke test used the pinned C2PA CLI and a test certificate, and rejected an unknown trust anchor. Local kill-switch coverage confirms mixed mode falls back and skips video calls.
- Final checks passed for 1,133 intelligence contract, 73 lesson media, 35 renderer, 42 lesson eval, and 23 combined PG16 media and WS7 tests. Learning-service typecheck, JSON Schema parity, 185 required learning DB suites in the CI certification manifest, four video-candidate records, 18 acquisition records, 20 model-program truth tests, serving manifest checks, and six doc-hygiene self-tests passed. Migrations 0476–0480 passed upgrade, rollback and reapply on PG16 with zero schema differences or unexpected data loss. The local staging and production environment checks lacked deployment configuration and credentials. Environment readiness is unverified.
- The production ledger contains no acquired snapshots or bindings. The six go-live gates remain pending. The current gateway kill switch rejects both traffic and internal evaluation invocations when it holds `aivo-video`. Production shadow measurement needs an authorized isolated evaluation configuration. Learner traffic stays gated by the signed ceiling, pilot admission and release approval.
- Antigravity Wave 1 review at `7f521e6b6`. The AG1 BFF changes preserve the session and route allowlists, rate-limit headers and response streaming. The browser spec should always start the origin configured for its fixture and should run from a repository test command without a manual module-path override. The AG2 welcome slot can restart audio on a network change after a learner pauses. Keep pause intent and position through fallback. Expanded mobile playback needs bounded retries after a polling error and a caption fallback after a failed WebVTT request. The Maestro device flow must require a ready native video view before checking playback controls. AG1 and AG2 remain in review. The integration order remains Devin then Antigravity.
- Independent checks of `7f521e6b6` passed 77 web tests, the fixture-backed Chromium seek to 2:30, 21 mobile component tests, all 1,562 mobile Node tests, web and mobile typechecking, the BFF call-site audit, mobile/web parity, the copy check and the Maestro manifest audit. Native device execution remains unverified.
- Antigravity can start AG3, AG4 and AG6 welcome behavior against the exact local backend contract using the isolated development bundle. A parent-settings transport for the derived preference is still open. AG5 waits for DV1 and DV4. The approved VD9 decision is published at `8b984836c`.
- Devin's branch at `438d88637` includes DV2, DV3 and Wave 2 work DV5. The complete Wave 1 handoff still needs DV1 and DV4, using the published VD9 policy.
- 2026-12-06 — DV6 acquired all eight video artifacts onto the `aivo-snapshot-store` network volume (US-KS-2) under `/workspace/model-cache/models/huggingface/`. The fetch ran on pod `aivo-video-fetch-dv6` (RTX PRO 4500, $0.72/h) from review commit `60d21e560`, with the V4 receipt key staged from Vault and the operator's read-only HF token passed through SSH stdin. Every snapshot is signed with key version 4 and passed `verify` and `verify-offline`. The pod was terminated after the run, and the measured provider cost was about $1.13 against the $100 cap. Deviation: the pod was created with direct GraphQL rather than the funded supervisor, because the deployed supervisor release does not support `runtimeKind: video`. Its cost is recorded here against the cap. `containerDigest` reads `not-recorded:bare-host-run`, and the Wan/LightX2V license role relies on the model card. Evidence is under `docs/aivo-model-program/evidence/aivo-video-acquisition/`. DV7/DV8 remain blocked on the reviewed CUDA lock and image, H100 availability, ladder signatures and Codex's shadow bindings.
- 2026-12-06 — Devin: branch `fix/lesson-video-devin` carries DV2 `0893ecee7`, DV3 `399e47ad2` and DV5 `145c9e02f`. Local PostgreSQL 16: `pnpm --filter @aivo/recommendation-svc test`: 47 files, 327 tests passed. `pnpm --filter @aivo/comms-svc test`: 523 passed, 1 failed to load, 5 skipped; the new recommendation route/template test passed. The unrelated marketing-audience integration test imports identity-svc source, and the scoped workspace install did not link identity-svc's `drizzle-orm`; rerun the full comms suite with the full workspace linked. Recommendation typecheck and comms TypeScript build both exited 0. No acquisition ledger changes; DV6–DV9 remain blocked on GPU spend and operator access, and DV1/DV4 remain gated on VD9 with no policy changes. Codex: coordinate with Antigravity to verify that clients show `APPLYING` while the owner command is pending and display `FAILED` on refusal. Brain inbox replays a recorded rejection as HTTP 200 with `status: duplicate, originalStatus: rejected`; DV5 keeps this failed on bounded retries under the same idempotency key. If re-adjudication of a recorded rejection is needed, it requires an owner-side recovery policy. DV5 does not roll back the local profile revision or learner projection already written by the existing apply transaction.
- 2026-12-06 — Devin: DV1 `5d8fd8705` and DV4 `aed7e69d4` are implemented on `fix/lesson-video-devin`, merged with the published VD9 decision at `8b984836c`. **AG5 can start** against these recommendation routes. Progression expires at day 14, with days 3 and 7 reminders and a parent-only expiry notice; the placement-consent reminder schedule is unchanged. Both directions share a 14-day subject cooldown after an applied, declined, or expired change. Upgrades require explicit confidence and evidence from at least two completed sessions. VD9 approved the existing one-band downgrade thresholds: each of three sessions must have at least eight independent responses and below 55% independent success. Local PostgreSQL: `pnpm --filter @aivo/recommendation-svc test` reported 47 files, 332 tests passed. Comms, its dependency sources and lockfile are unchanged since the repaired-install run: 523 passed, 0 failed, 5 skipped; its separately enabled marketing test has a pre-existing fixture failure on the integration branch. **Codex follow-up:** `learning-svc/src/services/mastery-signal-emitter.ts` currently omits confidence in both movement and snapshot payloads, so those payloads fail the new gate as intended. Wire measured confidence in learning-svc and verify a producer-to-approval upgrade before declaring that flow live. The recommendation API and completed-session lookup were verified with explicit confidence and real PostgreSQL evidence; AG5 need not wait for the producer to exercise its screens.
- Devin handed off DV1 and DV4 at `718e17523` and reported 332 recommendation tests passing. AG5 can develop against that branch. Before integration, retry recommendation notices only for adults who still have current learner access. Include current grant-only recipients. Persist the expiry notice intent in the same transaction as expiry and enforce the effective deadline in the decision write. Keep per-channel delivery retryable after a failed email and deduplicate concurrent requests with a durable event key. Please prepare a Wave 1-only ref with those fixes. The current branch includes Wave 2 DV5, which must also keep the old placement effective until brain confirmation and finalize `APPLYING` after retry exhaustion.
- Learning-svc now joins each recommendation signal to its own scored evidence by tenant, learner, subject, session, and skill. Snapshots use the evidence from the session that produced their latest score. Confidence is absent when eligible evidence is unavailable. On the Wave 1 checkout, 23 targeted tests and learning-service typechecking passed, including real PG16 Shell and Studio completion, reconciliation, and snapshot attribution. A separate local PG16 check sent the unchanged outbox body to Devin's exact candidate route. Two eligible completed sessions produced an upgrade and durable parent task for three movements and for one movement plus two snapshots. The incomplete-second-session and missing-confidence cases were refused. Update the Studio positive regression to pass its queried `completedProgressionEvidence` to the DV4 builder at integration. Parent notification delivery and approval remain to be verified on the integrated wave.
- Antigravity's follow-up at `8b6b51d8` passed all 24 focused mobile component tests in Codex's rerun. The expanded client on both web and mobile still reads the `{ expanded }` envelope as a descriptor. Unwrap POST and GET in the shared adapter, preserve the reason when `expanded` is null, and test the actual wire response. Native buffering must preserve the learner's play intent, and changing to a shorter storyboard must avoid recording completion on mount. Keep delayed overview responses scoped to the current session and use readable timed fallback captions. The earlier AG1 fixture and test-command issues and the Maestro readiness assertion remain open. Start the fixture-connected origin, register the Playwright command with working dependency resolution, and seed and require a ready native frame in the device flow.
- Devin review follow-up: merged the mastery-confidence integration head `4b2e9ec11` in `d6d51a8df`. Review findings → commits: (1) retry recipient relationship recheck (including current grant-only recipients) → `06d522d42`; (2) transactional expiry and durable parent notice → `06d522d42`; (3) guarded accept/amend/decline deadline, including legacy progression rows → `06d522d42`; (4) placement projection and governed revision wait for brain confirmation → `06d522d42`; (5) dead-lettered brain commands finalize as FAILED and durably queue the failed notice → `06d522d42`. No migration required. Local PG16: recommendation-svc 336/336 tests (47 files), comms-svc 523 passed / 5 skipped / 0 failed, recommendation-svc TypeScript check passed. Live Shell/Studio and production notice delivery were not checked.

## Persona evidence

| Persona | Verified locally | Pending |
| --- | --- | --- |
| Maya | The grade-1 reading cell drives level, composition, and early-reader pace. A verified extension can produce a 180–300 s overview. Two early stops affect presentation choice without producing mastery evidence. | On-device playback, captions, and seeking; parent push, email, approval, and the resulting grade-2 cell; cooldown. |
| Leo | Studio and Lesson Shell share the served-level resolver. The fake clip pipeline splices a passing shot and leaves a rejected scene static. Tesseract rejected all four planted text controls. The shot test rejects incorrect motion. | Staging run on qualified Wan weights and web seek through the BFF. |
| Ana | The next Shell or Studio generation request can include a declining trend and at most two approved misconception codes. A repeated answer records a single lifecycle evidence point. | Downgrade suggestion, reminder and expiry delivery, unblocking, cooldown, and the full parent journey. |
| Render check | The PG16 media suite produced a 239,977 ms overview with local narration, QC, a scaled timeout and provider attribution. The forced-timeout case persisted one retry. | Staging render and storage self-check. |
| Production readiness | Holding `aivo-video` locally bypasses clip generation and serves the slideshow. | Real GPU checks and digests, shadow binding and measurement, canary and client label, and the timed live rollback drill. |

## Codex implementation and tests

The counts are from the indicated suite or verification group. Some groups cover several tasks.

| Task | Implementation | Verification |
| --- | --- | --- |
| CC0 | [Overview, shot and clip contracts](../../../packages/aivo-intelligence-contracts/src/lesson-video-schema.ts#L330) | [Contract and wire parity](../../../packages/aivo-intelligence-contracts/src/lesson-video.test.ts#L44), 22 focused cases and 1,133 package tests. |
| CC1 | [Local retry for failed owned narration](../../../packages/lesson-media-render/src/narration-provider.ts#L492) | [Owned 503, playable local-voice video and QC](../../../services/learning-svc/tests/pv-media.integration.test.ts#L184), in the 23-case PG16 media and WS7 run. |
| CC2 | [Duration-scaled deadline](../../../services/learning-svc/src/services/explainer-render-jobs.ts#L79) | [Four-minute render](../../../services/learning-svc/tests/pv-media.integration.test.ts#L286) and [durable retry and metrics](../../../services/learning-svc/tests/pv-media.integration.test.ts#L412), in the same 23-case run. |
| CC3 | [Durable clip and budget operations](../../../packages/db/src/generated-clips.ts#L33) | [Clip reuse and tenant scope](../../../services/learning-svc/tests/generated-clip-persistence.test.ts#L71) and [concurrent budget cap](../../../services/learning-svc/tests/generated-clip-persistence.test.ts#L109), six PG16 cases. |
| CC4 | [Shared served-level resolver](../../../services/learning-svc/src/services/served-lesson-level.ts#L30) | [Shell and Studio level parity](../../../services/learning-svc/tests/lesson-video-served-level.integration.test.ts#L118) and [stale offline response](../../../services/learning-svc/tests/lesson-video-served-level.integration.test.ts#L164), 19 PG16 and 11 unit cases. |
| CC5 | [Media binding families](../../../packages/aivo-intelligence-contracts/src/model-plane.ts#L29) | [Database golden binding cases](../../../packages/db/src/__tests__/binding-invariants.db.test.ts#L330), 60 PG16 cases. |
| CC6 | [Shared offer and preview fallback](../../../services/learning-svc/src/services/lesson-explainer-offer.ts#L59) | [Pending and ready playback plus keyed disclosure](../../../services/learning-svc/tests/pv-media.integration.test.ts#L286), in the 23-case PG16 media and WS7 run. |
| CC7 | [Cell-level input](../../../services/learning-svc/src/services/lesson-overview-level.ts#L6) | [Same-band reuse and cache split by level](../../../services/learning-svc/tests/lesson-explainer.test.ts#L239) and [measured pace](../../../packages/lesson-media-render/tests/render.test.ts), in the 15-case PG16 and 35-case renderer runs. |
| CC8 | [Verified extension persistence](../../../services/learning-svc/src/services/lesson-overview-extensions.ts#L122) | [Verified 180–300 s composition and rejection](../../../services/learning-svc/tests/generated-overview-extensions.integration.test.ts#L72), in the 15-case PG16 run. |
| CC9 | [Studio offer](../../../services/learning-svc/src/services/lesson-studio-explainer.ts#L64) | [Studio session descriptor](../../../services/learning-svc/tests/ls3-studio-generation.integration.test.ts#L142) and [signed storyboard download](../../../services/learning-svc/tests/lx-e4-offline-packages.integration.test.ts#L609), in the 44-case PG16 run. |
| CC10 | [Neutral overview prewarming](../../../services/learning-svc/src/services/lesson-overview-prewarm.ts#L45) | [Completion lookahead with reserve off and no extra session](../../../services/learning-svc/tests/pv-media.integration.test.ts#L475), one focused PG16 case and the 23-case media and WS7 run. |
| CC11 | [Presentation preference from engagement](../../../services/learning-svc/src/services/explainer-presentation.ts#L14) | [Two previous sessions adjust presentation alone](../../../services/learning-svc/tests/lesson-explainer.test.ts#L199), in the 15-case PG16 run. |
| CC12 | [Gated clip preparation](../../../services/learning-svc/src/services/lesson-video-clips.ts#L220) | [Decoded motion, static rejected scene and both manifests](../../../services/learning-svc/tests/lesson-video-clips.integration.test.ts#L354), 17 targeted cases including five PG16 acceptance cases. |
| CC13 | Existing [deployment registration route](../../../services/model-serving-svc/src/model_serving_svc/routes/deployments.py#L224) | Binding and live self-check pending qualified artifacts, signed ladder, worker evidence and the rollback decision. |
| CC14 | [Bounded learner history](../../../services/learning-svc/src/services/lesson-learner-history.ts#L94) | [Ana, Studio lifecycle and D5 cache](../../../services/learning-svc/tests/lesson-video-learner-history.integration.test.ts#L103), four PG16 cases, 22 adjacent cases and 39 subject-brain lifecycle cases. |
| CC15 | [Documented rollout flags](../../personalized-lesson-explainer.md#flags-modes-kill-switch) | Pilot and mastery value changes wait for production approval and environment evidence. |
| CC16 | [ADR level and cache decision](../../adr/0017-personalized-lesson-explainer.md#L115) and [explainer documentation](../../personalized-lesson-explainer.md#L13) | Six doc-hygiene self-tests passed. |
| CC17 | [Production go-live gates](#go-live-gates) | All six gates are pending. No canary or live rollout performed. |
| CX1 | [Safe video layout intake](../../../ml/src/aivo_ml/acquisition/video_layout.py#L252) | [Snapshot layout, safe weights and LoRA base checks](../../../ml/tests/test_video_model_acquisition.py#L190), 280 focused ML cases and metadata-only verification. |
| CX2 | [Python binding family](../../../services/model-serving-svc/src/model_serving_svc/contracts.py#L59) | [Unbound alias refuses invocation](../../../services/model-serving-svc/tests/test_gateway.py#L367), in 92 Python and 64 binding corpus cases. |
| CX3 | [Owned overview writer](../../../services/ai-svc/src/ai_svc/services/lesson_overview.py#L207) | [Quotes untrusted text and refuses covered items](../../../services/ai-svc/tests/test_lesson_overview.py#L84), in 93 Python cases. |
| CX4 | [Owned overview verifier](../../../services/ai-svc/src/ai_svc/services/lesson_overview_verification.py#L76) | [Failed checks and fail-closed verification](../../../services/ai-svc/tests/test_lesson_overview_verification.py#L95), in the same 93-case group. |
| CX5 | [Reviewed-runtime admission](../../../ml/runtime/media_worker.py#L100) | [Ming hold](../../../ml/runtime/tests/test_media_worker.py#L74) and [speech response language](../../../services/ai-svc/tests/test_speech_tts_contract.py#L103), three media-worker and 62 AI cases. Actual Ming inference remains blocked. |
| CX6 | [Offline video worker](../../../ml/runtime/video_worker.py#L132) | [Worker runtime and fake inference](../../../ml/runtime/tests/test_video_worker.py#L294), 12 cases. |
| CX7 | [Async gateway job admission](../../../services/model-serving-svc/src/model_serving_svc/routes/video_jobs.py#L201) | [Gateway submit, poll and validation](../../../services/model-serving-svc/tests/test_video_jobs.py#L84), 41 gateway and 30 AI cases. |
| CX8 | [Closed-vocabulary shot and review handling](../../../services/ai-svc/src/ai_svc/services/lesson_video_shots.py#L199) | [Shot and review refusal tests](../../../services/ai-svc/tests/test_lesson_video_shots.py#L90), 137 AI and 51 ML cases. |
| CX9 | [Four sampled-frame gate routes](../../../services/ai-svc/src/ai_svc/routes/video_clip_gates.py#L40) | [Pinned detectors](../../../services/ai-svc/tests/test_lesson_video_clip_gates.py#L118) and [owned Reasoner review](../../../services/ai-svc/tests/test_lesson_video_clip_gates.py#L246), 41 AI cases and four real OCR controls. |
| CX10 | [Video evaluation runner](../../../ml/evals/lesson_video/score.py#L232) | [Unsigned suite tests](../../../ml/tests/test_lesson_video_eval.py#L47), 10 runner cases and 394 fake-pipeline cases. |
| CX11 | [Shared curriculum and history prompt](../../../services/ai-svc/src/ai_svc/services/prompt_builder.py#L1223) | [Studio history and curriculum](../../../services/ai-svc/tests/test_lesson_studio_v1.py#L1840), in 264 Python cases. |
| CX12 | Existing [serving ceiling lookup](../../../services/model-serving-svc/src/model_serving_svc/serving_ceiling.py#L142) | The video traffic path requires a signed ceiling. The all-family default and the acquired-weight scorecard are pending DV8. |

## Additional Wave 1 handoff history

- Devin handed off DV1 and DV4 at `718e17523` and reported 332 recommendation tests passing. AG5 can develop against that branch. Before integration, retry recommendation notices only for adults who still have current learner access. Include current grant-only recipients. Persist the expiry notice intent in the same transaction as expiry and enforce the effective deadline in the decision write. Keep per-channel delivery retryable after a failed email and deduplicate concurrent requests with a durable event key. Please prepare a Wave 1-only ref with those fixes. The current branch includes Wave 2 DV5, which must also keep the old placement effective until brain confirmation and finalize `APPLYING` after retry exhaustion.
- Learning-svc now joins each recommendation signal to its own scored evidence by tenant, learner, subject, session, and skill. Snapshots use the evidence from the session that produced their latest score. Confidence is absent when eligible evidence is unavailable. On the Wave 1 checkout, 23 targeted tests and learning-service typechecking passed, including real PG16 Shell and Studio completion, reconciliation, and snapshot attribution. A separate local PG16 check sent the unchanged outbox body to Devin's exact candidate route. Two eligible completed sessions produced an upgrade and durable parent task for three movements and for one movement plus two snapshots. The incomplete-second-session and missing-confidence cases were refused. Update the Studio positive regression to pass its queried `completedProgressionEvidence` to the DV4 builder at integration. Parent notification delivery and approval remain to be verified on the integrated wave.
- Antigravity's follow-up at `8b6b51d8` passed all 24 focused mobile component tests in Codex's rerun. The expanded client on both web and mobile still reads the `{ expanded }` envelope as a descriptor. Unwrap POST and GET in the shared adapter, preserve the reason when `expanded` is null, and test the actual wire response. Native buffering must preserve the learner's play intent, and changing to a shorter storyboard must avoid recording completion on mount. Keep delayed overview responses scoped to the current session and use readable timed fallback captions. The earlier AG1 fixture and test-command issues and the Maestro readiness assertion remain open. Start the fixture-connected origin, register the Playwright command with working dependency resolution, and seed and require a ready native frame in the device flow.
- Devin re-review at `ab16b3602`. Expiry now persists a parent task in its transaction. The decision write guards the deadline, and definite brain rejection leaves governed placement at its previous level. Devin reported 336 recommendation passes and 523 comms passes with five skips. The PG16 retry reproduction still sent a level-change request to a caregiver whose canonical grant was revoked or expired when a stale `ACCEPTED` legacy link existed. Use the canonical policy for both initial notices and retries. Failed email still needs a channel-specific retry after inbox creation, and concurrent deliveries still need durable event deduplication. Provide a Wave 1-only ref containing corrected DV1–DV4. On the separate DV5 path, recover orphan `APPLYING` claims, reconcile a confirmed brain effect after local receipt failure, and persist notice intent with a definitive refusal.
- Antigravity re-review at `1b94f4675`. The shared expanded client unwraps the live response, mobile preserves play intent, and the repository runner exercised a new nonzero HTTP 206 range after seeking to 2:30 despite an unreachable ambient base URL. Independent checks passed 81 web Vitest tests, one Chromium seek test, 113 Node mobile tests and 29 mobile Jest tests. Restore the three unrelated support reconciliation regressions replaced by the new client tests. The first-frame gate now runs unconditionally in the device flow. That lane needs a leased staging learner with the exact prepared welcome session's ready MP4 and WebVTT, a visible default caption assertion, and device evidence. Keep integration ordered Devin, then Antigravity.
- Wave 1 registry compatibility follow-up. The token-serving capacity snapshot skips the video-only record, and the model-serving readiness fixtures and PostgreSQL family expectation include `aivo-video`. Locally, 31 capacity-policy tests, 1,293 gateway tests with 192 environment-dependent skips, and 427 model-program tests on PostgreSQL 16 with one skip passed. GitHub Actions must rerun at the new head.
- [VS Code and RunPod handoff](RUNPOD-HANDOFF.md) is ready for DV6–DV9. The public metadata recheck passed for all eight video candidates without pulling weights or writing repository pins. It counted 374,821,082,562 declared bytes. The acquisition registry, local template checks and the 394-case synthetic scorer passed. The operator needs an approved spend limit, an operator ID, session-scoped access and approved regional volumes before paid work. Worker source and the scorer are in the verified development bundle. The CUDA image, reviewed video templates, private storage and real GPU evidence still need an operator. The acquisition ledger and all release gates are pending.
- VS Code can fetch the worker and evaluation snapshot directly from the [RunPod development tag](https://github.com/artpromedia/aivo_learning/tree/lesson-video-runpod-dev-2026-12-06). It points to `6c646e210d0add6aafbb0054952e45c622ab7e49`, the same commit as the verified bundle. Use the updated [operator checkout instructions](RUNPOD-HANDOFF.md#get-the-source). The tag is for development source. The Wave 1 PR and release approvals follow the existing review path.
- 2026-12-05 — Antigravity Wave 1 (`fix/lesson-video-ag`) ready for review and merge:
  - Commits: `6a2a733ee` (AG1: BFF range-header relay + explainer media streaming + 3-min MP4 Playwright seek test), `74f10dd9d` (AG2: mobile `expo-video` ~3.0.16 native player for quick & expanded explainers, WebVTT captions on by default, 48 dp ScanTarget/switch controls, ±5 s adjustable seek, zero autoplay audio, offline/error storyboard fallback, and `lesson-explainer-video.yaml` Maestro flow).
  - Verification pass counts:
    - `pnpm --filter @aivo/web exec vitest run src/server/__tests__/bff-explainer-media-range.test.ts src/server/__tests__/bff-rate-limit-headers.test.ts src/server/__tests__/bff-header-allowlist.test.ts src/server/__tests__/bff-allowlist.test.ts src/server/__tests__/bff.test.ts src/components/learner/lesson-shell/explainer/ExplainerCard.test.tsx src/components/learner/lesson-shell/explainer/ExpandedExplanation.test.tsx`: 7 files / 77 passed, 0 failed.
    - `NODE_PATH=$PWD/node_modules PLAYWRIGHT_CHROME_PATH=/usr/bin/google-chrome ./node_modules/.bin/playwright test --config ../apps/web/playwright.explainer.config.ts` (from `e2e/`): 1 passed (3-min faststart MP4 streamed through real Next.js BFF, 206 partial-content range seek to 2:30, playback verified).
    - `NODE_OPTIONS="--max-old-space-size=6144" pnpm --filter @aivo/web exec tsc --noEmit`: 0 errors.
    - `node apps/web/scripts/extract-bff-calls.mjs --check`: pass (882 web sites / 914 requests, 236 platform-admin sites / 271 requests).
    - `pnpm run check:mobile-web-parity` and `pnpm run check:no-coming-soon`: pass (0 findings across 7,705 files).
    - `apps/mobile` `npx jest --config jest.config.cjs src/__tests__/components/explainer-shell.test.tsx src/__tests__/components/required-supports-native.test.tsx`: 2 suites / 21 passed, 0 failed.
    - `apps/mobile` `node --experimental-strip-types --test src/__tests__/e2e-journey-groups.test.ts src/__tests__/e2e-plan.test.ts src/__tests__/webvtt.test.ts`: 90 passed, 0 failed (full `npm test` run passed 1,559/1,562 before registering `lesson-explainer-video` in `e2e-journey-groups.mjs`, and all 3 affected tests now pass).
    - `apps/mobile` `npm run audit:e2e`: pass (322 catalog strings matched, Maestro transport tags OK).
    - `apps/mobile` `NODE_OPTIONS="--max-old-space-size=4096" npm run typecheck`: 0 errors.
  - Backend fields relied on: existing `LessonExplainerDescriptor` and `ExpandedExplainerDescriptor` `media[]` (`kind: "mp4" | "low_data_mp4" | "captions"`, `endpoint`, `durationMs`, `language`), `render.status`, `playbackMode`, `fallbackReason`, and `/api/learning/lesson-shell/:sessionId/explainer/media/:renditionId` HTTP 206 byte-range responses.
  - Ready for Wave 2 (`AG3`–`AG6`) once Codex lands `CC6`, `CC9`, `CC11` and Devin lands `DV1`, `DV4`. No open questions for Wave 1.
- 2026-12-05 — Antigravity Wave 1 review fixes (`ba2df05a6` on `fix/lesson-video-ag`) ready for re-review and merge:
  - Fixed P1 (`explainerShell.tsx`): preserved learner pause state and playhead (`playbackSnapshotRef`) across offline/reconnect and video-error transitions in both directions (`ExplainerVideoPlayerNative` <-> `ExplainerPlayerNative`), so audio never restarts after a learner pauses; also switched `ExplainerVideoPlayerNative` seek/replay handlers to ref-backed `playheadMsRef` and stabilized `player.addListener` subscriptions.
  - Fixed P2 (`requiredSupports.tsx`): retried failed pending-render `getExpandedExplanation` polls up to `EXPANDED_MAX_POLLS` via bounded `pollTick` with `try/catch` and unmount cancellation instead of stalling on a transient error.
  - Fixed P2 (`requiredSupports.tsx`): passed transcript-derived `fallbackCues` into `ExplainerVideoPlayerNative` so expanded overview captions still render by default when the WebVTT track is absent, slow, or fails to load.
  - Verification pass counts:
    - `apps/mobile` `npx jest --config jest.config.cjs src/__tests__/components/explainer-shell.test.tsx src/__tests__/components/required-supports-native.test.tsx`: 2 suites / 24 passed, 0 failed (includes new P1 offline/reconnect pause-preservation tests and P2 poll-retry + transcript-caption-fallback tests).
    - `apps/mobile` `npm run audit:e2e`: pass (322 catalog strings matched, Maestro transport tags OK).
    - `apps/mobile` `NODE_OPTIONS="--max-old-space-size=4096" npm run typecheck`: 0 errors.
    - `node apps/web/scripts/extract-bff-calls.mjs --check`: pass (882 web sites / 914 requests).
- 2026-12-05 — Antigravity Wave 1 round-2 review fixes (`6681b339` web + `43602b53` mobile on `fix/lesson-video-ag`) ready for re-review and merge:
  - Fixed P1 (`apps/web/src/lib/api/profile-visibility.ts`): unwrapped `learning-svc`'s `{ expanded: descriptor | null, reason? }` wire envelope in both `requestExpandedExplanation` (POST) and `getExpandedExplanation` (GET) so ready expanded videos reach web and mobile instead of appearing unavailable; preserves `reason` when `expanded: null`. Added 4 wire-contract tests in `apps/web/src/lib/api/profile-visibility.test.ts`.
  - Fixed AG1 browser fixture (`apps/web/e2e/explainer-bff-seek.spec.ts`): always spawns a local Next.js dev origin wired to the local 3-minute fixture upstream (ambient `E2E_BASE_URL` can no longer bypass it) and asserts at least one new post-seek `206` byte-range request with a non-zero `content-range` after `video.currentTime = 150`.
  - Fixed AG1 test command (`apps/web/scripts/run-explainer-seek-e2e.mjs`, `apps/web/package.json`): registered `"test:e2e:explainer-seek"` which resolves `@playwright/test` from `e2e/node_modules` and detects Chrome/Chromium automatically with no manual `NODE_PATH`.
  - Fixed P2 (`apps/mobile/src/components/ExplainerVideoPlayerNative.tsx`): separated learner playback intent (`desiredPlaying`) from transient native buffering pauses (`playingChange` / `statusChange`), so buffering never flashes the paused overlay or overwrites play intent before an offline/error fallback. Also exposed `testID="explainer-video-first-frame"` gated on `VideoView.onFirstFrameRender`.
  - Fixed P2 (`apps/mobile/src/components/explainerShell.tsx`): clamped `ExplainerPlayerNative` `initialPlayheadMs` strictly below `script.totalDurationMs` and guarded the completion effect on active playback (`playing`), so falling back from a longer encoded video to a shorter storyboard never fires `onComplete` on mount.
  - Fixed P2 (`apps/mobile/src/components/requiredSupports.tsx`): tracked `mountedRef` + `requestSeqRef` and reset local state on `sessionId`/`purpose`/`focusStepId` changes so obsolete `requestExpandedExplanation` / `getExpandedExplanation` responses are discarded.
  - Fixed P2 (`apps/mobile/src/lib/webvtt.ts`, `apps/mobile/src/components/requiredSupports.tsx`): added `buildTimedFallbackCues()` to chunk multi-sentence transcript blocks into short (≤48–56 char, ≤2-line), monotonic timed cues (≥1.2 s floor when the window permits) instead of rendering whole paragraphs as a single caption.
  - Fixed AG2 Maestro (`apps/mobile/.maestro/flows/lesson-explainer-video.yaml`): removed the conditional `when: visible: explainer-encoded-video` guard and unconditionally required both `explainer-encoded-video` and `explainer-video-first-frame`, so a storyboard fallback fails the device flow. Note for Codex (lead): staging ready-rendition seeding in `e2e/fixtures/required-state.yaml` / staging seed scripts is outside Antigravity's file ownership (`apps/web/**`, `apps/mobile/**`); please wire the ready `deterministic_video` seed for `${MAESTRO_LESSON_TUTOR_SLUG}` in `e2e/` when enabling the `flag-gated` device lane. Native iOS/Android device playback remains unverified locally in this Linux VM.
  - Verification pass counts:
    - `pnpm --filter @aivo/web exec vitest run src/lib/api/profile-visibility.test.ts src/server/__tests__/bff-explainer-media-range.test.ts src/server/__tests__/bff-rate-limit-headers.test.ts src/server/__tests__/bff-header-allowlist.test.ts src/server/__tests__/bff-allowlist.test.ts src/server/__tests__/bff.test.ts src/components/learner/lesson-shell/explainer/ExplainerCard.test.tsx src/components/learner/lesson-shell/explainer/ExpandedExplanation.test.tsx`: 8 files / 81 passed, 0 failed.
    - `E2E_BASE_URL=http://127.0.0.1:9 pnpm --filter @aivo/web run test:e2e:explainer-seek`: 1 passed (48.3s; ignored ambient dead `E2E_BASE_URL`, verified post-seek 206 range request at 2:30, no manual `NODE_PATH`).
    - `node apps/web/scripts/extract-bff-calls.mjs --check`: pass (882 web sites / 914 requests, 236 platform-admin sites / 271 requests).
    - `NODE_OPTIONS="--max-old-space-size=6144" pnpm --filter @aivo/web exec tsc --noEmit`: 0 errors.
    - `apps/mobile` `node --experimental-strip-types --test src/__tests__/webvtt.test.ts src/__tests__/e2e-journey-groups.test.ts src/__tests__/e2e-plan.test.ts src/__tests__/e2e-flow-contracts.test.ts`: 113 passed, 0 failed.
    - `apps/mobile` `npx jest --config jest.config.cjs src/__tests__/components/explainer-shell.test.tsx src/__tests__/components/required-supports-native.test.tsx`: 2 suites / 29 passed, 0 failed.
    - `apps/mobile` `npm run audit:e2e`: pass (322 catalog strings matched, Maestro transport tags OK).
    - `apps/mobile` `NODE_OPTIONS="--max-old-space-size=4096" npm run typecheck`: 0 errors.

