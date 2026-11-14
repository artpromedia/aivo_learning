# B08 — one traceable coverage record with distinct layers

Audit finding: three different documents each answered "is this covered?" with a different unit and a
different rule, and the largest number was being read as if it were the smallest one's claim:

| document | unit | rule | said |
|---|---|---|---|
| `docs/curriculum/k12-4/coverage-ledger.json` (K12-4) | tutor × band-group **slice** (56) | a reviewed default pack exists for every declared grade of the slice (pack PRESENCE) | 56/56 "covered" at the baseline; after K12-5 44 `covered` + 12 `covered_except_prek` |
| `docs/curriculum/k12-coverage-report.json` (K12-0 universe report) | universe **entry** (4,452) | skill + items + quality + a lesson-shell **template** binds the skill | 23 complete |
| `docs/curriculum/k12-5/objective-depth-ledger.json` (K12-5) | universe **entry** (4,428 PreK-12) | a runtime-bound reviewed pack composes a full planner loop + items + servable graph | 112 complete |

None of the three was wrong about its own unit. The defect was that no single record carried every
layer for one entry, so (a) 56 slices of pack presence could be quoted as if objectives were taught,
(b) the universe report could not see the 107 entries the runtime actually binds and plans, and (c)
a tutor-level slice (Compass: `life_skills` + `executive_function`) concealed one subject's empty
grades behind the other's pack.

## What changed

`scripts/curriculum/k12-coverage-report.mjs` now emits `aivo.k12-coverage-report/2`: for every
universe entry, ten DISTINCT layers, each with its own `complete` and reason. `complete` on the entry
means every layer passes; a pass in one layer never substitutes for another.

| layer | rule | source of truth |
|---|---|---|
| `catalogue` | the entry is declared with a descriptor | universe files |
| `skill` | a catalogue skill references the entry with sub-domain, descriptions, evidence statements | `catalogue.generated.json` |
| `prerequisites` | every covering skill declares prerequisites or an entry point | catalogue |
| `instruction` | **distinct binding value**: `template` (authored lesson-shell template binds the skill, real `templateBindsSkill`), `pack_bound` (a reviewed pack the REAL runtime resolver serves at the entry's grade composes a full planner loop for the skill — the K12-5 join, imported from `k12-5-objective-depth.mjs#buildObjectiveDepthLedger`, not re-implemented), `template_and_pack`, `none` | lesson-shell registry + `resolvePlanContentPacks` (drafts denied) + `composeLearningPlan` |
| `items` | every evidence statement has easier / on-level / harder items | v3 reviewed bank |
| `renderer` | the crediting instruction declares a response/access mode (template scored-step kinds; the bound pack's response modes for THIS skill's activities) | template steps; pack `levelAdaptations` + activity variants |
| `scoring` | the crediting instruction carries a key or rubric for its graded work (real `isGradedStep`: a feelings exit ticket with no correct choice is a check-in, not a graded step) | template steps; pack activities for the skill |
| `reviewed` | every covering skill's graph is non-draft (servable); the item source is a reviewed bank; every crediting pack carries a review attestation. Templates are registry-sealed authored content with no separate reviewer attestation tracked — recorded on the layer (`templateReview`), counted neither for nor against | `SEED_GRAPHS` status, bank status, `pack.review` |
| `runtime` | runtime-eligible at the EXACT grade: a crediting template inside the real grade guard's range for that grade, or the real resolver binds a crediting pack at that grade (PRE_K must be exact) | `allowedGradeRange` + `parseGradeSpan`; resolver |
| `quality` | the quality verdict passes | `k12-quality-verdicts.json` |

PreK rule: PreK is credited only through a PRE_K-labelled pack. A K-2 template or a K pack resolving
for a PreK learner is access fallback, named on the layer as `template_k_fallback` / `pack_k_fallback`
and never counted. Reporting is per subject × exact grade (PreK, K, 1..12; ADULT for life). There is
no tutor roll-up anywhere in the report.

The report now runs under tutor-svc's `tsx` (`pnpm k12:coverage[:check]`), because the join imports
the TypeScript resolver and planner. The CI step `k12-curriculum-gates` was changed accordingly. The
`readiness` field no longer claims an evaluation that did not happen (the previous text said
"evaluated on the documented synthetic learner" whenever `decideLessonReadiness` imported; nothing
was evaluated). `layers.lesson` (the template-only view) is kept for consumers of the previous shape.

Layout: once every layer carried its reason the single JSON crossed the repository's 5 MiB
tracked-file ceiling (`scripts/ci/check-no-large-weights.mjs`), so the summary stays in
`docs/curriculum/k12-coverage-report.json` and the per-entry rows live in
`docs/curriculum/k12-coverage-report/<subject>.json` (`layout.entryShards`), the same layout the K12-5
ledger uses. `loadCoverageReport(root)` (exported from the script) merges them back; the K12-3 item
work-order generator reads through it. `--check` compares the summary, every shard and the markdown.

The K12-5 ledger's per-loop rows gained `packGradeBand`, `exactGrade`, `review`, `responseModes`,
`activityTypes` and `scorers` for THE SKILL's activities (never a pack-wide total that another skill's
activities could satisfy). Its `--check` now masks the provenance-only `gitHead` (resolved through a
worktree-aware lookup): the committed ledger was stale in every worktree because it compared the
branch ref.

