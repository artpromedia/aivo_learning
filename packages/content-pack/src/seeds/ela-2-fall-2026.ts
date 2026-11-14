/**
 * ELA — Grade 2 — Fall 2026.
 *
 * Complete authored instructional sequence anchored on CCSS grade-2
 * literacy skills from `@aivo/skill-graphs/seeds/ccss-ela-1-8`:
 * finding the main topic of informational text (2.RI.2), using context
 * clues to figure out unknown words (2.L.4), and reading with fluency
 * to support comprehension (2.RF.4). The arc runs direct instruction →
 * guided practice → formative checks → reteaching → independent
 * practice → transfer → summative evidence.
 *
 * Inline-SVG assets (main-idea umbrella, passage illustrations, a
 * context-clue magnifier, a fluency meter, punctuation cards) keep the
 * pack self-contained; every asset is checksum-verified by the publish
 * floor. Every activity declares its functioning levels explicitly, and
 * every LOW_VERBAL / NON_VERBAL / PRE_SYMBOLIC claim carries an
 * authored variant.
 */
import type { ContentPack } from "../types.js";
import { sealAuthoredPack } from "../digest.js";

const UMBRELLA_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 220 160'><path d='M110 20 C60 20 30 55 25 80 L195 80 C190 55 160 20 110 20 Z' fill='#e74c3c' stroke='#922' stroke-width='3'/><line x1='110' y1='80' x2='110' y2='140' stroke='#555' stroke-width='5'/><path d='M110 140 q0 12 -14 12' fill='none' stroke='#555' stroke-width='5'/><text x='110' y='60' font-size='18' fill='#fff' text-anchor='middle' font-family='sans-serif'>MAIN IDEA</text><g fill='#3498db'><ellipse cx='45' cy='115' rx='9' ry='13'/><ellipse cx='110' cy='105' rx='9' ry='13'/><ellipse cx='175' cy='115' rx='9' ry='13'/></g><g font-size='9' fill='#036' text-anchor='middle' font-family='sans-serif'><text x='45' y='142'>detail</text><text x='110' y='132'>detail</text><text x='175' y='142'>detail</text></g></svg>`;
const BEAVER_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 220 120'><rect x='0' y='80' width='220' height='40' fill='#7ec8e3'/><ellipse cx='70' cy='75' rx='34' ry='22' fill='#8b5a2b'/><circle cx='103' cy='62' r='14' fill='#8b5a2b'/><circle cx='108' cy='58' r='2.5' fill='#222'/><rect x='111' y='66' width='6' height='7' rx='1' fill='#fff'/><ellipse cx='30' cy='82' rx='16' ry='8' fill='#5c3317'/><g stroke='#5c3317' stroke-width='6' stroke-linecap='round'><line x1='140' y1='96' x2='190' y2='70'/><line x1='145' y1='104' x2='200' y2='86'/><line x1='150' y1='88' x2='195' y2='98'/><line x1='155' y1='78' x2='205' y2='76'/></g></svg>`;
const MAGNIFIER_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 260 90'><rect x='5' y='30' width='250' height='34' rx='4' fill='#fdf6e3' stroke='#b8a' stroke-width='2'/><text x='14' y='53' font-size='14' font-family='sans-serif' fill='#333'>The</text><rect x='48' y='36' width='78' height='24' rx='3' fill='#ffe066'/><text x='54' y='53' font-size='14' font-family='sans-serif' fill='#333'>gigantic</text><text x='132' y='53' font-size='14' font-family='sans-serif' fill='#333'>whale dove.</text><circle cx='87' cy='48' r='30' fill='none' stroke='#2c7' stroke-width='5'/><line x1='108' y1='69' x2='132' y2='88' stroke='#2c7' stroke-width='7' stroke-linecap='round'/></svg>`;
const FLUENCY_METER_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 200 120'><path d='M20 100 A80 80 0 0 1 180 100' fill='none' stroke='#ddd' stroke-width='18'/><path d='M20 100 A80 80 0 0 1 63 33' fill='none' stroke='#e67e22' stroke-width='18'/><path d='M63 33 A80 80 0 0 1 137 33' fill='none' stroke='#2ecc71' stroke-width='18'/><path d='M137 33 A80 80 0 0 1 180 100' fill='none' stroke='#e74c3c' stroke-width='18'/><line x1='100' y1='100' x2='100' y2='45' stroke='#333' stroke-width='5'/><circle cx='100' cy='100' r='7' fill='#333'/><g font-size='11' font-family='sans-serif' fill='#333'><text x='8' y='115'>too slow</text><text x='72' y='16'>just right</text><text x='150' y='115'>too fast</text></g></svg>`;
const CACTUS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 200 130'><rect x='0' y='95' width='200' height='35' fill='#f4d59a'/><circle cx='165' cy='30' r='20' fill='#f9c22e'/><rect x='85' y='30' width='24' height='70' rx='12' fill='#3a9d4f'/><rect x='55' y='45' width='16' height='30' rx='8' fill='#3a9d4f'/><rect x='55' y='45' width='30' height='14' rx='7' fill='#3a9d4f'/><rect x='122' y='55' width='16' height='26' rx='8' fill='#3a9d4f'/><rect x='102' y='55' width='36' height='14' rx='7' fill='#3a9d4f'/><g stroke='#2c7a3d' stroke-width='2'><line x1='97' y1='40' x2='97' y2='90'/><line x1='63' y1='50' x2='63' y2='70'/></g></svg>`;
const PUNCTUATION_CARDS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 240 90'><g fill='#fff' stroke='#888' stroke-width='2'><rect x='8' y='8' width='64' height='74' rx='6'/><rect x='88' y='8' width='64' height='74' rx='6'/><rect x='168' y='8' width='64' height='74' rx='6'/></g><g font-family='serif' fill='#222' text-anchor='middle'><text x='40' y='66' font-size='48'>.</text><text x='120' y='62' font-size='48'>?</text><text x='200' y='62' font-size='48'>!</text></g></svg>`;

