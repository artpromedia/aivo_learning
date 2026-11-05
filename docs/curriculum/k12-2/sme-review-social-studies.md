# SME review sheet — social studies (K12-2 Wave 1)

**Everything on this sheet is DRAFT.** Provenance: `ai_drafted`. Reviewer:
`null` (no skill, evidence statement or universe mapping here has been
reviewed, approved or signed by anyone). Authored against
`data/k12-universe/social-studies.json` per
`docs/curriculum/k12-2/CONVENTIONS.md`; the mechanical work order is
`docs/curriculum/k12-2/manifest-social-studies.json`.

Sections are appended per slice; later grade slices add their own sections
below.

**Subject-wide notes for the SME:**

- **Band placement.** C3 indicators are banded K-2 / 3-5 / 6-8; the
  manifest places every band entry at the band's first grade (K, 3, 6),
  and every row carries the manifest's `band_scope_sequence_pending`
  flag. The `gradeBand` on each new skill therefore records the band
  start, not a claim that the indicator is K-only (or 3-only / 6-only);
  a district scope-and-sequence pass may redistribute within the band.
- **Checkability.** Evidence statements name what the learner does with
  sources and concepts (sort, match, trace, cite, compare), not
  contested interpretations. Where a descriptor touches contested or
  locally-variable content, the skill keeps the claim neutral and a
  `sme_accuracy` flag below records the judgment call.
- **AAC/neurodiversity.** K-2 evidence statements are modality-neutral
  (point, match, sort, place, select, tell-or-show; "AAC-voiced" named
  where presentation is required). No evidence statement anywhere in
  this subject uses timed pressure.

## Grade K

Scope: the 80 social-studies universe entries with grade K. 9 existing
skills completed (annotation fields only; 3 in `c3-social-studies-k2`,
6 in `social-studies-k12-depth`), 71 new draft skills (54 C3-backed,
17 Aivo-scope with empty frameworkRefs) in the new expansion graph
`k12w1-social-studies-k-8`
(`packages/skill-graphs/src/seeds/k12w1-social-studies-k-8.ts`).

### Skills completed in existing (attested) graphs — annotation fields only

No id, title, description, frameworkRefs or prerequisites were changed.
`EP` = `entryPoint: true`. Evidence statements abbreviated.

| skill id | universe entries | code | grade | subDomain | prerequisites | evidence (abbrev.) | flags/notes |
|---|---|---|---|---|---|---|---|
| `c3.k2.D1.Q1` | `u.social-studies.c3.d1-1-k-2` | D1.1.K-2 | K | inquiry-and-sources | (none, EP) | asks/selects big question + personal reason; picks the question they most want answered | strand opener |
| `c3.k2.D3.Src.1` | `u.social-studies.c3.d3-1-k-2` | D3.1.K-2 | K | inquiry-and-sources | c3.k2.D2.His.1 | finds one helpful piece of info in a provided source; picks the on-topic source of two | |
| `c3.k2.D4.Com.1` | `u.social-studies.c3.d4-1-k-2` | D4.1.K-2 | K | inquiry-and-sources | c3.k2.D3.Src.1 | states/selects claim with one reason; pairs reason cards to claims | |
| `c3.depth.1.His.1` | `u.social-studies.c3.d2-his-1-k-2` | D2.His.1.K-2 | K | history | (none, EP) | orders 3+ event cards on timeline; shows first and last | strand opener; skill sits at gradeBand 1 covering the K-grade band entry |
| `c3.depth.1.Geo.1` | `u.social-studies.c3.d2-geo-1-k-2` | D2.Geo.1.K-2 | K | geography-in-social-studies | (none, EP) | draws/builds simple map, 3+ features; places picture labels on matching spots | strand opener; gradeBand 1 |
| `c3.depth.1.Eco.1` | `u.social-studies.c3.d2-eco-1-k-2` | D2.Eco.1.K-2 | K | economics | (none, EP) | acts out sharing/turn-taking when items are scarce; tells why a choice was needed | strand opener; gradeBand 1 |
| `c3.depth.2.Civ.1` | `u.social-studies.c3.d2-civ-1-k-2` | D2.Civ.1.K-2 | K | civics | (none, EP) | matches authority figures to responsibilities; shows who to go to for a problem | strand opener; gradeBand 2 |
| `c3.depth.2.His.2` | `u.social-studies.c3.d2-his-2-k-2` | D2.His.2.K-2 | K | history | c3.depth.1.His.1 | sorts then/now pairs and names a difference; names one thing unchanged | gradeBand 2 |
| `c3.depth.2.Geo.2` | `u.social-studies.c3.d2-geo-2-k-2` | D2.Geo.2.K-2 | K | geography-in-social-studies | c3.depth.1.Geo.1 | uses map + photo to tell two things about a place; finds same place in both | gradeBand 2 |

