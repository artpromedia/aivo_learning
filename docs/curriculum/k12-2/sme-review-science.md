# SME review sheet — science (K12-2 Wave 1)

**Everything on this sheet is DRAFT.** Provenance: `ai_drafted`. Reviewer:
`null` (no skill, evidence statement or universe mapping here has been
reviewed, approved or signed by anyone). Authored against
`data/k12-universe/science.json` per `docs/curriculum/k12-2/CONVENTIONS.md`;
the mechanical work order is `docs/curriculum/k12-2/manifest-science.json`.

Sections are appended per slice; later grade slices add their own sections
below.

Science-specific framing carried through every section:

- **band_scope_sequence_pending**: NGSS writes middle-school performance
  expectations for the 6-8 band and K-2/3-5 engineering for those bands;
  the universe places each at the band-start grade (MS at 6, K-2-ETS1 at
  K, 3-5-ETS1 at 3) pending a scope-and-sequence decision. Skills authored
  here follow the universe's band-start grade; every affected row carries
  the flag.
- Evidence statements stick to what the NGSS PE expects at that band;
  anything not confidently accurate at the grade's framing carries an
  `sme_accuracy` flag instead of a confident assertion.
- K-2 evidence is AAC-compatible (build / point / sort / match
  alternatives named alongside say/tell) and nothing is timed.

## Grades K-2

Scope: the 45 science universe entries with grade K, 1 or 2. 12 existing
skills completed (annotation fields only) in the attested
`ngss-k2-physical-science` graph; 34 new draft skills (22 NGSS-coded, 12
Aivo-native science-practices) in the new expansion graph
`k12w1-science-k-8` (`packages/skill-graphs/src/seeds/k12w1-science-k-8.ts`).

### Skills completed in existing (attested) graphs — annotation fields only

No id, title, description, frameworkRefs or prerequisites were changed.
`EP` = `entryPoint: true`. Evidence statements abbreviated.

| skill id | universe entries | code | grade | subDomain | prerequisites | evidence (abbrev.) | flags/notes |
|---|---|---|---|---|---|---|---|
| `ngss.K-PS2-1` | `u.science.ngss.k-ps2-1` | K-PS2-1 | K | physical-science | (none, EP) | sets up gentle-vs-strong push test; marks where object stopped after gentle vs strong pull and compares distances | strand opener; post-review fix: evidence trimmed to the attested strength-only description |
| `ngss.K-PS2-2` | `u.science.ngss.k-ps2-2` | K-PS2-2 | K | physical-science | K-PS2-1 | pushes/pulls object so it moves a different way; marks the new direction against the one wanted | scope_conflict: analyze-data/speed remainder split to draft `ngss.K-PS2-2.analyze` (both list the entry) |
| `ngss.K-PS3-1` | `u.science.ngss.k-ps3-1` | K-PS3-1 | K | physical-science | (none, EP) | compares matched sun/shade spots by touch or thermometer; sorts sunny/shady cards by warmth | strand opener |
| `ngss.K-PS3-2` | `u.science.ngss.k-ps3-2` | K-PS3-2 | K | physical-science | K-PS3-1 | builds cover keeping spot cooler; shows cooler by touch/pictures/thermometer | |
| `ngss.1-PS4-1` | `u.science.ngss.1-ps4-1` | 1-PS4-1 | 1 | physical-science | (none, EP) | makes sound and points to shaking part; sound moves rice on drumhead, stops when shaking stops | strand opener |
| `ngss.1-PS4-2` | `u.science.ngss.1-ps4-2` | 1-PS4-2 | 1 | physical-science | (none, EP) | dark-box: object seen only with light; selects "we need light to see" from observations | strand opener (light half) |
| `ngss.1-PS4-3` | `u.science.ngss.1-ps4-3` | 1-PS4-3 | 1 | physical-science | 1-PS4-2 | sorts materials see-through/blurry/blocking/mirror-like; predicts and checks beam behavior | |
| `ngss.1-PS4-4` | `u.science.ngss.1-ps4-4` | 1-PS4-4 | 1 | physical-science | 1-PS4-1, 1-PS4-2 | builds light/sound message device; partner receives, meaning of each signal shown | |
| `ngss.2-PS1-1` | `u.science.ngss.2-ps1-1` | 2-PS1-1 | 2 | physical-science | (none, EP) | sorts materials by observable property, names rule; records in chart with drawings/labels | strand opener |
| `ngss.2-PS1-2` | `u.science.ngss.2-ps1-2` | 2-PS1-2 | 2 | physical-science | 2-PS1-1 | picks material for job from test chart, points to supporting data; rules one out with data | |
| `ngss.2-PS1-3` | `u.science.ngss.2-ps1-3` | 2-PS1-3 | 2 | physical-science | 2-PS1-1 | builds, disassembles, rebuilds different object from same pieces; pieces same, object changed | |
| `ngss.2-PS1-4` | `u.science.ngss.2-ps1-4` | 2-PS1-4 | 2 | physical-science | 2-PS1-1 | sorts changes into can/cannot be undone; argues from one observed example | |

### New draft skills — expansion graph `k12w1-science-k-8` (status draft, v0.1.0)

