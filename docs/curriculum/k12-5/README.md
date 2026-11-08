# K12-5 · Classroom curriculum seeding program — PreK repair, objective depth, Compass 6-8

Audit baseline: `main` @ `0d6c415fefcb36e942820a3bead9b417a45dda72`. This directory is the program's
ledger: what was measured, what changed, exactly what is still missing and who owns it.
Nothing here closes a gap by relabelling it. Where a figure below says *reviewed* it means the
repository's existing sealed/attested state; no reviewer, source standard, calibration statistic or
live qualification has been invented, and the K12-3 assessment bank (18,810 slots, 6,270 evidence
statements, 4,222 K-12 entries, owner-attested 2026-11-06) is preserved untouched.

## 1. Baseline reproduced from canonical sources

`scripts/curriculum/k12-5-objective-depth.mjs --snapshot` was run on the untouched baseline and its
output is frozen in [`baseline-0d6c415f/`](baseline-0d6c415f/) with a SHA-256 of every seed, universe
and bank file it read (`objective-depth-ledger.json#sources`). The audit's figures reproduce exactly
from the built `SEEDED_PACKS` registry and the committed catalogue:

| audit figure | reproduced |
|---|---|
| registered seed packs | 78 |
| activities | 1,994 |
| distinct skills referenced by pack activities | 355 (all 355 resolve in the catalogue) |
| skills with an `instruction` activity | 243 |
| skills with all seven structural phases | 138 |
| catalogue skills / universe entries | 4,485 / 4,445 (different units, never interchanged) |
| PreK universe entries with a catalogue skill | 0 of 199 |
| PreK world-languages entries | 0 |
| ADULT life-transition entries | 24, kept outside the PreK-12 denominator |

Two further sources the audit excluded were reconciled before any skill was declared untaught: the 14
tutor-svc **starter packs** (reviewed, sealed) and the 22 **draft supplements** (106 activities,
`draft_pending_review`, never counted as coverage). The lesson-shell **template registry** (61
templates) is the only source the universe/layer report consults for its "lesson" layer; the ledger
here reads all of them.

## 2. What the objective-depth ledger measures (and why its "complete" differs from the universe report)

[`objective-depth-ledger.md`](objective-depth-ledger.md) joins, per PreK-12 universe entry:
catalogue skill(s) and graph status → evidence statements and v3 bank slots → reviewed teaching
activities by phase in every seeded and starter pack → lesson-shell template binding → the **real**
runtime pack resolver (`resolvePlanContentPacks`, drafts denied) → the **real** objective-bound planner
(`composeLearningPlan`) per bound pack × skill × functioning level.

| classification | meaning |
|---|---|
| `complete` | a runtime-bound pack composes a full planner loop for a covering skill at the entry's grade, every evidence statement has easier/on-level/harder reviewed items, and the graph is servable |
| `loop_bound` | the planner loop binds, but items or graph status are still short |
| `partial_loop` | reviewed teaching exists somewhere, but no runtime-bound pack composes the loop at this grade |
| `mapping_only` | skill (usually with items) exists; nothing reviewed teaches it |
| `full_gap` | no catalogue skill references the entry |

The universe/layer report (`docs/curriculum/k12-coverage-report.md`) reported **23 of 4,452**
complete while its lesson layer counted lesson-shell templates only. Since B08
(`docs/backend-prek12-adaptive-2026-11-08/coverage-layers-b08.md`) its `instruction` layer imports
this ledger's join and credits a runtime-bound pack with a planner loop as the DISTINCT value
`pack_bound` (templates stay `template`); with renderer, scoring, reviewed and runtime layers added it
reports **126** complete. This ledger still reports **112** under its own definition (pack loop +
items + servable graph; templates never credited). Both numbers are kept, each entry carries both
classifications, and neither is quoted as the other.

## 3. Before → after (PreK-12 denominator, reviewed sources only)

