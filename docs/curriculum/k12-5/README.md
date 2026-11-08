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

The universe/layer report (`docs/curriculum/k12-coverage-report.md`) reported **23 of 4,452** complete
at the baseline because its lesson layer counted lesson-shell templates only. Since B7 was closed it
also credits a reviewed pack that the runtime resolver serves at the entry's grade and the real planner
binds (`source: reviewed_pack_planner_loop`, taken from this ledger's shards), and its items layer reads
the PreK observation bank for PRE_K skills. It now reports **333 of 4,452**; this ledger reports **318 of
4,428** PreK-12 entries (the universe report additionally counts 15 entries whose lesson layer is met by
a lesson-shell template but whose planner loop is not bound). Both numbers are kept; neither is quoted
as the other.

## 3. Before → after (PreK-12 denominator, reviewed sources only)

| measure | before (`0d6c415f`) | after (this branch) |
|---|---:|---:|
| PreK-12 universe entries | 4,421 | 4,428 (+7 world-languages PreK exposure) |
| full gaps (no catalogue skill) | 199 | **0** |
| PreK entries with a skill / evidence statements / prerequisites or entry point | 0 / 199 | **206 / 206** |
| PreK entries with a PRE_K-labelled runtime-bound pack | 21 (speech) | **206 / 206** |
| PreK entries with a planner loop bound at every declared level | 0 | **206 / 206** |
| PreK evidence statements with easier / on-level / harder observation protocols | 0 | **206 / 206** (618 protocols) |
| PreK graphs servable (reviewed, owner-attested) | 0 / 0 | **16 / 16** |
| tutors with PRE_K `authored` and proven by `curriculum:coverage` | 0 | **14 / 14** |
| executive-function grade 6 / 7 / 8 entries taught with a bound planner loop | 0 / 0 / 0 | 2 / 1 / 1 |
| `complete` (this ledger, PreK-12) | 108 | **318** |
| `loop_bound` / `partial_loop` | 0 / 170 | 0 / 170 |
| `mapping_only` | 3,944 | 3,940 (the 199 former gaps moved through here and out) |
| universe/layer report `complete` | 23 | **333** |
| catalogue skills | 4,485 | 4,691 |
| seeded packs / activities | 78 / 1,994 | 111 / 3,692 |
| skills taught with all seven phases (seeded packs) | 138 | 348 |
| production item bank PRE_K items per subject | 1 | 4 |
| K12-4 ledger slices `covered` | 56 (PRE_K counted via K-2 fallback) | **56 `covered`, every slice with an exact PRE_K pack** |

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
  state, never a score. The graphs were drafted as `draft`; on the owner's approval ("pre-k is
  approved", 2026-11-08) they are `version 1.0.0`, `status: "reviewed"` and carry an owner attestation
  (`preKOwnerApprovalAttestation` in `attestations.ts`), so `isServableGraph` and
  `isGraphProductionReady` both hold. [`sme-review-prek.md`](sme-review-prek.md) is generated from them
  and records that approval; no specialist review beyond the owner's is claimed.
- **PreK world-languages scope**: 7 pre-novice *exposure* entries in the listening, interaction, play
  and culture sub-domains (`sources/aivo/world-languages.json`, spans extended in `subdomains.json`),
  language-agnostic, claiming no ACTFL level and never assuming a home language. Reading, writing and
  scripts stay K/1 upward.
- **PRE_K accounting fixed**: `coverage-matrix.mjs` now records `exactPackIds` per grade and reports
  a slice as `covered_except_prek` when PRE_K is served only through K-2 fallback (ledger schema 2;
  `k12-4-coverage.test.ts` derives the same rule from D02).
- **A hand-authored PRE_K pack for every tutor** (16: `math-prek-fall-2026` Toy Picnic, then
  `ela-`, `writing-`, `science-`, `social-studies-`, `sel-`, `coding-`, `speech-`, `geography-`,
  `music-`, `pe-health-`, `world-languages-`, `stem-engineering-`, `life-skills-`,
  `executive-function-` and `creative-arts-prek-fall-2026`, built on the shared `prek-shared.ts`
  contract): a play routine mirrored on screen, three skills each, five functioning levels with
  authored LOW_VERBAL / NON_VERBAL / PRE_SYMBOLIC variants, and observation-ladder rubrics on every
  formative and summative check. Each tutor's registry lists its PreK graph and puts the PRE_K packs
  first for PRE_K; K learners still get the K pack first and no PreK pack is ever relabelled.
- **PreK observation bank** (`packages/item-bank/data/assessment-bank-prek/`, 618 protocols):
  for every one of the 206 PreK evidence statements an easier, on-level and harder adult-run
  observation protocol (set-up and cue, independent exemplar, criteria naming the independent
  criterion and the one permitted prompt; difficulty is set size, contrast or setting, never speed).
  Authored in `scripts/curriculum/prek-observation/<subject>.mjs`, generated and validated by
  `k12-5-prek-observation-bank.mjs` / `k12-5-validate-prek-bank.mjs` (`pnpm k12:prek-bank[:check]`).
  The v3 bank stays K-12 only by contract and is untouched. Three observation-record items per subject
  (`seed-prek-k12-5.ts`, the ladder as the choice set, `Independent` the only demonstrated state) join
  the production item bank so `curriculum:coverage` can prove PRE_K from real items.
- **Protocol-derived PRE_K packs** (16: `<subject>-prek-protocols-fall-2026`, 1,264 activities,
  generated from the same protocol sources by `k12-5-prek-protocol-packs.mjs`, `pnpm k12:prek-packs[:check]`,
  the only generated seeds in the repository and marked as such): for each of the 158 PreK skills
  without a hand-authored lesson, instruction → guided (easier form) → independent (on-level form,
  plus a ladder-sorting step for the adult) → formative → reteach (back to the easier form) →
  transfer (harder form) → summative (three independent observations across two days with a transfer
  setting), at all five levels. They pass the full publish floor and the real planner composes the loop
  for every PreK skill at every declared level. **All 1,264 generated activities have had a human
  read-through by the project owner and are approved (2026-11-08)**; the approval is recorded in each
  pack's release notes. Re-running the generator after a protocol edit produces new content that needs
  its own read-through before it is approved.
- **PRE_K is `authored` for all 14 tutors**, flipped only after `pnpm curriculum:coverage` reported
  every PRE_K cell promotable (≥ 3 production items, ≥ 1 per subject, plus a reviewed, attested graph);
  the gate now prints `✓` for all 14. Pedagogy-pack prose that called PRE_K "scaffold" was corrected.
- **PreK transition rule** (`progression-policy/2`, `@aivo/pedagogy`): `classifyPreKEvidence` —
  demonstrated only from ≥ 3 independent observations across ≥ 2 days with one transfer setting and a
  fresh observation inside 30 days; prompted / partner-assisted are `supported_only`, never mastery;
  `not_observed` is a state, never a failure. K-12 thresholds unchanged.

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
- `scripts/curriculum/k12-5-prek-observation-bank.mjs`, `k12-5-validate-prek-bank.mjs`
  (`pnpm k12:prek-bank[:check]`) and `k12-5-prek-protocol-packs.mjs` (`pnpm k12:prek-packs[:check]`),
  all driven by `scripts/curriculum/prek-observation/<subject>.mjs`.
- `k12-coverage-report.mjs` lesson layer credits `reviewed_pack_planner_loop` from the depth shards and
  its items layer reads the PreK observation bank for PRE_K skills; `k12-5-objective-depth.mjs` joins
  the PreK bank the same way.
- `packages/pedagogy/src/__tests__/prek-progression.test.ts` — the PreK transition rule.
- `packages/item-bank`: `gradeBandForItem` maps `aivo.<subject>.prek.*` to PRE_K; manifests updated.
- `services/tutor-svc/tests/k12-5-prek-binding.test.ts` — PRE_K resolves the PRE_K pack first; K never
  receives it as K content; the real planner binds every PreK skill at every declared level; D02
  availability leads with the PRE_K source; the ledger shows every K-2 slice covered by an exact PRE_K
  pack (and the test asserts the graph is servable and PRE_K is `authored`).
- `packages/content-pack/src/__tests__/k12-5-prek-pack.test.ts` — PRE_K packs teach PRE_K-graph
  skills only, never score speed, and carry the four-state observation ladder.
- CI (`k12-curriculum-gates`): K12-5 depth, review-sheet, PreK bank and protocol-pack drift checks.

Gates run green on this branch: universe build check and validator, quality check, coverage report
check + ratchet (333), crosswalk check + ratchet, K12-2 manifests, K12-3 work order, K12-5 depth check,
PreK review sheet, PreK bank and protocol-pack checks, lesson-coverage register, workflow validator,
large-file ceiling, source hygiene, state-claims, `curriculum:coverage` (14 × 14 ✓), skill-graphs tests
(19), content-pack tests (1,021), pedagogy tests (164), item-bank tests (96), lesson-shell tests (619),
tutor-svc planner / availability / coverage-gate / registry / K12-4 / K12-5 / journey / pedagogy-pack
tests, tutor-svc typecheck, curriculum script tests.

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
| B1 | ~~PreK graphs `draft`; PRE_K `scaffold`~~ **closed**: owner approval 2026-11-08 recorded as an attestation; 16 graphs `reviewed` 1.0.0; PRE_K `authored` for all 14 tutors, proven by `curriculum:coverage` | — | — |
| B2 | ~~PreK evidence: 0 items~~ **closed**: PreK observation bank (618 protocols, every statement × 3 forms) + 3 production observation-record items per subject; v3 bank untouched | — | — |
| B3 | ~~12 tutors `covered_except_prek`~~ **closed**: a PRE_K pack for every tutor; K12-4 ledger 56 `covered`, exact PRE_K pack ids listed per grade | — | — |
| B4 | Executive function 6-8: 4 of 42 reviewed skills taught; 38 remain `mapping_only` (items exist for all; lesson loops do not). **Still open** — the only remaining PreK-12 shard the brief named explicitly | rows in shard `executive-function/6-8`; extend `executive-function-6-8-fall-2026` or add a sibling pack per sub-domain; no protocol sources exist for grades 6-8, so this is hand authoring | Compass curriculum |
| B5 | 3,940 PreK-12 entries `mapping_only`, 170 `partial_loop`. **Still open** — the K-12 authoring backlog; every row has a work order | per-shard authoring against work-orders; partial loops first (add the missing phase for the same skill, never another skill's activity) | subject shards |
| B6 | ~~World-languages PreK: no pack~~ **closed** for exposure scope: `world-languages-prek-fall-2026` + protocol pack cover all 7 skills, language-agnostic, no ACTFL level claimed. The program decision on supported target languages beyond Spanish is a separate, open question | decide supported target languages | curriculum-languages |
| B7 | ~~Universe report reads templates only~~ **closed**: lesson layer credits runtime-bound planner loops; items layer reads the PreK bank for PRE_K | — | — |
| B8 | 22 draft supplements (106 activities) still `draft_pending_review`. **Open by design** — the owner approved PreK only; promoting K-12 drafts without review would be relabelling | promote or delete per `draft-supplements.ts` promotion path | curriculum review |
| B9 | ~~No versioned PreK transition rule~~ **closed** for PreK: `progression-policy/2` with `classifyPreKEvidence` (3 independent observations, 2 days, transfer setting, 30-day freshness). Return-to-target bridges and delayed retrieval scheduling from live evidence remain as documented in `docs/adaptive-learning/` | — (K-12 scheduling work is in the adaptive workstream, unchanged) | backend adaptive workstream |
| B10 | Real learner journeys across all domains and grade groups, browser/native evidence. **Cannot be executed in this session** (no running services, database or devices; `lesson-coverage-register` still reads `journeysExecuted: 0`). Required before any serving claim | run the K12 journeys against deployed services | QA + runtime owners |
| B11 | ~~objective-coverage ledger stale~~ **closed**: regenerated from `objective-coverage-ledger.ts` | — | — |
| B12 | K graphs are attested and were not edited, so no K skill lists a PreK prerequisite; the graph schema also scopes `prerequisites` to the same graph, so a cross-graph PreK→K edge needs a schema decision as well as a K-graph re-review. **Open** | schema decision + K graph edit under its own review | curriculum owner |
| B13 | ADULT: 24 life-transition entries preserved and reported separately; Compass ADULT band remains `not measurable`. **Unchanged by design** | its own program | Compass / transition owners |

External qualifications that remain open are stated as open. Nothing in this directory should be read
as "passed" beyond the specific gates named in section 4.
