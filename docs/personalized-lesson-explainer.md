# Personalized Lesson Explainer

Status: implemented (storyboard baseline) · dark-launched (`AIVO_FEATURE_LESSON_EXPLAINERS: "false"`)
ADR: [0017 — Personalized Lesson Explainer](adr/0017-personalized-lesson-explainer.md)
Design authority: `design_handoff_lesson_explainer/` (Explainer Spec v1, §1–§30)

An optional, always-skippable ~90-second tutor-voiced preview between
"lesson ready" and the first lesson step. Personalized to access needs
(pace, modality, density, captions) — never to the curriculum target.
One behavioural contract on web, phone, tablet and AIVO Pad.

## Architecture (storyboard-first, video-second)

```
validated Lesson ──► deriveExplainerProfile ──► composeExplainerScript ──► lesson_explainer_assets
   (immutable          (learner-safe flags        (deterministic, no          (PII-free cache cell,
    served script)      only — ADR 0017 §5)        model call, fail-closed)    unique cache_key)
                                                            │
 PrepareLessonResponse.explainer ◄── descriptor + server playback ledger ── lesson_session_explainers
                │
   shared useLessonSession slice (web + mobile alias one hook)
                │
   ExplainerCard (web) / ExplainerCardNative (mobile)
     └─ timed storyboard player · TTS narration · captions=cues · transcript
```

- **No model call, no provider, no media file in v1.** The storyboard
  compiles deterministically from validated `Lesson` fields only (title,
  objective, `already[]`, `byEnd`, teach chunks/visuals, the guided step,
  `hints[0]`, `nextUp`). No new facts can enter at composition time, so the
  explainer inherits the lesson script's provenance and scorecard seal.
- **The encoded-video pipeline is a later, additive rendition** on the same
  descriptor (`media[]`, statuses `queued…rendering…quality_check` are
  contract-reserved). ADR 0017 records why a single synchronous 90-second
  text-to-video request is structurally excluded.
- **The client renders; the server owns.** Script, status, ledger and cache
  identity are server state. The client owns playhead, caption size and
  sheet state only, and never mutates the descriptor.

## Insertion point

Inside the ready-stage **welcome step**, between the welcome content and
the Start-lesson actions (design §4 order):

- web: `apps/web/src/components/learner/lesson-shell/WelcomeCard.tsx`
  (`explainerSlot`), mounted from `LessonShellClient` when
  `step.kind === "welcome"`;
- mobile: `apps/mobile/src/components/lessonShell.tsx` `WelcomeCard`
  (`explainerSlot`), mounted from `TutorStage`.

The explainer is **not a Step**: `LessonShellState`, `stepIndex`, the
scoring ladder, stars, hints, confidence and mastery are structurally
unreachable from it (proven by `services/learning-svc/tests/lesson-explainer.test.ts`
"the lesson machine never learns the explainer exists").

On a resumed session (`stepIndex > 0`) the offer is not re-shown; a
settled (completed/skipped) ledger collapses to the quiet
"Preview available anytime" line with reopen — on every device.

## Contract

- `PrepareLessonResponse.explainer?: LessonExplainerDescriptor` (additive;
  absent = feature off = the ready stage renders byte-identical to before).
- Shared package: `packages/lesson-media` (`@aivo/lesson-media`) — schema
  version `lesson-explainer/1`, strict Zod schemas (unknown keys rejected),
  the deterministic composer, safe-profile derivation, cache identity,
  caption/VTT utilities, fallback ladder, playback-ledger transitions and
  the learner-safety audits. Leaf package: depends on zod only.
- `@aivo/lesson-shell` re-exports the descriptor types so clients keep one
  lesson-runtime import surface.

### Storyboard schema (summary)

