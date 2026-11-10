# VIGOR teaching-first domain: implementation and delivery status

## Overview

VIGOR supplies deterministic, schema-validated physical-education and health
teaching segments, not physical-performance assessments. All **227 catalogue
skills** have a crosswalk row and generate a valid segment. All eight model
kinds have web and React Native studios. This is package/renderer coverage,
not proof of lesson delivery, curriculum qualification, or production readiness.

Sources of truth:

- `packages/lesson-shell/src/teaching/domains/vigor-topic-map.ts`: canonical
  skills, exact universe references, families, kinds and topic-specific specs.
- `vigor-schema.ts` and the kind engines in that directory: derived facts,
  engine-checked answers/claims, distinct distractor feedback, graded hints,
  accessibility, safety and evidence contracts.
- `apps/web/src/components/learner/lesson-shell/teaching/domains/vigor/`
  and `apps/mobile/src/components/teaching/domains/vigor/`: studios and
  app-local structural types. Production renderers do not import package engines.

## Kinds and families

| Kind | Mapped rows | Families |
|---|---:|---|
| `movement_pathway` | 10 | `pe_locomotor_body_awareness`, `pe_movement_concepts` |
| `rhythm_sequence` | 5 | `pe_dance_rhythm` |
| `object_trajectory` | 39 | `pe_object_control`, `pe_individual_dual_activities` |
| `tactics_board` | 21 | `pe_team_games` |
| `balance_base` | 6 | `pe_stability_balance` |
| `effort_planner` | 40 | `pe_fitness_practice`, `health_body_exercise` |
| `label_compare` | 3 | `health_nutrition_food` |
| `decision_scene` | 103 | `pe_outdoor_lifetime`, `health_hygiene_prevention`, `health_safety_help`, `health_relationships_wellbeing`, `health_community_media`, remaining `health_nutrition_food`; `health_growth_boundaries` is declared with no rows |

### Family-by-family status

Counts below are calculated from `VIGOR_TOPIC_MAP`, not inferred from family
names. “Tested” means strict package coverage validates every mapped row and
web/native component tests exercise its studio kind. It does **not** mean that
each row has a UI test, a server-delivered lesson, or qualified content review.
Native component tests currently require a test-discovery override; see below.

| Family | Rows mapped | Studio kind(s) | Web / native implemented | Tested |
|---|---:|---|---|---|
| `pe_locomotor_body_awareness` | 4 | movement_pathway | Yes / yes | 4/4 rows; kind flow |
| `pe_movement_concepts` | 6 | movement_pathway | Yes / yes | 6/6 rows; kind flow |
| `pe_dance_rhythm` | 5 | rhythm_sequence | Yes / yes | 5/5 rows; kind flow |
| `pe_object_control` | 19 | object_trajectory | Yes / yes | 19/19 rows; kind flow |
| `pe_individual_dual_activities` | 20 | object_trajectory | Yes / yes | 20/20 rows; kind flow |
| `pe_team_games` | 21 | tactics_board | Yes / yes | 21/21 rows; kind flow |
| `pe_stability_balance` | 6 | balance_base | Yes / yes | 6/6 rows; kind flow |
| `pe_fitness_practice` | 27 | effort_planner | Yes / yes | 27/27 rows; kind flow |
| `health_body_exercise` | 13 | effort_planner | Yes / yes | 13/13 rows; kind flow |
| `health_nutrition_food` | 21 | label_compare (3), decision_scene (18) | Yes / yes | 21/21 rows; both kind flows |
| `pe_outdoor_lifetime` | 8 | decision_scene | Yes / yes | 8/8 rows; kind flow |
| `health_hygiene_prevention` | 3 | decision_scene | Yes / yes | 3/3 rows; kind flow |
| `health_safety_help` | 26 | decision_scene | Yes / yes | 26/26 rows; kind flow |
| `health_relationships_wellbeing` | 41 | decision_scene | Yes / yes | 41/41 rows; kind flow |
| `health_growth_boundaries` | 0 | decision_scene capability only | Renderer available / available | No catalogue rows to test |
| `health_community_media` | 7 | decision_scene | Yes / yes | 7/7 rows; kind flow |
| **Total** | **227** | **8 kinds** | **Both platforms** | **227/227 schema-valid rows** |

