# SME review sheet — reading (K12-2 Wave 1)

**Everything on this sheet is DRAFT.** Provenance: `ai_drafted`. Reviewer:
`null` (no skill, evidence statement or universe mapping here has been
reviewed, approved or signed by anyone). Authored against
`data/k12-universe/reading.json` per `docs/curriculum/k12-2/CONVENTIONS.md`;
the mechanical work order is `docs/curriculum/k12-2/manifest-reading.json`.

Sections are appended per slice; later grade slices add their own sections
below.

## Grades K-1

Scope: the 93 reading universe entries with grade K or 1. 6 existing
skills completed (annotation fields only), 21 parent-standard judgment
calls (1 parent extension, 20 new lettered skills), and 63 further new
skills for unjoined entries — 83 new draft skills in all, in the new
expansion graph `k12w1-reading-k-8`
(`packages/skill-graphs/src/seeds/k12w1-reading-k-8.ts`). Three new
skills each cover a standard's umbrella entry together with one closely
related entry (RF.1.1a + RF.1.1, RF.1.2d + RF.1.2, RF.1.4a + RF.1.4);
reasons below. The RF.1.4 umbrella is additionally listed by
`ccss-ela.1.RF.4b`, whose accuracy-and-smoothness evidence carries the
umbrella's distinctive accuracy/fluency claim.

### Parent-standard decisions (manifest `parentStandardSkillIds` rows)

| entry | parent skill | decision | reason |
|---|---|---|---|
| `u.reading.ccss.rf-k-1a` | `ccss-ela.K.RF.1` | extend parent universeRefs | Parent's attested description IS directionality ("left to right, top to bottom, page by page") — exactly 1a. |
| `u.reading.ccss.rf-k-1b` | `ccss-ela.K.RF.1` | new lettered skill | Words-as-letter-sequences is a distinct insight the parent's directionality description does not teach. |
| `u.reading.ccss.rf-k-1c` | `ccss-ela.K.RF.1` | new lettered skill | Word boundaries via spaces is its own instructional moment. |
| `u.reading.ccss.rf-k-1d` | `ccss-ela.K.RF.1` | new lettered skill | Letter naming (all 52 forms) is a separate letter-knowledge lesson, not print navigation. |
| `u.reading.ccss.rf-k-2a`–`2e` | `ccss-ela.K.RF.2` | new lettered skills (5) | Parent's "hear and play with sounds and syllables" is the umbrella only; rhyme, syllables, onset-rime, phoneme isolation, and phoneme substitution are each their own PA-ladder step. |
| `u.reading.ccss.rf-k-3a`–`3d` | `ccss-ela.K.RF.3` | new lettered skills (4) | Parent's "use letter-sound matches to read short words" is applied decoding (the umbrella); consonant sounds, vowel sounds, sight words, and minimal-pair discrimination are each separate lessons. |
| `u.reading.ccss.rf-1-3a`–`3g` | `ccss-ela.1.RF.3` | new lettered skills (7) | Parent's "read words using letter sounds and word parts" is the grade-1 umbrella; digraphs, regular decoding, final-e/vowel teams, syllable counting, two-syllable decoding, inflectional endings, and irregular words are each their own instructional moment. |

### Skills completed in existing (attested) graphs — annotation fields only

No id, title, description, frameworkRefs or prerequisites were changed.
`EP` = `entryPoint: true`. Evidence statements abbreviated.

| skill id | universe entries | code | grade | subDomain | prerequisites | evidence (abbrev.) | flags/notes |
|---|---|---|---|---|---|---|---|
| `ccss-ela.K.RF.1` | `u.reading.ccss.rf-k-1`, `rf-k-1a` | RF.K.1 | K | print-concepts | (none, EP) | holds book, shows where to start (eye gaze counts); tracks left-right/top-bottom, turns pages | strand opener; parent extension covers 1a |
| `ccss-ela.K.RF.2` | `u.reading.ccss.rf-k-2` | RF.K.2 | K | phonological-awareness | (none, EP) | shows word-part counts by clap/tap/switch; picks word starting with named sound | strand opener |
| `ccss-ela.K.RF.3` | `u.reading.ccss.rf-k-3` | RF.K.3 | K | phonics-word-recognition | K.RF.1, K.RF.2 | blends sounds to read short word (device/tiles ok); matches spoken CVC to print | |
| `ccss-ela.K.RL.1` | `u.reading.ccss.rl-k-1` | RL.K.1 | K | literature | K.RF.1 | asks story question (speech/sign/AAC); answers who/what/where by telling or pointing | |
| `ccss-ela.1.RF.3` | `u.reading.ccss.rf-1-3` | 1.RF.3 | 1 | phonics-word-recognition | (none, EP) | applies gr-1 phonics to unpracticed words (device/match ok); uses word parts | graph_local_entry_point (true prereq `ccss-ela.K.RF.3` in `ccss-ela-k`) |
| `ccss-ela.1.RL.2` | `u.reading.ccss.rl-1-2` | 1.RL.2 | 1 | literature | (none, EP) | retells gr-1 story in order (props/pictures ok); gives central message with a detail | graph_local_entry_point (true prereq `ccss-ela.K.RL.2` in `k12w1-reading-k-8`) |

### New draft skills — expansion graph `k12w1-reading-k-8` (status draft, v0.1.0)