`ExplainerScript`: schemaVersion, composerVersion, lesson provenance
(templateId, version, contentHash), tutor identity, locale,
`targetDurationMs`/`totalDurationMs` (policy window 75–110s, target 90s),
`scenes[]`, `keyIdeas` (≤3), `vocabulary` (≤3), `transcript[]` (one block
per scene). Each scene: closed `kind` enum (tutor_intro, objective,
prior_knowledge, concept, worked_example, misconception, encouragement,
recap, lesson_transition + reserved kinds), cues (`atMs`, `durationMs ≥
1.2s`, text — cues ARE the captions), typed `visual` spec (bars, sentence,
chips, compare, codeTrace, goalCard, keyIdeas, scene, tutor — text/math is
never left to generated pixels), `motionLevel`, a REQUIRED
`accessibilityDescription`, and `lessonFactRefs` (the audit trail of which
lesson fields the scene compiled from). Full schema:
`packages/lesson-media/src/schema.ts`.

## Safe personalization + cache identity

`deriveExplainerProfile` accepts ONLY allowlisted render-profile flags +
pacing + locale + tutor + an approved-list interest theme. It never sees
the raw `TutorAdaptationProfile`; strict schema + identity-key audits
reject anything else. Sensory render parameters (reduced motion, high
contrast, caption size, AAC affordances) are CLIENT render parameters of
the storyboard — one asset, variant-free (design §16).

- Profile fingerprint = sha256(canonical safe-flag cell + composer version).
- Cache key = sha256(schemaVersion | composerVersion | lessonContentHash |
  fingerprint | locale | tutorSlug). **No learnerId, email, name, tenant,
  diagnosis, assessment/IEP/school id — proven by tests** in
  `packages/lesson-media/tests/profile.test.ts`.
- Personalization classes P0–P3 (design §5) label assets for review
  sampling and ops; the full flag set is what keys the cache (flags like
  `simplifiedCopy` change the composed narration).
- Strategy: `profile_cell` (cross-learner shared). `session_unique` is
  contract-reserved, pilot-only, and NOT implemented.

## Persistence

Migration `packages/db/drizzle/0196_lesson_explainers.sql`
(+ reviewed `down/0196_lesson_explainers.down.sql`; apply → rollback →
reapply proven against Postgres 16 via `src/migrate.ts`/`migrate-down.ts`):

- `lesson_explainer_assets` — one row per storyboard cell; `cache_key`
  unique; **no learner column exists**; `status='retired'` never serves
  again (review/incident lever, no deploy needed).
- `lesson_session_explainers` — one row per session (unique), the
  cross-device ledger (`not_started | in_progress | completed | skipped`),
  frozen content hash (a changed hash requires a new assignment),
  optimistic-concurrency `version`.
- `lesson_explainer_events` — append-only engagement ledger, idempotent on
  `(lesson_session_id, client_event_id)` (partial unique index), strict
  payload allowlist (`explainerEventPayloadSchemas`), positions bucketed to
  5 s, no free text. **Never learning evidence.**

## Serving flow (learning-svc)

`services/learning-svc/src/services/lesson-explainer.ts`:

1. Prepare commits the session row (unchanged), then best-effort calls
   `ensureExplainerForSession` — compose-or-reuse by cache key, bind the
   session, return the descriptor. Any failure → descriptor absent, lesson
   unaffected (typed metric + warn log; never a learner-visible error).
2. `GET /api/learning/lesson-shell/:sessionId/explainer` — refetch for
   resume/cross-device/watch-again.
3. `POST /api/learning/lesson-shell/:sessionId/explainer/events` —
   idempotent event ingest; validates the event references the asset
   actually assigned to the session (409 otherwise); advances the ledger;
   the insert commits BEFORE the response claims acceptance.

Auth: both routes run `requireLearnerAccess` (tenant + relationship
scoped) exactly like every other lesson-shell route.

## Flags, modes, kill switch

- `personalizedLessonExplainers` / `AIVO_FEATURE_LESSON_EXPLAINERS` —
  default **false** everywhere (`infra/k8s/base/enterprise/…` and
  `infra/k8s/web/base/feature-flags-configmap.yaml`).
- `AIVO_KILL_LESSON_EXPLAINERS` — kill switch; wins over everything;
  blocks new descriptors instantly; never strands a lesson.
- `AIVO_LESSON_EXPLAINER_MODE` = `off | storyboard_only |
  deterministic_video | deterministic_plus_generated_clips`. Implemented:
  `off`, `storyboard_only`. The video modes serve the storyboard and never
  fabricate a rendition (`media[]` stays absent until the render pipeline
  exists).