| skill id | universe entries | code | grade | subDomain | prerequisites | evidence (abbrev.) | flags/notes |
|---|---|---|---|---|---|---|---|
| `aivo.science.k.ask-with-question-card` | `...science-practices.k.ask-with-question-card` | — | K | science-practices | (none, EP) | asks via question card/sign/speech during exploration; picks between two question cards | aivoScope (no framework code); strand opener |
| `aivo.science.k.record-two-features` | `...science-practices.k.record-two-features` | — | K | science-practices | (none, EP) | draws/places labels for two real features; points to each on the object | aivoScope; strand opener |
| `aivo.science.k.point-to-evidence` | `...science-practices.k.point-to-evidence` | — | K | science-practices | k.record-two-features | answers "how do you know" by pointing to observed thing; picks matching drawing | aivoScope |
| `aivo.science.k.measure-with-cubes` | `...science-practices.k.measure-with-cubes` | — | K | science-practices | (none, EP) | lines up cubes, shows count with cubes/number card; compares two lengths | aivoScope; strand opener |
| `ngss.K-LS1-1` | `u.science.ngss.k-ls1-1` | K-LS1-1 | K | life-science | (none, EP) | matches organisms to needs; recurring need of class plant/pet; sorts plant vs animal needs | strand opener |
| `ngss.K-ESS2-1` | `u.science.ngss.k-ess2-1` | K-ESS2-1 | K | earth-space-science | (none, EP) | places daily weather symbol; points to most-frequent weather on chart | strand opener |
| `ngss.K-ESS2-2` | `u.science.ngss.k-ess2-2` | K-ESS2-2 | K | earth-space-science | K-LS1-1 | matches organism to change it makes; argues from one example it met a need | |
| `ngss.K-ESS3-1` | `u.science.ngss.k-ess3-1` | K-ESS3-1 | K | earth-space-science | K-LS1-1 | places organism cards on habitat mat; points to the need the place meets | |
| `ngss.K-ESS3-2` | `u.science.ngss.k-ess3-2` | K-ESS3-2 | K | earth-space-science | K-ESS2-1 | asks question about forecast/warning; matches warning to get-ready action | |
| `ngss.K-ESS3-3` | `u.science.ngss.k-ess3-3` | K-ESS3-3 | K | earth-space-science | K-ESS2-2 | shares one lessen-harm action; sorts help/harm cards | |
| `ngss.K-2-ETS1-1` | `u.science.ngss.k-2-ets1-1` | K-2-ETS1-1 | K | engineering-in-science | (none, EP) | points to/draws/tells the problem; asks or gathers one fact first | band_scope_sequence_pending; strand opener |
| `ngss.K-2-ETS1-2` | `u.science.ngss.k-2-ets1-2` | K-2-ETS1-2 | K | engineering-in-science | K-2-ETS1-1 | sketches/builds solution model; points to shape part doing the job | band_scope_sequence_pending |
| `ngss.K-2-ETS1-3` | `u.science.ngss.k-2-ets1-3` | K-2-ETS1-3 | K | engineering-in-science | K-2-ETS1-2 | chart of two objects' test results; one strength and weakness each | band_scope_sequence_pending |
| `ngss.K-PS2-2.analyze` | `u.science.ngss.k-ps2-2` | K-PS2-2 | K | physical-science | k.point-to-evidence | points/sorts/says sped up, slowed, or turned; yes/no on whether design did what plan said, and what to change | scope_conflict variant of attested `ngss.K-PS2-2` (both list the entry); true prereq attested K-PS2-2 (in-graph practice prereq used) |
| `aivo.science.1.chart-change-over-time` | `...science-practices.1.chart-change-over-time` | — | 1 | science-practices | k.record-two-features | two-column changed/stayed chart from two observations; points to one of each | aivoScope |
| `aivo.science.1.measure-nonstandard-units` | `...science-practices.1.measure-nonstandard-units` | — | 1 | science-practices | k.measure-with-cubes | measures with same-size units, records; repeats to check, fixes gaps/overlaps | aivoScope |
| `aivo.science.1.model-a-real-thing` | `...science-practices.1.model-a-real-thing` | — | 1 | science-practices | k.record-two-features | builds/draws model (classroom map); points model part → real thing | aivoScope |
| `aivo.science.1.sort-testable-questions` | `...science-practices.1.sort-testable-questions` | — | 1 | science-practices | k.ask-with-question-card | sorts observe-or-try vs book-or-adult; shows how class could answer one | aivoScope |
| `ngss.1-LS1-1` | `u.science.ngss.1-ls1-1` | 1-LS1-1 | 1 | life-science | K-LS1-1, K-2-ETS1-2 | matches outer part to its job; builds solution copying it | |
| `ngss.1-LS1-2` | `u.science.ngss.1-ls1-2` | 1-LS1-2 | 1 | life-science | K-LS1-1 | matches parent behaviors to how they help young; one pattern across families | |
| `ngss.1-LS3-1` | `u.science.ngss.1-ls3-1` | 1-LS3-1 | 1 | life-science | K-LS1-1 | matches young to parents with one likeness; one difference | |
| `ngss.1-ESS1-1` | `u.science.ngss.1-ess1-1` | 1-ESS1-1 | 1 | earth-space-science | K-ESS2-1 | shows repeating sky pattern from records; orders sun-position cards | |
| `ngss.1-ESS1-2` | `u.science.ngss.1-ess1-2` | 1-ESS1-2 | 1 | earth-space-science | 1-ESS1-1 | marks daylight lengths by month; matches season to daylight amount | |
| `aivo.science.2.claim-with-one-support` | `...science-practices.2.claim-with-one-support` | — | 2 | science-practices | k.point-to-evidence | claim plus the supporting recorded observation; picks which observation supports | aivoScope |
| `aivo.science.2.compare-model-to-real` | `...science-practices.2.compare-model-to-real` | — | 2 | science-practices | 1.model-a-real-thing | one match and one difference; suggests one improvement | aivoScope |
| `aivo.science.2.keep-science-notebook` | `...science-practices.2.keep-science-notebook` | — | 2 | science-practices | 1.chart-change-over-time | picture-and-word entry; partner reconstructs what was observed | aivoScope |
| `aivo.science.2.measure-in-centimeters` | `...science-practices.2.measure-in-centimeters` | — | 2 | science-practices | 1.measure-nonstandard-units | cm from zero mark into table; longest/shortest from table | aivoScope |
| `ngss.2-LS2-1` | `u.science.ngss.2-ls2-1` | 2-LS2-1 | 2 | life-science | K-LS1-1 | matched plants differing in one condition, prediction; records change, concludes needs | |
| `ngss.2-LS2-2` | `u.science.ngss.2-ls2-2` | 2-LS2-2 | 2 | life-science | K-LS1-1, 1.model-a-real-thing | builds seed-/pollen-moving model; names the copied animal behavior | |
| `ngss.2-LS4-1` | `u.science.ngss.2-ls4-1` | 2-LS4-1 | 2 | life-science | K-ESS3-1 | records organisms in two habitats; compares which had more kinds | |
| `ngss.2-ESS1-1` | `u.science.ngss.2-ess1-1` | 2-ESS1-1 | 2 | earth-space-science | K-ESS2-1 | sorts Earth events fast/slow; supports a sort with one source | |
| `ngss.2-ESS2-1` | `u.science.ngss.2-ess2-1` | 2-ESS2-1 | 2 | earth-space-science | 2-ESS1-1, K-2-ETS1-3 | tests two erosion-control designs on sand tray; which held land better and why | |
| `ngss.2-ESS2-2` | `u.science.ngss.2-ess2-2` | 2-ESS2-2 | 2 | earth-space-science | 1.model-a-real-thing | map/model with landforms and water; points to named feature | |
| `ngss.2-ESS2-3` | `u.science.ngss.2-ess2-3` | 2-ESS2-3 | 2 | earth-space-science | 2-ESS2-2 | marks where water is on map/globe; sorts water pictures solid/liquid | |

### Open flags for the SME (K-2)

- **graph_local_entry_point / strand openers**: `validateGraph` rejects
  cross-graph prerequisites, so entry points here are graph-scoped. The
  K strand openers (4 aivo practices, K-LS1-1, K-ESS2-1, K-2-ETS1-1) are
  genuine progression starts. The attested graph's 1-PS4-1, 1-PS4-2 and
  2-PS1-1 are unit openers within `ngss-k2-physical-science`; their
  broader K-science grounding (e.g. K observation practices, now in the
  expansion graph) cannot be expressed cross-graph and is noted here for
  a future graph-merge or cross-graph edge mechanism.
- **band_scope_sequence_pending** (K-2-ETS1-1/2/3): the K-2 engineering
  band PE is placed at grade K (band start) pending a scope-and-sequence
  decision; an SME may want to spread the three PEs across K-2.
- Expansion-graph grade-1/2 skills deliberately lean on the expansion
  graph's own K practice skills (e.g. 2-ESS2-2 on 1.model-a-real-thing)
  rather than the attested graphs' skills they cannot reference.
- `ngss.2-LS2-1` evidence has the learner predicting and recording a
  plant-needs test over days; NGSS 2-LS2-1 expects planning and carrying
  out the investigation — the "helps set up" framing is deliberate for
  grade 2 motor/executive accessibility. SME to confirm the framing
  still meets the PE.

## Grade 3

Scope: the 22 science universe entries with grade 3. 2 existing skills
completed (annotation fields only) in the attested `ngss-science-3-8`
graph; 20 new draft skills (13 NGSS-coded incl. the three 3-5-ETS1 band
PEs, 4 Aivo-native practices) in `k12w1-science-k-8`.

### Skills completed in existing (attested) graphs — annotation fields only

| skill id | universe entries | code | grade | subDomain | prerequisites | evidence (abbrev.) | flags/notes |
|---|---|---|---|---|---|---|---|
| `ngss.3-LS1-1` | `u.science.ngss.3-ls1-1` | 3-LS1-1 | 3 | life-science | (none, EP) | orders life-cycle stages in a diagram; compares two organisms' cycles | graph_local_entry_point (K-2 life grounding in `k12w1-science-k-8`, not referenceable cross-graph) |
| `ngss.3-PS2-1` | `u.science.ngss.3-ps2-1` | 3-PS2-1 | 3 | physical-science | (none, EP) | balanced/unbalanced force test with cart or tug-of-war; labels trials by force balance | graph_local_entry_point (K-2 forces grounding in attested `ngss-k2-physical-science`) |

