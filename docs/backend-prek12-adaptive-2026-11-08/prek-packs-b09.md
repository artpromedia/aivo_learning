# B09 — PreK content for every tutor, and the world-languages inventory

Branch: `claude/new-session-twf6vb`. B09 was delivered in two steps and this document records both:

1. **B09 as first delivered** (on top of K12-5 PreK repair `31117605`): 13 hand-authored PRE_K packs,
   the world-languages inventory and two runtime honesty fixes, all as **draft content pending
   specialist review** with `coverageMatrix.PRE_K` left `scaffold`.
2. **The owner-approved PreK program** (`claude/new-session-ftvl6b` commits `7a0775b7` and `dca343ea`,
   merged here as `0812fdb9`): the owner recorded approval of PreK ("pre-k is approved") on 2026-11-08,
   the 16 `k12w5-prek-*` graphs were promoted to `reviewed` 1.0.0 with an owner attestation, a
   hand-authored PRE_K pack for **every** tutor (now 25 activities each, including `writing-prek-fall-2026`
   and `speech-prek-fall-2026`) plus 16 protocol-derived PRE_K packs (1,264 generated activities, read
   through and approved by the owner) were authored on `prek-shared.ts`, the 618-protocol PreK
   observation bank was added, and PRE_K flipped to `authored` for all 14 tutors only after
   `curriculum:coverage` proved every cell promotable. The merge keeps upstream's packs, graphs, bank and
   content tests as authoritative; the B09 inventory, runtime fixes, band-matrix generator and tests
   were reconciled onto them. §4 states what the merged state is and what stays open.

## 1. What was delivered

### 1.1 One PRE_K-labelled pack per tutor (13 new packs at B09 time; superseded by the owner-approved set)