| measure | before (`0d6c415f`) | after (this branch) |
|---|---:|---:|
| PreK-12 universe entries | 4,421 | 4,428 (+7 world-languages PreK exposure) |
| full gaps (no catalogue skill) | 199 | **0** |
| PreK entries with a skill / evidence statements / prerequisites or entry point | 0 / 199 | **206 / 206** |
| PreK entries with a PRE_K-labelled runtime-bound pack | 21 (speech) | 206 of 206 (B09: every tutor binds a PRE_K-labelled pack; this is the pack-binding layer, not "taught" — see loop-bound) |
| PreK entries with a planner loop bound | 0 | 42 (math 3 + 13 B09 packs × 3; speech 0 and writing 0, pending items + graph review) |
| executive-function grade 6 / 7 / 8 entries taught with a bound planner loop | 0 / 0 / 0 | 2 / 1 / 1 |
| `complete` | 108 | 112 (unchanged by B09: PreK has no items and draft graphs) |
| `mapping_only` | 3,944 | 4,104 (the 199 former gaps moved here honestly; 39 then moved to `loop_bound`) |
| catalogue skills | 4,485 | 4,691 |
| seeded packs / activities | 78 / 1,994 | 93 / 2,352 |
| skills taught with all seven phases (seeded packs) | 138 | 184 |
| K12-4 ledger slices `covered` | 56 (PRE_K counted via K-2 fallback) | 56 `covered` + 0 `covered_except_prek` (every K-2 slice now has a PRE_K-labelled pack; "covered" still says nothing about review, items or loop depth) |

Per subject × exact level before/after tables: compare `baseline-0d6c415f/objective-depth-ledger.md`
with `objective-depth-ledger.md` (section "Per subject × exact level").

## 4. What changed

### PreK repair (first, as instructed)
- **16 draft skill graphs** `k12w5-prek-<subject>` (`packages/skill-graphs/src/seeds/k12w5-prek-*.ts`,
  helper `k12w5-prek-shared.ts`): one canonical skill per PreK universe entry, each with
  `universeRefs`, `subDomain`, graph-local prerequisites or `entryPoint`, and an observable evidence
  statement that names the independent criterion and the permitted cue. Evidence is recorded against
  the shared **observation ladder** (`PREK_OBSERVATION_LEVELS`: independent / prompted /
  partner-assisted / not observed); only *independent* is a demonstrated skill and *not observed* is a
  state, never a score. Graphs are `status: "draft"` (not servable) until specialist review —
  [`sme-review-prek.md`](sme-review-prek.md) is generated from them.
- **PreK world-languages scope**: 7 pre-novice *exposure* entries in the listening, interaction, play
  and culture sub-domains (`sources/aivo/world-languages.json`, spans extended in `subdomains.json`),
  language-agnostic, claiming no ACTFL level and never assuming a home language. Reading, writing and
  scripts stay K/1 upward.
- **PRE_K accounting fixed**: `coverage-matrix.mjs` now records `exactPackIds` per grade and reports
  a slice as `covered_except_prek` when PRE_K is served only through K-2 fallback (ledger schema 2;
  `k12-4-coverage.test.ts` derives the same rule from D02).
- **First PRE_K-labelled Nova pack** `math-prek-fall-2026` (Toy Picnic: subitize to three, one cup
  for each, touch-count to three) with an orientation probe, play-based routines mirrored on screen,
  and observation-ladder rubrics on every formative and summative check. Nova's registry lists the
  PreK graph and puts the pack first for PRE_K; K learners still get the K pack first and the PreK
  pack is never relabelled. The planner binds all three skills at all four Nova levels (and at
  PRE_SYMBOLIC). `coverageMatrix.PRE_K` stays `scaffold` because the graph is draft and the bank has
  no PreK items — see blockers.

### B09 — a PRE_K-labelled pack for every tutor (after the repair above)
- **13 more PRE_K packs**, one per remaining tutor subject (`ela`, `science`, `social-studies`,
  `coding`, `sel`, `geography`, `music`, `pe-health`, `world-languages`, `stem-engineering`,
  `life-skills`, `executive-function`, `creative-arts` `-prek-fall-2026`), each on its tutor's
  `k12w5-prek-<subject>` graph and built on the Nova model through the shared contract
  `packages/content-pack/src/seeds/prek-shared.ts`: an orientation probe first, three skills each
  taught through the complete seven-phase loop, observation-ladder rubrics on every check, all five
  levels authored with pointing / eye-gaze / AAC / partner-assisted forms, no reading demand, nothing
  timed. Compass gets one pack per PreK graph subject. Each tutor lists its PRE_K pack first in
  `defaultContentPackRefs` and its PreK graph in `skillGraphRefs`; K learners still get the K pack first.
  **`coverageMatrix.PRE_K` stays `scaffold` for all 14 tutors**: the graphs are draft and the bank has
  no PreK items, so production planning of PRE_K content remains refused (`band_not_authored`) and the
  packs are rehearsable only in scaffold preview. Detail, per-tutor table and the still-open gates:
  [`docs/backend-prek12-adaptive-2026-11-08/prek-packs-b09.md`](../../backend-prek12-adaptive-2026-11-08/prek-packs-b09.md).