### New draft skills — expansion graph `k12w1-science-k-8`

| skill id | universe entries | code | grade | subDomain | prerequisites | evidence (abbrev.) | flags/notes |
|---|---|---|---|---|---|---|---|
| `aivo.science.3.claim-because-evidence` | `...science-practices.3.claim-because-evidence` | — | 3 | science-practices | 2.claim-with-one-support | claim with "because" citing recorded data; picks supporting table row | aivoScope |
| `aivo.science.3.frame-testable-question` | `...science-practices.3.frame-testable-question` | — | 3 | science-practices | 1.sort-testable-questions | restates wondering naming change + observe; sorts questions by testability | aivoScope |
| `aivo.science.3.graph-collected-data` | `...science-practices.3.graph-collected-data` | — | 3 | science-practices | 2.measure-in-centimeters | repeated measurements into labeled table; bar graph matching values | aivoScope |
| `aivo.science.3.predict-with-model` | `...science-practices.3.predict-with-model` | — | 3 | science-practices | 2.compare-model-to-real | model-based prediction; tests and marks whether it held | aivoScope |
| `ngss.3-PS2-2` | `u.science.ngss.3-ps2-2` | 3-PS2-2 | 3 | physical-science | 3.predict-with-model | records repeating-motion pattern; predicts next motion and checks | true disciplinary prereq `ngss.3-PS2-1` in attested graph (in-graph practice prereq used) |
| `ngss.3-PS2-3` | `u.science.ngss.3-ps2-3` | 3-PS2-3 | 3 | physical-science | 3.frame-testable-question | cause-effect question about non-contact magnet/static interaction; sorts answerable questions | |
| `ngss.3-PS2-4` | `u.science.ngss.3-ps2-4` | 3-PS2-4 | 3 | physical-science | 3-PS2-3, 3-5-ETS1-1 | problem a magnet could solve, with how; one success criterion | |
| `ngss.3-LS2-1` | `u.science.ngss.3-ls2-1` | 3-LS2-1 | 3 | life-science | 1-LS1-2 | claim that group living helps named animal + evidence; matches group behaviors to benefits | |
| `ngss.3-LS3-1` | `u.science.ngss.3-ls3-1` | 3-LS3-1 | 3 | life-science | 1-LS3-1 | offspring resemble parents in trait data; variation within siblings | |
| `ngss.3-LS3-2` | `u.science.ngss.3-ls3-2` | 3-LS3-2 | 3 | life-science | 3-LS3-1 | matches trait difference to environmental cause; environment-not-inheritance explanation | |
| `ngss.3-LS4-1` | `u.science.ngss.3-ls4-1` | 3-LS4-1 | 3 | life-science | 2-LS4-1 | records organism kind from fossils; infers long-ago environment | |
| `ngss.3-LS4-2` | `u.science.ngss.3-ls4-2` | 3-LS4-2 | 3 | life-science | 3-LS3-1 | which trait version survives a named pressure, and why; cites card/table evidence | |
| `ngss.3-LS4-3` | `u.science.ngss.3-ls4-3` | 3-LS4-3 | 3 | life-science | 2-LS4-1 | thrive/struggle/cannot-survive sort with need-based reasons; argues one cannot-survive case | |
| `ngss.3-LS4-4` | `u.science.ngss.3-ls4-4` | 3-LS4-4 | 3 | life-science | 3-LS4-3, 3-5-ETS1-2 | describes environmental change and affected organisms; judges proposed solution with evidence | |
| `ngss.3-ESS2-1` | `u.science.ngss.3-ess2-1` | 3-ESS2-1 | 3 | earth-space-science | K-ESS2-1, 3.graph-collected-data | seasonal weather table; graph used to state typical conditions | |
| `ngss.3-ESS2-2` | `u.science.ngss.3-ess2-2` | 3-ESS2-2 | 3 | earth-space-science | 3-ESS2-1 | climate facts for 2+ world regions; describes differences citing source | |
| `ngss.3-ESS3-1` | `u.science.ngss.3-ess3-1` | 3-ESS3-1 | 3 | earth-space-science | 3-ESS2-1, 3.claim-because-evidence | merit claim about hazard-reduction design; supports with evidence on how it works | |
| `ngss.3-5-ETS1-1` | `u.science.ngss.3-5-ets1-1` | 3-5-ETS1-1 | 3 | engineering-in-science | K-2-ETS1-1 | design problem with 2+ success criteria; names material/time/cost limits | band_scope_sequence_pending |
| `ngss.3-5-ETS1-2` | `u.science.ngss.3-5-ets1-2` | 3-5-ETS1-2 | 3 | engineering-in-science | 3-5-ETS1-1 | 2+ solutions; scored/ranked against shared criteria | band_scope_sequence_pending |
| `ngss.3-5-ETS1-3` | `u.science.ngss.3-5-ets1-3` | 3-5-ETS1-3 | 3 | engineering-in-science | 3-5-ETS1-2, 3.frame-testable-question | fair test varying one thing; failure points → one improvement | band_scope_sequence_pending |

### Open flags for the SME (grade 3)

- The separate `ngss.eng.3-5.ETS1-*` skills (subject stem_engineering,
  framework NGSS-Engineering, graph `ngss-engineering-design-3-5`) cover
  the same band PEs for the engineering tutor; the science-subject
  skills here are deliberate variants for the science universe (the
  manifest's mechanical match keys on framework NGSS, which those do not
  carry). Ids do not collide after normalization.
- `ngss.3-PS2-2` leans on the in-graph modeling practice; its true
  disciplinary prerequisite (`ngss.3-PS2-1`) is attested in
  `ngss-science-3-8` and cannot be referenced cross-graph.

## Grades 4-5

Scope: the 35 science universe entries with grade 4 or 5. 4 existing
skills completed (annotation fields only) in the attested
`ngss-science-3-8` graph; 32 new draft skills (24 NGSS-coded, 8
Aivo-native practices) in `k12w1-science-k-8`.

### Skills completed in existing (attested) graphs — annotation fields only

| skill id | universe entries | code | grade | subDomain | prerequisites | evidence (abbrev.) | flags/notes |
|---|---|---|---|---|---|---|---|
| `ngss.4-PS3-1` | `u.science.ngss.4-ps3-1` | 4-PS3-1 | 4 | physical-science | 3-PS2-1 | faster ball moves target farther = more energy; compares two collisions with evidence | |
| `ngss.4-ESS2-1` | `u.science.ngss.4-ess2-1` | 4-ESS2-1 | 4 | earth-space-science | (none, EP) | weathering tests (freeze-thaw, jar shaking, acid drip) on rock samples; before-after size/mass/surface matched to cause | graph_local_entry_point (K-2 earth grounding in `k12w1-science-k-8`); scope_conflict: erosion-rate remainder split to draft `ngss.4-ESS2-1.erosion` (both list the entry) |
| `ngss.5-PS1-1` | `u.science.ngss.5-ps1-1` | 5-PS1-1 | 5 | physical-science | (none, EP) | dot/bead particle model for smell, dissolving, balloon; locates 'invisible' matter | graph_local_entry_point (K-2 matter grounding in attested `ngss-k2-physical-science`) |
| `ngss.5-ESS1-1` | `u.science.ngss.5-ess1-1` | 5-ESS1-1 | 5 | earth-space-science | (none, EP) | sun-closest claim with near/far identical-flashlight comparison; sun outshines farther stars that may emit more light | graph_local_entry_point (grade-1 sky grounding in `k12w1-science-k-8`); sme_accuracy (see post-review fixes: no monotonic distance→brightness rule across different stars) |

