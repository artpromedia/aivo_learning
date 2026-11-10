# CADENCE: teaching-first music

## Coverage, not a delivery claim

The canonical music crosswalk has **249 mapped rows, 0 unresolved rows and 0 pending
engine kinds**. All 249 rows generate validated studio segments. Their catalogue
labels and exact universe references are checked against the generated catalogue
and music universe; family assignment reflects the musical objective, not merely
its catalogue subdomain.

| Family | Mapped rows | Kind | Studio implemented | Tested |
| --- | ---: | --- | --- | --- |
| music_beat_pulse | 13 | pulse_grid | Web + native | Engine rows + web/native guided |
| music_rhythm_metre | 29 | rhythm_grid | Web + native | Engine rows + web/native guided |
| music_pitch_melody | 31 | pitch_contour | Web + native | Engine rows + web/native guided |
| music_harmony_texture | 23 | chord_stack | Web + native | Engine rows + web/native guided |
| music_form_structure | 12 | form_map | Web + native | Engine rows + web/native guided |
| music_notation_literacy | 17 | staff_reader | Web + native | Engine rows + web/native guided |
| music_timbre_expression | 35 | expression_compare | Web + native | Engine rows + web/native guided |
| music_aural_listening | 14 | listening_map | Web + native | Engine rows + web/native guided |
| music_vocal_practice | 2 | vocal_phrase | Web + native | Engine rows + web/native guided |
| music_instrumental_practice | 2 | practice_loop | Web + native | Engine rows + web/native guided |
| music_ensemble_collaboration | 15 | ensemble_parts | Web + native | Engine rows + web/native guided |
| music_create_improvise | 25 | motif_workshop | Web + native | Engine rows + web/native guided |
| music_technology_production | 6 | track_mixer | Web + native | Engine rows + web/native guided |
| music_context_culture | 9 | context_listening | Web + native | Engine rows + web/native guided |
| music_perform_reflect | 16 | rehearsal_log | Web + native | Engine rows + web/native guided |
| **Total** | **249** | **15 kinds** | **Web + native** | **All mapped engine rows** |

“Tested” means engine/schema/shared-segment coverage for every mapped row and
render-plus-guided coverage for each kind on both apps, not a separate device
journey for every row. The six final kinds also exercise every declared
focus/scenario across the four grade-band groups. Frontend implementation is not
evidence of curriculum delivery or learner mastery.

### Server lesson inspection

A row's learner journey is **delivered only when a server lesson exists for that
objective**. A crosswalk entry, generated segment, fixture or standalone studio
does not establish that.

The repository does contain CADENCE server-selectable lessons; saying “none
exist” would be incorrect. `services/learning-svc/src/routes/lesson-shell.ts`
calls `selectLesson`; `packages/lesson-shell/src/templates/index.ts` registers
four legacy CADENCE templates through `CADENCE_TEMPLATES`, `handoffFor` and
`allTutorsFor`:

| Registered template | Declared canonical graph bindings |
| --- | --- |
| cadence.copy-the-beat.v1 | ncas.music.k2.perform.echo; prek.music.keep-beat |
| cadence.eight-count-beat.v1 | ncas.music.depth.2.improvise-patterns |
| cadence.stage-handoff.v1 | ncas.music.k2.perform.echo; prek.music.keep-beat |
| cadence.all-tutors.v1 | ncas.music.k2.perform.steady_beat; prek.music.keep-beat |

These declarations cover **four distinct canonical rows**. The other **245 rows
have no directly bound registered server lesson** in this inspection. The
selector's `templateBindsSkill` recognizes declared graph IDs; `compose.ts`
attaches client teaching segments. None of these four templates is a
`teaching-program/v1` CADENCE program. Their existence is not an audit that each
legacy script fulfills its whole labelled objective (for example, echoing a
pattern is narrower than melodic improvisation), nor proof of deployment or
production serving. Full objective-level journey delivery remains to be authored,
reviewed and verified; this work makes no “249 delivered” claim.

## Teaching and domain constraints

- Every kind uses deterministic derived facts, strict state/model schemas,
  visible modeling, guided practice, misconception feedback, specific reteaching,
  a fresh transfer task, creation options and reflection. No score, mastery,
  points or XP is assigned by the studio.
- Worked demos use a third state, distinct from guided and fresh. With three or
  more outcomes, all three answers differ. The approved binary-focus exception
  permits the demo answer to equal fresh, but never guided. Model captions never
  quote either practice answer label; per-focus outcome tests encode this.
- Audio is optional and user-triggered, never necessary to answer. Visible
  engine-derived data and readable text equivalents remain available without it.
  There is no microphone analysis or automatic singing assessment.
- Notation and glyph constants live in code, not locale strings. Apps render the
  validated model; they do not recompute musical answers. Chrome and state
  descriptions are translated in ten web and ten native catalogues.
- Oscillator playback is disabled for timbre/source/instrument identification:
  synthetic tones must not impersonate authentic instrument timbres. Unsupported
  pulse timing plans also stay visual rather than play inaccurate timing.
