# SME review sheet — writing (K12-2 Wave 1)

**Everything on this sheet is DRAFT.** Provenance: `ai_drafted`. Reviewer:
`null` (no skill, evidence statement or universe mapping here has been
reviewed, approved or signed by anyone). Authored against
`data/k12-universe/writing.json` per `docs/curriculum/k12-2/CONVENTIONS.md`;
the mechanical work order is `docs/curriculum/k12-2/manifest-writing.json`.

Sections are appended per slice; later grade slices add their own sections
below.

## Grades K-1

Scope: the 51 writing universe entries with grade K or 1 (23 + 28).
6 existing skills completed (annotation fields only, covering 6 entries —
one entry, `u.writing.ccss.w-k-1`, is carried by two existing skills),
10 parent-standard judgment calls (all 10 resolved as new lettered
skills), 8 aivoScope skills with empty frameworkRefs, and 47 new draft
skills in all in the new expansion graph `k12w1-writing-k-8`
(`packages/skill-graphs/src/seeds/k12w1-writing-k-8.ts`).

### Parent-standard decisions (manifest `parentStandardSkillIds` rows)

| entry | parent skill | decision | reason |
|---|---|---|---|
| `u.writing.ccss.l-1-1a` … `l-1-1j` (10 rows) | `ccss-ela.1.L.1` | new lettered skill for every letter | Parent's attested title/description is "Use complete sentences" only. None of the lettered conventions (printing the alphabet, noun kinds, agreement, pronouns, tenses, adjectives, conjunctions, determiners, prepositions, sentence expansion) is honestly taught by a complete-sentences lesson; even L.1.1j (produce and EXPAND simple and COMPOUND sentences of four types) demands more than the parent's description teaches. |

### Skills completed in existing (attested) graphs — annotation fields only

No id, title, description, frameworkRefs or prerequisites were changed.
`EP` = `entryPoint: true`. Evidence statements abbreviated.

| skill id | universe entries | code | grade | subDomain | prerequisites | evidence (abbrev.) | flags/notes |
|---|---|---|---|---|---|---|---|
| `ccss-writing.K.W.1` | `u.writing.ccss.w-k-1` | W.K.1 | K | opinion-argument | (none, EP) | opinion piece by draw/dictate/write/assemble naming topic or book; states preference | strand opener; **duplicate_coverage** with `ccss-ela.K.W.1` (same standard seeded in two attested graphs; both completed) |
| `ccss-ela.K.W.1` | `u.writing.ccss.w-k-1` | W.K.1 | K | opinion-argument | ccss-ela.K.RF.3 | tells opinion by dictate/draw/write, names its subject; picks matching opinion of two and shows why | duplicate_coverage (see above) |
| `ccss-writing.K.W.3` | `u.writing.ccss.w-k-3` | W.K.3 | K | narrative | (none, EP) | narrates real event by draw/dictate/write/sequence cards in order; adds a reaction | strand opener |
| `ccss-writing.1.W.2` | `u.writing.ccss.w-1-2` | 1.W.2 | 1 | informative | (none, EP) | names topic + ≥2 facts by write/dictate/assemble; ending sentence | graph_local_entry_point (its K step W.K.2 is a draft skill in `k12w1-writing-k-8`, unreferencable from this attested graph) |
| `ccss-writing.1.W.5` | `u.writing.ccss.w-1-5` | 1.W.5 | 1 | revision | ccss-writing.K.W.1 | adds strengthening detail after peer/adult question; keeps piece on topic with support | |
| `ccss-ela.1.L.1` | `u.writing.ccss.l-1-1` | 1.L.1 | 1 | sentence-construction | (none, EP) | complete sentence with naming + telling part (speech/sign/write); fixes a fragment | graph_local_entry_point; **scope_conflict**: attested description teaches complete sentences only — the umbrella entry's word-form conventions remainder is the draft skill `ccss-writing.1.L.1` (both list the entry) |

### New draft skills — expansion graph `k12w1-writing-k-8` (status draft, v0.1.0)

aivoScope skills (`aivo.writing.*`) ship with EMPTY frameworkRefs by
design — no code exists and none was invented.