### New draft skills — expansion graph `k12w1-social-studies-k-8` (status draft, v0.1.0)

Aivo-scope skills have EMPTY frameworkRefs (code column shows `aivo`).

| skill id | universe entries | code | grade | subDomain | prerequisites | evidence (abbrev.) | flags/notes |
|---|---|---|---|---|---|---|---|
| `aivo.social-studies.K.match-school-helpers` | `...aivo.civics.k.match-school-helpers` | aivo | K | civics | (none, EP) | pairs helper photos with job cards; points to helper for a situation | strand opener |
| `aivo.social-studies.K.sort-rule-cards` | `...aivo.civics.k.sort-rule-cards` | aivo | K | civics | (none, EP) | sorts actions onto follows/breaks-rules boards; picks rule-following picture | strand opener |
| `aivo.social-studies.K.token-class-vote` | `...aivo.civics.k.token-class-vote` | aivo | K | civics | (none, EP) | places one token to vote; points to taller stack as winner | strand opener |
| `c3.k2.D2.Civ.2` | `...c3.d2-civ-2-k-2` | D2.Civ.2.K-2 | K | civics | match-school-helpers | names how a non-leader classmate helps; matches non-officials to ways they help | |
| `c3.k2.D2.Civ.3` | `...c3.d2-civ-3-k-2` | D2.Civ.3.K-2 | K | civics | sort-rule-cards | picks what-could-go-wrong picture; matches rules to purposes | |
| `c3.k2.D2.Civ.12` | `...c3.d2-civ-12-k-2` | D2.Civ.12.K-2 | K | civics | Civ.3 | sorts rule cards to public places; shows following one public rule | |
| `c3.k2.D2.Civ.9` | `...c3.d2-civ-9-k-2` | D2.Civ.9.K-2 | K | civics | token-class-vote | waits for turn signal in discussion; responds on-topic (comment/sign/symbol) | |
| `c3.k2.D2.Civ.11` | `...c3.d2-civ-11-k-2` | D2.Civ.11.K-2 | K | civics | Civ.9 | takes part in class decision and states outcome; shows one deciding step | |
| `c3.k2.D2.Civ.10` | `...c3.d2-civ-10-k-2` | D2.Civ.10.K-2 | K | civics | Civ.9 | states own + classmate's preference, shows match/mismatch; finds agree + differ points | |
| `c3.k2.D2.Civ.7` | `...c3.d2-civ-7-k-2` | D2.Civ.7.K-2 | K | civics | Civ.9 | chooses honest/fair action in role-play; shows helpful action in shared task | |
| `c3.k2.D2.Civ.8` | `...c3.d2-civ-8-k-2` | D2.Civ.8.K-2 | K | civics | Civ.7 | sorts scenarios fair/unfair; shows respectful way to ask the rule-keeper | |
| `c3.k2.D2.Civ.6` | `...c3.d2-civ-6-k-2` | D2.Civ.6.K-2 | K | civics | Civ.2 | matches people to parts of a big community task; names in-charge vs shared jobs | |
| `c3.k2.D2.Civ.5` | `...c3.d2-civ-5-k-2` | D2.Civ.5.K-2 | K | civics | Civ.6 | matches government services to needs; selects that leaders make rules for whole town | sme_accuracy: local-government forms vary (mayor/council used as generic K example) |
| `c3.k2.D2.Civ.14` | `...c3.d2-civ-14-k-2` | D2.Civ.14.K-2 | K | civics | Civ.6 | matches before/after improvement to the people who did it; names one class/school improvement | |
| `aivo.social-studies.K.sort-needs-wants` | `...aivo.economics.k.sort-needs-wants` | aivo | K | economics | (none, EP) | sorts needs/wants boards, ≤1 mix-up; picks the need of a pair | strand opener |
| `aivo.social-studies.K.one-choice-at-a-time` | `...aivo.economics.k.one-choice-at-a-time` | aivo | K | economics | (none, EP) | moves name card to one activity; points to the given-up one | strand opener |
| `aivo.social-studies.K.count-tokens-to-buy` | `...aivo.economics.k.count-tokens-to-buy` | aivo | K | economics | (none, EP) | counts 1-3 tokens to posted price; pays two different prices correctly | strand opener |
| `c3.k2.D2.Eco.2` | `...c3.d2-eco-2-k-2` | D2.Eco.2.K-2 | K | economics | one-choice-at-a-time | names one gain + one give-up of a choice; sorts outcomes happy-side/hard-side | |
| `c3.k2.D2.Eco.3` | `...c3.d2-eco-3-k-2` | D2.Eco.3.K-2 | K | economics | match-school-helpers | matches workers to tools and learned skills; names one thing a worker learned | |
| `c3.k2.D2.Eco.4` | `...c3.d2-eco-4-k-2` | D2.Eco.4.K-2 | K | economics | Eco.3 | sorts products made-here/elsewhere; names one local job and its product | sme_accuracy: "local" examples are classroom-synthetic; district should localize |
| `c3.k2.D2.Eco.5` | `...c3.d2-eco-5-k-2` | D2.Eco.5.K-2 | K | economics | count-tokens-to-buy | points to price tags; picks the more expensive of two | |
| `c3.k2.D2.Eco.6` | `...c3.d2-eco-6-k-2` | D2.Eco.6.K-2 | K | economics | where-money-comes-from | matches working to pay, not-working to no pay; acts out a job for tokens | |
| `c3.k2.D2.Eco.7` | `...c3.d2-eco-7-k-2` | D2.Eco.7.K-2 | K | economics | Eco.3 | points to bought inputs in picture recipe; sorts maker-pays vs maker-gets | |
| `c3.k2.D2.Eco.10` | `...c3.d2-eco-10-k-2` | D2.Eco.10.K-2 | K | economics | spend-save-jars | tells why the story child keeps tokens; points to what saver can do later | |
| `c3.k2.D2.Eco.9` | `...c3.d2-eco-9-k-2` | D2.Eco.9.K-2 | K | economics | Eco.10 | picks the bank as the safe place in a story; acts out class-bank deposit/withdrawal | K framing limited to "safe-keeping until needed"; lending role deferred to 3-5 |
| `c3.k2.D2.Eco.12` | `...c3.d2-eco-12-k-2` | D2.Eco.12.K-2 | K | economics | Civ.5 | sorts family-buys vs town-provides; matches service to who can use it | |
| `c3.k2.D2.Eco.13` | `...c3.d2-eco-13-k-2` | D2.Eco.13.K-2 | K | economics | Eco.3 | sorts tools-and-machines vs things-people-learn; names one tool + one practiced skill | |
| `c3.k2.D2.Eco.14` | `...c3.d2-eco-14-k-2` | D2.Eco.14.K-2 | K | economics | Eco.4 | shows two-place swap with arrows/cards; names one thing not grown here | |
| `c3.k2.D2.Eco.15` | `...c3.d2-eco-15-k-2` | D2.Eco.15.K-2 | K | economics | Eco.14 | sorts far-away vs near-us products; places in/out arrows on simple map | sme_accuracy: example products are region-dependent; kept generic |
| `aivo.social-studies.K.where-money-comes-from` | `...aivo.personal-finance.k.where-money-comes-from` | aivo | K | personal-finance | (none, EP) | matches gift/chores/allowance cards; tells one way a story child got money | strand opener |
| `aivo.social-studies.K.spend-save-jars` | `...aivo.personal-finance.k.spend-save-jars` | aivo | K | personal-finance | where-money-comes-from | places tokens in spend/save jar; points to the jar that reaches a bigger item | |
| `aivo.social-studies.K.classroom-map-cards` | `...aivo.geography-in-social-studies.k.classroom-map-cards` | aivo | K | geography-in-social-studies | (none, EP) | places area cards on classroom map; points to own spot on map | strand opener |
| `aivo.social-studies.K.land-water-sort` | `...aivo.geography-in-social-studies.k.land-water-sort` | aivo | K | geography-in-social-studies | (none, EP) | sorts scenes to land/water boards; points to both parts in one photo | strand opener |
| `aivo.social-studies.K.walk-the-route` | `...aivo.geography-in-social-studies.k.walk-the-route` | aivo | K | geography-in-social-studies | classroom-map-cards | follows picture-map route checking landmarks; points to next landmark first | |
| `c3.k2.D2.Geo.3` | `...c3.d2-geo-3-k-2` | D2.Geo.3.K-2 | K | geography-in-social-studies | land-water-sort | points to land/water on globe; tells one thing a picture map shows | |
| `c3.k2.D2.Geo.4` | `...c3.d2-geo-4-k-2` | D2.Geo.4.K-2 | K | geography-in-social-studies | Geo.3 | matches clothing/activities to weather; tells one hot/cold-place difference | |
| `c3.k2.D2.Geo.5` | `...c3.d2-geo-5-k-2` | D2.Geo.5.K-2 | K | geography-in-social-studies | Geo.3 | points to people-made changes in before/after; sorts people-made vs weather-made | |
| `c3.k2.D2.Geo.6` | `...c3.d2-geo-6-k-2` | D2.Geo.6.K-2 | K | geography-in-social-studies | Geo.3 | selects land/weather/activity cards for one place; links food or clothing to environment | |
| `c3.k2.D2.Geo.7` | `...c3.d2-geo-7-k-2` | D2.Geo.7.K-2 | K | geography-in-social-studies | Geo.6 | traces how a familiar item travels; names one reason people move/visit | |
| `c3.k2.D2.Geo.8` | `...c3.d2-geo-8-k-2` | D2.Geo.8.K-2 | K | geography-in-social-studies | Geo.6 | matches need-meeting pictures to city/country; near vs far sources with supports | |
| `c3.k2.D2.Geo.9` | `...c3.d2-geo-9-k-2` | D2.Geo.9.K-2 | K | geography-in-social-studies | Geo.6 | matches jobs to land/water scenes; tells why a job fits one place only | |
| `c3.k2.D2.Geo.10` | `...c3.d2-geo-10-k-2` | D2.Geo.10.K-2 | K | geography-in-social-studies | Geo.5 | orders same-place pictures over time; points to new vs unchanged | |
| `c3.k2.D2.Geo.11` | `...c3.d2-geo-11-k-2` | D2.Geo.11.K-2 | K | geography-in-social-studies | Geo.7 | marks product origin on world map (read-aloud support); matches items to origins | |
| `c3.k2.D2.Geo.12` | `...c3.d2-geo-12-k-2` | D2.Geo.12.K-2 | K | geography-in-social-studies | Geo.4 | points to what people lost after storm/flood; matches helpers/supplies to needs | sme_accuracy: disaster content kept gentle for K (losses + helpers, no casualties) |
| `aivo.social-studies.K.first-next-last-year` | `...aivo.history.k.first-next-last-year` | aivo | K | history | (none, EP) | orders 3 school-year pictures with first/next/last; inserts a new event | strand opener |
| `aivo.social-studies.K.long-ago-today-objects` | `...aivo.history.k.long-ago-today-objects` | aivo | K | history | (none, EP) | sorts object pairs long-ago/today; points to long-ago partner of modern object | strand opener |
| `aivo.social-studies.K.celebration-match` | `...aivo.history.k.celebration-match` | aivo | K | history | (none, EP) | matches celebrations to one practice each; shows one own-family/class practice | examples generic (candles, flags, lanterns); no culture named as exotic |
| `c3.k2.D2.His.3` | `...c3.d2-his-3-k-2` | D2.His.3.K-2 | K | history | question-card-pick | asks/selects question about a figure's actions; uses who/what/why starters | |
| `c3.k2.D2.His.4` | `...c3.d2-his-4-k-2` | D2.His.4.K-2 | K | history | long-ago-today-objects | tells then-child vs now-child view of a task; matches then/now reaction cards | |
| `c3.k2.D2.His.6` | `...c3.d2-his-6-k-2` | D2.His.6.K-2 | K | history | His.4 | finds one shared detail in two tellings; finds one differing detail | |
| `c3.k2.D2.His.9` | `...c3.d2-his-9-k-2` | D2.His.9.K-2 | K | history | photo-drawing-sort | sorts sources into photos/objects/writings; picks past-teaching items from mixed set | |
| `c3.k2.D2.His.10` | `...c3.d2-his-10-k-2` | D2.His.10.K-2 | K | history | His.9 | tells one thing an old photo shows; matches source to the question it answers | |
| `c3.k2.D2.His.11` | `...c3.d2-his-11-k-2` | D2.His.11.K-2 | K | history | His.9 | points to name/date/place on labeled source; picks the older of two by date | |
| `c3.k2.D2.His.12` | `...c3.d2-his-12-k-2` | D2.His.12.K-2 | K | history | His.9 | asks/selects question about a source; picks the question the source could answer | |
| `c3.k2.D2.His.14` | `...c3.d2-his-14-k-2` | D2.His.14.K-2 | K | history | first-next-last-year | offers one possible reason for story event; matches cause-effect pairs | |
| `c3.k2.D2.His.16` | `...c3.d2-his-16-k-2` | D2.His.16.K-2 | K | history | His.14 | picks clue-supported reason of two and shows the clue; sorts reasons makes-sense/doesn't-fit | |
| `aivo.social-studies.K.question-card-pick` | `...aivo.inquiry-and-sources.k.question-card-pick` | aivo | K | inquiry-and-sources | (none, EP) | picks who/what/where card for mystery object; asks/plays it and waits | strand opener |
| `aivo.social-studies.K.look-and-tally` | `...aivo.inquiry-and-sources.k.look-and-tally` | aivo | K | inquiry-and-sources | (none, EP) | one tally per found item; counts tallies to answer class question | strand opener |
| `aivo.social-studies.K.photo-drawing-sort` | `...aivo.inquiry-and-sources.k.photo-drawing-sort` | aivo | K | inquiry-and-sources | (none, EP) | sorts photo vs drawing; points to the kind showing a real moment | strand opener |
| `c3.k2.D1.Q2` | `...c3.d1-2-k-2` | D1.2.K-2 | K | inquiry-and-sources | question-card-pick | selects topic board for big question; points to on-topic picture | in-graph prereq used; the band's D1.1 skill lives in attested `c3-social-studies-k2` |
| `c3.k2.D1.Q3` | `...c3.d1-3-k-2` | D1.3.K-2 | K | inquiry-and-sources | D1.Q2 | picks fact cards that belong with small question; tells one known fact | |
| `c3.k2.D1.Q4` | `...c3.d1-4-k-2` | D1.4.K-2 | K | inquiry-and-sources | D1.Q3 | sorts questions helps/different-topic; places small questions under the big one | |
| `c3.k2.D1.Q5` | `...c3.d1-5-k-2` | D1.5.K-2 | K | inquiry-and-sources | D1.Q4, photo-drawing-sort | matches question cards to source kinds; picks helpful source and says why | |
| `c3.k2.D3.Src.2` | `...c3.d3-2-k-2` | D3.2.K-2 | K | inquiry-and-sources | photo-drawing-sort | sorts statements really-happened vs someone's-feeling; marks fact/opinion | |
| `c3.k2.D4.Com.2` | `...c3.d4-2-k-2` | D4.2.K-2 | K | inquiry-and-sources | look-and-tally | explains finding with ordered steps; removes off-topic card | |
| `c3.k2.D4.Com.3` | `...c3.d4-3-k-2` | D4.3.K-2 | K | inquiry-and-sources | D4.Com.2 | presents claim + reason in chosen format (drawing/spoken/AAC/slide); points to the reason | |
| `c3.k2.D4.Com.4` | `...c3.d4-4-k-2` | D4.4.K-2 | K | inquiry-and-sources | question-card-pick | asks "how do you know" about peer claim; answers by pointing to own evidence | |
| `c3.k2.D4.Com.5` | `...c3.d4-5-k-2` | D4.5.K-2 | K | inquiry-and-sources | D4.Com.2 | asks about a missing step; answers what-happened-next from own sequence | |
| `c3.k2.D4.Act.6` | `...c3.d4-6-k-2` | D4.6.K-2 | K | inquiry-and-sources | Civ.14 | matches problems to people working on them; names one bigger-than-school problem + helper | |
| `c3.k2.D4.Act.7` | `...c3.d4-7-k-2` | D4.7.K-2 | K | inquiry-and-sources | D4.Act.6 | proposes one kid-sized action; matches problems to fitting actions | |
| `c3.k2.D4.Act.8` | `...c3.d4-8-k-2` | D4.8.K-2 | K | inquiry-and-sources | Civ.11 | listens, shows agree/disagree, votes; states decision + one step that helped | |

