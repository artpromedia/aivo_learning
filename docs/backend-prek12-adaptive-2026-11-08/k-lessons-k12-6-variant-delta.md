# K12-6 kindergarten lessons — level-variant prompt regeneration (delta report)

Companion to [k-lessons-k12-6.md](k-lessons-k12-6.md). Machine-readable list of every
changed activity: [k-lessons-k12-6-variant-delta.json](k-lessons-k12-6-variant-delta.json).

## What changed and why

The generator `scripts/curriculum/k12-6-k-lesson-packs.mjs` built the SUPPORTED,
LOW_VERBAL, NON_VERBAL and PRE_SYMBOLIC prompt of every activity from the **first
sentence** of the base prompt plus a level cue. The lesson shell serves a level's
variant prompt in place of the base prompt, so for most keyed activities a
non-STANDARD learner was asked a setup sentence with no question in it (e.g.
"The Score box holds the 2 card. Point to it or say one word."), and every
narration variant cut the teaching / reteach script to one sentence.

The generator now restates the **whole** source prompt in every variant and adds
only the level cue. Generation fails if any variant stops containing the full
source prompt (`variantPromptProblems`), and two tests enforce it
(`packages/content-pack/src/__tests__/k12-6-k-lesson-pack.test.ts`,
`scripts/curriculum/__tests__/k12-6-k-lesson-packs.test.mjs`). Separately, 203
guided prompts whose hint is a question no longer end in "?.".

Unchanged: pack ids, activity ids, skill ids, base prompts (apart from the 203
"?." fixes), choices, answer keys, rubrics, assets, versions (all 1.0.0). The packs
regenerate byte-identically (`pnpm k12:k-lessons:check`).

**These variant strings differ from anything read before this change.** Anyone
who reads or signs off the K12-6 content should spot-check the regenerated
variants (samples below; full list in the JSON).

## Before / after counts

| measure | before | after |
|---|---:|---:|
| packs / skills / activities | 16 / 328 / 2,624 | 16 / 328 / 2,624 |
| keyed activities (choices or pairs) | 1,968 | 1,968 |
| keyed activities where some variant lacks a question sentence of the base prompt | 1,509 | 0 |
| narration activities whose variants truncate the script | 656 of 656 | 0 |
| activities with at least one changed variant prompt | — | 2,269 |
| changed variant strings (4 per changed activity) | — | 9,076 |
| guided base prompts with the "?." punctuation fix | — | 203 |

The 355 activities without a variant change had single-sentence
prompts, so the first sentence already was the whole prompt. (The earlier static
analysis quoted 1,495 of 1,968; this report counts a keyed activity as broken if any
of its four variants is missing any question sentence of the base prompt, which
gives 1,509.)

## Per pack

| pack | activities | keyed | keyed missing a question (before) | after | activities with changed variants |
|---|---:|---:|---:|---:|---:|
| `coding-k-lessons-fall-2026` | 80 | 60 | 46 | 0 | 69 |
| `creative-arts-k-lessons-fall-2026` | 112 | 84 | 70 | 0 | 98 |
| `ela-k-lessons-fall-2026` | 344 | 258 | 178 | 0 | 291 |
| `executive-function-k-lessons-fall-2026` | 112 | 84 | 57 | 0 | 98 |
| `geography-k-lessons-fall-2026` | 144 | 108 | 73 | 0 | 126 |
| `life-skills-k-lessons-fall-2026` | 152 | 114 | 94 | 0 | 133 |
| `math-k-lessons-fall-2026` | 184 | 138 | 114 | 0 | 161 |
| `music-k-lessons-fall-2026` | 128 | 96 | 79 | 0 | 112 |
| `pe-health-k-lessons-fall-2026` | 128 | 96 | 79 | 0 | 112 |
| `science-k-lessons-fall-2026` | 120 | 90 | 75 | 0 | 105 |
| `sel-k-lessons-fall-2026` | 80 | 60 | 49 | 0 | 70 |
| `social-studies-k-lessons-fall-2026` | 608 | 456 | 340 | 0 | 518 |
| `speech-k-lessons-fall-2026` | 160 | 120 | 88 | 0 | 138 |
| `stem-engineering-k-lessons-fall-2026` | 24 | 18 | 15 | 0 | 21 |
| `world-languages-k-lessons-fall-2026` | 80 | 60 | 49 | 0 | 70 |
| `writing-k-lessons-fall-2026` | 168 | 126 | 103 | 0 | 147 |

## Samples (one per pack, LOW_VERBAL variant)

**`coding-k-csta-1a-ap-09-guided`** (coding-k-lessons-fall-2026)

- base prompt: The Score box holds the 2 card. Teddy throws again and the beanbag lands in the bucket. Which card should go into the box now?
- LOW_VERBAL before: The Score box holds the 2 card. Point to it or say one word.
- LOW_VERBAL after: The Score box holds the 2 card. Teddy throws again and the beanbag lands in the bucket. Which card should go into the box now? Point to it or say one word.

**`creative-arts-k-aivo-art-k-add-second-sitting-guided`** (creative-arts-k-lessons-fall-2026)