The table below is the B09 authoring record. After the merge the registry carries upstream's
owner-approved packs under the same ids (25 activities each, authored LV/NV/PS variants, ladder rubrics),
on the **reviewed** `k12w5-prek-*` graphs, plus `writing-prek-fall-2026`, `speech-prek-fall-2026` and one
`<subject>-prek-protocols-fall-2026` pack per PreK graph. The pack-level facts below (skills, loop
completeness, ladder on every check, planner binding at every declared level) are still enforced by
`k12-5-prek-pack.test.ts` (upstream's version) and tutor-svc `k12-5-prek-binding.test.ts`.

Before B09, only Nova (`math-prek-fall-2026`) and Echo (`speech-early-fall-2026`, on the reviewed
ASHA early graph) had a pack labelled PRE_K; twelve tutors were `covered_except_prek` in the K12-4
ledger (PRE_K served only through K-2 band-group fallback). Each new pack is authored on its tutor's
`k12w5-prek-<subject>` repair graph and follows the Nova model: a PRE_K `gradeBand`, one play-based
routine for 3–5 year olds (real objects, adult co-play, screen mirrors the table, no reading demand,
nothing timed or speed-scored), an **orientation probe** as the first activity (tagged
`prek:orientation-probe`: watch what the child already does, record `not observed` as a fact about
today), and for **every** taught skill the complete seven-phase loop the floor and the planner require
(instruction → guided practice → independent practice → formative check → reteach → transfer →
summative). Every formative and summative check carries the four-state observation ladder
(`PREK_OBSERVATION_LEVELS`: Independent 3 / Prompted 2 / Partner-assisted 1 / Not observed 0, "never as
failure"); every activity is authored for all five functioning levels with pointing / eye-gaze / AAC /
partner-assisted alternatives at LOW_VERBAL, NON_VERBAL and PRE_SYMBOLIC, and the PRE_SYMBOLIC form is
always the facilitator's real-object script. Shared authoring contract: `packages/content-pack/src/seeds/prek-shared.ts`.
Compass gets one pack per PreK graph subject (life skills and executive function).

| Tutor | Pack (23 activities at B09 time; 25 after the merge) | Graph (now reviewed 1.0.0) | Skills taught (3, complete loop) | Ladder on checks | Planner binding (all declared levels) |
|---|---|---|---|---|---|
| nova | `math-prek-fall-2026` (K12-5, unchanged) | `k12w5-prek-math` | subitize-to-three, give-one-each, count-three-by-touch | 6/6 | STANDARD, SUPPORTED, LOW_VERBAL, NON_VERBAL ✓ |
| sage | `ela-prek-fall-2026` — Story Basket | `k12w5-prek-reading` | find-front-cover, find-named-pictures, find-the-character | 6/6 | all 5 ✓ |
| spark | `science-prek-fall-2026` — Feely Tray and Roll Table | `k12w5-prek-science` | explore-with-senses, push-pull-and-watch, sort-by-feel | 6/6 | all 5 ✓ |
| chrono | `social-studies-prek-fall-2026` — Our Day and the Little Shop | `k12w5-prek-social-studies` | order-daily-photos, choose-and-give-up, token-for-item | 6/6 | STANDARD, SUPPORTED, LOW_VERBAL, NON_VERBAL ✓ |
| pixel | `coding-prek-fall-2026` — Drum, Bell and the Go Button | `k12w5-prek-coding` | copy-action-pattern, follow-two-step-cards, activate-cause-effect-toy | 6/6 | STANDARD, SUPPORTED, LOW_VERBAL ✓ |
| echo | `speech-early-fall-2026` (pre-existing; ASHA early graph, not K12-5) | `asha-speech-early` | 5 ASHA early skills | not ladder-based (see §4) | n/a to this contract |
| harmony | `sel-prek-fall-2026` — Puppet Friends | `k12w5-prek-social` | match-feeling-faces, respond-to-greeting, exchange-toy-play | 6/6 | all 5 ✓ |
| atlas | `geography-prek-fall-2026` — Room Explorers | `k12w5-prek-geography` | touch-room-features, go-to-shown-spot, place-animal-habitat | 6/6 | all 5 ✓ |
| cadence | `music-prek-fall-2026` — Drum Circle | `k12w5-prek-music` | copy-one-move, find-the-sound, move-and-freeze | 6/6 | all 5 ✓ |
| vigor | `pe-health-prek-fall-2026` — Spot Markers and the Big Ball | `k12w5-prek-physical-education` | travel-open-space, roll-ball-target, fast-slow-cues | 6/6 | all 5 ✓ |
| lingua | `world-languages-prek-fall-2026` — Hello Song Basket (language-agnostic exposure) | `k12w5-prek-world-languages` | orient-to-target-song, respond-target-greeting, hand-over-named-object | 6/6 | STANDARD, SUPPORTED, LOW_VERBAL, NON_VERBAL ✓ |
| forge | `stem-engineering-prek-fall-2026` — Block Road | `k12w5-prek-engineering` | stack-five-tower, spot-the-gap, choose-material-fix | 6/6 | all 5 ✓ |
| compass | `life-skills-prek-fall-2026` — Snack Time Helpers | `k12w5-prek-life` | choose-between-two, request-preferred-item, first-then-board | 6/6 | all 5 ✓ |
| compass | `executive-function-prek-fall-2026` — Hide and Sort | `k12w5-prek-executive-function` | follow-one-step, find-hidden-object, sort-two-bins | 6/6 | all 5 ✓ |
| muse | `creative-arts-prek-fall-2026` — Big Paper Studio | `k12w5-prek-art` | mark-with-tools, point-named-color, match-color-objects | 6/6 | all 5 ✓ |

"Planner binding ✓" means the **real** `composeLearningPlan` composes concept → worked example → guided →
independent → application → transfer → reflection for each skill at each level the tutor declares, with
`allowScaffold: true` (at B09 time the production path refused PRE_K; after the merge PRE_K is
`authored` and the production resolver binds these packs, see §4). Every pack clears the production
authoring floor (`assertSeedRegistryValid`), is dated `2026-11-08` and date-gates like every seed. The
registration order is PRE_K pack(s) **first** in `defaultContentPackRefs`, PreK graph(s) added to
`skillGraphRefs`; K learners still resolve the K pack first and the PreK pack is never relabelled.

### 1.2 World-languages supported-language inventory (blocker B6)

`packages/content-pack/src/world-languages-inventory.ts` — `SUPPORTED_WORLD_LANGUAGES`, typed per
language × band group (`PRE_K`, `K-2`, `3-5`, `6-8`, `9-12`) with `authored | not_authored |
exposure_language_agnostic`, the backing pack ids, the proficiency claim (`none | pre_novice_exposure |
actfl_novice_low`) and the graph status. Facts it encodes and the test
(`world-languages-inventory.test.ts`) enforces against the seed registry:

- **Spanish is the only offered language** and the only one with `authored` content (K-2, 3-5, 6-8,
  9-12 — the four existing Spanish packs); the only proficiency claim anywhere is **ACTFL novice-low at
  6-8** (`world-languages-novice-low-fall-2026`). Nothing claims a higher level for any language.
- French, Mandarin Chinese, German, ASL, Arabic, Portuguese, Japanese, Korean and Latin are listed as
  `programDecision: "pending"` candidates with `not_authored` at every band, so the gap is explicit;
  listing is not a promise to author. The program decision itself (which languages to offer) is still
  open and is where B6 now lands.
- **PreK is `exposure_language_agnostic`** for every language: the PreK Lingua packs
  (`world-languages-prek-fall-2026` and the protocol pack) claim no ACTFL level, never judge pronunciation
  and never assume a home language; `graphStatus` is `reviewed` after the merge. The owner-approved
  exposure pack uses Spanish as its worked example ("Spanish example: …"), so the test now checks that no
  learner-facing text claims ACTFL, a novice level or proficiency rather than that no language is named.
- Exposed read-only as `worldLanguages` on `GET /api/tutors/lingua` (`summarizeWorldLanguageInventory()`),
  only for the tutor whose subjects include `world_languages`; `tutor-session-route.test.ts` pins the
  shape. Instructional-locale certification (`locale-certification.ts`) is a different question and is
  untouched.

### 1.3 Runtime honesty fixes that the registration change required

Putting a (then) scaffold-band pack first in every tutor's defaults exposed two paths that would have
planned unreviewed content as production content. Both fixes are band-generic and stay in force; after the
merge PRE_K is `authored`, so they no longer affect PreK learners but still protect any future scaffold band:

- **Legacy `POST /api/tutors/:tutorKey/plan`** chose "the first default with activities" when no
  planning band was resolvable; `planSession` only gates on the coverage matrix when the band is known.
  It now skips packs whose band the tutor does not mark `authored` unless scaffold preview is on
  (`AIVO_ALLOW_SCAFFOLD_CONTENT=true`). With a band, behaviour is unchanged (exact tier leads, then the
  `planSession` gate).
- **Agent plan composition** (`composeAndPersistPlanForSession`) rethrew `band_not_authored` from any
  candidate, so a learner with an unresolved band hit the PRE_K pack first and got no plan at all. A
  scaffold-band pack that is only a band-group / unknown-band *candidate* is now skipped (recorded as a
  gap); when the candidate IS the learner's own band (a PRE_K learner and the PRE_K pack) the refusal
  stands. A PreK learner is therefore never handed the K pack as PreK, and never planned from a scaffold
  pack in production.

## 2. Evidence (commands run on this branch at B09 time; see §4 for the post-merge run)

| Command | Result |
|---|---|
| `pnpm --filter @aivo/content-pack test` | 28 files, **984 passed** (was 804; +180 incl. the generalised K12-5 PreK contract and the inventory test) |
| `pnpm --filter @aivo/skill-graphs test` | 2 files, 19 passed |
| tutor-svc `tsx --test tests/k12-4-coverage.test.ts tests/k12-5-prek-binding.test.ts tests/pack-band-groups.test.ts tests/tutor-plan-level-binding.test.ts tests/tutor-session-route.test.ts tests/draft-supplements.test.ts tests/draft-supplement-routes.test.ts tests/tutor-session-phase5.test.ts` | **323 passed, 0 failed** |
| tutor-svc `tsx --test tests/*.test.ts` (full suite) | 1,571 tests: 1,532 passed before the two fixes below; after them only `e3-homework-problem-session-complete.test.ts` fails, with `ERR_MODULE_NOT_FOUND @aivo/audit-svc/dist` (cross-service dist not built in this worktree; fails identically on the branch head) |
| `pnpm exec tsc --noEmit` (tutor-svc), `pnpm run build` (content-pack = tsc) | clean |
| `pnpm -w run k12:depth` / `k12:depth:check` | regenerated, fresh |
| `pnpm -w run k12:prek-sheet` / `:check` | unchanged (206 skills), fresh |
| `pnpm -w run k12:coverage:check`, `k12:universe:check`, `k12:validate`, `k12:quality`, `curriculum:coverage` | all pass; `curriculum:coverage` shows `PRE_K: ·` (scaffold) for every tutor |
| `tsx packages/content-pack/scripts/coverage-matrix.mjs` | K12-4 ledger regenerated |
| `tsx services/tutor-svc/scripts/runtime-band-matrix.ts` (new generator, `--check` supported) | band matrix regenerated: PRE_K `s/E` for all 14 tutors |

Two pre-existing test failures surfaced because this branch rebuilt the stale `@aivo/content-pack`
dist: `b02-coverage-matrix.test.ts` pinned "starter_only + unresolvable > 0", a snapshot of an older
registry that the K12-4/K12-5 packs had already made false (it fails on the branch head's source with a
current dist); the pin now asserts the summary partitions the cells and that band-group fallback stays
visible. `e3-homework-…` is environmental (see table).

## 3. Ledger deltas at B09 time (regenerated, never hand-edited; post-merge values in §4)

| Ledger | Before (branch head) | After |
|---|---|---|
| K12-4 `coverage-ledger.json` summary | 44 `covered` + 12 `covered_except_prek` | **56 `covered`, 0 `covered_except_prek`**; every K-2 slice's `PRE_K.exactPackIds` names its pack(s) |
| K12-5 objective-depth: seeded packs / activities | 80 / 2,053 | 93 / 2,352 |
| seeded skills with all seven phases | 145 | 184 (+39 = 13 packs × 3) |
| PreK entries with a PRE_K-labelled runtime-bound pack | 37 (speech 21 + math 16) | **206 of 206** — binding is per tutor × band, so every PreK entry under a tutor with a PRE_K pack now reads bound; this is the pack-binding layer, not "taught" |
| PreK entries with a planner loop bound (`loop_bound`) | 3 (math) | **42** (math 3 + 13 × 3); per subject: 3 each except speech 0 (Echo's pack teaches ASHA skills, not `k12w5-prek-speech`) and writing 0 (no PreK writing pack) |
| `complete` / `partial_loop` / `mapping_only` / `full_gap` | 112 / 170 / 4,143 / 0 | 112 / 170 / **4,104** / 0 (`complete` is unchanged: no PreK items, graphs draft) |
| runtime band matrix PRE_K cell | `s/G` for 13 tutors, `s/E` for echo | `s/E` for all 14 (coverage still `s`) |

## 4. State after merging the owner-approved PreK program (`0812fdb9`)

Everything below was regenerated or re-run on the merged head; nothing was hand-edited.

| Fact | Merged state |
|---|---|
| `k12w5-prek-*` graphs | all 16 `status: "reviewed"`, version 1.0.0, owner attestation 2026-11-08; `isServableGraph` / `isGraphProductionReady` hold |
| `coverageMatrix.PRE_K` | `authored` for all 14 tutors; `curriculum:coverage` shows `PRE_K:✓` (≥3 active items + production-ready graph) for every tutor |
| PRE_K-labelled packs | 33: `speech-early-fall-2026` (ASHA early), 16 hand-authored (one per PreK graph, 23–25 activities) and 16 protocol-derived (1,264 activities, owner read-through recorded in each pack's release notes) |
| PreK evidence | PreK observation bank: 618 adult-run protocols (easier / on-level / harder for all 206 evidence statements), owner-approved 2026-11-08, validated by `k12:prek-bank:check`; 3 observation-record production items per subject; v3 bank untouched |
| K12-4 ledger | 56 `covered`, 0 `covered_except_prek`; exact PRE_K pack ids per K-2 slice |
| K12-5 objective depth | 318 complete / 0 loop_bound / 170 partial_loop / 3,940 mapping_only / 0 full_gap; `prekExactBound` 206/206 |
| Layered universe coverage (B08 schema v2, PreK bank joined) | **332 of 4,452** complete across every layer (PreK 206/206). Upstream's single-layer report said 333; the one entry the layered report withholds is `u.reading.ccss.rf-2-4b`, whose only crediting template (`muse.all-tutors.v1`) has no graded step (self-report check-ins only), so its scoring layer fails — by design, not a regression |
| Runtime band matrix | PRE_K `A/E` (authored, exact-grade bound) for all 14 tutors; `--check` passes |
| Lingua inventory | `PREK_EXPOSURE.graphStatus = "reviewed"`, `packIds` = exposure pack + protocol pack; still `pre_novice_exposure`, still no ACTFL claim |
| Checks re-run on the merged head | `k12:universe:check`, `k12:prek-sheet:check`, `k12:prek-bank:check`, `k12:prek-packs:check`, `k12:depth:check`, `k12:coverage:check` (ratchet), `k12:crosswalk:check`, `k12:validate`, `k12:quality`, `k12:test`, `curriculum:coverage`, `curriculum:state-claims`, band matrix `--check`: all exit 0. `@aivo/content-pack` 1,027 tests, `@aivo/item-bank` 96, `@aivo/pedagogy` 164, `@aivo/skill-graphs` 19; tutor-svc `tsc --noEmit` clean, full tutor-svc suite 1,621/1,621 on real Postgres after one test fix (`draft-supplement-routes.test.ts` now pins the service caller's `gradeBand: "K"`, because the authored PRE_K pack otherwise leads Nova's defaults and the K-bound draft supplement is never reached); learning-svc PreK probe / B11 / reconciler / KT3 suites 22/22; assessment-svc PreK evidence 10/10; `db:check:down`, `@aivo/db check:schema-drift`, `mastery:write-authority` pass |

Merge reconciliation worth knowing: `k12-coverage-report.mjs` keeps the B08 layered schema and takes
upstream's PreK-bank join (the `items` and `reviewed` layers read the PreK bank for PRE_K entries and
require it to be `reviewed`); `prek-shared.ts` is upstream's, with `PREK_K12W5_DATE` and
`PREK_ORIENTATION_TAG` re-exported for the B09 packs that still reference them; `world-languages-inventory`
and its tests moved to the reviewed-graph facts; `tutor-session-route.test.ts` pins the new `prek` shape.

### Still open (nothing below is weakened or claimed)

| Gate | State | Exact next step / owner |
|---|---|---|
| Renderer / scorer support for in-lesson adult observation | stage-ui renders the activity types used; nothing renders an *adult observation entry* in-lesson. Adults record ladder levels through assessment-svc's adult route (B07); first-lesson probes derive levels from verified scorer facts only | renderer/scorer: an observation-capture step type (curriculum + assessment contract owners) |
| World languages program decision | only Spanish is offered; nine candidates `pending` / `not_authored`; PreK exposure covers 7 skills language-agnostically | curriculum-languages: decide the target-language set, then flip `programDecision` |
| Executive function 6–8 | 38 of 42 reviewed skills remain `mapping_only` (upstream blocker B4) | Compass curriculum |
| K-12 authoring backlog | 3,940 `mapping_only`, 170 `partial_loop` entries, each with a work order (upstream B5) | subject shards |
| Draft supplements | 22 K-12 draft supplements stay `draft_pending_review`; the owner approved PreK only (upstream B8) | curriculum review |
| Real learner journeys | none executed here (no running services or devices); required before any serving claim (upstream B10) | QA + runtime owners |
| PreK → K prerequisite edges | graph schema scopes prerequisites to one graph; a cross-graph edge needs a schema decision and a K-graph re-review (upstream B12) | curriculum owner |

Rules kept: no grade label is duplicated (every PreK activity's skill is a PRE_K skill of the declared
`k12w5-prek-*` graph, test-enforced); no generic quizzes (every check is an observation with a ladder); no
speed scoring; a regenerated protocol pack needs its own owner read-through (stated in its release notes).