### Open flags for the SME — grade K

- **Id convention for D3/D4:** D3.1-2 → `D3.Src.n`, D3.3-4 → `D3.Evi.n`
  (grades 3/6), D4.1-5 → `D4.Com.n`, D4.6-8 → `D4.Act.n`, matching the
  attested `c3-social-studies-*` and `c3-social-studies-9-12` spellings.
- Aivo-scope K skills are genuine strand openers (`entryPoint: true`
  without a cross-graph caveat): they assume no prior social-studies
  skill anywhere.
- `c3.k2.D1.Q2` would naturally follow D1.1.K-2, whose skill lives in
  the attested `c3-social-studies-k2` graph; it instead chains from the
  in-graph `question-card-pick` foundation (honest but weaker).
- Cross-sub-domain prerequisites are used where the dependency is real
  (e.g. `D2.Eco.12` ← `D2.Civ.5` for government-provided services;
  `D4.Act.6` ← `D2.Civ.14`); an SME should confirm these orderings
  don't fight district pacing.

## Grades 1-2

Scope: the 28 social-studies universe entries with grade 1 or 2 — all
Aivo-scope (C3 bands the whole K-2 span; these rows are Aivo-native
content knowledge). 28 new draft skills, empty frameworkRefs, in
`k12w1-social-studies-k-8`. No existing-skill completions in this slice.
All prerequisites chain to grade-K skills in the same graph (none are
entry points).

