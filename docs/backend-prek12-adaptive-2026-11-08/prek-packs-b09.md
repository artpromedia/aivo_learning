# B09 — PreK content for every tutor, and the world-languages inventory

Branch: `claude/new-session-twf6vb` (on top of K12-5 PreK repair, `31117605`). Everything here is
**draft content pending early-childhood specialist review**; nothing flips a coverage status, and
`coverageMatrix.PRE_K` stays `scaffold` for all 14 tutors. The honest state of each gate is in §4.

## 1. What was delivered

### 1.1 One PRE_K-labelled pack per tutor (13 new packs, 14 tutors covered)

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

| Tutor | Pack (23 activities, 5 assets each) | Graph (draft) | Skills taught (3, complete loop) | Ladder on checks | Planner binding (all declared levels) |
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
`allowScaffold: true` (the production path refuses PRE_K, see §3). Every pack clears the production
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
- **PreK is `exposure_language_agnostic`** for every language: the PreK Lingua pack teaches no specific
  word, names no language, claims no ACTFL level, never judges pronunciation and never assumes a home
  language; the test checks the learner-facing text for every listed language name.
- Exposed read-only as `worldLanguages` on `GET /api/tutors/lingua` (`summarizeWorldLanguageInventory()`),
  only for the tutor whose subjects include `world_languages`; `tutor-session-route.test.ts` pins the
  shape. Instructional-locale certification (`locale-certification.ts`) is a different question and is
  untouched.

### 1.3 Runtime honesty fixes that the registration change required

Putting a scaffold-band pack first in every tutor's defaults exposed two paths that would have planned
PreK content as production content:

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

## 2. Evidence (commands run on this branch)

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

## 3. Ledger deltas (regenerated, never hand-edited)

| Ledger | Before (branch head) | After |
|---|---|---|
| K12-4 `coverage-ledger.json` summary | 44 `covered` + 12 `covered_except_prek` | **56 `covered`, 0 `covered_except_prek`**; every K-2 slice's `PRE_K.exactPackIds` names its pack(s) |
| K12-5 objective-depth: seeded packs / activities | 80 / 2,053 | 93 / 2,352 |
| seeded skills with all seven phases | 145 | 184 (+39 = 13 packs × 3) |
| PreK entries with a PRE_K-labelled runtime-bound pack | 37 (speech 21 + math 16) | **206 of 206** — binding is per tutor × band, so every PreK entry under a tutor with a PRE_K pack now reads bound; this is the pack-binding layer, not "taught" |
| PreK entries with a planner loop bound (`loop_bound`) | 3 (math) | **42** (math 3 + 13 × 3); per subject: 3 each except speech 0 (Echo's pack teaches ASHA skills, not `k12w5-prek-speech`) and writing 0 (no PreK writing pack) |
| `complete` / `partial_loop` / `mapping_only` / `full_gap` | 112 / 170 / 4,143 / 0 | 112 / 170 / **4,104** / 0 (`complete` is unchanged: no PreK items, graphs draft) |
| runtime band matrix PRE_K cell | `s/G` for 13 tutors, `s/E` for echo | `s/E` for all 14 (coverage still `s`) |

## 4. Still-open gates (nothing below is weakened or claimed)

| Gate | State | Exact next step / owner |
|---|---|---|
| Graph specialist review | all 16 `k12w5-prek-*` graphs remain `status: "draft"` (not servable); `coverageMatrix.PRE_K` is `scaffold` for all 14 tutors | early-childhood specialist (plus speech-language, adapted-PE, world-languages, SEL for their graphs) records review on `docs/curriculum/k12-5/sme-review-prek.md`; then `status: "reviewed"` and a reviewed baseline refresh (K12-5 B1) |
| PreK bank items / observation protocol | 206 PreK skills × evidence statements have **0** bank items; the packs' ladder rubrics are the only PreK evidence shape and no store records them | shared-contract decision: a PreK observation-protocol item kind in the v3 bank (four-state ladder, not a key) or a separate PreK evidence ledger (K12-5 B2); then one protocol per statement |
| Renderer / scorer support | stage-ui renders the activity types used (`narration`, `tap`, `multiple_choice`, `drag_drop`, `match`); nothing renders an *adult observation entry* or stores a ladder level; `tap` items with several `correct` choices (preference choices) are an authored convention the scorer does not yet understand as "any choice honoured"; pe-health and world-languages prompts say the adult, not a tap, is the evidence | renderer/scorer: an observation-capture step type and a ladder-level outcome; until then PreK packs are rehearsable only in scaffold preview |
| Production serving | PRE_K plans only with `AIVO_ALLOW_SCAFFOLD_CONTENT=true`; D02 availability says `available` with the PRE_K source first while planning refuses — the availability contract should carry the scaffold state explicitly | tutor-svc owners (B06 `planReadiness` already reports it on open) |
| Sage writing | `k12w5-prek-writing` (7 skills) has no pack; Sage's PRE_K pack is reading only | author `writing-prek-fall-2026` on the same contract (one more shard in `work-orders/writing.json` PreK) |
| Echo | `speech-early-fall-2026` predates the ladder and sits on `asha-speech-early`; the 21 `k12w5-prek-speech` skills have no pack | speech-language shard: either re-author Echo's PreK pack on the ladder or add a `speech-prek-fall-2026` on `k12w5-prek-speech` |
| World languages program decision | inventory lists candidates as `pending`; only Spanish is offered; WL specialist review of the 7 exposure skills is pending | curriculum-languages: decide the target-language set, then flip `programDecision`; `authored` requires a seeded pack whose title names the language (test-enforced) |
| K12-4 ledger `covered` | "covered" now means every declared grade has a pack labelled for it; it still says nothing about review, items or loop completeness (ledger note updated in schema 2) | read `objective-depth-ledger.md` for objective depth |
| Real learner journeys | none executed (no running services or devices here) | QA + runtime owners (K12-5 B10) |

Rules kept: no grade label is duplicated (a PreK pack is never a relabelled K pack — every activity's skill
is a PRE_K skill of the declared `k12w5-prek-*` graph, test-enforced); no generic quizzes (every check is an
observation with a ladder); no speed scoring; every pack's release notes say specialist review is pending
(`sealPreKPack` refuses to seal otherwise).