| skill id | universe entries | code | grade | subDomain | prerequisites | evidence (abbrev.) | flags/notes |
|---|---|---|---|---|---|---|---|
| `ccss-ela.K.RF.1b` | `u.reading.ccss.rf-k-1b` | RF.K.1b | K | print-concepts | (none, EP) | points to printed word an adult says; builds word with tiles in print order | graph_local_entry_point (true prereq attested `ccss-ela.K.RF.1`) |
| `ccss-ela.K.RF.1c` | `u.reading.ccss.rf-k-1c` | RF.K.1c | K | print-concepts | K.RF.1b | marks each word in a line using spaces; counts words in a sentence | |
| `ccss-ela.K.RF.1d` | `u.reading.ccss.rf-k-1d` | RF.K.1d | K | print-concepts | (none, EP) | names/selects any of 26 letters out of order; matches upper to lower case | deliberate opener (letter knowledge) |
| `ccss-ela.K.RF.2a` | `u.reading.ccss.rf-k-2a` | RF.K.2a | K | phonological-awareness | (none, EP) | picks the two rhyming words of three (pointing ok); offers a rhyme | graph_local_entry_point (true prereq attested `ccss-ela.K.RF.2`) |
| `ccss-ela.K.RF.2b` | `u.reading.ccss.rf-k-2b` | RF.K.2b | K | phonological-awareness | K.RF.2a | claps/taps/switch per syllable, shows count; blends syllables into word | |
| `ccss-ela.K.RF.2c` | `u.reading.ccss.rf-k-2c` | RF.K.2c | K | phonological-awareness | K.RF.2b | blends onset+rime (picture choice ok); segments word into first sound + rest | |
| `ccss-ela.K.RF.2d` | `u.reading.ccss.rf-k-2d` | RF.K.2d | K | phonological-awareness | K.RF.2c | gives first/middle/last sound of CVC (no /l/,/r/,/x/ finals); sorts pictures by sound | |
| `ccss-ela.K.RF.2e` | `u.reading.ccss.rf-k-2e` | RF.K.2e | K | phonological-awareness | K.RF.2d | swaps a named sound to make a new word; adds a sound to word start | |
| `ccss-ela.K.RF.3a` | `u.reading.ccss.rf-k-3a` | RF.K.3a | K | phonics-word-recognition | K.RF.1d | gives consonant's primary sound (device/picture ok); matches letters to initial-sound pictures | |
| `ccss-ela.K.RF.3b` | `u.reading.ccss.rf-k-3b` | RF.K.3b | K | phonics-word-recognition | K.RF.3a | gives long+short sound for a vowel; sorts pictures long vs short | |
| `ccss-ela.K.RF.3c` | `u.reading.ccss.rf-k-3c` | RF.K.3c | K | phonics-word-recognition | K.RF.1d | reads/signs/matches taught sight words; finds named word in a row | |
| `ccss-ela.K.RF.3d` | `u.reading.ccss.rf-k-3d` | RF.K.3d | K | phonics-word-recognition | K.RF.3a, K.RF.3b | points to differing letter in near pair, gives sound, reads both; picks spoken word from pair | |
| `ccss-ela.K.RF.4` | `u.reading.ccss.rf-k-4` | RF.K.4 | K | fluency | K.RF.3b, K.RF.3c | reads emergent book at own pace (device/silent ok), shows what happened; sets purpose and answers it | fluency framed without timed pressure |
| `ccss-ela.K.RL.3` | `u.reading.ccss.rl-k-3` | RL.K.3 | K | literature | (none, EP) | names/points to characters with prompting; shows setting, picks major event | graph_local_entry_point (true prereq attested `ccss-ela.K.RL.1`) |
| `ccss-ela.K.RL.2` | `u.reading.ccss.rl-k-2` | RL.K.2 | K | literature | K.RL.3 | retells familiar story with props/cards, key details; orders 3-4 story pictures | |
| `ccss-ela.K.RL.4` | `u.reading.ccss.rl-k-4` | RL.K.4 | K | literature | (none, EP) | flags unfamiliar word (sign/point ok), matches to picture; answers meaning from context | graph_local_entry_point (true prereq attested `ccss-ela.K.RL.1`) |
| `ccss-ela.K.RL.5` | `u.reading.ccss.rl-k-5` | RL.K.5 | K | literature | (none, EP) | sorts books into storybooks vs poems; shows one clue | graph_local_entry_point (true prereq attested `ccss-ela.K.RF.1`) |
| `ccss-ela.K.RL.6` | `u.reading.ccss.rl-k-6` | RL.K.6 | K | literature | K.RI.5 | points to author/illustrator names; tells who wrote words vs made pictures | |
| `ccss-ela.K.RL.7` | `u.reading.ccss.rl-k-7` | RL.K.7 | K | literature | K.RL.3 | picks which story moment an illustration shows; points to matching details | |
| `ccss-ela.K.RL.9` | `u.reading.ccss.rl-k-9` | RL.K.9 | K | literature | K.RL.2 | names a shared and a differing character experience; sorts cards same/different | |
| `ccss-ela.K.RL.10` | `u.reading.ccss.rl-k-10` | RL.K.10 | K | literature | (none, EP) | joins group reading (refrains/pointing/device); signals purpose and events | deliberate opener (participation skill alongside strand) |
| `ccss-ela.K.RI.1` | `u.reading.ccss.ri-k-1` | RI.K.1 | K | informational-text | (none, EP) | asks fact question with prompting (AAC ok); answers who/what/where by pointing | strand opener |
| `ccss-ela.K.RI.2` | `u.reading.ccss.ri-k-2` | RI.K.2 | K | informational-text | K.RI.1 | names/selects main topic with prompting; repeats two key details | |
| `ccss-ela.K.RI.3` | `u.reading.ccss.ri-k-3` | RI.K.3 | K | informational-text | K.RI.2 | shows link between two things in book; picks belonging picture pair | |
| `ccss-ela.K.RI.4` | `u.reading.ccss.ri-k-4` | RI.K.4 | K | informational-text | K.RI.1 | flags unknown word with prompting; matches it to picture/object/action | |
| `ccss-ela.K.RI.5` | `u.reading.ccss.ri-k-5` | RI.K.5 | K | informational-text | (none, EP) | points to front/back cover and title page; shows where book name is | graph_local_entry_point (true prereq attested `ccss-ela.K.RF.1`) |
| `ccss-ela.K.RI.6` | `u.reading.ccss.ri-k-6` | RI.K.6 | K | informational-text | K.RI.5 | points to author/illustrator names on info book; tells who gave facts vs pictures | |
| `ccss-ela.K.RI.7` | `u.reading.ccss.ri-k-7` | RI.K.7 | K | informational-text | K.RI.2 | points to part of photo a sentence is about; matches picture to fact | |
| `ccss-ela.K.RI.8` | `u.reading.ccss.ri-k-8` | RI.K.8 | K | informational-text | K.RI.2 | selects a reason for a point with support; points to backing page/picture | |
| `ccss-ela.K.RI.9` | `u.reading.ccss.ri-k-9` | RI.K.9 | K | informational-text | K.RI.2 | names a shared and a unique fact across two books; sorts onto same/different mat | |
| `ccss-ela.K.RI.10` | `u.reading.ccss.ri-k-10` | RI.K.10 | K | informational-text | (none, EP) | takes part in group info reading (echo/point/device); shows one thing learned | deliberate opener (participation skill alongside strand) |
| `ccss-ela.K.L.4a` | `u.reading.ccss.l-k-4a` | L.K.4a | K | vocabulary | (none, EP) | shows new meaning of familiar word by acting/picture; picks picture per meaning | deliberate opener (vocabulary strand) |
| `ccss-ela.K.L.4b` | `u.reading.ccss.l-k-4b` | L.K.4b | K | vocabulary | K.L.4a | tells how taught affix changed meaning (jump/jumped); matches un-/-less words to pictures | |
| `ccss-ela.K.L.4` | `u.reading.ccss.l-k-4` | L.K.4 | K | vocabulary | K.L.4a, K.L.4b | applies a taught strategy to unknown word; shows which clue helped | |
| `ccss-ela.K.L.5a` | `u.reading.ccss.l-k-5a` | L.K.5a | K | vocabulary | (none, EP) | sorts objects/pictures into 2-3 categories; adds new item to right group | deliberate opener (word-relationships ladder) |
| `ccss-ela.K.L.5b` | `u.reading.ccss.l-k-5b` | L.K.5b | K | vocabulary | K.L.5a | gives/selects opposite of common verb/adjective; pairs opposite pictures | |
| `ccss-ela.K.L.5c` | `u.reading.ccss.l-k-5c` | L.K.5c | K | vocabulary | K.L.5a | finds real objects fitting a word; names where word shows up in daily life | |
| `ccss-ela.K.L.5d` | `u.reading.ccss.l-k-5d` | L.K.5d | K | vocabulary | K.L.5b | acts out (or directs) two similar verbs to show difference; matches verb to best picture | |
| `ccss-ela.K.L.5` | `u.reading.ccss.l-k-5` | L.K.5 | K | vocabulary | K.L.5b, K.L.5d | shows one word relationship in a guided activity; picks better-fitting word, shows why | |
| `ccss-ela.K.L.6` | `u.reading.ccss.l-k-6` | L.K.6 | K | vocabulary | K.L.4 | uses recently taught word in sentence/sign/device; responds to text with its word | |
| `ccss-ela.1.RF.1a` | `u.reading.ccss.rf-1-1`, `rf-1-1a` | RF.1.1a | 1 | print-concepts | K.RF.1c | highlights first word, capital, end mark; counts sentences by those clues | carries gr-1 print umbrella (1a is its only letter) |
| `ccss-ela.1.RF.2a` | `u.reading.ccss.rf-1-2a` | RF.1.2a | 1 | phonological-awareness | K.RF.2d | tells long vs short vowel in spoken word; sorts words by vowel length | |
| `ccss-ela.1.RF.2b` | `u.reading.ccss.rf-1-2b` | RF.1.2b | 1 | phonological-awareness | K.RF.2c | blends phoneme sequence incl. consonant blends (device/picture ok) | description modality-neutral ("show the whole word"); picture-choice option flagged under AAC bullet |
| `ccss-ela.1.RF.2c` | `u.reading.ccss.rf-1-2c` | RF.1.2c | 1 | phonological-awareness | K.RF.2d | isolates first/middle/last sound in any one-syllable word incl. blends | |
| `ccss-ela.1.RF.2d` | `u.reading.ccss.rf-1-2`, `rf-1-2d` | RF.1.2d | 1 | phonological-awareness | 1.RF.2b, 1.RF.2c | segments word into complete sound sequence with counters/taps; counts sounds | carries gr-1 PA umbrella (fullest evidence of it) |
| `ccss-ela.1.RF.3a` | `u.reading.ccss.rf-1-3a` | RF.1.3a | 1 | phonics-word-recognition | K.RF.3a | gives sound for sh/ch/th/wh; picks digraph word (ship vs sip) | |
| `ccss-ela.1.RF.3b` | `u.reading.ccss.rf-1-3b` | RF.1.3b | 1 | phonics-word-recognition | K.RF.3b, 1.RF.2b | decodes regular one-syllable words incl. blends (device/match ok) | |
| `ccss-ela.1.RF.3c` | `u.reading.ccss.rf-1-3c` | RF.1.3c | 1 | phonics-word-recognition | 1.RF.3b | reads cap/cape pairs; decodes taught vowel teams | |
| `ccss-ela.1.RF.3d` | `u.reading.ccss.rf-1-3d` | RF.1.3d | 1 | phonics-word-recognition | K.RF.2b, K.RF.3b | counts syllables via vowel sounds; explains silent-e single syllable | |
| `ccss-ela.1.RF.3e` | `u.reading.ccss.rf-1-3e` | RF.1.3e | 1 | phonics-word-recognition | 1.RF.3b, 1.RF.3d | splits two-syllable word between syllables and reads it; matches after chunking | |
| `ccss-ela.1.RF.3f` | `u.reading.ccss.rf-1-3f` | RF.1.3f | 1 | phonics-word-recognition | 1.RF.3b | reads base+inflection forms; names base inside inflected word | |
| `ccss-ela.1.RF.3g` | `u.reading.ccss.rf-1-3g` | RF.1.3g | 1 | phonics-word-recognition | K.RF.3c | reads taught gr-1 irregular words (device/match ok); shows the rule-breaking part | |
| `ccss-ela.1.RF.4a` | `u.reading.ccss.rf-1-4`, `rf-1-4a` | RF.1.4a | 1 | fluency | 1.RF.3b, 1.RF.3g | reads on-level text at own pace (silent/device ok), answers questions; sets and checks purpose | lists gr-1 fluency umbrella (with 1.RF.4b); no timed pressure |
| `ccss-ela.1.RF.4b` | `u.reading.ccss.rf-1-4`, `rf-1-4b` | RF.1.4b | 1 | fluency | 1.RF.4a | fewer errors and smoother phrasing across rereads, own pace (speech device ok); expression matches meaning | also lists gr-1 fluency umbrella (its accuracy/fluency evidence); description modality-neutral ("by voice or device"); no timed pressure |
| `ccss-ela.1.RF.4c` | `u.reading.ccss.rf-1-4c` | RF.1.4c | 1 | fluency | 1.RF.4a | self-corrects meaning-breaking miscue by rereading; shows sentence proof | |
| `ccss-ela.1.RL.1` | `u.reading.ccss.rl-1-1` | RL.1.1 | 1 | literature | K.RL.3 | asks own key-detail question (AAC ok); answers independently | new at gr-1: no prompting |
| `ccss-ela.1.RL.3` | `u.reading.ccss.rl-1-3` | RL.1.3 | 1 | literature | K.RL.3 | describes character/setting/event with a key detail; splits major event from small detail | new at gr-1: describing with details, independently |
| `ccss-ela.1.RL.4` | `u.reading.ccss.rl-1-4` | RL.1.4 | 1 | literature | K.RL.4 | finds feeling words, names the feeling; matches sensory phrase to its sense | |
| `ccss-ela.1.RL.5` | `u.reading.ccss.rl-1-5` | RL.1.5 | 1 | literature | K.RL.5 | sorts read books story vs info with a reason; names a feature of each kind | new at gr-1: explains the difference |
| `ccss-ela.1.RL.6` | `u.reading.ccss.rl-1-6` | RL.1.6 | 1 | literature | 1.RL.3 | names the teller at a chosen point; shows where teller changes | |
| `ccss-ela.1.RL.7` | `u.reading.ccss.rl-1-7` | RL.1.7 | 1 | literature | K.RL.7, 1.RL.3 | describes using one picture + one word detail; points to what picture adds | |
| `ccss-ela.1.RL.9` | `u.reading.ccss.rl-1-9` | RL.1.9 | 1 | literature | K.RL.9 | compares two characters' experiences with a detail each; fills comparison chart | new at gr-1: independent, cites details |
| `ccss-ela.1.RL.10` | `u.reading.ccss.rl-1-10` | RL.1.10 | 1 | literature | K.RL.10, 1.RF.3b | finishes gr-1 story/poem with support as needed, own pace; shows understanding | |
| `ccss-ela.1.RI.1` | `u.reading.ccss.ri-1-1` | RI.1.1 | 1 | informational-text | K.RI.1 | asks key-detail question unprompted; answers wh- questions alone | new at gr-1: no prompting |
| `ccss-ela.1.RI.2` | `u.reading.ccss.ri-1-2` | RI.1.2 | 1 | informational-text | K.RI.2 | names main topic alone; retells 2+ details in order | |
| `ccss-ela.1.RI.3` | `u.reading.ccss.ri-1-3` | RI.1.3 | 1 | informational-text | K.RI.3 | describes link between two things alone; finds the showing sentence | |
| `ccss-ela.1.RI.4` | `u.reading.ccss.ri-1-4` | RI.1.4 | 1 | informational-text | K.RI.4 | asks clarifying question about word; uses answer/sentence/picture for meaning | |
| `ccss-ela.1.RI.5` | `u.reading.ccss.ri-1-5` | RI.1.5 | 1 | informational-text | K.RI.5 | picks the right text feature to find a fact; names 3+ features and uses | |
| `ccss-ela.1.RI.6` | `u.reading.ccss.ri-1-6` | RI.1.6 | 1 | informational-text | K.RI.7 | sorts facts by source (picture vs words); names what each teaches alone | |
| `ccss-ela.1.RI.7` | `u.reading.ccss.ri-1-7` | RI.1.7 | 1 | informational-text | K.RI.7, 1.RI.2 | describes key idea with picture + word detail; matches illustration to idea | |
| `ccss-ela.1.RI.8` | `u.reading.ccss.ri-1-8` | RI.1.8 | 1 | informational-text | K.RI.8 | pairs point with its reason unprompted; points to where reason appears | |
| `ccss-ela.1.RI.9` | `u.reading.ccss.ri-1-9` | RI.1.9 | 1 | informational-text | K.RI.9 | finds similarity + difference between two texts alone; shows backing detail in each | |
| `ccss-ela.1.RI.10` | `u.reading.ccss.ri-1-10` | RI.1.10 | 1 | informational-text | K.RI.10, 1.RF.3b | finishes gr-1 info text with support as needed, own pace; shows understanding | |
| `ccss-ela.1.L.4a` | `u.reading.ccss.l-1-4a` | L.1.4a | 1 | vocabulary | K.L.4 | infers meaning fitting rest of sentence; points to clue words | |
| `ccss-ela.1.L.4b` | `u.reading.ccss.l-1-4b` | L.1.4b | 1 | vocabulary | K.L.4b | infers untaught affixed word's meaning from parts; splits affix from base | new at gr-1: applies to untaught words, splits parts |
| `ccss-ela.1.L.4c` | `u.reading.ccss.l-1-4c` | L.1.4c | 1 | vocabulary | 1.L.4b | names shared root in looks/looked/looking; sorts words into root families | |
| `ccss-ela.1.L.4` | `u.reading.ccss.l-1-4` | L.1.4 | 1 | vocabulary | 1.L.4a, 1.L.4b, 1.L.4c | chooses among strategies, tries a second if needed; shows which worked | new at gr-1: flexible strategy choice |
| `ccss-ela.1.L.5a` | `u.reading.ccss.l-1-5a` | L.1.5a | 1 | vocabulary | K.L.5a | sorts word cards (not objects) into categories; states the category idea | new at gr-1: words, not objects |
| `ccss-ela.1.L.5b` | `u.reading.ccss.l-1-5b` | L.1.5b | 1 | vocabulary | 1.L.5a | defines by category + attribute frame; guesses word from such a definition | |
| `ccss-ela.1.L.5c` | `u.reading.ccss.l-1-5c` | L.1.5c | 1 | vocabulary | K.L.5c | gives own real-life example for a word and why; applies describing word to given thing | new at gr-1: own example with justification |
| `ccss-ela.1.L.5d` | `u.reading.ccss.l-1-5d` | L.1.5d | 1 | vocabulary | K.L.5d | distinguishes manner verbs by defining/choosing/acting; orders intensity adjectives | new at gr-1: manner + intensity, defining mode |
| `ccss-ela.1.L.5` | `u.reading.ccss.l-1-5` | L.1.5 | 1 | vocabulary | 1.L.5b, 1.L.5d | demonstrates a word relationship with reasoning; justifies better-fitting word | |
| `ccss-ela.1.L.6` | `u.reading.ccss.l-1-6` | L.1.6 | 1 | vocabulary | K.L.6 | uses acquired words in own output; links ideas with because/and | new at gr-1: conjunction use |

