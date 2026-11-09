/**
 * ELA, Grade 1 — Fall 2026.
 *
 * Complete authored instructional sequence anchored on CCSS-ELA grade-1
 * skills from `@aivo/skill-graphs/seeds/ccss-ela-1-8`. The arc teaches
 * decoding with digraphs and magic-e patterns (RF.3), retelling a story
 * with key details and its central message (RL.2), and speaking/writing
 * in complete sentences (L.1), threaded through an original anchor story,
 * "Rosa's Kite": direct instruction → guided practice → formative checks
 * → reteaching → independent practice → transfer → summative evidence.
 *
 * Inline-SVG assets keep the pack self-contained; every asset is
 * checksum-verified by the publish floor. Every activity declares its
 * functioning levels explicitly, and every LOW_VERBAL / NON_VERBAL /
 * PRE_SYMBOLIC claim carries an authored variant.
 */
import type { ContentPack } from "../types.js";
import { sealAuthoredPack } from "../digest.js";

const DIGRAPH_CARDS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 220 80'><g fill='#fff' stroke='#583'><rect x='5' y='5' width='60' height='70' rx='8'/><rect x='80' y='5' width='60' height='70' rx='8'/><rect x='155' y='5' width='60' height='70' rx='8'/></g><g font-size='30' font-family='sans-serif' fill='#264' text-anchor='middle'><text x='35' y='50'>sh</text><text x='110' y='50'>ch</text><text x='185' y='50'>th</text></g></svg>`;
const MAGIC_E_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 250 70'><text x='20' y='45' font-size='28' font-family='sans-serif' fill='#333'>cap</text><path d='M85 38h38' stroke='#333' stroke-width='3'/><polygon points='123,32 135,38 123,44' fill='#333'/><text x='150' y='45' font-size='28' font-family='sans-serif' fill='#333'>cap</text><text x='202' y='45' font-size='28' font-family='sans-serif' fill='#c22'>e</text><ellipse cx='209' cy='37' rx='14' ry='19' fill='none' stroke='#c22' stroke-width='2' stroke-dasharray='4 3'/></svg>`;
const KITE_TREE_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 160 125'><rect x='70' y='82' width='16' height='38' fill='#875' stroke='#432'/><circle cx='78' cy='55' r='33' fill='#5a4' stroke='#253'/><circle cx='52' cy='68' r='18' fill='#6b5' stroke='#253'/><circle cx='106' cy='66' r='18' fill='#6b5' stroke='#253'/><polygon points='78,18 95,37 78,56 61,37' fill='#e55' stroke='#822'/><line x1='78' y1='18' x2='78' y2='56' stroke='#822'/><line x1='61' y1='37' x2='95' y2='37' stroke='#822'/><path d='M78 56q-7 10 0 18t0 16' stroke='#822' stroke-width='2' fill='none'/></svg>`;
const WORD_SHIP_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 200 95'><polygon points='20,58 92,58 80,78 32,78' fill='#47a' stroke='#124'/><line x1='56' y1='58' x2='56' y2='22' stroke='#543' stroke-width='3'/><polygon points='56,22 56,52 82,52' fill='#e93' stroke='#960'/><path d='M10 84q10 -6 20 0t20 0t20 0t20 0t20 0t20 0t20 0t20 0' stroke='#28c' stroke-width='3' fill='none'/><text x='150' y='45' font-size='26' font-family='sans-serif' fill='#333' text-anchor='middle'>ship</text></svg>`;
const SENTENCE_STRIP_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 260 70'><rect x='5' y='15' width='250' height='44' rx='6' fill='#ffd' stroke='#a94'/><text x='22' y='45' font-size='24' font-family='sans-serif' fill='#333'>The cat naps.</text><ellipse cx='32' cy='37' rx='13' ry='17' fill='none' stroke='#2a2' stroke-width='2'/><circle cx='166' cy='42' r='9' fill='none' stroke='#e63' stroke-width='2'/></svg>`;
const STORY_MAP_3_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 105'><g fill='#fff' stroke='#456'><rect x='5' y='10' width='80' height='85' rx='6'/><rect x='110' y='10' width='80' height='85' rx='6'/><rect x='215' y='10' width='80' height='85' rx='6'/></g><g font-size='14' fill='#456'><text x='11' y='26'>1</text><text x='116' y='26'>2</text><text x='221' y='26'>3</text></g><path d='M88 52h18M193 52h18' stroke='#456' stroke-width='3'/><polygon points='106,46 112,52 106,58' fill='#456'/><polygon points='211,46 217,52 211,58' fill='#456'/><polygon points='45,32 57,45 45,58 33,45' fill='#e55' stroke='#822'/><path d='M45 58q-5 8 0 14' stroke='#822' fill='none'/><circle cx='150' cy='58' r='20' fill='#5a4' stroke='#253'/><polygon points='150,38 161,50 150,62 139,50' fill='#e55' stroke='#822'/><circle cx='240' cy='48' r='7' fill='#fb8'/><line x1='240' y1='55' x2='240' y2='74' stroke='#456' stroke-width='3'/><circle cx='268' cy='48' r='7' fill='#fb8'/><line x1='268' y1='55' x2='268' y2='74' stroke='#456' stroke-width='3'/><polygon points='254,26 263,36 254,46 245,36' fill='#e55' stroke='#822'/></svg>`;