- Flag off / kill on ⇒ descriptor absent ⇒ ready stage byte-identical.
- **Tenant policy**: districts can narrow availability through the
  canonical per-tenant override store
  (`district_settings.feature_overrides.personalizedLessonExplainers`,
  resolved via `createTenantFlagResolver` — kill switch > tenant override >
  env default; resolver failure degrades to the env default). Tenants can
  only toggle availability: captions, transcript, skip and the no-mastery
  rule are contract invariants, not policy knobs.
- **`sessionUniqueExplainers`** (`AIVO_FEATURE_SESSION_UNIQUE_EXPLAINERS`,
  pilot, default off): mints one asset row PER LESSON SESSION instead of
  the shared profile cell, making the session the deletion/retention unit
  (learner-record deletion removes it without touching anyone else's
  asset). The cache-key salt is the opaque session-id hash — still zero
  learner identity. Budget-capped by
  `AIVO_EXPLAINER_SESSION_UNIQUE_DAILY_CAP` (default 1000); cap exhaustion
  degrades to the shared cell, never blocks a lesson. Visual uniqueness
  arrives with generative composition — in the deterministic baseline the
  strategy's value is the retention isolation, and it is documented as
  exactly that.

## Fallback ladder (typed, truthful, evented)

1. storyboard playback (TTS loss only drops audio — captions carry the
   narration);
2. audio-only (learner choice);
3. transcript reader ("Read the preview");
4. key ideas;
5. start the lesson immediately.

`resolveExplainerFallback` in `packages/lesson-media/src/fallback.ts` is
the one shared policy; every fallback fires `explainer_fallback_used`
with kind + cause. Never: a blank player, an endless spinner, a fabricated
percentage, stale media for a different content hash, or a blocked lesson.
Failure copy is exactly the approved: *"Your preview isn't ready, but your
lesson is."*

## Offline

The storyboard travels inside the prepare payload (KBs), so the mobile
lesson cache carries the explainer with the lesson. Engagement events
queue in the durable offline outbox (`explainer.event` kind; idempotent on
`clientEventId` end-to-end) and flush later. Without a cached lesson the
reader fallback serves and the lesson always starts.

## Accessibility

- Captions on by default; cues = narration clauses, ≥1.2 s, monotonic
  (schema-enforced); early-reader wrap widths; caption-safe bottom 18%
  of every scene; scrim ≥13:1 (`--explainer-caption-scrim`).
- Transcript available before/during/after playback and as the fallback
  reader; current cue marked with `aria-current`, never focus-stealing.
- Every scene carries a required `accessibilityDescription` (composition
  fails without it) — the described-narration/transcript-reader source.
- **Described-narration variant** (design §19): the stored canonical
  accessibility profile's `audioFirst` selects `audioDescriptionPreferred`
  at prepare; the composer weaves each describable visual's description in
  as a LEADING narration cue (one voice, no channel switching) wherever
  the visual carries information narration doesn't speak, and the variant
  is identical when nothing needs describing. Description cues are never
  dropped by the duration flex rules (access isn't optional). The variant
  is its own cache cell (the pref is part of the fingerprint).
- `captionsAlwaysOn` from the same stored profile locks captions on and
  hides the off affordance on web.
- Reduced motion = OS signal (matchMedia / AccessibilityInfo) ∪ profile
  pref; opacity-only steps timed to the same narration beats; same
  narration, captions and duration.
- Keyboard (web): Space/K play-pause, ←/J back-10, → +5s, C captions,
  T transcript — guarded so form controls keep their keys. Seek bar has
  `aria-valuetext` ("(position) of (duration); scene N, label").
- Mobile: 48dp controls, platform-adjustable seek (increment/decrement =
  ±5 s), every control a `ScanTarget` (AIVO single-switch scanning) AND a
  named accessibility element (iOS Switch Control / Android Switch Access).
- No autoplay audio anywhere: narration starts only from the Watch tap.
- No flashing, no parallax, ≤2 concurrent animated elements (design §21).

## Adult visibility (design §23)

The SessionSummary carries three optional fields — `explainerOffered`,
`explainerOutcome` (`watched | partial | skipped | fallback | unavailable`)
and `explainerSupports[]` — populated at lesson completion from the
session's ledger (`buildExplainerAdultRollup` in `@aivo/lesson-media`;
best-effort, absent when the session never had an assignment). The shared
adult summary card (`LessonShellSummaryCard`) renders it as ONE quiet row
with the mandated framing: "Previews are optional and never graded", and
for skips, "Skipping is a fine choice — some learners prefer to jump in".
Percent is 10-bucketed and capped at 90% (never a precise trace); the only
per-playback details are captions/speed from the accepted completion
event. Nothing links watching to mastery.