### Open flags for the SME

- **graph_local_entry_point** (10 skills above: `K.RF.1b`, `K.RF.2a`,
  `K.RL.3`, `K.RL.4`, `K.RL.5`, `K.RI.5` in the expansion graph;
  `1.RF.3` and `1.RL.2` in `ccss-ela-1-8`; plus the deliberate strand
  openers noted per row): `validateGraph` rejects cross-graph
  prerequisites, so a skill whose true prerequisite lives in an attested
  graph (`ccss-ela-k`, `ccss-ela-1-8`) — or, for `1.RL.2`, in this
  expansion graph — carries `entryPoint: true` as a graph-scoped marker,
  not a claim that a learner needs nothing before it. Cross-graph
  sequencing is noted here so a future graph-merge or cross-graph edge
  mechanism can restore it.
- **Fluency without timed pressure** (`K.RF.4`, `1.RF.4a`, `1.RF.4b`):
  evidenced "at the learner's own pace"; `1.RF.4b`'s official "appropriate
  rate" is framed as smoother phrasing across rereads rather than a
  words-per-minute target. An SME should confirm this framing still
  satisfies district fluency expectations.
- **AAC/low-verbal compatibility**: every K-1 decoding/phonics evidence
  statement offers a point/match/select/build or speech-device
  alternative alongside reading aloud; descriptions of `1.RF.2b` and
  `1.RF.4b` are worded modality-neutrally (no oral-only framing).
  Oral-production standards (RF.1.2b "orally produce") are evidenced
  with voice or speech device — an SME should confirm device output
  satisfies the standard's oral intent — and `1.RF.2b`'s "picks its
  picture" option is a RECEPTIVE substitution for "orally produce":
  SME to rule whether picture choice may stand in for production or
  should be a scaffold only.
