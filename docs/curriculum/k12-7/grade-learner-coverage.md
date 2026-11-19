# Grade learner experience coverage

After building the workspace lesson-shell package, run `node scripts/curriculum/grade-learner-coverage.mjs`; add `--check` to verify drift.
Audit reference: `f5f38e83f8e7eff35950f8ea088f9ed0c96948f7`; implementation base: `833e4c68a8099f12b5c18ce5d99bec92d808e2ef`.

Static source/registry inventory only; no authenticated live serving comparison, executed journey, or learner evidence recorded.
Expected learner-visible states and advertised inputs are not observations. Practice or observation does not pass scored teaching.
For each grade, the objective pool includes relevant band standards; reviewed skill sequencing is separate from band membership.

- physical-education: work order `vigor`, release inventory `tempo` (42 platform rows; live resolution unverified).

## Audit backlog reconciliation

Compared identity (ID, anchor grade, subject) against 4428 backlog entries. The attachment can be independently checked with `--backlog /path/to/Aivo_4428_Objective_Implementation_Backlog.csv`.

- Added IDs: none
- Missing IDs: none
- Changed identity metadata: none

## Platform journey ledger

### By client

| Group | Passed | Total | Unavailable | Held | Untested |
| --- | ---: | ---: | ---: | ---: | ---: |
| web | 0 | 224 | 70 | 0 | 154 |
| ios | 0 | 224 | 70 | 0 | 154 |
| android | 0 | 224 | 70 | 0 | 154 |

### By grade

| Group | Passed | Total | Unavailable | Held | Untested |
| --- | ---: | ---: | ---: | ---: | ---: |
| Pre-K | 0 | 48 | 0 | 0 | 48 |
| K | 0 | 48 | 0 | 0 | 48 |
| 1 | 0 | 48 | 12 | 0 | 36 |
| 2 | 0 | 48 | 12 | 0 | 36 |
| 3 | 0 | 48 | 6 | 0 | 42 |
| 4 | 0 | 48 | 12 | 0 | 36 |
| 5 | 0 | 48 | 12 | 0 | 36 |
| 6 | 0 | 48 | 30 | 0 | 18 |
| 7 | 0 | 48 | 33 | 0 | 15 |
| 8 | 0 | 48 | 33 | 0 | 15 |
| 9 | 0 | 48 | 15 | 0 | 33 |
| 10 | 0 | 48 | 15 | 0 | 33 |
| 11 | 0 | 48 | 15 | 0 | 33 |
| 12 | 0 | 48 | 15 | 0 | 33 |

### By subject

| Group | Passed | Total | Unavailable | Held | Untested |
| --- | ---: | ---: | ---: | ---: | ---: |
| art | 0 | 42 | 27 | 0 | 15 |
| coding | 0 | 42 | 0 | 0 | 42 |
| engineering | 0 | 42 | 0 | 0 | 42 |
| executive-function | 0 | 42 | 6 | 0 | 36 |
| geography | 0 | 42 | 9 | 0 | 33 |
| life | 0 | 42 | 27 | 0 | 15 |
| math | 0 | 42 | 0 | 0 | 42 |
| music | 0 | 42 | 6 | 0 | 36 |
| physical-education | 0 | 42 | 21 | 0 | 21 |
| reading | 0 | 42 | 6 | 0 | 36 |
| science | 0 | 42 | 9 | 0 | 33 |
| social | 0 | 42 | 27 | 0 | 15 |
| social-studies | 0 | 42 | 9 | 0 | 33 |
| speech | 0 | 42 | 33 | 0 | 9 |
| world-languages | 0 | 42 | 21 | 0 | 21 |
| writing | 0 | 42 | 9 | 0 | 33 |

## Academic-content completeness (distinct objectives)

4428 Pre-K–12 objectives; 24 adult objectives counted separately.
Objectives can belong to multiple course pathways; do not sum course counts into the objective denominator.

### By anchor grade

