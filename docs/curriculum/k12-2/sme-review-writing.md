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

## Grades 2-3

Scope: the 71 writing universe entries with grade 2 or 3 (25 + 46).
3 existing skills completed (annotation fields only), no parent-standard
rows in these grades, 7 aivoScope skills, 68 new draft skills in
`k12w1-writing-k-8`.

### Skills completed in existing (attested) graphs — annotation fields only

| skill id | universe entries | code | grade | subDomain | prerequisites | evidence (abbrev.) | flags/notes |
|---|---|---|---|---|---|---|---|
| `ccss-writing.2.W.1` | `u.writing.ccss.w-2-1` | 2.W.1 | 2 | opinion-argument | ccss-writing.1.W.2 | opinion + reasons, linking words (because/also), concluding sentence | attested prereq is the grade-1 INFORMATIVE skill — sequencing quirk preserved (prerequisites untouchable); noted for future graph merge |
| `ccss-writing.2.W.3` | `u.writing.ccss.w-2-3` | 2.W.3 | 2 | narrative | ccss-writing.K.W.3 | elaborated event/series in order; actions/thoughts/feelings details, time-order words, closure | |
| `ccss-writing.3.W.4` | `u.writing.ccss.w-3-4` | 3.W.4 | 3 | revision | ccss-writing.2.W.1 | development/organization fit task+purpose with guidance; adjusts structure when reader changes | |

### New draft skills — grades 2-3 (expansion graph `k12w1-writing-k-8`)

Prerequisite ids abbreviated to their tail (all in-graph). Evidence
abbreviated.

