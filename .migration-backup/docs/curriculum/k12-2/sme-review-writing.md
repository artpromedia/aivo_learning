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
skills), 8 aivoScope skills with empty frameworkRefs, and 49 new draft
skills in all in the new expansion graph `k12w1-writing-k-8`
(`packages/skill-graphs/src/seeds/k12w1-writing-k-8.ts`). The K12-2
adversarial review added two scope-remainder draft skills
(`ccss-writing.K.W.3.reaction`, `ccss-writing.1.W.5.topic-focus`) and
renamed the 1.L.1 remainder to the variant-suffix id
`ccss-writing.1.L.1.word-forms`; see the disposition section at the end
of this sheet.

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
| `ccss-writing.K.W.3` | `u.writing.ccss.w-k-3` | W.K.3 | K | narrative | (none, EP) | narrates real event by draw/dictate/write/sequence cards in order; shows which part came first | strand opener; **scope_conflict**: the attested description has no reaction component — W.K.3's provide-a-reaction clause is the remainder draft skill `ccss-writing.K.W.3.reaction` (both list the entry) |
| `ccss-writing.1.W.2` | `u.writing.ccss.w-1-2` | 1.W.2 | 1 | informative | (none, EP) | names topic + ≥2 facts by write/dictate/assemble; ending sentence | graph_local_entry_point (its K step W.K.2 is a draft skill in `k12w1-writing-k-8`, unreferencable from this attested graph) |
| `ccss-writing.1.W.5` | `u.writing.ccss.w-1-5` | 1.W.5 | 1 | revision | ccss-writing.K.W.1 | adds strengthening detail after peer/adult question; shows which suggestion was acted on | **scope_conflict**: the attested description is feedback-response only — W.1.5's focus-on-a-topic clause is the remainder draft skill `ccss-writing.1.W.5.topic-focus` (both list the entry) |
| `ccss-ela.1.L.1` | `u.writing.ccss.l-1-1` | 1.L.1 | 1 | sentence-construction | (none, EP) | complete sentence with naming + telling part (speech/sign/write); fixes a fragment | graph_local_entry_point; **scope_conflict**: attested description teaches complete sentences only — the umbrella entry's word-form conventions remainder is the draft skill `ccss-writing.1.L.1.word-forms` (both list the entry) |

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
| `ccss-writing.K.L.1` | `u.writing.ccss.l-k-1` | L.K.1 | K | sentence-construction | K.L.1a, K.L.1c, K.L.1d, K.L.1e, K.L.1f | applies plurals/question/position words in complete sentences while dictating; picks well-formed version | umbrella integration skill; prereqs closed over question words (1d) and position words (1e) after the adversarial review — its evidence exercises both |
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
| `ccss-writing.K.W.3.reaction` | `u.writing.ccss.w-k-3` | W.K.3 | K | narrative | (none, EP) | adds a reaction to the event by telling/signing/selecting a feeling word or symbol/drawing; points to the part it goes with | scope-remainder of attested `ccss-writing.K.W.3` (adversarial review); graph_local_entry_point (true prereq is the attested K.W.3 narrative skill) |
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
| `ccss-writing.1.L.1.word-forms` | `u.writing.ccss.l-1-1` | L.1.1 | 1 | sentence-construction | 1.L.1c, 1.L.1e, 1.L.1j | keeps nouns/verbs matched + tenses sensible in own sentences; fixes own grammar slip | scope-remainder of attested `ccss-ela.1.L.1` (see its scope_conflict flag); umbrella integration skill; renamed from the bare code id `ccss-writing.1.L.1` to the pilot's variant-suffix form (adversarial review) — the bare id read as a full-standard 1.L.1 skill and manufactured a second duplicate-coverage pair in the regenerated manifest |
| `ccss-writing.1.L.2a` | `u.writing.ccss.l-1-2a` | L.1.2a | 1 | sentence-construction | K.L.2a | capitals on people/days/months; writes date with capital | new vs K: proper-noun + date capitals |
| `ccss-writing.1.L.2b` | `u.writing.ccss.l-1-2b` | L.1.2b | 1 | sentence-construction | K.L.2b | ends own sentences with matching mark; selects mark for voiced sentences | new vs K: USES marks, not just names them |
| `ccss-writing.1.L.2c` | `u.writing.ccss.l-1-2c` | L.1.2c | 1 | sentence-construction | K.L.2b | commas written/typed/placed as tiles in a date and a three-word list; finds missing comma and points to/marks/selects its place | AAC alternatives added (adversarial review) |
| `ccss-writing.1.L.2d` | `u.writing.ccss.l-1-2d` | L.1.2d | 1 | sentence-construction | K.L.2d | spells taught-pattern words (write/type/assemble); common irregulars (said, the) | |
| `ccss-writing.1.L.2e` | `u.writing.ccss.l-1-2e` | L.1.2e | 1 | sentence-construction | K.L.2d | untaught word written/typed/assembled from letter tiles, sensible letter per sound; reads back invented spelling aloud/by sign/through speech device | AAC alternatives added (adversarial review) |
| `ccss-writing.1.L.2` | `u.writing.ccss.l-1-2` | L.1.2 | 1 | sentence-construction | 1.L.2a-d | applies capitals/end marks/taught spelling across own handwritten/typed/assembled piece; fixes a slip by writing/typing/selecting the correction | umbrella integration skill; AAC alternatives added (adversarial review) |
| `ccss-writing.1.W.1` | `u.writing.ccss.w-1-1` | W.1.1 | 1 | opinion-argument | (none, EP) | opinion piece naming topic/book + stance (write/dictate/assemble); reason + closing | graph_local_entry_point (true prereq W.K.1 in attested graphs); new vs K: reason + closure |
| `ccss-writing.1.W.3` | `u.writing.ccss.w-1-3` | W.1.3 | 1 | narrative | (none, EP) | ≥2 events in order; time-order words + detail + ending | graph_local_entry_point (true prereq W.K.3 attested); new vs K: 2+ events, temporal words, closure |
| `ccss-writing.1.W.6` | `u.writing.ccss.w-1-6` | W.1.6 | 1 | revision | K.W.6, aivo type-short-words | own short piece with digital tool (type/speech-to-text/tiles); publishes with support | new vs K: produces own piece, not contributions |
| `ccss-writing.1.W.7` | `u.writing.ccss.w-1-7` | W.1.7 | 1 | research | K.W.7 | contributes step/fact from one of several shared sources to group how-to; names its source | new vs K: multiple sources, instructions genre |
| `ccss-writing.1.W.8` | `u.writing.ccss.w-1-8` | W.1.8 | 1 | research | K.W.8 | answers in own written/typed/assembled sentence; records located fact in own words | new vs K: records in own sentences |
| `ccss-writing.1.W.5.topic-focus` | `u.writing.ccss.w-1-5` | W.1.5 | 1 | revision | K.W.5 | tells/signs/shows per part of the piece whether it is about the topic; removes or redirects a wandering sentence/drawing with support | scope-remainder of attested `ccss-writing.1.W.5` (adversarial review) |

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
- **scope_conflict** (3 in K-1 after the adversarial review):
  `ccss-ela.1.L.1` (complete sentences) vs. the umbrella entry
  `u.writing.ccss.l-1-1` (all grade-1 grammar conventions) — remainder
  `ccss-writing.1.L.1.word-forms` (renamed from the bare code id to the
  pilot's variant-suffix form); `ccss-writing.K.W.3` (events in order,
  no reaction component) vs. W.K.3's provide-a-reaction clause —
  remainder `ccss-writing.K.W.3.reaction`; `ccss-writing.1.W.5`
  (feedback response only) vs. W.1.5's focus-on-a-topic clause —
  remainder `ccss-writing.1.W.5.topic-focus`. In each case the attested
  evidence was trimmed to the attested description's scope and both
  skills list the entry.
- **Umbrella integration skills** (`ccss-writing.K.L.1`, `K.L.2`,
  `1.L.1`, `1.L.2`): the L.x.1/L.x.2 umbrella standards are aggregates of
  their letters. Each umbrella skill is authored as the apply-the-
  conventions-together-in-own-writing integration, with the letters as
  prerequisites — not a re-teach of any letter. SME should confirm this
  reading of the umbrella codes. After the adversarial review, every
  umbrella's prerequisites close (directly or transitively) over each
  letter its own evidence exercises — K.L.1 gained K.L.1d and K.L.1e
  this way, and 2.L.1, 3.L.1, 3.L.2, 4.L.1 and 5.L.2 gained letters in
  their grade sections below. Letters an umbrella's evidence does NOT
  touch are deliberately left off its prerequisites (a breadth-vs-depth
  call: the umbrella integrates what it demonstrates; the remaining
  letters stand on their own in the strand) — e.g. 6.L.1 omits 1b
  (intensives) and 1e (self-monitoring), 7.L.1 omits 1a. SME should
  confirm the subset policy.
- K-2 neurodiversity rule applied throughout: every evidence statement
  involving transcription offers draw, dictate, select, assemble, type,
  sign or AAC alternatives alongside handwriting; no timed pressure
  anywhere. Handwriting-specific aivoScope skills name adapted-tool
  alternatives explicitly. The adversarial review found three grade-1
  gaps — `ccss-writing.1.L.2e` (write-only), `ccss-writing.1.L.2c` and
  the `ccss-writing.1.L.2` umbrella (no non-handwriting modality) — all
  three now carry type/assemble/select and sign/speech-device
  alternatives, matching their K counterparts.