| Group | Passed | Total | Unavailable | Held | Untested |
| --- | ---: | ---: | ---: | ---: | ---: |
| 1 | 0 | 287 | 254 | 1 | 32 |
| 10 | 0 | 158 | 154 | 0 | 4 |
| 11 | 0 | 275 | 266 | 0 | 9 |
| 12 | 0 | 172 | 168 | 0 | 4 |
| 2 | 0 | 283 | 256 | 0 | 27 |
| 3 | 0 | 424 | 386 | 2 | 36 |
| 4 | 0 | 317 | 297 | 0 | 20 |
| 5 | 0 | 315 | 298 | 0 | 17 |
| 6 | 0 | 458 | 447 | 0 | 11 |
| 7 | 0 | 291 | 285 | 0 | 6 |
| 8 | 0 | 281 | 276 | 0 | 5 |
| 9 | 0 | 605 | 575 | 0 | 30 |
| K | 0 | 356 | 0 | 0 | 356 |
| Pre-K | 0 | 206 | 0 | 0 | 206 |

### By subject

| Group | Passed | Total | Unavailable | Held | Untested |
| --- | ---: | ---: | ---: | ---: | ---: |
| art | 0 | 235 | 203 | 0 | 32 |
| coding | 0 | 132 | 94 | 0 | 38 |
| engineering | 0 | 116 | 93 | 0 | 23 |
| executive-function | 0 | 196 | 157 | 0 | 39 |
| geography | 0 | 252 | 204 | 0 | 48 |
| life | 0 | 292 | 257 | 0 | 35 |
| math | 0 | 549 | 445 | 2 | 102 |
| music | 0 | 234 | 192 | 0 | 42 |
| physical-education | 0 | 208 | 177 | 0 | 31 |
| reading | 0 | 397 | 312 | 1 | 84 |
| science | 0 | 257 | 211 | 0 | 46 |
| social-studies | 0 | 483 | 386 | 0 | 97 |
| social | 0 | 210 | 175 | 0 | 35 |
| speech | 0 | 250 | 208 | 0 | 42 |
| world-languages | 0 | 209 | 185 | 0 | 24 |
| writing | 0 | 408 | 363 | 0 | 45 |

### By course

| Group | Passed | Total | Unavailable | Held | Untested |
| --- | ---: | ---: | ---: | ---: | ---: |
| Not course-specific | 0 | 3510 | 2872 | 3 | 635 |
| Course assignment unresolved | 0 | 894 | 766 | 0 | 128 |
| AP Statistics | 0 | 12 | 12 | 0 | 0 |
| Calculus | 0 | 12 | 12 | 0 | 0 |

## Studio registry coverage

Each row is a tutor–kind pair. Links use specific template/skill/grade intersections; no subject or platform inherits a pass from a registry, compose or prepare test. Unlinked sources remain unverified against the objective roster.

### By tutor

| Group | Passed | Total | Unavailable | Held | Untested |
| --- | ---: | ---: | ---: | ---: | ---: |
| atlas | 0 | 11 | 0 | 0 | 11 |
| cadence | 0 | 15 | 0 | 0 | 15 |
| chrono | 0 | 7 | 0 | 0 | 7 |
| compass | 0 | 6 | 0 | 0 | 6 |
| echo | 0 | 10 | 0 | 0 | 10 |
| forge | 0 | 4 | 0 | 0 | 4 |
| harmony | 0 | 12 | 0 | 0 | 12 |
| lingua | 0 | 10 | 0 | 0 | 10 |
| muse | 0 | 14 | 0 | 0 | 14 |
| nova | 0 | 33 | 0 | 0 | 33 |
| pixel | 0 | 14 | 0 | 0 | 14 |
| sage | 0 | 10 | 0 | 0 | 10 |
| spark | 0 | 14 | 0 | 0 | 14 |
| vigor | 0 | 8 | 0 | 0 | 8 |

### By prior backend evidence

| Group | Passed | Total | Unavailable | Held | Untested |
| --- | ---: | ---: | ---: | ---: | ---: |
| practice-route-tested | 0 | 128 | 0 | 0 | 128 |
| prepare-route-tested | 0 | 22 | 0 | 0 | 22 |
| compose-tested | 0 | 18 | 0 | 0 | 18 |
