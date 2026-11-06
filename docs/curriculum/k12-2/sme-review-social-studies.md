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
6 in `social-studies-k12-depth`), 73 new draft skills (56 C3-backed,
of which 2 are scope-remainder variants of attested skills,
17 Aivo-scope with empty frameworkRefs) in the new expansion graph
`k12w1-social-studies-k-8`
(`packages/skill-graphs/src/seeds/k12w1-social-studies-k-8.ts`).

### Skills completed in existing (attested) graphs — annotation fields only

No id, title, description, frameworkRefs or prerequisites were changed.
`EP` = `entryPoint: true`. Evidence statements abbreviated.

| skill id | universe entries | code | grade | subDomain | prerequisites | evidence (abbrev.) | flags/notes |
|---|---|---|---|---|---|---|---|
| `c3.k2.D1.Q1` | `u.social-studies.c3.d1-1-k-2` | D1.1.K-2 | K | inquiry-and-sources | (none, EP) | asks/selects big question + personal reason; picks the question they most want answered | strand opener |
| `c3.k2.D3.Src.1` | `u.social-studies.c3.d3-1-k-2` | D3.1.K-2 | K | inquiry-and-sources | c3.k2.D2.His.1 | finds one helpful piece of info in a provided source; tells/shows one thing the source teaches about long ago | **scope_conflict**: source selection guided by origin exceeds the attested single-source description; moved to remainder `c3.k2.D3.Src.1.pick-the-source` |
| `c3.k2.D4.Com.1` | `u.social-studies.c3.d4-1-k-2` | D4.1.K-2 | K | inquiry-and-sources | c3.k2.D3.Src.1 | states/selects claim with one reason; pairs reason cards to claims | |
| `c3.depth.1.His.1` | `u.social-studies.c3.d2-his-1-k-2` | D2.His.1.K-2 | K | history | (none, EP) | orders 3+ event cards on timeline; shows first and last | strand opener; skill sits at gradeBand 1 covering the K-grade band entry |
| `c3.depth.1.Geo.1` | `u.social-studies.c3.d2-geo-1-k-2` | D2.Geo.1.K-2 | K | geography-in-social-studies | (none, EP) | draws/builds simple map, 3+ features; places picture labels on matching spots | strand opener; gradeBand 1 |
| `c3.depth.1.Eco.1` | `u.social-studies.c3.d2-eco-1-k-2` | D2.Eco.1.K-2 | K | economics | (none, EP) | acts out sharing/turn-taking when items are scarce; tells why a choice was needed | strand opener; gradeBand 1 |
| `c3.depth.2.Civ.1` | `u.social-studies.c3.d2-civ-1-k-2` | D2.Civ.1.K-2 | K | civics | (none, EP) | matches authority figures to responsibilities; shows who to go to for a problem | strand opener; gradeBand 2 |
| `c3.depth.2.His.2` | `u.social-studies.c3.d2-his-2-k-2` | D2.His.2.K-2 | K | history | c3.depth.1.His.1 | sorts then/now pairs and names a difference; names one thing unchanged | gradeBand 2 |
| `c3.depth.2.Geo.2` | `u.social-studies.c3.d2-geo-2-k-2` | D2.Geo.2.K-2 | K | geography-in-social-studies | c3.depth.1.Geo.1 | uses simple map or globe to tell/show two things about a named place; points to near + far places and names a feature of each | gradeBand 2; **scope_conflict**: photograph modality exceeds the attested maps-and-globes description; moved to remainder `c3.depth.2.Geo.2.photographs` |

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
| `c3.depth.2.Geo.2.photographs` | `...c3.d2-geo-2-k-2` | D2.Geo.2.K-2 | K | geography-in-social-studies | Geo.3 | matches photos to their map locations; tells/shows what the photo adds beyond the map | scope-remainder of attested c3.depth.2.Geo.2 (photograph modality) |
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
| `c3.k2.D3.Src.1.pick-the-source` | `...c3.d3-1-k-2` | D3.1.K-2 | K | inquiry-and-sources | photo-drawing-sort | picks the on-topic source of two after hearing what each is; shows/tells why it fits by kind or maker | scope-remainder of attested c3.k2.D3.Src.1 (selection guided by origin) |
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
- **scope_conflict trims (adversarial-review pass):** the `c3.k2.D3.Src.1`
  and `c3.depth.2.Geo.2` annotations initially stretched evidence beyond
  their attested descriptions (source selection guided by origin;
  photograph modality). Both evidence sets were trimmed to the attested
  scope and the stretched portions moved to the remainder drafts
  `c3.k2.D3.Src.1.pick-the-source` and `c3.depth.2.Geo.2.photographs`;
  both skills of each pair list the shared entry.
- **AAC description pass (adversarial-review pass):** ~16 K/grade-1
  descriptions that carried tell/name/ask-only verbs were reworded to
  include a low-verbal alternative (point, show, sort, match, pick,
  device); evidence statements were already modality-neutral.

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

## Grade 3

Scope: the 87 social-studies universe entries with grade 3 (the C3 3-5
band sits at the band start). 10 existing skills in
`c3-social-studies-3-8` completed (annotation fields only), 82 new
draft skills (63 C3-coded, 15 Aivo-scope, 4 scope-remainder variants)
in `k12w1-social-studies-k-8`. Grade-3 C3 skills chain to their K-2
counterparts inside the expansion graph wherever the counterpart lives
there (the band-start chaining the conventions call for).

### Scope decisions on matched existing skills (grade-3 band)

| entry / code | existing skill | decision | reason |
|---|---|---|---|
| `d1-1-3-5` D1.1.3-5 | `c3.3.D1.Q1` | annotate | Skill asks focused community questions; evidence adds the entry's "matters to others" element — **scope_stretch** flagged below. |
| `d2-civ-2-3-5` D2.Civ.2.3-5 | `c3.5.D2.Civ.2` | annotate | Rights/responsibilities description honestly carries "what responsible participation implies for individuals". |
| `d2-civ-6-3-5` D2.Civ.6.3-5 | `c3.3.D2.Civ.6` | annotate + remainder | Description teaches community jobs/leader selection; the entry's benefits-and-challenges-of-working-together analysis is the new `c3.3.D2.Civ.6.benefits-challenges` (**scope_conflict**). |
| `d2-eco-1-3-5` D2.Eco.1.3-5 | `c3.4.D2.Eco.1` | annotate | "How they decide" is honestly evidenced as benefit-cost comparison. |
| `d2-geo-2-3-5` D2.Geo.2.3-5 | `c3.3.D2.Geo.2` | annotate + remainder | Description is map-reading only; satellite-image/photo work relating location to environment is the new `c3.3.D2.Geo.2.images` (**scope_conflict**). |
| `d2-geo-6-3-5` D2.Geo.6.3-5 | `c3.4.D2.Geo.6` | annotate + remainder | Description covers environmental settlement reasons; cultural pull factors are the new `c3.3.D2.Geo.6.cultural-reasons` (**scope_conflict**). |
| `d2-his-1-3-5` D2.His.1.3-5 | `c3.3.D2.His.1`, `c3.5.D2.His.3` | annotate both + remainder | Both carry the code and honestly sequence; the entry's compare-simultaneous-developments part is the new `c3.3.D2.His.1.parallel-timelines` (**scope_conflict**). |
| `d2-his-4-3-5` D2.His.4.3-5 | `c3.4.D2.His.2` | annotate | Compare-perspectives description matches the entry. |
| `d3-1-3-5` D3.1.3-5 | `c3.5.D3.Src.1` | annotate | Source selection/bias description honestly covers gathering guided by origin. |

### Skills completed in existing (attested) graphs — annotation fields only