- aivoScope rows (8 in K-1) carry empty `frameworkRefs` by design — no
  CCSS code exists for handwriting/typing mechanics and none was
  invented.

## Grades 2-3

Scope: the 71 writing universe entries with grade 2 or 3 (25 + 46).
3 existing skills completed (annotation fields only), no parent-standard
rows in these grades, 7 aivoScope skills, 69 new draft skills in
`k12w1-writing-k-8` (one, `ccss-writing.2.W.1.reasons-closure`, added
by the K12-2 adversarial review).

### Skills completed in existing (attested) graphs — annotation fields only

| skill id | universe entries | code | grade | subDomain | prerequisites | evidence (abbrev.) | flags/notes |
|---|---|---|---|---|---|---|---|
| `ccss-writing.2.W.1` | `u.writing.ccss.w-2-1` | 2.W.1 | 2 | opinion-argument | ccss-writing.1.W.2 | names topic/book + states opinion (write/type/dictate); joins ideas with linking words (because/also) | attested prereq is the grade-1 INFORMATIVE skill — sequencing quirk preserved (prerequisites untouchable); noted for future graph merge; **scope_conflict**: the attested description promises only linking words — W.2.1's supply-reasons and concluding-statement clauses are the remainder draft skill `ccss-writing.2.W.1.reasons-closure` (both list the entry) |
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
| `ccss-writing.2.L.1` | `l-2-1` | L.2.1 | 2 | sentence-construction | 2.L.1b, 2.L.1d, 2.L.1e, 2.L.1f | irregular forms stay correct in longer sentences; finds mixed slip | umbrella integration skill; prereqs closed over describers (1e) after the adversarial review |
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
| `ccss-writing.2.W.1.reasons-closure` | `w-2-1` | W.2.1 | 2 | opinion-argument | 1.W.1 | adds ≥2 own reasons for the stated opinion (write/type/dictate); concluding sentence instead of stopping after the last reason | scope-remainder of attested `ccss-writing.2.W.1` (adversarial review) |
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
| `ccss-writing.3.L.1` | `l-3-1` | L.3.1 | 3 | sentence-construction | 3.L.1d, 3.L.1e, 3.L.1f, 3.L.1i | mixed-kind passage, agreement+tense consistent; edits flawed passage | umbrella integration skill; prereqs closed over verb forms (1d) and tenses (1e) after the adversarial review |
| `ccss-writing.3.L.2a` | `l-3-2a` | L.3.2a | 3 | sentence-construction | 2.L.2a | title capitals on important words; which little words stay lowercase | |
| `ccss-writing.3.L.2b` | `l-3-2b` | L.3.2b | 3 | sentence-construction | 2.L.2b | comma between city and state; fixes addresses in sentences | |
| `ccss-writing.3.L.2c` | `l-3-2c` | L.3.2c | 3 | sentence-construction | 2.L.2b | dialogue quotes + speaker-tag comma; fixes misplaced | |
| `ccss-writing.3.L.2d` | `l-3-2d` | L.3.2d | 3 | sentence-construction | 2.L.2c | singular vs plural possessive apostrophe placement; dogs vs dog's | |
| `ccss-writing.3.L.2e` | `l-3-2e` | L.3.2e | 3 | sentence-construction | 2.L.2d | studied words in own writing; doubling/drop-e/y-to-i suffix rules | |
| `ccss-writing.3.L.2f` | `l-3-2f` | L.3.2f | 3 | sentence-construction | 2.L.2d | word families/position/syllable patterns on unfamiliar words; word-part reuse | |
| `ccss-writing.3.L.2g` | `l-3-2g` | L.3.2g | 3 | sentence-construction | 2.L.2e | flags own doubtfuls BEFORE checking; guide words/digital tool to settle | |
| `ccss-writing.3.L.2` | `l-3-2` | L.3.2 | 3 | sentence-construction | 3.L.2a, 3.L.2c, 3.L.2d, 3.L.2e | applies gr-3 convention set across own piece; proofreading pass on planted errors | umbrella integration skill; prereqs closed over possessives (2d) after the adversarial review |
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
  **Rate-dimension disclosure (adversarial review):** of the four
  speed-framed transcription skills, this is the one where the
  descriptor's rate dimension is fully DROPPED rather than reframed —
  grade-4 joined-cursive keeps completeness of note copying, grade-5
  fast-usable-notes keeps key-point capture (replay as an access need),
  and grade-5 type-twenty-wpm retains the ~20 wpm benchmark observed
  from ordinary work samples, while this skill keeps only stamina and
  legibility, and its id still says "timed" though nothing timed
  remains. This is the real intent-drop among the four; SME attention
  is requested here specifically, not just on the shared framing.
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
- **Descriptor-copy rewordings (adversarial review)**: the descriptions
  of `ccss-writing.3.W.1c` and `ccss-writing.3.W.2` were rewritten so
  structure and verbs differ from the universe descriptors (they had
  been word-swap copies). Ids, universeRefs, prerequisites and evidence
  are unchanged.

## Grades 4-5

Scope: the 90 writing universe entries with grade 4 or 5 (46 + 44).
3 existing skills completed (annotation fields only, two of them with
parent extensions), 9 parent-standard judgment calls (3 parent
extensions, 6 new lettered skills), 6 aivoScope skills, 87 new draft
skills in `k12w1-writing-k-8` (three —
`ccss-writing.5.W.1.intro-stance`, `ccss-writing.5.W.1.whole-piece`,
`ccss-writing.4.W.2.whole-piece` — added by the K12-2 adversarial
review).

### Parent-standard decisions (manifest `parentStandardSkillIds` rows)

| entry | parent skill | decision | reason |
|---|---|---|---|
| `u.writing.ccss.w-4-2a` | `ccss-writing.4.W.2` | new lettered skill | Headings, sections, and multimedia formatting are not taught by "groups related facts". |
| `u.writing.ccss.w-4-2b` | `ccss-writing.4.W.2` | new lettered skill | Development breadth (facts, definitions, concrete details, quotations, examples) exceeds the parent's fact-grouping description. |
| `u.writing.ccss.w-4-2c` | `ccss-writing.4.W.2` | new lettered skill | Linking words/phrases are absent from the parent's description. |
| `u.writing.ccss.w-4-2d` | `ccss-writing.4.W.2` | new lettered skill | Precise/domain language is its own craft move, not fact grouping. |
| `u.writing.ccss.w-4-2e` | `ccss-writing.4.W.2` | extend parent universeRefs | Parent's description says "includes a closing" — exactly 2e's concluding statement tied to the information. |
| `u.writing.ccss.w-5-1a` | `ccss-writing.5.W.1` | extend parent universeRefs for 1a's STRUCTURE clause only; scope_conflict remainder for the rest (revised by the adversarial review) | Parent's description IS "groups my reasons logically" — but that is only 1a's logically-grouped-structure clause. 1a's introduce-the-topic-or-text and state-an-opinion clauses are NOT taught by it; they are the remainder draft skill `ccss-writing.5.W.1.intro-stance` (both list `w-5-1a`). The original unqualified extension over-claimed and its evidence exceeded the attested scope. |
| `u.writing.ccss.w-5-1b` | `ccss-writing.5.W.1` | extend parent universeRefs | Parent's "supports them with facts" is 1b's reasons backed by facts and details. |
| `u.writing.ccss.w-5-1c` | `ccss-writing.5.W.1` | new lettered skill | Clause-level connectors (consequently, specifically) are not in the parent's description. |
| `u.writing.ccss.w-5-1d` | `ccss-writing.5.W.1` | new lettered skill | A conclusion tied to the opinion is not taught by grouping/supporting reasons. |

### Skills completed in existing (attested) graphs — annotation fields only

| skill id | universe entries | code | grade | subDomain | prerequisites | evidence (abbrev.) | flags/notes |
|---|---|---|---|---|---|---|---|
| `ccss-writing.4.W.2` | `w-4-2`, `w-4-2e` | 4.W.2 | 4 | informative | ccss-writing.1.W.2 | grouped facts held in paragraphs; closing tied to the information | parent extension covers 2e; the `w-4-2` umbrella is additionally carried by the integration skill `ccss-writing.4.W.2.whole-piece` (adversarial review) so whole-piece authoring does not rest on this fact-grouping description alone |
| `ccss-writing.4.W.5` | `w-4-5` | 4.W.5 | 4 | revision | ccss-writing.1.W.5 | plan before draft; revise with peer/adult guidance; distinct clarity edit pass | |
| `ccss-writing.5.W.1` | `w-5-1a` (structure clause), `w-5-1b` | 5.W.1 | 5 | opinion-argument | ccss-writing.2.W.1 | groups reasons into logical clusters; orders them deliberately, each backed by facts/details | **scope_conflict** (adversarial review): the earlier completion claimed the `w-5-1` umbrella and all of 1a; evidence was trimmed to the attested grouping/support scope, 1a's intro/stance remainder is `ccss-writing.5.W.1.intro-stance` (both list `w-5-1a`), and the `w-5-1` umbrella is carried by `ccss-writing.5.W.1.whole-piece` |

### New draft skills — grades 4-5 (expansion graph `k12w1-writing-k-8`)