## Reconciliation — why 56/56 and 23 were both "true" and neither answered the question

- **56/56** counted tutor × band-group slices by pack presence. A slice is covered when SOME reviewed
  pack resolves for each grade in the group; it says nothing about which objectives the pack teaches,
  and PRE_K was satisfied through K-2 fallback until K12-5 split out `covered_except_prek`.
- **23** counted universe entries whose covering skill a lesson-shell TEMPLATE binds (plus items and
  quality). Packs were invisible to it, so 107 entries that the runtime binds and plans counted as
  uncovered — and nothing in it could say whether the 23 were runtime-eligible at their grade or scored.
- **112** (K12-5) counted entries with a pack planner loop, items and a servable graph; templates were
  reported but never credited; renderer/scoring were pack inventories, not per-entry layers.

The layered record over the same 4,452 entries (regenerated, never hand-edited):

| layer | entries passing |
|---|---:|
| catalogue | 4,452 |
| skill | 4,428 |
| prerequisites | 4,428 |
| instruction | 130 (template 15 · pack_bound 107 · template_and_pack 8 · none 4,322) |
| items | 4,222 |
| renderer | 130 |
| scoring | 129 |
| reviewed | 4,222 |
| runtime | 129 |
| quality | 4,452 |
| **complete (every layer)** | **126** |

Cross-checks:
- 22 of the previous 23 complete entries remain complete. `u.reading.ccss.rf-2-4b` was credited by
  `muse.all-tutors.v1`, a template whose only scored-kind steps are three self-report check-ins and
  which sits outside the grade guard's range for grade 2: it now fails `scoring` and `runtime`.
- Every one of the K12-5 ledger's 112 `complete` entries is complete here too (their loops carry keyed
  or rubric scoring and review attestations); the extra 14 are template-credited entries the ledger
  classifies `partial_loop` because no pack loop exists — both readings are kept side by side
  (`depthClassification` on each entry, `totals.objectiveDepth`).
- 23 entries remain template-bound (15 template-only + 8 both) — the previous report's whole universe.
- PreK: 206 entries, 0 complete. The three Nova `math-prek-fall-2026` entries pass `instruction`
  (`pack_bound`, exact PRE_K), `renderer`, `scoring` and `runtime`, and fail `items` (0 PreK bank items)
  and `reviewed` (the `k12w5-prek-math` graph is draft). Speech PreK: the Echo PRE_K starter pack
  resolves but composes no planner loop, so `instruction` is `none` — pack presence is not instruction.
  No PreK entry is credited through K-2 content (`prekFallbackOnly: 0`).
- Compass is reported as two subjects: executive-function 6 / 7 / 8 = 2 / 1 / 1 complete of 14 each
  (the `executive-function-6-8-fall-2026` pack); life 6 / 7 / 8 = 0 / 0 / 0 of 21 each. The tutor-level
  band matrix (`runtime-band-matrix.md`) shows `A/G` for Compass 6–8 because `life-skills-6-plus`
  resolves; the layered record shows which objectives that actually reaches (none in `life` 6–8).

## Commands

```
pnpm k12:coverage            # regenerate docs/curriculum/k12-coverage-report.{json,md}
pnpm k12:coverage:check      # fresh + ratchet (complete may not drop below the committed 126)
pnpm k12:depth               # regenerate the K12-5 ledger shards (the loops now carry the per-skill facets)
pnpm k12:test                # includes scripts/curriculum/__tests__/k12-coverage-report.test.mjs
```

Gates run green at this branch head: `k12:test`, `k12:coverage:check`, `k12:validate`, `k12:quality`,
`k12:depth:check`, `curriculum:coverage`, `k12:crosswalk:check`, K12-2 manifest check, K12-3 work-order
check, `k12:prek-sheet:check`, lesson-coverage register check, universe build check, curriculum
self-tests.

## Not established here

Live content qualification, calibration and deployed-evidence remain separate gates. A `complete`
entry means every repository-visible layer passes for that objective at that grade; it is not a
statement that a learner was served it (`lesson-coverage-report` still shows `journeysExecuted: 0`).