- **Umbrella entries carried by lettered skills** (3 cases): RF.1.1a
  carries RF.1.1 (its only letter), RF.1.2d carries RF.1.2 (full
  segmentation is the umbrella's fullest evidence), and RF.1.4 is
  listed by BOTH RF.1.4a (purposeful comprehension) and RF.1.4b (the
  accuracy/fluency claim the umbrella's wording leads with). Flag if
  the SME prefers separate umbrella skills.
- `RL.K.10`/`RI.K.10` (group-reading engagement) are modeled as
  deliberate entry points because they are participation skills that run
  alongside the strands; they have no skill prerequisite in any graph.

## Grades 2-3

Scope: the 78 reading universe entries with grade 2 or 3. 5 existing
skills completed (annotation fields only; 2 with parent extensions),
8 parent-standard judgment calls (2 parent extensions, 6 new lettered
skills), and 73 new draft skills (three of them scope-remainder
variants: `2.L.4.strategies`, `2.RF.4.expression`,
`2.RI.2.paragraphs`). Umbrella entries carried by related skills: the
attested `ccss-ela.2.RF.4` carries RF.2.4b's accuracy-and-smoothness
side (its expression/successive-readings remainder is split out), the
attested `ccss-ela.2.L.4` carries L.2.4a, and the RF.3.4 umbrella is
listed by both RF.3.4a and RF.3.4b.

### Parent-standard decisions (manifest `parentStandardSkillIds` rows)

| entry | parent skill | decision | reason |
|---|---|---|---|
| `u.reading.ccss.rf-2-4a` | `ccss-ela.2.RF.4` | new lettered skill | Purpose-setting and whole-text comprehension is its own lesson; the parent's description is the oral-smoothness side. |
| `u.reading.ccss.rf-2-4b` | `ccss-ela.2.RF.4` | extend parent universeRefs + scope-remainder draft | Parent's attested description IS reading aloud smoothly in support of comprehension — 4b's accuracy-and-smoothness side. 4b's expression and successive-readings protocol exceeds that description, so it lives in draft `ccss-ela.2.RF.4.expression`; both list the entry (scope_conflict). |
| `u.reading.ccss.rf-2-4c` | `ccss-ela.2.RF.4` | new lettered skill | Context-based self-correction is a distinct monitoring skill the parent's description does not teach. |
| `u.reading.ccss.l-2-4a` | `ccss-ela.2.L.4` | extend parent universeRefs | Parent's attested description IS sentence-context clues ("use the words around a new word") — exactly 4a. |
| `u.reading.ccss.l-2-4b`–`4e` | `ccss-ela.2.L.4` | new lettered skills (4) | Prefix composition, root families, compounds, and reference lookup are each their own strategy lesson beyond context clues. |

### Skills completed in existing (attested) graphs — annotation fields only

| skill id | universe entries | code | grade | subDomain | prerequisites | evidence (abbrev.) | flags/notes |
|---|---|---|---|---|---|---|---|
| `ccss-ela.2.RF.4` | `u.reading.ccss.rf-2-4`, `rf-2-4b` | 2.RF.4 | 2 | fluency | 1.RF.3 | reads aloud/device, few errors, natural phrasing, own pace; comprehension check | parent extension covers 4b's accuracy/smoothness side; **scope_conflict**: 4b's expression + successive-readings remainder is draft `ccss-ela.2.RF.4.expression`; fluency without timed pressure |
| `ccss-ela.2.RI.2` | `u.reading.ccss.ri-2-2` | 2.RI.2 | 2 | informational-text | (none, EP) | names main topic of multi-paragraph text; picks topic over a smaller detail | **scope_conflict**: standard's paragraph-focus half is draft `ccss-ela.2.RI.2.paragraphs`; graph_local_entry_point (true prereq `ccss-ela.1.RI.2` in `k12w1-reading-k-8`) |
| `ccss-ela.2.L.4` | `u.reading.ccss.l-2-4`, `l-2-4a` | 2.L.4 | 2 | vocabulary | (none, EP) | uses rest of sentence for unknown word's meaning; points to clue words | parent extension covers 4a; **scope_conflict**: umbrella's "mix of strategies" remainder is draft `ccss-ela.2.L.4.strategies`; graph_local_entry_point (true prereq `ccss-ela.1.L.4a`) |
| `ccss-ela.3.RL.2` | `u.reading.ccss.rl-3-2` | 3.RL.2 | 3 | literature | 1.RL.2 | recounts fable/folktale/myth; states moral and explains how key details build it, detail by detail | new vs gr-2: explains HOW the message is conveyed (gr-2 stops at stating it) |
| `ccss-ela.3.RI.7` | `u.reading.ccss.ri-3-7` | 3.RI.7 | 3 | informational-text | 2.RI.2 | combines maps/photos with words for where/when/why/how; attributes answer parts | |

### New draft skills — grades 2-3 (expansion graph `k12w1-reading-k-8`)

All ids below are `ccss-ela.<grade>.<code>`; subDomain and universe
entry follow the manifest row; prerequisites abbreviated (same-graph
ids). Evidence abbreviated.

| skill id | code | grade | prerequisites | evidence (abbrev.) | flags/notes |
|---|---|---|---|---|---|
| `2.RF.3a` | RF.2.3a | 2 | 1.RF.2a, 1.RF.3c | long vs short vowel while reading; hop/hope pairs | |
| `2.RF.3b` | RF.2.3b | 2 | 1.RF.3c | decodes new vowel teams (oo/ou/ow/oy/au/aw); sorts by team sound | |
| `2.RF.3c` | RF.2.3c | 2 | 1.RF.3e, 2.RF.3b | decodes 2-syllable long-vowel words; shows split + long chunk | |
| `2.RF.3d` | RF.2.3d | 2 | 1.RF.3f | decodes prefix+base+suffix words; marks the parts | |
| `2.RF.3e` | RF.2.3e | 2 | 2.RF.3b | reads almost-regular patterns (bread); sorts same-letters/different-sound | |
| `2.RF.3f` | RF.2.3f | 2 | 1.RF.3g | reads gr-2 irregular words; in-sentence accuracy | |
| `2.RF.3` | RF.2.3 | 2 | 3c, 3d, 3e | picks decoding strategy per word shape; explains choice | umbrella capstone |
| `2.RF.4a` | RF.2.4a | 2 | 2.RF.3 | multi-paragraph text, own pace (silent/device ok), whole-text questions | no timed pressure |
| `2.RF.4c` | RF.2.4c | 2 | 1.RF.4c | self-corrects unprompted; rereads at meaning breakdown | new at gr-2: habitual monitoring |
| `2.RF.4.expression` | RF.2.4b | 2 | 1.RF.4b | fewer errors + settled phrasing across successive readings, own pace, no timer; expression matches meaning (device ok) | scope-remainder of attested `ccss-ela.2.RF.4` (see its scope_conflict flag); no timed pressure |
| `2.RL.1` | RL.2.1 | 2 | 1.RL.1 | why/how questions with cited detail; full wh-range | |
| `2.RL.2` | RL.2.2 | 2 | 2.RL.1 | recounts fable/folktale; states moral from the recounted events | true prereq attested `ccss-ela.1.RL.2` (in-graph chain used); gr-3 adds explaining HOW details convey the message |
| `2.RL.3` | RL.2.3 | 2 | 1.RL.3 | character's response to challenge; contrasts two reactions | |
| `2.RL.4` | RL.2.4 | 2 | 1.RL.4 | finds beat/rhyme/repetition/alliteration and what it adds; taps rhythm | |
| `2.RL.5` | RL.2.5 | 2 | 2.RL.2 | beginning introduces / ending concludes; events on story arc | |
| `2.RL.6` | RL.2.6 | 2 | 1.RL.6 | two characters view same event differently; distinct voices (AAC persona ok) | |
| `2.RL.7` | RL.2.7 | 2 | 1.RL.7 | image clue + word clue prove plot point; print or digital | |
| `2.RL.9` | RL.2.9 | 2 | 1.RL.9 | compares two versions of one tale; culture/author shapes difference | |
| `2.RL.10` | RL.2.10 | 2 | 1.RL.10 | 2-3 band stories/poetry, help only at high end; tracks across chapters | no timed pressure |
| `2.RI.1` | RI.2.1 | 2 | 1.RI.1 | why/how questions on info text with cited detail; full wh-range | |
| `2.RI.2.paragraphs` | RI.2.2 | 2 | 1.RI.2 | tells/selects each paragraph's focus, one at a time; matches a fact to its paragraph | scope-remainder of attested `ccss-ela.2.RI.2` (see its scope_conflict flag) |
| `2.RI.3` | RI.2.3 | 2 | 1.RI.3 | links each step/event to the next; shows breakage if reordered | |
| `2.RI.4` | RI.2.4 | 2 | 1.RI.4 | subject-area word meaning unscaffolded; shows the clue | |
| `2.RI.5` | RI.2.5 | 2 | 1.RI.5 | captions/bold/subheads/index efficiently; why feature took fewest steps | efficiency framed as fewest steps, not speed |
| `2.RI.6` | RI.2.6 | 2 | 1.RI.2 | states main purpose (answer/explain/describe); backs with detail | |
| `2.RI.7` | RI.2.7 | 2 | 1.RI.7 | what a diagram adds/clarifies; what's harder without it | |
| `2.RI.8` | RI.2.8 | 2 | 1.RI.8 | links each reason to its specific point; how reason strengthens | |
| `2.RI.9` | RI.2.9 | 2 | 1.RI.9 | compares the texts' most important points; agree/differ | |
| `2.RI.10` | RI.2.10 | 2 | 1.RI.10 | 2-3 band info texts incl. history/science/technical | no timed pressure |
| `2.L.4b` | L.2.4b | 2 | 1.L.4b | known prefix + known base → new word's meaning; builds from cards | |
| `2.L.4c` | L.2.4c | 2 | 1.L.4c | known root unlocks same-root unknown (addition/additional) | |
| `2.L.4d` | L.2.4d | 2 | 1.L.4b | splits compound, predicts meaning; matches/builds compounds | |
| `2.L.4e` | L.2.4e | 2 | 1.RI.5 | glossary/dictionary lookup, print or digital; confirms a guess | cross-strand prereq (text features) |
| `2.L.4.strategies` | L.2.4 | 2 | 4b, 4c, 4d, 4e | flexible strategy choice; switches when first fails | scope-remainder of attested `ccss-ela.2.L.4` (see its scope_conflict flag) |
| `2.L.5a` | L.2.5a | 2 | 1.L.5c | sensory words on real items (spicy/juicy); applies + one non-example | |
| `2.L.5b` | L.2.5b | 2 | 1.L.5d | orders toss/throw/hurl, thin...scrawny by shade; justifies | |
| `2.L.5` | L.2.5 | 2 | 5a, 5b | demonstrates relationships without adult coaching; fixes wrong-shade sentence | new at gr-2: independent (no "with guidance") |
| `2.L.6` | L.2.6 | 2 | 1.L.6 | uses acquired adjectives/adverbs to describe; upgrades plain sentence | |
| `3.RF.3a` | RF.3.3a | 3 | 2.RF.3d | identifies common prefixes/derivational suffixes + meanings | |
| `3.RF.3b` | RF.3.3b | 3 | 3.RF.3a | decodes Latin suffixes (-tion/-ity/-ment) | |
| `3.RF.3c` | RF.3.3c | 3 | 2.RF.3c | decodes 3+ syllable words; marks breaks | |
| `3.RF.3d` | RF.3.3d | 3 | 2.RF.3f | gr-3 irregular words, in sentences | |
| `3.RF.3` | RF.3.3 | 3 | 3b, 3c, 3d | combines strategies per word shape; shows steps | umbrella capstone |
| `3.RF.4a` | RF.3.4a | 3 | 3.RF.3, 2.RF.4a | purpose-driven on-level reading, own pace; adjusts skim/slow | lists RF.3.4 umbrella (with 3.RF.4b); no timed pressure |
| `3.RF.4b` | RF.3.4b | 3 | 3.RF.4a | prose AND poetry aloud/device, expression per form; stanza vs paragraph phrasing | also lists RF.3.4 umbrella (its accuracy/fluency evidence); new at gr-3: poetry named; no timed pressure |
| `3.RF.4c` | RF.3.4c | 3 | 2.RF.4c | repairs word AND meaning; restates corrected understanding | |
| `3.RL.1` | RL.3.1 | 3 | 2.RL.1 | answers with explicit text reference (quote/point); checkable questions | new at gr-3: explicit textual basis |
| `3.RL.3` | RL.3.3 | 3 | 2.RL.3 | traits/motivations/feelings; action → next event | |
| `3.RL.4` | RL.3.4 | 3 | 2.RL.4 | in-text word meanings; literal vs nonliteral sort | |
| `3.RL.5` | RL.3.5 | 3 | 2.RL.5 | uses chapter/scene/stanza terms; later part builds on earlier | |
| `3.RL.6` | RL.3.6 | 3 | 2.RL.6 | separates own view from narrator's/characters'; labels both | |
| `3.RL.7` | RL.3.7 | 3 | 2.RL.7 | how art creates mood/emphasis; names art's contribution | |
| `3.RL.9` | RL.3.9 | 3 | 2.RL.9 | theme/setting/plot across series books by one author | |
| `3.RL.10` | RL.3.10 | 3 | 2.RL.10 | high end of 2-3 band independently, incl. drama | no timed pressure |
| `3.RI.1` | RI.3.1 | 3 | 2.RI.1 | explicit text reference for answers; rejects unsupported answer | |
| `3.RI.2` | RI.3.2 | 3 | 3.RI.1 | main idea + how details support it (not just list) | true prereq attested `ccss-ela.2.RI.2` (in-graph chain used) |
| `3.RI.3` | RI.3.3 | 3 | 2.RI.3 | relates series using time/sequence/cause-effect language; labels type | |
| `3.RI.4` | RI.3.4 | 3 | 2.RI.4 | academic + domain word meanings; classifies kind, shows clue | |
| `3.RI.5` | RI.3.5 | 3 | 2.RI.5 | key words/sidebars/hyperlinks for topic search; shows search path | |
| `3.RI.6` | RI.3.6 | 3 | 2.RI.6 | author's view vs own view, labeled; agree/disagree moment | |
| `3.RI.8` | RI.3.8 | 3 | 2.RI.8 | names logical connection (comparison/cause/sequence); signal words | |
| `3.RI.9` | RI.3.9 | 3 | 2.RI.9 | compares points AND key details; differing detail's effect | |
| `3.RI.10` | RI.3.10 | 3 | 2.RI.10 | high end of 2-3 band info texts independently | no timed pressure |
| `3.L.4a` | L.3.4a | 3 | 1.L.4a | gr-3 context clues; multiple-meaning word sense choice | true prereq attested `ccss-ela.2.L.4` (in-graph chain used) |
| `3.L.4b` | L.3.4b | 3 | 2.L.4b | both prefixes and suffixes (agreeable/disagreeable, careless) | |
| `3.L.4c` | L.3.4c | 3 | 2.L.4c | farther root relatives (company/companion); root's thread | |
| `3.L.4d` | L.3.4d | 3 | 2.L.4e | PRECISE meaning; picks right sense among several | |
| `3.L.4` | L.3.4 | 3 | 4a-4d | flexible range of strategies; narrates fallback sequence | |
| `3.L.5a` | L.3.5a | 3 | 2.L.5 | literal vs nonliteral in context (take steps); restates intent | |
| `3.L.5b` | L.3.5b | 3 | 2.L.5a | trait words on people with earning behavior | new at gr-3: abstract/social traits |
| `3.L.5c` | L.3.5c | 3 | 2.L.5b | certainty ladder (knew/believed/suspected/wondered); evidence-based pick | |
| `3.L.5` | L.3.5 | 3 | 5a, 5c | shows how figurative/trait/certainty words change meaning; swap test | |
| `3.L.6` | L.3.6 | 3 | 2.L.6 | conversational/academic/domain words; spatial-temporal signals | |

### Open flags for the SME (grades 2-3)

- **scope_conflict** (`ccss-ela.2.L.4`): attested description teaches
  sentence-context clues only; the L.2.4 umbrella's "choosing flexibly
  from an array of strategies" remainder lives in the draft
  `ccss-ela.2.L.4.strategies`, and both list `u.reading.ccss.l-2-4`.
- **scope_conflict** (`ccss-ela.2.RI.2`): attested description is the
  whole text's main topic only ("what an informational text is mostly
  about"); RI.2.2's focus-of-specific-paragraphs half lives in the
  draft `ccss-ela.2.RI.2.paragraphs`, and both list
  `u.reading.ccss.ri-2-2`. The completion's earlier paragraph-focus
  evidence statement was trimmed back to main-topic scope.
- **scope_conflict** (`ccss-ela.2.RF.4`): attested description is
  reading aloud smoothly in support of comprehension; RF.2.4b's
  expression and successive-readings protocol lives in the draft
  `ccss-ela.2.RF.4.expression`, and both list
  `u.reading.ccss.rf-2-4b`. The completion's earlier
  "improving across successive readings" evidence was trimmed back to
  the attested scope.
- **Grade-over-grade differentiation** (`2.RL.2` vs attested `3.RL.2`):
  grade 2 now stops at stating the moral from the recounted events;
  grade 3's completion names the increment (explaining HOW key details
  convey the message, plus myths). SME to confirm the rung reads as a
  real step.
- **graph_local_entry_point**: `ccss-ela.2.RI.2` and `ccss-ela.2.L.4`
  (attested, empty prerequisites) are marked entry points; their true
  prerequisites are grade-1 skills in `k12w1-reading-k-8`, which
  `ccss-ela-1-8` cannot reference.
- **Attested-grade gaps bridged in-graph**: `2.RL.2`→`2.RL.1` (true
  prereq attested `1.RL.2`), `3.RI.2`→`3.RI.1` (true prereq attested
  `2.RI.2`), `3.L.4a`→`1.L.4a` (true prereq attested `2.L.4`). The
  in-graph chains are honest but skip the attested skill a learner
  would normally pass through; noted for a future cross-graph edge
  mechanism.
- **Fluency without timed pressure** (`2.RF.4` completion, `2.RF.4a`,
  `3.RF.4a`, `3.RF.4b`, and the band-proficiency skills `2.RL.10`,
  `2.RI.10`, `3.RL.10`, `3.RI.10`): "appropriate rate" and "proficiently"
  are evidenced at the learner's own pace with no words-per-minute
  target; SME to confirm the framing.
- **RL.2.6 / RF.3.4b oral performance**: evidence offers signed or
  AAC-persona alternatives to "speaking in a different voice" and to
  oral expression; SME to confirm device delivery satisfies the
  standards' oral intent.

## Grades 4-5

Scope: the 68 reading universe entries with grade 4 or 5. 4 existing
skills completed (annotation fields only; 1 with a parent extension),
3 parent-standard judgment calls (1 parent extension, 2 new lettered
skills), and 60 new draft skills (one scope-remainder variant).
Umbrella entries carried by related skills: RF.4.3a/RF.5.3a each carry
their grade's phonics umbrella (the single letter IS the umbrella's
content), the RF.4.4 and RF.5.4 fluency umbrellas are each listed by
both their 4a and 4b skills (4b holds the accuracy/fluency evidence),
the attested `ccss-ela.5.L.5` carries L.5.5a, and `ccss-ela.5.L.5c`
carries the L.5.5 umbrella's word-relationships remainder.