`health_growth_boundaries` is declared, not fabricated: no catalogue objective
was invented to populate it.

## Crosswalk and universe gaps

- 227 unique canonical `aivo.physical-education.*` skills.
- 199 skills have at least one exact catalogue `universeRefs` value, preserved
  as `universeIds` in the crosswalk.
- **28 skills have no universeRefs: universe unresolved**, not missing models.
- **9 unbound universe entries** have no referring catalogue row. They are
  preserved explicitly in `VIGOR_UNBOUND_UNIVERSE_ENTRIES`, not silently
  attached to a different skill:

1. `u.physical-education.aivo.motor-skills.prek.hold-steady-balance`
2. `u.physical-education.aivo.motor-skills.prek.roll-ball-target`
3. `u.physical-education.aivo.motor-skills.prek.travel-open-space`
4. `u.physical-education.aivo.movement-concepts.prek.fast-slow-cues`
5. `u.physical-education.aivo.movement-concepts.prek.stay-personal-space`
6. `u.physical-education.aivo.personal-social-responsibility.prek.stop-look-adult`
7. `u.physical-education.aivo.personal-social-responsibility.prek.take-turn-equipment`
8. `u.physical-education.aivo.safety.prek.stay-inside-boundaries`
9. `u.physical-education.aivo.safety.prek.wait-go-signal`

## Learner journey and delivery boundary

Where a server lesson exists for the objective and attaches a VIGOR segment,
the journey is model → guided → misconception → reteach → fresh → apply →
done. Learners control back/next/replay, can show all steps statically, or skip
to their turn. Captions and key-beat reasons remain readable. Safety/access
alternatives and the stop note remain visible across stages.

**End-to-end server lesson delivery is not established for any VIGOR crosswalk
row by this frontend work.** This does not mean the repository contains no PE
content. A repository search for `aivo.physical-education.` in
`packages/content-pack/src`, `packages/lesson-shell/src`, `services` and
`apps/web/src/app/api` found:

- Registered content-pack seeds in
  `packages/content-pack/src/seeds/pe-health-3-5-fall-2026.ts`,
  `pe-health-6-8-fall-2026.ts` and `pe-health-9-12-fall-2026.ts`.
  Their canonical references overlap **12** crosswalk skills: one in grades
  3–5, seven in grades 6–8 and four in grades 9–12. The seeds are imported and
  registered in `packages/content-pack/src/seeds/index.ts`.
- The 3–5 canonical reference is
  `aivo.physical-education.3.move-into-open-space`. The 6–8 references are
  `6.describe-week-fitt`, `6.log-sixty-minutes`, `7.design-lead-warmup`,
  `8.monitor-with-rpe`, `6.spot-heat-illness`, `7.adjust-fitt-element`
  and `8.create-fitness-plan`; the 9–12 references are
  `9.assess-activity-risks`, `10.run-inclusive-session`,
  `11.evaluate-fitness-claims` and `12.counter-activity-barriers`
  (all with the `aivo.physical-education.` prefix).
- K and K–2 PE/health seeds also exist, using older `shape.*` identifiers.
  `packages/lesson-shell/src/templates/vigor.ts` contains registered
  `vigor.move-and-freeze.v1` and `vigor.march-at-your-pace.v1` lessons,
  bound to legacy `shape.*` / `prek.pe-health.*` references rather than
  these canonical catalogue IDs.
- `services/integration-svc/src/lti/activity-catalog.data.ts` contains PE
  catalogue entries, and curriculum-service graph data contains skill IDs.
  Catalogue/graph metadata is not proof of an executable server lesson.

These findings disprove a blanket “no PE lessons or packs exist” claim. They
do not establish the remaining chain: an objective being selected, an eligible
server lesson being prepared, the matching VIGOR segment being attached, and
that segment reaching the learner on both platforms. No live server, database,
or full learner-run verification was performed here. Registered packs can
also have different performance/rubric contracts; their presence does not
qualify them against this teaching-only layer's constraints.

