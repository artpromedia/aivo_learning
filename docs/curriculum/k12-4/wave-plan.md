# K12-4 lesson coverage wave plan

The target is 56 tutor × grade-group slices. The [coverage ledger](coverage-ledger.json) starts at 21 `covered`, zero `starter_only`, and 35 `missing`, based on the seeded default packs and tutor starters. A slice is `covered` when every declared grade in its group has a reviewed default pack. It is `starter_only` when all declared grades resolve some content and at least one relies on a starter. It is `missing` when a declared grade resolves neither source or the tutor declares no grade in that group. The ledger tracks seeded coverage. Live D02 availability can also reflect CMS packs and quarantines.

> **K12-5 amendment (2026-11-08).** `covered` now also requires that a slice declaring PRE_K has a pack labelled PRE_K. A kindergarten pack resolving for a PreK learner through band-group fallback is access, not PreK coverage, so such slices read `covered_except_prek` (ledger `schemaVersion: 2`, with `exactPackIds` per grade). At the time of the amendment the ledger read 44 `covered` (echo and nova carried PRE_K packs) and 12 `covered_except_prek`; the PreK program in [`../k12-5/README.md`](../k12-5/README.md) has since shipped a hand-authored and a protocol-derived PRE_K pack for every tutor, so all 56 slices read `covered` with their `exactPackIds` listed per grade, and the `covered_except_prek` status stays in the schema as the honest state for any future slice that loses its PRE_K pack.

The plan below covers all 35 missing slices. Startability measures tutor coverage. For a tutor that teaches two subjects, the pack list also shows how each subject will be taught in that slice.