| skill id | universe entries | code | grade | subDomain | prerequisites | evidence (abbrev.) | flags/notes |
|---|---|---|---|---|---|---|---|
| `c3.3.D1.Q1` | `...d1-1-3-5` | D1.1.3-5 | 3 | inquiry-and-sources | (none, EP) | focused community question; why peers/adults would care | graph_local_entry_point; **scope_stretch** (matters-to-others beyond attested description) |
| `c3.3.D2.His.1` | `...d2-his-1-3-5` | D2.His.1.3-5 | 3 | history | (none, EP) | orders community changes, marks continuity; dates one change | graph_local_entry_point |
| `c3.3.D2.Geo.2` | `...d2-geo-2-3-5` | D2.Geo.2.3-5 | 3 | geography-in-social-studies | (none, EP) | key/scale/compass to describe location; answers location questions | graph_local_entry_point |
| `c3.3.D2.Civ.6` | `...d2-civ-6-3-5` | D2.Civ.6.3-5 | 3 | civics | (none, EP) | community jobs + shared needs; how leaders are chosen | graph_local_entry_point; scope_conflict (see remainder) |
| `c3.4.D2.His.2` | `...d2-his-4-3-5` | D2.His.4.3-5 | 3 | history | c3.3.D2.His.1 | retells event from two viewpoints; explains why views differ | |
| `c3.4.D2.Geo.6` | `...d2-geo-6-3-5` | D2.Geo.6.3-5 | 3 | geography-in-social-studies | c3.3.D2.Geo.2 | explains settlement near river/coast/pass; predicts settled site with reason | scope_conflict (see remainder) |
| `c3.4.D2.Eco.1` | `...d2-eco-1-3-5` | D2.Eco.1.3-5 | 3 | economics | (none, EP) | benefit + cost listed per option; decision by comparison | graph_local_entry_point |
| `c3.5.D2.His.3` | `...d2-his-1-3-5` | D2.His.1.3-5 | 3 | history | c3.4.D2.His.2 | early-American timeline with era labels; which development came first | |
| `c3.5.D2.Civ.2` | `...d2-civ-2-3-5` | D2.Civ.2.3-5 | 3 | civics | c3.3.D2.Civ.6 | rights + paired responsibilities with examples; matches scenarios | |
| `c3.5.D3.Src.1` | `...d3-1-3-5` | D3.1.3-5 | 3 | inquiry-and-sources | c3.3.D1.Q1 | sorts sources helps/doesn't-help; maker+date affects trust | |

### New draft skills — expansion graph `k12w1-social-studies-k-8`

Universe entries abbreviate `u.social-studies.`; `k2.X` prerequisites are
`c3.k2.X`, bare `3.X` are `c3.3.X`, `aivo:` prefixes are
`aivo.social-studies.`.