Attachment is tutor-gated, preserves existing teaching, skips steps carrying
`teachingModel`, and fails closed when it cannot resolve/generate an eligible
segment. The fractions-only `teaching-program/v1` and `worked-model/v1`
server contracts were not extended for VIGOR.

## Domain caveats and evidence

- Physical practice is optional. Offer adapted, seated, wheeled, describe and
  watch/non-physical routes without requiring a learner to disclose a condition.
- No timed exertion, tempo requirement, personal pulse measurement or exercise
  target is requested. Minutes/pulse figures belong to fictional reference
  cards or paper plans, not instructions to perform.
- Safety cues require appropriate adult supervision/help for roads, water,
  heights and emergencies; first aid is help-seeking awareness, not
  certification. Stop and tell an adult for dizziness/chest pain or discomfort.
- Trajectories, tactics, stability and body/effort models are simplified
  conceptual models, **not real-world safety guarantees**, medical advice,
  diagnoses or proof of practical technique.
- Teaching records no score/mastery/points/XP. Guided choice correctness is
  instructional feedback/telemetry, not independent achievement.
- Knowledge about a diagram, plan or safer decision is separate from physical
  performance. **Performance is never recorded by these studios.**
- The shared `TEACHING_EVIDENCE_KINDS` vocabulary is
  `instructional_exposure`, `participation`, `guided_practice`,
  `supported`, `independent`. Model views are exposure; apply/reflection
  choices are participation; guided work and help are not independent evidence.
  Independent evidence requires a later first-try, unhinted, unexposed
  independent check under the server's evidence rules, not this studio.
- Apply selections are component-local only, with no server save, answer
  telemetry or artifact persistence. Cursor metadata is separate from answers.

## Personalization and accessibility

The **plain route is always available**. Current generators author plain
models; the studios can display an authored noun-map theme when supplied and
switch back to plain. This is not evidence of a complete themed VIGOR library,
adaptive starting-picture selection, or cross-device theme persistence.

Scenes are static with no autoplay. Web honors `prefers-reduced-motion`;
native reads `AccessibilityInfo.isReduceMotionEnabled`, listens for changes,
and offers a toggle. Controls have accessible labels/states and at least 44pt
native tap targets. Grid/diagram widths are capped at 360; other content wraps.
Native accepts initial stage/beat cursors, emits changes, and keeps
segment-scoped in-process cursor memory; web has a local session cursor.
Neither behavior alone proves durable server resume.

UI chrome is translated in all ten web/native locales. Package-generated
instructional content remains English; this is not multilingual curriculum
qualification. **Visual verification in a real browser/device at 390px has
not yet been done**, including real screen-reader, large-font and RTL layout
checks.

## Reproduction: dump, copy lint and tests

From the repository root (load Node 24 using nvm where required):

```sh
cd packages/lesson-shell
pnpm build
pnpm exec vitest run tests/domains/vigor-dump.test.ts
pnpm exec vitest run tests/domains/vigor-copy-lint.test.ts
pnpm exec vitest run tests/domains/vigor tests/entry-points.test.ts
```

The dump test calls `dumpVigorScripts()` and writes `~/vigor-scripts.txt`:
all 227 complete scripts, with no PENDING markers. Copy lint checks plain,
bounded learner copy, absence of internal identifiers/engine jargon, answer
leaks and health disclosure prompts. Model/engine tests also check
misconception-specific distinct feedback and distinct Yes/No responses.

From `apps/web`:

```sh
pnpm exec vitest run src/components/learner/lesson-shell/teaching
pnpm exec tsc --noEmit
```

From `apps/mobile`, typecheck/copy audit:

```sh
pnpm exec tsc --noEmit
pnpm audit:copy
```

### Native default-discovery blocker

The VIGOR test is already at
`domains/vigor/__tests__/VigorStudioNative.test.tsx`, matching Muse's
in-folder convention. **Neither location is discovered by the stock
`apps/mobile/jest.config.cjs`.** Its `testMatch` only covers
`src/__tests__/components`, `src/__tests__/screens` and
`src/__tests__/App-shell.test.tsx`.