| skill id | universe entries | code | grade | subDomain | prerequisites | evidence (abbrev.) | flags/notes |
|---|---|---|---|---|---|---|---|
| `aivo.writing.4.choose-writing-tool` | `…4.choose-writing-tool` | — | 4 | handwriting-transcription | 3 legible-full-paragraph, 3 home-row-typing | picks hand/keyboard/AAC per task and executes; names fit reason | aivoScope |
| `aivo.writing.4.joined-cursive-sentences` | `…4.joined-cursive-sentences` | — | 4 | handwriting-transcription | 3 join-cursive-letters | joined cursive sentences with capitals; complete readable note copy at own working pace | aivoScope; **no_timed_pressure**: descriptor's "fast enough to keep up" evidenced as complete+readable at own pace |
| `aivo.writing.4.sustained-typing` | `…4.sustained-typing` | — | 4 | handwriting-transcription | 3 home-row-typing | ~10-minute sustained stretch, breaks as access need; eyes on screen/source | aivoScope; duration is stamina, not a timer — SME confirm framing |
| `ccss-writing.4.L.1a` | `l-4-1a` | L.4.1a | 4 | sentence-construction | 3.L.1i | combines via relative clause; which vs where choices | |
| `ccss-writing.4.L.1b` | `l-4-1b` | L.4.1b | 4 | sentence-construction | 3.L.1e | forms 3 progressives; simple vs progressive for ongoingness | |
| `ccss-writing.4.L.1c` | `l-4-1c` | L.4.1c | 4 | sentence-construction | 3.L.1e | modal fits situation (must=rule, may=permission); meaning shift on swap | |
| `ccss-writing.4.L.1d` | `l-4-1d` | L.4.1d | 4 | sentence-construction | 2.L.1e | orders 2-3 adjectives conventionally; natural vs scrambled | |
| `ccss-writing.4.L.1e` | `l-4-1e` | L.4.1e | 4 | sentence-construction | 1.L.1i | expands with prep phrase (where/when/how); identifies phrases + roles | |
| `ccss-writing.4.L.1f` | `l-4-1f` | L.4.1f | 4 | sentence-construction | 3.L.1i | sorts complete/fragment/run-on; repairs both kinds | |
| `ccss-writing.4.L.1g` | `l-4-1g` | L.4.1g | 4 | sentence-construction | 3.L.2e | to/too/two, there/their/they're selection; fixes own draft | |
| `ccss-writing.4.L.1` | `l-4-1` | L.4.1 | 4 | sentence-construction | 4.L.1a, 4.L.1b, 4.L.1c, 4.L.1f | paragraph free of frag/run-on with progressive + modal; combined edit | umbrella integration skill; prereqs closed over relative clauses (1a) and modals (1c) after the adversarial review |
| `ccss-writing.4.L.2a` | `l-4-2a` | L.4.2a | 4 | sentence-construction | 3.L.2a | all capital rules together across passage; rule behind each fix | |
| `ccss-writing.4.L.2b` | `l-4-2b` | L.4.2b | 4 | sentence-construction | 3.L.2c | direct speech AND text quotations; quote vs paraphrase marking | |
| `ccss-writing.4.L.2c` | `l-4-2c` | L.4.2c | 4 | sentence-construction | 3.L.1h | comma before coordinator in compounds; vs compound verb no-comma | |
| `ccss-writing.4.L.2d` | `l-4-2d` | L.4.2d | 4 | sentence-construction | 3.L.2e, 3.L.2g | grade words in independent writing; unprompted reference checks | |
| `ccss-writing.4.L.2` | `l-4-2` | L.4.2 | 4 | sentence-construction | 4.L.2a-d | full-mechanics edit of own piece; one-pass planted-error find | umbrella integration skill |
| `ccss-writing.4.L.3a` | `l-4-3a` | L.4.3a | 4 | sentence-construction | 3.L.3a | vague→precise swaps; near-synonym precision choices | |
| `ccss-writing.4.L.3b` | `l-4-3b` | L.4.3b | 4 | sentence-construction | 4.L.2c | same sentence punctuated two ways + effect; mark for stated effect | |
| `ccss-writing.4.L.3c` | `l-4-3c` | L.4.3c | 4 | sentence-construction | 3.L.3b | sorts situations by formality expectation; two versions matched | |
| `ccss-writing.4.L.3` | `l-4-3` | L.4.3 | 4 | sentence-construction | 4.L.3a-c | word+mark+register revision serving purpose; one choice of each kind shown | umbrella integration skill |
| `ccss-writing.4.W.1a` | `w-4-1a` | W.4.1a | 4 | opinion-argument | 3.W.1a | clear intro + stance; grouped-idea structure plan | |
| `ccss-writing.4.W.1b` | `w-4-1b` | W.4.1b | 4 | opinion-argument | 3.W.1b | each reason gets fact/detail; supported vs bare assertion | new vs gr.3: facts behind reasons |
| `ccss-writing.4.W.1c` | `w-4-1c` | W.4.1c | 4 | opinion-argument | 3.W.1c | phrase-level links (for instance, in addition); varies repetitive links | |
| `ccss-writing.4.W.1d` | `w-4-1d` | W.4.1d | 4 | opinion-argument | 3.W.1d | conclusion explicitly tied to opinion; fixes drifting ending | |
| `ccss-writing.4.W.1` | `w-4-1` | W.4.1 | 4 | opinion-argument | 4.W.1a-d | full piece, grouped paragraphs + info support; consistent POV | umbrella composition skill |
| `ccss-writing.4.W.2a` | `w-4-2a` | W.4.2a | 4 | informative | 3.W.2a | paragraphs + sections; headings/illustrations/multimedia where aiding | |
| `ccss-writing.4.W.2b` | `w-4-2b` | W.4.2b | 4 | informative | 3.W.2b | ≥3 support kinds incl. quotations; support-to-paragraph matching | |
| `ccss-writing.4.W.2c` | `w-4-2c` | W.4.2c | 4 | informative | 3.W.2c | another/for example/because links; relation-fit | |
| `ccss-writing.4.W.2d` | `w-4-2d` | W.4.2d | 4 | informative | 3.L.3a | domain vocabulary correct; loose→precise upgrades | |
| `ccss-writing.4.W.2.whole-piece` | `w-4-2` | W.4.2 | 4 | informative | 4.W.2a-d | intro + grouped sections + links + precise vocabulary + closing all serving one topic; repairs the missing/off-topic element against a parts checklist | whole-piece integration skill (adversarial review): the `w-4-2` umbrella no longer rests on the attested fact-grouping parent alone; symmetric with the grade-3/5 composition skills |
| `ccss-writing.4.W.3a` | `w-4-3a` | W.4.3a | 4 | narrative | 3.W.3a | reader-orienting opening; natural unfolding from it | |
| `ccss-writing.4.W.3b` | `w-4-3b` | W.4.3b | 4 | narrative | 3.W.3b | dialogue AND description per event; response via words/actions/inner | |
| `ccss-writing.4.W.3c` | `w-4-3c` | W.4.3c | 4 | narrative | 3.W.3c | VARIETY of transitions; de-repetition revision | |
| `ccss-writing.4.W.3d` | `w-4-3d` | W.4.3d | 4 | narrative | 3.W.3b | concrete + five-senses details; vague→sensory upgrade | |
| `ccss-writing.4.W.3e` | `w-4-3e` | W.4.3e | 4 | narrative | 3.W.3d | conclusion follows from events; ending-story matching | |
| `ccss-writing.4.W.3` | `w-4-3` | W.4.3 | 4 | narrative | 4.W.3a-e | complete narrative with technique; orientation→conclusion coherence | umbrella composition skill |
| `ccss-writing.4.W.4` | `w-4-4` | W.4.4 | 4 | revision | 3.W.5 | development+organization fit task/purpose/audience; audience rework | true prereq 3.W.4 attested — in-graph lean on 3.W.5 |
| `ccss-writing.4.W.6` | `w-4-6` | W.4.6 | 4 | revision | 3.W.6, aivo 4 sustained-typing | ~page per sitting, some adult help; online share + collaborator response | |
| `ccss-writing.4.W.7` | `w-4-7` | W.4.7 | 4 | research | 3.W.7 | ≥2 aspects of one topic; synthesis into whole-topic knowledge | |
| `ccss-writing.4.W.8` | `w-4-8` | W.4.8 | 4 | research | 3.W.8 | RELEVANT-ness filtering; categorized notes + source list | new vs gr.3: relevance + crediting |
| `ccss-writing.4.W.9a` | `w-4-9a` | W.4.9a | 4 | research | 3.W.8 | literature claims cited to details; detail-claim support choice | reading-standards dependency lives in attested ELA graphs (code comment) |
| `ccss-writing.4.W.9b` | `w-4-9b` | W.4.9b | 4 | research | 3.W.8 | author's reasons/evidence explained; quote per claim | |
| `ccss-writing.4.W.9` | `w-4-9` | W.4.9 | 4 | research | 4.W.9a, 4.W.9b | evidence from lit + info texts in analysis; detail-claim ties | umbrella |
| `ccss-writing.4.W.10` | `w-4-10` | W.4.10 | 4 | revision | 4.W.1, 4.W.3, 4.W.4 | extended piece across days; single-sitting discipline pieces, own pace | subdomain_mapping_soft carried; no timed pressure |
| `aivo.writing.5.fast-usable-notes` | `…5.fast-usable-notes` | — | 5 | handwriting-transcription | 4 joined-cursive-sentences | key points of short spoken passage, replay/pause as access need; abbreviations reread same day | aivoScope; **no_timed_pressure**: "fast enough to keep up" evidenced as key-point capture with replays available |
| `aivo.writing.5.format-typed-piece` | `…5.format-typed-piece` | — | 5 | handwriting-transcription | 2 type-full-sentence | title line + paragraph breaks + even spacing via editor controls; wording unchanged | aivoScope |
| `aivo.writing.5.type-twenty-wpm` | `…5.type-twenty-wpm` | — | 5 | handwriting-transcription | 4 sustained-typing | transcription with errors only in unfamiliar words; ~20 wpm observed from work samples, not timed drills | aivoScope; **no_timed_pressure**: rate benchmark framed like math fluency (own pace, no drills) — SME confirm |
| `ccss-writing.5.L.1a` | `l-5-1a` | L.5.1a | 5 | sentence-construction | 3.L.1a, 4.L.1e | conj/prep/interjection functions; job in THAT sentence | |
| `ccss-writing.5.L.1b` | `l-5-1b` | L.5.1b | 5 | sentence-construction | 4.L.1b | forms 3 perfects; finished-before relation | |
| `ccss-writing.5.L.1c` | `l-5-1c` | L.5.1c | 5 | sentence-construction | 5.L.1b | tense for time/sequence/state/condition; mixed-tense passage correct | |
| `ccss-writing.5.L.1d` | `l-5-1d` | L.5.1d | 5 | sentence-construction | 5.L.1c | finds + fixes unjustified shifts; flashback vs accident | |
| `ccss-writing.5.L.1e` | `l-5-1e` | L.5.1e | 5 | sentence-construction | 3.L.1h | either/or, neither/nor, both/and; parallel parts | |
| `ccss-writing.5.L.1` | `l-5-1` | L.5.1 | 5 | sentence-construction | 5.L.1d, 5.L.1e | perfects + correlatives, no unjustified shifts; combined edit | umbrella integration skill |
| `ccss-writing.5.L.2a` | `l-5-2a` | L.5.2a | 5 | sentence-construction | 4.L.2c | series of words/phrases/items; run-together fix | |
| `ccss-writing.5.L.2b` | `l-5-2b` | L.5.2b | 5 | sentence-construction | 4.L.2c | comma after introductory element; boundary identification | |
| `ccss-writing.5.L.2c` | `l-5-2c` | L.5.2c | 5 | sentence-construction | 4.L.2c | yes/no, tags, direct address; dialogue-line fixes | |
| `ccss-writing.5.L.2d` | `l-5-2d` | L.5.2d | 5 | sentence-construction | 3.L.2a | italics/underline/quotes by work kind; wrong-marking fixes | |
| `ccss-writing.5.L.2e` | `l-5-2e` | L.5.2e | 5 | sentence-construction | 4.L.2d | multisyllabic/affixed forms; reference verify + apply | |
| `ccss-writing.5.L.2` | `l-5-2` | L.5.2 | 5 | sentence-construction | 5.L.2a, 5.L.2b, 5.L.2c, 5.L.2d, 5.L.2e | gr-5 comma + title set across own piece; one-pass planted-error edit | umbrella integration skill; prereqs closed over series commas (2a) and title marks (2d) after the adversarial review |
| `ccss-writing.5.L.3a` | `l-5-3a` | L.5.3a | 5 | sentence-construction | 4.L.1f | combine/split/trim improving flow; names the gain | |
| `ccss-writing.5.L.3b` | `l-5-3b` | L.5.3b | 5 | sentence-construction | 4.L.3c | dialect/register comparison in texts; what the variety adds | dialects framed as rule-governed varieties, never errors (code comment) |
| `ccss-writing.5.L.3` | `l-5-3` | L.5.3 | 5 | sentence-construction | 5.L.3a, 5.L.3b | variety + register revision in one pass; reading-to-writing transfer | umbrella integration skill |
| `ccss-writing.5.W.1c` | `w-5-1c` | W.5.1c | 5 | opinion-argument | 4.W.1c | consequently/specifically clause links; logical-force match | |
| `ccss-writing.5.W.1d` | `w-5-1d` | W.5.1d | 5 | opinion-argument | 4.W.1d | conclusion echoes strongest reasons; flat-ending strengthening | |
| `ccss-writing.5.W.1.intro-stance` | `w-5-1a` | W.5.1a | 5 | opinion-argument | 4.W.1a | opening names topic/text + makes the opinion unmistakable; revises vague opening until the stance sentence is pointable | scope-remainder of attested `ccss-writing.5.W.1` (adversarial review); both list `w-5-1a` |
| `ccss-writing.5.W.1.whole-piece` | `w-5-1` | W.5.1 | 5 | opinion-argument | 5.W.1.intro-stance, 5.W.1c, 5.W.1d | one point of view traceable from opening stance through grouped reasons to the conclusion; repairs a draft whose body argues a different opinion than its opening | whole-piece integration skill (adversarial review): carries the `w-5-1` umbrella the attested parent no longer claims |
| `ccss-writing.5.W.2a` | `w-5-2a` | W.5.2a | 5 | informative | 4.W.2a | general observation → focus intro; logical grouping + headings/multimedia | new vs gr.4: observation-and-focus opening |
| `ccss-writing.5.W.2b` | `w-5-2b` | W.5.2b | 5 | informative | 4.W.2b | support SELECTED per section; justifies quotation/example placement | new vs gr.4: selection, not just inclusion |
| `ccss-writing.5.W.2c` | `w-5-2c` | W.5.2c | 5 | informative | 4.W.2c | links within AND ACROSS sections (in contrast, especially); bridging sentence | |
| `ccss-writing.5.W.2d` | `w-5-2d` | W.5.2d | 5 | informative | 4.W.2d | consistent domain vocabulary throughout + defining; terminology consistency fix | |
| `ccss-writing.5.W.2e` | `w-5-2e` | W.5.2e | 5 | informative | 3.W.2d | conclusion tied to the explanation's focus; focus-ignoring ending revision | gr-4 counterpart (2e) covered by attested parent — in-graph lean on 3.W.2d |
| `ccss-writing.5.W.2` | `w-5-2` | W.5.2 | 5 | informative | 5.W.2a-e | complete examination of a topic; coherence across whole piece | umbrella composition skill |
| `ccss-writing.5.W.3a` | `w-5-3a` | W.5.3a | 5 | narrative | 4.W.3a | orientation sets up FULL arc; opening-vs-later-events check | |
| `ccss-writing.5.W.3b` | `w-5-3b` | W.5.3b | 5 | narrative | 4.W.3b | PACING joins dialogue/description; expand key + compress minor | new at gr.5: pacing |
| `ccss-writing.5.W.3c` | `w-5-3c` | W.5.3c | 5 | narrative | 4.W.3c | clause-level transitions; jumps/overlaps in time | |
| `ccss-writing.5.W.3d` | `w-5-3d` | W.5.3d | 5 | narrative | 4.W.3d | details matched to mood; cuts distracting detail | |
| `ccss-writing.5.W.3e` | `w-5-3e` | W.5.3e | 5 | narrative | 4.W.3e | resolution answers the set-up; opening→ending line traced | |
| `ccss-writing.5.W.3` | `w-5-3` | W.5.3 | 5 | narrative | 5.W.3a-e | paced, detailed complete narrative; scene/pacing balance | umbrella composition skill |
| `ccss-writing.5.W.4` | `w-5-4` | W.5.4 | 5 | revision | 4.W.4 | multi-paragraph coherence for task/purpose/audience; consistency beyond single paragraphs | |
| `ccss-writing.5.W.5` | `w-5-5` | W.5.5 | 5 | revision | 3.W.5 | plan/revise/edit cycle; REWRITE or new approach when revision can't fix | new at gr.5: rewriting/new approach; gr-4 step (4.W.5) attested — in-graph lean on 3.W.5 |
| `ccss-writing.5.W.6` | `w-5-6` | W.5.6 | 5 | revision | 4.W.6, aivo 5 type-twenty-wpm | ≥2 pages per sitting with accessible input; internet share + collaborator input | |
| `ccss-writing.5.W.7` | `w-5-7` | W.5.7 | 5 | research | 4.W.7 | SEVERAL sources in one inquiry; combines two sources on same aspect | |
| `ccss-writing.5.W.8` | `w-5-8` | W.5.8 | 5 | research | 4.W.8 | summarize/paraphrase without copying; source list | new vs gr.4: own-words transformation |
| `ccss-writing.5.W.9a` | `w-5-9a` | W.5.9a | 5 | research | 4.W.9a | character/setting/event comparison with cited details | |
| `ccss-writing.5.W.9b` | `w-5-9b` | W.5.9b | 5 | research | 4.W.9b | which evidence supports which point; under-supported point flagged | |
| `ccss-writing.5.W.9` | `w-5-9` | W.5.9 | 5 | research | 5.W.9a, 5.W.9b | evidence-grounded analysis; integrated (not dropped-in) quotes | umbrella |
| `ccss-writing.5.W.10` | `w-5-10` | W.5.10 | 5 | revision | 5.W.2, 5.W.3, 5.W.4 | extended piece advanced across sessions; single-sitting range, own pace | subdomain_mapping_soft carried; no timed pressure |

