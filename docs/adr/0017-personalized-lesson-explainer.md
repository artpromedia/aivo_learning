# ADR 0017 — Personalized Lesson Explainer (storyboard-first pre-lesson preview)

Status: Accepted · 2026-08-08
Design authority: `design_handoff_lesson_explainer/` (Explainer Spec v1, §1–§30).

## Context

A prepared lesson drops the learner from `PrepareLessonResponse: ready`
straight into the text-first welcome step. The learners AIVO serves best
(visuals-first, emerging readers, chunked processors) get the least value
from that wall of text precisely when orientation matters most. The
approved design adds an optional, always-skippable ~90-second tutor-voiced
preview between "lesson ready" and the first step — personalized to access
needs (pace, modality, density, captions), never to the curriculum target.

Hard product invariants (design §1, §4, §14; restated as the QA contract in
§30): the explainer is not a Step and never touches `LessonShellState`,
mastery, stars, hints or confidence; "Start lesson" is enabled in every
state; generation failure never blocks the lesson; no learner PII or raw
brain state may reach any media provider; no clinical/IEP vocabulary may
reach learner-facing content; audio never starts without a learner action;
the client never claims success the server has not confirmed.

## Decision 1 — Storyboard-first, video-second

The production baseline is a **server-composed, client-rendered timed
storyboard** (`ExplainerScript`: typed scenes + narration cues + caption
cues), narrated by the platform TTS path (`apps/mobile/src/speak.ts`
natively, the web speech path on web), with captions and a transcript
derived from the same cues. A server-rendered MP4 pipeline
(narration audio → deterministic scene renderer → FFmpeg encode → private
object storage → authenticated range delivery) is a **later, additive
rendition on the same descriptor** — the descriptor already carries a
`media[]` rendition list and the full pipeline status vocabulary
(`queued … rendering … quality_check … ready`), so video arrives without a
contract change.

Why not a single synchronous 90-second text-to-video request:

- it serializes a multi-stage pipeline behind one vendor call, making one
  provider a single point of failure for a feature that must never block
  learning;
- it cannot honor render parameters (reduced motion, caption size, RTL,
  locale, high contrast) without a full re-render per variant, multiplying
  cost by the personalization matrix;
- generated pixels cannot be trusted to render equations, fractions,
  number lines or written words — the exact content this feature exists to
  preview — while typed scene specs render them deterministically;
- a 90-second hold on the prepare path would violate the latency invariant
  (the lesson is startable at every moment);
- storyboard payloads are KBs, not MBs — offline pre-cache and low-bandwidth
  fallbacks become trivial instead of a media-CDN project.

Deterministic scene components (fraction bars, number line, sentence,
diagram, code trace, …) are the only carriers of essential instructional
content. Optional generative clips (`optional_generated_clip` scene kind)
are contract-reserved but **not implemented**: nonessential by schema
(scenes must state they drop silently), behind a separate flag that
defaults off, and gated on a sealed model scorecard before any provider
adapter may ship.

## Decision 2 — Composition is deterministic, in-process, from the validated lesson only

`composeExplainerScript(lesson, profile, tutor)` compiles every scene from
already-validated `Lesson` fields — `title`, `objective`, `already`,
`byEnd`, teach-step chunks/visuals, the guided step's choices as the worked
example, `hints[0]` as the misconception seed, `nextUp` — plus the
learner-safe explainer profile. **No new facts may enter at composition
time** (design §6 "Data provenance"), so v1 requires no model call at all:
the storyboard inherits the lesson script's provenance, quality gates and
scorecard seal. This is the strongest possible PII boundary — no provider
request exists, so no provider request can leak.

An ai-svc `LESSON_EXPLAINER_STORYBOARD` content type remains the flagged
enhancement path for richer narration; it must consume exactly the same
whitelisted input the deterministic composer consumes, emit strict JSON
validated by the same schema, and pass the same gates (forbidden
vocabulary, adText coverage, duration, objective fidelity) before serving.

## Decision 3 — Ownership

- **Shared contract** — new platform-neutral package `@aivo/lesson-media`
  (`packages/lesson-media`): schema version `lesson-explainer/1`, status +
  playback vocabularies, `ExplainerScript`/scene Zod schemas (strict,
  unknown keys rejected), the safe-profile derivation, profile fingerprint
  + cache key, caption/VTT timing utilities, the learner-copy leak audit
  and the fallback ladder. Depends only on `zod` and `@aivo/lesson-shell`
  types; no React, no React Native, no Node-only code, no provider SDK.