| skill id | universe entries | code | grade | subDomain | prerequisites | evidence (abbrev.) | flags/notes |
|---|---|---|---|---|---|---|---|
| `aivo.writing.2.write-dictated-sentences` | `…2.write-dictated-sentences` | — | 2 | handwriting-transcription | 1 print-letters-memory, 1 space-between-words | dictated sentence legible, no model, consistent size/spacing; type/assemble alternative | aivoScope |
| `aivo.writing.2.timed-legible-copy` | `…2.timed-legible-copy` | — | 2 | handwriting-transcription | 1 print-letters-memory, 1 space-between-words | copies paragraph in one sitting, every word readable, own pace; steady formation first-to-last line | aivoScope; **no_timed_pressure**: universe descriptor says "within a set time" — evidenced as sustained one-sitting legibility at own pace per program rules; SME to confirm framing |
| `aivo.writing.2.type-full-sentence` | `…2.type-full-sentence` | — | 2 | handwriting-transcription | 1 type-short-words | two-handed sentence, shift-key capital; correct end-punctuation key | aivoScope |
| `ccss-writing.2.L.1a` | `l-2-1a` | L.2.1a | 2 | sentence-construction | 1.L.1b | collective noun in sentence; matches flock→birds | |
| `ccss-writing.2.L.1b` | `l-2-1b` | L.2.1b | 2 | sentence-construction | K.L.1c | irregular plurals (feet/children/mice); fixes 'foots' | |
| `ccss-writing.2.L.1c` | `l-2-1c` | L.2.1c | 2 | sentence-construction | 1.L.1d | reflexive pronoun completion; me vs myself choice | |
| `ccss-writing.2.L.1d` | `l-2-1d` | L.2.1d | 2 | sentence-construction | 1.L.1e | irregular pasts (sat/hid/told); fixes 'sitted' | |
| `ccss-writing.2.L.1e` | `l-2-1e` | L.2.1e | 2 | sentence-construction | 1.L.1f | quick vs quickly by target word; shows which word is described | |
| `ccss-writing.2.L.1f` | `l-2-1f` | L.2.1f | 2 | sentence-construction | 1.L.1j | expands/rearranges keeping completeness; combines + splits compounds | |
| `ccss-writing.2.L.1` | `l-2-1` | L.2.1 | 2 | sentence-construction | 2.L.1b, 2.L.1d, 2.L.1f | irregular forms stay correct in longer sentences; finds mixed slip | umbrella integration skill |
| `ccss-writing.2.L.2a` | `l-2-2a` | L.2.2a | 2 | sentence-construction | 1.L.2a | capitals on holidays/products/places; sorts with reason | |
| `ccss-writing.2.L.2b` | `l-2-2b` | L.2.2b | 2 | sentence-construction | 1.L.2c | commas after greeting + closing; adds missing | |
| `ccss-writing.2.L.2c` | `l-2-2c` | L.2.2c | 2 | sentence-construction | 1.L.1b | contractions from pairs; single-owner possessive | |
| `ccss-writing.2.L.2d` | `l-2-2d` | L.2.2d | 2 | sentence-construction | 1.L.2d | boy→boil pattern borrowing; names source word | |
| `ccss-writing.2.L.2e` | `l-2-2e` | L.2.2e | 2 | sentence-construction | 1.L.2d | checks attempt against dictionary/word wall; fixes to match | |
| `ccss-writing.2.L.2` | `l-2-2` | L.2.2 | 2 | sentence-construction | 2.L.2a, 2.L.2c, 2.L.2d | applies conventions across own piece; edit pass fixes ≥2 planted slips | umbrella integration skill |
| `ccss-writing.2.L.3a` | `l-2-3a` | L.2.3a | 2 | sentence-construction | 1.L.1j | sorts formal vs informal; picks version for setting | |
| `ccss-writing.2.L.3` | `l-2-3` | L.2.3 | 2 | sentence-construction | 2.L.3a, 2.L.1f | same message two ways (formal/friend); picks fit for audience | umbrella integration skill |
| `ccss-writing.2.W.2` | `w-2-2` | W.2.2 | 2 | informative | K.W.2 | opening introduces topic; facts + ≥1 definition; concluding return | new vs gr.1: introduction + definitions + development |
| `ccss-writing.2.W.5` | `w-2-5` | W.2.5 | 2 | revision | K.W.5 | revises IDEAS after feedback, then separate convention edit, topic held | new vs K/1: editing added; works with peers; true gr.1 step (1.W.5) attested — in-graph chain leans on K.W.5 |
| `ccss-writing.2.W.6` | `w-2-6` | W.2.6 | 2 | revision | 1.W.6 | draft→published with digital tool; shared piece with classmate | |
| `ccss-writing.2.W.7` | `w-2-7` | W.2.7 | 2 | research | 1.W.7 | finding from several books/observations into group report; records observation | new vs gr.1: reports + science records |
| `ccss-writing.2.W.8` | `w-2-8` | W.2.8 | 2 | research | 1.W.8 | gathers from source + experience WITHOUT step-by-step prompting; own sentences | new vs gr.1: adult scaffold removed |
| `aivo.writing.3.home-row-typing` | `…3.home-row-typing` | — | 3 | handwriting-transcription | 2 type-full-sentence | hands on home row, returns after reaches; types home-row words eyes-on-screen, own pace | aivoScope |
| `aivo.writing.3.join-cursive-letters` | `…3.join-cursive-letters` | — | 3 | handwriting-transcription | 1 print-letters-memory | lowercase cursive forms nameable; joins into 2-5 letter words | aivoScope |
| `aivo.writing.3.legible-full-paragraph` | `…3.legible-full-paragraph` | — | 3 | handwriting-transcription | 2 timed-legible-copy, 2 write-dictated-sentences | peer reads own paragraph aloud without asking; consistent through, own pace | aivoScope |
| `aivo.writing.3.use-word-prediction` | `…3.use-word-prediction` | — | 3 | handwriting-transcription | 1 type-short-words | types opening letters, scans predictions on keyboard/AAC; selects intended or keeps typing | aivoScope |
| `ccss-writing.3.L.1a` | `l-3-1a` | L.3.1a | 3 | sentence-construction | 2.L.1e, 1.L.1d | labels five word classes in sentence; explains a word's job in THAT sentence | |
| `ccss-writing.3.L.1b` | `l-3-1b` | L.3.1b | 3 | sentence-construction | 2.L.1b | mixed regular+irregular plural list; both kinds in own sentences | |
| `ccss-writing.3.L.1c` | `l-3-1c` | L.3.1c | 3 | sentence-construction | 1.L.1b | sorts touchable vs idea nouns; abstract noun in own sentence | |
| `ccss-writing.3.L.1d` | `l-3-1d` | L.3.1d | 3 | sentence-construction | 2.L.1d | correct regular/irregular forms across sentences; fixes wrong form | |
| `ccss-writing.3.L.1e` | `l-3-1e` | L.3.1e | 3 | sentence-construction | 1.L.1e, 3.L.1d | forms all three simple tenses; matches tense to time clues | |
| `ccss-writing.3.L.1f` | `l-3-1f` | L.3.1f | 3 | sentence-construction | 1.L.1c, 1.L.1d | fixes S-V and pronoun-antecedent mismatches; own sentences agree | |
| `ccss-writing.3.L.1g` | `l-3-1g` | L.3.1g | 3 | sentence-construction | 2.L.1e | -er/-est vs more/most; two vs three+ things | |
| `ccss-writing.3.L.1h` | `l-3-1h` | L.3.1h | 3 | sentence-construction | 1.L.1g | coordinating AND subordinating joins; meaning-fit choice (although/because) | |
| `ccss-writing.3.L.1i` | `l-3-1i` | L.3.1i | 3 | sentence-construction | 2.L.1f, 3.L.1h | produces all three kinds on one topic; identifies kind + joiner | |
| `ccss-writing.3.L.1` | `l-3-1` | L.3.1 | 3 | sentence-construction | 3.L.1f, 3.L.1i | mixed-kind passage, agreement+tense consistent; edits flawed passage | umbrella integration skill |
| `ccss-writing.3.L.2a` | `l-3-2a` | L.3.2a | 3 | sentence-construction | 2.L.2a | title capitals on important words; which little words stay lowercase | |
| `ccss-writing.3.L.2b` | `l-3-2b` | L.3.2b | 3 | sentence-construction | 2.L.2b | comma between city and state; fixes addresses in sentences | |
| `ccss-writing.3.L.2c` | `l-3-2c` | L.3.2c | 3 | sentence-construction | 2.L.2b | dialogue quotes + speaker-tag comma; fixes misplaced | |
| `ccss-writing.3.L.2d` | `l-3-2d` | L.3.2d | 3 | sentence-construction | 2.L.2c | singular vs plural possessive apostrophe placement; dogs vs dog's | |
| `ccss-writing.3.L.2e` | `l-3-2e` | L.3.2e | 3 | sentence-construction | 2.L.2d | studied words in own writing; doubling/drop-e/y-to-i suffix rules | |
| `ccss-writing.3.L.2f` | `l-3-2f` | L.3.2f | 3 | sentence-construction | 2.L.2d | word families/position/syllable patterns on unfamiliar words; word-part reuse | |
| `ccss-writing.3.L.2g` | `l-3-2g` | L.3.2g | 3 | sentence-construction | 2.L.2e | flags own doubtfuls BEFORE checking; guide words/digital tool to settle | |
| `ccss-writing.3.L.2` | `l-3-2` | L.3.2 | 3 | sentence-construction | 3.L.2a, 3.L.2c, 3.L.2e | applies gr-3 convention set across own piece; proofreading pass on planted errors | umbrella integration skill |
| `ccss-writing.3.L.3a` | `l-3-3a` | L.3.3a | 3 | sentence-construction | 2.L.3a | vivid swap + effect change; picks word for stated effect | |
| `ccss-writing.3.L.3b` | `l-3-3b` | L.3.3b | 3 | sentence-construction | 2.L.3a | gonna→going to conversions; sorts talk-like vs writing-like | |
| `ccss-writing.3.L.3` | `l-3-3` | L.3.3 | 3 | sentence-construction | 3.L.3a, 3.L.3b | revises own sentences for effect + register; justifies fit to audience | umbrella integration skill |
| `ccss-writing.3.W.1a` | `w-3-1a` | W.3.1a | 3 | opinion-argument | 1.W.1 | opening names topic/text + clear opinion; reason-order plan | gr-2 opinion step (2.W.1) attested — in-graph chain leans on 1.W.1 |
| `ccss-writing.3.W.1b` | `w-3-1b` | W.3.1b | 3 | opinion-argument | 3.W.1a | ≥2 distinct supporting reasons; sorts supports vs not | |
| `ccss-writing.3.W.1c` | `w-3-1c` | W.3.1c | 3 | opinion-argument | 3.W.1b | because/therefore/since/for example links; logic-fit insertion | |
| `ccss-writing.3.W.1d` | `w-3-1d` | W.3.1d | 3 | opinion-argument | 3.W.1a | conclusion follows from reasons; picks stronger ending | |
| `ccss-writing.3.W.1` | `w-3-1` | W.3.1 | 3 | opinion-argument | 3.W.1a-d | complete opinion piece, all parts; every paragraph serves the stance | umbrella composition skill |
| `ccss-writing.3.W.2a` | `w-3-2a` | W.3.2a | 3 | informative | 2.W.2 | related facts grouped per section; illustration where it aids | |
| `ccss-writing.3.W.2b` | `w-3-2b` | W.3.2b | 3 | informative | 3.W.2a | facts + key-term definition + details per section; on-topic vs wandering | |
| `ccss-writing.3.W.2c` | `w-3-2c` | W.3.2c | 3 | informative | 3.W.2b | also/another/more/but within sections; relation-fit choice | |
| `ccss-writing.3.W.2d` | `w-3-2d` | W.3.2d | 3 | informative | 3.W.2a | conclusion gathers what piece explained; improves weak ending | |
| `ccss-writing.3.W.2` | `w-3-2` | W.3.2 | 3 | informative | 3.W.2a-d | complete informative piece; accurate + on-topic throughout | umbrella composition skill |
| `ccss-writing.3.W.3a` | `w-3-3a` | W.3.3a | 3 | narrative | 1.W.3 | opening establishes situation + narrator/characters; natural event order | gr-2 narrative step (2.W.3) attested — in-graph chain leans on 1.W.3 |
| `ccss-writing.3.W.3b` | `w-3-3b` | W.3.3b | 3 | narrative | 3.W.3a, 3.L.2c | dialogue line + action/thought/feeling description; character response shown | |
| `ccss-writing.3.W.3c` | `w-3-3c` | W.3.3c | 3 | narrative | 3.W.3a | temporal phrases beyond first/next/then; placing phrases restores scrambled order | |
| `ccss-writing.3.W.3d` | `w-3-3d` | W.3.3d | 3 | narrative | 3.W.3a | closing resolves events; picks closure-giving ending | |
| `ccss-writing.3.W.3` | `w-3-3` | W.3.3 | 3 | narrative | 3.W.3a-d | complete narrative, technique + details + sequence; consistent narrator/timeline | umbrella composition skill |
| `ccss-writing.3.W.5` | `w-3-5` | W.3.5 | 3 | revision | 2.W.5 | plans with organizer BEFORE draft; revision then separate convention edit | new vs gr.2: planning joins the cycle |
| `ccss-writing.3.W.6` | `w-3-6` | W.3.6 | 3 | revision | 2.W.6, aivo 3 home-row-typing | drafts via keyboarding/accessible input; publishes + interacts on shared doc | new vs gr.2: keyboarding + collaboration online |
| `ccss-writing.3.W.7` | `w-3-7` | W.3.7 | 3 | research | 2.W.7 | solo short project question→information→product; names something newly known | new vs gr.2: independent, not shared |
| `ccss-writing.3.W.8` | `w-3-8` | W.3.8 | 3 | research | 2.W.8 | brief notes in own words from print/digital/experience; sorts into categories | new vs gr.2: note-taking + categorizing |
| `ccss-writing.3.W.10` | `w-3-10` | W.3.10 | 3 | revision | 3.W.1, 3.W.2, 3.W.3 | sustains piece across sessions (research/reflect/revise); single-sitting piece own pace | manifest flag subdomain_mapping_soft (routine-writing standard filed under revision); no timed pressure in evidence |

### Open flags for the SME (grades 2-3)

- **no_timed_pressure**: `aivo.writing.2.timed-legible-copy`'s universe
  descriptor asks for copying "within a set time". Per the program's
  neurodiversity rules the skill is evidenced as sustained one-sitting
  legibility at the learner's own pace (stamina, not speed). SME should
  confirm this satisfies the intent, as with the math fluency framing.
- **Attested-graph sequencing quirks** (noted, untouched):
  `ccss-writing.2.W.1`'s attested prerequisite is the grade-1
  informative skill; grade-2/3 steps of some strands live in the
  attested graph, so in-graph chains lean on the nearest in-graph
  earlier skill (e.g. 3.W.1a on 1.W.1, 2.W.5 on K.W.5). Cross-graph
  sequencing to the attested skills is recorded here for a future
  graph-merge mechanism.
- W.3.10 (routine writing) is developed as the integration of the three
  grade-3 genre umbrellas; its manifest `subdomain_mapping_soft` flag is
  carried through (filed under `revision`).
