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
| CC3 | Codex | 1 | MW3 (truth, durable store) | CC0 | done | bac0603a2 | Durable gated cache and atomic tenant budget. Generated clip mode serves the slideshow until CC12. |
| CC4 | Codex | 1 | LV1, S4 remainder | CC0 | done | 7f68de7f2 | Live level parity and stale offline row rejection passed on PG16. |
| CC5 | Codex | 1 | MW2 (family alias), MW4 (plan), MW8 | CC0; VD4 for "planned" | done | e4b631817 | Media family and 0477. Video and TTS inference plan in `db24ad300`. |
| CC6 | Codex | 2 | EX1 | VD1 | todo | — | — |
| CC7 | Codex | 2 | EX4 | VD3 | todo | — | — |
| CC8 | Codex | 2 | EX2 | VD2, CX3, CX4 | todo | — | — |
| CC9 | Codex | 2 | EX5, EX8 | CC6 | todo | — | — |
| CC10 | Codex | 2 | RG2 | CC2 | todo | — | — |
| CC11 | Codex | 2 | LL4 | VD6 | todo | — | — |
| CC12 | Codex | 3 | MW3, MW6 (render side) | VD5, CX7, CX8, CX9 | todo | — | — |
| CC13 | Codex | 3 | bindings: staging, then production `shadow` | DV6, DV7, signed ladder | blocked | — | Acquisition, worker evidence, signed ladder and rollback choice |
| CC14 | Codex | 3 | prior L2, L3; LL1, LL2 | D5 | todo | — | — |
| CC15 | Codex | 3 | EX3, LL3 | VD8, owner sign-off | blocked | — | Production evidence and value-change approvals |
| CC16 | Codex | 3 | EX10, LL5, MW8 (docs) | all | todo | — | — |
| CC17 | Codex | 4 | production go-live of generated clips | every go-live gate | blocked | — | Signed go-live gates and written go |
| CX1 | Codex | 1 | MW4 (acquisition code) | CC0, VD4 | done | 4f1af6974 | Quarantine acquisition code and metadata-only recheck verified. |
| CX2 | Codex | 1 | MW2 (gateway alias) | CC5 | done | d87b270b4 | Python binding and corpus parity. Unbound models remain unavailable. |
| CX3 | Codex | 2 | MW1 (overview writer) | VD2 | todo | — | — |
| CX4 | Codex | 2 | MW1 (overview verifier) | CX3 | todo | — | — |
| CX5 | Codex | 2 | RG4 | VD7 | todo | — | — |
| CX6 | Codex | 2 | MW2, MW7 (video worker runtime) | CX1 | todo | — | — |
| CX7 | Codex | 3 | MW2, MW7 (gateway video jobs) | CX2, CX6 | todo | — | — |
| CX8 | Codex | 3 | MW1 (shot list and review) | VD5 | todo | — | — |
| CX9 | Codex | 3 | MW3, MW6 (clip gates) | VD5 | todo | — | — |
| CX10 | Codex | 2 | MW6 (video eval and red-team) | CC0 | todo | — | — |
| CX11 | Codex | 3 | LL2 | D5 | todo | — | — |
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
| AG1 | Antigravity | 1 | EX7 | — | todo | — | — |
| AG2 | Antigravity | 1 | EX6 | — | todo | — | — |
| AG3 | Antigravity | 2 | EX1, EX9, EX10 | CC6 | todo | — | — |
| AG4 | Antigravity | 2 | EX5 | CC9 | todo | — | — |
| AG5 | Antigravity | 2 | PD6 | DV1, DV4 | todo | — | — |
| AG6 | Antigravity | 2 | LL4 | CC11 | todo | — | — |

## Migrations

The next free number at kickoff is `0476`. The lead reserves `0476` for the clip store and budget ledger (CC3) and `0477` for the binding family (CC5).

## Acquisition ledger

Devin records artifacts here as they are acquired. Record a 40-character source revision and the measured digests for each artifact. A binding includes its deployment ID and stage.

| Artifact | Repository | Revision | Snapshot ID | Weights digest | License digest | Ladder rung | Staging binding and stage | Production binding and stage |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |

## Handoff log