- **Service** — `learning-svc` owns serving: it already owns prepare, the
  immutable lesson snapshot, session state and the shell event ledger, and
  the v1 composer is a pure function of data learning-svc already holds.
  A dedicated `lesson-media-svc` becomes worthwhile only when the encoded
  video pipeline (FFmpeg workers, object storage, provider adapters) lands;
  this ADR reserves that boundary and forbids placing rendering workloads
  in `apps/web`, `apps/mobile`, `brain-svc` or any request thread.
- **Clients** — web and mobile share the extended `useLessonSession`
  machine (mobile aliases `@/*` to `apps/web/src/*`, so there is exactly
  one client state machine by construction) and render platform players
  from the same descriptor. The client never invents pedagogy, never
  mutates the descriptor, and never marks completion the server has not
  accepted.

## Decision 4 — Insertion point and machine isolation

The explainer renders inside the ready-stage welcome step
(`WelcomeCard` slot on web, mobile `WelcomeCard` equivalent), between the
welcome content and the Start-lesson actions — exactly the design §4
order. It is keyed off the new optional `PrepareLessonResponse.explainer`
descriptor. The durable step machine (`machine.ts`), scoring ladder,
reteach and summary code paths are untouched — the explainer lives outside
`LessonShellState`, so `stepIndex`, `outcomes`, `stars`, `masteryEst`,
hints and confidence are unaffected **structurally**, not by convention.
On a resumed session (`stepIndex > 0`) the offer is not re-shown.

## Decision 5 — Safe profile and cache identity

`deriveExplainerProfile(renderProfile, pacing, locale, tutorSlug, …)`
accepts only allowlisted, normalized fields (the design §5 table:
`readAloudAuto, chunking, reducedChoices, largeText, visualsFirst,
simplifiedCopy, confidenceGoal, extraWaitTime, pacing, reducedMotion,
highContrast, captionsPreferred, audioDescriptionPreferred, aacMode,
locale, tutorSlug, interestTheme?`). It never carries learner identity,
diagnoses, IEP text, functioning levels, raw accommodations, mastery or
assessment data — enforced by a strict schema that rejects unknown keys
plus a leak-audit test over every learner-visible string.

Owner decision VD3 allows a separate `OverviewLevelInput` for both composers.
It carries the delivery level and optional reading demand of the generation
cell that produced the lesson actually served. Lesson Shell uses the served
script record. Learning Studio pins the generation winner's input, including
reserve generations. Authored content and older Studio rows without a
generation level use the standard narration pace. The composers use simpler
copy where available and the early-reader narration pace when the reading
demand is K–2, falling back to the delivery band when reading demand is absent.

Profiles collapse into **personalization classes** P0 neutral · P1 pacing ·
P2 modality · P3 access (design §5) for review sampling and caching. The
cache key is
`sha256(lessonContentHash · profileFingerprint · locale · tutorSlug ·
storyboardVersion · overviewLevel)`. The fingerprint includes the served
cell's level when available, alongside safe render flags, pacing, tutor and
composer version. Neither identity includes learner, mastery, functioning
level, diagnosis, IEP, school or contact information. Learners at the same
lesson cell with the same presentation profile share one overview asset.
`session_unique` generation (per-session visual seed) is contract-reserved,
pilot-only, flag-gated and not the default; it is not implemented in v1.

## Decision 6 — Persistence and events

Three additions, mirroring the shell's own patterns
(`packages/db/src/schema/lesson-shell.ts`):

- `lesson_explainer_assets` — one row per composed storyboard cell
  (cache_key unique; storyboard JSONB; status active/retired; version pins;
  duration; quality-gate result). Rows are cross-learner shareable and
  contain no learner identity. `retired` never serves again.
- `lesson_session_explainers` — one row per lesson session (unique),
  binding the session to an asset with the cross-device playback state
  (`not_started | in_progress | completed | skipped`), progress,
  `fallback_used`, and an optimistic-concurrency version.
- `lesson_explainer_events` — append-only engagement ledger, idempotent on
  `(lesson_session_id, client_event_id)` (partial unique index), strict
  payload allowlist, position buckets — **never learning evidence**.

