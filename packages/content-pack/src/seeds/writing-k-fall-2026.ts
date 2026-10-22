/**
 * Writing — Kindergarten — Fall 2026.
 *
 * Complete authored instructional sequence anchored on the kindergarten
 * Writing skills from `@aivo/skill-graphs/seeds/ccss-writing-k-8`:
 * opinion pieces (K.W.1 — draw, dictate, or write to tell what you like
 * and why) and narratives of a single event (K.W.3 — first, next,
 * last). Kindergarten writing is drawing, labeling, and dictating as
 * much as it is letters on a line, so the arc leans on draw-and-tell,
 * card ordering, and talk-it-out activities: direct instruction →
 * guided practice → formative checks → reteaching → independent
 * practice → transfer → summative evidence.
 *
 * Inline-SVG assets (opinion sentence frame, first/next/last story
 * strips, a labeled dog drawing, snack-choice cards, morning-routine
 * cards, a crayon-and-paper model) keep the pack self-contained; every
 * asset is checksum-verified by the publish floor. Every activity
 * declares its functioning levels explicitly with authored variants for
 * every low-communication claim.
 */
import type { ContentPack } from "../types.js";
import { sealAuthoredPack } from "../digest.js";

const OPINION_FRAME_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 260 110'><rect x='5' y='5' width='250' height='100' rx='10' fill='#fff8e7' stroke='#e0a' stroke-width='3'/><path d='M232 22 c-4 -7 -14 -5 -14 3 c0 6 14 14 14 14 c0 0 14 -8 14 -14 c0 -8 -10 -10 -14 -3 Z' fill='#e0447c'/><g font-family='sans-serif' fill='#333'><text x='20' y='45' font-size='20'>I like</text><line x1='75' y1='48' x2='165' y2='48' stroke='#999' stroke-width='2'/><text x='20' y='85' font-size='20'>because</text><line x1='105' y1='88' x2='240' y2='88' stroke='#999' stroke-width='2'/></g></svg>`;
const PLANT_STRIPS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 130'><g fill='#fff' stroke='#888' stroke-width='2'><rect x='5' y='5' width='90' height='100' rx='6'/><rect x='105' y='5' width='90' height='100' rx='6'/><rect x='205' y='5' width='90' height='100' rx='6'/></g><rect x='10' y='75' width='80' height='25' fill='#8b5a2b'/><ellipse cx='50' cy='82' rx='5' ry='7' fill='#f4d59a'/><rect x='110' y='75' width='80' height='25' fill='#8b5a2b'/><line x1='150' y1='78' x2='150' y2='50' stroke='#3a9d4f' stroke-width='4'/><ellipse cx='143' cy='52' rx='8' ry='4' fill='#3a9d4f'/><ellipse cx='157' cy='45' rx='8' ry='4' fill='#3a9d4f'/><rect x='210' y='75' width='80' height='25' fill='#8b5a2b'/><line x1='250' y1='78' x2='250' y2='38' stroke='#3a9d4f' stroke-width='4'/><g fill='#e0447c'><circle cx='250' cy='28' r='7'/><circle cx='240' cy='34' r='7'/><circle cx='260' cy='34' r='7'/><circle cx='244' cy='43' r='7'/><circle cx='256' cy='43' r='7'/></g><circle cx='250' cy='36' r='5' fill='#f9c22e'/><g font-family='sans-serif' font-size='12' fill='#036' text-anchor='middle'><text x='50' y='122'>First</text><text x='150' y='122'>Next</text><text x='250' y='122'>Last</text></g></svg>`;
const LABELED_DOG_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 260 140'><ellipse cx='120' cy='95' rx='55' ry='30' fill='#c89b5f'/><circle cx='185' cy='70' r='26' fill='#c89b5f'/><polygon points='170,50 178,26 190,48' fill='#8b5a2b'/><circle cx='193' cy='65' r='3' fill='#222'/><circle cx='205' cy='76' r='4' fill='#222'/><path d='M65 90 q-20 -18 -12 -34' fill='none' stroke='#c89b5f' stroke-width='9' stroke-linecap='round'/><g stroke='#c89b5f' stroke-width='8' stroke-linecap='round'><line x1='95' y1='118' x2='95' y2='135'/><line x1='145' y1='118' x2='145' y2='135'/></g><g stroke='#555' stroke-width='1.5'><line x1='178' y1='32' x2='228' y2='18'/><line x1='207' y1='78' x2='240' y2='95'/><line x1='52' y1='58' x2='30' y2='40'/></g><g font-family='sans-serif' font-size='13' fill='#036'><text x='230' y='16'>ear</text><text x='242' y='100'>nose</text><text x='8' y='36'>tail</text></g></svg>`;
const TWO_SNACKS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 220 110'><g fill='#fff' stroke='#888' stroke-width='2'><rect x='5' y='5' width='100' height='100' rx='8'/><rect x='115' y='5' width='100' height='100' rx='8'/></g><circle cx='55' cy='60' r='30' fill='#e23'/><rect x='52' y='22' width='6' height='14' rx='3' fill='#5c3317'/><ellipse cx='68' cy='28' rx='10' ry='5' fill='#3a9d4f'/><circle cx='165' cy='60' r='30' fill='#d9a05b'/><g fill='#5c3317'><circle cx='155' cy='50' r='4'/><circle cx='175' cy='55' r='4'/><circle cx='160' cy='70' r='4'/><circle cx='178' cy='72' r='4'/><circle cx='168' cy='42' r='4'/></g></svg>`;
const MORNING_CARDS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 120'><g fill='#fff' stroke='#888' stroke-width='2'><rect x='5' y='5' width='90' height='110' rx='6'/><rect x='105' y='5' width='90' height='110' rx='6'/><rect x='205' y='5' width='90' height='110' rx='6'/></g><rect x='15' y='60' width='70' height='30' rx='4' fill='#7ec8e3'/><rect x='15' y='50' width='22' height='14' rx='5' fill='#fff' stroke='#999'/><circle cx='70' cy='40' r='12' fill='#f9c22e'/><circle cx='150' cy='70' r='26' fill='#eee' stroke='#999' stroke-width='2'/><ellipse cx='150' cy='70' rx='18' ry='10' fill='#d9a05b'/><rect x='168' y='45' width='4' height='22' rx='2' fill='#999'/><rect x='225' y='40' width='50' height='60' rx='8' fill='#e0447c'/><rect x='235' y='50' width='30' height='22' rx='4' fill='#fff'/><path d='M230 40 q20 -18 40 0' fill='none' stroke='#a03' stroke-width='6'/><g font-family='sans-serif' font-size='11' fill='#036' text-anchor='middle'><text x='50' y='112'>wake up</text><text x='150' y='112'>eat</text><text x='250' y='112'>school</text></g></svg>`;
const CRAYON_PAPER_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 240 140'><rect x='10' y='10' width='150' height='120' fill='#fff' stroke='#aaa' stroke-width='2'/><circle cx='45' cy='40' r='14' fill='#f9c22e'/><g stroke='#f9c22e' stroke-width='3'><line x1='45' y1='18' x2='45' y2='26'/><line x1='23' y1='40' x2='31' y2='40'/><line x1='29' y1='24' x2='35' y2='30'/><line x1='61' y1='24' x2='55' y2='30'/></g><ellipse cx='100' cy='85' rx='28' ry='16' fill='#c89b5f'/><circle cx='130' cy='72' r='12' fill='#c89b5f'/><line x1='100' y1='105' x2='100' y2='112' stroke='#c89b5f' stroke-width='5'/><line x1='115' y1='105' x2='115' y2='112' stroke='#c89b5f' stroke-width='5'/><line x1='100' y1='118' x2='135' y2='118' stroke='#999' stroke-width='1.5'/><text x='100' y='115' font-family='sans-serif' font-size='11' fill='#036'>DOG</text><g transform='rotate(35 200 90)'><rect x='188' y='55' width='16' height='60' rx='3' fill='#e0447c'/><polygon points='188,55 204,55 196,38' fill='#e0447c'/><polygon points='193,44 199,44 196,38' fill='#333' opacity='0.4'/></g></svg>`;