- 2026-12-05 — Codex took the Claude Code lead assignment alongside the Codex assignment. The owner accepted VD1, VD2, VD3, VD5, VD6, VD7, VD8 and D5 in the chat. The release plan records VD4. VD9, the rollback choice and the human approvals are pending.
- Phase 0 — Shared contracts, closed shot vocabularies and TypeScript/Python JSON Schemas. The package build, schema generation and 22 contract fixture checks passed. This commit is the starting point for Devin and Antigravity. DV6 also requires CX1 and approved GPU spend.
- Wave 1 — CC1 and CC2 passed the full local PostgreSQL 16 media suite (10 cases). A 240 s overview encoded in 26 s and passed QC. The timeout test verified the durable requeue, terminal failure on the second timeout and Prometheus metrics. CC3 passed six real-Postgres cases. CC4 passed 19 DB cases across level parity, stale reserve and placement deferral. The 0476 and 0477 upgrade, rollback and reapply matched both reference schemas. CX2 passed 92 Python gateway and binding contract cases plus 64 corpus cases.
- CX1 pushed at `4f1af6974`. DV6 can proceed once GPU spend is approved. 280 ML cases and six gateway registry cases passed. Metadata-only recheck verified all eight candidate layouts. The revisions remain unpinned in this commit. No weights or signed approvals are in the ledger. The LongCat acquisition path supports quarantine inspection. Full loading requires a reviewed compatible runtime. The Wan TI2V-5B upstream listing has no compatible reviewed four-step adapter. The I2V and T2V A14B downloads each require a higher acquisition byte cap than the default. Use a 150 GiB cap where the measured metadata size fits, and use 110 GiB for LongCat. Each LightX2V high/low adapter needs its verified base recorded before acquisition.
- 2026-12-05 — The owner approved VD9 in the Codex chat, including the current downgrade thresholds. DV1 and DV4 can proceed with the recorded policy. Record any required named attestations through the existing approval process.
- 2026-12-06 — Devin: branch `fix/lesson-video-devin` carries DV2 `0893ecee7`, DV3 `399e47ad2` and DV5 `145c9e02f`. Local PostgreSQL 16: `pnpm --filter @aivo/recommendation-svc test`: 47 files, 327 tests passed. `pnpm --filter @aivo/comms-svc test`: 523 passed, 1 failed to load, 5 skipped; the new recommendation route/template test passed. The unrelated marketing-audience integration test imports identity-svc source, and the scoped workspace install did not link identity-svc's `drizzle-orm`; rerun the full comms suite with the full workspace linked. Recommendation typecheck and comms TypeScript build both exited 0. No acquisition ledger changes; DV6–DV9 remain blocked on GPU spend and operator access, and DV1/DV4 remain gated on VD9 with no policy changes. Codex: coordinate with Antigravity to verify that clients show `APPLYING` while the owner command is pending and display `FAILED` on refusal. Brain inbox replays a recorded rejection as HTTP 200 with `status: duplicate, originalStatus: rejected`; DV5 keeps this failed on bounded retries under the same idempotency key. If re-adjudication of a recorded rejection is needed, it requires an owner-side recovery policy. DV5 does not roll back the local profile revision or learner projection already written by the existing apply transaction.
- 2026-12-06 — Devin: DV1 `5d8fd8705` and DV4 `aed7e69d4` are implemented on `fix/lesson-video-devin`, merged with the published VD9 decision at `8b984836c`. **AG5 can start** against these recommendation routes. Progression expires at day 14, with days 3 and 7 reminders and a parent-only expiry notice; the placement-consent reminder schedule is unchanged. Both directions share a 14-day subject cooldown after an applied, declined, or expired change. Upgrades require explicit confidence and evidence from at least two completed sessions. VD9 approved the existing one-band downgrade thresholds: each of three sessions must have at least eight independent responses and below 55% independent success. Local PostgreSQL: `pnpm --filter @aivo/recommendation-svc test` reported 47 files, 332 tests passed. Comms, its dependency sources and lockfile are unchanged since the repaired-install run: 523 passed, 0 failed, 5 skipped; its separately enabled marketing test has a pre-existing fixture failure on the integration branch. **Codex follow-up:** `learning-svc/src/services/mastery-signal-emitter.ts` currently omits confidence in both movement and snapshot payloads, so those payloads fail the new gate as intended. Wire measured confidence in learning-svc and verify a producer-to-approval upgrade before declaring that flow live. The recommendation API and completed-session lookup were verified with explicit confidence and real PostgreSQL evidence; AG5 need not wait for the producer to exercise its screens.
- Devin handed off DV1 and DV4 at `718e17523` and reported 332 recommendation tests passing. AG5 can develop against that branch. Before integration, retry recommendation notices only for adults who still have current learner access. Include current grant-only recipients. Persist the expiry notice intent in the same transaction as expiry and enforce the effective deadline in the decision write. Keep per-channel delivery retryable after a failed email and deduplicate concurrent requests with a durable event key. Please prepare a Wave 1-only ref with those fixes. The current branch includes Wave 2 DV5, which must also keep the old placement effective until brain confirmation and finalize `APPLYING` after retry exhaustion.
- Learning-svc now joins each recommendation signal to its own scored evidence by tenant, learner, subject, session, and skill. Snapshots use the evidence from the session that produced their latest score. Confidence is absent when eligible evidence is unavailable. On the Wave 1 checkout, 23 targeted tests and learning-service typechecking passed, including real PG16 Shell and Studio completion, reconciliation, and snapshot attribution. A separate local PG16 check sent the unchanged outbox body to Devin's exact candidate route. Two eligible completed sessions produced an upgrade and durable parent task for three movements and for one movement plus two snapshots. The incomplete-second-session and missing-confidence cases were refused. Update the Studio positive regression to pass its queried `completedProgressionEvidence` to the DV4 builder at integration. Parent notification delivery and approval remain to be verified on the integrated wave.
- Antigravity's follow-up at `8b6b51d8` passed all 24 focused mobile component tests in Codex's rerun. The expanded client on both web and mobile still reads the `{ expanded }` envelope as a descriptor. Unwrap POST and GET in the shared adapter, preserve the reason when `expanded` is null, and test the actual wire response. Native buffering must preserve the learner's play intent, and changing to a shorter storyboard must avoid recording completion on mount. Keep delayed overview responses scoped to the current session and use readable timed fallback captions. The earlier AG1 fixture and test-command issues and the Maestro readiness assertion remain open. Start the fixture-connected origin, register the Playwright command with working dependency resolution, and seed and require a ready native frame in the device flow.
- Devin review follow-up: merged the mastery-confidence integration head `4b2e9ec11` in `d6d51a8df`. Review findings → commits: (1) retry recipient relationship recheck (including current grant-only recipients) → `06d522d42`; (2) transactional expiry and durable parent notice → `06d522d42`; (3) guarded accept/amend/decline deadline, including legacy progression rows → `06d522d42`; (4) placement projection and governed revision wait for brain confirmation → `06d522d42`; (5) dead-lettered brain commands finalize as FAILED and durably queue the failed notice → `06d522d42`. No migration required. Local PG16: recommendation-svc 336/336 tests (47 files), comms-svc 523 passed / 5 skipped / 0 failed, recommendation-svc TypeScript check passed. Live Shell/Studio and production notice delivery were not checked.