### New draft skills — expansion graph `k12w1-social-studies-k-8`

Universe entry column abbreviates `u.social-studies.aivo.<subDomain>.<grade>.`.

| skill id | universe entry (slug) | grade | subDomain | prerequisites | evidence (abbrev.) | flags/notes |
|---|---|---|---|---|---|---|
| `aivo.social-studies.1.helpers-solve-problems` | helpers-solve-problems | 1 | civics | K.match-school-helpers | matches helpers to solved problems; picks helper for new problem | |
| `aivo.social-studies.1.match-rule-reasons` | match-rule-reasons | 1 | civics | c3.k2.D2.Civ.3 | matches rules to safe/fair reason cards; gives reason for a new rule | |
| `aivo.social-studies.1.sort-setting-rules` | sort-setting-rules | 1 | civics | c3.k2.D2.Civ.12 | sorts rules to home/school/playground; names a rule that changes between places | |
| `aivo.social-studies.1.goods-services-sort` | goods-services-sort | 1 | economics | c3.k2.D2.Eco.3 | sorts goods vs services, ≤1 mix-up; labels new card with why | |
| `aivo.social-studies.1.producer-consumer-tag` | producer-consumer-tag | 1 | economics | 1.goods-services-sort | labels producers/consumers in scenes; shows what each makes or uses | |
| `aivo.social-studies.1.spend-three-tokens` | spend-three-tokens | 1 | economics | K.count-tokens-to-buy, K.one-choice-at-a-time | spends 3 tokens among 5 items without going over; names a given-up item | |
| `aivo.social-studies.1.my-places-map` | my-places-map | 1 | geography-in-social-studies | K.classroom-map-cards | marks home/school/+1 on neighborhood map; shows two closest marks | |
| `aivo.social-studies.1.map-key-symbols` | map-key-symbols | 1 | geography-in-social-studies | 1.my-places-map | matches 3 symbols to real-place photos via key; points to key when asked | |
| `aivo.social-studies.1.hot-cold-places-sort` | hot-cold-places-sort | 1 | geography-in-social-studies | c3.k2.D2.Geo.4 | sorts clothing/houses to hot/cold boards; packs for a named place | |
| `aivo.social-studies.1.personal-timeline-three` | personal-timeline-three | 1 | history | K.first-next-last-year | builds 3-dated-event personal timeline; points to earliest/latest | |
| `aivo.social-studies.1.school-then-now` | school-then-now | 1 | history | K.long-ago-today-objects | sorts school-life pictures then/now; names one difference | |
| `aivo.social-studies.1.biography-story-strip` | biography-story-strip | 1 | history | 1.personal-timeline-three | sequences read-aloud biography on 3-picture strip; first vs last | |
| `aivo.social-studies.1.needs-first-shopping` | needs-first-shopping | 1 | personal-finance | K.sort-needs-wants, 1.spend-three-tokens | buys all needs before wants within 5 tokens; points to skipped want | |
| `aivo.social-studies.1.save-toward-goal` | save-toward-goal | 1 | personal-finance | K.spend-save-jars | adds saved tokens to chart until goal; tells tokens still needed | |
| `aivo.social-studies.2.match-government-services` | match-government-services | 2 | civics | c3.k2.D2.Eco.12 | matches local services to needs met; picks service for a described family | |
| `aivo.social-studies.2.fair-solution-script` | fair-solution-script | 2 | civics | c3.k2.D2.Civ.10 | states the problem (sentence or symbols); offers fair fix and checks agreement | |
| `aivo.social-studies.2.class-civic-project` | class-civic-project | 2 | civics | c3.k2.D4.Act.7 | completes one small civic act in a team; shows before/after change | |
| `aivo.social-studies.2.jobs-earn-income` | jobs-earn-income | 2 | economics | c3.k2.D2.Eco.6, 1.goods-services-sort | matches jobs to what each sells; shows pay via earn-and-spend chain | |
| `aivo.social-studies.2.farm-to-table-sequence` | farm-to-table-sequence | 2 | economics | 1.producer-consumer-tag | sequences farm→truck→store→home; names worker at each step | |
| `aivo.social-studies.2.barter-vs-money` | barter-vs-money | 2 | economics | 1.spend-three-tokens | acts out barter and money trades; names one problem money fixes | |
| `aivo.social-studies.2.grid-map-directions` | grid-map-directions | 2 | geography-in-social-studies | 1.map-key-symbols | follows 2-step compass directions on grid; gives next direction to partner | |
| `aivo.social-studies.2.nested-maps-locate` | nested-maps-locate | 2 | geography-in-social-studies | 1.my-places-map | points out town/state/country across zooming maps; orders by area | |
| `aivo.social-studies.2.community-types-sort` | community-types-sort | 2 | geography-in-social-studies | c3.k2.D2.Geo.8 | sorts features to urban/suburban/rural; adds own card with why | |
| `aivo.social-studies.2.three-generation-timeline` | three-generation-timeline | 2 | history | 1.personal-timeline-three | three-generation timeline, one story/artifact each; places named artifact | family OR community framing kept (not all learners have three known family generations) |
| `aivo.social-studies.2.task-across-time` | task-across-time | 2 | history | 1.school-then-now | compares one chore across two periods; names the changing tool/invention | |
| `aivo.social-studies.2.local-landmark-story` | local-landmark-story | 2 | history | c3.k2.D2.His.10 | identifies what a landmark honors (fact card provided); states one fact | assessment items must use synthetic landmarks, not real local ones |
| `aivo.social-studies.2.cheaper-choice` | cheaper-choice | 2 | personal-finance | 1.spend-three-tokens | picks cheaper of two similar items; states tokens saved | |
| `aivo.social-studies.2.ten-day-savings-chart` | ten-day-savings-chart | 2 | personal-finance | 1.save-toward-goal | marks daily progress on 10-day chart; mid-point on-track check | |