## Usage metering

Explainer playback does NOT deduct from weekly interactive tutoring
minutes and emits no usage-ledger writes (ADR 0017 Decision 11).

## Observability + platform operations

learning-svc Prometheus series (privacy-safe labels only — closed unions +
tutor catalogue, never learner/session/tenant identity):

- `lesson_explainer_serves_total{outcome,tutor,cache}`
- `lesson_explainer_compose_failures_total{reason}`
- `lesson_explainer_playback_total{event,surface}`

The platform-admin **Baseline & Generation health** console
(`/platform/generation-health`) carries a dedicated **Lesson Explainers**
section derived from these families (`pickExplainerSummary`): serves,
cache-hit rate, retired-cell serves, typed compose failures, and playback
engagement by event/surface (badged "never learning evidence"). Honest by
construction: an unreadable learning-svc renders "unknown, not zero", and
a dark feature renders "not exported yet" — never an invented tile.

## Test evidence

- `packages/lesson-media/tests/**` — 47 tests: schema, composer (incl.
  duration policy, chunking/pacing, simplified copy, determinism,
  fail-closed on forbidden vocabulary), profile/cache-key PII negatives,
  caption timing lint + VTT, fallback ladder, ledger transitions.
- `services/learning-svc/tests/lesson-explainer.test.ts` — 7 DB-backed
  integration tests: flag off ⇒ absent; flag on ⇒ ready schema-valid
  learner-safe descriptor; cross-session asset cache; event idempotency +
  ledger persistence + settled-state non-regression + wrong-asset 409 +
  free-text rejection; machine untouched + scoring unaffected; kill
  switch; retired assets never serve.
- `apps/web/.../explainer/ExplainerCard.test.tsx` — 9 jsdom tests: offer
  (no autoplay), skip, captions default-on, honest completion stats,
  settled states, fallback ladder rendering, six-fixed-category report
  dialog with no free text.
- `apps/mobile/src/__tests__/components/explainer-shell.test.tsx` — 6
  RNTL tests: offer/no-autoplay, captions, unmount stops narration,
  completed/settled states, fallback reader, hidden = null.

## Web-local runtime

The self-contained (in-process PGlite) topology serves the SAME feature
through the same engine: `composeLocalExplainer` runs the shared composer
at local prepare, the storyboard + ledger persist inside
`web_lesson_shell_sessions.session_data`, and the local routes
(`/api/lesson-shell/:id/explainer[/events]`) mirror learning-svc's —
idempotent on `clientEventId` against `web_lesson_shell_events`, asset-
binding enforced, ledger advanced by the shared pure transitions. The api
client uses the standard dual transport (BFF first, local on
setup-degrade), so dev/e2e exercise the full feature without learning-svc.

## Encoded video and expanded explanations (Oct 2026, ADR 0017 Decision 12)

- **Expanded / recap / reteach** — `POST|GET /api/learning/lesson-shell/:sessionId/explainer/expanded`
  (`lesson-explainer-expanded/1`, composer `explainer-expanded-composer/1`);
  per-session requests in `lesson_session_explanation_requests` (learner
  lifecycle). Draft (unreviewed) extensions serve only where
  `AIVO_DRAFT_EXPLANATION_CONTENT` allows (production default deny) and are
  labelled `draft_pending_review` to adults.