const draft: Omit<ContentPack, "review"> = {
  id: "writing-k-fall-2026",
  title: "Writing K — Fall 2026",
  version: "2.0.0",
  schemaVersion: 1,
  subject: "writing",
  gradeBand: "K",
  skillGraphRefs: ["ccss-writing-k-8"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: "2026-07-01T00:00:00Z",
  defaultAdaptations: {
    extraThinkingTimeMs: 6000,
    forceSubtitles: true,
  },
  levelAdaptations: {
    STANDARD: {
      description:
        "Prompts are spoken and shown with picture support; learners respond by drawing, dictating aloud, dragging cards, or tapping — kindergarten writing accepts drawing and dictation as full responses.",
      supports: ["read-aloud prompt audio", "picture models beside every writing task"],
      responseModes: ["drawing", "verbal", "selection", "manipulation"],
    },
    SUPPORTED: {
      description:
        "Every task opens with a modeled example (a finished drawing or spoken sentence to copy); sentence frames stay on screen, choice sets stay at three or fewer, and extra thinking time is always on.",
      supports: ["modeled example before each task", "always-visible sentence frames", "extra thinking time"],
      responseModes: ["drawing", "verbal", "selection", "pointing"],
    },
    LOW_VERBAL: {
      description:
        "Opinion and story tasks accept a single word dropped into a sentence frame or a pointed choice; dictation tasks become say-one-word or point-to-the-picture tasks.",
      supports: ["single-word sentence-frame slots", "point-to-the-picture answer boards"],
      responseModes: ["single_word", "pointing", "selection"],
    },
    NON_VERBAL: {
      description:
        "All tasks are answerable without speech: opinions are shown by choosing between picture cards, stories by dragging picture cards into first/next/last order, and drawing tasks by placing stickers; no dictation is ever required.",
      supports: ["picture-card choice boards", "drag-to-order story strips", "sticker palette instead of dictation"],
      responseModes: ["selection", "manipulation", "pointing", "drawing"],
    },
    PRE_SYMBOLIC: {
      description:
        "Tasks reduce to facilitator-mediated real-object routines: expressing a preference by reaching for one of two real objects, ordering real photo cards of the learner's own routine, and making crayon marks with hand-under-hand support; evidence is observed from reach, grasp, and placement actions.",
      supports: ["real-object choice trays mirrored on screen", "facilitator observation and co-engagement script"],
      responseModes: ["manipulation", "gesture"],
    },
  },
  assets: [
    {
      id: "img-opinion-frame",
      kind: "inline_svg",
      src: OPINION_FRAME_SVG,
      alt: "A sentence-frame card with a pink heart reading 'I like ___ because ___' with blank lines to fill in.",
    },
    {
      id: "img-plant-story-strips",
      kind: "inline_svg",
      src: PLANT_STRIPS_SVG,
      alt: "Three story cards labeled First, Next, and Last: a seed in the soil, a small green sprout, and a pink flower in bloom.",
    },
    {
      id: "img-labeled-dog",
      kind: "inline_svg",
      src: LABELED_DOG_SVG,
      alt: "A child's drawing of a tan dog with label lines pointing to the ear, the nose, and the tail.",
    },
    {
      id: "img-two-snacks",
      kind: "inline_svg",
      src: TWO_SNACKS_SVG,
      alt: "Two choice cards side by side: a red apple and a chocolate-chip cookie.",
    },
    {
      id: "img-morning-cards",
      kind: "inline_svg",
      src: MORNING_CARDS_SVG,
      alt: "Three story cards: a bed with the sun rising labeled wake up, a cereal bowl with a spoon labeled eat, and a pink backpack labeled school.",
    },
    {
      id: "img-crayon-paper",
      kind: "inline_svg",
      src: CRAYON_PAPER_SVG,
      alt: "A sheet of paper with a child's drawing of a sun and a dog, the label DOG under the dog, and a pink crayon beside the paper.",
    },
  ],
  activities: [
    // ─────────────────────────── instruction ───────────────────────────
    {
      id: "writing-k-inst-01",
      title: "Writers tell what they like",
      skillId: "ccss-writing.K.W.1",
      type: "narration",
      phase: "instruction",
      prompt:
        "Writers share their opinions — what they like and WHY. Watch me: I think about something I love... apples! I say my opinion with our frame: 'I like apples.' Then I add my reason with the glue word BECAUSE: 'I like apples because they are crunchy.' Opinion, then because, then reason. That's a whole opinion — and you can draw it, say it, or write it!",
      difficulty: "intro",
      assetRefs: ["img-opinion-frame"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "An opinion says what YOU like. I like apples. Because... crunchy! Say one thing you like — one word is perfect.",
            responseMode: "single_word",
            supports: ["single-word answer accepted", "frame blanks highlight as they fill"],
          },
          NON_VERBAL: {
            prompt:
              "Watch the frame fill up: I like... apples... because... crunchy. Tap each blank as the words land in it.",
            responseMode: "pointing",
            supports: ["tap-along frame highlighting", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: hold out a real apple and a real cracker, one in each hand, at the learner's eye level. Say 'Which do you like?' and observe which one the learner reaches for or looks at longest; name the choice aloud ('You like the apple!') — that reach IS the learner's opinion.",
            responseMode: "gesture",
            supports: ["two-real-object choice tray", "facilitator names-the-choice script"],
          },
        },
      },
    },
    {
      id: "writing-k-inst-02",
      title: "Stories go in order",
      skillId: "ccss-writing.K.W.3",
      type: "narration",
      phase: "instruction",
      prompt:
        "A story tells about something that happened — in the order it happened! Watch me tell the flower story with our three cards. FIRST, we put a seed in the soil. NEXT, a little sprout popped up. LAST, a pink flower bloomed! First, next, last — if I mix them up, the flower would bloom before we plant the seed. That would be a silly story!",
      difficulty: "intro",
      assetRefs: ["img-plant-story-strips"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "First: seed. Next: sprout. Last: flower. Point to each card as I name it.",
            responseMode: "pointing",
            supports: ["cards highlight one at a time", "one-word audio labels"],
          },
          NON_VERBAL: {
            prompt: "The story cards light up in order: seed, sprout, flower. Tap each card when it lights up.",
            responseMode: "pointing",
            supports: ["tap-along card highlighting", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: act out planting with real objects — a cup of soil, a large seed, and a small watering can. Hand the learner each object in story order, guiding them to put the seed in the soil and tip the watering can; narrate 'first... next... last' as their hands do each step.",
            responseMode: "manipulation",
            supports: ["real planting kit (cup, seed, watering can)", "hand-under-hand step narration"],
          },
        },
      },
    },
    {
      id: "writing-k-inst-03",
      title: "Draw it, label it, tell it",
      skillId: "ccss-writing.K.W.1",
      type: "narration",
      phase: "instruction",
      prompt:
        "Kindergarten writers have three tools: draw, label, tell. Watch me use all three. I DRAW a picture of my dog. I LABEL it — I stretch the word doooog and write the letters D-O-G right next to my drawing. Then I TELL my grown-up my sentence: 'I like my dog because he licks my face.' Drawing plus a label plus your words — that's real writing!",
      difficulty: "intro",
      assetRefs: ["img-labeled-dog"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Three tools: draw... label... tell. Point to the drawing. Point to the label letters.",
            responseMode: "pointing",
            supports: ["drawing and label highlight in turn", "one-phrase audio chunks"],
          },
          NON_VERBAL: {
            prompt: "Watch: the dog drawing glows, then the label D-O-G glows. Tap each part when it glows.",
            responseMode: "pointing",
            supports: ["tap-along highlighting", "no spoken response required"],
          },
        },
      },
    },
    // ─────────────────────────── guided practice ────────────────────────
    {
      id: "writing-k-guided-01",
      title: "Find the opinion sentence",
      skillId: "ccss-writing.K.W.1",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's listen to three sentences about recess. Only ONE tells what the writer THINKS. Which one is the opinion?",
      difficulty: "intro",
      choices: [
        { id: "c1", label: "Swings are the best part of recess.", correct: true },
        { id: "c2", label: "The swings are next to the slide.", correct: false },
        { id: "c3", label: "Recess comes after lunch.", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Which sentence says BEST — a thinking word? Tap it.",
            responseMode: "selection",
            supports: ["sentences read aloud on touch", "thinking-word 'best' underlined"],
          },
        },
      },
    },
    {
      id: "writing-k-guided-02",
      title: "Put the flower story in order",
      skillId: "ccss-writing.K.W.3",
      type: "drag_drop",
      phase: "guided_practice",
      prompt:
        "Let's build the flower story together. Drag each card to its spot: the seed card to FIRST, the sprout card to NEXT, the flower card to LAST.",
      difficulty: "intro",
      assetRefs: ["img-plant-story-strips"],
      choices: [
        { id: "seed", label: "Seed in the soil", value: "slot-first" },
        { id: "sprout", label: "Little green sprout", value: "slot-next" },
        { id: "flower", label: "Pink flower blooming", value: "slot-last" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Drag the cards: seed first, sprout next, flower last.",
            responseMode: "manipulation",
            supports: ["slots speak their name on touch", "one card offered at a time"],
          },
          NON_VERBAL: {
            prompt: "Drag each picture card into the numbered boxes: 1, 2, 3 — the way a plant really grows.",
            responseMode: "manipulation",
            supports: ["numbered slots replace word labels", "snap-to-slot assistance"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: print and cut the three plant cards. Lay a left-to-right strip on the table, hand the learner one card at a time in mixed order, and observe where they place each; guide hand-under-hand toward seed → sprout → flower if needed.",
            responseMode: "manipulation",
            supports: ["physical story-card strip", "hand-under-hand placement guidance"],
          },
        },
      },
    },
    {
      id: "writing-k-guided-03",
      title: "Where does the label go?",
      skillId: "ccss-writing.K.W.1",
      type: "tap",
      phase: "guided_practice",
      prompt:
        "We drew a dog for our opinion piece about pets. Now we add labels. The word TAIL needs a spot. Tap the part of the dog where the TAIL label should point.",
      difficulty: "core",
      assetRefs: ["img-labeled-dog"],
      choices: [
        { id: "ear", label: "The dog's ear", correct: false },
        { id: "tail", label: "The dog's tail", correct: true },
        { id: "nose", label: "The dog's nose", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Tap the dog's tail.",
            responseMode: "pointing",
            supports: ["body parts named aloud on touch", "one-word prompt audio"],
          },
          NON_VERBAL: {
            prompt: "The label says TAIL. Tap the wagging part at the back of the dog.",
            responseMode: "pointing",
            supports: ["large tap targets on each body part", "no spoken response required"],
          },
        },
      },
    },
    // ────────────────────────── formative checks ────────────────────────
    {
      id: "writing-k-form-01",
      title: "Check: what happened first?",
      skillId: "ccss-writing.K.W.3",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Pia is telling her story: 'I made a pancake with Papa.' Think about how making a pancake really goes. What did Pia do FIRST?",
      difficulty: "core",
      choices: [
        { id: "c1", label: "Mixed the batter in a bowl", correct: true },
        { id: "c2", label: "Ate the pancake all up", correct: false },
        { id: "c3", label: "Poured syrup on top", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Pancake story. What comes first? Tap it.",
            responseMode: "selection",
            supports: ["choices read aloud on touch", "picture icon beside each choice"],
          },
        },
      },
    },
    {
      id: "writing-k-form-02",
      title: "Check: find the thinking word",
      skillId: "ccss-writing.K.W.1",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Opinion writers use thinking words that tell how they feel. Listen: 'yummy'... 'dog'... 'ran'. Which one is a thinking word you could use in an opinion?",
      difficulty: "core",
      choices: [
        { id: "c1", label: "yummy", correct: true },
        { id: "c2", label: "dog", correct: false },
        { id: "c3", label: "ran", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Which word tells a feeling about food? Tap it.",
            responseMode: "selection",
            supports: ["words read aloud on touch", "smiley icon beside the prompt"],
          },
        },
      },
    },
    {
      id: "writing-k-form-03",
      title: "Check: what happened last?",
      skillId: "ccss-writing.K.W.3",
      type: "tap",
      phase: "formative_check",
      prompt: "Look at the three plant cards. Tap the card that shows what happened LAST in the story.",
      difficulty: "core",
      assetRefs: ["img-plant-story-strips"],
      choices: [
        { id: "seed", label: "The seed card", correct: false },
        { id: "sprout", label: "The sprout card", correct: false },
        { id: "flower", label: "The flower card", correct: true },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Tap the card that comes at the END: the one with the pink flower all grown up.",
            responseMode: "pointing",
            supports: ["large card targets", "no spoken response required"],
          },
        },
      },
    },
    // ────────────────────────────── reteach ─────────────────────────────
    {
      id: "writing-k-reteach-01",
      title: "Reteach: the YOU test",
      skillId: "ccss-writing.K.W.1",
      type: "narration",
      phase: "reteach",
      prompt:
        "Mixed up opinions and facts? Try the YOU test — slower this time. Ask: does this sentence tell what YOU feel inside? 'Ice cream is cold.' Everyone's hand feels cold ice cream — that's a fact, not an opinion. 'Ice cream is the BEST dessert.' That comes from inside YOU — your friend might pick cookies instead! If it comes from inside you, it's an opinion.",
      difficulty: "intro",
      assetRefs: ["img-two-snacks"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Opinion = from inside YOU. Fact = everyone sees it. Point to your heart for opinion. Point to your eyes for fact.",
            responseMode: "gesture",
            supports: ["heart and eye icons on screen", "one-phrase audio chunks"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: offer the apple card and the cookie card as two real snacks on a tray at the learner's midline. Present the tray twice; observe whether the learner reaches for the same snack both times, and name it: 'You picked the cookie again — the cookie is YOUR favorite.'",
            responseMode: "gesture",
            supports: ["repeated two-object preference tray", "facilitator consistency-observation script"],
          },
        },
      },
    },
    {
      id: "writing-k-reteach-02",
      title: "Reteach: order with your body",
      skillId: "ccss-writing.K.W.3",
      type: "narration",
      phase: "reteach",
      prompt:
        "Let's feel story order with our bodies instead of cards. Stand up! FIRST — touch your head. NEXT — touch your tummy. LAST — touch your toes. Head, tummy, toes... that's first, next, last. Now think of getting dressed: socks FIRST, shoes NEXT. Shoes before socks? Your toes would laugh! When you tell a story, march it out: first, next, last.",
      difficulty: "intro",
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "First: head. Next: tummy. Last: toes. Do the moves with me.",
            responseMode: "gesture",
            supports: ["slowed movement modeling video-free animation", "one-word cue audio"],
          },
          NON_VERBAL: {
            prompt: "Copy the moves in order: touch head, touch tummy, touch toes.",
            responseMode: "gesture",
            supports: ["animated model repeats each move", "no spoken response required"],
          },
        },
      },
    },
    // ──────────────────────── independent practice ──────────────────────
    {
      id: "writing-k-ind-01",
      title: "Draw and label your favorite food",
      skillId: "ccss-writing.K.W.1",
      type: "draw",
      phase: "independent_practice",
      prompt:
        "Your turn to be the writer! Draw your favorite food. Add a label — stretch the word and write the letters you hear. Then tell your grown-up or the tutor: 'I like ___ because ___.'",
      difficulty: "core",
      assetRefs: ["img-crayon-paper"],
      rubric: {
        criteria: [
          {
            id: "drawing-communicates",
            description: "The drawing shows a recognizable favorite food",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Marks on the page do not yet show a recognizable subject.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Drawing is recognizable after the child names it.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Drawing is recognizable as a food without any explanation.",
              },
            ],
          },
          {
            id: "label-attempt",
            description: "Adds a letter, letter-string, or word label to the drawing",
            levels: [
              { score: 1, label: "Emerging", descriptor: "No letters or letter-like marks near the drawing." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Writes at least one letter matching a sound in the word (P for pizza).",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Writes a readable label with beginning and ending sounds (PZA for pizza).",
              },
            ],
          },
          {
            id: "dictated-opinion",
            description: "Dictates an opinion with a because-reason",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Names the food but gives no opinion or reason." },
              {
                score: 2,
                label: "Developing",
                descriptor: "States 'I like ___' but needs prompting to add a because-reason.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "States opinion and reason together ('I like pizza because it is cheesy').",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Build your favorite-food page: pick a food sticker, place it on the paper, then drag the matching word label under it.",
            responseMode: "manipulation",
            supports: ["food sticker palette replaces freehand drawing", "pre-made word labels to drag"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: tape paper to the table and offer two chunky crayons. Invite marks with hand-under-hand support, then hold up two real foods and observe which the learner reaches for; write the child's choice under their marks and read it back to them.",
            responseMode: "drawing",
            supports: ["chunky crayons and taped paper", "facilitator scribes the observed choice"],
          },
        },
      },
    },
    {
      id: "writing-k-ind-02",
      title: "What comes next in the story?",
      skillId: "ccss-writing.K.W.3",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt: "Finish the story so it stays in order: 'First I put on my socks. Next I...' What comes next?",
      difficulty: "core",
      choices: [
        { id: "c1", label: "put on my shoes.", correct: true },
        { id: "c2", label: "took my socks back off.", correct: false },
        { id: "c3", label: "went back to sleep.", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Socks first. Then what? Tap it.",
            responseMode: "selection",
            supports: ["choices read aloud on touch", "sock and shoe icons beside choices"],
          },
        },
      },
    },
    {
      id: "writing-k-ind-03",
      title: "Build the opinion sentence",
      skillId: "ccss-writing.K.W.1",
      type: "drag_drop",
      phase: "independent_practice",
      evidenceClaim: { demand: "reconstruction", note: "The prompt and frame supply 'I like the park.' in order: model-reconstruction practice. It does not evidence independent sentence generation (LANG-SENT generation items elicit that)." },
      prompt:
        "Be a sentence builder! Drag the word cards into the frame in order to make: 'I like the park.' — I, like, the, park.",
      difficulty: "core",
      assetRefs: ["img-opinion-frame"],
      choices: [
        { id: "w1", label: "I", value: "slot-1" },
        { id: "w2", label: "like", value: "slot-2" },
        { id: "w3", label: "the", value: "slot-3" },
        { id: "w4", label: "park", value: "slot-4" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Drag the words in order: I... like... the... park.",
            responseMode: "manipulation",
            supports: ["each word spoken on touch", "one word offered at a time"],
          },
          NON_VERBAL: {
            prompt: "Drag each word card onto its numbered spot: 1, 2, 3, 4.",
            responseMode: "manipulation",
            supports: ["numbered slots with snap assistance", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "writing-k-ind-04",
      title: "Say the glue word",
      skillId: "ccss-writing.K.W.1",
      type: "voice",
      phase: "independent_practice",
      prompt:
        "Listen to this opinion: 'I like dogs BECAUSE they are soft.' One word glues the opinion to the reason. Say the glue word out loud.",
      expectedAnswer: "because",
      difficulty: "core",
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "The glue word starts with buh... Say it: be-cause.",
            responseMode: "single_word",
            supports: ["first-sound cue given", "single-word answer accepted"],
          },
        },
      },
    },
    {
      id: "writing-k-ind-05",
      title: "Which detail belongs in the story?",
      skillId: "ccss-writing.K.W.3",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "Mia is telling one story: 'I lost my tooth at lunch.' She wants to add ONE more detail that belongs in HER story. Which detail belongs?",
      difficulty: "stretch",
      choices: [
        { id: "c1", label: "My tooth wiggled before it fell out.", correct: true },
        { id: "c2", label: "I like pizza best of all.", correct: false },
        { id: "c3", label: "Dogs can bark very loudly.", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    // ─────────────────────────────── transfer ───────────────────────────
    {
      id: "writing-k-trans-01",
      title: "Snack-time opinion",
      skillId: "ccss-writing.K.W.1",
      type: "voice",
      phase: "transfer",
      prompt:
        "At your next snack time — for real! — look at your snack and tell your grown-up your opinion with a reason: 'I like ___ because ___.' Try it right now with the snack you wish you had.",
      freeForm: true,
      difficulty: "stretch",
      assetRefs: ["img-two-snacks"],
      rubric: {
        criteria: [
          {
            id: "opinion-stated",
            description: "States a clear preference about a real food",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Names a food without any like/love/best language." },
              {
                score: 2,
                label: "Developing",
                descriptor: "States a preference ('I like crackers') with adult prompting.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "States a preference spontaneously using opinion language.",
              },
            ],
          },
          {
            id: "reason-given",
            description: "Attaches a because-reason that fits the food",
            levels: [
              { score: 1, label: "Emerging", descriptor: "No reason, or repeats the opinion as the reason." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Gives a reason after being asked 'why?' once.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Gives a fitting reason with 'because' unprompted ('because it's crunchy').",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Snack time. Say the snack you like — one word. Then say why with one more word: yummy? crunchy?",
            responseMode: "single_word",
            supports: ["two-word response accepted as opinion plus reason", "snack picture menu shown"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: at a real snack time, hold up the two snacks on offer. Observe the learner's reach, gaze, or lean toward one; give that snack and narrate the opinion for them: 'You like yogurt — yogurt is your pick today!'",
            responseMode: "gesture",
            supports: ["real snack-choice routine", "facilitator narrates the observed preference"],
          },
        },
      },
    },
    {
      id: "writing-k-trans-02",
      title: "Tell the duck story in order",
      skillId: "ccss-writing.K.W.3",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "You visited the pond and fed the ducks, and now you want to tell your family the story at dinner. Which part do you say FIRST?",
      difficulty: "stretch",
      choices: [
        { id: "c1", label: "We took bread to the pond.", correct: true },
        { id: "c2", label: "The ducks swam away, all full.", correct: false },
        { id: "c3", label: "We walked back home for dinner.", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "The duck story has a beginning. Tap the picture card that starts the story.",
            responseMode: "selection",
            supports: ["picture icon on each choice card", "choices read aloud on touch"],
          },
        },
      },
    },
    // ─────────────────────────────── summative ──────────────────────────
    {
      id: "writing-k-summ-01",
      title: "My opinion page",
      skillId: "ccss-writing.K.W.1",
      type: "draw",
      phase: "summative",
      prompt:
        "Make your very own opinion page about your favorite animal. Draw the animal, write a label with the letters you hear, and tell your whole opinion out loud: 'I like ___ because ___.' This is your show-what-you-know page!",
      difficulty: "core",
      assetRefs: ["img-labeled-dog"],
      rubric: {
        criteria: [
          {
            id: "opinion-with-reason",
            description: "Communicates an opinion about the animal with a supporting reason",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Names or draws an animal with no preference language, even with prompting.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "States 'I like ___' but the reason is missing or restates the opinion.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "States opinion plus a distinct because-reason without prompting.",
              },
            ],
          },
          {
            id: "drawing-and-label",
            description: "Drawing and label work together to show the topic",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Drawing has no letters or letter-like marks attached.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Drawing carries at least one sound-matched letter as a label.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Drawing is recognizable and labeled with beginning and ending sounds.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Build your animal opinion page: choose an animal sticker, place it on the page, drag its word label under it, then drag a heart onto the page to show you like it.",
            responseMode: "manipulation",
            supports: ["animal sticker and label palette", "heart marker replaces spoken opinion"],
          },
        },
      },
    },
    {
      id: "writing-k-summ-02",
      title: "Order the morning story",
      skillId: "ccss-writing.K.W.3",
      type: "drag_drop",
      phase: "summative",
      prompt:
        "Show what you know about story order! Drag the three morning cards into order all by yourself: waking up, eating breakfast, going to school.",
      difficulty: "core",
      assetRefs: ["img-morning-cards"],
      choices: [
        { id: "wake", label: "Waking up in bed", value: "slot-first" },
        { id: "eat", label: "Eating breakfast", value: "slot-next" },
        { id: "school", label: "Going to school", value: "slot-last" },
      ],
      rubric: {
        criteria: [
          {
            id: "sequence-accuracy",
            description: "Places all three event cards in the order they really happen",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Cards placed randomly; order does not match the real routine.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Two cards in correct order; fixes the third after one prompt.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "All three cards placed correctly on the first independent try.",
              },
            ],
          },
          {
            id: "sequence-language",
            description: "Uses first/next/last language while ordering (observed or dictated)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "No order words used while placing cards." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Uses one order word ('first') when prompted to tell the story.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Narrates the whole strip with first, next, and last unprompted.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt: "Drag the morning cards onto spots 1, 2, and 3 the way your morning really goes.",
            responseMode: "manipulation",
            supports: ["numbered slots with snap assistance", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: use three real photo cards of the LEARNER's own morning (their bed, their bowl, their backpack). Hand the cards over in mixed order and observe how the learner lines them up on the table strip; accept consistent left-to-right placement as the response.",
            responseMode: "manipulation",
            supports: ["personalized photo-card set", "left-to-right table strip with raised edge"],
          },
        },
      },
    },
    {
      id: "writing-k-summ-03",
      title: "Tell your own story",
      skillId: "ccss-writing.K.W.3",
      type: "voice",
      phase: "summative",
      prompt:
        "Now tell YOUR story — one real thing you did today. Tell it in order with our story words: what happened first, what happened next, and what happened last.",
      freeForm: true,
      difficulty: "stretch",
      rubric: {
        criteria: [
          {
            id: "single-event-focus",
            description: "Tells about one real event rather than a list of topics",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Names unrelated things ('dogs... lunch... mommy') with no event.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Tells one event but drifts to other topics before finishing.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Stays on one event from beginning to end.",
              },
            ],
          },
          {
            id: "temporal-order",
            description: "Events are told in the order they happened, with order words",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Parts are out of order and no first/next/last words are used.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Parts are in order OR order words are used, but not both.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Parts are in order AND at least two order words (first, next, last) are used.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Your story, three words: first... (one word), next... (one word), last... (one word).",
            responseMode: "single_word",
            supports: ["three single-word turns accepted as the story", "order-word audio cues between turns"],
          },
        },
      },
    },
  ],
};

export const writingKFall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Board",
  reviewedAt: "2026-07-01T00:00:00Z",
  standards: ["ccss-writing.K.W.1", "ccss-writing.K.W.3"],
  releaseNotes:
    "Version 2.0.0: replaces the 5-item placeholder with a complete kindergarten writing sequence (21 activities: instruction, guided practice, formative checks, reteaching, independent practice, transfer, summative evidence) across opinion writing (K.W.1) and single-event narrative (K.W.3), built around draw-label-dictate routines with explicit five-level adaptations, authored low-communication variants, rubrics for drawn and dictated evidence, and six checksum-verified inline-SVG assets.",
});
