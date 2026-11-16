# K12-3 draft item bank

The draft item layer covers all 4,222 K–12 universe entries in all 16
subjects. Each of the 6,270 evidence statements has an easier, on-level and
harder draft, which fills all 18,810 slots in the work order.
"Draft" in this document names where the items came from: an AI drafted
them. The bank's review status is `reviewed`.

## Origin and review

| | Recorded as | Where |
|---|---|---|
| Origin | provenance `ai_drafted` on the bank and on all 18,810 items | `bank.json` and every shard |
| Review | status `reviewed`, reviewer `owner-attested:2026-11-06` on the bank and on all 18,810 items | `bank.json` and every shard |
| Content attested | reviewer `owner-attested:2026-11-14`, 18,810 items, sha256 `8d764a98d813b539d01d2a7f4b37f5e09ff03b516db91b76693e41d5a6f97861` | `attestation` in `bank.json` |

All v3 records have provenance `ai_drafted`: it records where the items came
from, and a review never rewrites it. On 2026-11-06 the project owner
attested that every v3 item had been human reviewed, so the bank status is
`reviewed` and the bank and every record carry reviewer
`owner-attested:2026-11-06`. The attestation names no individual reviewers.
The validator allows exactly two states: `draft` with reviewer `null`
everywhere, or `reviewed` with a review record on the bank and on every item.
The owner's integration confirmation also covers the 63 K-3 prompt and
response corrections retained from the Homework Helper branch.

On 2026-11-14 the repository owner confirmed in writing that their approval
of the repository's generated material covers this bank ("My approval covers
those two sets as well"; the other set is the studio practice lesson copy,
recorded in `docs/teaching-studios/studio-kind-checklist.json`). No item has
changed since the bank reached main on 2026-11-06 with those 63 corrections.
The confirmation is the `attestation` in `bank.json`: who attested, how many
items, and the sha256 of the item content it covers. Each item keeps its
2026-11-06 review record; nothing was restamped. Like the first attestation,
this one names no individual reviewer and is not an independent
subject-specialist review.

The digest is `bankContentDigest` in
`scripts/curriculum/k12-3-validate-bank.mjs`: every item without its review
record, keys sorted, items ordered by item key. The validator fails when the
bank no longer holds exactly that content, so an item edited or regenerated
after 2026-11-14 cannot pass as attested. The way out is to remove the stale
`attestation` or to record a new one from the owner. An attestation is a
dated human act: a tool never refreshes the digest on its own.

Independent item checks support authoring coverage. Import, calibration and
runtime delivery require separate decisions; neither attestation grants them.
To the bank importer v3 is still `pending_review`
(`docs/onboarding/baseline-coverage.md`): that state is computed from
`reviewedAt` and per-item `review` blocks, which this bank's layout refuses,
and production and staging serve only `approved` bank versions. The import
decision is recorded per item in the K12-7 review handoff
(`docs/assessment/k12-7-v3-review-handoff.md`), where on 2026-11-16 every v3
item is a `candidate` and none is accepted for import.

The bank lives in `packages/item-bank/data/assessment-bank-v3/`: `bank.json`
holds the bank fields and the subject list, and each subject has its own
`<subject>.json` shard, so every tracked file stays under the release gate's
5 MiB ceiling. Read and write it only through
`scripts/curriculum/item-bank-v3.mjs`, which rebuilds the single bank object
and rejects an unlisted, missing or mismatched shard, or a re-added
`assessment-bank-v3.json`.

## K–8 math

| Grade | Universe entries | Skills | Evidence statements | Draft items |
|---|---:|---:|---:|---:|
| K | 25 | 24 | 46 | 138 |
| 1 | 24 | 24 | 47 | 141 |
| 2 | 28 | 30 | 60 | 180 |
| 3 | 37 | 33 | 66 | 198 |
| 4 | 37 | 34 | 70 | 210 |
| 5 | 40 | 32 | 64 | 192 |
| 6 | 47 | 43 | 85 | 255 |
| 7 | 43 | 37 | 72 | 216 |
| 8 | 36 | 32 | 66 | 198 |
| Total | 317 | 289 | 576 | 1,728 |

The draft item layer is complete for the 317 K–8 math universe entries.
Each statement has an easier, on-level and harder item. This tranche contains
75 multiple-choice items and 1,653 constructed-response items. Constructed
responses elicit work such as drawing an angle, building a model, or explaining
a regrouping step. They require an import and scoring path that supports those
responses before delivery.

