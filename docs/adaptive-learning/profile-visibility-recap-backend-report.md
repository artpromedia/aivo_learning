# Profile Visibility & Recap — backend report (Prompt 1)

Branch `claude/gallant-lovelace-oesmo8` on base `2bac2db3` (main, Oct 21 2026).
Frontend contract: [`profile-visibility-recap-frontend-handoff.md`](profile-visibility-recap-frontend-handoff.md).
Everything below was executed in this environment unless marked otherwise;
nothing here is a claim of deployed learning efficacy.

## 1. What changed, by Prompt 1 item

| # | Item | Delivered |
|---|---|---|
| 1 | Entry routes | Shared learner safety route (`@aivo/aivo-intelligence-contracts` `learner-safety.ts`) in in-lesson chat, tutor chat and homework helper; web safety line resolved before session lookup and survives escalation-write failure; BFF records tutor-svc safety escalations and serves the line if tutor-svc is down. Governed-profile lookup (shared `@aivo/db` `lookupGoverningProfile`) on homework upload/start/message, tutor chat and agent session open (withdrawn → 409 before OCR/model; unreadable → retryable 503; required accommodations into the context). Web `dual()` no longer sends learning-svc typed 503s to the web-local mirror. |
| 2 | Contract | `lesson-instruction-contract/2` carries `supports` (`support-requirements/1`: required/recommended/learner-selected, authority, task validity, response methods, fingerprint); `support-readiness/1` per-support delivery states, reason codes, recovery; plan rows persist both; revision reconciliation at safe boundaries; answers carry pins (stale offline attempts stay attributable). |
| 3 | Required support operational | Required render supports enforced on the renderer profile (never fade), planner/access-plan floor, readiness before conformance → recoverable `support_unavailable` (no session) or approved equivalent (adult attestation); `required_support` conformance check; client delivery claims validated against the plan; answers during an unavailable required support are access barriers (recorded, never scored). |
| 4 | Subjects + coverage | 16 canonical subject access-policy rows (`subject-access-policy/1`). Objective coverage closed with **draft-pending-review** supplements (sealed, human-attested packs untouched): every tutor has ≥2 unrelated complete objectives at every declared level except Forge PRE_SYMBOLIC (1). Ledger regenerated (`tutor-objective-coverage-ledger.md`). |
| 5 | Decision record | `lesson_support_decisions` (0335) for every readiness evaluation (prepare, resume, reconcile) including refusals with no session; access barriers on the existing `access_barrier_events` owner; client events recorded as claims. |
| 6 | Adult read models | `adult-oversight/1`: learner list, subject detail, review request → support-case owner, teacher class exceptions; seven distinct data states on the existing SourceEnvelope; relationship-checked with audience trimming; audited. |
| 7 | Expanded explainer | `lesson-explainer-expanded/1` preview/recap (180–300 s) and targeted reteach (45–300 s) from lesson facts + reviewed extensions, never padded; exposure ledger before the script leaves the server. |
| 8 | Render pipeline | Durable leased idempotent jobs (0333), coalescing, backoff retries, crash reclaim, cancellation, retirement, quota + queue caps; isolated worker image + real FFmpeg render; private storage (local/S3) and authorized Range delivery. |
| 9 | Quality / language / lifecycle | Render QC (duration, caption↔audio sync, caption timing, layout overflow, contrast, fidelity, language, learner safety); English-only narration with typed refusals; opaque storage keys; invalidation on plan change/withdrawal; late results discarded; retention sweep (0336); learner-scoped tables in the lifecycle inventory. |
| 10 | Handoff | Frozen types + routes (handoff doc), 31 server-produced fixtures, this report. No generated teaching path was added; deterministic rendering composes only validated lesson facts and reviewed (or labelled-draft) extensions, so the serving matrix, scorecard seals and per-tutor gates are untouched. |

## 2. Acceptance cases (Section F)

Legend: **met** = executed evidence in this repo; **backend-met** = server side
proven, frontend/device work remains (Prompt 2/3); **partial** = part proven,
the rest named; **not shown** = no evidence produced here.