### New draft skills — expansion graph `k12w1-science-k-8`

| skill id | universe entries | code | grade | subDomain | prerequisites | evidence (abbrev.) | flags/notes |
|---|---|---|---|---|---|---|---|
| `aivo.science.4.choose-tools-and-units` | `...science-practices.4.choose-tools-and-units` | — | 4 | science-practices | 2.measure-in-centimeters | picks tool+unit for mass/volume/length/temperature; records value with unit | aivoScope |
| `aivo.science.4.plan-a-fair-test` | `...science-practices.4.plan-a-fair-test` | — | 4 | science-practices | 3.frame-testable-question | plan names one changed variable + constants; fixes an unfair plan | aivoScope |
| `aivo.science.4.revise-a-model` | `...science-practices.4.revise-a-model` | — | 4 | science-practices | 3.predict-with-model | revises model after new observations; labels change and its cause | aivoScope |
| `aivo.science.4.weigh-a-classmates-claim` | `...science-practices.4.weigh-a-classmates-claim` | — | 4 | science-practices | 3.claim-because-evidence | table values for/against classmate's claim; names missing data | aivoScope |
| `ngss.4-PS3-2` | `u.science.ngss.4-ps3-2` | 4-PS3-2 | 4 | physical-science | (none, EP) | station observations of sound/light/heat/current acting at a distance; two as energy-transfer evidence | graph_local_entry_point (true prereqs `ngss.4-PS3-1`, 1-PS4 attested) |
| `ngss.4-PS3-3` | `u.science.ngss.4-ps3-3` | 4-PS3-3 | 4 | physical-science | 4-PS3-2 | collision question + prediction; where the energy went | |
| `ngss.4-PS3-4` | `u.science.ngss.4-ps3-4` | 4-PS3-4 | 4 | physical-science | 4-PS3-2, 3-5-ETS1-3 | builds/tests converter device; names forms in/out, improves after test | |
| `ngss.4-PS4-1` | `u.science.ngss.4-ps4-1` | 4-PS4-1 | 4 | physical-science | 4.revise-a-model | rope/spring/water wave model with amplitude+wavelength; waves move floating object | true prereq `ngss.1-PS4-1` attested (in-graph practice prereq used) |
| `ngss.4-PS4-2` | `u.science.ngss.4-ps4-2` | 4-PS4-2 | 4 | physical-science | 4.revise-a-model | source→object→eye light path model; why blocked path = unseen | true prereq `ngss.1-PS4-2` attested (in-graph practice prereq used) |
| `ngss.4-PS4-3` | `u.science.ngss.4-ps4-3` | 4-PS4-3 | 4 | physical-science | 4-PS4-1, 3-5-ETS1-2 | pattern-coded message design; compares two designs on shared criteria | |
| `ngss.4-LS1-1` | `u.science.ngss.4-ls1-1` | 4-LS1-1 | 4 | life-science | 1-LS1-1 | structures matched to survival/growth/behavior/reproduction jobs; claim + evidence for one | |
| `ngss.4-LS1-2` | `u.science.ngss.4-ls1-2` | 4-LS1-2 | 4 | life-science | 4-LS1-1 | stimulus→sense organ→brain→response model; compares reflex vs remembered choice | |
| `ngss.4-ESS1-1` | `u.science.ngss.4-ess1-1` | 4-ESS1-1 | 4 | earth-space-science | 3-LS4-1 | orders rock layers oldest→newest; fossil-in-layer as landscape evidence | |
| `ngss.4-ESS2-1.erosion` | `u.science.ngss.4-ess2-1` | 4-ESS2-1 | 4 | earth-space-science | 2-ESS2-1 | stream-table erosion-rate test; amount moved under different conditions matched to cause | scope_conflict variant of attested `ngss.4-ESS2-1` (both list the entry) |
| `ngss.4-ESS2-2` | `u.science.ngss.4-ess2-2` | 4-ESS2-2 | 4 | earth-space-science | 2-ESS2-2 | marks clusters of mountains/volcanoes/quake zones; describes one pattern | |
| `ngss.4-ESS3-1` | `u.science.ngss.4-ess3-1` | 4-ESS3-1 | 4 | earth-space-science | 4-PS3-2 | research chart: source, renewable?, one environmental effect; cites sources | |
| `ngss.4-ESS3-2` | `u.science.ngss.4-ess3-2` | 4-ESS3-2 | 4 | earth-space-science | 3-ESS3-1, 3-5-ETS1-2 | 2+ hazard-impact-reduction solutions; compared on shared criteria | |
| `aivo.science.5.average-repeated-trials` | `...science-practices.5.average-repeated-trials` | — | 5 | science-practices | 4.choose-tools-and-units | averages per condition; plots averages, why not single trial | aivoScope |
| `aivo.science.5.claim-evidence-reasoning` | `...science-practices.5.claim-evidence-reasoning` | — | 5 | science-practices | 4.weigh-a-classmates-claim | CER paragraph with science-idea reasoning; identifies parts in a model paragraph | aivoScope |
| `aivo.science.5.model-unseen-process` | `...science-practices.5.model-unseen-process` | — | 5 | science-practices | 4.revise-a-model | labeled model of unwatchable process; traces a full path | aivoScope |
| `aivo.science.5.name-the-variables` | `...science-practices.5.name-the-variables` | — | 5 | science-practices | 4.plan-a-fair-test | labels independent/dependent variables; lists constants and why one matters | aivoScope |
| `ngss.5-PS1-2` | `u.science.ngss.5-ps1-2` | 5-PS1-2 | 5 | physical-science | 5.average-repeated-trials | before/after weighing across melt/dissolve/mix; total unchanged | true prereq `ngss.5-PS1-1` attested (in-graph practice prereq used) |
| `ngss.5-PS1-3` | `u.science.ngss.5-ps1-3` | 5-PS1-3 | 5 | physical-science | 4.choose-tools-and-units | measures properties of unknowns; identifies with 2+ recorded properties | |
| `ngss.5-PS1-4` | `u.science.ngss.5-ps1-4` | 5-PS1-4 | 5 | physical-science | 5-PS1-3, 5.name-the-variables | mixes substance pairs, records; sorts by new-substance signs | |
| `ngss.5-PS2-1` | `u.science.ngss.5-ps2-1` | 5-PS2-1 | 5 | physical-science | 5.claim-evidence-reasoning | objects fall toward Earth's center claim + globe model; 'down' differs by location | |
| `ngss.5-PS3-1` | `u.science.ngss.5-ps3-1` | 5-PS3-1 | 5 | physical-science | 5-LS1-1 | sun→plants→food→warmth/motion energy diagram; names food energy's origin | |
| `ngss.5-LS1-1` | `u.science.ngss.5-ls1-1` | 5-LS1-1 | 5 | life-science | 2-LS2-1 | water-only seedling / stable soil weight as evidence; answers the soil challenge | |
| `ngss.5-LS2-1` | `u.science.ngss.5-ls2-1` | 5-LS2-1 | 5 | life-science | 5-LS1-1, 5.model-unseen-process | food web with decomposers + air/water/soil arrows; traces decay path | |
| `ngss.5-ESS1-2` | `u.science.ngss.5-ess1-2` | 5-ESS1-2 | 5 | earth-space-science | 1-ESS1-2 | graphs shadow data, points out pattern; one seasonal pattern from charts | |
| `ngss.5-ESS2-1` | `u.science.ngss.5-ess2-1` | 5-ESS2-1 | 5 | earth-space-science | 3-ESS2-2, 5.model-unseen-process | models two-sphere interaction; labels spheres | |
| `ngss.5-ESS2-2` | `u.science.ngss.5-ess2-2` | 5-ESS2-2 | 5 | earth-space-science | 2-ESS2-3 | graph/proportional model of water reservoirs; little-fresh-water statement | |
| `ngss.5-ESS3-1` | `u.science.ngss.5-ess3-1` | 5-ESS3-1 | 5 | earth-space-science | 4-ESS3-1 | one community protection practice from sources; how it protects, cited | |