### Parent-standard decisions (manifest `parentStandardSkillIds` rows)

| entry | parent skill | decision | reason |
|---|---|---|---|
| `u.reading.ccss.l-5-5a` | `ccss-ela.5.L.5` | extend parent universeRefs | Parent's attested description IS interpreting similes, metaphors, and idioms in context — exactly 5a. |
| `u.reading.ccss.l-5-5b` | `ccss-ela.5.L.5` | new lettered skill | Adages and proverbs (compressed general advice) go beyond the parent's idioms-in-context scope; own lesson. |
| `u.reading.ccss.l-5-5c` | `ccss-ela.5.L.5` | new lettered skill | Synonym/antonym/homograph relationships are not figurative language; the parent's description does not touch them. |

### Skills completed in existing (attested) graphs — annotation fields only

| skill id | universe entries | code | grade | subDomain | prerequisites | evidence (abbrev.) | flags/notes |
|---|---|---|---|---|---|---|---|
| `ccss-ela.4.RL.3` | `u.reading.ccss.rl-4-3` | 4.RL.3 | 4 | literature | 3.RL.2 | in-depth character/setting/event via thoughts/words/actions; picks most revealing details | |
| `ccss-ela.4.RI.2` | `u.reading.ccss.ri-4-2` | 4.RI.2 | 4 | informational-text | 2.RI.2 | infers a main idea no single sentence announces; justifies it with details from different sections | **scope_conflict**: entry's "summarize the text" remainder is draft `ccss-ela.4.RI.2.summary`; evidence reworded to name the gr-4 increment over draft `3.RI.2` (implicit main idea, cross-section details) |
| `ccss-ela.5.RL.6` | `u.reading.ccss.rl-5-6` | 5.RL.6 | 5 | literature | 4.RL.3 | narrator's POV shapes event description; re-tells scene from other POV | |
| `ccss-ela.5.L.5` | `u.reading.ccss.l-5-5`, `l-5-5a` | 5.L.5 | 5 | vocabulary | 2.L.4 | restates a simile/metaphor in plain words, naming the compared things; decodes an idiom from surrounding sentences | parent extension covers 5a; **scope_conflict**: umbrella's word-relationships remainder carried by draft `ccss-ela.5.L.5c`; evidence rewritten item-level (was near-verbatim L.5.5a) |