- base prompt: Here is the keep-working folder with three pictures inside. Yesterday you painted a big orange cat. Which picture is yours to keep working on today?
- LOW_VERBAL before: Here is the keep-working folder with three pictures inside. Point to it or say one word.
- LOW_VERBAL after: Here is the keep-working folder with three pictures inside. Yesterday you painted a big orange cat. Which picture is yours to keep working on today? Point to it or say one word.

**`ela-k-ccss-ela-k-l-4-guided`** (ela-k-lessons-fall-2026)

- base prompt: Listen to this part of the story: 'The kitten was drowsy. She yawned, curled up in the sunny spot, and closed her eyes.' What do you think drowsy means?
- LOW_VERBAL before: Listen to this part of the story: 'The kitten was drowsy. Point to it or say one word.
- LOW_VERBAL after: Listen to this part of the story: 'The kitten was drowsy. She yawned, curled up in the sunny spot, and closed her eyes.' What do you think drowsy means? Point to it or say one word.

**`executive-function-k-aivo-executive-function-k-check-off-each-step-independent`** (executive-function-k-lessons-fall-2026)

- base prompt: This strip shows our coat routine: coat on the hook, boots in the box, hat in the basket. You have just hung your coat on the hook. Where does the token go now?
- LOW_VERBAL before: This strip shows our coat routine: coat on the hook, boots in the box, hat in the basket. Point to it or say one word.
- LOW_VERBAL after: This strip shows our coat routine: coat on the hook, boots in the box, hat in the basket. You have just hung your coat on the hook. Where does the token go now? Point to it or say one word.

**`geography-k-aivo-geography-k-build-room-model-guided`** (geography-k-lessons-fall-2026)

- base prompt: Look at our real room. The bookshelf stands right under the window. Where does the tiny bookshelf go in the shoebox?
- LOW_VERBAL before: Look at our real room. Point to it or say one word.
- LOW_VERBAL after: Look at our real room. The bookshelf stands right under the window. Where does the tiny bookshelf go in the shoebox? Point to it or say one word.

**`life-skills-k-aivo-life-k-act-out-routine-guided`** (life-skills-k-lessons-fall-2026)

- base prompt: The napkin and cup are already on the table and you have pretended to eat your cracker. There are crumbs on the table. What happens next in our snack routine?
- LOW_VERBAL before: The napkin and cup are already on the table and you have pretended to eat your cracker. Point to it or say one word.
- LOW_VERBAL after: The napkin and cup are already on the table and you have pretended to eat your cracker. There are crumbs on the table. What happens next in our snack routine? Point to it or say one word.

**`math-k-ccss-math-k-cc-a-1-guided`** (math-k-lessons-fall-2026)

- base prompt: We are counting by ones on the hundred chart and my pointer is on 29. Which number does the pointer land on next?
- LOW_VERBAL before: We are counting by ones on the hundred chart and my pointer is on 29. Point to it or say one word.
- LOW_VERBAL after: We are counting by ones on the hundred chart and my pointer is on 29. Which number does the pointer land on next? Point to it or say one word.

**`music-k-aivo-music-k-compare-two-pitches-guided`** (music-k-lessons-fall-2026)

- base prompt: Listen. I play the low bar, then the high bar: bong... ting! The second note sounded higher, like the bird. Which arrow card shows that?
- LOW_VERBAL before: Listen. Point to it or say one word.
- LOW_VERBAL after: Listen. I play the low bar, then the high bar: bong... ting! The second note sounded higher, like the bird. Which arrow card shows that? Point to it or say one word.

**`pe-health-k-aivo-physical-education-k-belly-breaths-cue-guided`** (pe-health-k-lessons-fall-2026)

- base prompt: Here is the balloon card with three circles. We did one slow breath together and traced the first circle. What do we do next?
- LOW_VERBAL before: Here is the balloon card with three circles. Point to it or say one word.
- LOW_VERBAL after: Here is the balloon card with three circles. We did one slow breath together and traced the first circle. What do we do next? Point to it or say one word.

**`science-k-aivo-science-k-ask-with-question-card-guided`** (science-k-lessons-fall-2026)

- base prompt: The grown-up puts a shiny magnet on the table. You want to know its name. Which card do you tap to ask?
- LOW_VERBAL before: The grown-up puts a shiny magnet on the table. Point to it or say one word.
- LOW_VERBAL after: The grown-up puts a shiny magnet on the table. You want to know its name. Which card do you tap to ask? Point to it or say one word.

**`sel-k-aivo-sel-k-ask-break-with-card-guided`** (sel-k-lessons-fall-2026)

- base prompt: Milo is trying a puzzle with tiny pieces. His shoulders go up and he pushes the puzzle away. He wants a break. What does Milo do first?
- LOW_VERBAL before: Milo is trying a puzzle with tiny pieces. Point to it or say one word.
- LOW_VERBAL after: Milo is trying a puzzle with tiny pieces. His shoulders go up and he pushes the puzzle away. He wants a break. What does Milo do first? Point to it or say one word.

**`social-studies-k-aivo-social-studies-k-celebration-match-guided`** (social-studies-k-lessons-fall-2026)

- base prompt: Here is the photo of the parade with music and big flags waving. Which card shows one thing people do at a parade?
- LOW_VERBAL before: Here is the photo of the parade with music and big flags waving. Point to it or say one word.
- LOW_VERBAL after: Here is the photo of the parade with music and big flags waving. Which card shows one thing people do at a parade? Point to it or say one word.
