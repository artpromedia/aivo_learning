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
`ngss-k2-physical-science` graph; 33 new draft skills (21 NGSS-coded, 12
Aivo-native science-practices) in the new expansion graph
`k12w1-science-k-8` (`packages/skill-graphs/src/seeds/k12w1-science-k-8.ts`).

### Skills completed in existing (attested) graphs — annotation fields only

No id, title, description, frameworkRefs or prerequisites were changed.
`EP` = `entryPoint: true`. Evidence statements abbreviated.

| skill id | universe entries | code | grade | subDomain | prerequisites | evidence (abbrev.) | flags/notes |
|---|---|---|---|---|---|---|---|
| `ngss.K-PS2-1` | `u.science.ngss.k-ps2-1` | K-PS2-1 | K | physical-science | (none, EP) | sets up gentle-vs-strong push test; marks where object went each time | strand opener |
| `ngss.K-PS2-2` | `u.science.ngss.k-ps2-2` | K-PS2-2 | K | physical-science | K-PS2-1 | points/sorts/says sped up, slowed, or turned; yes/no on whether design did what plan said | |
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