### Open flags for the SME (grades 4-5)

- Three grade 4-5 physical-science skills lean on in-graph practice
  prerequisites because their true disciplinary prerequisites are
  attested cross-graph (see table notes): `4-PS4-1`, `4-PS4-2`
  (1-PS4 light/sound), `5-PS1-2` (5-PS1-1 particle model). `4-PS3-2`
  is a graph-local entry point for the same reason.
- `ngss.5-PS2-1` is evidenced with "falls toward Earth's center";
  NGSS 5-PS2-1's own framing is "directed down". The center framing is
  what the globe-model evidence actually shows and avoids teaching
  "down" as absolute; SME to confirm it is acceptable at grade 5
  (sme_accuracy).
- `ngss.5-LS1-1`'s soil-weight evidence is the classic Van Helmont-style
  observation; stated as "barely changes" rather than "does not change"
  for accuracy (minerals do come from soil). SME to confirm framing
  (sme_accuracy).

## Grade 6 — part 1: practices, engineering, physical science

Scope: the grade-6 science-practices (4), engineering-in-science (4) and
physical-science (19) universe entries, plus the six MS entries matched
to existing skills across all sub-domains. **Every MS-coded row below
carries `band_scope_sequence_pending`** (band-start placement at grade
6). 6 existing skills completed (annotation fields only) in the attested
`ngss-science-3-8` graph; 25 new draft skills in `k12w1-science-k-8`.

### Skills completed in existing (attested) graphs — annotation fields only

NOTE for the SME/integrator: four of these attested skills carry
gradeBand 7 or 8 (the ngss-science-3-8 seed stamped MS PEs across 6-8),
while the universe places every MS PE at grade 6. gradeBand is an
attested fact this slice may not change; the mismatch is part of the
pending band scope-and-sequence decision.

| skill id | universe entries | code | gradeBand | subDomain | prerequisites | evidence (abbrev.) | flags/notes |
|---|---|---|---|---|---|---|---|
| `ngss.MS-PS1-1.g6` | `u.science.ngss.ms-ps1-1` | MS-PS1-1 | 6 | physical-science | 5-PS1-1 | ball-and-stick models of simple molecules; names kind and count of each atom in the model | band_scope_sequence_pending; scope_conflict: extended-structures remainder split to draft `ngss.MS-PS1-1.g6.extended` (both list the entry) |
| `ngss.MS-LS1-1.g6` | `u.science.ngss.ms-ls1-1` | MS-LS1-1 | 6 | life-science | 3-LS1-1 | records cells on slides/micrographs; argues all living things have cells | band_scope_sequence_pending |
| `ngss.MS-PS2-2.g7` | `u.science.ngss.ms-ps2-2` | MS-PS2-2 | 7 | physical-science | 4-PS3-1 | force/mass cart investigation with controls; motion change depends on force and mass | band_scope_sequence_pending; gradeBand 7 vs universe grade 6 |
| `ngss.MS-LS2-4.g7` | `u.science.ngss.ms-ls2-4` | MS-LS2-4 | 7 | life-science | (none, EP) | argument from before/after ecosystem data; separates evidence from reasoning | band_scope_sequence_pending; gradeBand 7 vs universe grade 6; graph_local_entry_point (elementary ecosystems grounding in `k12w1-science-k-8`) |
| `ngss.MS-ESS1-1.g8` | `u.science.ngss.ms-ess1-1` | MS-ESS1-1 | 8 | earth-space-science | 5-ESS1-1 | lamp-and-globe moon-phase cycle; eclipses from the Moon's tilted orbit, seasons from the tilt of Earth's rotation axis relative to its orbital plane | band_scope_sequence_pending; gradeBand 8 vs universe grade 6; post-review fix: seasons no longer attributed to Earth's "tilted orbit" |
| `ngss.MS-PS3-1.g8` | `u.science.ngss.ms-ps3-1` | MS-PS3-1 | 8 | physical-science | MS-PS2-2.g7 | KE-vs-mass and KE-vs-speed graphs; proportional to mass, faster with speed | band_scope_sequence_pending; gradeBand 8 vs universe grade 6 |

### New draft skills — expansion graph `k12w1-science-k-8` (all gradeBand 6)

All MS-coded ids below append `.g6` (existing-seed convention for MS
PEs, and the plain `ngss.MS-ETS1-*` ids are taken by the attested
stem_engineering skills).