### New draft skills — grades 4-5 (expansion graph `k12w1-reading-k-8`)

| skill id | code | grade | prerequisites | evidence (abbrev.) | flags/notes |
|---|---|---|---|---|---|
| `4.RF.3a` | RF.4.3a | 4 | 3.RF.3 | multisyllabic words in/out of context via letter-sound + syllabication + morphology | carries RF.4.3 umbrella (3a is its only letter) |
| `4.RF.4a` | RF.4.4a | 4 | 3.RF.4a, 4.RF.3a | genre-varied purposeful reading, own pace; approach changes by purpose | lists RF.4.4 umbrella (with 4.RF.4b); no timed pressure |
| `4.RF.4b` | RF.4.4b | 4 | 3.RF.4b | meaningful stress/tone (device ok), own pace, successive readings | also lists RF.4.4 umbrella (its accuracy/fluency evidence); new at gr-4: stress carries meaning; no timed pressure |
| `4.RF.4c` | RF.4.4c | 4 | 3.RF.4c | paragraph-level context check; traces back late-breaking misreads | |
| `4.RL.1` | RL.4.1 | 4 | 3.RL.1 | cites details for explicit claims AND inferences | new at gr-4: inference |
| `4.RL.2` | RL.4.2 | 4 | 2.RL.2, 4.RL.1 | theme from details; neutral ordered summary | true prereq attested `3.RL.2` (in-graph chain used) |
| `4.RL.4` | RL.4.4 | 4 | 3.RL.4 | in-text meanings incl. mythological allusions (Herculean) | |
| `4.RL.5` | RL.4.5 | 4 | 3.RL.5 | poem/drama/prose structural differences; verse/meter/cast/stage terms | |
| `4.RL.6` | RL.4.6 | 4 | 3.RL.6 | first vs third person; what each narrator can reveal | |
| `4.RL.7` | RL.4.7 | 4 | 3.RL.7 | text ↔ visual/oral version; where version follows/departs from text | |
| `4.RL.9` | RL.4.9 | 4 | 3.RL.9 | theme/event-pattern treatment across cultures (quest, good vs evil) | |
| `4.RL.10` | RL.4.10 | 4 | 3.RL.10 | 4-5 band, scaffold only at high end; tracks subplot | no timed pressure |
| `4.RI.1` | RI.4.1 | 4 | 3.RI.1 | cites details/examples for explicit content and inferences | |
| `4.RI.2.summary` | RI.4.2 | 4 | 4.RI.1 | few-sentence summary keeping main idea; checks for additions/omissions | scope-remainder of attested `ccss-ela.4.RI.2` |
| `4.RI.3` | RI.4.3 | 4 | 3.RI.3 | explains what happened AND why from stated info; supported vs guessed | |
| `4.RI.4` | RI.4.4 | 4 | 3.RI.4 | gr-4 academic/domain word meanings; plain-words restatement | |
| `4.RI.5` | RI.4.5 | 4 | 3.RI.8 | names overall structure (chronology/comparison/cause/problem-solution) | |
| `4.RI.6` | RI.4.6 | 4 | 3.RI.6 | firsthand vs secondhand; differences in focus and information | |
| `4.RI.7` | RI.4.7 | 4 | 2.RI.7 | interprets charts/time lines/diagrams/animations; ties to text | true prereq attested `3.RI.7` (in-graph chain used) |
| `4.RI.8` | RI.4.8 | 4 | 3.RI.8 | HOW reasons+evidence support points; reason vs evidence | |
| `4.RI.9` | RI.4.9 | 4 | 3.RI.9 | integrates two texts into one knowledgeable account | |
| `4.RI.10` | RI.4.10 | 4 | 3.RI.10 | 4-5 band info texts; discipline conventions | no timed pressure |
| `4.L.4a` | L.4.4a | 4 | 3.L.4a | definition/example/restatement clues, named by kind | |
| `4.L.4b` | L.4.4b | 4 | 3.L.4b, 3.L.4c | Greek/Latin pieces (graph/photo/auto) | |
| `4.L.4c` | L.4.4c | 4 | 3.L.4d | references for pronunciation + precise meaning | |
| `4.L.4` | L.4.4 | 4 | 4a, 4b, 4c | flexible strategy choice with justification and fallback | |
| `4.L.5a` | L.4.5a | 4 | 3.L.5a | explains simple similes/metaphors in context | |
| `4.L.5b` | L.4.5b | 4 | 3.L.5a | idioms/adages/proverbs recognized and explained; matched to situations | |
| `4.L.5c` | L.4.5c | 4 | 2.L.5b | antonym + not-identical synonym per word; near-synonym contrast | |
| `4.L.5` | L.4.5 | 4 | 5a, 5b, 5c | figurative + relationships + nuances handled together in one passage | |
| `4.L.6` | L.4.6 | 4 | 3.L.6 | precise action/emotion words (quizzed/whined); topic-basic terms | |
| `5.RF.3a` | RF.5.3a | 5 | 4.RF.3a | stacked-morpheme academic words in/out of context | carries RF.5.3 umbrella; new at gr-5: denser academic morphology |
| `5.RF.4a` | RF.5.4a | 5 | 4.RF.4a, 5.RF.3a | self-directed purpose/strategy across full chapter/article | lists RF.5.4 umbrella (with 5.RF.4b); no timed pressure |
| `5.RF.4b` | RF.5.4b | 5 | 4.RF.4b | genre-fitted delivery (poem vs dialogue) in one session | also lists RF.5.4 umbrella (its accuracy/fluency evidence); no timed pressure |
| `5.RF.4c` | RF.5.4c | 5 | 4.RF.4c | repairs in technical-vocabulary texts; flags exact slip point | |
| `5.RL.1` | RL.5.1 | 5 | 4.RL.1 | exact quotations for explicit content and inferences | new at gr-5: verbatim quoting |
| `5.RL.2` | RL.5.2 | 5 | 4.RL.2 | theme via character responses/speaker reflection; arc-preserving summary | |
| `5.RL.3` | RL.5.3 | 5 | 3.RL.3 | compares 2+ characters/settings/events within one work; interactions as evidence | true prereq attested `4.RL.3` (in-graph chain used) |
| `5.RL.4` | RL.5.4 | 5 | 4.RL.4 | figurative language incl. metaphors/similes; what literal wording would lose | |
| `5.RL.5` | RL.5.5 | 5 | 4.RL.5 | how part-series provides overall structure; part's contribution | |
| `5.RL.7` | RL.5.7 | 5 | 4.RL.7 | visual/multimedia contribution to meaning/tone/beauty (graphic novel) | |
| `5.RL.9` | RL.5.9 | 5 | 4.RL.9 | same-genre approaches to similar themes; bent conventions | |
| `5.RL.10` | RL.5.10 | 5 | 4.RL.10 | high end of 4-5 band independently | no timed pressure |
| `5.RI.1` | RI.5.1 | 5 | 4.RI.1 | accurate quoting; best-quote selection defended | |
| `5.RI.2` | RI.5.2 | 5 | 4.RI.2.summary | two+ main ideas, each with support; all-ideas summary | |
| `5.RI.3` | RI.5.3 | 5 | 4.RI.3 | relationships/interactions between 2+ individuals/events/ideas | |
| `5.RI.4` | RI.5.4 | 5 | 4.RI.4 | gr-5 academic/domain meanings; term tracked across text | |
| `5.RI.5` | RI.5.5 | 5 | 4.RI.5 | compares structures ACROSS texts; structure-to-goal fit | |
| `5.RI.6` | RI.5.6 | 5 | 4.RI.6 | multiple accounts; POV similarities/differences and their source | |
| `5.RI.7` | RI.5.7 | 5 | 4.RI.7 | multiple print/digital sources to answer/solve efficiently | |
| `5.RI.8` | RI.5.8 | 5 | 4.RI.8 | which reasons/evidence go with which point; thin support flagged | |
| `5.RI.9` | RI.5.9 | 5 | 4.RI.9 | several texts integrated; overlaps/gaps/contradictions resolved | |
| `5.RI.10` | RI.5.10 | 5 | 4.RI.10 | high end of 4-5 band info texts independently | no timed pressure |
| `5.L.4a` | L.5.4a | 5 | 4.L.4a | cause-effect/comparison logic as meaning clue | |
| `5.L.4b` | L.5.4b | 5 | 4.L.4b | roots into academic words (photosynthesis); guess verified in context | |
| `5.L.4c` | L.5.4c | 5 | 4.L.4c | picks the right reference tool per need | |
| `5.L.4` | L.5.4 | 5 | 4a, 4b, 4c | repertoire with two-step solve (strategy, check, refine) | |
| `5.L.5b` | L.5.5b | 5 | 4.L.5b | proverbs/adages as compressed advice; applied to new situations | |
| `5.L.5c` | L.5.5c | 5 | 4.L.5c | synonym/antonym/homograph relations sharpen both words | carries L.5.5 umbrella remainder (see scope_conflict above) |
| `5.L.6` | L.5.6 | 5 | 4.L.6 | logical connectors (however/moreover) + academic/domain words | |

