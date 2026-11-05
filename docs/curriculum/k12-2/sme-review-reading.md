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
reasons below.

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
| `ccss-ela.1.RF.2b` | `u.reading.ccss.rf-1-2b` | RF.1.2b | 1 | phonological-awareness | K.RF.2c | blends phoneme sequence incl. consonant blends (device/picture ok) | |
| `ccss-ela.1.RF.2c` | `u.reading.ccss.rf-1-2c` | RF.1.2c | 1 | phonological-awareness | K.RF.2d | isolates first/middle/last sound in any one-syllable word incl. blends | |
| `ccss-ela.1.RF.2d` | `u.reading.ccss.rf-1-2`, `rf-1-2d` | RF.1.2d | 1 | phonological-awareness | 1.RF.2b, 1.RF.2c | segments word into complete sound sequence with counters/taps; counts sounds | carries gr-1 PA umbrella (fullest evidence of it) |
| `ccss-ela.1.RF.3a` | `u.reading.ccss.rf-1-3a` | RF.1.3a | 1 | phonics-word-recognition | K.RF.3a | gives sound for sh/ch/th/wh; picks digraph word (ship vs sip) | |
| `ccss-ela.1.RF.3b` | `u.reading.ccss.rf-1-3b` | RF.1.3b | 1 | phonics-word-recognition | K.RF.3b, 1.RF.2b | decodes regular one-syllable words incl. blends (device/match ok) | |
| `ccss-ela.1.RF.3c` | `u.reading.ccss.rf-1-3c` | RF.1.3c | 1 | phonics-word-recognition | 1.RF.3b | reads cap/cape pairs; decodes taught vowel teams | |
| `ccss-ela.1.RF.3d` | `u.reading.ccss.rf-1-3d` | RF.1.3d | 1 | phonics-word-recognition | K.RF.2b, K.RF.3b | counts syllables via vowel sounds; explains silent-e single syllable | |
| `ccss-ela.1.RF.3e` | `u.reading.ccss.rf-1-3e` | RF.1.3e | 1 | phonics-word-recognition | 1.RF.3b, 1.RF.3d | splits two-syllable word between syllables and reads it; matches after chunking | |
| `ccss-ela.1.RF.3f` | `u.reading.ccss.rf-1-3f` | RF.1.3f | 1 | phonics-word-recognition | 1.RF.3b | reads base+inflection forms; names base inside inflected word | |
| `ccss-ela.1.RF.3g` | `u.reading.ccss.rf-1-3g` | RF.1.3g | 1 | phonics-word-recognition | K.RF.3c | reads taught gr-1 irregular words (device/match ok); shows the rule-breaking part | |
| `ccss-ela.1.RF.4a` | `u.reading.ccss.rf-1-4`, `rf-1-4a` | RF.1.4a | 1 | fluency | 1.RF.3b, 1.RF.3g | reads on-level text at own pace (silent/device ok), answers questions; sets and checks purpose | carries gr-1 fluency umbrella; no timed pressure |
| `ccss-ela.1.RF.4b` | `u.reading.ccss.rf-1-4b` | RF.1.4b | 1 | fluency | 1.RF.4a | fewer errors and smoother phrasing across rereads, own pace (speech device ok); expression matches meaning | fluency framed without timed pressure |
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
  alternative alongside reading aloud; oral-production standards
  (RF.1.2b "orally produce") are evidenced with voice or speech device —
  an SME should confirm device output satisfies the standard's oral
  intent.
- **Umbrella entries carried by lettered skills** (3 cases): RF.1.1a
  carries RF.1.1 (its only letter), RF.1.2d carries RF.1.2 (full
  segmentation is the umbrella's fullest evidence), RF.1.4a carries
  RF.1.4 (purposeful comprehension IS the umbrella's point). Flag if the
  SME prefers separate umbrella skills.
- `RL.K.10`/`RI.K.10` (group-reading engagement) are modeled as
  deliberate entry points because they are participation skills that run
  alongside the strands; they have no skill prerequisite in any graph.