Independent checks re-solved the items and examined task scope and difficulty
in each grade. Revisions specified shape materials and graph scales, aligned
rounding and regrouping prompts with their rubrics, and made the assumptions
for compound probability explicit. The full corpus check compares stems
within v3 and against both legacy banks.

## High school math

| Catalogue grade | Skills | Evidence statements | Draft items |
|---|---:|---:|---:|
| 9 | 175 | 359 | 1,077 |
| 10 | 5 | 10 | 30 |
| 11 | 14 | 28 | 84 |
| 12 | 14 | 28 | 84 |
| Total | 208 | 425 | 1,275 |

The high school draft item layer is complete for all 216 math universe entries.
Bank grades follow the catalogue. The universe places 192 high school framework
entries at Grade 9, and some link to skills in the Grade 10–12 catalogue. At
the owner’s direction, calculus and AP Statistics contribute 12 Aivo-scope
entries each across Grades 11 and 12, with 72 draft items per course.

The high school items use constructed responses for work such as checking a
function rule, building a probability table, or giving a geometric argument.
Independent checks re-solved the items against their evidence statements.
Revisions made function domains, diagram assumptions, and the conditions for
probability comparisons explicit. Together the math tranches contain 75
multiple-choice items and 2,928 constructed-response items.

## Science and engineering

| Subject | Catalogue grade | Universe entries | Skills | Evidence statements | Draft items |
|---|---:|---:|---:|---:|---:|
| Science | K | 17 | 18 | 37 | 111 |
| Science | 1 | 13 | 13 | 26 | 78 |
| Science | 2 | 15 | 15 | 30 | 90 |
| Engineering | K | 6 | 7 | 7 | 21 |
| Engineering | 1 | 6 | 7 | 7 | 21 |
| Engineering | 2 | 6 | 7 | 7 | 21 |
| Shared HS-ETS1-2 | 10 | 2 | 1 | 1 | 3 |
| Shared HS-ETS1-3 | 11 | 2 | 1 | 1 | 3 |
| Total | | 67 | 69 | 116 | 348 |

The K–2 items use observations, model building, picture cards and supplied
test records. Learners can respond through actions, markings, AAC or another
response mode that shows the targeted evidence. Prepare the materials and cards
before presenting the task. A learner can direct a helper to handle materials or
record observations when that shows the same evidence. Independent checks
sharpened materials, test conditions and scoring.

The shared HS-ETS1-3 entries use the existing engineering skill’s ranked
design-evaluation evidence. Three Grade 11 engineering items assess the same
performance expectation for both entries. Each universe entry remains pinned
to the start of its high school band.

The shared HS-ETS1-2 entries use a new Grade 10 draft engineering skill.
Its three items ask learners to decompose a design problem, specify how the
parts connect and check that the assembled design meets the brief.

## Grade 3 science and engineering

| Subject | Universe entries | Skills | Evidence statements | Draft items |
|---|---:|---:|---:|---:|
| Science | 22 | 22 | 44 | 132 |
| Engineering | 12 | 19 | 19 | 57 |
| Total | 34 | 41 | 63 | 189 |

Six Grade 4–5 catalogue skills are linked to two engineering expectations
pinned to Grade 3 in the universe. Their 18 slots are included here and
retain their catalogue grade.

The Grade 3 tranche uses test plans, models, observations and supplied data
to assess the evidence. Prepare materials and observation records before
presenting a task that calls for them. Accept a diagram, a marked record,
AAC or directions to a helper when that response shows the same evidence.

## Grade 4 science and engineering

| Subject | Universe entries | Catalogue skills completed in this tranche | New draft items |
|---|---:|---:|---:|
| Science | 18 | 19 | 114 |
| Engineering | 9 | 9 | 27 |
| Total | 27 | 28 | 141 |

Three Grade 4 engineering skills already had their nine draft items because
they support the Grade 3 band-start entries. With those items included, all
36 Grade 4 engineering slots are filled. Items use models, test records
and diagrams. For practical tasks, a learner may direct a helper and record
observations using a drawing, an annotated record or AAC.

## Grade 5 science and engineering

| Subject | Universe entries | Catalogue skills completed in this tranche | New draft items |
|---|---:|---:|---:|
| Science | 17 | 17 | 102 |
| Engineering | 9 | 9 | 27 |
| Total | 26 | 26 | 129 |

Nine earlier items for three Grade 5 engineering skills support the
Grade 3 band-start entries. With those items included, all 36 Grade 5
engineering slots are filled. Prepare the supplied data and practical
setups before presenting the relevant tasks. Learners can direct a helper,
annotate a model or use AAC when that response shows the required evidence.