Migration `0196_lesson_explainers` ships with a reviewed `.down.sql`
(apply → rollback → reapply proven by the repo's reversibility tooling).

## Decision 7 — Flags, modes and policy

- Enterprise flag `personalizedLessonExplainers`
  (`AIVO_FEATURE_LESSON_EXPLAINERS`), default **off** everywhere.
- Kill switch `AIVO_KILL_LESSON_EXPLAINERS` — wins over everything.
- Mode env `AIVO_LESSON_EXPLAINER_MODE = off | storyboard_only |
  deterministic_video | deterministic_plus_generated_clips`; production
  default `off`. `deterministic_video` is implemented (Decision 12);
  `deterministic_plus_generated_clips` renders the same deterministic
  video and never claims a generated clip (none is implemented).
- Flag off / kill switch on ⇒ the descriptor is **absent** and the ready
  stage renders byte-identical to today. No dead states, no learner-visible
  flags.
- Tenant policy may later narrow (auto-offer, prefetch, quality ceiling,
  locales); it may never disable captions/transcript, remove skip, override
  reduced motion, force autoplay audio, or couple completion to mastery —
  these are contract-level invariants, not policy knobs.

## Decision 8 — Fallback ladder, offline, waiting

Typed, truthful ladder (design §15/§18): storyboard playback → audio-only
(TTS + poster) → transcript reader → key ideas → start lesson immediately.
Every fallback is evented (`explainer_fallback_used` with kind + cause).
Offline: the storyboard travels inside the prepare payload (KBs), so a
cached lesson carries its explainer; without it the reader fallback serves
and the lesson always starts. Visible waiting is capped (design §14: 12 s)
and only honest stage language is shown — never a fabricated percentage.
Failure copy is exactly the approved: "Your preview isn't ready, but your
lesson is."

## Decision 9 — Duration policy

The short preview targets 90 s. Composed timelines clamp to 75–110 s by flex rules (design
§6): pacing multiplies scene durations, chunking splits the concept scene,
scenes 4–5 (concept + worked example) never drop. The composer validates
the final duration and fails closed (descriptor absent) rather than
serving an out-of-policy asset.

VD1 adds the 180–300 s overview as the first offer when it is ready and
fits the learner's presentation needs. The preview remains available and
becomes the first offer when the overview is unavailable or the learner's
pacing support or presentation preference calls for the shorter option.
VD6 uses explainer engagement only for that offer order and playback pace.

## Decision 10 — Cross-device resume

The server state in `lesson_session_explainers` is authoritative:
completed/skipped never re-blocks a resumed lesson on any device; "Watch
again" stays reachable; a changed lesson content hash requires a new
assignment; a retired asset returns `unavailable` and never plays.
Playhead position is a device-local preference (resume-within-asset),
not server state — mirrors the design §28 state-ownership split.

## Decision 11 — Usage metering

Explainer playback does **not** deduct from weekly interactive tutoring
minutes in v1 (it is optional orientation, not tutoring), and it emits no
usage-ledger writes. Revisiting requires an approved billing policy change.

## Decision 12 — Expanded explanations and the encoded-video pipeline (Oct 2026 addendum)

Status: Accepted · 2026-10-22 (Profile Visibility & Recap pack, Prompt 1 §7–§9).

- **Expanded explanation** (`lesson-explainer-expanded/1`): an optional
  180–300 s sectioned preview or recap, or a 45–300 s targeted reteach,
  composed from the validated lesson plus a digest-bound authored extension
  or a verified generated extension under VD2. The composer reports
  `not_applicable` when the approved material cannot fill the duration.
- **Exposure**: every keyed item an explanation narrates enters the
  session's durable exposure ledger before the script leaves the server;
  playback events stay engagement only.
- **One render pipeline** for every tutor: durable, leased, idempotent jobs
  (`lesson_explainer_render_jobs`) for SHARED assets only, rendered by an
  isolated worker image (`docker/Dockerfile.explainer-render-worker`) with
  FFmpeg + libflite + librsvg; QC (duration, caption-to-audio sync, layout
  overflow, contrast, fidelity, language, learner safety) gates every
  rendition; storage is private (local disk or S3) behind an authenticated,
  relationship-checked range route. Late results never attach to a retired
  asset; a retention sweep purges retired/expired bytes.
- **Language**: generated expanded overviews currently compose in English.
  An unsupported locale receives a typed reason. Local renderer voices use
  libflite for English and espeak-ng for other supported storyboard assets.
- Details: `docs/personalized-lesson-explainer.md` §"Encoded video and
  expanded explanations".

## Consequences

- v1 ships with zero new external dependencies, zero provider spend, and
  no new privacy surface; the whole §30 QA contract is testable in-repo.
- The encoded-video pipeline, private object storage, authenticated range
  delivery and per-tenant render caps landed behind the same descriptor and
  status vocabulary (Decision 12); generative-clip adapters and the
  platform-operations console remain deferred, recorded in
  `docs/personalized-lesson-explainer.md` so the contract does not drift.
- The explainer's copy set joins the learner-safe copy audit; its strings
  live in the standard i18n catalogs under `learner.lesson.explainer.*`.