| Case | Status | Evidence / remainder |
|---|---|---|
| P01 Approved profile delivery | met | `pv-supports` P01: required read-aloud reaches renderProfile, contract v2, plan, ledger with the revision pin. |
| P02 No profile vs lookup failure | met | `pv-supports` P02 (`none_on_file`); existing A07 suite (lookup failure → recoverable); `homework-governed-safety`. |
| P03 Withdrawn / pending authority | met | `pv-supports` P03 (409 work preserved); tutor-svc homework (409 before OCR); oversight shows pending revisions as pending. |
| P04 Same topic, different profiles | partial | Fixtures `prepare.ready.none-on-file` vs `prepare.ready.required-read-aloud` (same Nova lesson, different presentations, same target). The pack's full A–D learner matrix was not run as a journey (Prompt 3). |
| P05 Uneven subject strengths | partial | Per-subject policy rows + existing curriculum-target resolution (no-bypass gate passes); not re-proven with a dedicated A–D scenario here. |
| P06 Required support survives fading | met | `support-requirements.test` (access-plan floor at an independent rung); render flags enforced. |
| P07 Unavailable required support | met | `pv-supports` P07 (no session, recovery actions, adult attestation equivalent); decision record + oversight `unavailable_support`. |
| P08 Preferences vs requirements | met | `support-requirements.test` (learner "off" on a required support = conflict kept required, review route). |
| P09 Real renderer delivery | backend-met | Payload instructs the renderer; device/browser rendering is Prompt 2/3 (`ready_unverified` until a client declares). |
| P10 Construct-specific scoring | partial | Subject rows declare construct validity per method (read-aloud is a declared change for reading comprehension); AAC/typing evidence journeys not run here. |
| P11 Homework and chat parity | met (backend) | `homework-governed-safety` (tutor-svc), `safety-route-resilience`, `bff-learner-safety-route`, `lesson-shell-dual-typed-refusal`. Web Today/review routes re-use prepare's guards; not separately journeyed. |
| P12 Profile change and queued work | met | `pv-supports` P12; `pv-media` (support-plan change detaches the session's explanation, cancels unwanted renders). |
| P13 Offline / retry / cross-device | met (backend) | `pv-supports` P13 (pinned stale attempt attributable; stale claim recorded, not applied); idempotent clientEventId replays. Device offline queue is Prompt 2. |
| P14 All canonical subjects | met | `support-requirements.test` (16 rows, none silent). |
| P15 Complete objective teaching | met | Planner never fills a phase with another skill; ledger counts only complete same-skill loops; drafts fill only phases reviewed content cannot. |
| P16 Higher-support coverage | partial | Draft-inclusive coverage at LV/NV/PS (pending human review); reviewed-only coverage unchanged; Forge PS has one objective; Echo articulation not extended to NV/PS by construct. |
| P17 Truthful model qualification | met (unchanged) | No serving-matrix/scorecard edits; drafts are labelled, never "reviewed". |
| P18 Parent oversight | backend-met | `pv-oversight` P18/P19 (objective, served content, required/delivered supports, evidence, next action, recap separate, review actions). UI is Prompt 2. |
| P19 Teacher oversight | backend-met | Same suite: trimmed authority, permitted pin/assign, no profile-amending action, class exceptions. |
| P20 Adult data states | met (backend) | `pv-oversight`: no-data, insufficient, stale, unavailable-support, partial, service-unavailable (retryable), unauthorized. |
| P21 Quick and expanded media | met | `pv-media`: v1 quick intact; expanded preview 222 s, sectioned; recap honestly not_applicable; reteach never narrates the re-check. |
| P22 Real video artifact | met | `pv-media`: worker renders real narrated MP4 + low-data + audio + poster + VTT + transcript; Range/416/200 through the authorized route; QC passes. |
| P23 Media pending / failures | met | `pv-media`: queued, failed, quota-unavailable, cancelled — storyboard/transcript usable, no fabricated media. |
| P24 Exposure and engagement | met | Narrated items guided (`practice:"guided"`); skip events neutral; nothing evidence. |
| P25 Accessible playback | not shown | Backend provides captions/transcript/low-data/poster/described variant; player accessibility is Prompt 2/3. |
| P26 Language integrity | met (backend) | Typed refusals `language_unsupported`, `target_language_voice_unqualified`; renditions carry the encoded language; UI locale never changes narration. |
| P27 Render lifecycle and capacity | met | `pv-media`: coalescing, lease reclaim, backoff, exhausted→failed, cancellation, late-result discard + deletion, retirement, quota/queue caps, retention purge. |
| P28 Authorization / privacy | met (backend) | Other-tenant/unrelated adults refused on media + oversight; opaque storage keys (no learner/tenant/session ids); tenant-scoped content scope. |
| P29 Evidence → next lesson | partial | Oversight separates support use / helped / independent / transfer checks from persisted rows; the next-plan loop is the existing planner, not re-proven here. |
| P30 Honest release report | this document | Tested SHAs below; remaining gaps by owner in §6. |

## 3. Migrations, compatibility and rollback

| Migration | Change | Down | Lossy? |
|---|---|---|---|
| 0332_profile_support_delivery | `adaptive_lesson_plans.support_requirements`, `support_readiness` (jsonb) | drop columns | yes — exported first |
| 0333_explainer_render_pipeline | asset format/purpose/content_scope/extension; `lesson_session_explanation_requests`, `lesson_explainer_render_jobs`, `lesson_explainer_renditions`, `lesson_explainer_render_quota` | drop tables/columns | yes — exported first |
| 0334_explanation_extension_reviews | `learning_content_reviews` kind `explanation_extension` | delete those rows, restore CHECK | yes — exported first |
| 0335_lesson_support_decisions | decision record table | drop table | yes — exported first |
| 0336_explainer_rendition_purge | `lesson_explainer_renditions.purged_at` + index | drop | yes — exported first |

All additive; old code ignores the new columns/tables. Verified here:
`db:check:down` (353/353 down files), schema drift, the testcontainers
migration-compatibility suite (3/3 on a fresh Postgres 16), and a real
round trip on a scratch database: up → `db:migrate:down --steps 5` (exports
written, 0336…0332 rolled back) → up again.

**Merge-order hazard (must read before merging):** the unmerged
task-support@v1 programme (`origin/claude/happy-hamilton-9c8u8f`, frontend
`origin/devin/1792639254-comprehension-language-frontend`) claims migration
**0331** with journal `when` 1792526401331, older than this branch's 0332
(…340). Drizzle applies only entries newer than the newest applied one, so if
this branch deploys first, 0331 would be **silently skipped** when it lands.
Either merge task-support@v1 first, or re-stamp its 0331 `when` above
1792526401380 during integration. That branch also adds ~579 lines to
`services/learning-svc/src/routes/lesson-shell.ts`; expect conflicts there.

Feature switches (all fail closed): `AIVO_LESSON_EXPLAINER_MODE`
(`deterministic_video` enables rendering), `AIVO_FEATURE_LESSON_EXPLAINERS`,
`AIVO_DRAFT_EXPLANATION_CONTENT`, `AIVO_DRAFT_TUTOR_CONTENT` (both
allow|deny, production default deny — **staging serves drafts unless it sets
`deny` or NODE_ENV=production**), `AIVO_EXPLAINER_RENDER_DAILY_CAP`,
`AIVO_EXPLAINER_RENDER_QUEUE_MAX`. learning-svc validates its switches at boot.

## 4. Worker build and deployment

- Image `docker/Dockerfile.explainer-render-worker` (Debian builder, Ubuntu 24.04
  runtime with ffmpeg 6.1.1 + libflite + librsvg + DejaVu; build fails without
  them; non-root; `/health`). CI job `explainer-render-worker-image` builds it and
  runs `--self-check` with networking disabled.
- Verified here: the runtime stage built (capability gates passed) and the
  self-check inside it (uid 1001, `--network=none`) rendered an 80.76 s narrated
  explainer with every QC check passing. The builder stage was **not** built
  locally (container-registry rate limits) — CI builds it.
- Not done (owner: Platform/DevOps): registering the worker as a deployable
  component (`ci/components.json`, Helm values, replica/HPA sizing, S3 bucket +
  credentials via External Secrets, `/tmp` emptyDir under a read-only root FS).
  Until then video mode must stay off in deployed environments.

## 5. Test results (this environment)

| Suite | Result |
|---|---|
| learning-svc full (`tests/`, `src/routes/__tests__/`, `evals/__tests__/`, real Postgres 16) | 789/789, 0 skipped (§5.1) |
| learning-svc new DB suites | pv-supports 7/7 · pv-media 8/8 (real FFmpeg render; expanded 222 s video rendered in 31 s) · pv-oversight 6/6 |
| tutor-svc full (real Postgres) | 1135/1135 |
| @aivo/pedagogy | 124/124 |
| @aivo/lesson-shell | 392/392 |
| @aivo/lesson-media | 67/67 |
| @aivo/lesson-media-render | 9/9 |
| @aivo/aivo-intelligence-contracts | 983/983; JSON schemas in sync |
| @aivo/ui-state-contracts | 21/21 |
| @aivo/db | unit suites pass; migration compatibility 3/3 (testcontainers) |
| apps/web (targeted: brain, BFF, lesson-shell API, gate card) | 192 + 22 pass; full `tsc --noEmit` clean; ESLint + custom guards pass |
| Typecheck | learning-svc, tutor-svc, web, db, pedagogy, lesson-shell, lesson-media, lesson-media-render, contracts — clean |
| Release gate (`scripts/run-all-audits.mjs`) | 62/62 gates pass (the network-policy render gate needs `helm` + `kustomize`; run with v3.16.2 / v5.4.3 downloaded locally). Also: DB-certification manifest, docker build-context, i18n audit |

### 5.1 learning-svc full suite

Full run (`tests/`, `src/routes/__tests__/`, `evals/__tests__/`, concurrency 3,
real Postgres 16): **789 tests, 786 pass, 3 fail**. All three failures were in
`lx-content-reviews.integration.test.ts`: its first case pinned the review
registry at 11 items, and the five explanation extensions make it 16; the
other two cascaded from that case aborting before it recorded a review. Fixed
in `efd313ec`; that suite now passes 4/4.

Clean rerun on `efd313ec` (same command): **789 tests, 789 pass, 0 fail,
0 skipped, 0 cancelled** (34 suites, 557 s).

Not run here: the mobile app (its dependencies are not installed in this
environment), Playwright/Maestro journeys, and any deployed-environment smoke.

## 6. Remaining qualification, by owner

| Owner | Remaining |
|---|---|
| Curriculum review (content authoring) | Human review of 59 draft-dependent coverage cells (106 draft activities) and the five explanation extensions; a second Forge PRE_SYMBOLIC objective; packs for bands 3–12 marked authored but empty (pre-existing). |
| Frontend (Prompt 2, Devin) | Everything in handoff §8, including mobile `support_unavailable`, capability declaration, delivery reports, access-barrier UX, media player accessibility (P25), oversight UIs. |
| Platform / DevOps | Worker deployment registration (§4); S3 bucket + credentials; CDN/HLS decision; alerting on `explainer_render.*` and `chat_safety_escalation_failed` logs. |
| Speech / localization | A qualified non-English narration voice before any language beyond English is rendered; Lingua target-language pronunciation review. |
| Safeguarding owner | Confirm the BFF-recorded escalation for tutor-svc chats reaches the same notifier queue in production (proven here with the notifier's own module spied). |
| Integration (Prompt 3) | A–D learner journeys (P04/P05/P10/P29), device delivery of supports (P09), accessible playback (P25), merge order with task-support@v1 (§3). |

## 7. Tested SHAs

Commits `7669835a` … `efd313ec` (and the docs commits after it) on
`claude/gallant-lovelace-oesmo8`; see `git log 2bac2db3..HEAD`.