### Open flags for the SME (grades 4-5)

- **scope_conflict** (2): `ccss-ela.4.RI.2` (attested description stops
  at main idea + details; summarizing lives in `4.RI.2.summary`, both
  list `u.reading.ccss.ri-4-2`) and `ccss-ela.5.L.5` (attested
  description is figurative language; the umbrella's word-relationships
  remainder lives on `5.L.5c`, both list `u.reading.ccss.l-5-5`).
- **Attested-grade gaps bridged in-graph**: `4.RL.2`→`2.RL.2` (true
  prereq attested `3.RL.2`), `4.RI.7`→`2.RI.7` (true prereq attested
  `3.RI.7`), `5.RL.3`→`3.RL.3` (true prereq attested `4.RL.3`).
- **Fluency and band-proficiency without timed pressure** (RF.4.4a/b,
  RF.5.4a/b, RL/RI 4.10 and 5.10): "appropriate rate" and
  "proficiently" are evidenced at the learner's own pace; no
  words-per-minute targets anywhere.
- RF.4.3a vs RF.5.3a share official text; the grade-5 skill is scoped
  to denser academic morphology (stacked affixes, discipline terms) so
  the two are not duplicates — SME to confirm the split reads cleanly.
- **Ladder differentiation** (draft `3.RI.2` vs attested `4.RI.2`):
  after the summarize split, the two rungs nearly restated each other;
  the grade-4 completion's evidence now names what is new at grade 4
  (inferring a main idea no sentence states, justifying it with
  details drawn from different sections). SME to confirm the step.