| skill id | universe entries | code | grade | subDomain | prerequisites | evidence (abbrev.) | flags/notes |
|---|---|---|---|---|---|---|---|
| `aivo.writing.K.three-finger-grip` | `…aivo.handwriting-transcription.k.three-finger-grip` | — | K | handwriting-transcription | (none, EP) | tripod grip kept while marking/tracing; helping hand steadies page; adapted grip aid honored | strand opener; aivoScope |
| `aivo.writing.K.copy-letters-top-down` | `…k.copy-letters-top-down` | — | K | handwriting-transcription | three-finger-grip | copies letters an adult can name; starts strokes at top; select/assemble + trace alternative | aivoScope |
| `aivo.writing.K.print-first-name` | `…k.print-first-name` | — | K | handwriting-transcription | copy-letters-top-down | prints own name, no model, capital first; tile/stamp build-then-trace alternative | aivoScope |
| `aivo.writing.K.type-own-name` | `…k.type-own-name` | — | K | handwriting-transcription | (none, EP) | presses/selects own name's letters in order on keyboard/AAC board; checks match | aivoScope; graph_local_entry_point (letter recognition lives in attested ELA graphs) |
| `ccss-writing.K.L.1b` | `u.writing.ccss.l-k-1b` | L.K.1b | K | sentence-construction | (none, EP) | names picture nouns by speech/sign/AAC; says/selects matching action word | graph_local_entry_point (oral-language foundations in attested ELA/speech graphs) |
| `ccss-writing.K.L.1c` | `u.writing.ccss.l-k-1c` | L.K.1c | K | sentence-construction | K.L.1b | singular/plural with /s/ /es/ from objects; sorts one vs. more-than-one | |
| `ccss-writing.K.L.1d` | `u.writing.ccss.l-k-1d` | L.K.1d | K | sentence-construction | K.L.1b | asks/assembles wh-question about picture; answers with right kind (person for who) | |
| `ccss-writing.K.L.1e` | `u.writing.ccss.l-k-1e` | L.K.1e | K | sentence-construction | K.L.1b | follows/gives directions with in/on/under; selects preposition for shown position | |
| `ccss-writing.K.L.1f` | `u.writing.ccss.l-k-1f` | L.K.1f | K | sentence-construction | K.L.1b | complete sentence by speech/sign/AAC/word cards; expands own sentence on request | |
| `ccss-writing.K.L.1a` | `u.writing.ccss.l-k-1a` | L.K.1a | K | sentence-construction | aivo copy-letters-top-down | prints many letters legibly (model allowed); magnetic-letter + trace alternative | |
| `ccss-writing.K.L.1` | `u.writing.ccss.l-k-1` | L.K.1 | K | sentence-construction | K.L.1a, K.L.1c, K.L.1f | applies plurals/question/position words in complete sentences while dictating; picks well-formed version | umbrella integration skill |
| `ccss-writing.K.L.2a` | `u.writing.ccss.l-k-2a` | L.K.2a | K | sentence-construction | K.L.1a | capital at first word and I; points to needed capital | |
| `ccss-writing.K.L.2b` | `u.writing.ccss.l-k-2b` | L.K.2b | K | sentence-construction | K.L.1f | points to/selects named end marks; names mark found in book | |
| `ccss-writing.K.L.2c` | `u.writing.ccss.l-k-2c` | L.K.2c | K | sentence-construction | K.L.1a | writes/selects letter for consonant sounds; letter for medial short vowel | |
| `ccss-writing.K.L.2d` | `u.writing.ccss.l-k-2d` | L.K.2d | K | sentence-construction | K.L.2c | segments CVC word, letter per sound in order; reads back own sound spelling | |
| `ccss-writing.K.L.2` | `u.writing.ccss.l-k-2` | L.K.2 | K | sentence-construction | K.L.2a, K.L.2b, K.L.2d | own sentence with capital + sound spelling + chosen end mark; points to a followed rule | umbrella integration skill |
| `ccss-writing.K.W.2` | `u.writing.ccss.w-k-2` | W.K.2 | K | informative | (none, EP) | names topic, piece by draw/dictate/write/assemble; ≥1 true fact, shares it | graph_local_entry_point (sibling K composing skills in attested graphs) |
| `ccss-writing.K.W.5` | `u.writing.ccss.w-k-5` | W.K.5 | K | revision | K.W.2 | adds detail after peer/adult question (draw/dictate/write/select); shows what got clearer | |
| `ccss-writing.K.W.6` | `u.writing.ccss.w-k-6` | W.K.6 | K | revision | K.W.2, aivo type-own-name | adds letters/words/pictures via keyboard/touch/speech-to-text with support; helps publish | |
| `ccss-writing.K.W.7` | `u.writing.ccss.w-k-7` | W.K.7 | K | research | K.W.2 | contributes idea/drawing/dictated sentence to group piece; tells one thing group learned | |
| `ccss-writing.K.W.8` | `u.writing.ccss.w-k-8` | W.K.8 | K | research | K.W.2 | answers from experience by draw/dictate/write/select; finds answer in provided source with support | |
| `aivo.writing.1.space-between-words` | `…1.space-between-words` | — | 1 | handwriting-transcription | aivo K print-first-name | ≥3-word sentence with space between every word pair (spacer tool ok); finds missing space | aivoScope |
| `aivo.writing.1.fix-wrong-letter` | `…1.fix-wrong-letter` | — | 1 | handwriting-transcription | aivo K copy-letters-top-down | erases/backspaces only the wrong letter and rewrites; continues same piece after fix | aivoScope |
| `aivo.writing.1.type-short-words` | `…1.type-short-words` | — | 1 | handwriting-transcription | aivo K type-own-name | types dictated 2-4 letter words in order; one space-bar press between words | aivoScope |
| `ccss-writing.1.L.1a` | `u.writing.ccss.l-1-1a` | L.1.1a | 1 | sentence-construction | K.L.1a | all 26 upper + lower legibly, dictated mixed order; select/arrange + trace alternative | new vs K: ALL letters, no model needed |
| `aivo.writing.1.print-letters-memory` | `…1.print-letters-memory` | — | 1 | handwriting-transcription | 1.L.1a | dictated letters from memory, no model; tall/small/tail placement between lines; placed-letter selection alternative | aivoScope; new vs 1.L.1a: memory + line placement |
| `ccss-writing.1.L.1b` | `u.writing.ccss.l-1-1b` | L.1.1b | 1 | sentence-construction | K.L.1b | sorts common vs. proper nouns; uses possessive ('the cat's bowl') | |
| `ccss-writing.1.L.1c` | `u.writing.ccss.l-1-1c` | L.1.1c | 1 | sentence-construction | K.L.1b, K.L.1c | matches verb to singular/plural subject; fixes mismatch | |
| `ccss-writing.1.L.1d` | `u.writing.ccss.l-1-1d` | L.1.1d | 1 | sentence-construction | K.L.1b | replaces repeated name with pronoun; personal/possessive/indefinite in own telling | |
| `ccss-writing.1.L.1e` | `u.writing.ccss.l-1-1e` | L.1.1e | 1 | sentence-construction | K.L.1b | verb form for past/present/future picture sequence; own sentence about real event | |
| `ccss-writing.1.L.1f` | `u.writing.ccss.l-1-1f` | L.1.1f | 1 | sentence-construction | K.L.1b | adds adjective for size/color/number/feeling; picks adjective matching object | |
| `ccss-writing.1.L.1g` | `u.writing.ccss.l-1-1g` | L.1.1g | 1 | sentence-construction | K.L.1f | combines two sentences with and/but/or/so/because; picks connector for meaning | |
| `ccss-writing.1.L.1h` | `u.writing.ccss.l-1-1h` | L.1.1h | 1 | sentence-construction | K.L.1b | a/an correctly; this/that/these/those for near/far | |
| `ccss-writing.1.L.1i` | `u.writing.ccss.l-1-1i` | L.1.1i | 1 | sentence-construction | K.L.1e | acts out/illustrates during/beyond/toward phrases; completes sentence with fitting preposition | |
| `ccss-writing.1.L.1j` | `u.writing.ccss.l-1-1j` | L.1.1j | 1 | sentence-construction | K.L.1f, 1.L.1g | produces four sentence types on prompt (speech/sign/AAC/cards); expands simple to compound | |
| `ccss-writing.1.L.1` | `u.writing.ccss.l-1-1` | L.1.1 | 1 | sentence-construction | 1.L.1c, 1.L.1e, 1.L.1j | keeps nouns/verbs matched + tenses sensible in own sentences; fixes own grammar slip | scope-remainder of attested `ccss-ela.1.L.1` (see its scope_conflict flag); umbrella integration skill |
| `ccss-writing.1.L.2a` | `u.writing.ccss.l-1-2a` | L.1.2a | 1 | sentence-construction | K.L.2a | capitals on people/days/months; writes date with capital | new vs K: proper-noun + date capitals |
| `ccss-writing.1.L.2b` | `u.writing.ccss.l-1-2b` | L.1.2b | 1 | sentence-construction | K.L.2b | ends own sentences with matching mark; selects mark for voiced sentences | new vs K: USES marks, not just names them |
| `ccss-writing.1.L.2c` | `u.writing.ccss.l-1-2c` | L.1.2c | 1 | sentence-construction | K.L.2b | commas in a date and a three-word list; finds missing comma | |
| `ccss-writing.1.L.2d` | `u.writing.ccss.l-1-2d` | L.1.2d | 1 | sentence-construction | K.L.2d | spells taught-pattern words (write/type/assemble); common irregulars (said, the) | |
| `ccss-writing.1.L.2e` | `u.writing.ccss.l-1-2e` | L.1.2e | 1 | sentence-construction | K.L.2d | untaught word with sensible letter per sound; reads back invented spelling | |
| `ccss-writing.1.L.2` | `u.writing.ccss.l-1-2` | L.1.2 | 1 | sentence-construction | 1.L.2a-d | applies capitals/end marks/taught spelling across own multi-sentence piece; fixes a slip from checklist | umbrella integration skill |
| `ccss-writing.1.W.1` | `u.writing.ccss.w-1-1` | W.1.1 | 1 | opinion-argument | (none, EP) | opinion piece naming topic/book + stance (write/dictate/assemble); reason + closing | graph_local_entry_point (true prereq W.K.1 in attested graphs); new vs K: reason + closure |
| `ccss-writing.1.W.3` | `u.writing.ccss.w-1-3` | W.1.3 | 1 | narrative | (none, EP) | ≥2 events in order; time-order words + detail + ending | graph_local_entry_point (true prereq W.K.3 attested); new vs K: 2+ events, temporal words, closure |
| `ccss-writing.1.W.6` | `u.writing.ccss.w-1-6` | W.1.6 | 1 | revision | K.W.6, aivo type-short-words | own short piece with digital tool (type/speech-to-text/tiles); publishes with support | new vs K: produces own piece, not contributions |
| `ccss-writing.1.W.7` | `u.writing.ccss.w-1-7` | W.1.7 | 1 | research | K.W.7 | contributes step/fact from one of several shared sources to group how-to; names its source | new vs K: multiple sources, instructions genre |
| `ccss-writing.1.W.8` | `u.writing.ccss.w-1-8` | W.1.8 | 1 | research | K.W.8 | answers in own written/typed/assembled sentence; records located fact in own words | new vs K: records in own sentences |

### Open flags for the SME (grades K-1)

- **graph_local_entry_point** (7 skills above): `validateGraph` rejects
  cross-graph prerequisites, so a skill whose true prerequisite lives in
  an attested graph (or whose K step lives in this draft graph while the
  skill itself is attested) carries `entryPoint: true` as a graph-scoped
  marker, not a claim that a learner needs nothing before it.
- **duplicate_coverage**: `u.writing.ccss.w-k-1` is carried by BOTH
  `ccss-writing.K.W.1` and `ccss-ela.K.W.1` — the same standard was
  seeded in two attested graphs before K12-2. Both were completed
  (annotation-only); a future consolidation should pick one home.
- **scope_conflict**: `ccss-ela.1.L.1` (complete sentences) vs. the
  umbrella entry `u.writing.ccss.l-1-1` (all grade-1 grammar
  conventions); remainder authored as `ccss-writing.1.L.1`.
- **Umbrella integration skills** (`ccss-writing.K.L.1`, `K.L.2`,
  `1.L.1`, `1.L.2`): the L.x.1/L.x.2 umbrella standards are aggregates of
  their letters. Each umbrella skill is authored as the apply-the-
  conventions-together-in-own-writing integration, with the letters as
  prerequisites — not a re-teach of any letter. SME should confirm this
  reading of the umbrella codes.
- K-2 neurodiversity rule applied throughout: every evidence statement
  involving transcription offers draw, dictate, select, assemble, type,
  sign or AAC alternatives alongside handwriting; no timed pressure
  anywhere. Handwriting-specific aivoScope skills name adapted-tool
  alternatives explicitly.
- aivoScope rows (8 in K-1) carry empty `frameworkRefs` by design — no
  CCSS code exists for handwriting/typing mechanics and none was
  invented.