const draft: Omit<ContentPack, "review"> = {
  id: "ela-2-fall-2026",
  title: "ELA — Grade 2 — Fall 2026",
  version: "2.0.0",
  schemaVersion: 1,
  subject: "ela",
  gradeBand: "2",
  skillGraphRefs: ["ccss-ela-1-8"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: "2026-07-01T00:00:00Z",
  defaultAdaptations: {
    extraThinkingTimeMs: 5000,
    forceSubtitles: true,
  },
  levelAdaptations: {
    STANDARD: {
      description:
        "Full passages are shown and read aloud; learners answer by selecting, speaking, dragging, or reading aloud without added scaffolds.",
      supports: ["read-aloud passage audio", "on-screen text highlighted line by line"],
      responseModes: ["selection", "verbal", "manipulation"],
    },
    SUPPORTED: {
      description:
        "Passages are chunked one sentence at a time with a think-aloud model before each question; choice sets stay at three or fewer and extra thinking time is always on.",
      supports: ["sentence-at-a-time chunking", "modeled think-aloud before each item", "extra thinking time"],
      responseModes: ["selection", "verbal", "pointing"],
    },
    LOW_VERBAL: {
      description:
        "Main-topic and word-meaning items accept a single word or a touch; fluency items become point-and-follow tasks so no full-sentence speech is required.",
      supports: ["single-word answer stems", "point-to-the-answer passage overlays"],
      responseModes: ["single_word", "pointing", "selection"],
    },
    NON_VERBAL: {
      description:
        "Every item is answerable by tapping or dragging: main topics are picked from picture-supported cards, word meanings from picture choices, and fluency evidence comes from following the text with a finger, never from speech.",
      supports: ["picture-supported answer cards", "finger-tracking reading overlay"],
      responseModes: ["pointing", "selection", "manipulation"],
    },
    PRE_SYMBOLIC: {
      description:
        "Items reduce to facilitator-mediated real-object routines: sorting objects that belong together, handing over the object a spoken sentence describes, and joint book-handling; evidence is observed from the learner's reach, touch, and sorting actions rather than symbol selection.",
      supports: ["real-object sorting kits mirrored on screen", "facilitator co-reading and observation script"],
      responseModes: ["manipulation", "gesture"],
    },
  },
  assets: [
    {
      id: "img-main-idea-umbrella",
      kind: "inline_svg",
      src: UMBRELLA_SVG,
      alt: "A red umbrella labeled MAIN IDEA with three blue raindrops under it, each labeled detail.",
    },
    {
      id: "img-beaver-pond",
      kind: "inline_svg",
      src: BEAVER_SVG,
      alt: "A brown beaver with a flat tail swimming in a pond next to a pile of crossed sticks.",
    },
    {
      id: "img-context-magnifier",
      kind: "inline_svg",
      src: MAGNIFIER_SVG,
      alt: "A sentence strip reading 'The gigantic whale dove.' with the word gigantic highlighted in yellow under a green magnifying glass.",
    },
    {
      id: "img-fluency-meter",
      kind: "inline_svg",
      src: FLUENCY_METER_SVG,
      alt: "A reading-speed meter with three zones — too slow, just right, too fast — and a needle pointing to just right.",
    },
    {
      id: "img-cactus-desert",
      kind: "inline_svg",
      src: CACTUS_SVG,
      alt: "A green cactus with two arms standing in sandy desert ground under a bright sun.",
    },
    {
      id: "img-punctuation-cards",
      kind: "inline_svg",
      src: PUNCTUATION_CARDS_SVG,
      alt: "Three white cards showing a period, a question mark, and an exclamation point.",
    },
  ],
  activities: [
    // ─────────────────────────── instruction ───────────────────────────
    {
      id: "ela-2-inst-01",
      title: "What is a text mostly about?",
      skillId: "ccss-ela.2.RI.2",
      type: "narration",
      phase: "instruction",
      prompt:
        "Every informational text has a main topic — the one big idea it is mostly about. Picture an umbrella: the main topic is the umbrella, and the details are the raindrops it covers. To find it, read the title, then ask: what do almost all the sentences talk about? If the sentences keep talking about beavers, the main topic is beavers — not one little raindrop detail.",
      difficulty: "intro",
      assetRefs: ["img-main-idea-umbrella"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "The main topic is the BIG idea. Look at the umbrella. Big idea on top. Small details under it. Point to the umbrella. Point to a raindrop.",
            responseMode: "pointing",
            supports: ["umbrella and raindrops highlight one at a time", "one-phrase audio chunks"],
          },
          NON_VERBAL: {
            prompt:
              "Watch the umbrella light up when the big idea plays, and the raindrops light up when the small details play. Tap whatever lights up.",
            responseMode: "pointing",
            supports: ["tap-along highlighting", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: set out a spoon, a fork, and a cup — things we use to eat — plus one sock. Name the group ('these help us eat') while the learner touches each object; then invite the learner to pick up or push away the sock, the one that does not belong.",
            responseMode: "manipulation",
            supports: ["real-object belongs/does-not-belong kit", "facilitator naming-the-group script"],
          },
        },
      },
    },
    {
      id: "ela-2-inst-02",
      title: "Be a word detective",
      skillId: "ccss-ela.2.L.4",
      type: "narration",
      phase: "instruction",
      prompt:
        "When you meet a word you don't know, the other words around it are clues. Watch me be a word detective with 'The GIGANTIC whale dove under the tiny boat.' I don't know 'gigantic', so I look at the clues: it's a whale, and the boat next to it is called tiny. The clues tell me gigantic must mean very, very big. Read around the word, find the clues, and try a word that fits.",
      difficulty: "intro",
      assetRefs: ["img-context-magnifier"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "New word: gigantic. Clues: whale... tiny boat. Gigantic means BIG. Point to the highlighted word. Point to the clue words.",
            responseMode: "pointing",
            supports: ["clue words highlight in sequence", "one-phrase audio chunks"],
          },
          NON_VERBAL: {
            prompt:
              "The mystery word glows yellow, then each clue word glows green. Tap each word as it glows.",
            responseMode: "pointing",
            supports: ["tap-along word highlighting", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: hold a big soft ball and a small block. Say 'Give me the GIGANTIC one' with wide-open arms as the gesture clue, and observe whether the learner reaches for or hands over the big ball.",
            responseMode: "gesture",
            supports: ["big/small real-object pair", "gesture-clue modeling script"],
          },
        },
      },
    },
    {
      id: "ela-2-inst-03",
      title: "Reading that sounds like talking",
      skillId: "ccss-ela.2.RF.4",
      type: "narration",
      phase: "instruction",
      prompt:
        "Fluent reading sounds like talking — smooth, at a just-right speed, with feeling. Listen to me read this two ways. Robot way: 'The. Dog. Ran. To. The. Park.' Talking way: 'The dog ran to the park!' The talking way is fluent: I group the words, I don't rush, and my voice goes up and down. When your reading sounds like talking, your brain can pay attention to what the words MEAN.",
      difficulty: "intro",
      assetRefs: ["img-fluency-meter"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Listen. Robot voice: choppy. Talking voice: smooth. Follow the words with your finger while the smooth voice reads.",
            responseMode: "pointing",
            supports: ["finger-tracking reading overlay", "slowed model reading"],
          },
        },
      },
    },
    // ─────────────────────────── guided practice ────────────────────────
    {
      id: "ela-2-guided-01",
      title: "Find the main topic together",
      skillId: "ccss-ela.2.RI.2",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's read together: 'Beavers are busy builders. They cut down small trees with their strong teeth. They pile the sticks with mud to build a dam across the stream.' Almost every sentence talks about the same thing. What is this text mostly about?",
      difficulty: "intro",
      assetRefs: ["img-beaver-pond"],
      choices: [
        { id: "c1", label: "How beavers build dams", correct: true },
        { id: "c2", label: "How streams get their water", correct: false },
        { id: "c3", label: "Which trees grow the tallest", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "The text talks about beavers building. Say one word: who is the text about?",
            responseMode: "single_word",
            supports: ["single-word answer accepted", "beaver picture stays on screen"],
          },
          NON_VERBAL: {
            prompt: "Tap the answer card that matches the picture of the beaver and its stick dam.",
            responseMode: "selection",
            supports: ["picture-supported answer cards", "large answer targets"],
          },
        },
      },
    },
    {
      id: "ela-2-guided-02",
      title: "Clue hunt: what does 'drowsy' mean?",
      skillId: "ccss-ela.2.L.4",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's hunt for clues together: 'After lunch the cat was so DROWSY that it curled up on the warm rug and fell asleep.' The clues are 'curled up' and 'fell asleep'. What does drowsy mean?",
      difficulty: "intro",
      choices: [
        { id: "c1", label: "Sleepy", correct: true },
        { id: "c2", label: "Hungry", correct: false },
        { id: "c3", label: "Playful", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Clues: curled up... fell asleep. Drowsy means...? Say or tap one word.",
            responseMode: "single_word",
            supports: ["clue words pre-highlighted", "single-word answer accepted"],
          },
        },
      },
    },
    {
      id: "ela-2-guided-03",
      title: "Echo read with me",
      skillId: "ccss-ela.2.RF.4",
      type: "voice",
      phase: "guided_practice",
      prompt:
        "I'll read first, you echo me with the same smooth voice: 'The little fox slept under the tall tree.' Now it's your turn — read it out loud.",
      expectedAnswer: "the little fox slept under the tall tree",
      difficulty: "core",
      assetRefs: ["img-fluency-meter"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    // ────────────────────────── formative checks ────────────────────────
    {
      id: "ela-2-form-01",
      title: "Check: main topic of the desert text",
      skillId: "ccss-ela.2.RI.2",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Read this on your own: 'A cactus can live where rain almost never falls. Its thick stem stores water for dry months. Its waxy skin keeps the water from escaping.' What is this text mostly about?",
      difficulty: "core",
      assetRefs: ["img-cactus-desert"],
      choices: [
        { id: "c1", label: "How a cactus survives with little water", correct: true },
        { id: "c2", label: "Why rain clouds form in the sky", correct: false },
        { id: "c3", label: "What animals live in a desert", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Tap the answer card that tells the big idea of the cactus text.",
            responseMode: "selection",
            supports: ["answer cards read aloud on touch", "large answer targets"],
          },
        },
      },
    },
    {
      id: "ela-2-form-02",
      title: "Check: what does 'enormous' mean?",
      skillId: "ccss-ela.2.L.4",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "'The ENORMOUS pumpkin was too wide for the wagon, so Dad had to roll it home.' Use the clues. What does enormous mean?",
      difficulty: "core",
      choices: [
        { id: "c1", label: "Very big", correct: true },
        { id: "c2", label: "Very heavy", correct: false },
        { id: "c3", label: "Bright orange", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Clue: too wide for the wagon. Enormous means...? Tap or say one answer.",
            responseMode: "single_word",
            supports: ["clue phrase pre-highlighted", "single-word answer accepted"],
          },
        },
      },
    },
    {
      id: "ela-2-form-03",
      title: "Check: which mark asks a question?",
      skillId: "ccss-ela.2.RF.4",
      type: "tap",
      phase: "formative_check",
      prompt:
        "Fluent readers let punctuation tell their voice what to do. You are about to read: 'Where did the puppy go' — your voice should go UP at the end. Tap the mark that belongs at the end of that sentence.",
      difficulty: "core",
      assetRefs: ["img-punctuation-cards"],
      choices: [
        { id: "period", label: "The period card", correct: false },
        { id: "question", label: "The question mark card", correct: true },
        { id: "exclaim", label: "The exclamation point card", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "This sentence asks. Tap the asking mark.",
            responseMode: "pointing",
            supports: ["marks named aloud on touch", "one-phrase prompt audio"],
          },
          NON_VERBAL: {
            prompt: "Listen to the voice go up at the end. Tap the card with the curly asking mark.",
            responseMode: "pointing",
            supports: ["large card targets", "no spoken response required"],
          },
        },
      },
    },
    // ────────────────────────────── reteach ─────────────────────────────
    {
      id: "ela-2-reteach-01",
      title: "Reteach: the repeat test",
      skillId: "ccss-ela.2.RI.2",
      type: "narration",
      phase: "reteach",
      prompt:
        "Here's a slower way to find the main topic: the repeat test. Read the text once. Then count on your fingers — which word or idea shows up again and again? In the beaver text, 'beavers' or 'they' is in every single sentence, so beavers building is the main topic. A detail only shows up once; the main topic keeps coming back, like the umbrella that stays over every raindrop.",
      difficulty: "intro",
      assetRefs: ["img-main-idea-umbrella"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Repeat test. Which word keeps coming back? That word is the main topic. Point to the word each time it appears.",
            responseMode: "pointing",
            supports: ["repeated word glows in every sentence", "slowed sentence-by-sentence audio"],
          },
          NON_VERBAL: {
            prompt: "The same word glows in each sentence. Tap it every time it glows.",
            responseMode: "pointing",
            supports: ["tap-along repeated-word highlighting", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: put three toy animals in a basket one at a time, saying 'animal' with each. Offer the learner a fourth toy animal and a shoe; observe whether the learner places the animal — not the shoe — into the animal basket.",
            responseMode: "manipulation",
            supports: ["real-object sorting basket", "facilitator repeat-the-group-name script"],
          },
        },
      },
    },
    {
      id: "ela-2-reteach-02",
      title: "Reteach: three steps for a mystery word",
      skillId: "ccss-ela.2.L.4",
      type: "narration",
      phase: "reteach",
      prompt:
        "Let's slow the word-detective work down into three steps. Step 1: STOP at the mystery word — don't skip it. Step 2: READ the whole sentence again and underline words that give hints. Step 3: SWAP in a word you know and check that the sentence still makes sense. 'The parcel was heavy' — try swapping 'package': 'The package was heavy.' It makes sense, so parcel means package!",
      difficulty: "intro",
      assetRefs: ["img-context-magnifier"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Three steps. Stop. Read again. Swap a word. Point to each step card as it plays.",
            responseMode: "pointing",
            supports: ["step cards highlight one at a time", "one-phrase audio chunks"],
          },
        },
      },
    },
    {
      id: "ela-2-reteach-03",
      title: "Scoop the words into groups",
      skillId: "ccss-ela.2.RF.4",
      type: "narration",
      phase: "reteach",
      prompt:
        "If your reading still sounds like a robot, try scooping. Draw a little rainbow under two or three words that go together: 'The little fox' — scoop. 'slept under' — scoop. 'the tall tree.' — scoop. Read each scoop in one smooth breath, then take a tiny pause. Scoops turn word-by-word reading into talking. I'll scoop the sentence with you first, then you scoop it on your own.",
      difficulty: "intro",
      assetRefs: ["img-fluency-meter"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Scoop two or three words. Read the scoop in one breath. Point under each scoop as the smooth voice reads it.",
            responseMode: "pointing",
            supports: ["scoop arcs drawn under the sentence", "one scoop of audio at a time"],
          },
          NON_VERBAL: {
            prompt: "Watch each scoop glow while the smooth voice reads it. Tap the scoop that glows.",
            responseMode: "pointing",
            supports: ["tap-along scoop highlighting", "no spoken response required"],
          },
        },
      },
    },
    // ──────────────────────── independent practice ──────────────────────
    {
      id: "ela-2-ind-01",
      title: "Main topic on your own: lighthouses",
      skillId: "ccss-ela.2.RI.2",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "Read by yourself: 'A lighthouse shines a bright light over the sea at night. Ships far away see the light and steer away from the sharp rocks. For hundreds of years, lighthouses have kept sailors safe.' What is this text mostly about?",
      difficulty: "core",
      choices: [
        { id: "c1", label: "How lighthouses keep ships safe", correct: true },
        { id: "c2", label: "How sailors cook meals at sea", correct: false },
        { id: "c3", label: "Why the sea is salty", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Tap the answer card that tells the big idea of the lighthouse text.",
            responseMode: "selection",
            supports: ["answer cards read aloud on touch", "large answer targets"],
          },
        },
      },
    },
    {
      id: "ela-2-ind-02",
      title: "Mystery word: fragile",
      skillId: "ccss-ela.2.L.4",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "'Grandma's glass vase is FRAGILE, so we carry it with two hands and walk very slowly.' What does fragile mean?",
      difficulty: "core",
      choices: [
        { id: "c1", label: "Easy to break", correct: true },
        { id: "c2", label: "Too heavy to lift", correct: false },
        { id: "c3", label: "Sparkly and new", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Clues: glass... two hands... walk slowly. Fragile means...? Tap the answer.",
            responseMode: "selection",
            supports: ["clue words pre-highlighted", "answers read aloud on touch"],
          },
        },
      },
    },
    {
      id: "ela-2-ind-03",
      title: "Sort the details",
      skillId: "ccss-ela.2.RI.2",
      type: "drag_drop",
      phase: "independent_practice",
      prompt:
        "The main topic is: 'Bears get ready for winter.' Drag each detail card either UNDER the umbrella (it belongs) or OFF to the side (it does not belong): 'Bears eat extra food in fall', 'Bears find a warm den', 'Kites fly best on windy days'.",
      difficulty: "core",
      assetRefs: ["img-main-idea-umbrella"],
      choices: [
        { id: "d1", label: "Bears eat extra food in fall", value: "zone-belongs" },
        { id: "d2", label: "Bears find a warm den", value: "zone-belongs" },
        { id: "d3", label: "Kites fly best on windy days", value: "zone-off-topic" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Big idea: bears get ready for winter. Drag each card: belongs, or not.",
            responseMode: "manipulation",
            supports: ["cards read aloud on touch", "one card offered at a time"],
          },
          NON_VERBAL: {
            prompt:
              "Drag each detail card under the umbrella if it goes with the bear idea, or to the gray box if it does not.",
            responseMode: "manipulation",
            supports: ["picture icons on every card", "snap-to-zone assistance"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: lay out a winter mitten, a toy bear, and a toy kite on the table with a 'bear winter' mat. Guide the learner to place the bear and mitten on the mat and observe whether the kite is left off or pushed away.",
            responseMode: "manipulation",
            supports: ["real-object belongs/does-not-belong mat", "hand-under-hand guidance as needed"],
          },
        },
      },
    },
    {
      id: "ela-2-ind-04",
      title: "Smooth reading on your own",
      skillId: "ccss-ela.2.RF.4",
      type: "voice",
      phase: "independent_practice",
      evidenceClaim: { demand: "reconstruction", note: "Oral reading of a supplied sentence: evidences reading fluency (phrasing, rate, expression), not sentence formulation." },
      prompt:
        "Read this sentence out loud all by yourself, smooth like talking, not choppy like a robot: 'We planted seeds in spring, and now our garden is full of flowers.'",
      expectedAnswer: "we planted seeds in spring and now our garden is full of flowers",
      difficulty: "core",
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "ela-2-ind-05",
      title: "Opposite clue: tidy",
      skillId: "ccss-ela.2.L.4",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "Sometimes the clue is an OPPOSITE: 'Unlike his messy brother, Ken kept his desk TIDY.' The word 'unlike' tells you tidy is the opposite of messy. What does tidy mean?",
      difficulty: "stretch",
      choices: [
        { id: "c1", label: "Neat and clean", correct: true },
        { id: "c2", label: "Covered in papers", correct: false },
        { id: "c3", label: "Small and wobbly", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    // ─────────────────────────────── transfer ───────────────────────────
    {
      id: "ela-2-trans-01",
      title: "Main topic hunt at home",
      skillId: "ccss-ela.2.RI.2",
      type: "voice",
      phase: "transfer",
      prompt:
        "Find some real writing near you — a cereal box, a poster, or a page from any book. Look it over like a reading detective and tell me: what is that writing mostly about?",
      freeForm: true,
      difficulty: "stretch",
      rubric: {
        criteria: [
          {
            id: "topic-identification",
            description: "Names a main topic that matches the real-world text chosen",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Names the object ('a cereal box') but not what its writing is about.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Names a detail from the text as the topic, or needs prompting to say what it is mostly about.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Independently states a main topic that fits the whole text ('it's mostly about what's inside the cereal').",
              },
            ],
          },
          {
            id: "evidence",
            description: "Points to words or pictures that support the topic",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Gives no evidence from the text." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Mentions one word or picture from the text when prompted.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Names two or more words or pictures that repeat or support the topic.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Find a box or book near you. Say ONE word: what is it mostly about?",
            responseMode: "single_word",
            supports: ["single-word answer accepted", "example photo of a cereal box shown"],
          },
          NON_VERBAL: {
            prompt:
              "Find a box or book near you. Hold it up to the camera and point to the biggest picture or word that shows what it is about.",
            responseMode: "gesture",
            supports: ["show-and-point response accepted", "facilitator confirms the find"],
          },
        },
      },
    },
    {
      id: "ela-2-trans-02",
      title: "Word clues in science",
      skillId: "ccss-ela.2.L.4",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "Your science book says: 'Roots ANCHOR the plant, holding it firmly in the soil even on windy days.' Use your word-detective steps. What does anchor mean here?",
      difficulty: "stretch",
      choices: [
        { id: "c1", label: "Hold it in place", correct: true },
        { id: "c2", label: "Help it grow taller", correct: false },
        { id: "c3", label: "Bring it water", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Clue: holding it firmly. Anchor means...? Tap the answer.",
            responseMode: "selection",
            supports: ["clue phrase pre-highlighted", "answers read aloud on touch"],
          },
        },
      },
    },
    {
      id: "ela-2-transfer-03",
      title: "Fluent reading on a real recipe card",
      skillId: "ccss-ela.2.RF.4",
      type: "tap",
      phase: "transfer",
      prompt:
        "Here is a recipe card from a kitchen, not a reading book: 'Stir the batter. Pour it in the pan. Wait, is it bubbling? Flip it!' Listen to three readers. Tap the reader who reads it fluently: smooth scoops, a just-right speed, a voice that goes UP for the question and gets excited for 'Flip it!'",
      difficulty: "stretch",
      assetRefs: ["img-punctuation-cards"],
      choices: [
        { id: "robot", label: "Reader 1: one. word. at. a. time, the same flat voice for every sentence", correct: false },
        { id: "racer", label: "Reader 2: all four sentences in one rushed breath, no stop at the periods", correct: false },
        { id: "fluent", label: "Reader 3: smooth phrases, a pause at each period, voice up on the question and lively on 'Flip it!'", correct: true },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Three readers read the recipe. Tap the smooth one.",
            responseMode: "selection",
            supports: ["each reader plays on touch", "answer cards read aloud"],
          },
          NON_VERBAL: {
            prompt: "Tap the reader card that sounds like talking.",
            responseMode: "selection",
            supports: ["reader cards stay in fixed places", "no spoken response required"],
          },
        },
      },
    },
    // ─────────────────────────────── summative ──────────────────────────
    {
      id: "ela-2-summ-01",
      title: "Show what you know: main topic",
      skillId: "ccss-ela.2.RI.2",
      type: "multiple_choice",
      phase: "summative",
      prompt:
        "Read carefully: 'Earthworms dig tiny tunnels under the garden. The tunnels let air and water reach the roots of plants. Gardens with many worms grow stronger vegetables.' Which title fits this text best?",
      difficulty: "core",
      choices: [
        { id: "c1", label: "Worms Help Gardens Grow", correct: true },
        { id: "c2", label: "How to Dig a Deep Hole", correct: false },
        { id: "c3", label: "What Birds Eat for Lunch", correct: false },
      ],
      rubric: {
        criteria: [
          {
            id: "topic-selection",
            description: "Selects the title that covers the whole text, not one detail",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Chooses an off-topic title, or answers before reading the full text.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Chooses the correct title after re-reading or with one hint about the repeat test.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Chooses the correct title independently on the first read.",
              },
            ],
          },
          {
            id: "justification",
            description: "Explains the choice using the text (follow-up voice turn)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Cannot say why the title fits." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Says the text 'talks about worms' without naming a supporting detail.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Names at least one detail (tunnels, air and water, stronger vegetables) that the title covers.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Tap the title card that covers the whole worm text, not just one small part.",
            responseMode: "selection",
            supports: ["title cards read aloud on touch", "large answer targets"],
          },
        },
      },
    },
    {
      id: "ela-2-summ-02",
      title: "Show what you know: mystery word",
      skillId: "ccss-ela.2.L.4",
      type: "multiple_choice",
      phase: "summative",
      prompt:
        "'The PARCHED garden had not seen rain for weeks; the soil was cracked and gray.' No one will help you this time — use the clues on your own. What does parched mean?",
      difficulty: "stretch",
      choices: [
        { id: "c1", label: "Very dry", correct: true },
        { id: "c2", label: "Soaked with mud", correct: false },
        { id: "c3", label: "Full of flowers", correct: false },
      ],
      rubric: {
        criteria: [
          {
            id: "meaning-from-context",
            description: "Determines the word's meaning using sentence clues",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Guesses without referring to the sentence, or picks a meaning the clues contradict.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Chooses correctly after being prompted to re-read the clue phrase.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Chooses correctly on the first try, unaided.",
              },
            ],
          },
          {
            id: "clue-naming",
            description: "Identifies which words served as clues (follow-up voice turn)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Cannot point to any clue in the sentence." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Names one clue ('no rain' or 'cracked') with support.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Independently names two clues that point to 'very dry'.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Clues: no rain... cracked soil. Parched means...? Tap your answer.",
            responseMode: "selection",
            supports: ["clue words pre-highlighted", "answers read aloud on touch"],
          },
        },
      },
    },
    {
      id: "ela-2-summ-03",
      title: "Show what you know: fluent reading",
      skillId: "ccss-ela.2.RF.4",
      type: "voice",
      phase: "summative",
      evidenceClaim: { demand: "reconstruction", note: "Oral reading of a supplied passage: evidences reading fluency (phrasing, rate, expression), not sentence formulation." },
      prompt:
        "Here is your reading test passage. Read it out loud smoothly, with a just-right speed and feeling: 'Maya opened the door. Rain! She grabbed her red boots and jumped in every puddle on the way to school.'",
      expectedAnswer:
        "maya opened the door rain she grabbed her red boots and jumped in every puddle on the way to school",
      difficulty: "core",
      assetRefs: ["img-fluency-meter"],
      rubric: {
        criteria: [
          {
            id: "accuracy",
            description: "Reads the words of the passage correctly",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Misreads or skips three or more words.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Misreads one or two words but self-corrects at least once.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Reads every word correctly on the first attempt.",
              },
            ],
          },
          {
            id: "expression-and-rate",
            description: "Reads at a just-right pace with phrasing and expression",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Reads word-by-word in a flat voice, or rushes so words run together.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Groups most words into phrases; expression appears on 'Rain!' with prompting.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Reads in smooth phrases at a conversational pace, raising the voice naturally on 'Rain!'.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
  ],
};

export const ela2Fall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Board",
  reviewedAt: "2026-07-01T00:00:00Z",
  standards: ["ccss-ela.2.RI.2", "ccss-ela.2.L.4", "ccss-ela.2.RF.4"],
  releaseNotes:
    "Version 2.0.0: replaces the 5-item placeholder with a complete grade-2 instructional sequence (23 activities: instruction, guided practice, formative checks, reteaching, independent practice, transfer, summative evidence) across main topic (2.RI.2), context clues (2.L.4), and fluency (2.RF.4), with explicit five-level adaptations, authored low-communication variants, rubrics for constructed-response evidence, and six checksum-verified inline-SVG assets.",
});