The graph references below were checked against the `SEED_GRAPHS` registry and the seed objects on `main` at `c8364055`, after [PR #383](https://github.com/artpromedia/AIVO-LEARNING-ENTERPRISE-READY/pull/383). The check uses the graph's runtime `subject` and the `gradeBand` values of its skills. Every planned slice has a graph with skills in its band. If a later revision removes the graph or leaves a subject without an in-band objective, complete the graph work before authoring that subject's pack.

## Wave 1 · Grades 3–5

| Slice | Tutor | Pack ID and grade label | Pack subject | Skill graph references |
| --- | --- | --- | --- | --- |
| 1 | `nova` | `math-3-fall-2026` (3), `math-4-fall-2026` (4), `math-5-fall-2026` (5) | `math` | `ccss-math-1-8`, `k12w1-math-k-8` |

Keep all three packs in the Nova slice PR. Each pack teaches skills from its own grade. Verify that Grades 3, 4, and 5 each resolve the matching pack first and that the other packs in the group remain eligible. The separate staging role-identity repair is also required for seed-preflight.

## Wave 2 · Grades 3–5

Use grade label `3` for each pack.

| Slice | Tutor | Pack ID | Pack subject | Skill graph references |
| --- | --- | --- | --- | --- |
| 2 | `sage` | `ela-3-5-fall-2026` | `ela` | `ccss-ela-1-8`, `k12w1-reading-k-8` |
| 2 | `sage` | `writing-3-5-fall-2026` | `writing` | `ccss-writing-k-8`, `k12w1-writing-k-8` |
| 3 | `spark` | `science-3-5-fall-2026` | `science` | `ngss-science-3-8`, `k12w1-science-k-8` |
| 4 | `pixel` | `coding-3-5-fall-2026` | `coding` | `csta-coding-3-12`, `k12w2-coding-k-8` |

## Wave 3 · Grades 3–5

Use grade label `3` for each pack.

| Slice | Tutor | Pack ID | Pack subject | Skill graph references |
| --- | --- | --- | --- | --- |
| 5 | `harmony` | `sel-3-5-fall-2026` | `sel` | `casel-sel-3-12`, `k12w1-sel-k-8` |
| 6 | `atlas` | `geography-3-5-fall-2026` | `geography` | `ncge-geography-3-12` |
| 7 | `cadence` | `music-3-5-fall-2026` | `music` | `ncas-music-3-8` |
| 8 | `vigor` | `pe-health-3-5-fall-2026` | `pe_health` | `shape-pe-health-3-12`, `k12w2-physical-education-k-8` |
| 9 | `muse` | `creative-arts-3-5-fall-2026` | `creative_arts` | `ncas-creative-arts-3-12` |
| 10 | `lingua` | `world-languages-3-5-fall-2026` | `world_languages` | `k12w2-world-languages-k-8` |
| 11 | `compass` | `life-skills-3-5-fall-2026` | `life_skills` | `k12w2-life-k-8` |
| 11 | `compass` | `executive-function-3-5-fall-2026` | `executive_function` | `k12w2-executive-function-k-8` |

The legacy CSTA and SHAPE graphs have a grade-3 graph label and skills in Grades 4 and 5. Use the Wave 2 graphs for grade-3 objectives. Lingua uses grade labels for delivery and language proficiency for instructional progression.

## Wave 4 · Grades 6–8

Use grade label `6` for each pack. Wave 4 packs reference only the reviewed `k12w1-*` / `k12w2-*` graphs from PR #383 (curriculum owner decision, 2026-11-07). The legacy framework graphs (`ccss-*`, `ngss-*`, `csta-*`, `casel-*`, `ncge-*`, `ncas-*`, `shape-*`, `c3-*`) are not used for these packs. Each pack teaches skills whose own `gradeBand` is 6, 7, or 8.

| Slice | Tutor | Pack ID | Pack subject | Skill graph references |
| --- | --- | --- | --- | --- |
| 12 | `nova` | `math-6-8-fall-2026` | `math` | `k12w1-math-k-8` |
| 13 | `sage` | `ela-6-8-fall-2026` | `ela` | `k12w1-reading-k-8` |
| 13 | `sage` | `writing-6-8-fall-2026` | `writing` | `k12w1-writing-k-8` |
| 14 | `spark` | `science-6-8-fall-2026` | `science` | `k12w1-science-k-8` |
| 15 | `pixel` | `coding-6-8-fall-2026` | `coding` | `k12w2-coding-k-8` |
| 16 | `harmony` | `sel-6-8-fall-2026` | `sel` | `k12w1-sel-k-8` |
| 17 | `atlas` | `geography-6-8-fall-2026` | `geography` | `k12w2-geography-k-8` |
| 18 | `cadence` | `music-6-8-fall-2026` | `music` | `k12w2-music-k-8` |
| 19 | `vigor` | `pe-health-6-8-fall-2026` | `pe_health` | `k12w2-physical-education-k-8` |
| 20 | `muse` | `creative-arts-6-8-fall-2026` | `creative_arts` | `k12w2-art-k-8` |
| 21 | `chrono` | `social-studies-6-8-fall-2026` | `social_studies` | `k12w1-social-studies-k-8` |
| 22 | `forge` | `stem-engineering-6-8-fall-2026` | `stem_engineering` | `k12w2-engineering-k-8` |

Lingua and compass already have reviewed 6-8 coverage (`world-languages-novice-low-fall-2026`, `life-skills-6-plus-fall-2026`), and echo is covered in every band, so Wave 4 has 11 slices.

## Wave 5 · Grades 9–12

Use grade label `9` for each pack.

| Slice | Tutor | Pack ID | Pack subject | Skill graph references |
| --- | --- | --- | --- | --- |
| 23 | `nova` | `math-9-12-fall-2026` | `math` | `ccss-math-9-12` |
| 24 | `sage` | `ela-9-12-fall-2026` | `ela` | `ccss-ela-9-12`, `k12w2-writing-9-12` |
| 24 | `sage` | `writing-9-12-fall-2026` | `writing` | `ccss-writing-9-12` |
| 25 | `spark` | `science-9-12-fall-2026` | `science` | `ngss-science-9-12` |
| 26 | `pixel` | `coding-9-12-fall-2026` | `coding` | `csta-coding-3-12` |
| 27 | `harmony` | `sel-9-12-fall-2026` | `sel` | `casel-sel-3-12` |
| 28 | `atlas` | `geography-9-12-fall-2026` | `geography` | `ncge-geography-3-12` |
| 29 | `cadence` | `music-9-12-fall-2026` | `music` | `k12w2-music-9-12` |
| 30 | `vigor` | `pe-health-9-12-fall-2026` | `pe_health` | `shape-pe-health-3-12` |
| 31 | `muse` | `creative-arts-9-12-fall-2026` | `creative_arts` | `ncas-creative-arts-3-12` |
| 32 | `chrono` | `social-studies-9-12-fall-2026` | `social_studies` | `c3-social-studies-9-12` |
| 33 | `forge` | `stem-engineering-9-12-fall-2026` | `stem_engineering` | `ngss-engineering-design-6-12` |
| 34 | `lingua` | `world-languages-9-12-fall-2026` | `world_languages` | `actfl-world-languages-7-12` |
| 35 | `compass` | `life-skills-9-12-fall-2026` | `life_skills` | `cec-life-skills-9-12` |
| 35 | `compass` | `executive-function-9-12-fall-2026` | `executive_function` | `k12w2-executive-function-9-12` |

`ccss-writing-9-12` is registered from `catalog-k12-completion.ts`. Its runtime subject is `writing`. `k12w2-writing-9-12` has runtime subject `ela` and uses Grades 9 and 11 for banded objectives. Compass's high school life-skills graph contains explicit `ADULT` objectives. Use age-appropriate content and verify the life-skills pack is a default source for adults. The executive-function graph has Grades 9–12 objectives. Adult-specific executive-function objectives would need a separate graph change.

## Delivery and review

1. Branch each slice from current `main` after Wave 0 lands. A repeated slice number means the subject packs belong in the same PR. Each graph must match its pack's subject.
2. Clear the publish floor for each pack. Use real adaptations and facilitator scripts for all five functioning levels. Check every activity against its declared skill, grade group, answer key and rubric. Have a separate reviewer flag content issues before the curriculum owner's review.
3. Register each pack in `SEEDED_PACKS` and in its tutor's `defaultContentPackRefs`. After building the workspace dependencies, run `pnpm --dir services/tutor-svc exec tsx ../../packages/content-pack/scripts/coverage-matrix.mjs` from the repo root to regenerate the ledger. Append `--check` to check it without rewriting. Verify D02 `available` with the expected default sources for every declared grade in the slice. A passing build checks structure. The curriculum owner's approval on the PR records the human review of lesson content.
4. After the approved PR merges, build and deploy the staging artifacts. Verify availability and pack sources using learner sessions at the target grades. Track the staging role-identity repair separately from lesson content changes.