### Open flags for the SME (grades 4-5)

- **no_timed_pressure** (3 aivoScope skills above): the universe
  descriptors for grade-4 cursive note-keeping, grade-5 spoken-passage
  notes, and grade-5 "20 wpm" typing all carry speed framing. Per the
  program rules each is evidenced as completeness/accuracy at the
  learner's own pace (with replays/breaks as access needs), and the wpm
  benchmark reads from ordinary work samples, not timed drills — the
  same compromise the math pilot used for fluency standards. SME should
  confirm these framings satisfy the intent of the transcription
  benchmarks.
- **Parent extensions** (4.W.2→2e; 5.W.1→1a-structure+1b): evidence
  added to the attested skills stays inside their attested
  descriptions; the other letters are separate draft skills. The
  adversarial review found the original 5.W.1→1a extension OVER-claimed
  (the attested "groups my reasons logically and supports them with
  facts" teaches only 1a's structure clause, and the added evidence
  asserted introducing a topic and stating an opinion): its evidence
  was trimmed to the attested scope, the intro/stance remainder is the
  draft skill `ccss-writing.5.W.1.intro-stance`, and the `w-5-1`
  umbrella moved off the parent to `ccss-writing.5.W.1.whole-piece`.
  The grade-3 fallback (scope_conflict remainder) therefore HAS now
  been exercised here. The `w-4-2` umbrella keeps the parent's claim
  but gained the integration skill `ccss-writing.4.W.2.whole-piece`,
  so grade-4 informative whole-piece authoring is taught, not implied.