| skill id | universe entry | code | subDomain | prerequisites | evidence (abbrev.) | flags/notes |
|---|---|---|---|---|---|---|
| `aivo.social-studies.3.community-decisions` | `aivo...3.community-decisions` | aivo | civics | k2.D2.Civ.11 | describes vote/meeting/council example; who had a say, how decided | |
| `aivo.social-studies.3.laws-prevent-harm` | `aivo...3.laws-prevent-harm` | aivo | civics | aivo:1.match-rule-reasons | pairs 3 laws with prevented harms; why law kept despite inconvenience | |
| `aivo.social-studies.3.three-branches-jobs` | `aivo...3.three-branches-jobs` | aivo | civics | k2.D2.Civ.5 | matches branches to makes/carries-out/interprets; sorts example actions | |
| `c3.3.D2.Civ.1` | `...d2-civ-1-3-5` | D2.Civ.1.3-5 | civics | k2.D2.Civ.5 | sorts duties for mayor/governor/judge; power one has that another lacks | |
| `c3.3.D2.Civ.3` | `...d2-civ-3-3-5` | D2.Civ.3.3-5 | civics | k2.D2.Civ.3 | origin+purpose of rule and law; constitutional idea → protecting scenario | |
| `c3.3.D2.Civ.4` | `...d2-civ-4-3-5` | D2.Civ.4.3-5 | civics | k2.D2.Civ.3 | duty created + freedom protected per rule; drafts fair rule, labels both | |
| `c3.3.D2.Civ.5` | `...d2-civ-5-3-5` | D2.Civ.5.3-5 | civics | k2.D2.Civ.5 | labels local/state/national jobs; compares leader selection in two systems | |
| `c3.3.D2.Civ.6.benefits-challenges` | `...d2-civ-6-3-5` | D2.Civ.6.3-5 | civics | k2.D2.Civ.6 | benefit of group work; challenge + how members handle it | scope-remainder of attested c3.3.D2.Civ.6 |
| `c3.3.D2.Civ.7` | `...d2-civ-7-3-5` | D2.Civ.7.3-5 | civics | k2.D2.Civ.7 | role-keeping + crediting others in group task; names virtue shown | |
| `c3.3.D2.Civ.8` | `...d2-civ-8-3-5` | D2.Civ.8.3-5 | civics | k2.D2.Civ.8 | matches equality/liberty/common-good to scenarios; which principle a rule serves | |
| `c3.3.D2.Civ.9` | `...d2-civ-9-3-5` | D2.Civ.9.3-5 | civics | k2.D2.Civ.9 | restates peer point before adding own; options+reasons before vote | |
| `c3.3.D2.Civ.10` | `...d2-civ-10-3-5` | D2.Civ.10.3-5 | civics | k2.D2.Civ.10 | own position + value behind it; believable value behind other position | |
| `c3.3.D2.Civ.11` | `...d2-civ-11-3-5` | D2.Civ.11.3-5 | civics | k2.D2.Civ.11 | who-decides-how chart for class/school/town; why town is more formal | |
| `c3.3.D2.Civ.12` | `...d2-civ-12-3-5` | D2.Civ.12.3-5 | civics | k2.D2.Civ.12 | law → behavior change; residents → rule change | |
| `c3.3.D2.Civ.13` | `...d2-civ-13-3-5` | D2.Civ.13.3-5 | civics | 3.D2.Civ.12 | orders policy-story steps; names problem a policy targeted | |
| `c3.3.D2.Civ.14` | `...d2-civ-14-3-5` | D2.Civ.14.3-5 | civics | k2.D2.Civ.14 | historical + current organizing example; names method used | |
| `aivo.social-studies.3.price-up-or-down` | `aivo...3.price-up-or-down` | aivo | economics | k2.D2.Eco.5 | predicts rise/fall with shortage/surplus reason; sorts scenario cards | |
| `aivo.social-studies.3.three-resource-types` | `aivo...3.three-resource-types` | aivo | economics | k2.D2.Eco.13 | natural/human/capital for one product; sorts cards for second product | |
| `aivo.social-studies.3.why-people-trade` | `aivo...3.why-people-trade` | aivo | economics | k2.D2.Eco.14 | explains game trade via what each makes best; predicts no-trade outcome | |
| `c3.3.D2.Eco.2` | `...d2-eco-2-3-5` | D2.Eco.2.3-5 | economics | k2.D2.Eco.2 | labels incentives positive/negative; which choice pushed toward | |
| `c3.3.D2.Eco.3` | `...d2-eco-3-3-5` | D2.Eco.3.3-5 | economics | aivo:3.three-resource-types | human/physical capital + natural resource for a business; hardest to replace | |
| `c3.3.D2.Eco.4` | `...d2-eco-4-3-5` | D2.Eco.4.3-5 | economics | aivo:3.why-people-trade | why baker buys flour; specialization example + reliance on others | |
| `c3.3.D2.Eco.5` | `...d2-eco-5-3-5` | D2.Eco.5.3-5 | economics | aivo:2.barter-vs-money | two barter problems money fixes; steps saved in money version | |
| `c3.3.D2.Eco.6` | `...d2-eco-6-3-5` | D2.Eco.6.3-5 | economics | 3.D2.Eco.3 | training → output/earnings; matches learning investments to abilities | |
| `c3.3.D2.Eco.7` | `...d2-eco-7-3-5` | D2.Eco.7.3-5 | economics | k2.D2.Eco.7 | computes simple profit/loss; predicts restocking from result | |
| `c3.3.D2.Eco.8` | `...d2-eco-8-3-5` | D2.Eco.8.3-5 | economics | 3.D2.Eco.2 | names helped/harmed bystanders; sorts neighbor benefits vs costs | |
| `c3.3.D2.Eco.9` | `...d2-eco-9-3-5` | D2.Eco.9.3-5 | economics | k2.D2.Eco.9 | matches bank/credit union/insurer to service; picks institution for need | |
| `c3.3.D2.Eco.10` | `...d2-eco-10-3-5` | D2.Eco.10.3-5 | economics | aivo:3.bank-savings-grow | explains 5% for saver and borrower; computes one-year interest | |
| `c3.3.D2.Eco.11` | `...d2-eco-11-3-5` | D2.Eco.11.3-5 | economics | aivo:3.price-up-or-down | matches inflation/deflation/unemployment to plain language; family effect | |
| `c3.3.D2.Eco.12` | `...d2-eco-12-3-5` | D2.Eco.12.3-5 | economics | k2.D2.Eco.12 | traces taxes → funded service; what unfunded if tax disappears | |
| `c3.3.D2.Eco.13` | `...d2-eco-13-3-5` | D2.Eco.13.3-5 | economics | k2.D2.Eco.13 | output comparison shovel vs blower; training-only productivity example | |
| `c3.3.D2.Eco.14` | `...d2-eco-14-3-5` | D2.Eco.14.3-5 | economics | k2.D2.Eco.14 | maps countries behind one product; what each loses if trade stops | |
| `c3.3.D2.Eco.15` | `...d2-eco-15-3-5` | D2.Eco.15.3-5 | economics | 3.D2.Eco.14 | names gaining group + squeezed group in trade story; one sentence each | |
| `aivo.social-studies.3.bank-savings-grow` | `aivo...3.bank-savings-grow` | aivo | personal-finance | aivo:2.ten-day-savings-chart | adds simple interest twice, records balance; where extra came from | |
| `aivo.social-studies.3.first-budget` | `aivo...3.first-budget` | aivo | personal-finance | aivo:1.needs-first-shopping | spend/save/share budget totals allowance; rebalances after surprise | |
| `aivo.social-studies.3.ways-to-pay` | `aivo...3.ways-to-pay` | aivo | personal-finance | k2.D2.Eco.9 | acts out cash vs card with money source; card is not extra money | |
| `aivo.social-studies.3.continents-oceans-locate` | `aivo...3.continents-oceans-locate` | aivo | geography-in-social-studies | aivo:2.nested-maps-locate | locates 7 continents + 5 oceans unlabeled; continent+ocean of mystery point | |
| `aivo.social-studies.3.environment-use-compare` | `aivo...3.environment-use-compare` | aivo | geography-in-social-studies | k2.D2.Geo.9 | compares farming valley vs fishing port; environmental reason for difference | |
| `aivo.social-studies.3.location-shapes-settlement` | `aivo...3.location-shapes-settlement` | aivo | geography-in-social-studies | k2.D2.Geo.9 | explains growth at river/harbor/crossroads from labeled map; points to feature | |
| `c3.3.D2.Geo.1` | `...d2-geo-1-3-5` | D2.Geo.1.3-5 | geography-in-social-studies | aivo:2.grid-map-directions | constructs map of unfamiliar place (title/key/compass); graphs place data | |
| `c3.3.D2.Geo.2.images` | `...d2-geo-2-3-5` | D2.Geo.2.3-5 | geography-in-social-studies | aivo:2.nested-maps-locate | matches satellite/ground images to map locations; location ↔ surroundings | scope-remainder of attested c3.3.D2.Geo.2 |
| `c3.3.D2.Geo.3` | `...d2-geo-3-3-5` | D2.Geo.3.3-5 | geography-in-social-studies | aivo:2.nested-maps-locate | picks right scale per question; describes feature at two scales | |
| `c3.3.D2.Geo.4` | `...d2-geo-4-3-5` | D2.Geo.4.3-5 | geography-in-social-studies | k2.D2.Geo.5 | foodways/building traditions shape land; two adaptations to similar environment | |
| `c3.3.D2.Geo.5` | `...d2-geo-5-3-5` | D2.Geo.5.3-5 | geography-in-social-studies | k2.D2.Geo.10 | environmental + cultural change from dated maps; likely reason with clue | |
| `c3.3.D2.Geo.6.cultural-reasons` | `...d2-geo-6-3-5` | D2.Geo.6.3-5 | geography-in-social-studies | aivo:3.location-shapes-settlement | cultural pull in settlement story; sorts environmental vs cultural reasons | scope-remainder of attested c3.4.D2.Geo.6 |
| `c3.3.D2.Geo.7` | `...d2-geo-7-3-5` | D2.Geo.7.3-5 | geography-in-social-studies | k2.D2.Geo.7 | why route follows valley/coast; cultural feature easing movement | |
| `c3.3.D2.Geo.8` | `...d2-geo-8-3-5` | D2.Geo.8.3-5 | geography-in-social-studies | aivo:3.location-shapes-settlement | predicts settlement from resource map; movement toward a resource | |
| `c3.3.D2.Geo.9` | `...d2-geo-9-3-5` | D2.Geo.9.3-5 | geography-in-social-studies | k2.D2.Geo.12 | damage + relocation/rebuilding from case; natural vs technological event | |
| `c3.3.D2.Geo.10` | `...d2-geo-10-3-5` | D2.Geo.10.3-5 | geography-in-social-studies | aivo:3.continents-oceans-locate | explains regional difference via equator/oceans/mountains; matches climate cards | |
| `c3.3.D2.Geo.11` | `...d2-geo-11-3-5` | D2.Geo.11.3-5 | geography-in-social-studies | 3.D2.Geo.5 | work change tied to environment (logging→tourism); maps old vs new clusters | |
| `c3.3.D2.Geo.12` | `...d2-geo-12-3-5` | D2.Geo.12.3-5 | geography-in-social-studies | 3.D2.Geo.9 | chains disaster → distant effect; names carrying connection | |
| `aivo.social-studies.3.cause-effect-chain` | `aivo...3.cause-effect-chain` | aivo | history | k2.D2.His.14 | three-link community-change chain; why middle link belongs | |
| `aivo.social-studies.3.community-change-timeline` | `aivo...3.community-change-timeline` | aivo | history | aivo:2.three-generation-timeline | places 4 community changes; life before vs after one change | |
| `aivo.social-studies.3.indigenous-nation-change` | `aivo...3.indigenous-nation-change` | aivo | history | 3.D2.His.2 | nation-specific daily life pre-contact; one change after contact, cited | **sme_accuracy**: region/nation-specific; items must name a real nation accurately, note nations continue today, no generic-"Indians" framing |
| `c3.3.D2.His.1.parallel-timelines` | `...d2-his-1-3-5` | D2.His.1.3-5 | history | aivo:3.community-change-timeline | two-row timeline same span; same-period vs one-row-only events | scope-remainder (simultaneous developments) |
| `c3.3.D2.His.2` | `...d2-his-2-3-5` | D2.His.2.3-5 | history | aivo:2.task-across-time | then/now chart for named period; one improvement + one trade-off | |
| `c3.3.D2.His.3` | `...d2-his-3-3-5` | D2.His.3.3-5 | history | k2.D2.His.3 | questions on pushers/resisters of change; answerable vs needs-more-sources | |
| `c3.3.D2.His.5` | `...d2-his-5-3-5` | D2.His.5.3-5 | history | k2.D2.His.4 | period beliefs explain reaction; matches statements to period conditions | |
| `c3.3.D2.His.6` | `...d2-his-6-3-5` | D2.His.6.3-5 | history | k2.D2.His.6 | maker's position ↔ included/omitted details; predicts third observer | |
| `c3.3.D2.His.9` | `...d2-his-9-3-5` | D2.His.9.3-5 | history | k2.D2.His.9 | source type per question with why; what each type reveals best | |
| `c3.3.D2.His.10` | `...d2-his-10-3-5` | D2.His.10.3-5 | history | k2.D2.His.10 | only-in-A / only-in-B / in-both facts; which source answers better | |
| `c3.3.D2.His.11` | `...d2-his-11-3-5` | D2.His.11.3-5 | history | k2.D2.His.11 | infers audience with cited clue; labels purpose for three sources | |
| `c3.3.D2.His.12` | `...d2-his-12-3-5` | D2.His.12.3-5 | history | k2.D2.His.12 | question two sources answer differently; which extra source settles it | |
| `c3.3.D2.His.13` | `...d2-his-13-3-5` | D2.His.13.3-5 | history | 3.D2.His.11 | usefulness checklist with verdict; ranks two sources, defends | |
| `c3.3.D2.His.14` | `...d2-his-14-3-5` | D2.His.14.3-5 | history | k2.D2.His.14, aivo:3.cause-effect-chain | cause-event-effect organizer with source backing; likely vs just-possible | |
| `c3.3.D2.His.16` | `...d2-his-16-3-5` | D2.His.16.3-5 | history | k2.D2.His.16 | claim + two supporting details; rejects non-supporting detail | |
| `c3.3.D2.His.17` | `...d2-his-17-3-5` | D2.His.17.3-5 | history | 3.D2.His.9 | one-sentence summary of secondary passage's claim; picks claim sentence | |
| `c3.3.D1.Q2` | `...d1-2-3-5` | D1.2.3-5 | inquiry-and-sources | k2.D1.Q2 | lists key concepts in question; names multi-reading concept | |
| `c3.3.D1.Q3` | `...d1-3-3-5` | D1.3.3-5 | inquiry-and-sources | k2.D1.Q3 | concept per supporting question; factual vs interpretive marking | |
| `c3.3.D1.Q4` | `...d1-4-3-5` | D1.4.3-5 | inquiry-and-sources | k2.D1.Q4 | contribution line per supporting question; names uncovered gap | |
| `c3.3.D1.Q5` | `...d1-5-3-5` | D1.5.3-5 | inquiry-and-sources | k2.D1.Q5 | two source types per question justified; predicts disagreement point | |
| `c3.3.D3.Src.2` | `...d3-2-3-5` | D3.2.3-5 | inquiry-and-sources | k2.D3.Src.2 | highlights facts vs opinions across sources; ranks credibility | |
| `c3.3.D3.Evi.3` | `...d3-3-3-5` | D3.3.3-5 | inquiry-and-sources | 3.D3.Src.2 | 3+ evidence notes from 2+ sources, tagged; crosses out irrelevant note | |
| `c3.3.D3.Evi.4` | `...d3-4-3-5` | D3.4.3-5 | inquiry-and-sources | 3.D3.Evi.3 | claim citing two notes; revises on conflicting evidence | |
| `c3.3.D4.Com.1` | `...d4-1-3-5` | D4.1.3-5 | inquiry-and-sources | 3.D3.Evi.4 | claim + 2 reasons tied to named sources; answers challenge via source | |
| `c3.3.D4.Com.2` | `...d4-2-3-5` | D4.2.3-5 | inquiry-and-sources | k2.D4.Com.2 | ordered explanation with 2+ relevant examples; cuts irrelevant detail | |
| `c3.3.D4.Com.3` | `...d4-3-3-5` | D4.3.3-5 | inquiry-and-sources | k2.D4.Com.3 | summary for real outside audience; adapts wording/visuals with reason | |
| `c3.3.D4.Com.4` | `...d4-4-3-5` | D4.4.3-5 | inquiry-and-sources | k2.D4.Com.4 | identifies claim + reasons; one strength + one weakness | |
| `c3.3.D4.Com.5` | `...d4-5-3-5` | D4.5.3-5 | inquiry-and-sources | k2.D4.Com.5 | marks skipped step/off-topic; suggests one structural fix | |
| `c3.3.D4.Act.6` | `...d4-6-3-5` | D4.6.3-5 | inquiry-and-sources | k2.D4.Act.6 | local problem via 2+ disciplinary angles; challenge + opportunity | |
| `c3.3.D4.Act.7` | `...d4-7-3-5` | D4.7.3-5 | inquiry-and-sources | k2.D4.Act.7 | individual + group strategy with predictions; which first and why | |
| `c3.3.D4.Act.8` | `...d4-8-3-5` | D4.8.3-5 | inquiry-and-sources | k2.D4.Act.8 | named role in decision process; documents steps and follow-through | |