- **Render jobs** — `requestExplainerRender` admits one job per shared asset
  (`idempotency_key`), bounded by `AIVO_EXPLAINER_RENDER_QUEUE_MAX` (500) and a
  per-tenant daily cap `AIVO_EXPLAINER_RENDER_DAILY_CAP` (200); refusals are
  typed (`capacity_exhausted`, `render_quota_exhausted`, `language_unsupported`,
  `target_language_voice_unqualified`, `session_unique_not_rendered`).
  States `queued → running → quality_check → ready | failed | cancelled | retired`.
- **Worker** — `services/learning-svc/src/workers/explainer-render-worker.ts`,
  image `docker/Dockerfile.explainer-render-worker`; env `DATABASE_URL`,
  `AIVO_EXPLAINER_RENDER_LEASE_MS` (120000), `_POLL_MS` (5000),
  `_STEP_TIMEOUT_MS` (60000), `_ENCODE_TIMEOUT_MS` (600000),
  `AIVO_EXPLAINER_RENDITION_RETENTION_DAYS` (unset = until retired),
  `EXPLAINER_MEDIA_S3_BUCKET` / `_REGION` / `_ENDPOINT` / `_FORCE_PATH_STYLE` /
  `_ACCESS_KEY_ID` / `_SECRET_ACCESS_KEY` (else `EXPLAINER_MEDIA_LOCAL_DIR`).
  `--self-check` renders one authored lesson and requires every QC check.
- **Delivery** — `GET …/explainer/media/:renditionId`: relationship-checked,
  session-bound, content-scope enforced, single Range, private bounded cache,
  checksum ETag; 410 for retired/expired.
- **Lifecycle** — asset retirement retires renditions and unfinished jobs in one
  transaction; a late worker result is discarded and its uploads deleted; a
  changed support plan detaches the session's requests and cancels renders no
  other session wants; the idle-tick retention sweep purges bytes and stamps
  `purged_at` (0336).

- **Multi-language owned TTS + timeout storyboard fallback (WS7)** — When
  owned multi-language TTS is configured (`AIVO_OWNED_TTS_URL` or
  `AIVO_OWNED_TTS_ENABLED=true` with `AIVO_MODEL_GATEWAY_URL`/`AI_SVC_URL`),
  `requestExplainerRender` admits every language in
  `PLATFORM_NARRATION_LANGUAGES` (including English `en`, Spanish `es`, and
  world-language `lingua` tutors) and `resolveDefaultNarrationProvider` routes
  synthesis to `OwnedTtsNarrationProvider`; without owned TTS it falls back to
  English-only local `libflite` (`RENDER_LANGUAGES = ["en"]`). In-flight
  renders that exceed `EXPLAINER_RENDER_JOB_TIMEOUT_MS` (default 300 000 ms) or
  dead-letter after `EXPLAINER_RENDER_MAX_ATTEMPTS` clear `render.pending` to
  `false` and return `fallbackReason: "render_timeout" | "render_dead_lettered"`
  with `playbackMode: "storyboard_client_tts"` on both quick and expanded
  descriptors so `"pending"` never lasts forever. Staging Helm values
  (`values-staging-learning-svc.yaml` and
  `values-staging-explainer-render-worker.yaml`) configure owned TTS + timeouts
  without altering any production flag values.

## Deliberately deferred (recorded, not silently dropped)

- HLS packaging and a CDN in front of the private media route; production
  rollout flag enablement (staging Helm values are wired in
  `values-staging-explainer-render-worker.yaml`).
- ai-svc `LESSON_EXPLAINER_STORYBOARD` generative narration (must consume
  the same whitelisted input and pass the same gates + a sealed scorecard).
- Generative clips (`optional_generated_clip` is contract-reserved,
  nonessential by schema, default off).
- Visual uniqueness for `session_unique` (arrives with generative
  composition; the strategy's retention isolation is live).
- Ops asset-detail view with retire/regenerate actions (retirement is live
  via the `status='retired'` review lever on the asset row; a step-up-auth
  console action needs the platform-admin write path + receipts).
- Maestro flows beyond `lesson-explainer-preview` (offline-cache, tablet
  two-column, reduced-motion device runs) and device-lab visual capture.