| skill id | universe entries | code | subDomain | prerequisites | evidence (abbrev.) | flags/notes |
|---|---|---|---|---|---|---|
| `aivo.science.6.compute-from-data` | `...science-practices.6.compute-from-data` | — | science-practices | 5.average-repeated-trials | organizes table/spreadsheet; computes total/difference/rate answering the question | aivoScope |
| `aivo.science.6.model-system-parts` | `...science-practices.6.model-system-parts` | — | science-practices | 5.model-unseen-process | model with parts/inputs/outputs; explains one interaction | aivoScope |
| `aivo.science.6.refine-to-measurable` | `...science-practices.6.refine-to-measurable` | — | science-practices | 5.name-the-variables | rewrites question with measurable quantities + relationship; checks against tools | aivoScope |
| `aivo.science.6.sort-evidence-from-opinion` | `...science-practices.6.sort-evidence-from-opinion` | — | science-practices | 5.claim-evidence-reasoning | marks evidence/opinion/inference in article; which statements truly support | aivoScope |
| `ngss.MS-ETS1-1.g6` | `u.science.ngss.ms-ets1-1` | MS-ETS1-1 | engineering-in-science | 3-5-ETS1-1 | problem definition with measurable criteria + science limits; impact on people/nature in constraints | band_scope_sequence_pending; science variant of attested stem_engineering `ngss.MS-ETS1-1` |
| `ngss.MS-ETS1-2.g6` | `u.science.ngss.ms-ets1-2` | MS-ETS1-2 | engineering-in-science | MS-ETS1-1.g6 | criteria matrix scoring; justified recommendation | band_scope_sequence_pending; science variant |
| `ngss.MS-ETS1-3.g6` | `u.science.ngss.ms-ets1-3` | MS-ETS1-3 | engineering-in-science | MS-ETS1-2.g6 | best-per-criterion analysis; recombined design with expected gain | band_scope_sequence_pending; science variant |
| `ngss.MS-ETS1-4.g6` | `u.science.ngss.ms-ets1-4` | MS-ETS1-4 | engineering-in-science | MS-ETS1-3.g6 | data-producing model; 2+ test-modify cycles recorded | band_scope_sequence_pending; science variant |
| `ngss.MS-PS1-2.g6` | `u.science.ngss.ms-ps1-2` | MS-PS1-2 | physical-science | 5-PS1-4 | property table before/after interaction; reaction vs no-reaction justified | band_scope_sequence_pending |
| `ngss.MS-PS1-3.g6` | `u.science.ngss.ms-ps1-3` | MS-PS1-3 | physical-science | MS-PS1-2.g6 | traces synthetic material from resource through chemical change; benefit + trade-off cited | band_scope_sequence_pending |
| `ngss.MS-PS1-4.g6` | `u.science.ngss.ms-ps1-4` | MS-PS1-4 | physical-science | 6.model-system-parts | particle-motion model under heating/cooling; predicts state + temperature | band_scope_sequence_pending; true prereq `ngss.5-PS1-1` attested |
| `ngss.MS-PS1-5.g6` | `u.science.ngss.ms-ps1-5` | MS-PS1-5 | physical-science | MS-PS1-2.g6 | atom-matched before/after reaction models; why mass cannot change | band_scope_sequence_pending; true conceptual sibling `ngss.MS-PS1-1.g6` attested |
| `ngss.MS-PS1-6.g6` | `u.science.ngss.ms-ps1-6` | MS-PS1-6 | physical-science | MS-PS1-2.g6, MS-ETS1-1.g6 | hand-warmer/cold-pack device; tested + modified on temperature data | band_scope_sequence_pending |
| `ngss.MS-PS1-1.g6.extended` | `u.science.ngss.ms-ps1-1` | MS-PS1-1 | physical-science | 5.model-unseen-process | molecule vs extended-structure lattice models; repeating atom pattern = no single countable molecule | band_scope_sequence_pending; scope_conflict variant of attested `ngss.MS-PS1-1.g6` (both list the entry); true prereq attested MS-PS1-1.g6 (in-graph practice prereq used) |
| `ngss.MS-PS2-1.g6` | `u.science.ngss.ms-ps2-1` | MS-PS2-1 | physical-science | 4-PS3-3, MS-ETS1-1.g6 | third-law explanation of collision; defended protection design | band_scope_sequence_pending; true prereq `ngss.MS-PS2-2.g7` attested |
| `ngss.MS-PS2-3.g6` | `u.science.ngss.ms-ps2-3` | MS-PS2-3 | physical-science | 3-PS2-3 | data-answerable questions on distance/current/turns; one strength factor identified | band_scope_sequence_pending |
| `ngss.MS-PS2-4.g6` | `u.science.ngss.ms-ps2-4` | MS-PS2-4 | physical-science | 5-PS2-1 | orbit evidence that gravity attracts; mass comparisons for strength | band_scope_sequence_pending |
| `ngss.MS-PS2-5.g6` | `u.science.ngss.ms-ps2-5` | MS-PS2-5 | physical-science | MS-PS2-3.g6 | non-contact force investigation; evaluates whether design shows a field | band_scope_sequence_pending |
| `ngss.MS-PS3-2.g6` | `u.science.ngss.ms-ps3-2` | MS-PS3-2 | physical-science | MS-PS2-5.g6 | PE change as objects move apart/together; where stored energy is greatest | band_scope_sequence_pending |
| `ngss.MS-PS3-3.g6` | `u.science.ngss.ms-ps3-3` | MS-PS3-3 | physical-science | MS-PS1-4.g6, MS-ETS1-1.g6 | insulator/spreader design; temperature-tested, improved on criteria | band_scope_sequence_pending |
| `ngss.MS-PS3-4.g6` | `u.science.ngss.ms-ps3-4` | MS-PS3-4 | physical-science | MS-PS1-4.g6, 6.refine-to-measurable | energy+mass → temperature-change investigation; small vs large samples | band_scope_sequence_pending |
| `ngss.MS-PS3-5.g6` | `u.science.ngss.ms-ps3-5` | MS-PS3-5 | physical-science | 4-PS3-3 | argues energy moved in/out when KE changed; names where it went | band_scope_sequence_pending; true prereq `ngss.MS-PS3-1.g8` attested |
| `ngss.MS-PS4-1.g6` | `u.science.ngss.ms-ps4-1` | MS-PS4-1 | physical-science | 4-PS4-1 | amplitude/wavelength/frequency read from waves; energy grows with amplitude | band_scope_sequence_pending |
| `ngss.MS-PS4-2.g6` | `u.science.ngss.ms-ps4-2` | MS-PS4-2 | physical-science | MS-PS4-1.g6 | reflect/absorb/transmit model for light + sound; predicts and checks | band_scope_sequence_pending |
| `ngss.MS-PS4-3.g6` | `u.science.ngss.ms-ps4-3` | MS-PS4-3 | physical-science | 4-PS4-3, MS-PS4-1.g6 | analog vs digital degradation summary; cited reliability argument | band_scope_sequence_pending |

### Open flags for the SME (grade 6, part 1)

- `ngss.MS-PS4-1.g6` evidence keeps the energy-amplitude relation
  qualitative ("grows with amplitude") rather than the energy ∝
  amplitude² statement, matching the MS-PS4-1 clarification's
  "describe waves with both qualitative and quantitative thinking" at
  introduction level. SME to confirm (sme_accuracy).
- `ngss.MS-PS3-1.g8`'s completed evidence states kinetic energy grows
  "in proportion to mass and much faster with speed" — the attested
  description says "relationships ... to mass and speed" without the
  square; the proportional phrasing stays within graph-reading scope.
  SME to confirm (sme_accuracy).

## Grade 6 — part 2: life science, earth & space science

Scope: the remaining 33 grade-6 entries (19 life-science, 14
earth-space-science), all new draft skills in `k12w1-science-k-8`, all
gradeBand 6, **all flagged `band_scope_sequence_pending`** (MS
band-start placement).

### New draft skills — expansion graph `k12w1-science-k-8` (all gradeBand 6, all band_scope_sequence_pending)