## Science, engineering, reading and writing batch

| Subject | New draft items | Newly complete universe entries at the item layer |
|---|---:|---:|
| Science | 660 | 140 |
| Engineering | 180 | 57 |
| Reading | 1,398 | 239 |
| Writing | 762 | 121 |
| Total | 3,000 | 557 |

The batch fills three difficulty slots for each of 1,000 evidence statements.

For decoding, present the printed target without supplying its pronunciation.
When learners point or use AAC, use unlabeled images or plausible spoken
alternatives that require them to read the print. An item that explicitly
measures matching speech to print starts with the spoken word. For fluency,
a learner must independently read the text before using an expression cue.

For writing, use typing, AAC or verbatim scribing when the evidence is idea
generation, organization or composition. Capture the learner's own spelling,
punctuation or letter formation when the item assesses that feature. A helper
may record the learner's choices without supplying them. Use selection when
the evidence calls for identifying or comparing a form.

## Art, executive function, geography, life skills, music and writing batch

| Subject | New draft items | Newly complete universe entries at the item layer |
|---|---:|---:|
| Art | 687 | 223 |
| Executive function | 546 | 182 |
| Geography | 702 | 234 |
| Life skills | 837 | 279 |
| Music | 225 | 75 |
| Writing | 3 | 1 |
| Total | 3,000 | 994 |

The batch fills the remaining Grade 3 CCSS W.3.8 note-sorting triplet, then
follows the work order by canonical skill ID. All 1,000 selected evidence
statements have an easier, on-level and harder draft.

Prepare the materials, maps, cards, records or audio specified by each task.
Use presenter setup in the scoring exemplar to prepare materials and clips.
Keep the setup and exemplar in the scoring view for those items.
Offer an accessible presentation of the same source data. Learners can direct
a helper when the evidence is a choice or plan. When the evidence is a
performance, use adapted tools that record the learner's own action. Use
fictional records and safe simulations for life skills tasks involving
personal information, money or emergencies.

## Music, physical education, SEL, social studies and speech batch

| Subject | New draft items | Newly complete universe entries at the item layer |
|---|---:|---:|
| Music | 441 | 147 |
| Physical education | 597 | 199 |
| Social and emotional learning | 918 | 183 |
| Social studies | 954 | 187 |
| Speech | 90 | 30 |
| Total | 3,000 | 746 |

The batch follows the work order by canonical skill ID from
`aivo.music.2.read-sol-mi-la` to `aivo.speech.12.full-conversation-control`.
All 1,000 selected evidence statements have an easier, on-level and harder
draft. Twelve Aivo-scope SEL entries are also linked to CASEL catalogue
skills, so they complete when those skills are drafted. The C3 social studies
and CASEL skills remain open, as do most speech skills.

Each staff-reading prompt names the clef and describes notes by line, space
and shape, without the pitch, syllable, count or note value being assessed.
A starting pitch or tonic appears only where the evidence supplies one. Audio
clips, sung or spoken models and partner lines are presenter material at the
start of the scoring exemplar, and those items take a constructed response.
When the evidence calls for a performance, composition, plan or explanation,
the learner produces it.

Movement tasks offer seated, assisted or adapted versions and a stop cue. A
helper may follow a route or position the learner directs, but ball skills
and other performances use the learner's own action. SEL, health and speech
items use fictional records and scenarios, let the learner answer for a
character instead of themselves, and route safety concerns to trusted adults.
For the Grade 1 speech production evidence, identification by pointing or AAC
is scored, and the learner attempts the sound only in consented practice with
an SLP. Social studies prompts supply every map, source and figure. Invented
finance, election and policy figures are labelled as given for the task, and
real figures come from dated public records.

## Reading, speech, writing and coding batch

| Subject | New draft items | Newly complete universe entries at the item layer |
|---|---:|---:|
| Coding | 747 | 120 |
| Reading | 897 | 97 |
| Speech | 141 | 48 |
| Writing | 1,215 | 273 |
| Total | 3,000 | 538 |

The batch fills the last 1,000 open evidence statements in canonical skill ID
order, from evidence 1 of `ccss.ela.7.ri.6` to `csta.depth.3.ap.15`. Each
statement has an easier, on-level and harder draft. It was drafted in
parallel with the previous batch from the 9,810-item checkpoint, then merged
by item key onto the 12,810-item bank. The combined bank was revalidated, and
its coverage report and work order were regenerated. All K–12 coding entries
are now complete at the item layer.