- **World-languages inventory** (blocker B6): `SUPPORTED_WORLD_LANGUAGES` in `@aivo/content-pack`,
  typed per language × band group; Spanish is the only offered language (ACTFL novice-low claimed at
  6-8 only), every other listed language is an explicit `not_authored` candidate pending a program
  decision, and PreK is language-agnostic exposure. Exposed read-only as `worldLanguages` on
  `GET /api/tutors/lingua`; a test enforces the inventory against the seed registry.
- Runtime honesty kept while the PRE_K packs lead: the legacy plan route skips scaffold-band packs
  when no planning band is known, and agent plan composition skips a scaffold-band pack that is only a
  band-group / unknown-band candidate while still refusing a PRE_K learner's own scaffold band.

### Compass executive-function grades 6-8
- `executive-function-6-8-fall-2026` (36 activities, 5 assets) teaches four reviewed
  `k12w2-executive-function-k-8` skills — grade 6 planning (`map-weekly-milestones`) and working
  memory (`chunk-the-directions`), grade 7 planning (`rank-with-grid`), grade 8 self-monitoring
  (`self-assess-with-evidence`) — through complete loops in one through-line, all five functioning
  levels, constructed-response rubrics that score reasoning, and it is registered as a Compass default.
  The real planner composes the loop for all four skills at all five levels.

### Tooling, tests and gates
- `scripts/curriculum/k12-5-objective-depth.mjs` (`pnpm k12:depth[:check]`) — the ledger above plus
  [`work-orders.json`](work-orders.json): 80 nonoverlapping subject × grade-group shards (4,417 entry × skill rows), one row per
  universe entry × covering skill with its evidence statements, missing slots and exact missing
  pieces; ADULT entries are excluded from the shards and listed separately.
- `scripts/curriculum/k12-5-prek-review-sheet.mjs` (`pnpm k12:prek-sheet[:check]`).
- `services/tutor-svc/tests/k12-5-prek-binding.test.ts` — for all 14 tutors: PRE_K resolves the PRE_K
  pack(s) first; K never receives it as K content; the real planner binds every PreK skill at every
  declared level and refuses PRE_K without the scaffold opt-in; D02 availability leads with the PRE_K
  source; every graph is still draft and every `coverageMatrix.PRE_K` still `scaffold`; the ledger shows
  no slice PreK-via-fallback.
- `packages/content-pack/src/__tests__/k12-5-prek-pack.test.ts` — every PRE_K pack teaches PRE_K-graph
  skills only and never scores speed; every K12-5 pack (one per tutor subject) opens with the
  orientation probe, teaches three skills through all seven phases, carries the four-state ladder on
  every check, authors all five levels with AAC / gaze / partner forms, and says specialist review is
  pending. `world-languages-inventory.test.ts` checks the inventory against the seed registry.
- `services/tutor-svc/scripts/runtime-band-matrix.ts` (`--check`) regenerates the runtime band matrix.
- CI (`k12-curriculum-gates`): both K12-5 drift checks added.

Gates run green on this branch: catalogue export check, universe build check and validator, quality
check, coverage report check + ratchet, crosswalk check + ratchet, K12-2 manifests, K12-3 work order,
lesson-coverage register, `curriculum:coverage`, skill-graphs tests (19), content-pack tests (984 after
B09), tutor-svc K12-4/K12-5/band-group/draft/route tests (323 after B09), lesson-shell graph-id tests,
integration-svc LTI catalog test, curriculum script tests, runtime band matrix `--check`.

## 5. Work orders

[`work-orders.json`](work-orders.json) is the manifest (one line per shard with its row counts by
classification and the file that holds it); the rows live in [`work-orders/<subject>.json`](work-orders/),
and the per-entry ledger rows in [`objective-depth/<subject>.json`](objective-depth/), sharded per subject so
no tracked file crosses the repository's 5 MiB ceiling. Shards are keyed `subject/<PreK|K-2|3-5|6-8|9-12>`,
each row carrying `level`, `subDomain`, `universeEntry`, `skillId`, `graphStatus`, `classification`,
`evidence[]` (index, text, slots missing) and `missing[]`. Shards do not overlap; an objective's
instruction, evidence and three-slot assessment family stay in one row. Coordinator checks that stay
central: alias/duplicate-prompt scans (`k12-quality-check.mjs`), cross-subject leakage
(`pack-band-groups.test.ts`, `graph_subject_mismatch` in the floor), reference validity (floor +
`validateGraph`).

## 6. Remaining blockers — exact target and owner

