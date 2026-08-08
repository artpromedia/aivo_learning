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

## Adult visibility

v1 exposes no new adult surfaces. The engagement ledger and
`lesson_session_explainers` are the data source for the SessionSummary
rollup fields (`explainerOffered/Outcome/Supports`) when that surface
lands; nothing links watching to mastery, and skip is never framed as
noncompliance (design §23).

## Usage metering

Explainer playback does NOT deduct from weekly interactive tutoring
minutes and emits no usage-ledger writes (ADR 0017 Decision 11).

## Observability

learning-svc Prometheus series (privacy-safe labels only — closed unions +
tutor catalogue, never learner/session/tenant identity):

- `lesson_explainer_serves_total{outcome,tutor,cache}`
- `lesson_explainer_compose_failures_total{reason}`
- `lesson_explainer_playback_total{event,surface}`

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

## Deliberately deferred (recorded, not silently dropped)

- Encoded MP4/HLS renditions, private object storage, authenticated range
  delivery, `lesson-media-svc` (attach behind the same descriptor;
  requirements in ADR 0017).
- ai-svc `LESSON_EXPLAINER_STORYBOARD` generative narration (must consume
  the same whitelisted input and pass the same gates + a sealed scorecard).
- Generative clips (`optional_generated_clip` is contract-reserved,
  nonessential by schema, default off).
- `session_unique` strategy (pilot-only, flag-gated).
- Platform-admin Generation Health section, tenant policy knobs, adult
  history rollup fields, audio-description variant beyond the described
  narration source data, fullscreen + volume tier-2 controls, Maestro
  E2E flows, per-tenant budget caps (no per-serve cost exists in the
  deterministic baseline).
- The web in-process (self-contained PGlite) lesson runtime does not serve
  explainers; the feature requires learning-svc.