- W.4.9a/b and W.5.9a/b depend on the grade's reading standards, which
  live in the attested ELA graphs; within this graph they chain from
  note-taking/evidence skills (code comments mark the dependency).
- **Descriptor-copy rewordings (adversarial review)**: the descriptions
  of `ccss-writing.4.W.1c` (which had been the official W.4.1c with "I
  can" prepended), `ccss-writing.4.W.2b`, `ccss-writing.4.W.2c` and
  `ccss-writing.4.W.2d` were rewritten so structure and verbs differ
  from the standards/descriptors. Ids, universeRefs, prerequisites and
  evidence are unchanged.

## Grades 6-7

Scope: the 77 writing universe entries with grade 6 or 7 (40 + 37); no
aivoScope rows in these grades. 3 existing skills completed
(annotation fields only, all three with parent extensions), 18
parent-standard judgment calls (2 parent extensions, 16 new lettered
skills — grade 6: W.6.2a-f and W.6.9a-b; grade 7: W.7.1a-e; the
manifest marks only the 6.W.2/6.W.9/7.W.1 letters as parent rows), 74
new draft skills in `k12w1-writing-k-8` (two whole-piece integration
skills — `ccss-writing.6.W.2.whole-piece`,
`ccss-writing.7.W.1.whole-piece` — added by the K12-2 adversarial
review).

### Parent-standard decisions (manifest `parentStandardSkillIds` rows)

| entry | parent skill | decision | reason |
|---|---|---|---|
| `u.writing.ccss.w-6-2a` | `ccss-writing.6.W.2` | new lettered skill | Organizing strategies (definition/classification/comparison/cause-effect) and headings/graphics are not taught by "clear, organised piece". |
| `u.writing.ccss.w-6-2b` | `ccss-writing.6.W.2` | extend parent universeRefs | Parent's description literally says "uses facts, definitions, and quotations from sources" — 2b's development move. |
| `u.writing.ccss.w-6-2c` | `ccss-writing.6.W.2` | new lettered skill | Relationship-clarifying transitions are not in the parent's description. |
| `u.writing.ccss.w-6-2d` | `ccss-writing.6.W.2` | new lettered skill | Precise/domain vocabulary is its own craft move. |
| `u.writing.ccss.w-6-2e` | `ccss-writing.6.W.2` | new lettered skill | Formal style is not claimed by the parent. |
| `u.writing.ccss.w-6-2f` | `ccss-writing.6.W.2` | new lettered skill | A conclusion following from the information is not claimed by the parent. |
| `u.writing.ccss.w-6-9a` | `ccss-writing.6.W.9` | new lettered skill | Parent teaches the generic evidence-drawing act; applying the grade-6 LITERATURE reading standards is its own skill (and parallels grades 4-5, where 9a/9b are separate skills). |
| `u.writing.ccss.w-6-9b` | `ccss-writing.6.W.9` | new lettered skill | Same reasoning for literary nonfiction. |
| `u.writing.ccss.w-7-1a` | `ccss-writing.7.W.1` | extend parent universeRefs | Parent's description — "clear reasons, evidence, and acknowledgement of other views" — is 1a's introduce-claims-acknowledge-opposing-organize move. |
| `u.writing.ccss.w-7-1b` … `w-7-1e` (4 rows) | `ccss-writing.7.W.1` | new lettered skill each | Credible-source reasoning (b), cohesion wiring (c), formal style (d), and a supporting conclusion (e) are each beyond the parent's description. |

### Skills completed in existing (attested) graphs — annotation fields only

| skill id | universe entries | code | grade | subDomain | prerequisites | evidence (abbrev.) | flags/notes |
|---|---|---|---|---|---|---|---|
| `ccss-writing.6.W.2` | `w-6-2`, `w-6-2b` | 6.W.2 | 6 | informative | ccss-writing.4.W.2 | facts/definitions/details/quotations development from sources; relevance per section | parent extension covers 2b; the `w-6-2` umbrella is additionally carried by `ccss-writing.6.W.2.whole-piece` (adversarial review) |
| `ccss-writing.6.W.9` | `w-6-9` | 6.W.9 | 6 | research | (none, EP) | backs a point in own analysis with a chosen, named passage; evidence tied to idea | graph_local_entry_point (true prereqs are this wave's grade-5 draft skills, unreferencable from the attested graph); first evidence rewritten off the W.6.9 standard text (adversarial review, annotation-only) |
| `ccss-writing.7.W.1` | `w-7-1`, `w-7-1a` | 7.W.1 | 7 | opinion-argument | ccss-writing.5.W.1 | introduces claims + acknowledges opposing; logical reasons/evidence layout | parent extension covers 1a; the `w-7-1` umbrella is additionally carried by `ccss-writing.7.W.1.whole-piece` (adversarial review); **caveat (adversarial review)**: W.7.1a also demands "Introduce claim(s)", which the attested description ("clear reasons, evidence, and acknowledgement of other views") only IMPLIES via "write an argument" — evidence statement 1 asserts "introduces its claims". Judged defensible; SME to confirm, as with the other parent extensions |

### New draft skills — grades 6-7 (expansion graph `k12w1-writing-k-8`)

| skill id | universe entries | code | grade | subDomain | prerequisites | evidence (abbrev.) | flags/notes |
|---|---|---|---|---|---|---|---|
| `ccss-writing.6.L.1a` | `l-6-1a` | L.6.1a | 6 | sentence-construction | 3.L.1f | subj/obj/poss case by role; 'my friend and I/me' fixes | |
| `ccss-writing.6.L.1b` | `l-6-1b` | L.6.1b | 6 | sentence-construction | 2.L.1c | intensive emphasis + target; intensive (removable) vs reflexive | |
| `ccss-writing.6.L.1c` | `l-6-1c` | L.6.1c | 6 | sentence-construction | 3.L.1f | number/person shift fixes; consistency in own writing | |
| `ccss-writing.6.L.1d` | `l-6-1d` | L.6.1d | 6 | sentence-construction | 3.L.1f | vague-antecedent spotting; rename or restructure | |
| `ccss-writing.6.L.1e` | `l-6-1e` | L.6.1e | 6 | sentence-construction | 5.L.1d | flags nonstandard constructions for conventional audience; applies improvement strategy | code comment: home varieties valid, not identity correction |
| `ccss-writing.6.L.1` | `l-6-1` | L.6.1 | 6 | sentence-construction | 6.L.1a, 6.L.1c, 6.L.1d | pronouns right in case/person/reference; triple edit pass | umbrella integration skill |
| `ccss-writing.6.L.2a` | `l-6-2a` | L.6.2a | 6 | sentence-construction | 5.L.2b | nonrestrictive/parenthetical with commas/parens/dashes; essential-vs-extra decision | |
| `ccss-writing.6.L.2b` | `l-6-2b` | L.6.2b | 6 | sentence-construction | 5.L.2e | conventional spelling in finals; own-typical-error proofreading habit | new vs gr.5: habit, not word lists |
| `ccss-writing.6.L.2` | `l-6-2` | L.6.2 | 6 | sentence-construction | 6.L.2a, 6.L.2b | publication-level mechanics; minor-slips-only final pass | umbrella integration skill |
| `ccss-writing.6.L.3a` | `l-6-3a` | L.6.3a | 6 | sentence-construction | 5.L.3a | varies openings/lengths/structures; names the gain | |
| `ccss-writing.6.L.3b` | `l-6-3b` | L.6.3b | 6 | sentence-construction | 4.L.3c | finds tone-breaking sentence; sustains chosen tone | |
| `ccss-writing.6.L.3` | `l-6-3` | L.6.3 | 6 | sentence-construction | 6.L.3a, 6.L.3b | variety + tone revision serving purpose; reading-to-writing transfer | umbrella integration skill |
| `ccss-writing.6.W.1a` | `w-6-1a` | W.6.1a | 6 | opinion-argument | 4.W.1a | CLAIM vs preference; reasons/evidence ordered to build | genre shift: opinion→argument |
| `ccss-writing.6.W.1b` | `w-6-1b` | W.6.1b | 6 | opinion-argument | 4.W.1b, 5.W.8 | credible-source evidence; explains evidence-claim bearing | |
| `ccss-writing.6.W.1c` | `w-6-1c` | W.6.1c | 6 | opinion-argument | 5.W.1c | claim-reason relationships via words/phrases/clauses; implicit-link repair | |
| `ccss-writing.6.W.1d` | `w-6-1d` | W.6.1d | 6 | opinion-argument | 4.L.3c | establishes formal argument style; informal→formal revision | |
| `ccss-writing.6.W.1e` | `w-6-1e` | W.6.1e | 6 | opinion-argument | 5.W.1d | conclusion follows from argument; rejects new-claim endings | |
| `ccss-writing.6.W.1` | `w-6-1` | W.6.1 | 6 | opinion-argument | 6.W.1a-e | complete argument, claims + relevant evidence; formal thread sustained | umbrella composition skill |
| `ccss-writing.6.W.2a` | `w-6-2a` | W.6.2a | 6 | informative | 5.W.2a | strategy-fit organization (classification/cause-effect); headings/graphics | |
| `ccss-writing.6.W.2c` | `w-6-2c` | W.6.2c | 6 | informative | 5.W.2c | relation-naming transitions; generic→specific connector upgrade | |
| `ccss-writing.6.W.2d` | `w-6-2d` | W.6.2d | 6 | informative | 5.W.2d | discipline vocabulary; technical term over loose word | |
| `ccss-writing.6.W.2e` | `w-6-2e` | W.6.2e | 6 | informative | 4.L.3c | formal NEUTRAL teaching voice; casual/opinion drift fixes | distinct from 6.W.1d (argument formality) |
| `ccss-writing.6.W.2f` | `w-6-2f` | W.6.2f | 6 | informative | 5.W.2e | conclusion follows from information; earned vs restated ending | |
| `ccss-writing.6.W.2.whole-piece` | `w-6-2` | W.6.2 | 6 | informative | 6.W.2a, 6.W.2c-f | one organizing strategy + transitions + domain vocabulary + formal style + conclusion all doing their jobs in the same draft; diagnoses + supplies a flawed explanation's missing craft element | whole-piece integration skill (adversarial review): the `w-6-2` umbrella no longer rests on the attested source-development parent alone |
| `ccss-writing.6.W.3a` | `w-6-3a` | W.6.3a | 6 | narrative | 5.W.3a | HOOK + context + narrator; natural AND logical order | |
| `ccss-writing.6.W.3b` | `w-6-3b` | W.6.3b | 6 | narrative | 5.W.3b | develops CHARACTERS with dialogue/pacing/description; change shown via scene | |
| `ccss-writing.6.W.3c` | `w-6-3c` | W.6.3c | 6 | narrative | 5.W.3c | signals time-frame/setting SHIFTS; fixes confusing scene change | |
| `ccss-writing.6.W.3d` | `w-6-3d` | W.6.3d | 6 | narrative | 5.W.3d | RELEVANT detail selection; vivid-but-irrelevant judged out | |
| `ccss-writing.6.W.3e` | `w-6-3e` | W.6.3e | 6 | narrative | 5.W.3e | arc-completing conclusion; abrupt-stop revision | |
| `ccss-writing.6.W.3` | `w-6-3` | W.6.3 | 6 | narrative | 6.W.3a-e | well-structured sequences + technique; character and plot mutually supporting | umbrella composition skill |
| `ccss-writing.6.W.4` | `w-6-4` | W.6.4 | 6 | revision | 5.W.4 | development + organization + STYLE fit; style adjusts with audience | new at gr.6: style joins the fit |
| `ccss-writing.6.W.5` | `w-6-5` | W.6.5 | 6 | revision | 5.W.5 | SOME guidance only; strategy chosen per draft | new: learner drives the cycle |
| `ccss-writing.6.W.6` | `w-6-6` | W.6.6 | 6 | revision | 5.W.6 | 3+ pages/sitting keyboard or accessible input; collaboration via tool | typing volume read as capability, no stopwatch |
| `ccss-writing.6.W.7` | `w-6-7` | W.6.7 | 6 | research | 5.W.7 | question-driven inquiry; REFOCUSES when findings warrant | |
| `ccss-writing.6.W.8` | `w-6-8` | W.6.8 | 6 | research | 5.W.8 | credibility assessment; no-plagiarism quoting + basic bibliography | new: credibility + citing |
| `ccss-writing.6.W.9a` | `w-6-9a` | W.6.9a | 6 | research | 5.W.9a | gr-6 literary lenses (cross-genre theme comparison); cited anchors | reading-standards dependency in attested ELA graphs |
| `ccss-writing.6.W.9b` | `w-6-9b` | W.6.9b | 6 | research | 5.W.9b | traces + evaluates author's argument; supported vs unsupported claims | |
| `ccss-writing.6.W.10` | `w-6-10` | W.6.10 | 6 | revision | 6.W.1, 6.W.3, 6.W.4 | extended cycles + single sittings, own pace | subdomain_mapping_soft carried |
| `ccss-writing.7.L.1a` | `l-7-1a` | L.7.1a | 7 | sentence-construction | 5.L.1a | phrase vs clause classification; function in THAT sentence | |
| `ccss-writing.7.L.1b` | `l-7-1b` | L.7.1b | 7 | sentence-construction | 3.L.1i | four types incl. compound-complex; type signals idea relationship | |
| `ccss-writing.7.L.1c` | `l-7-1c` | L.7.1c | 7 | sentence-construction | 7.L.1a | misplaced/dangling spotting + unintended meanings; move or supply subject | |
| `ccss-writing.7.L.1` | `l-7-1` | L.7.1 | 7 | sentence-construction | 7.L.1b, 7.L.1c | four types mixed, modifiers anchored; combined edit | umbrella integration skill |
| `ccss-writing.7.L.2a` | `l-7-2a` | L.7.2a | 7 | sentence-construction | 4.L.1d | coordinate vs cumulative comma; swap/and test | |
| `ccss-writing.7.L.2b` | `l-7-2b` | L.7.2b | 7 | sentence-construction | 6.L.2b | academic/affixed words in finals; personal trouble-list resolved | new vs gr.6: academic word tier |
| `ccss-writing.7.L.2` | `l-7-2` | L.7.2 | 7 | sentence-construction | 7.L.2a, 7.L.2b | gr-7 mechanics across finished piece; one-pass seeded-error catch | umbrella integration skill |
| `ccss-writing.7.L.3a` | `l-7-3a` | L.7.3a | 7 | sentence-construction | 6.L.3a | precise + concise trims; redundancy spotting ('end result') | |
| `ccss-writing.7.L.3` | `l-7-3` | L.7.3 | 7 | sentence-construction | 7.L.3a | whole-draft economy edit; before/after with named gain | umbrella integration skill |
| `ccss-writing.7.W.1b` | `w-7-1b` | W.7.1b | 7 | opinion-argument | 6.W.1b | LOGICAL reasoning + ACCURATE sources; strength (not presence) of evidence | |
| `ccss-writing.7.W.1c` | `w-7-1c` | W.7.1c | 7 | opinion-argument | 6.W.1c | COHESION across whole argument; counterclaim wired to claim | |
| `ccss-writing.7.W.1d` | `w-7-1d` | W.7.1d | 7 | opinion-argument | 6.W.1d | formality MAINTAINED under disagreement; mocking→respectful rewrite | distinct from 6.W.1d (establishing) |
| `ccss-writing.7.W.1e` | `w-7-1e` | W.7.1e | 7 | opinion-argument | 6.W.1e | conclusion follows from AND SUPPORTS; adds force, not restatement | |
| `ccss-writing.7.W.1.whole-piece` | `w-7-1` | W.7.1 | 7 | opinion-argument | 7.W.1b-e | counterclaims + sourced reasoning + formal register + supporting conclusion operating as one case; strengthens the weakest element without breaking the others | whole-piece integration skill (adversarial review): the `w-7-1` umbrella no longer rests on the attested claims-and-counterclaims parent alone |
| `ccss-writing.7.W.2a` | `w-7-2a` | W.7.2a | 7 | informative | 6.W.2a | PREVIEW intro; strategy organization + formatting | |
| `ccss-writing.7.W.2b` | `w-7-2b` | W.7.2b | 7 | informative | 5.W.2b | per-section development; rejects available-but-irrelevant | gr-6 counterpart (2b) covered by attested parent — in-graph lean on 5.W.2b |
| `ccss-writing.7.W.2c` | `w-7-2c` | W.7.2c | 7 | informative | 6.W.2c | cohesion + clarification together; connect-without-clarify upgrades | |
| `ccss-writing.7.W.2d` | `w-7-2d` | W.7.2d | 7 | informative | 6.W.2d | precision held in complex sections; vague-under-complexity restored | |
| `ccss-writing.7.W.2e` | `w-7-2e` | W.7.2e | 7 | informative | 6.W.2e | formality through headings/captions/asides | |
| `ccss-writing.7.W.2f` | `w-7-2f` | W.7.2f | 7 | informative | 6.W.2f | conclusion follows AND supports; reinforces central idea | |
| `ccss-writing.7.W.2` | `w-7-2` | W.7.2 | 7 | informative | 7.W.2a-f | select/organize/ANALYZE content; five crafts as one system | umbrella composition skill |
| `ccss-writing.7.W.3a` | `w-7-3a` | W.7.3a | 7 | narrative | 6.W.3a | POINT OF VIEW established + held; logical unfolding | |
| `ccss-writing.7.W.3b` | `w-7-3b` | W.7.3b | 7 | narrative | 6.W.3b | technique matched to scene need; justified choice | |
| `ccss-writing.7.W.3c` | `w-7-3c` | W.7.3c | 7 | narrative | 6.W.3c | layered timeline (flashback) kept readable | |
| `ccss-writing.7.W.3d` | `w-7-3d` | W.7.3d | 7 | narrative | 6.W.3d | ACTION captured precisely; flat passage energized | |
| `ccss-writing.7.W.3e` | `w-7-3e` | W.7.3e | 7 | narrative | 6.W.3e | REFLECTS on events, not just resolves; reflective beat added | |
| `ccss-writing.7.W.3` | `w-7-3` | W.7.3 | 7 | narrative | 7.W.3a-e | viewpoint + technique + layered timeline cohere | umbrella composition skill |
| `ccss-writing.7.W.4` | `w-7-4` | W.7.4 | 7 | revision | 6.W.4 | fit across genres/assignments; decisions named per audience | |
| `ccss-writing.7.W.5` | `w-7-5` | W.7.5 | 7 | revision | 6.W.5 | purpose/audience as the revision TEST; change evaluated against purpose | |
| `ccss-writing.7.W.6` | `w-7-6` | W.7.6 | 7 | revision | 6.W.6 | publishes with LINKS + CITATIONS; collaboration incl. sources | |
| `ccss-writing.7.W.7` | `w-7-7` | W.7.7 | 7 | research | 6.W.7 | GENERATES focused follow-up questions from findings | |
| `ccss-writing.7.W.8` | `w-7-8` | W.7.8 | 7 | research | 6.W.8 | effective SEARCH TERMS; accuracy + credibility; standard citation format | |
| `ccss-writing.7.W.9a` | `w-7-9a` | W.7.9a | 7 | research | 6.W.9a | gr-7 lenses (fictional portrayal vs historical account); cited | |
| `ccss-writing.7.W.9b` | `w-7-9b` | W.7.9b | 7 | research | 6.W.9b | soundness of reasoning; relevance + sufficiency of evidence | |
| `ccss-writing.7.W.9` | `w-7-9` | W.7.9 | 7 | research | 7.W.9a, 7.W.9b | strongest-evidence selection with justification | umbrella; gr-6 counterpart is the attested 6.W.9 |
| `ccss-writing.7.W.10` | `w-7-10` | W.7.10 | 7 | revision | 7.W.2, 7.W.3, 7.W.4 | parallel long/short workloads, own pace | subdomain_mapping_soft carried |

### Open flags for the SME (grades 6-7)

- `ccss-writing.6.W.9`'s completion makes an ATTESTED skill a
  graph-local entry point whose true prerequisites are this wave's
  grade-5 DRAFT skills — the reverse of the usual direction. Recorded
  for the future graph-merge mechanism.
- Formal-style letters recur at both grades in both genres (6.W.1d,
  6.W.2e, 7.W.1d, 7.W.2e). Each is scoped distinctly (establish in
  argument; neutral teaching voice; maintain under disagreement;
  carry through headings/captions) to avoid filler — SME should
  confirm the distinctions are instructionally real. After the
  adversarial review, the six formal-style skills (these four plus
  8.W.1d/8.W.2e) no longer open with the copied "Establishes and
  maintains a formal style across…" stem: each first evidence
  statement now carries that skill's distinguishing behavior itself.
- **Standards-verbatim evidence rewritten (adversarial review)**: the
  first evidence statements of `ccss-writing.7.W.2c`,
  `ccss-writing.7.W.2f`, `ccss-writing.7.W.3c` and the W.9 umbrella
  `ccss-writing.7.W.9` (plus the attested `ccss-writing.6.W.9`,
  annotation-only) had restated the standard's own sentence; each is
  now an item-level behavior (what the learner does, with what, to
  what standard).
- **Descriptor-copy rewordings (adversarial review)**: the
  descriptions of `ccss-writing.7.W.3d`, `ccss-writing.7.W.4` and
  `ccss-writing.6.W.6` were rewritten so structure and verbs differ
  from the universe descriptors. Ids, universeRefs, prerequisites and
  evidence are unchanged.
- W.6.6's "three or more pages in one sitting" is evidenced as a
  capability demonstrated across ordinary work, not a timed test, in
  line with the program's no-timed-pressure rule.
- L.6.1e and L.5.3b carry code comments fixing the neurodiversity
  framing: home/community language varieties are rule-governed and
  valid; the skills target audience-matching, not correction of
  identity.

## Grade 8

Scope: the 39 writing universe entries with grade 8; no aivoScope and
no parent-standard rows. 2 existing skills completed (annotation
fields only), 37 new draft skills in `k12w1-writing-k-8`.

### Skills completed in existing (attested) graphs — annotation fields only

| skill id | universe entries | code | grade | subDomain | prerequisites | evidence (abbrev.) | flags/notes |
|---|---|---|---|---|---|---|---|
| `ccss-writing.8.W.4` | `w-8-4` | 8.W.4 | 8 | revision | ccss-writing.3.W.4 | two differently-purposed assignments drafted so a peer can tell from the writing alone which is which; cross-genre structure/register matching | first evidence rewritten off the W.8.4 standard text (adversarial review, annotation-only) |
| `ccss-writing.8.W.5` | `w-8-5` | 8.W.5 | 8 | revision | ccss-writing.4.W.5 | plan/revise/edit/rewrite/new approach with some support; changes judged by purpose+audience | |

### New draft skills — grade 8 (expansion graph `k12w1-writing-k-8`)

| skill id | universe entries | code | grade | subDomain | prerequisites | evidence (abbrev.) | flags/notes |
|---|---|---|---|---|---|---|---|
| `ccss-writing.8.L.1a` | `l-8-1a` | L.8.1a | 8 | sentence-construction | 7.L.1a | gerund/participle/infinitive identification + function; job in THAT sentence | |
| `ccss-writing.8.L.1b` | `l-8-1b` | L.8.1b | 8 | sentence-construction | 5.L.1c | forms both voices for one event; names the doer in each | |
| `ccss-writing.8.L.1c` | `l-8-1c` | L.8.1c | 8 | sentence-construction | 5.L.1c | five moods formed; mood-to-use matching (subjunctive wish) | |
| `ccss-writing.8.L.1d` | `l-8-1d` | L.8.1d | 8 | sentence-construction | 8.L.1b, 8.L.1c | voice/mood shift fixes; purposeful vs accidental | |
| `ccss-writing.8.L.1` | `l-8-1` | L.8.1 | 8 | sentence-construction | 8.L.1a, 8.L.1d | verbal + voices + moods controlled in one passage; combined edit | umbrella integration skill |
| `ccss-writing.8.L.2a` | `l-8-2a` | L.8.2a | 8 | sentence-construction | 6.L.2a | comma/ellipsis/dash each for a pause; effect-matched choice | |
| `ccss-writing.8.L.2b` | `l-8-2b` | L.8.2b | 8 | sentence-construction | 4.L.2b | ellipsis omission keeping quoted meaning; distorting cut restored | |
| `ccss-writing.8.L.2c` | `l-8-2c` | L.8.2c | 8 | sentence-construction | 7.L.2b | conventional spelling, fully self-monitored | new vs gr.7: independence of monitoring |
| `ccss-writing.8.L.2` | `l-8-2` | L.8.2 | 8 | sentence-construction | 8.L.2a, 8.L.2c | gr-8 marks across finished piece; punctuation choice tied to meaning | umbrella integration skill |
| `ccss-writing.8.L.3a` | `l-8-3a` | L.8.3a | 8 | sentence-construction | 8.L.1b, 8.L.1c | voice/mood for named effects (actor emphasis, uncertainty); fit justified | |
| `ccss-writing.8.L.3` | `l-8-3` | L.8.3 | 8 | sentence-construction | 8.L.3a | voice/mood choices serve purpose+tone across draft; reading-to-writing transfer | umbrella integration skill |
| `ccss-writing.8.W.1a` | `w-8-1a` | W.8.1a | 8 | opinion-argument | 6.W.1a | acknowledges AND DISTINGUISHES from counterclaims; contrast kept visible | gr-7 counterpart (1a) covered by attested parent — in-graph lean on 6.W.1a |
| `ccss-writing.8.W.1b` | `w-8-1b` | W.8.1b | 8 | opinion-argument | 7.W.1b | evidence that survives a skeptic; weak point shored | |
| `ccss-writing.8.W.1c` | `w-8-1c` | W.8.1c | 8 | opinion-argument | 7.W.1c | COUNTERCLAIMS wired into cohesion; turn signaled | |
| `ccss-writing.8.W.1d` | `w-8-1d` | W.8.1d | 8 | opinion-argument | 7.W.1d | formality through counterclaims + citations + rebuttal | |
| `ccss-writing.8.W.1e` | `w-8-1e` | W.8.1e | 8 | opinion-argument | 7.W.1e | conclusion draws on the counterclaim's defeat/concession | |
| `ccss-writing.8.W.1` | `w-8-1` | W.8.1 | 8 | opinion-argument | 8.W.1a-e | complete two-sided argument; logic+cohesion+formality sustained | umbrella composition skill |
| `ccss-writing.8.W.2a` | `w-8-2a` | W.8.2a | 8 | informative | 7.W.2a | BROADER-category organization; formatting aids category structure | |
| `ccss-writing.8.W.2b` | `w-8-2b` | W.8.2b | 8 | informative | 7.W.2b | WELL-CHOSEN over available; ranked selection defended | |
| `ccss-writing.8.W.2c` | `w-8-2c` | W.8.2c | 8 | informative | 7.W.2c | VARIED transitions; mechanical patterns replaced | |
| `ccss-writing.8.W.2d` | `w-8-2d` | W.8.2d | 8 | informative | 7.W.2d | precision across category span; cross-section terminology aligned | |
| `ccss-writing.8.W.2e` | `w-8-2e` | W.8.2e | 8 | informative | 7.W.2e | register uniform across text + graphics + captions | |
| `ccss-writing.8.W.2f` | `w-8-2f` | W.8.2f | 8 | informative | 7.W.2f | conclusion SYNTHESIZES across categories | |
| `ccss-writing.8.W.2` | `w-8-2` | W.8.2 | 8 | informative | 8.W.2a-f | whole-system explanation; all crafts to a synthesizing close | umbrella composition skill |
| `ccss-writing.8.W.3a` | `w-8-3a` | W.8.3a | 8 | narrative | 7.W.3a | context + viewpoint launch logical flow | |
| `ccss-writing.8.W.3b` | `w-8-3b` | W.8.3b | 8 | narrative | 7.W.3b | REFLECTION joins dialogue/pacing/description; character processes meaning | new at gr.8: reflection as technique |
| `ccss-writing.8.W.3c` | `w-8-3c` | W.8.3c | 8 | narrative | 7.W.3c | transitions show how events RELATE (cause/consequence), not just when | |
| `ccss-writing.8.W.3d` | `w-8-3d` | W.8.3d | 8 | narrative | 7.W.3d | sensory precision SUSTAINED across all scenes; weak scene raised | |
| `ccss-writing.8.W.3e` | `w-8-3e` | W.8.3e | 8 | narrative | 7.W.3e | closing reflection tied back to established viewpoint | |
| `ccss-writing.8.W.3` | `w-8-3` | W.8.3 | 8 | narrative | 8.W.3a-e | full-command narrative; viewpoint/relations/reflection coherent | umbrella composition skill |
| `ccss-writing.8.W.6` | `w-8-6` | W.8.6 | 8 | revision | 7.W.6 | publishes so idea RELATIONSHIPS display (links/structure/visuals); collaborative coherence | |
| `ccss-writing.8.W.7` | `w-8-7` | W.8.7 | 8 | research | 7.W.7 | SELF-GENERATED question; multiple avenues opened | |
| `ccss-writing.8.W.8` | `w-8-8` | W.8.8 | 8 | research | 7.W.8 | full pipeline: search terms, credibility, citation format project-wide | |
| `ccss-writing.8.W.9a` | `w-8-9a` | W.8.9a | 8 | research | 7.W.9a | modern work drawing on myths/traditional stories; both texts cited | reading-standards dependency in attested ELA graphs |
| `ccss-writing.8.W.9b` | `w-8-9b` | W.8.9b | 8 | research | 7.W.9b | sound-reasoning evaluation; IRRELEVANT evidence called out | |
| `ccss-writing.8.W.9` | `w-8-9` | W.8.9 | 8 | research | 8.W.9a, 8.W.9b | competing evidence weighed and justified | umbrella |
| `ccss-writing.8.W.10` | `w-8-10` | W.8.10 | 8 | revision | 8.W.1, 8.W.2, 8.W.3 | self-set checkpoints across weeks; single-sitting range, own pace | subdomain_mapping_soft carried |

### Open flags for the SME (grade 8)

- **Standards-verbatim evidence rewritten (adversarial review)**: the
  first evidence statements of `ccss-writing.8.W.2c` and the W.9
  umbrella `ccss-writing.8.W.9`, and (annotation-only, in the attested
  graph) `ccss-writing.8.W.4`, had restated the standard's own
  sentence; each is now an item-level behavior. 8.W.1d and 8.W.2e lost
  the shared formal-style stem (see the grades 6-7 flags).
- **Descriptor-copy rewording (adversarial review)**: the description
  of `ccss-writing.8.W.3b` was rewritten so structure and verbs differ
  from the universe descriptor.

## Wave-1 writing totals (final)

All 328 manifest entries (grades K-8) are skill-layer complete; none
were uncoverable. Per grade — new draft skills / completed existing
skills / parent-row decisions / aivoScope skills (counts include the
seven draft skills added by the K12-2 adversarial review):

| grade | new | completed existing | parent rows (extend / new skill) | aivoScope |
|---|---|---|---|---|
| K | 22 | 3 (covering 2 entries) | 0 | 4 |
| 1 | 27 | 3 | 10 (0 / 10) | 4 |
| 2 | 24 | 2 | 0 | 3 |
| 3 | 45 | 1 | 0 | 4 |
| 4 | 44 | 2 | 5 (1 / 4) | 3 |
| 5 | 43 | 1 | 4 (2 / 2) | 3 |
| 6 | 38 | 2 | 8 (1 / 7) | 0 |
| 7 | 36 | 1 | 5 (1 / 4) | 0 |
| 8 | 37 | 2 | 0 | 0 |
| **total** | **315** | **17 skills (16 manifest rows)** | **32 (5 / 27)** | **21** |

Everything above is DRAFT (provenance `ai_drafted`, reviewer `null`).
No attestation was added or modified; completion edits to attested
graphs are annotation-only (`subDomain`, `universeRefs`,
`evidenceStatements`, `entryPoint`).

## K12-2 adversarial review — writing disposition

Ten findings (2 blocks, 8 notes), all applied. Attested graphs took
annotation-field changes only (`universeRefs`, `evidenceStatements`
and code comments); everything structural landed in the draft graph
`k12w1-writing-k-8`.

1. **BLOCK — `ccss-writing.5.W.1` umbrella over-claim**: evidence
   trimmed to the attested structure/support scope; `w-5-1a`'s
   intro/stance clauses split to the scope_conflict remainder
   `ccss-writing.5.W.1.intro-stance` (both list `w-5-1a`); the `w-5-1`
   umbrella moved to `ccss-writing.5.W.1.whole-piece`.
2. **BLOCK — descriptor copying (~10 descriptions)**: rewritten with
   different structure and verbs — `3.W.1c`, `7.W.3d`, `7.W.4`,
   `4.W.1c`, `4.W.2b`, `4.W.2c`, `4.W.2d`, `8.W.3b`, `6.W.6`, `3.W.2`.
3. **Evidence-scope widenings**: `ccss-writing.2.W.1`,
   `ccss-writing.K.W.3`, `ccss-writing.1.W.5` evidence trimmed to the
   attested descriptions; remainders
   `ccss-writing.2.W.1.reasons-closure`, `ccss-writing.K.W.3.reaction`,
   `ccss-writing.1.W.5.topic-focus` (each pair lists the entry;
   scope_conflict flags in the grade sections above).
4. **`ccss-writing.7.W.1` caveat** recorded on its completed-skill row
   (W.7.1a's "Introduce claim(s)" only implied by the attested
   description).
5. **Standards-verbatim evidence** rewritten as item-level behaviors:
   `8.W.4` (attested), `7.W.3c`, `7.W.2c`, `7.W.2f`, `8.W.2c`, the
   W.9 umbrellas `7.W.9`/`8.W.9` (and the attested `6.W.9`, same
   defect), and the six formal-style skills' shared stem
   (`6.W.1d`/`6.W.2e`/`7.W.1d`/`7.W.2e`/`8.W.1d`/`8.W.2e`).
6. **Genre-umbrella integration**: whole-piece draft skills authored
   for all four parent-extension umbrellas —
   `ccss-writing.4.W.2.whole-piece`, `ccss-writing.5.W.1.whole-piece`,
   `ccss-writing.6.W.2.whole-piece`, `ccss-writing.7.W.1.whole-piece` —
   with the in-graph letter skills as prerequisites, in symmetry with
   the grades-3/5/7/8 composition skills.
7. **Umbrella L.x prerequisite closure**: `K.L.1` (+1d, +1e — its
   evidence exercises question and position words), `2.L.1` (+1e),
   `3.L.1` (+1d, +1e), `3.L.2` (+2d), `4.L.1` (+1a, +1c), `5.L.2`
   (+2a, +2d). `5.L.1` and `8.L.1` were checked and already close
   transitively (5.L.1d→c→b; 8.L.1d→b+c). Letters an umbrella's
   evidence does not exercise remain deliberately off its
   prerequisites (see the K-1 umbrella flag).
8. **`ccss-writing.1.L.1` renamed** to the variant-suffix id
   `ccss-writing.1.L.1.word-forms` (pilot rule); all sheet and code
   references updated. This also removes the second, unflagged
   duplicate-coverage pairing the regenerated manifest had
   manufactured for `u.writing.ccss.l-1-1`.
9. **Grade-2 timed-legible-copy rate-dimension disclosure** added to
   the grades 2-3 no_timed_pressure flag: it is the one speed-framed
   skill whose rate dimension is dropped rather than reframed.
10. **AAC gaps closed**: `ccss-writing.1.L.2e`, `ccss-writing.1.L.2c`
    and the `ccss-writing.1.L.2` umbrella now offer
    type/assemble/select and sign/speech-device alternatives.