- Ensemble rows keep independent patterns, entrances, rests and written jobs.
  Loudness does not establish melody. Accessible descriptions expose inputs, not
  precomputed answers to the current task.
- Context examples are explicitly imagined teaching comparisons, not historical
  recordings or exhaustive descriptions of peoples or traditions. Specific
  features can support resemblance; a claimed influence needs a supplied source.
  An imagined source is labelled as such. Respectful source/content review is
  still required before production curriculum delivery.
- Track planning distinguishes editable MIDI note instructions from stored audio
  waveforms. Routing, timing, gains and a conservative coincident-peak estimate
  are plans, not measured audio. A `plan_only` state never claims a recording,
  transcription, mixdown or export actually happened.
- Practice isolates the bar with most attacks (earlier bar breaks a tie), then
  adds eight beats per minute only after three consecutive clean observations
  on the same bars at the same tempo, capped at the target. This is a stated
  planning heuristic, not a universal measure of difficulty or proficiency.
  The target-tempo percentage is a metronome ratio, not an accuracy score.
- Rehearsal observations compare one stated criterion at a located moment.
  Meeting every observation retains the plan; unmet timing criteria lead to a
  slower pass; other unmet criteria lead to isolation. Records are written
  teaching examples, not captured measurements or grades.
- Vocal phrases always offer a non-singing route: tap or plan silently.
  **Stop and rest if uncomfortable.** Planning pitches and the example comfort
  band never judge pitch accuracy or diagnose an individual voice. Recording and
  public performance are never required. “Private” and “teacher only” are draft
  intentions here, not proof that an artifact was saved or shared.

## Backend and shared ownership

| Owner | Dependency / remaining acceptance |
| --- | --- |
| Claude backend | Durable server teaching cursor: stage/beat restoration and reconciliation, beyond web-local and native cursor props. |
| Claude backend | Persist teaching evidence using the shared evidence kinds and outcome classification; do not turn supported practice into independent or scored evidence. |
| Claude backend | Artifact persistence, provenance and private/teacher-only authorization for creation and rehearsal drafts; no fabricated save, sharing or export success. |
| Claude backend | Learner evidence/artifact review queues: submission, teacher review status, authorization and resume-safe outcome reconciliation. |
| Claude backend | Review queues for teaching content, including musical correctness, cultural/context source review, accessibility and voice-care review before delivery. |
| Claude backend | Picture variants beyond Nova's four `TEACHING_VARIANT_IDS` (`plain`, `train_cargo`, `orange`, `apple`); coordinate server validation and authored CADENCE variants. |
| Claude backend | Web in-process prepare parity: return the starting picture and `resumeOutcome`, not only event-route parity. |
| Claude backend | Invalidate stale evidence and artifacts when teaching content/model versions change; reconcile resumable cursors against the new version. |
| Claude backend | Authored server lessons/programs and objective bindings for the uncovered canonical journeys, including proof of end-to-end serving and reviewer approval. |
| lead | Shared client-barrel request below; CADENCE-owned exports are already in place. |

Pending, non-blocking addition to `packages/lesson-shell/src/client.ts`:

```ts
export * from "./teaching/domains/cadence-client.js";
```

The protected shared barrel, telemetry, session hooks, runtime types and shared
registries were not edited. Until that export lands, apps use minimal local
view types and render validated state/derived data without runtime engine imports.
Their code works unchanged when the export is added.

## Checks, artifacts and remaining gaps

Package checks: `pnpm build`, then
`pnpm exec vitest run tests/domains/cadence tests/entry-points.test.ts tests/teaching-segment.test.ts`.
Web: teaching Vitest suite and `tsc --noEmit`.
Native: CADENCE Jest (explicit `--testMatch`), `tsc --noEmit` and `audit:copy`.
Repository: `pnpm i18n:audit` and `git diff --check`.

The full generated script dump is regenerated and self-audited at
`/home/ubuntu/cadence/cadence-dump.txt`, not committed. Checks cover answer
leakage, distinct concrete feedback, derived musical facts, deterministic
planning, no scoring, respectful comparisons, plan-only production language and
non-singing/voice-care routes. Web screenshots for all six final kinds are
`/home/ubuntu/cadence/web-{ensemble,context,track,rehearsal,practice,vocal}-guided-390.png`.

Known pre-existing web typecheck diagnostic (outside CADENCE):

```text
src/app/teacher/teaching-preview/page.tsx(25,14): error TS2551:
Property 'teacherTeachingPreview' does not exist on type 'EnterpriseFeatureFlags'.
Did you mean 'teacherWillTeachPreview'?
```

**Native is device-visually unverified.** Render/guided/cursor tests and typechecks
do not substitute for a real iOS/Android layout, screen-reader and interaction
review. Web verification uses isolated fixture-driven studios at 390px, not a
production server lesson session.

Open scope includes complete objective-level server journeys, reviewed authentic
media/context sources, real audio/video/MIDI import and rendering/export, recording
consent and storage, durable creations and review workflows, individualized voice
guidance, and native device visual verification. None is implied by 249 mapped
frontend rows.