### Open flags for the SME — grade 3

- **graph_local_entry_point** (5 annotated skills above): `validateGraph`
  rejects cross-graph prerequisites, so grade-3 spine openers in the
  attested `c3-social-studies-3-8` graph whose true prerequisites are
  K-2 skills in other graphs carry `entryPoint: true` as a graph-scoped
  marker.
- **scope_stretch on `c3.3.D1.Q1` (and the K-2 `c3.k2.D1.Q1`,
  `c3.k2.D4.Com.1` annotations)**: evidence includes an element of the
  entry (why the question matters to others / argument-with-reasons)
  that slightly exceeds the attested description's literal wording. An
  SME should either ratify this reading or ask for remainder skills.
- Four **scope-remainder draft skills** (Civ.6, Geo.2, Geo.6, His.1)
  share their entry with the annotated attested skill; the PR
  description should surface this judgment per the conventions.
- `aivo.social-studies.3.indigenous-nation-change` carries the
  subject's strongest **sme_accuracy** flag (see its row).
- Economics at the 3-5 band introduces interest, inflation and
  externalities in plain language; an SME should confirm the
  simplifications (e.g. interest as "price of borrowing / reward for
  saving") match district expectations.

## Grades 4-5

Scope: the 29 social-studies universe entries with grade 4 or 5 — all
Aivo-scope (state/region year at 4, early-US year at 5). 29 new draft
skills, empty frameworkRefs, in `k12w1-social-studies-k-8`; all chain
to grade-3 (or earlier) skills in-graph. No existing-skill completions.

### New draft skills — expansion graph `k12w1-social-studies-k-8`

Prerequisite shorthand as in the grade-3 section.

| skill id | grade | subDomain | prerequisites | evidence (abbrev.) | flags/notes |
|---|---|---|---|---|---|
| `aivo.social-studies.4.state-government-parts` | 4 | civics | aivo:3.three-branches-jobs | matches governor/legislature/courts to jobs; which part handles a situation | |
| `aivo.social-studies.4.rights-responsibilities` | 4 | civics | 3.D2.Civ.4 | lists 2 rights + 2 responsibilities; real-life example of each | |
| `aivo.social-studies.4.idea-to-rule` | 4 | civics | aivo:3.community-decisions, 3.D2.Civ.13 | traces proposal→discussion→vote; what could stop it per stage | |
| `aivo.social-studies.4.opportunity-cost-choice` | 4 | economics | aivo:1.spend-three-tokens | names next-best option given up; distinguishes it among three options | |
| `aivo.social-studies.4.competition-prices` | 4 | economics | 3.D2.Eco.7 | competition pushes price down/quality up; predicts rival response | |
| `aivo.social-studies.4.resources-shape-work` | 4 | economics | aivo:3.environment-use-compare, aivo:3.three-resource-types | region resources → common jobs (2 regions); predicts industry for third | |
| `aivo.social-studies.4.latitude-longitude-cities` | 4 | geography-in-social-studies | aivo:3.continents-oceans-locate | places 5 cities by lat/long; N/S of equator, E/W of meridian | |
| `aivo.social-studies.4.state-landforms-settlement` | 4 | geography-in-social-studies | aivo:3.location-shapes-settlement | names 2 landforms on state physical map; landform → settlement | |
| `aivo.social-studies.4.change-environment-costs` | 4 | geography-in-social-studies | 3.D2.Geo.4 | describes dam/canal/irrigation change; one benefit + one cost | |
| `aivo.social-studies.4.state-eras-timeline` | 4 | history | aivo:3.community-change-timeline, aivo:3.indigenous-nation-change | state eras timeline with the Indigenous-nations strand drawn as a band continuing through every later era to today; places event card | sme_accuracy: era names/cuts vary by state; "newcomers and settlement" framing kept neutral; evidence now encodes Indigenous continuity structurally (continuing band), not just in this flag |
| `aivo.social-studies.4.push-pull-migration` | 4 | history | 3.D2.Geo.8 | one push + one pull factor for a regional migration; sorts factor cards | |
| `aivo.social-studies.4.two-accounts-compare` | 4 | history | 3.D2.His.10 | one difference between two accounts of a state event; reason for difference | |
| `aivo.social-studies.4.ad-tricks-spot` | 4 | personal-finance | 3.D3.Src.2 | spots 2 persuasion tricks in sample ads; restates just the facts | |
| `aivo.social-studies.4.unit-price-deal` | 4 | personal-finance | aivo:2.cheaper-choice | finds better deal by unit price; justifies with per-unit math | |
| `aivo.social-studies.4.weeks-to-goal` | 4 | personal-finance | aivo:3.first-budget | computes weeks to goal at set weekly amount; recomputes on change | |
| `aivo.social-studies.5.constitution-purpose` | 5 | civics | aivo:3.three-branches-jobs | Constitution as plan: 2 set-ups + 1 limit; sorts jobs into set-up/limit | |
| `aivo.social-studies.5.bill-of-rights-match` | 5 | civics | aivo:5.constitution-purpose | matches speech/press/religion to scenarios; explains one match | |
| `aivo.social-studies.5.compare-government-forms` | 5 | civics | 3.D2.Civ.5 | monarchy vs representative democracy on leaders+laws; classifies fictional cases | |
| `aivo.social-studies.5.incentives-change-behavior` | 5 | economics | 3.D2.Eco.2 | identifies sale/fine/reward incentives; predicts + checks behavior change | |
| `aivo.social-studies.5.market-day-prices` | 5 | economics | aivo:3.price-up-or-down, aivo:4.competition-prices | records a changed market-day price; names the supply/demand shift | |
| `aivo.social-studies.5.public-goods-payers` | 5 | economics | 3.D2.Eco.12 | who pays / who benefits / why not sold in stores; classifies items | |
| `aivo.social-studies.5.colonies-geography-economy` | 5 | geography-in-social-studies | aivo:4.resources-shape-work | maps 3 colonial regions; geography → economy incl. who did the labor | sme_accuracy: evidence names enslaved labor on Southern plantations explicitly (descriptor omitted it); SME to confirm grade-5 framing |
| `aivo.social-studies.5.migration-route-factors` | 5 | geography-in-social-studies | aivo:4.push-pull-migration | traces major migration route; one geographic push/pull factor | |
| `aivo.social-studies.5.columbian-exchange-effects` | 5 | history | aivo:3.indigenous-nation-change | names crossings both directions; effect of each incl. on Indigenous peoples | sme_accuracy: disease toll on Indigenous peoples must be stated honestly, age-appropriately |
| `aivo.social-studies.5.revolution-causes` | 5 | history | 3.D2.His.14 | links 2 British policies to colonial responses; orders pairs toward 1775 | |
| `aivo.social-studies.5.three-perspectives-1770s` | 5 | history | aivo:4.two-accounts-compare | retells 1770s event from colonist/British official/Native leader; names each one's concern | sme_accuracy: Native leader should be nation-specific where sources allow, not a generic figure |
| `aivo.social-studies.5.simple-interest-compute` | 5 | personal-finance | 3.D2.Eco.10 | simple interest over 1 and 3 years; triple time → triple interest | |
| `aivo.social-studies.5.class-economy-ledger` | 5 | personal-finance | aivo:3.first-budget | month-long balanced ledger; finds and fixes a sample error | |
| `aivo.social-studies.5.windfall-split` | 5 | personal-finance | aivo:3.first-budget | splits windfall spend/save/give; two-sentence justification | |

## Grade 6

Scope: the 87 social-studies universe entries with grade 6 (the C3 6-8
band sits at the band start). 5 existing skills in `c3-social-studies-3-8`
completed (annotation fields only); **5 matched skills left untouched**
because their attested descriptions do not teach the entry their code
points at (details below); 86 new draft skills (70 C3-coded including
3 scope-remainders/complements and 5 full-coverage replacements,
14 Aivo-scope, and the suffixed-id collision case) in
`k12w1-social-studies-k-8`.

### Scope decisions on matched existing skills (grade-6 band)

Per CONVENTIONS, a completion may not stretch evidence beyond the
attested description; where the description does not teach the entry at
all, the existing skill was left untouched (no universeRefs added) and
a new draft skill covers the entry in full. **The PR description must
surface these five `code_match_content_mismatch` calls for the human
reviewer.**

| entry / code | existing skill | decision | reason |
|---|---|---|---|
| `d2-civ-4-6-8` D2.Civ.4.6-8 | `c3.8.D2.Civ.4` | annotate + remainder | Description teaches only the three federal branches checking each other; the entry's public-officials, bureaucracies, levels-of-government and other-countries portions are the new `c3.6.D2.Civ.4.officials-levels` (**scope_conflict**). |
| `d2-eco-3-6-8` D2.Eco.3.6-8 | `c3.6.D2.Eco.3` | **leave untouched** | Description teaches ancient trade diffusion, not buyers/sellers in product, labor and financial markets. New full skill `c3.6.D2.Eco.3.market-roles`. |
| `d2-eco-6-6-8` D2.Eco.6.6-8 | `c3.8.D2.Eco.6` | annotate + remainder | Description teaches prices/incentives as allocation signals; the shift mechanics are the new `c3.6.D2.Eco.6.supply-demand-shifts` (**scope_conflict**). |
| `d2-geo-4-6-8` D2.Geo.4.6-8 | `c3.6.D2.Geo.4` | **leave untouched** | Description teaches thematic-map comparison, not culture/economy influencing environments and daily life. New full skill `c3.6.D2.Geo.4.culture-shapes-places`. |
| `d2-geo-9-6-8` D2.Geo.9.6-8 | `c3.7.D2.Geo.9` | **leave untouched** | Description teaches global interconnections, not human-induced environmental change driving conflict/cooperation. New full skill `c3.6.D2.Geo.9`. |
| `d2-his-5-6-8` D2.His.5.6-8 | `c3.8.D2.His.5` | **leave untouched** | Description teaches founding documents, not how/why perspectives changed over time. New full skill `c3.6.D2.His.5`. |
| `d2-his-14-6-8` D2.His.14.6-8 | `c3.6.D2.His.2`, `c3.7.D2.His.4` | annotate both | Both descriptions (rise/fall cause-effect; multi-strand causes) honestly teach multiple causes and effects. |
| `d3-2-6-8` D3.2.6-8 | `c3.7.D3.Src.2` | annotate + complement | Corroboration description covers part of credibility evaluation; the relevance/intended-use test is the new `c3.6.D3.Src.2` (**scope_conflict**). Adversarial review notes corroboration never applies the entry's stated relevance/intended-use test; SME should re-examine whether this universeRef belongs on the corroboration skill at all (the entry stays honestly covered by `c3.6.D3.Src.2` either way). |
| `d4-2-6-8` D4.2.6-8 | `c3.8.D4.Com.2` | **leave untouched** | Description teaches argument construction (D4.1 territory), not explanation construction. New full skill `c3.6.D4.Com.2`. |

### Skills completed in existing (attested) graphs — annotation fields only

| skill id | universe entries | code | grade | subDomain | prerequisites | evidence (abbrev.) | flags/notes |
|---|---|---|---|---|---|---|---|
| `c3.8.D2.Civ.4` | `...d2-civ-4-6-8` | D2.Civ.4.6-8 | 6 | civics | c3.5.D2.Civ.2 | real example of each branch checking another; names checker vs checked | skill sits at gradeBand 8 covering the band entry; scope_conflict (see remainder `c3.6.D2.Civ.4.officials-levels`) |
| `c3.8.D2.Eco.6` | `...d2-eco-6-6-8` | D2.Eco.6.6-8 | 6 | economics | c3.6.D2.Eco.3 | price change steers producers; prices decide who gets scarce good | scope_conflict (see remainder); gradeBand 8 |
| `c3.6.D2.His.2` | `...d2-his-14-6-8` | D2.His.14.6-8 | 6 | history | c3.5.D2.His.3 | 2+ causes of rise/fall, cited; one effect and who felt it | |
| `c3.7.D2.His.4` | `...d2-his-14-6-8` | D2.His.14.6-8 | 6 | history | c3.6.D2.His.2 | political+economic+social causes; two cause-effect pairs | gradeBand 7 |
| `c3.7.D3.Src.2` | `...d3-2-6-8` | D3.2.6-8 | 6 | inquiry-and-sources | c3.5.D3.Src.1 | agree/differ list across sources; disagreement → needs more checking | scope_conflict (see complement); gradeBand 7; SME to re-examine whether this universeRef belongs here (see scope-decision table) |

### New draft skills — expansion graph `k12w1-social-studies-k-8`

Prerequisite shorthand as before (`6.X` = `c3.6.X`).

| skill id | code | subDomain | prerequisites | evidence (abbrev.) | flags/notes |
|---|---|---|---|---|---|
| `aivo.social-studies.6.ancient-citizenship-today` | aivo | civics | aivo:5.compare-government-forms | Athenian citizenship incl. exclusions; two differences vs today | sme_accuracy: Athens exclusions (women, enslaved people, metics) stated factually |
| `aivo.social-studies.6.athens-rome-decisions` | aivo | civics | aivo:5.compare-government-forms | one feature each of assembly and republic; labels resembling system | |
| `aivo.social-studies.6.rule-of-law-sort` | aivo | civics | 3.D2.Civ.3 | sorts rule-of-law vs rule-by-one; justifies by who rules bind | |
| `c3.6.D2.Civ.1` | D2.Civ.1.6-8 | civics | 3.D2.Civ.1 | powers/limits chart for citizens/party/interest group/media; actor per situation | |
| `c3.6.D2.Civ.2` | D2.Civ.2.6-8 | civics | aivo:4.rights-responsibilities | matches 6 citizen roles to contributions; roles in scenario + duties | |
| `c3.6.D2.Civ.3` | D2.Civ.3.6-8 | civics | 3.D2.Civ.3 | creator/why/effect for constitution, law, treaty; classifies agreements | |
| `c3.6.D2.Civ.4.officials-levels` | D2.Civ.4.6-8 | civics | 3.D2.Civ.1, 3.D2.Civ.5 | may-do/may-not chart for an official + an agency at two levels; power + limit of a comparable office in another country | scope-remainder of attested c3.8.D2.Civ.4 |
| `c3.6.D2.Civ.5` | D2.Civ.5.6-8 | civics | 3.D2.Civ.5, aivo:5.constitution-purpose | maps US parts to constitutional text; compares one other system | |
| `c3.6.D2.Civ.6` | D2.Civ.6.6-8 | civics | 3.D2.Civ.6.benefits-challenges | party/charity/business shaping daily life; classifies + names a power | |
| `c3.6.D2.Civ.7` | D2.Civ.7.6-8 | civics | 3.D2.Civ.7 | documents own virtue-showing action; principle-grounded response to dispute | |
| `c3.6.D2.Civ.8` | D2.Civ.8.6-8 | civics | 3.D2.Civ.8, aivo:5.constitution-purpose | finds principle in founding excerpt; traces to modern practice | |
| `c3.6.D2.Civ.9` | D2.Civ.9.6-8 | civics | 3.D2.Civ.9 | contrasts two bodies' deliberation rules; which fits a decision | |
| `c3.6.D2.Civ.10` | D2.Civ.10.6-8 | civics | 3.D2.Civ.10 | interest + principle per side; balanced two-sentence account | |
| `c3.6.D2.Civ.11` | D2.Civ.11.6-8 | civics | 3.D2.Civ.11 | rates procedures on fairness/practicality; recommends with fit defense | |
| `c3.6.D2.Civ.12` | D2.Civ.12.6-8 | civics | 3.D2.Civ.12 | target/help/gap for proposed rule; picks stronger of two by criteria | |
| `c3.6.D2.Civ.13` | D2.Civ.13.6-8 | civics | 3.D2.Civ.13 | purpose-implementation-consequence organizer; intended vs unintended | |
| `c3.6.D2.Civ.14` | D2.Civ.14.6-8 | civics | 3.D2.Civ.14 | compares historical vs contemporary campaigns; how new tools changed them | |
| `aivo.social-studies.6.economic-systems-sort` | aivo | economics | aivo:5.public-goods-payers | classifies traditional/command/market; who decides production | |
| `aivo.social-studies.6.product-web-interdependence` | aivo | economics | 3.D2.Eco.4 | diagrams workers/materials/transport; ripple of one node failing | |
| `aivo.social-studies.6.silk-road-exchange` | aivo | economics | 3.D2.Eco.14 | 2 goods + 1 idea on route map; effect of exchange on a society | |
| `c3.6.D2.Eco.1` | D2.Eco.1.6-8 | economics | aivo:4.opportunity-cost-choice | effect on individuals/businesses/society; labels benefit vs cost | |
| `c3.6.D2.Eco.2` | D2.Eco.2.6-8 | economics | aivo:4.opportunity-cost-choice, 3.D2.Eco.8 | benefit/cost table for two solutions; names main cost-bearer | |
| `c3.6.D2.Eco.3.market-roles` | D2.Eco.3.6-8 | economics | aivo:5.market-day-prices | buyer/seller in product/labor/financial markets (savers and investors supply funds borrowers use); family as both | full-coverage replacement (mismatch case) |
| `c3.6.D2.Eco.4` | D2.Eco.4.6-8 | economics | aivo:4.competition-prices | price/wage direction under competition; uses the term correctly | |
| `c3.6.D2.Eco.5` | D2.Eco.5.6-8 | economics | 3.D2.Eco.5 | counts barter vs money steps; names two transaction costs lowered | |
| `c3.6.D2.Eco.6.supply-demand-shifts` | D2.Eco.6.6-8 | economics | aivo:5.market-day-prices | price+quantity direction after shift; ≤3-step cause-to-price chain | scope-remainder of attested c3.8.D2.Eco.6 |
| `c3.6.D2.Eco.7` | D2.Eco.7.6-8 | economics | 3.D2.Eco.7 | cheaper/better/newly-possible + for whom; entrepreneur's risk/reward | |
| `c3.6.D2.Eco.8` | D2.Eco.8.6-8 | economics | 3.D2.Eco.8 | over/under-production for pollution + vaccination; matches remedy | |
| `c3.6.D2.Eco.9` | D2.Eco.9.6-8 | economics | 3.D2.Eco.9 | goals/funding/accountability of corp, non-profit, union; classifies action | |
| `c3.6.D2.Eco.10` | D2.Eco.10.6-8 | economics | 3.D2.Eco.10 | borrowing/saving direction after rate change; new vs old loan cost | |
| `c3.6.D2.Eco.11` | D2.Eco.11.6-8 | economics | 3.D2.Eco.11 | reads unemployment/inflation/growth data; 2-indicator health report | |
| `c3.6.D2.Eco.12` | D2.Eco.12.6-8 | economics | 6.D2.Eco.11 | who loses / who's protected under inflation; job-seeker + ripple | |
| `c3.6.D2.Eco.13` | D2.Eco.13.6-8 | economics | 3.D2.Eco.13 | output-per-worker → affordability; productivity → prices/wages chain | |
| `c3.6.D2.Eco.14` | D2.Eco.14.6-8 | economics | 3.D2.Eco.14 | defines tariff/quota, traces price effect; who pushes for/against | |
| `c3.6.D2.Eco.15` | D2.Eco.15.6-8 | economics | 6.D2.Eco.14 | gains/costs grid across consumers/workers/firms; weighed verdict | |
| `aivo.social-studies.6.checking-vs-savings` | aivo | personal-finance | aivo:3.ways-to-pay | what each account is for; one fee/limit each | |
| `aivo.social-studies.6.compound-beats-simple` | aivo | personal-finance | aivo:5.simple-interest-compute | 5-year compound vs simple table; why the gap widens | |
| `aivo.social-studies.6.scenario-budget` | aivo | personal-finance | aivo:5.class-economy-ledger | scenario-income budget within income; which category absorbs a cut | |
| `aivo.social-studies.6.flood-farming-civilizations` | aivo | geography-in-social-studies | aivo:3.location-shapes-settlement | flooding → farming in two civilizations via physical maps; floodplain features | |
| `aivo.social-studies.6.trade-route-why-there` | aivo | geography-in-social-studies | 3.D2.Geo.7 | climate+resource+terrain maps explain route; obstacle per detour | |
| `c3.6.D2.Geo.1` | D2.Geo.1.6-8 | geography-in-social-studies | 3.D2.Geo.1 | map that reveals a pattern, with legend; caption stating pattern+reason | |
| `c3.6.D2.Geo.2` | D2.Geo.2.6-8 | geography-in-social-studies | 3.D2.Geo.2.images | orders satellite images over time; relates change to location | |
| `c3.6.D2.Geo.3` | D2.Geo.3.6-8 | geography-in-social-studies | 3.D2.Geo.3 | plots data on map + graph; states agreeing pattern | |
| `c3.6.D2.Geo.4.culture-shapes-places` | D2.Geo.4.6-8 | geography-in-social-studies | 3.D2.Geo.4 | cultural pattern → land use near+far; economic decision → daily life | full-coverage replacement (mismatch case) |
| `c3.6.D2.Geo.5` | D2.Geo.5.6-8 | geography-in-social-studies | 3.D2.Geo.10 | similarity grid across 4 traits; which factor matters most | |
| `c3.6.D2.Geo.6` | D2.Geo.6.6-8 | geography-in-social-studies | 3.D2.Geo.6.cultural-reasons | landscape in traditions/names/symbols; respectful place-identity example | |
| `c3.6.D2.Geo.7` | D2.Geo.7.6-8 | geography-in-social-studies | 3.D2.Geo.7 | connections before/after transport change; what spread along new links | |
| `c3.6.D2.Geo.8` | D2.Geo.8.6-8 | geography-in-social-studies | 3.D2.Geo.8 | maps settlement spread/retreat; names driving relationship | |
| `c3.6.D2.Geo.9` | D2.Geo.9.6-8 | geography-in-social-studies | 6.D2.Geo.8 | affected groups + needs in shared-resource case; conflict/cooperation verdict | full-coverage replacement (mismatch case) |
| `c3.6.D2.Geo.10` | D2.Geo.10.6-8 | geography-in-social-studies | 3.D2.Geo.10 | paired cultural+environmental contrasts; mutual reinforcement | |
| `c3.6.D2.Geo.11` | D2.Geo.11.6-8 | geography-in-social-studies | 3.D2.Geo.11 | explains one trade flow from maps; predicts change if production shifts | |
| `c3.6.D2.Geo.12` | D2.Geo.12.6-8 | geography-in-social-studies | 6.D2.Geo.8 | land-use change at both ends of migration; connects to shift | |
| `aivo.social-studies.6.river-valley-map-timeline` | aivo | history | aivo:4.state-eras-timeline | places 4 river-valley civilizations by river; orders their rise | |
| `aivo.social-studies.6.surplus-to-cities` | aivo | history | aivo:6.flood-farming-civilizations | surplus → cities → jobs → writing chain; defends one link | |
| `aivo.social-studies.6.law-codes-fairness` | aivo | history | aivo:6.rule-of-law-sort | compares two codes on fairness with cited rules; status-dependence noted | sme_accuracy: rules must be quoted/paraphrased accurately from real codes; belief systems described respectfully |
| `c3.6.D2.His.1` | D2.His.1.6-8 | history | 3.D2.His.14 | event inside era's development; connection via shared context | |
| `c3.6.D2.His.2.continuity` | D2.His.2.6-8 | history | 3.D2.His.2 | classifies series change/continuity/both; stable-underneath defense | suffixed id (c3.6.D2.His.2 taken by attested D2.His.14 skill) |
| `c3.6.D2.His.3` | D2.His.3.6-8 | history | 3.D2.His.3 | questions probing significance; who might judge differently | |
| `c3.6.D2.His.4` | D2.His.4.6-8 | history | 3.D2.His.5 | 3+ factors behind an outlook; counterfactual factor change | |
| `c3.6.D2.His.5` | D2.His.5.6-8 | history | 3.D2.His.5 | views across two eras with source each; development explaining shift | full-coverage replacement (mismatch case) |
| `c3.6.D2.His.6` | D2.His.6.6-8 | history | 3.D2.His.6 | inclusion+omission tied to creator's goal; opposite-side emphasis | |
| `c3.6.D2.His.9` | D2.His.9.6-8 | history | 3.D2.His.9 | classifies cited sources by kind; most-used + missing kind | |
| `c3.6.D2.His.10` | D2.His.10.6-8 | history | 3.D2.His.10 | question the set can't answer; whose account is missing | |
| `c3.6.D2.His.11` | D2.His.11.6-8 | history | 3.D2.His.11 | plausible maker/date/audience from companion clues; rates own inference | |
| `c3.6.D2.His.12` | D2.His.12.6-8 | history | 3.D2.His.12 | follow-up inquiry from disagreements; proposes specific next source | |
| `c3.6.D2.His.13` | D2.His.13.6-8 | history | 3.D2.His.13 | relevance+utility scores with cited attributes; reject-but-reassign | |
| `c3.6.D2.His.15` | D2.His.15.6-8 | history | 3.D2.His.14 | ranks 3 causes with evidence; why a lower cause alone insufficient | |
| `c3.6.D2.His.16` | D2.His.16.6-8 | history | 3.D2.His.16 | groups evidence under claims into outline; handles counter-evidence | |
| `c3.6.D2.His.17` | D2.His.17.6-8 | history | 3.D2.His.17 | central argument of two works across media; agree + diverge points | |
| `c3.6.D1.Q1` | D1.1.6-8 | inquiry-and-sources | 3.D1.Q2 | which central ideas a question reaches; revises narrow question | |
| `c3.6.D1.Q2` | D1.2.6-8 | inquiry-and-sources | 6.D1.Q1 | settled vs debated concepts; one agreed definition to build on | |
| `c3.6.D1.Q3` | D1.3.6-8 | inquiry-and-sources | 3.D1.Q3 | concept per supporting question + consistency; rewords loose one | |
| `c3.6.D1.Q4` | D1.4.6-8 | inquiry-and-sources | 3.D1.Q4 | two-way reinforcement explained; swaps weakest supporting question | |
| `c3.6.D1.Q5` | D1.5.6-8 | inquiry-and-sources | 3.D1.Q5 | source plan with viewpoint per type; adds type for missed viewpoint | |
| `c3.6.D3.Src.1` | D3.1.6-8 | inquiry-and-sources | 3.D3.Src.2 | notes with origin+authority recorded; marks corroborating notes | |
| `c3.6.D3.Src.2` | D3.2.6-8 | inquiry-and-sources | 3.D3.Src.2 | credibility via intended use + relevance; trustworthy-for-which-question | complement to attested c3.7.D3.Src.2 |
| `c3.6.D3.Evi.3` | D3.3.6-8 | inquiry-and-sources | 3.D3.Evi.3 | evidence annotated with limitations; what strongest item can't prove | |
| `c3.6.D3.Evi.4` | D3.4.6-8 | inquiry-and-sources | 3.D3.Evi.4 | claim + counterclaim with best evidence; strength + limit of both | |
| `c3.6.D4.Com.1` | D4.1.6-8 | inquiry-and-sources | 3.D4.Com.1 | argument stating own limitation; concedes one point, defends another | |
| `c3.6.D4.Com.2` | D4.2.6-8 | inquiry-and-sources | 3.D4.Com.2 | explanation with sequence + data; names strongest support + main uncertainty | full-coverage replacement (mismatch case) |
| `c3.6.D4.Com.3` | D4.3.6-8 | inquiry-and-sources | 3.D4.Com.3 | two versions for two venues; form + emphasis adaptations explained | |
| `c3.6.D4.Com.4` | D4.4.6-8 | inquiry-and-sources | 3.D4.Com.4 | critique on sources/logic/omissions; respectful register | |
| `c3.6.D4.Com.5` | D4.5.6-8 | inquiry-and-sources | 3.D4.Com.5 | diagrams structure, marks unsupported jump; proposes repair | |
| `c3.6.D4.Act.6` | D4.6.6-8 | inquiry-and-sources | 3.D4.Act.6 | problem at 3 scales with facts; two lenses, what each reveals | |
| `c3.6.D4.Act.7` | D4.7.6-8 | inquiry-and-sources | 3.D4.Act.7 | rates actions by reach/feasibility + lever; names out-of-reach change | |
| `c3.6.D4.Act.8` | D4.8.6-8 | inquiry-and-sources | 3.D4.Act.8 | runs deliberative process on outward-facing issue; names safeguard | |

### Open flags for the SME — grade 6

- The five **code_match_content_mismatch** skills left untouched
  (`c3.6.D2.Eco.3`, `c3.6.D2.Geo.4`, `c3.7.D2.Geo.9`, `c3.8.D2.His.5`,
  `c3.8.D4.Com.2`) keep their attested facts; their codes now point at
  entries covered by new draft skills. If an SME instead wants those
  frameworkRefs corrected, that is an attested-fact change outside this
  slice's authority.
- Ancient-world content (Athens citizenship, law codes, Silk Road,
  river valleys) sticks to widely-taught claims; item writers should
  source any quoted rule or date rather than extend from the skill text.
- **d2-civ-4-6-8 re-sliced (adversarial-review pass):** the earlier
  "clean annotate" call on `c3.8.D2.Civ.4` undercovered the entry (the
  attested description teaches only the three federal branches). The
  officials/bureaucracies/levels/other-countries portion now lives in
  the remainder draft `c3.6.D2.Civ.4.officials-levels`; both skills
  list the entry.
- **`c3.7.D3.Src.2` universeRef under re-examination:** its attested
  corroboration description never applies the entry's relevance/
  intended-use credibility test; arguably a sixth
  code_match_content_mismatch. The entry remains honestly covered via
  `c3.6.D3.Src.2` whichever way the SME rules.
- **Descriptor-copy rewording (adversarial-review pass):** descriptions
  that copied or closely tracked their universe descriptor were
  reworded with changed structure and verbs
  (`aivo.social-studies.6.ancient-citizenship-today`,
  `8.rails-redraw-map`, `8.civil-war-causes`,
  `7.expansion-compare-1400s`, `3.indigenous-nation-change`,
  `8.federal-state-powers`, `c3.6.D2.His.17`, plus 12 borderline cases:
  my-places-map, why-people-trade, rights-responsibilities,
  latitude-longitude-cities, constitution-purpose,
  simple-interest-compute, athens-rome-decisions, find-market-price,
  geography-spread-barriers, read-pay-stub, policy-gains-costs,
  credit-score-actions). Descriptor-conjugated evidence statements in
  the same skills were rewritten to item-writable form.

## Grades 7-8

Scope: the 28 social-studies universe entries with grade 7 or 8 — all
Aivo-scope (world history/civics year at 7, US history/civics year at
8). 28 new draft skills, empty frameworkRefs, in
`k12w1-social-studies-k-8`; all chain to grade-6-and-earlier skills
in-graph. No existing-skill completions. This closes the manifest:
all 339 social-studies entries are skill-layer complete; none were
uncoverable.

### New draft skills — expansion graph `k12w1-social-studies-k-8`

| skill id | grade | subDomain | prerequisites | evidence (abbrev.) | flags/notes |
|---|---|---|---|---|---|
| `aivo.social-studies.7.bill-to-law-diagram` | 7 | civics | aivo:4.idea-to-rule | diagrams introduction→committee→votes→signature/veto; places stalled bill | |
| `aivo.social-studies.7.checks-balances-examples` | 7 | civics | aivo:3.three-branches-jobs | labels actor+checked branch along veto/override/review chain; why power is split | distinct from attested c3.8.D2.Civ.4: chain-tracing + rationale vs single examples |
| `aivo.social-studies.7.first-amendment-scenarios` | 7 | civics | aivo:5.bill-of-rights-match | names the freedom per scenario (4); sentence naming protected activity | |
| `aivo.social-studies.7.banks-connect` | 7 | economics | aivo:6.checking-vs-savings | diagrams deposits/loans/two rates; why loan rate exceeds deposit rate | |
| `aivo.social-studies.7.find-market-price` | 7 | economics | 6.D2.Eco.6.supply-demand-shifts | finds market-clearing price in schedule; shift effect on price+quantity | |
| `aivo.social-studies.7.trade-winners-costs` | 7 | economics | 6.D2.Eco.15 | who gains / who bears costs in trade case; cushioning option | |
| `aivo.social-studies.7.geography-spread-barriers` | 7 | geography-in-social-studies | aivo:6.trade-route-why-there | terrain speeding/blocking goods, people, disease; one crossed barrier | |
| `aivo.social-studies.7.two-maps-one-conclusion` | 7 | geography-in-social-studies | 6.D2.Geo.3 | overlay → one supported settlement conclusion; rejects unsupported one | |
| `aivo.social-studies.7.spread-trace-map` | 7 | history | aivo:6.silk-road-exchange | traces spread (Islam / Silk Road / trans-Saharan) with dated markers; names carrier | sme_accuracy: religious spread described factually and respectfully, no valuation of beliefs |
| `aivo.social-studies.7.black-death-effects` | 7 | history | aivo:7.spread-trace-map | cause of spread + 2 effects with population/wage evidence; before/after table | sme_accuracy: mortality framed statistically, age-appropriate |
| `aivo.social-studies.7.expansion-compare-1400s` | 7 | history | aivo:7.geography-spread-barriers | Ming/Ottoman/Portugal outward-expansion goals+methods chart; one reason each, cited | sme_accuracy: "Ming withdrawal" historiography simplified; items should cite sources. Worded as "outward expansion" (not "overseas"): 15th-century Ottoman expansion was primarily land-based and littoral |
| `aivo.social-studies.7.read-pay-stub` | 7 | personal-finance | aivo:6.scenario-budget | identifies gross, withholdings, net; why take-home < wage | |
| `aivo.social-studies.7.debit-or-credit-when` | 7 | personal-finance | aivo:6.checking-vs-savings | debit vs credit per scenario (4); risk/benefit justification | |
| `aivo.social-studies.7.credit-balance-cost` | 7 | personal-finance | aivo:6.compound-beats-simple | 3-month carried-balance cost at stated rate; vs paying off month one | |
| `aivo.social-studies.8.federal-state-powers` | 8 | civics | aivo:4.state-government-parts, aivo:5.constitution-purpose | sorts 6 powers federal/state/shared; level for a new policy | |
| `aivo.social-studies.8.landmark-case-effects` | 8 | civics | aivo:7.checks-balances-examples | question/ruling/effect for landmark case; legal question vs consequence | sme_accuracy: case summaries must be legally accurate; Brown v. Board example per descriptor |
| `aivo.social-studies.8.voting-rights-amendments` | 8 | civics | 6.D2.Civ.8 | 15th/19th/26th: who gained the vote; ordered timeline with context | sme_accuracy: 15th Amendment's promise vs later disenfranchisement should not be flattened — context note expected in items |
| `aivo.social-studies.8.technology-changes-work` | 8 | economics | 6.D2.Eco.13 | tech → production costs + workers' lives; helped vs harmed groups | sme_accuracy: cotton gin example must acknowledge its link to slavery's expansion |
| `aivo.social-studies.8.read-economy-graphs` | 8 | economics | 6.D2.Eco.11 | pattern in 10-year graph; plausible cause + data to test it | |
| `aivo.social-studies.8.policy-gains-costs` | 8 | economics | 6.D2.Eco.2 | gains/payers/side effect for tax/tariff/minimum wage; backed entries | minimum-wage effects are empirically contested; evidence requires reasons, not one "right" verdict |
| `aivo.social-studies.8.territorial-growth-map` | 8 | geography-in-social-studies | aivo:5.migration-route-factors | maps Louisiana Purchase + Mexican Cession; documented effect on peoples already there | sme_accuracy: effects on Indigenous nations and Mexican residents stated factually, cited |
| `aivo.social-studies.8.rails-redraw-map` | 8 | geography-in-social-studies | 6.D2.Geo.7 | before/after maps of canal+rail era; boom towns vs bypassed | |
| `aivo.social-studies.8.constitution-from-articles` | 8 | history | aivo:5.constitution-purpose | 2 Articles weaknesses + constitutional fixes; matches 1780s crises | |
| `aivo.social-studies.8.civil-war-causes` | 8 | history | 6.D2.His.16 | slavery's-expansion disputes → secession via 2 primary sources; quotes what authors defended | sme_accuracy: slavery kept central per the sources (secession declarations); no states-rights euphemism |
| `aivo.social-studies.8.reconstruction-gains-rollbacks` | 8 | history | aivo:8.civil-war-causes | one concrete gain (amendments, office-holding); one rollback that followed those gains (Jim Crow, disenfranchisement) + effect | sme_accuracy: violence behind rollbacks acknowledged age-appropriately. Black codes dropped as a "followed" example: they (1865-66) largely preceded the cited gains and helped trigger congressional Reconstruction |
| `aivo.social-studies.8.credit-score-actions` | 8 | personal-finance | aivo:7.debit-or-credit-when | 3 raising + 3 lowering actions; why lenders track | |
| `aivo.social-studies.8.loan-total-cost` | 8 | personal-finance | aivo:7.credit-balance-cost | total repayment from rate+term for 2 offers; defended pick | |
| `aivo.social-studies.8.scam-red-flags` | 8 | personal-finance | aivo:4.ad-tricks-spot | red flags in 3 scam samples; safe next step | |

## Closing summary (all grades)

- 339/339 manifest entries skill-layer complete; **no uncoverable
  entries**.
- Existing skills completed (annotation fields only): 24 —
  3 in `c3-social-studies-k2`, 6 in `social-studies-k12-depth`,
  15 in `c3-social-studies-3-8`.
- Existing matched skills deliberately left untouched: 5
  (`code_match_content_mismatch`, grade-6 section) — their entries are
  covered by new full draft skills.
- New draft skills in `k12w1-social-studies-k-8`: 315
  (K 73, gr1 14, gr2 14, gr3 82, gr4 15, gr5 14, gr6 86, gr7 14, gr8 14),
  of which 131 are Aivo-scope with empty frameworkRefs and 9 are
  scope-remainders/complements sharing an entry with an attested skill.
- Everything is DRAFT, provenance `ai_drafted`, reviewer `null`.