| skill id | universe entries | code | subDomain | prerequisites | evidence (abbrev.) | extra flags/notes |
|---|---|---|---|---|---|---|
| `ngss.MS-LS1-2.g6` | `u.science.ngss.ms-ls1-2` | MS-LS1-2 | life-science | 6.model-system-parts | labeled cell model with part functions; one part's job → whole-cell function | true prereq `ngss.MS-LS1-1.g6` attested |
| `ngss.MS-LS1-3.g6` | `u.science.ngss.ms-ls1-3` | MS-LS1-3 | life-science | MS-LS1-2.g6 | exercise heart-rate evidence of interacting systems; traces one function across systems | |
| `ngss.MS-LS1-4.g6` | `u.science.ngss.ms-ls1-4` | MS-LS1-4 | life-science | 4-LS1-1 | courtship/flower/seed-structure examples; each linked to offspring odds | |
| `ngss.MS-LS1-5.g6` | `u.science.ngss.ms-ls1-5` | MS-LS1-5 | life-science | 3-LS3-2 | separates genetic vs environmental growth influences; one both-at-once case | |
| `ngss.MS-LS1-6.g6` | `u.science.ngss.ms-ls1-6` | MS-LS1-6 | life-science | 5-LS1-1, 5-PS3-1 | CO2+water+light → sugar explanation from data; matter/energy traced on diagram | |
| `ngss.MS-LS1-7.g6` | `u.science.ngss.ms-ls1-7` | MS-LS1-7 | life-science | MS-LS1-6.g6, MS-PS1-2.g6 | food molecules rearranged to build body; alternative energy-release path | |
| `ngss.MS-LS1-8.g6` | `u.science.ngss.ms-ls1-8` | MS-LS1-8 | life-science | 4-LS1-2 | receptor→brain→response/memory path from sources; immediate vs stored examples | |
| `ngss.MS-LS2-1.g6` | `u.science.ngss.ms-ls2-1` | MS-LS2-1 | life-science | 3-LS4-3 | population vs resource data relationship; cited prediction under scarcity | |
| `ngss.MS-LS2-2.g6` | `u.science.ngss.ms-ls2-2` | MS-LS2-2 | life-science | MS-LS2-1.g6 | classifies predation/competition/mutualism; pattern across ecosystems with two examples | |
| `ngss.MS-LS2-3.g6` | `u.science.ngss.ms-ls2-3` | MS-LS2-3 | life-science | 5-LS2-1, MS-LS1-6.g6 | model separating matter cycling from energy flow; traces carbon or energy through | |
| `ngss.MS-LS2-5.g6` | `u.science.ngss.ms-ls2-5` | MS-LS2-5 | life-science | MS-LS2-1.g6, MS-ETS1-2.g6 | biodiversity-solution evaluation incl. social/economic criteria; defended recommendation | true prereq `ngss.MS-LS2-4.g7` attested |
| `ngss.MS-LS3-1.g6` | `u.science.ngss.ms-ls3-1` | MS-LS3-1 | life-science | 3-LS3-1 | gene→protein→trait model with mutation entry point; harmful/helpful/neutral sort | |
| `ngss.MS-LS3-2.g6` | `u.science.ngss.ms-ls3-2` | MS-LS3-2 | life-science | MS-LS3-1.g6 | identical-genes asexual model; two-parent mixing model explains variation | |
| `ngss.MS-LS4-1.g6` | `u.science.ngss.ms-ls4-1` | MS-LS4-1 | life-science | 4-ESS1-1 | orders organism groups by fossil appearance; extinction/new-form patterns + uniformity assumption | |
| `ngss.MS-LS4-2.g6` | `u.science.ngss.ms-ls4-2` | MS-LS4-2 | life-science | MS-LS4-1.g6 | corresponding-structure comparisons incl. fossil; closer-ancestry inference | |
| `ngss.MS-LS4-3.g6` | `u.science.ngss.ms-ls4-3` | MS-LS4-3 | life-science | MS-LS4-2.g6 | early-stage embryo similarities recorded; relatedness inference | |
| `ngss.MS-LS4-4.g6` | `u.science.ngss.ms-ls4-4` | MS-LS4-4 | life-science | 3-LS4-2 | case-based explanation of variant raising odds; trait-environment match named | |
| `ngss.MS-LS4-5.g6` | `u.science.ngss.ms-ls4-5` | MS-LS4-5 | life-science | MS-LS3-2.g6 | selective breeding / genetic modification synthesis; benefit + concern cited | |
| `ngss.MS-LS4-6.g6` | `u.science.ngss.ms-ls4-6` | MS-LS4-6 | life-science | MS-LS4-4.g6, 6.compute-from-data | trait frequency math across generations; numbers tied to selection | |
| `ngss.MS-ESS1-2.g6` | `u.science.ngss.ms-ess1-2` | MS-ESS1-2 | earth-space-science | MS-PS2-4.g6 | gravity-holds-orbits model; explains one observed motion | |
| `ngss.MS-ESS1-3.g6` | `u.science.ngss.ms-ess1-3` | MS-ESS1-3 | earth-space-science | MS-ESS1-2.g6, 6.compute-from-data | scale-property comparison from tables/models; computed scale comparison | |
| `ngss.MS-ESS1-4.g6` | `u.science.ngss.ms-ess1-4` | MS-ESS1-4 | earth-space-science | 4-ESS1-1 | relative ordering from strata+fossils; geologic time scale explained with evidence | |
| `ngss.MS-ESS2-1.g6` | `u.science.ngss.ms-ess2-1` | MS-ESS2-1 | earth-space-science | 4-ESS1-1, 6.model-system-parts | materials-cycle model with named processes; energy sources labeled | |
| `ngss.MS-ESS2-2.g6` | `u.science.ngss.ms-ess2-2` | MS-ESS2-2 | earth-space-science | 4-ESS2-2, 2-ESS1-1 | features paired to forming processes across time/space scales; fast + slow evidence | |
| `ngss.MS-ESS2-3.g6` | `u.science.ngss.ms-ess2-3` | MS-ESS2-3 | earth-space-science | MS-ESS2-2.g6 | fossil/rock/continent-shape/seafloor data; 2+ data sets support plate motion | |
| `ngss.MS-ESS2-4.g6` | `u.science.ngss.ms-ess2-4` | MS-ESS2-4 | earth-space-science | 5-ESS2-1 | sun+gravity water-cycle model; parcel traced through 4+ steps | |
| `ngss.MS-ESS2-5.g6` | `u.science.ngss.ms-ess2-5` | MS-ESS2-5 | earth-space-science | 3-ESS2-1 | tracks air mass/front in map+station data; interaction tied to weather change | |
| `ngss.MS-ESS2-6.g6` | `u.science.ngss.ms-ess2-6` | MS-ESS2-6 | earth-space-science | MS-ESS2-5.g6, 3-ESS2-2 | uneven-heating + rotation circulation model; explains one regional climate | |
| `ngss.MS-ESS3-1.g6` | `u.science.ngss.ms-ess3-1` | MS-ESS3-1 | earth-space-science | MS-ESS2-1.g6, 4-ESS3-1 | resource locations ← concentrating geoscience process; map/data evidence | |
| `ngss.MS-ESS3-2.g6` | `u.science.ngss.ms-ess3-2` | MS-ESS3-2 | earth-space-science | 4-ESS3-2 | hazard recurrence analysis; forecast + mitigation technology justified | |
| `ngss.MS-ESS3-3.g6` | `u.science.ngss.ms-ess3-3` | MS-ESS3-3 | earth-space-science | 5-ESS3-1, MS-ETS1-1.g6 | monitoring+mitigation method with measurable indicators; principle-based justification | |
| `ngss.MS-ESS3-4.g6` | `u.science.ngss.ms-ess3-4` | MS-ESS3-4 | earth-space-science | 5-ESS3-1, 6.sort-evidence-from-opinion | population/consumption data → Earth-system impact argument; answers a counterclaim | |
| `ngss.MS-ESS3-5.g6` | `u.science.ngss.ms-ess3-5` | MS-ESS3-5 | earth-space-science | MS-ESS2-6.g6, 6.refine-to-measurable | questions distinguishing warming factors; each matched to the data set answering it | |

### Open flags for the SME (grade 6, part 2)

- `ngss.MS-LS4-3.g6` uses "pictured embryos" (the PE's own framing of
  comparing embryological development in diagrams); evidence avoids
  the discredited strong recapitulation claim and sticks to observed
  early-stage similarity (sme_accuracy).
- `ngss.MS-ESS3-5.g6` keeps the factor question open-ended (human
  activities and natural processes both named as candidates the data
  can distinguish), per the PE's "clarify evidence of the factors";
  SME to confirm the framing is acceptable where districts expect the
  attribution conclusion stated outright (sme_accuracy).
- `ngss.MS-LS3-1.g6` compresses gene→protein→trait to a model without
  transcription/translation detail, consistent with the MS assessment
  boundary (no biochemical mechanism); SME to confirm.

## Grades 7-8

Scope: the 8 grade-7/8 science universe entries, all Aivo-native
science-practices (aivoScope — the NGSS disciplinary PEs for 7-8 sit at
grade 6 under the band-start placement above). 8 new draft skills in
`k12w1-science-k-8`; no framework codes (none exist for these).

### New draft skills — expansion graph `k12w1-science-k-8`