const draft: Omit<ContentPack, "review"> = {
  id: "ela-1-fall-2026",
  title: "ELA — Grade 1 — Fall 2026",
  version: "2.0.0",
  schemaVersion: 1,
  subject: "ela",
  gradeBand: "1",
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
        "Full spoken and written prompts with digraph cards, word-building visuals, and story scenes beside every item; learners respond by speaking, selecting, dragging, or drawing without additional scaffolds.",
      supports: ["read-aloud prompt audio", "decodable text with picture support"],
      responseModes: ["selection", "verbal", "manipulation", "drawing"],
    },
    SUPPORTED: {
      description:
        "The anchor story replays one event at a time with its picture; each phonics item is preceded by a modeled sound-out, choice sets stay at three or fewer, and extra thinking time is always on.",
      supports: [
        "story replay one event at a time",
        "modeled sound-out before each phonics item",
        "reduced choice sets",
      ],
      responseModes: ["selection", "verbal", "pointing"],
    },
    LOW_VERBAL: {
      description:
        "Decoding items accept a single read-aloud word or a tap on a word card; retell items are broken into one-word questions; sentence work is shown by tapping the complete sentence instead of producing one aloud.",
      supports: ["single-word reading responses", "one-word retell question chains"],
      responseModes: ["single_word", "pointing", "selection"],
    },
    NON_VERBAL: {
      description:
        "All items are answerable by tapping, pointing, or dragging: digraphs by tapping letter teams, story order by dragging event cards onto the story map, sentences by tapping the complete one — never by speech.",
      supports: ["drag-to-sequence story map board", "tap-the-letter-team word overlays"],
      responseModes: ["pointing", "selection", "manipulation"],
    },
    PRE_SYMBOLIC: {
      description:
        "Items reduce to shared-story and card routines with a facilitator: patting story pictures during joint reading, handing over or placing photo cards on a matching story map, and pressing textured cards into numbered frames; evidence is observed from the learner's reaching, placing, and joint-attention behaviors.",
      supports: [
        "printed story-card and textured-frame kits mirrored on screen",
        "facilitator co-engagement script with observable-response checklist",
      ],
      responseModes: ["manipulation", "gesture"],
    },
  },
  assets: [
    {
      id: "img-digraph-cards",
      kind: "inline_svg",
      src: DIGRAPH_CARDS_SVG,
      alt: "Three letter-team cards in a row showing the digraphs sh, ch, and th.",
    },
    {
      id: "img-magic-e",
      kind: "inline_svg",
      src: MAGIC_E_SVG,
      alt: "The word 'cap', an arrow, and the word 'cape' with its final red e circled by a dashed ring.",
    },
    {
      id: "img-kite-tree",
      kind: "inline_svg",
      src: KITE_TREE_SVG,
      alt: "A red diamond kite with a wiggly tail caught in the leafy top of a tall tree.",
    },
    {
      id: "img-word-ship",
      kind: "inline_svg",
      src: WORD_SHIP_SVG,
      alt: "A blue ship with an orange sail floating on wavy water, next to the printed word 'ship'.",
    },
    {
      id: "img-sentence-strip",
      kind: "inline_svg",
      src: SENTENCE_STRIP_SVG,
      alt: "A sentence strip reading 'The cat naps.' with a green ring around the capital T and an orange ring around the ending period.",
    },
    {
      id: "img-story-map-3",
      kind: "inline_svg",
      src: STORY_MAP_3_SVG,
      alt: "A three-box story map numbered 1, 2, 3 with arrows between the boxes: a kite flying, the kite caught in a tree, and two children standing with the kite.",
    },
  ],
  activities: [
    // ─────────────────────────── instruction ───────────────────────────
    {
      id: "ela-1-inst-01",
      title: "Letter teams: the digraphs",
      skillId: "ccss-ela.1.RF.3",
      type: "narration",
      phase: "instruction",
      prompt:
        "Some letters are such close teammates that together they make ONE new sound — we call them digraphs. S and h team up to say /sh/, like in 'ship'. C and h say /ch/, like in 'chin'. T and h say /th/, like in 'thumb'. When you spot one of these two-letter teams in a word, read it as a single sound, never as two.",
      difficulty: "intro",
      assetRefs: ["img-digraph-cards"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Two letters, one sound. sh: /sh/. ch: /ch/. th: /th/. Point to each card as its sound plays.",
            responseMode: "pointing",
            supports: ["one card highlights at a time", "single-sound echo invited, not required"],
          },
          NON_VERBAL: {
            prompt: "Each letter-team card lights up while its sound plays. Tap the card that lights up.",
            responseMode: "pointing",
            supports: ["tap-along highlighting", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: give the learner three textured letter-team cards. Guide their fingers to trace each team while its sound plays from the screen, then pause and offer the cards for the learner to pick up or pat.",
            responseMode: "manipulation",
            supports: ["textured letter-team cards", "trace-and-pat joint routine"],
          },
        },
      },
    },
    {
      id: "ela-1-inst-02",
      title: "Retelling with beginning, middle, end",
      skillId: "ccss-ela.1.RL.2",
      type: "narration",
      phase: "instruction",
      prompt:
        "Good readers can retell a story in three moves: beginning, middle, end. Listen to 'Rosa's Kite'. First, Rosa flew her new kite at the park. Then, a gust of wind yanked it into a tall tree. Last, her friend Sam shook the branch until the kite floated down, and they took turns flying it. Three moves — and the story's message is that friends help each other.",
      difficulty: "intro",
      assetRefs: ["img-story-map-3"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Three parts. First: kite flies. Then: kite stuck. Last: friends get it down. Point to each box.",
            responseMode: "pointing",
            supports: ["one story box highlights at a time", "single-word retell invited, not required"],
          },
          NON_VERBAL: {
            prompt: "Each story box lights up while its part plays. Tap box 1, box 2, and box 3 in turn.",
            responseMode: "pointing",
            supports: ["tap-along highlighting", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: read the kite story aloud with three printed story pictures. Help the learner pat each picture as its part is read, then offer the pictures one at a time for the learner to hold.",
            responseMode: "manipulation",
            supports: ["printed story-picture kit", "pat-the-picture joint reading routine"],
          },
        },
      },
    },
    // ─────────────────────────── guided practice ────────────────────────
    {
      id: "ela-1-guided-01",
      title: "Find the /sh/ team in 'ship'",
      skillId: "ccss-ela.1.RF.3",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Read this word with me: /sh/... /i/... /p/ — ship! Now look closely at the letters. Which letter team makes the /sh/ sound at the start of 'ship'?",
      difficulty: "intro",
      assetRefs: ["img-word-ship"],
      choices: [
        { id: "sh", label: "sh", correct: true },
        { id: "s", label: "s by itself", correct: false },
        { id: "ip", label: "ip", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Ship. Tap the letters that say /sh/.",
            responseMode: "pointing",
            supports: ["letters enlarge on touch", "one-phrase prompt audio"],
          },
        },
      },
    },
    {
      id: "ela-1-guided-02",
      title: "Retell together: the middle",
      skillId: "ccss-ela.1.RL.2",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's retell 'Rosa's Kite' together. We know the beginning: Rosa flew her new kite at the park. What happened in the MIDDLE of the story?",
      difficulty: "core",
      assetRefs: ["img-kite-tree"],
      choices: [
        { id: "tree", label: "The wind pulled the kite into a tall tree", correct: true },
        { id: "park", label: "Rosa flew her new kite at the park — that is the beginning", correct: false },
        { id: "turns", label: "Rosa and Sam took turns flying the kite — that is the end", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Middle of the story: what happened to the kite? Tap the picture.",
            responseMode: "pointing",
            supports: ["picture cards beside each choice", "story replays on request"],
          },
        },
      },
    },
    {
      id: "ela-1-guided-03",
      title: "Spot the complete sentence",
      skillId: "ccss-ela.1.L.1",
      type: "tap",
      phase: "guided_practice",
      prompt:
        "A complete sentence tells a whole idea — it names WHO and tells WHAT they do, starts with a capital letter, and ends with a mark. Tap the complete sentence.",
      difficulty: "core",
      assetRefs: ["img-sentence-strip"],
      choices: [
        { id: "full", label: "The dog digs.", correct: true },
        { id: "who", label: "the dog", correct: false },
        { id: "what", label: "digs fast", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Tap the card that has a capital letter at the start AND a period at the end.",
            responseMode: "selection",
            supports: ["capital and period glow on the model strip", "large answer cards"],
          },
        },
      },
    },
    // ────────────────────────── formative checks ────────────────────────
    {
      id: "ela-1-form-01",
      title: "Check: magic e changes 'kit'",
      skillId: "ccss-ela.1.RF.3",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Magic e time! When e joins the end of a word, the vowel says its own name. What word does 'kit' become when we add a magic e?",
      difficulty: "core",
      assetRefs: ["img-magic-e"],
      choices: [
        { id: "kite", label: "kite", correct: true },
        { id: "kitten", label: "kitten — a baby cat, not a magic-e word", correct: false },
        { id: "kits", label: "kits — that adds s, not e", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "ela-1-form-02",
      title: "Check: who helped Rosa?",
      skillId: "ccss-ela.1.RL.2",
      type: "multiple_choice",
      phase: "formative_check",
      prompt: "Check your memory of 'Rosa's Kite': who helped Rosa get her kite out of the tree?",
      difficulty: "core",
      choices: [
        { id: "sam", label: "Her friend Sam", correct: true },
        { id: "teacher", label: "Her teacher", correct: false },
        { id: "wind", label: "The wind — no, the wind is what put it there!", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Who helped Rosa? Say the name.",
            responseMode: "single_word",
            supports: ["single-word answer accepted", "story replays on request"],
          },
        },
      },
    },
    {
      id: "ela-1-form-03",
      title: "Check: read 'chest' aloud",
      skillId: "ccss-ela.1.RF.3",
      type: "voice",
      phase: "formative_check",
      prompt: "Use your digraph power. Read this word out loud: chest.",
      expectedAnswer: "chest",
      difficulty: "core",
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Read one word: chest.",
            responseMode: "single_word",
            supports: ["single-word reading accepted", "letter team highlighted before reading"],
          },
        },
      },
    },
    // ────────────────────────────── reteach ─────────────────────────────
    {
      id: "ela-1-reteach-01",
      title: "Reteach: magic e in slow motion",
      skillId: "ccss-ela.1.RF.3",
      type: "narration",
      phase: "reteach",
      prompt:
        "Let's slow the magic e way down and watch it work in pairs. Read the short word, then the magic word. Cap... cape — now the a says its name, A. Kit... kite — the i says I. Hop... hope — the o says O. The e at the end stays silent; its whole job is waking up the vowel. Stretch each pair with me.",
      difficulty: "intro",
      assetRefs: ["img-magic-e"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Cap... cape. Kit... kite. The e wakes the vowel. Point to the e each time it appears.",
            responseMode: "pointing",
            supports: ["extra-slow word pairs", "the magic e pulses red"],
          },
          NON_VERBAL: {
            prompt: "Watch each word pair change. Tap the silent e when it hops onto the word.",
            responseMode: "pointing",
            supports: ["animated e hop", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: use letter tiles for c-a-p and a special sparkly e tile. Guide the learner's hand to snap the e tile onto the end of the word each time the screen chimes, then celebrate the change together.",
            responseMode: "manipulation",
            supports: ["letter-tile kit with sparkly e", "snap-the-tile joint routine"],
          },
        },
      },
    },
    {
      id: "ela-1-reteach-02",
      title: "Reteach: stepping-stone retell",
      skillId: "ccss-ela.1.RL.2",
      type: "narration",
      phase: "reteach",
      prompt:
        "If retelling feels jumbled, use the three-box story map like stepping stones. Put one finger on box 1 and say ONLY what happened first. Hop to box 2: say only what happened next. Finish on box 3: what happened last. One box, one sentence — and you have retold the whole story.",
      difficulty: "intro",
      assetRefs: ["img-story-map-3"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Finger on box 1: first. Box 2: next. Box 3: last. One word for each box is enough.",
            responseMode: "single_word",
            supports: ["one box glows at a time", "single-word retell accepted"],
          },
          NON_VERBAL: {
            prompt: "Press each box in order — 1, then 2, then 3 — while its story part plays.",
            responseMode: "pointing",
            supports: ["boxes glow in sequence", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: lay three raised stepping-stone mats on the table in a row. Guide the learner to press each mat left to right while you say that part of the kite story, fading your guidance on the second pass.",
            responseMode: "manipulation",
            supports: ["raised stepping-stone mats", "fading-prompt observation checklist"],
          },
        },
      },
    },
    // ──────────────────────── independent practice ──────────────────────
    {
      id: "ela-1-ind-01",
      title: "Hear the /th/ sound",
      skillId: "ccss-ela.1.RF.3",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt: "Listen for the tongue-between-your-teeth sound. Which of these words has the /th/ sound?",
      difficulty: "core",
      choices: [
        { id: "thumb", label: "thumb", correct: true },
        { id: "tub", label: "tub — that starts with /t/ alone", correct: false },
        { id: "shop", label: "shop — that team says /sh/", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Which word has /th/? Say it or tap it.",
            responseMode: "single_word",
            supports: ["each choice plays audio on touch", "single-word answer accepted"],
          },
        },
      },
    },
    {
      id: "ela-1-ind-02",
      title: "Which vowel sound is in 'cape'?",
      skillId: "ccss-ela.1.RF.3",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt: "Read the word 'cape' in your head. Which vowel sound do you hear in the middle?",
      difficulty: "stretch",
      choices: [
        { id: "longa", label: "Long a — the a says its name because of the magic e", correct: true },
        { id: "shorta", label: "Short a, like in 'cap'", correct: false },
        { id: "longe", label: "Long e, like in 'me'", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "ela-1-ind-03",
      title: "Order the story on the map",
      skillId: "ccss-ela.1.RL.2",
      type: "drag_drop",
      phase: "independent_practice",
      prompt:
        "Put 'Rosa's Kite' back in order all by yourself. Drag each event card into the story map: one to FIRST, one to NEXT, one to LAST.",
      difficulty: "core",
      assetRefs: ["img-story-map-3"],
      choices: [
        { id: "ev-park", label: "Rosa flew her new kite at the park", value: "zone-first" },
        { id: "ev-tree", label: "The wind pulled the kite into a tall tree", value: "zone-next" },
        { id: "ev-down", label: "Sam shook the branch and the kite floated down", value: "zone-last" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt: "Drag each picture card into the box it matches: kite flying, kite in the tree, kite back down.",
            responseMode: "manipulation",
            supports: ["picture cards replace text cards", "snap-to-box assistance"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: use three printed photo cards from the story and lay the story map on the table. Invite the learner to place each card on its matching picture, hand-under-hand if needed; accept placing or handing each card as the response.",
            responseMode: "manipulation",
            supports: ["printed story-card kit", "match-to-picture placement protocol"],
          },
        },
      },
    },
    {
      id: "ela-1-ind-04",
      title: "Pick the complete sentence",
      skillId: "ccss-ela.1.L.1",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt: "Which group of words is a complete sentence — a whole idea with a who and a what?",
      difficulty: "core",
      choices: [
        { id: "full", label: "We play tag at recess.", correct: true },
        { id: "where", label: "at recess — that only tells where", correct: false },
        { id: "nowho", label: "play tag fast — there is no who", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "ela-1-ind-05",
      title: "Say your own complete sentence",
      skillId: "ccss-ela.1.L.1",
      type: "voice",
      phase: "independent_practice",
      prompt:
        "Say a complete sentence about your favorite food. Name who, use a telling word, and finish your whole idea — like 'I like crunchy apples because they are sweet.'",
      freeForm: true,
      difficulty: "stretch",
      rubric: {
        criteria: [
          {
            id: "completeness",
            description: "Produces a sentence with a subject and a predicate",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Offers a single word or phrase ('pizza', 'the cheese one').",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Produces a subject and verb after a sentence-starter prompt.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Independently produces a complete subject-verb sentence.",
              },
            ],
          },
          {
            id: "elaboration",
            description: "Extends the sentence with a detail or reason",
            levels: [
              { score: 1, label: "Emerging", descriptor: "No detail beyond naming the food." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Adds a detail or reason when asked 'why?'",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Spontaneously includes a describing word or a because-reason.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Finish my sentence with one or two words: 'I like ...'",
            responseMode: "single_word",
            supports: ["sentence-starter frame", "one-word completion accepted"],
          },
        },
      },
    },
    // ─────────────────────────────── transfer ───────────────────────────
    {
      id: "ela-1-trans-01",
      title: "Digraphs on the shop sign",
      skillId: "ccss-ela.1.RF.3",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "Digraphs live on signs all over town! A shop window says SHOE SHOP. What sound do both words on the sign begin with?",
      difficulty: "stretch",
      choices: [
        { id: "sh", label: "/sh/ — the two letters make one sound", correct: true },
        { id: "s", label: "/s/ — that would be the first letter alone", correct: false },
        { id: "h", label: "/h/ — that would be the second letter alone", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "SHOE SHOP. Say the first sound of both words.",
            responseMode: "single_word",
            supports: ["single-sound answer accepted", "the sh letters glow on the sign"],
          },
        },
      },
    },
    {
      id: "ela-1-trans-02",
      title: "Retell something real",
      skillId: "ccss-ela.1.RL.2",
      type: "voice",
      phase: "transfer",
      prompt:
        "Think about something real that happened to you yesterday at home or at school. Retell it like a story with a first, a then, and a last — and finish by telling what you learned from it.",
      freeForm: true,
      difficulty: "stretch",
      rubric: {
        criteria: [
          {
            id: "sequence-structure",
            description: "Organizes the retell into ordered first / then / last events",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Shares one event or a jumble with no order words.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Gives ordered events when prompted with 'what happened next?'",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Independently retells three ordered events using order words.",
              },
            ],
          },
          {
            id: "takeaway",
            description: "States a lesson or takeaway from the experience",
            levels: [
              { score: 1, label: "Emerging", descriptor: "No takeaway offered even when asked." },
              {
                score: 2,
                label: "Developing",
                descriptor: "States a takeaway with prompting ('what did you learn?').",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Ends the retell with an unprompted lesson connected to the events.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Yesterday: say one word for first, one for next, one for last.",
            responseMode: "single_word",
            supports: ["one question asked at a time", "picture schedule as a memory aid"],
          },
        },
      },
    },
    // ─────────────────────────────── summative ──────────────────────────
    {
      id: "ela-1-summ-01",
      title: "Blend the sounds: /ch/ /a/ /t/",
      skillId: "ccss-ela.1.RF.3",
      type: "multiple_choice",
      phase: "summative",
      prompt: "Blend these sounds in your head: /ch/ ... /a/ ... /t/. Which word do the sounds make?",
      difficulty: "core",
      choices: [
        { id: "chat", label: "chat", correct: true },
        { id: "cat", label: "cat — that misses the /ch/ team at the start", correct: false },
        { id: "chap", label: "chap — right start, wrong last sound", correct: false },
      ],
      rubric: {
        criteria: [
          {
            id: "digraph-recognition",
            description: "Treats the letter team ch as one sound while blending",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Blends /c/ alone and lands on 'cat'.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Keeps /ch/ together after replaying the sounds once.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Keeps /ch/ together on the first blend.",
              },
            ],
          },
          {
            id: "blending-accuracy",
            description: "Blends all three sounds into the exact word",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Produces a word sharing fewer than two sounds with 'chat'.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Gets the first two sounds right but slips on the ending ('chap').",
              },
              { score: 3, label: "Secure", descriptor: "Selects 'chat', matching all three sounds." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "/ch/ /a/ /t/. Say the word or tap it.",
            responseMode: "single_word",
            supports: ["sounds replay slowly on request", "single-word answer accepted"],
          },
          NON_VERBAL: {
            prompt: "Listen to the three sounds, then tap the word card they make.",
            responseMode: "selection",
            supports: ["sounds replay on request", "large word-card targets"],
          },
        },
      },
    },
    {
      id: "ela-1-summ-02",
      title: "The message of Rosa's story",
      skillId: "ccss-ela.1.RL.2",
      type: "multiple_choice",
      phase: "summative",
      prompt: "Last question about 'Rosa's Kite': what is the story's central message — the big idea it teaches?",
      difficulty: "stretch",
      assetRefs: ["img-kite-tree"],
      choices: [
        { id: "msg", label: "Friends help each other solve problems", correct: true },
        {
          id: "detail",
          label: "Kites can get stuck in tall trees — true, but that is a detail",
          correct: false,
        },
        { id: "event", label: "Rosa went to the park — that is just one event", correct: false },
      ],
      rubric: {
        criteria: [
          {
            id: "message-vs-detail",
            description: "Distinguishes the central message from details and events",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Picks a single event or detail as the message.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Picks the message after sorting choices into 'big idea' and 'small part'.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Picks the friendship message unaided on the first try.",
              },
            ],
          },
          {
            id: "evidence",
            description: "Backs the message with story evidence (follow-up voice turn)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "No evidence, or retells an unrelated part." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Mentions Sam's help when prompted for proof.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Cites Sam shaking the branch and the shared turns as proof, unprompted.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Big idea of the kite story: tap it.",
            responseMode: "pointing",
            supports: ["choices read aloud one at a time", "picture support beside each choice"],
          },
        },
      },
    },
    {
      id: "ela-1-summ-03",
      title: "Draw your own story map",
      skillId: "ccss-ela.1.RL.2",
      type: "draw",
      phase: "summative",
      prompt:
        "Make your very own three-box story map of 'Rosa's Kite'. Draw the beginning in box 1, the middle in box 2, and the end in box 3. Add a word or a letter label to each box if you can.",
      difficulty: "stretch",
      rubric: {
        criteria: [
          {
            id: "sequence-accuracy",
            description: "Drawn events appear in the order the story tells them",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Boxes show unrelated pictures or a single repeated scene.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Two boxes are in story order; one event is missing or misplaced.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "All three boxes show flying, stuck, and rescued in correct order.",
              },
            ],
          },
          {
            id: "key-details",
            description: "Drawings include the story's key details (kite, tree, the helper)",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "No recognizable kite, tree, or characters appear.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "The kite appears throughout, but the tree or the helper is missing.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Kite, tree, and both children are recognizable across the boxes.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt: "Drag the three story stickers into the boxes in the order the story happened.",
            responseMode: "manipulation",
            supports: ["story-sticker palette replaces freehand drawing", "snap-to-box assistance"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: hand the learner three textured story cards one at a time in story order, guiding them to press each card into its numbered frame; note which frames the learner reaches for without guidance.",
            responseMode: "manipulation",
            supports: ["textured story cards with numbered frames", "photographed work sample for the portfolio"],
          },
        },
      },
    },
  ],
};

export const ela1Fall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Board",
  reviewedAt: "2026-07-01T00:00:00Z",
  standards: ["ccss-ela.1.RF.3", "ccss-ela.1.RL.2", "ccss-ela.1.L.1"],
  releaseNotes:
    "Version 2.0.0: replaces the 5-item placeholder with a complete grade-1 ELA instructional sequence (instruction, guided practice, formative checks, reteaching, independent practice, transfer, summative evidence) built around the original anchor story 'Rosa's Kite' — covering digraph and magic-e decoding, retelling with key details and central message, and producing complete sentences — with explicit five-level adaptations, authored low-communication variants, rubrics for constructed-response evidence, and checksum-verified inline-SVG digraph cards, word-picture pairs, sentence strips, and story maps.",
});