- **Evidence specificity pass**: `5.RL.2` and `5.RL.7` evidence
  statements were rewritten as item-level behaviors (they previously
  tracked the standards' own sentences closely).

## Grades 6-8

Scope: the 87 reading universe entries with grade 6, 7, or 8. 5 existing
skills completed (annotation fields only), no parent-standard rows, and
83 new draft skills — one per remaining entry plus the scope-remainder
variant `6.RL.4.meaning` (no umbrella folding was needed: middle-school
L.x.4/L.x.5 umbrellas are authored as capstone skills over their
lettered strategies, as in grades 3-5).

### Skills completed in existing (attested) graphs — annotation fields only

| skill id | universe entries | code | grade | subDomain | prerequisites | evidence (abbrev.) | flags/notes |
|---|---|---|---|---|---|---|---|
| `ccss-ela.6.RL.4` | `u.reading.ccss.rl-6-4` | 6.RL.4 | 6 | literature | 5.L.5 | explains how word choices build a scene's mood, citing the words; neutral-synonym contrast | **scope_conflict**: standard's determine-figurative/connotative-meaning half is draft `ccss-ela.6.RL.4.meaning`; completion evidence trimmed to the attested word-choice-shapes-mood scope |
| `ccss-ela.6.RI.6` | `u.reading.ccss.ri-6-6` | 6.RI.6 | 6 | informational-text | 4.RI.2 | author's POV/purpose; how conveyed via word choice/selection/framing | |
| `ccss-ela.7.RI.8` | `u.reading.ccss.ri-7-8` | 7.RI.8 | 7 | informational-text | 6.RI.6 | builds claim→reason/evidence map, marks bare claims; judges one claim's support, names weakest link | evidence rewritten item-level |
| `ccss-ela.8.RL.5` | `u.reading.ccss.rl-8-5` | 8.RL.5 | 8 | literature | 6.RL.4 | compares structures of 2+ texts; how differing structure shapes meaning/style | |
| `ccss-ela.8.RI.9` | `u.reading.ccss.ri-8-9` | 8.RI.9 | 8 | informational-text | 7.RI.8 | conflicting-information case; fact vs interpretation disagreements located | |

### New draft skills — grades 6-8 (expansion graph `k12w1-reading-k-8`)

All ids are `ccss-ela.<grade>.<code>`; one skill per universe entry;
subDomain per the manifest row. Prerequisites and evidence abbreviated.

| skill id | code | grade | prerequisites | evidence (abbrev.) | flags/notes |
|---|---|---|---|---|---|
| `6.RL.1` | RL.6.1 | 6 | 5.RL.1 | evidence supports ANALYSIS, explicit and inferential | |
| `6.RL.2` | RL.6.2 | 6 | 5.RL.2 | details convey theme; opinion-free summary | |
| `6.RL.3` | RL.6.3 | 6 | 5.RL.3 | episode-by-episode plot; character change toward resolution | |
| `6.RL.4.meaning` | RL.6.4 | 6 | 5.RL.4 | works out figurative/loaded phrase's in-passage meaning with the settling clue; dictionary sense vs passage shade | scope-remainder of attested `ccss-ela.6.RL.4` (see its scope_conflict flag) |
| `6.RL.5` | RL.6.5 | 6 | 5.RL.5 | one sentence/scene/stanza in overall structure; its contribution | |
| `6.RL.6` | RL.6.6 | 6 | 4.RL.6 | HOW author develops narrator's POV, techniques cited | true prereq attested `5.RL.6` (in-graph chain used) |
| `6.RL.7` | RL.6.7 | 6 | 5.RL.7 | reading experience vs audio/video/live; imagined vs chosen | |
| `6.RL.9` | RL.6.9 | 6 | 5.RL.9 | theme across forms/genres; each form's tools | |
| `6.RL.10` | RL.6.10 | 6 | 5.RL.10 | 6-8 band literature, scaffold at high end | no timed pressure |
| `6.RI.1` | RI.6.1 | 6 | 5.RI.1 | evidence for analysis of info text | |
| `6.RI.2` | RI.6.2 | 6 | 5.RI.2 | central idea via details; neutral summary | |
| `6.RI.3` | RI.6.3 | 6 | 5.RI.3 | key individual/event/idea introduced-illustrated-elaborated | |
| `6.RI.4` | RI.6.4 | 6 | 5.RI.4 | figurative/connotative/technical senses, labeled and justified | |
| `6.RI.5` | RI.6.5 | 6 | 5.RI.5 | part's fit in structure; contribution to ideas | |
| `6.RI.7` | RI.6.7 | 6 | 5.RI.7 | integrates formats into coherent understanding; per-format contribution | |
| `6.RI.8` | RI.6.8 | 6 | 5.RI.8 | traces argument; supported vs unsupported claims | |
| `6.RI.9` | RI.6.9 | 6 | 5.RI.6 | memoir vs biography presentations; differences attributed | |
| `6.RI.10` | RI.6.10 | 6 | 5.RI.10 | literary nonfiction band; line of thought restated | no timed pressure |
| `6.L.4a` | L.6.4a | 6 | 5.L.4a | position/function + overall meaning as clues; part-of-speech narrowing | |
| `6.L.4b` | L.6.4b | 6 | 5.L.4b | root families (aud-); new member derived and checked | |
| `6.L.4c` | L.6.4c | 6 | 5.L.4c | references incl. part of speech; sense selection | |
| `6.L.4d` | L.6.4d | 6 | 6.L.4a, 6.L.4c | verifies preliminary meaning; revises or confirms | new at gr-6: verification step |
| `6.L.4` | L.6.4 | 6 | 4a, 4b, 4d | strategy choice with built-in checking | |
| `6.L.5a` | L.6.5a | 6 | 4.L.5a | personification interpreted; what the move conveys | true prereq attested `5.L.5` (in-graph chain used) |
| `6.L.5b` | L.6.5b | 6 | 5.L.5c | cause/effect, part/whole, item/category relations | |
| `6.L.5c` | L.6.5c | 6 | 5.L.5c | connotation vs denotation (stingy...thrifty) | |
| `6.L.5` | L.6.5 | 6 | 5a, 5c | two meaning layers handled in one passage | |
| `6.L.6` | L.6.6 | 6 | 5.L.6 | academic/domain words + deliberate gathering | |
| `7.RL.1` | RL.7.1 | 7 | 6.RL.1 | SEVERAL pieces of evidence converge on one analysis | |
| `7.RL.2` | RL.7.2 | 7 | 6.RL.2 | theme development over the course; objective summary | |
| `7.RL.3` | RL.7.3 | 7 | 6.RL.3 | element interaction (setting shapes character/plot) | |
| `7.RL.4` | RL.7.4 | 7 | 5.RL.4 | fig/connotative meanings + sound-repetition impact on verse/stanza | true prereq attested `6.RL.4` (in-graph chain used) |
| `7.RL.5` | RL.7.5 | 7 | 6.RL.5 | form contributes to meaning (soliloquy, sonnet) | |
| `7.RL.6` | RL.7.6 | 7 | 6.RL.6 | develops AND contrasts multiple POVs | |
| `7.RL.7` | RL.7.7 | 7 | 6.RL.7 | medium-unique techniques analyzed (lighting, camera) | |
| `7.RL.9` | RL.7.9 | 7 | 6.RL.9 | fiction vs historical account; use/alteration of history | |
| `7.RL.10` | RL.7.10 | 7 | 6.RL.10 | fuller independence in 6-8 band | no timed pressure; universe row carries CCSS 'literary nonfiction' wording for RL.7.10 — authored for literature per the RL strand |
| `7.RI.1` | RI.7.1 | 7 | 6.RI.1 | several cited passages per analysis | |
| `7.RI.2` | RI.7.2 | 7 | 6.RI.2 | two+ central ideas and their development | |
| `7.RI.3` | RI.7.3 | 7 | 6.RI.3 | individuals-events-ideas influence chains | |
| `7.RI.4` | RI.7.4 | 7 | 6.RI.4 | fig/conn/technical + word-choice impact on tone | |
| `7.RI.5` | RI.7.5 | 7 | 6.RI.5 | major sections' contribution to whole and ideas | |
| `7.RI.6` | RI.7.6 | 7 | 5.RI.6 | author's position distinguished from others' | true prereq attested `6.RI.6` (in-graph chain used) |
| `7.RI.7` | RI.7.7 | 7 | 6.RI.7 | text vs audio/video portrayal (speech delivery) | |
| `7.RI.9` | RI.7.9 | 7 | 6.RI.9 | authors emphasize different evidence/interpretations | |
| `7.RI.10` | RI.7.10 | 7 | 6.RI.10 | literary nonfiction with craft attention | no timed pressure |
| `7.L.4a` | L.7.4a | 7 | 6.L.4a | paragraph-level drift resolves ambiguous words | |
| `7.L.4b` | L.7.4b | 7 | 6.L.4b | disguised roots (bell-) through harder words | |
| `7.L.4c` | L.7.4c | 7 | 6.L.4c | SPECIALIZED references chosen when needed | |
| `7.L.4d` | L.7.4d | 7 | 6.L.4d | unprompted verification; documents a correction | |
| `7.L.4` | L.7.4 | 7 | 4a, 4b, 4d | strategy matched to word type | |
| `7.L.5a` | L.7.5a | 7 | 6.L.5a | literary/biblical/mythological allusions; source named | |
| `7.L.5b` | L.7.5b | 7 | 6.L.5b | analogies completed and explained | |
| `7.L.5c` | L.7.5c | 7 | 6.L.5c | social-register connotations (polite...condescending) | |
| `7.L.5` | L.7.5 | 7 | 5a, 5c | allusion + charged word layered in one passage | |
| `7.L.6` | L.7.6 | 7 | 6.L.6 | hinge-word identification and precise reuse | |
| `8.RL.1` | RL.8.1 | 8 | 7.RL.1 | STRONGEST evidence selected and ranked | |
| `8.RL.2` | RL.8.2 | 8 | 7.RL.2 | theme's ties to character/setting/plot; objective summary | |
| `8.RL.3` | RL.8.3 | 8 | 7.RL.3 | single dialogue line/incident propels action/decision | |
| `8.RL.4` | RL.8.4 | 8 | 7.RL.4 | word-choice impact incl. analogies/allusions to other texts | |
| `8.RL.6` | RL.8.6 | 8 | 7.RL.6 | dramatic irony → suspense/humor; gap located | |
| `8.RL.7` | RL.8.7 | 8 | 7.RL.7 | production fidelity evaluated; director/actor choices | |
| `8.RL.9` | RL.8.9 | 8 | 7.RL.9 | modern fiction reworks myth/tradition/scripture; rendered new | |
| `8.RL.10` | RL.8.10 | 8 | 7.RL.10 | high end of 6-8 band independently | no timed pressure |
| `8.RI.1` | RI.8.1 | 8 | 7.RI.1 | strongest evidence, weaker candidates outweighed | |
| `8.RI.2` | RI.8.2 | 8 | 7.RI.2 | central idea's relation to supporting ideas | |
| `8.RI.3` | RI.8.3 | 8 | 7.RI.3 | connection/distinction devices (comparison/analogy/category) | |
| `8.RI.4` | RI.8.4 | 8 | 7.RI.4 | loaded word choices tilt meaning/tone in serious prose | |
| `8.RI.5` | RI.8.5 | 8 | 7.RI.5 | one paragraph dissected; sentence roles labeled | |
| `8.RI.6` | RI.8.6 | 8 | 7.RI.6 | conflicting evidence/viewpoints acknowledged and answered | |
| `8.RI.7` | RI.8.7 | 8 | 7.RI.7 | mediums' advantages/disadvantages evaluated | |
| `8.RI.8` | RI.8.8 | 8 | 6.RI.8 | delineates/evaluates argument; irrelevant evidence flagged | true prereq attested `7.RI.8` (in-graph chain used) |
| `8.RI.10` | RI.8.10 | 8 | 7.RI.10 | high-end literary nonfiction independently, with evaluation | no timed pressure |
| `8.L.4a` | L.8.4a | 8 | 7.L.4a | competing context signals weighed and adjudicated | |
| `8.L.4b` | L.8.4b | 8 | 7.L.4b | prefix pivots around a held root (-cede family) | |
| `8.L.4c` | L.8.4c | 8 | 7.L.4c | efficient targeted lookups; full-entry extraction | |
| `8.L.4d` | L.8.4d | 8 | 7.L.4d | every inference closed with a reported check | |
| `8.L.4` | L.8.4 | 8 | 4a, 4b, 4d | full routine unprompted across a passage | |
| `8.L.5a` | L.8.5a | 8 | 7.L.5a | verbal irony and puns; two layers explained | |
| `8.L.5b` | L.8.5b | 8 | 7.L.5b | relation type chosen unaided and used | |
| `8.L.5c` | L.8.5c | 8 | 7.L.5c | editorializing word choice detected, neutral restatement | |
| `8.L.5` | L.8.5 | 8 | 5a, 5c | irony + connotation cooperating; reader effect named | |
| `8.L.6` | L.8.6 | 8 | 7.L.6 | working stock + proactive gathering shown in use | |

### Open flags for the SME (grades 6-8)

- **Attested-grade gaps bridged in-graph**: `6.RL.6`→`4.RL.6` (true
  prereq attested `5.RL.6`), `6.L.5a`→`4.L.5a` (attested `5.L.5`),
  `7.RL.4`→`5.RL.4` (attested `6.RL.4`), `7.RI.6`→`5.RI.6` (attested
  `6.RI.6`), `8.RI.8`→`6.RI.8` (attested `7.RI.8`). Each in-graph chain
  is honest but skips the attested skill a learner would normally pass
  through; noted for a future cross-graph edge mechanism.
- **scope_conflict** (`ccss-ela.6.RL.4`): the attested description is
  word-choice-shapes-mood only; RL.6.4's
  determine-figurative/connotative-meaning half lives in the draft
  `ccss-ela.6.RL.4.meaning`, and both list `u.reading.ccss.rl-6-4`.
  The completion's earlier "works out what the phrase means" evidence
  was trimmed back to the attested scope.
- **Evidence specificity pass (grades 5-8)**: evidence statements for
  `6.RI.2`, `6.RI.3`, `6.RI.7`, `7.RI.9`, `8.RI.7`, `8.RL.2`, and
  `6/7/8.L.6` (and the completions `7.RI.8` and `5.L.5`) were
  rewritten as item-level behaviors — what the learner does, with
  what, to what standard — after review found them tracking the
  standards' own sentences nearly verbatim. SME to spot-check the
  rewrites against the official codes.
- **RL.7.10 universe wording**: the CCSS source text printed for
  RL.7.10 says "literary nonfiction" (a known anomaly of the published
  standard's text); the skill is authored for literature per the RL
  strand and the descriptor's own framing.
- **Band-proficiency skills without timed pressure** (RL/RI 6.10, 7.10,
  8.10): "proficiently/independently" evidenced at the learner's own
  pace; no reading-rate targets.
- Grades 6-8 L.4a/L.4d official text is identical across grades; the
  skills are differentiated by scope (sentence-function clues → whole
  paragraph drift → weighing competing signals; verify-when-asked →
  verification as reflex → check closes every inference). SME to
  confirm the ladder reads as intended.