For reading tasks, present the source text and keep the reading or listening
conditions each item specifies. For speech tasks, use the stimulus, response
mode and observation setup given in the scoring exemplar. For dictated
spelling, say the words without showing them in print and record the
learner's own spelling. In coding tasks, use the given input and constraints,
and accept a trace, diagram or equivalent pseudocode when it shows the
required behavior.

## Speech, world languages, social studies, SEL, reading and writing batch

| Subject | New draft items | Newly complete universe entries at the item layer |
|---|---:|---:|
| Reading | 279 | 46 |
| Social and emotional learning | 66 | 12 |
| Social studies | 1,560 | 283 |
| Speech | 453 | 151 |
| World languages | 606 | 202 |
| Writing | 36 | 6 |
| Total | 3,000 | 700 |

The batch fills the last 1,000 open evidence statements, from
`aivo.speech.12.independent-voice-routine` to evidence 0 of `ccss.ela.7.ri.6`.
It covers the remaining Aivo speech skills, all world-languages skills, the
last Aivo writing skills, the C3 social studies and CASEL skills, the Grade
1–6 CCSS speaking and listening skills, and Grade 6–7 CCSS reading. With it,
the item layer is complete for every K–12 entry.

The world-languages items are written for any target language, as the skills
are. The learner prompt uses the instruction language, and each spoken or
printed target-language stimulus is described by its meaning in the presenter
material at the start of the scoring exemplar. Production exemplars may show
one marked illustration in a named language, and the criteria can be scored in
any target language. Culture items name a specific community and source.

C3 items supply every source, map, account and data set in the prompt, with
the maker, date and audience where the evidence asks the learner to weigh
them. Local and policy cases use fictional places and supplied records, and
real history keeps to well-established facts and attributed quotations.
Speech items follow the response modes each statement names; where a
statement makes production optional, the scored part is identification by
pointing or AAC, and production is practised only with an SLP. CASEL and SEL
items use rehearsed scenarios and offer a character in place of the learner.

## Presenter lines in early reading and writing

Sixty-three K–3 reading and writing drafts first carried presenter
directions in the learner prompt, such as a line telling a helper which word
to say. Those directions now sit in the presenter setup at the start of the
scoring exemplar, with the spoken words, sounds, sentences and clip sets
spelled out. The learner prompt keeps only what the learner sees and does,
including printed words that a decoding item tests. Each criterion names the
scored target. Thirty-six other flagged items keep their wording. In those
items the learner works with the other person, for example by reading,
retelling or role-playing together, and the prompt already gives the learner
everything they need.

## Work order

`item-work-order.json` lists the current catalogue evidence and all 18,810
v3 slots. Its `bank` block copies the bank's origin and review record from
`bank.json`. The draft bank fills all 18,810, with no open slots. All in-scope
K–12 universe entries have skill-layer and item-layer coverage; the lesson
layer (K12-4) is the remaining gap.
PreK and ADULT rows fall outside this K–12 work order.

An item key has the form `k12.v3.<skillId>.e<index>.<difficulty>`. The
evidence index is zero-based. The three allowed difficulty labels are
`easier`, `on_level` and `harder`. Use the exact canonical skill ID, subject
and grade from the catalogue. Difficulty changes the support, reasoning or
transfer demanded by the task. Provide four distinct choices with one key,
or an exemplar with observable criteria for a constructed response.

`legacy-triage.json` records the 229 unmapped legacy IDs at the Wave 2
baseline. Twenty math aliases were mapped after checking code, grade and
content. The remaining 209 are open, including the Grade 4 decimal alias
whose only item includes thousandths. Legacy associations grant no v3 slot
credit. The legacy bank import path is governed separately by D-11.

From the repository root, regenerate after edits in this order.

```sh
node scripts/curriculum/build-skill-crosswalk.mjs
node scripts/curriculum/k12-quality-check.mjs
node scripts/curriculum/k12-coverage-report.mjs
node scripts/curriculum/k12-3-item-work-order.mjs
node scripts/curriculum/build-skill-crosswalk.mjs --check --ratchet
node scripts/curriculum/k12-coverage-report.mjs --check --ratchet
node scripts/curriculum/k12-3-item-work-order.mjs --check
```

A change to `bank.json` or a shard also changes the bank hashes and review
record in the K12-5 objective-depth ledger: run `pnpm k12:depth`, then
`pnpm k12:depth:check`. `node scripts/curriculum/k12-3-validate-bank.mjs`
validates the bank alone and prints the attestation it carries.