The shared-config owner must add this exact entry to the existing
`testMatch` array (not replace the other entries):

```js
"<rootDir>/src/components/teaching/**/__tests__/**/*.test.tsx",
```

That shared file was **not edited**, and no test was moved. With the current
stock configuration, both commands below exit 1 with “No tests found”:

```sh
pnpm exec jest --config jest.config.cjs --runInBand --testPathPattern=src/components/teaching/domains/vigor
pnpm exec jest --config jest.config.cjs --runInBand --testPathPattern=src/components/teaching
```

The earlier explicit-discovery runs passed 25 VIGOR tests and 101 teaching
tests across seven suites. To reproduce those without changing shared config,
add `--testMatch '**/src/components/teaching/**/*.test.tsx'` to each command.
These override passes must not be presented as stock-config coverage.

From the repository root, `pnpm i18n:audit` must report zero findings.
Revert generated `docs/i18n/platform-i18n-matrix.json` and
`runtime-fallback-report.json` changes before committing, and run
`git diff --check`.

## Open scope, backend dependencies and owners

All VIGOR teaching scenarios are **AI-drafted and unreviewed**. Passing
schemas, copy lint and automated tests is not qualified curriculum approval.
Health, safety and relationships content especially requires qualified review.

| Blocker / dependency | Owner | Required work / current boundary |
|---|---|---|
| Stock native test discovery | Mobile shared Jest-config owner; lead to assign | Add the testMatch line above, then confirm both stock-config runs. |
| Qualified scenario review and reviewer queues | Claude backend for queues; curriculum/PE/health-safety reviewers to be assigned for approval | Versioned review workflow, decisions and publication gates; no VIGOR scenario has qualified approval established here. |
| Objective-to-server-lesson delivery | Claude backend, with curriculum/content owner | Verify canonical bindings, eligible learn/teach steps and both-platform prepare/attach delivery per objective; pack references alone do not close this gap. |
| Server teaching cursor persistence | Claude backend | Integrate/verify VIGOR stage/beat updates, segment identity, stale/invalid cursor handling and durable cross-device resume. Existing generic teaching-runtime support is not VIGOR end-to-end proof. |
| Teaching-event evidence ingest | Claude backend | Ingest unscored teaching events using TEACHING_EVIDENCE_KINDS and preserve exposure/help history; do not turn studio correctness or physical participation into independent/mastery evidence. |
| Apply/reflection artifact storage | Claude backend, with privacy/product owner | Define consent, retention, audience and schema before adding storage. Today VIGOR sends/saves no artifact and solicits no private disclosure. |
| Picture variants beyond Nova's four IDs | Claude backend plus VIGOR content/frontend owner | TEACHING_VARIANT_IDS currently allows only plain, train_cargo, orange, apple. Agree a versioned vocabulary and authored variants before server persistence; current noun-map support does not extend it. |
| Web in-process prepare parity | Claude backend | Provide starting picture and resumeOutcome parity with learning-svc; the runtime-v1 documentation records this prepare gap. Do not infer prepare parity from event-route parity. |
| Invalidating stale evidence when content changes | Claude backend | Bind evidence/resume to content identity/version and invalidate inappropriate reuse after scenario/answer changes while preserving audit history. Not implemented or certified by this frontend work. |
| 28 universe-unresolved skills / 9 unbound entries | Curriculum/skill-graph owner; lead to assign | Resolve canonical relationships with review; do not fabricate bindings or catalogue rows. |
| Real browser/device verification at 390px | VIGOR frontend/QA owner | Check all kinds, large text, keyboard/screen reader, RTL, reduced motion and full journeys on actual surfaces. Still open. |

Further open scope includes full per-objective delivery tests, multilingual
instructional content, broader real-world curriculum qualification and any
future practical assessment design. The latter must remain separate from
this unscored teaching layer.

### Shared-file note

The optional line
`export * from "./teaching/domains/vigor-client.js";` in
`packages/lesson-shell/src/client.ts` was **NOT needed** and was not added.
Both apps use local structural model types and existing client exports.
