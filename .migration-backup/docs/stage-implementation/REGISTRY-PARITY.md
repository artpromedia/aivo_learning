# Registry parity audit — design handoff vs `packages/lesson-shell/src/registry.ts`

**Scope.** Field-by-field diff of the tutor identity used by the four design
files in `design_handoff_learner_stage/designs/` against the authoritative
shell registry. Per the ground rules (and ADR-001), **where they differ, the
registry wins**.

Audited sources:

| Design file | Identity table |
|---|---|
| `AivoLessonShell.dc.html` | `SHELLS()` — 14 tutors + homework desk |
| `AivoLearnerStage.dc.html` | Nova only (hero Stage prototype) |
| `AivoStageAllTutors.dc.html` | `DATA()` — 14 tutors × 31 topics |
| `AivoStageCurriculum.dc.html` | flagship/spec entries (subset of tutors) |

## 1. Lesson Shell (`SHELLS()`) — **full parity, no drift**

Every field of every row in the Lesson Shell design matches the registry
verbatim: `slug`, `name`, emoji, `subject`, `color`, `tint`, `border`,
`promise`, room (`shell`), scoring mode, and meter label — for all 14 tutors
**and** the homework desk (`#0D9488` / `#F0FDFA` / `#99F6E4`, "We do the
thinking together. You do the learning.", meter "Homework power").

Notes on representation (not drift):

- The design encodes `scoringMode: "unscored_reflective"` as the short form
  `'unscored'` (Muse) and renders it as the badge "never graded". Semantics
  match `registry.ts`.
- The design's default meter label `'Mastery'` corresponds to the registry's
  *absent* `meterLabel` (default). Harmony "Feeling stronger" and homework
  "Homework power" match exactly.
- The design's homework chip → tutor map (`Math→nova … Other→compass`)
  agrees with `HOMEWORK_SUBJECT_TO_TUTOR` for every chip it shows.

## 2. Stage files — **color drift confirmed** (marketing palette)

`AivoStageAllTutors.dc.html` and `AivoStageCurriculum.dc.html` predate the
audit and carry the marketing-guide palette for eight tutors. Confirmed
field-by-field:

| Tutor | Stage files use | Registry (authoritative) |
|---|---|---|
| chrono | `#EA580C` (orange) | `#6366F1` (indigo) |
| pixel | `#6366F1` (indigo) | `#06B6D4` (cyan) |
| harmony | `#A855F7` (orchid) | `#8B5CF6` (violet) |
| atlas | `#0D9488` (deep teal) | `#14B8A6` (teal) |
| vigor | `#84CC16` (lime) | `#22C55E` (green) |
| forge | `#64748B` (slate) | `#EF4444` (red) |
| compass | `#B45309` (deep amber) | `#F97316` (orange) |
| muse | `#F43F5E` (rose) | `#A855F7` (orchid) |

In parity in the Stage files: nova `#7C3AED`, sage `#10B981`, spark
`#F59E0B`, echo `#EC4899`, cadence `#D946EF`, lingua `#0EA5E9`.

**Resolution (ADR-001):** registry tokens are tutor identity everywhere
(chips, meters, coach accents, focus rings, room tinting). The Stage files'
palette survives only as *world/theme art* — e.g. the AllTutors world
gradients (`w:[…]`, `ground:` values) are theme-pack data, not tutor
identity, and are carried into theme packs unchanged.

## 3. Cross-checks against other sources of truth

- `packages/brand/src/tutors.ts` (`TUTORS[*].color`) matches the registry for
  all 14 tutors — no action.
- The handoff's `_ds/**/colors_and_type.css` `--tutor-*` variables match the
  registry for all 14 tutors — no action.
- `AivoLearnerStage.dc.html` is Nova-only and uses `#7C3AED` — in parity; its
  theme accents (`dot`, `accent`, ink colors) are theme-pack data per ADR-001.

## 4. Where the repo disagreed with the handoff

None beyond the color drift above. Promises, rooms, scoring modes, meter
labels, emojis, subjects, tints, and borders are in full parity between the
Lesson Shell design and `registry.ts`.