| # | blocker | exact target | owner |
|---|---|---|---|
| B1 | PreK graphs are `draft`; PRE_K stays `scaffold` for every tutor, so production planning of PRE_K content is env-gated (`band_not_authored` unless scaffold allowed) | specialist review recorded on `k12w5-prek-*` (early-childhood; plus speech-language, adapted-PE, world-languages, SEL for their graphs), then `status: "reviewed"` and a reviewed baseline refresh | curriculum owner + named specialists |
| B2 | PreK assessment evidence: 206 skills × evidence statements have **0** bank items; interim state is honestly `not_measured`, never coverage | a shared-contract decision: either a PreK *observation-protocol* item kind in the v3 bank (recording the four-state ladder, not a key) or a separate PreK evidence ledger; then author one protocol per statement | assessment workstream + content-pack contract owners |
| B3 | **Closed by B09** for the 12 tutors (13 packs; 0 `covered_except_prek`). Still open: no PreK pack for Sage's second subject (`k12w5-prek-writing`, 7 skills) and Echo's PreK pack sits on `asha-speech-early`, not `k12w5-prek-speech` (21 skills untaught) | `writing-prek-fall-2026` and a ladder-based `speech-prek-fall-2026` on the same contract (`prek-shared.ts`) | writing and speech-language shards (`<subject>/PreK` in work-orders) |
| B4 | Executive function 6-8: 4 of 42 reviewed skills taught; 38 remain `mapping_only` | rows in shard `executive-function/6-8`; extend `executive-function-6-8-fall-2026` or add a sibling pack per sub-domain | Compass curriculum |
| B5 | 4,143 PreK-12 entries `mapping_only`, 170 `partial_loop` (bound pack present but no full planner loop for the skill, e.g. `math-k`, `writing-6-8`, `math-6-8`, `science-6-8`, `social-studies-6-8`, `creative-arts-6-8`) | per-shard authoring against work-orders; partial loops are the cheapest wins (add the missing phase for the same skill, never another skill's activity) | subject shards |
| B6 | World-languages PreK: 7 exposure skills, no pack, only Spanish authored at novice-low | WL specialist review of the exposure scope and a program decision on supported target languages before any PreK Lingua pack | curriculum-languages |
| B7 | ~~Universe/layer report's lesson layer reads lesson-shell templates only (23 complete)~~ **resolved (B08)**: `k12-coverage-report.mjs` imports `buildObjectiveDepthLedger` and credits a runtime-bound planner loop as `instruction.binding = pack_bound`, distinct from `template`; per subject × exact grade, PreK only through PRE_K packs | — | curriculum tooling |
| B6 | World-languages: the supported-language inventory now exists (`SUPPORTED_WORLD_LANGUAGES`: Spanish offered, novice-low claimed at 6-8 only; nine candidate languages explicitly `not_authored`; PreK = language-agnostic exposure via `world-languages-prek-fall-2026`) and is served on `GET /api/tutors/lingua`. Still open: the program decision on which target languages to offer, and WL specialist review of the 7 exposure skills | flip `programDecision` per language after the decision; `authored` requires a seeded pack whose title names the language (test-enforced) | curriculum-languages |
| B7 | Universe/layer report's lesson layer reads lesson-shell templates only (23 complete) | shared contract: let `k12-coverage-report.mjs` credit a reviewed pack the runtime binds with a planner loop (reuse this ledger's join) | renderer/runtime (Devin) + curriculum tooling |
| B8 | 22 draft supplements (106 activities) pending human review | promote or delete per `draft-supplements.ts` promotion path | curriculum review |
| B9 | Configurable, versioned transition rules, return-to-target bridges, delayed retrieval scheduling from real evidence | not changed in this program; current behaviour documented in `docs/adaptive-learning/` | backend adaptive workstream |
| B10 | Real learner journeys across all domains and grade groups, browser/native evidence | **not executed here** (no running services, database or devices in this session; `lesson-coverage-report` shows `journeysExecuted: 0`). Required before any serving claim | QA + runtime owners |
| B11 | `docs/adaptive-learning/tutor-objective-coverage-ledger.md` predates the K12-4/K12-5 packs | regenerate with `services/tutor-svc/scripts/objective-coverage-ledger.ts` | tutor-svc owners |
| B12 | K graphs are attested and were not edited, so no K skill lists a PreK prerequisite | follow-up graph edit under the K graphs' own review | curriculum owner |
| B13 | ADULT: 24 life-transition entries preserved and reported separately; Compass ADULT band remains `not measurable` in `curriculum:coverage` | unchanged by design; needs its own program | Compass / transition owners |

External qualifications that remain open are stated as open. Nothing in this directory should be read
as "passed" beyond the specific gates named in section 4.