| skill id | universe entries | grade | subDomain | prerequisites | evidence (abbrev.) | flags/notes |
|---|---|---|---|---|---|---|
| `aivo.science.7.argue-with-counterargument` | `...science-practices.7.argue-with-counterargument` | 7 | science-practices | 6.sort-evidence-from-opinion | argument with 2+ pieces of evidence; states and answers one counterargument | aivoScope |
| `aivo.science.7.find-patterns-and-error` | `...science-practices.7.find-patterns-and-error` | 7 | science-practices | 6.compute-from-data | patterns/outliers + likely error sources; how an error could change the conclusion | aivoScope |
| `aivo.science.7.justify-trials-and-controls` | `...science-practices.7.justify-trials-and-controls` | 7 | science-practices | 6.refine-to-measurable | design names controls + trial count; justifies the count | aivoScope |
| `aivo.science.7.test-model-limits` | `...science-practices.7.test-model-limits` | 7 | science-practices | 6.model-system-parts | model vs new data hits/misses; where it predicts well vs breaks | aivoScope |
| `aivo.science.8.compare-competing-models` | `...science-practices.8.compare-competing-models` | 8 | science-practices | 7.test-model-limits | what each model explains/cannot; argues which explains more | aivoScope |
| `aivo.science.8.evaluate-published-claims` | `...science-practices.8.evaluate-published-claims` | 8 | science-practices | 7.argue-with-counterargument | sample size/controls/repeatability check; which weakness undercuts most | aivoScope |
| `aivo.science.8.question-to-decide` | `...science-practices.8.question-to-decide` | 8 | science-practices | 7.justify-trials-and-controls | questions for a two-explanation phenomenon; picks the deciding question | aivoScope |
| `aivo.science.8.read-relationships-from-graphs` | `...science-practices.8.read-relationships-from-graphs` | 8 | science-practices | 7.find-patterns-and-error | linear-or-not from graph with visual evidence; interpolated estimate with stated confidence | aivoScope |

## Wave-1 science slice — completion summary

All 173 K-8 science entries in `manifest-science.json` are skill-layer
complete (`layers.skill.complete: true` in the coverage report):

| grade | completed existing | new NGSS-coded | new aivoScope |
|---|---|---|---|
| K | 4 | 10 | 4 |
| 1 | 4 | 5 | 4 |
| 2 | 4 | 7 | 4 |
| 3 | 2 | 16 | 4 |
| 4 | 2 | 13 | 4 |
| 5 | 2 | 11 | 4 |
| 6 | 6 | 54 | 4 |
| 7 | 0 | 0 | 4 |
| 8 | 0 | 0 | 4 |
| **total** | **24** | **116** | **36** |

(The three post-review scope_conflict variants — `ngss.K-PS2-2.analyze`,
`ngss.4-ESS2-1.erosion`, `ngss.MS-PS1-1.g6.extended` — are counted in the
new-NGSS-coded column; each shares its universe entry with the attested
skill it splits from.)

No entry was uncoverable; nothing was forced — the deliberate
re-framings are flagged above (`5-PS2-1` gravity framing, `5-LS1-1`
soil evidence, and the post-review `5-ESS1-1` star-brightness evidence)
rather than asserted.

Totals for the expansion graph `k12w1-science-k-8`: 152 draft skills
(116 NGSS-coded, 36 Aivo-native), grades authored ascending K→8, all
prerequisites within-graph, status draft v0.1.0, provenance
`ai_drafted`, reviewer `null`.

## Post-review fixes — adversarial review of the K12-2 science slice

An adversarial review of this slice surfaced scope and accuracy defects;
all were fixed as below. Attested skills were touched only in the
annotation fields this slice itself added (evidenceStatements and peers);
no attested id, title, description, frameworkRefs or prerequisites
changed.

### scope_conflict splits (evidence exceeded the attested description)

Per the conventions' scope_conflict pattern: the attested skill's
evidence was trimmed to what its description honestly teaches, a NEW
draft skill with a variant-suffix id carries the remainder, BOTH skills
list the shared universe entry, and the rows above carry the flag.

| universe entry | attested skill (trimmed to) | new draft variant (carries) |
|---|---|---|
| `u.science.ngss.k-ps2-2` | `ngss.K-PS2-2` — changing an object's direction with a push or pull | `ngss.K-PS2-2.analyze` — analyzing test data on speed-or-direction change against the design's intent |
| `u.science.ngss.4-ess2-1` | `ngss.4-ESS2-1` — observing/measuring weathering's effects on rocks | `ngss.4-ESS2-1.erosion` — measuring the rate of erosion (transport) by water, ice, wind, or vegetation |
| `u.science.ngss.ms-ps1-1` | `ngss.MS-PS1-1.g6` — modeling the atomic composition of simple molecules | `ngss.MS-PS1-1.g6.extended` — modeling extended structures (e.g. a salt crystal lattice); the universe descriptor explicitly requires extended structures, so trimming alone would have left the entry's scope uncovered |

### sme_accuracy addition

- `ngss.5-ESS1-1` (attested completion): the original evidence 2 had the
  learner ordering star cards by distance and matching each to apparent
  brightness — a false monotonic distance→brightness rule across
  different stars (intrinsic luminosity varies). Reframed to the PE's
  actual claim: identical-source near/far comparison, and the sun versus
  other stars that may emit more light. Flagged sme_accuracy.

### Complete list of post-review fixes

1. `ngss.K-PS2-2` (attested): evidence trimmed from speed-change and
   design-evaluation-plus-revision to the description's direction-change
   scope; remainder → `ngss.K-PS2-2.analyze` (scope_conflict, above).
2. `ngss.4-ESS2-1` (attested): evidence trimmed from erosion transport
   to the description's weathering scope; remainder →
   `ngss.4-ESS2-1.erosion` (scope_conflict, above).
3. `ngss.MS-ESS1-1.g8` (attested): evidence had seasons following
   "Earth's tilted orbit" — the canonical misconception. Reworded:
   seasons follow the tilt of Earth's rotation AXIS relative to its
   orbital plane; the eclipse half is tied explicitly to the Moon's
   tilted orbit so the two cannot be crossed again.
4. `ngss.2-LS2-1` (new skill): description was a near-verbatim copy of
   the universe descriptor; reworded with different structure and verbs.
5. `ngss.MS-LS2-3.g6` (new skill): description was the descriptor/PE
   with one word changed; reworded.
6. `ngss.MS-PS1-1.g6` (attested): evidence reached extended structures
   (salt crystal lattice) beyond the attested simple-molecules
   description; trimmed, remainder → `ngss.MS-PS1-1.g6.extended`
   (scope_conflict, above — the entry's descriptor requires extended
   structures).
7. `ngss.K-PS2-1` (attested): evidence 2 added direction comparisons
   beyond the attested strength-only description; reworded to a
   gentle-vs-strong (strength) comparison.
8. `ngss.5-ESS1-1` (attested): false monotonic distance→brightness
   evidence reframed; sme_accuracy flag added (above).
9. PE-paraphrase descriptions reworded (structure and verbs now differ
   from the PE/descriptor): `ngss.MS-ESS3-3.g6`, `ngss.4-PS3-2`,
   `ngss.MS-PS2-1.g6`.
10. Aivo-native descriptions that tracked their universe descriptors too
    closely reworded (structure and verbs now differ):
    `aivo.science.6.compute-from-data`,
    `aivo.science.5.model-unseen-process`,
    `aivo.science.6.refine-to-measurable`,
    `aivo.science.7.test-model-limits`,
    `aivo.science.8.read-relationships-from-graphs`.

Counts in the sections above were corrected for the three new variant
skills (K-2: 34 new drafts / 22 NGSS-coded; grades 4-5: 32 / 24;
grade 6 part 1: 25 new drafts; totals: 152 draft skills / 116
NGSS-coded). Everything remains DRAFT, provenance `ai_drafted`,
reviewer `null`.

## Wave 2 shared-ETS evidence follow-up

The Wave 2 engineering integration review added matching engineering universe references to the ten existing ETS nodes, preserving the science sub-domain and all protected semantic fields. It also tightened two permitted evidence annotations within their existing scope: K-2-ETS1-1 now requires both an accessible question and a gathered fact; MS-ETS1-1.g6 now checks effects on people and on the natural environment. The engineering review sheet records these independent findings. No new human approval, reviewer identity or attestation is added, and this narrow follow-up does not purport to repeat the full Wave 1 review.
