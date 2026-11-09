/**
 * Creative Arts, Kindergarten — Fall 2026.
 *
 * Complete authored instructional sequence anchored on
 * `ncas-creative-arts-k2`, centered on THE ARTIST'S PATH — the creative
 * process itself: imagine an idea, make a first draft, look again and
 * revise, share the work, and respond to feelings in art. (The sibling
 * pack `creative-arts-k2-fall-2026` carries the second-semester
 * elements-of-art strand: lines, shapes, and color families.)
 * Sequence: direct instruction → guided practice → independent practice
 * with formative checks → reteaching → transfer → summative evidence.
 *
 * Inline-SVG assets keep the pack self-contained; every asset is
 * checksum-verified by the publish floor. Every activity declares its
 * functioning levels explicitly, and every LOW_VERBAL / NON_VERBAL /
 * PRE_SYMBOLIC claim carries an authored variant.
 */
import type { ContentPack } from "../types.js";
import { sealAuthoredPack } from "../digest.js";

const IDEA_CLOUD_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 160 110'><path d='M40 80 q-25 0 -25 -20 q0 -16 15 -18 q2 -18 22 -18 q14 0 18 10 q6 -6 16 -4 q14 3 14 16 q14 2 14 16 q0 18 -22 18 z' fill='#eef4fb' stroke='#5b7fb5' stroke-width='3'/><circle cx='34' cy='92' r='6' fill='#eef4fb' stroke='#5b7fb5' stroke-width='2'/><circle cx='22' cy='103' r='4' fill='#eef4fb' stroke='#5b7fb5' stroke-width='2'/><polygon points='60,38 63,48 73,48 65,54 68,64 60,58 52,64 55,54 47,48 57,48' fill='#f4c430'/><path d='M95 42 a6 6 0 0 1 12 0 q0 6 -6 11 q-6 -5 -6 -11 z' fill='#e35b7f'/><path d='M120 55 q6 -8 12 0 q-2 6 -6 6 q-4 0 -6 -6 z' fill='#4aa3c0'/><circle cx='126' cy='52' r='1.5' fill='#123'/></svg>`;
const ARTIST_STEPS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 90'><g><rect x='5' y='5' width='66' height='60' rx='8' fill='#fdf6e3' stroke='#c9a227' stroke-width='2'/><circle cx='38' cy='28' r='10' fill='#f4c430' stroke='#c9a227' stroke-width='2'/><rect x='34' y='38' width='8' height='6' fill='#c9a227'/><text x='38' y='60' font-size='10' text-anchor='middle' fill='#7a6210'>THINK</text></g><g><rect x='81' y='5' width='66' height='60' rx='8' fill='#f0f7ef' stroke='#4a8a4a' stroke-width='2'/><rect x='95' y='20' width='38' height='26' fill='#fff' stroke='#4a8a4a' stroke-width='2'/><line x1='99' y1='40' x2='115' y2='26' stroke='#d43' stroke-width='3' stroke-linecap='round'/><text x='114' y='60' font-size='10' text-anchor='middle' fill='#2c5a2c'>MAKE</text></g><g><rect x='157' y='5' width='66' height='60' rx='8' fill='#eef2fb' stroke='#4a62a8' stroke-width='2'/><circle cx='186' cy='30' r='9' fill='none' stroke='#4a62a8' stroke-width='3'/><line x1='192' y1='37' x2='200' y2='45' stroke='#4a62a8' stroke-width='3' stroke-linecap='round'/><text x='190' y='60' font-size='9' text-anchor='middle' fill='#2c3a6b'>LOOK AGAIN</text></g><g><rect x='233' y='5' width='62' height='60' rx='8' fill='#fbeef2' stroke='#b0326b' stroke-width='2'/><rect x='245' y='18' width='26' height='20' fill='#fff' stroke='#b0326b' stroke-width='2'/><circle cx='253' cy='46' r='4' fill='#b0326b'/><circle cx='265' cy='46' r='4' fill='#b0326b'/><text x='264' y='60' font-size='10' text-anchor='middle' fill='#6b1c40'>SHARE</text></g></svg>`;
const CAT_MISSING_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 150 110'><ellipse cx='90' cy='75' rx='42' ry='24' fill='#e8c07a' stroke='#8a6220' stroke-width='2'/><circle cx='42' cy='48' r='22' fill='#e8c07a' stroke='#8a6220' stroke-width='2'/><polygon points='28,32 24,12 42,26' fill='#e8c07a' stroke='#8a6220' stroke-width='2'/><polygon points='56,32 60,12 42,26' fill='#e8c07a' stroke='#8a6220' stroke-width='2'/><circle cx='35' cy='45' r='3' fill='#123'/><circle cx='50' cy='45' r='3' fill='#123'/><path d='M39 56 q4 4 8 0' stroke='#8a6220' fill='none' stroke-width='2'/><path d='M128 68 q16 -6 12 -22' stroke='#8a6220' fill='none' stroke-width='5' stroke-linecap='round'/></svg>`;
const COLOR_MIX_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 180 80'><circle cx='55' cy='40' r='30' fill='#2b6fd4' fill-opacity='0.85'/><circle cx='125' cy='40' r='30' fill='#f4d015' fill-opacity='0.85'/><ellipse cx='90' cy='40' rx='16' ry='24' fill='#3a9a3a'/><text x='55' y='78' font-size='10' text-anchor='middle' fill='#333'>blue</text><text x='125' y='78' font-size='10' text-anchor='middle' fill='#333'>yellow</text></svg>`;
const TWO_MOODS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 240 110'><g><rect x='5' y='5' width='110' height='100' fill='#fdf9e3' stroke='#c9a227' stroke-width='2'/><circle cx='40' cy='35' r='14' fill='#f4c430'/><g stroke='#f4c430' stroke-width='3' stroke-linecap='round'><line x1='40' y1='12' x2='40' y2='18'/><line x1='40' y1='52' x2='40' y2='58'/><line x1='17' y1='35' x2='23' y2='35'/><line x1='57' y1='35' x2='63' y2='35'/></g><circle cx='75' cy='85' r='7' fill='#e35b7f'/><circle cx='92' cy='85' r='7' fill='#e88a2e'/><rect x='73' y='90' width='4' height='12' fill='#3a7a3a'/><rect x='90' y='90' width='4' height='12' fill='#3a7a3a'/></g><g><rect x='125' y='5' width='110' height='100' fill='#e9edf2' stroke='#5b6b7a' stroke-width='2'/><path d='M150 40 q0 -14 15 -14 q4 -10 16 -8 q10 2 11 10 q12 0 12 12 q0 10 -13 10 l-30 0 q-11 0 -11 -10 z' fill='#93a3b3'/><g stroke='#5b7fb5' stroke-width='3' stroke-linecap='round'><line x1='160' y1='60' x2='156' y2='72'/><line x1='176' y1='60' x2='172' y2='72'/><line x1='192' y1='60' x2='188' y2='72'/><line x1='168' y1='80' x2='164' y2='92'/><line x1='184' y1='80' x2='180' y2='92'/></g></g></svg>`;
const SHARE_EASEL_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 200 130'><polygon points='60,115 95,20 130,115' fill='none' stroke='#8a6220' stroke-width='4'/><line x1='95' y1='55' x2='95' y2='115' stroke='#8a6220' stroke-width='4'/><rect x='55' y='38' width='80' height='58' fill='#fff' stroke='#8a6220' stroke-width='3'/><circle cx='80' cy='58' r='9' fill='#f4c430'/><path d='M62 88 q12 -14 24 0 q12 -14 24 0' stroke='#3a9a3a' fill='none' stroke-width='3'/><circle cx='160' cy='70' r='9' fill='#e8b48a'/><rect x='155' y='79' width='10' height='22' rx='4' fill='#b0326b'/><circle cx='30' cy='72' r='9' fill='#c9986a'/><rect x='25' y='81' width='10' height='20' rx='4' fill='#2b6fd4'/></svg>`;

const draft: Omit<ContentPack, "review"> = {
  id: "creative-arts-k-fall-2026",
  title: "Creative Arts K — Fall 2026",
  version: "2.0.0",
  schemaVersion: 1,
  subject: "creative_arts",
  gradeBand: "K",
  skillGraphRefs: ["ncas-creative-arts-k2"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: "2026-07-01T00:00:00Z",
  defaultAdaptations: {
    extraThinkingTimeMs: 8000,
    forceSubtitles: true,
  },
  levelAdaptations: {
    STANDARD: {
      description:
        "Full spoken prompts with picture models of each artist step; learners respond by drawing on the canvas, selecting, dragging, or telling about their work aloud.",
      supports: ["read-aloud prompt audio", "artist-steps picture chart beside every activity"],
      responseModes: ["drawing", "selection", "verbal", "manipulation"],
    },
    SUPPORTED: {
      description:
        "One artist step is taught at a time with a modeled example before each making task; choice sets stay at three or fewer, drawing tasks show a faint starter shape, and extra thinking time is always on.",
      supports: ["modeled example before each item", "faint starter shapes on the canvas", "extra thinking time"],
      responseModes: ["drawing", "selection", "pointing"],
    },
    LOW_VERBAL: {
      description:
        "Telling-about-art items accept a single word or a point at the part being named; prompts are re-authored to ask for one word, one touch, or one added mark instead of sentences.",
      supports: ["single-word sharing stems", "touch-the-part naming overlay"],
      responseModes: ["single_word", "pointing", "drawing"],
    },
    NON_VERBAL: {
      description:
        "All items are answerable by tapping, dragging shape stickers, or drawing; sharing evidence comes from holding work up to the camera or placing it on the class art wall, never from speech.",
      supports: ["shape-sticker palette for every drawing task", "show-your-work camera frame"],
      responseModes: ["drawing", "manipulation", "pointing", "gesture"],
    },
    PRE_SYMBOLIC: {
      description:
        "Items reduce to facilitator-mediated real-material making: chunky crayons, foam shapes, and felt boards the learner grasps, places, or hands over; idea, revision, and sharing evidence is observed from the learner's reach, mark-making, and joint attention rather than symbol selection.",
      supports: ["chunky crayon and foam-shape kit mirrored on screen", "facilitator co-engagement script with wait time"],
      responseModes: ["manipulation", "gesture"],
    },
  },
  assets: [
    {
      id: "img-idea-cloud",
      kind: "inline_svg",
      src: IDEA_CLOUD_SVG,
      alt: "A thought cloud holding three little ideas: a gold star, a pink heart, and a small blue fish.",
    },
    {
      id: "img-artist-steps",
      kind: "inline_svg",
      src: ARTIST_STEPS_SVG,
      alt: "A four-step artist chart: THINK with a lightbulb, MAKE with a crayon on paper, LOOK AGAIN with a magnifying glass, and SHARE with a framed picture and two friends.",
    },
    {
      id: "img-cat-missing",
      kind: "inline_svg",
      src: CAT_MISSING_SVG,
      alt: "A drawing of a tan cat with pointy ears, eyes, a smile, and a curly tail — but no whiskers on its face.",
    },
    {
      id: "img-color-mix",
      kind: "inline_svg",
      src: COLOR_MIX_SVG,
      alt: "A blue paint circle and a yellow paint circle overlapping, with green appearing where they mix in the middle.",
    },
    {
      id: "img-two-moods",
      kind: "inline_svg",
      src: TWO_MOODS_SVG,
      alt: "Two small pictures side by side: a bright sunny scene with flowers, and a gray scene with a rain cloud and falling raindrops.",
    },
    {
      id: "img-share-easel",
      kind: "inline_svg",
      src: SHARE_EASEL_SVG,
      alt: "A painting of a sun and green hills standing on an easel, with two friends beside it looking at the work.",
    },
  ],
  activities: [
    // ─────────────────────────── instruction ───────────────────────────
    {
      id: "art-k-inst-01",
      title: "Ideas live in your head first",
      skillId: "ncas.arts.k2.create.imagine",
      type: "narration",
      phase: "instruction",
      prompt:
        "Every artwork starts INSIDE the artist's head. Close your eyes and look at your thinking cloud: maybe a star, a heart, a little fish swims by. Artists catch an idea by asking: What do I love? What did I see today? What story do I know? Catch one idea and hold it — that idea is the seed of your art.",
      difficulty: "intro",
      assetRefs: ["img-idea-cloud"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Ideas hide in your head. Star? Heart? Fish? Point to one idea in the cloud, then say its name — one word.",
            responseMode: "single_word",
            supports: ["one idea picture highlighted at a time", "single-word naming accepted"],
          },
          NON_VERBAL: {
            prompt:
              "The star, heart, and fish light up one at a time in the thinking cloud. Tap the idea you like best.",
            responseMode: "pointing",
            supports: ["tap-along highlighting", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: offer two favorite real objects — a toy fish and a soft star. Name each one slowly, then hold both out and observe which the learner reaches for; that reach is today's art idea.",
            responseMode: "gesture",
            supports: ["two familiar real objects", "reach-and-choice observation protocol"],
          },
        },
      },
    },
    {
      id: "art-k-inst-02",
      title: "A first try is called a draft",
      skillId: "ncas.arts.k2.create.draft",
      type: "narration",
      phase: "instruction",
      prompt:
        "When artists make their idea for the first time, that first try is called a DRAFT. A draft does not have to be perfect — wobbly lines are welcome! Here is the artist trick: draw the BIG shapes first, like the body and the head, and save tiny things like eyelashes for last. Look at the chart: think, make, look again, share.",
      difficulty: "intro",
      assetRefs: ["img-artist-steps"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "First try: draft. Big shapes first. Tiny things last. Point to MAKE on the chart.",
            responseMode: "pointing",
            supports: ["chart steps spoken one at a time", "point-to-the-step response"],
          },
          NON_VERBAL: {
            prompt:
              "Watch the chart light up: think, make, look again, share. Tap each step as it lights up.",
            responseMode: "pointing",
            supports: ["tap-along step highlighting", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "art-k-inst-03",
      title: "Look again like an art detective",
      skillId: "ncas.arts.k2.create.revise",
      type: "narration",
      phase: "instruction",
      prompt:
        "After the draft comes the artist's secret power: LOOK AGAIN. Be an art detective — hold your picture out, squint, and ask: What is missing? What could I add? Look at this cat drawing: ears, eyes, a smile, a tail... but no whiskers! Adding whiskers is called REVISING — making your work better without starting over.",
      difficulty: "intro",
      assetRefs: ["img-cat-missing"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Detective time. Look at the cat. Something is missing. Point to the cat's face and say the missing thing.",
            responseMode: "single_word",
            supports: ["zoom-in on the cat's face", "single-word answer accepted"],
          },
          NON_VERBAL: {
            prompt: "Look at the cat. Tap the spot on its face where something is missing.",
            responseMode: "pointing",
            supports: ["tap-the-spot response", "gentle highlight after the tap confirms the find"],
          },
        },
      },
    },
    // ─────────────────────────── guided practice ────────────────────────
    {
      id: "art-k-guided-01",
      title: "Catch an idea together",
      skillId: "ncas.arts.k2.create.imagine",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "It is drawing time, but your page is empty and your head feels empty too. Let's use the artist questions together. What is the best first step?",
      difficulty: "intro",
      assetRefs: ["img-idea-cloud"],
      choices: [
        { id: "picture", label: "Close your eyes and picture something you love", correct: true },
        { id: "copy", label: "Copy your neighbor's paper line by line", correct: false },
        { id: "quit", label: "Say 'I can't draw' and put your head down", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "art-k-guided-02",
      title: "Big shapes first",
      skillId: "ncas.arts.k2.create.draft",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "We are drafting a flower together. Remember the artist trick about what to draw first. Which plan follows it?",
      difficulty: "core",
      assetRefs: ["img-artist-steps"],
      choices: [
        { id: "big-first", label: "Big petal shapes first, tiny dots and lines last", correct: true },
        { id: "tiny-first", label: "Tiny details first, squeeze the big shapes in after", correct: false },
        { id: "erase-all", label: "Perfect lines only — erase every wobble right away", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "art-k-guided-03",
      title: "Help the cat drawing",
      skillId: "ncas.arts.k2.create.revise",
      type: "tap",
      phase: "guided_practice",
      prompt:
        "Detective eyes on! This cat's draft is almost done. Tap the thing the cat still needs on its face.",
      difficulty: "core",
      assetRefs: ["img-cat-missing"],
      choices: [
        { id: "whiskers", label: "Whiskers", correct: true },
        { id: "wheels", label: "Wheels", correct: false },
        { id: "wings", label: "Wings", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "The cat needs one more thing. Tap it.",
            responseMode: "pointing",
            supports: ["choices spoken on touch", "one-word prompt audio"],
          },
          NON_VERBAL: {
            prompt: "Tap the picture card of the thing this cat is missing.",
            responseMode: "pointing",
            supports: ["picture cards for each choice", "large tap targets"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: put a felt cat face on the board with pipe-cleaner whiskers, a toy wheel, and a feather beside it. Ask what the cat needs and observe which piece the learner picks up or places on the cat.",
            responseMode: "manipulation",
            supports: ["felt cat board with real add-on pieces", "place-the-piece observation protocol"],
          },
        },
      },
    },
    {
      id: "art-k-guided-04",
      title: "Which picture feels happy?",
      skillId: "ncas.arts.k2.respond.connect",
      type: "tap",
      phase: "guided_practice",
      prompt:
        "Art can give us feelings. Look at both little pictures — sunshine and flowers on one side, a gray rain cloud on the other. Tap the picture that feels HAPPY and warm.",
      difficulty: "intro",
      assetRefs: ["img-two-moods"],
      choices: [
        { id: "sunny", label: "The sunny flower picture", correct: true },
        { id: "rainy", label: "The gray rain picture", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Which picture feels happy? Tap it.",
            responseMode: "pointing",
            supports: ["one-word prompt audio", "smile icon shown beside the word happy"],
          },
          NON_VERBAL: {
            prompt: "Tap the picture that goes with the smiling face.",
            responseMode: "pointing",
            supports: ["smiling-face symbol as the question cue", "whole picture is one tap target"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: hold up a warm sunshine card and a gray rain card. Smile big, say happy, and offer both cards; observe which one the learner reaches for or touches.",
            responseMode: "gesture",
            supports: ["sunshine and rain real cards", "reach-and-choice observation protocol"],
          },
        },
      },
    },
    // ────────────────────────── formative checks ────────────────────────
    {
      id: "art-k-form-01",
      title: "Check: Mia's ocean idea",
      skillId: "ncas.arts.k2.create.imagine",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Mia loves the ocean more than anything. She asks the artist question: What do I love? Which drawing idea fits Mia best?",
      difficulty: "core",
      choices: [
        { id: "fish-waves", label: "Fish and waves, the things she loves", correct: true },
        { id: "parking", label: "A parking lot, because oceans are too hard to draw", correct: false },
        { id: "wait", label: "Nothing — she should wait to be told what to draw", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Mia loves the ocean. Tap the idea card that matches what Mia loves.",
            responseMode: "selection",
            supports: ["picture idea cards replace text choices", "ocean photo shown as Mia's love"],
          },
        },
      },
    },
    {
      id: "art-k-form-02",
      title: "Check: the dog nobody can see",
      skillId: "ncas.arts.k2.create.revise",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "You show your drawing and a friend says kindly: 'I can't tell it's a dog yet.' What does an art detective do next?",
      difficulty: "core",
      choices: [
        { id: "add", label: "Look again and add ears and a waggy tail", correct: true },
        { id: "rip", label: "Rip the paper and never draw dogs again", correct: false },
        { id: "hide", label: "Hide the drawing so no one can see it", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "art-k-form-03",
      title: "Check: your sharing words",
      skillId: "ncas.arts.k2.present.share",
      type: "voice",
      phase: "formative_check",
      prompt:
        "Artists share with proud voices. Practice your sharing sentence out loud: say 'I made a picture of...' and finish it with your own idea.",
      expectedAnswer: "i made|i made a picture",
      difficulty: "core",
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Hold up your picture. Say one word: what is it?",
            responseMode: "single_word",
            supports: ["single-word share accepted", "sentence stem spoken by the tutor first"],
          },
        },
      },
    },
    // ────────────────────────────── reteach ─────────────────────────────
    {
      id: "art-k-reteach-01",
      title: "Reteach: the three idea questions",
      skillId: "ncas.arts.k2.create.imagine",
      type: "narration",
      phase: "reteach",
      prompt:
        "Still hunting for an idea? Let's go slower, one question at a time. Question one: What do I LOVE? Wait... let a picture pop up. Question two: What did I SEE today? Wait... maybe a bird, a truck, a puddle. Question three: What STORY do I know? Wait... Pick whichever picture popped up brightest — that one is your idea.",
      difficulty: "intro",
      assetRefs: ["img-idea-cloud"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "One question. What do you love? Say one word — that word is your idea.",
            responseMode: "single_word",
            supports: ["one question at a time with long wait time", "single-word idea accepted"],
          },
          NON_VERBAL: {
            prompt:
              "Three picture cards appear: animals, places, people. Tap the card your idea lives in.",
            responseMode: "selection",
            supports: ["picture category cards", "long wait time before choices repeat"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: slowly offer three real objects one at a time — a toy animal, a leaf, a family photo. Name each and watch the learner's gaze and reach; the object they hold longest becomes today's art idea.",
            responseMode: "manipulation",
            supports: ["three familiar real objects", "gaze-and-hold observation protocol"],
          },
        },
      },
    },
    {
      id: "art-k-reteach-02",
      title: "Reteach: stop, look, add one",
      skillId: "ncas.arts.k2.create.revise",
      type: "narration",
      phase: "reteach",
      prompt:
        "Revising felt tricky? Here is a tiny chant to make it easy: STOP — put your crayon down. LOOK — hold the paper far away, then close. ADD ONE — choose just one thing to add, like the cat's whiskers. Not ten things. Not a new paper. Just one. Stop, look, add one — say it with me!",
      difficulty: "intro",
      assetRefs: ["img-cat-missing"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Say the little chant with me, one word at a time: stop... look... add.",
            responseMode: "single_word",
            supports: ["chant broken into single words", "echo one word at a time"],
          },
          NON_VERBAL: {
            prompt:
              "Follow the chant with your hands: tap STOP, tap the magnifying glass for LOOK, then drag one whisker onto the cat for ADD ONE.",
            responseMode: "manipulation",
            supports: ["gesture icons for each chant step", "drag-one-whisker interaction"],
          },
        },
      },
    },
    // ──────────────────────── independent practice ──────────────────────
    {
      id: "art-k-ind-01",
      title: "Draft an animal you love",
      skillId: "ncas.arts.k2.create.draft",
      type: "draw",
      phase: "independent_practice",
      prompt:
        "Your turn, artist! Draw a draft of an animal you love. Big shapes first — the body, then the head. Then add details: eyes, spots, whiskers, or a tail. Wobbly lines are welcome.",
      difficulty: "core",
      assetRefs: ["img-artist-steps"],
      rubric: {
        criteria: [
          {
            id: "big-shapes",
            description: "Builds the animal from big shapes before details",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Makes marks without a body or head shape that can be pointed to.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Draws one big shape (body or head) and names it when asked.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Draws a body and head first, then places details on them.",
              },
            ],
          },
          {
            id: "details-added",
            description: "Adds at least two identifying details",
            levels: [
              { score: 1, label: "Emerging", descriptor: "No details beyond the base shapes." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Adds one detail (eye, tail, ear) that the child can name.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Adds two or more details that help others recognize the animal.",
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
              "Build your animal with shape stickers: drag a big body shape, then a head, then detail stickers like eyes and tails.",
            responseMode: "manipulation",
            supports: ["shape-sticker palette replaces freehand drawing", "snap-to-canvas assistance"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: offer chunky crayons and two foam animal shapes on the tray. Invite the learner to grasp, stack, or make marks; photograph whatever they make as the draft work sample.",
            responseMode: "manipulation",
            supports: ["chunky crayons and foam shapes", "photographed work sample for the portfolio"],
          },
        },
      },
    },
    {
      id: "art-k-ind-02",
      title: "The green grass problem",
      skillId: "ncas.arts.k2.create.draft",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "You are drafting a park picture and want green grass, but your paint tray only has blue and yellow. Look at the mixing picture. What can you do?",
      difficulty: "core",
      assetRefs: ["img-color-mix"],
      choices: [
        { id: "mix", label: "Mix blue and yellow together to make green", correct: true },
        { id: "skip", label: "Skip the grass — green can only come from a green tube", correct: false },
        { id: "purple", label: "Mix blue and yellow to make purple", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "art-k-ind-03",
      title: "The floating door",
      skillId: "ncas.arts.k2.create.revise",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "You look again at your house draft like a detective and spot it: the door is floating up in the sky! What is the revising move?",
      difficulty: "core",
      choices: [
        { id: "move", label: "Move the door down onto the house", correct: true },
        { id: "new-paper", label: "Throw the paper away and start a brand-new one", correct: false },
        { id: "more-doors", label: "Add three more doors floating in the sky", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "art-k-ind-04",
      title: "Which picture feels quiet?",
      skillId: "ncas.arts.k2.respond.connect",
      type: "tap",
      phase: "independent_practice",
      prompt:
        "Look at both little pictures again, all by yourself this time. Tap the picture that feels QUIET, like a drippy stay-inside day.",
      difficulty: "core",
      assetRefs: ["img-two-moods"],
      choices: [
        { id: "rainy", label: "The gray rain picture", correct: true },
        { id: "sunny", label: "The sunny flower picture", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Which picture feels quiet? Tap it.",
            responseMode: "pointing",
            supports: ["one-word prompt audio", "hush icon shown beside the word quiet"],
          },
          NON_VERBAL: {
            prompt: "Tap the picture that goes with the finger-over-lips hush symbol.",
            responseMode: "pointing",
            supports: ["hush symbol as the question cue", "whole picture is one tap target"],
          },
        },
      },
    },
    {
      id: "art-k-ind-05",
      title: "Tell about your animal",
      skillId: "ncas.arts.k2.present.share",
      type: "voice",
      phase: "independent_practice",
      prompt:
        "Share time! Tell me about the animal you drafted: what animal is it, and which part do you like best?",
      freeForm: true,
      difficulty: "core",
      rubric: {
        criteria: [
          {
            id: "names-work",
            description: "Names the subject of their own work",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Does not name the animal, even with a prompt." },
              { score: 2, label: "Developing", descriptor: "Names the animal after a prompt or with a gesture." },
              { score: 3, label: "Secure", descriptor: "Names the animal right away, unprompted." },
            ],
          },
          {
            id: "tells-detail",
            description: "Points out a favorite part with a reason or feeling",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Cannot point to or name a favorite part." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Points to a favorite part but gives no reason.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Names a favorite part AND says why they like it.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Point to your favorite part of your drawing. Say one word about it.",
            responseMode: "single_word",
            supports: ["point-plus-one-word share accepted", "tutor models the share first"],
          },
        },
      },
    },
    // ─────────────────────────────── transfer ───────────────────────────
    {
      id: "art-k-trans-01",
      title: "Artist thinking at the block corner",
      skillId: "ncas.arts.k2.create.imagine",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "It is choice time and you head to the block corner to build a tower. Artists would use their imagine step here too! What can you do first?",
      difficulty: "stretch",
      choices: [
        { id: "picture-tower", label: "Close your eyes and picture your tower first", correct: true },
        { id: "grab", label: "Grab every block before your friends get any", correct: false },
        { id: "dump", label: "Dump the bin out and walk away", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "art-k-trans-02",
      title: "The wobbly block bridge",
      skillId: "ncas.arts.k2.create.revise",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "Your block bridge keeps falling down — crash! Revising works outside of drawing too. What is the artist way to fix your bridge?",
      difficulty: "stretch",
      choices: [
        { id: "look-change", label: "Look closely, change one part, and try again", correct: true },
        { id: "never", label: "Never build with blocks again", correct: false },
        { id: "blame", label: "Yell at the blocks and quit", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "PRE_SYMBOLIC"],
        variants: {
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: build a two-block bridge with the learner and let it tip over. Pause and wait; observe whether the learner reaches to re-place a block. Guide hand-under-hand if needed and celebrate the retry.",
            responseMode: "manipulation",
            supports: ["real block set", "pause-and-wait retry observation"],
          },
        },
      },
    },
    // ─────────────────────────────── summative ──────────────────────────
    {
      id: "art-k-summ-01",
      title: "Make your happy-place picture",
      skillId: "ncas.arts.k2.create.draft",
      type: "draw",
      phase: "summative",
      prompt:
        "Final project, artist! Think of a place that makes you happy. Draw it with at least THREE things you would really see there — maybe a tree, a swing, your dog, or waves.",
      difficulty: "stretch",
      rubric: {
        criteria: [
          {
            id: "idea-to-picture",
            description: "Turns a self-chosen idea into a picture of a place",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Marks do not connect to a place the child can name.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Names a place and one drawn part matches it.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Names the place and the picture clearly shows it.",
              },
            ],
          },
          {
            id: "three-things",
            description: "Includes at least three recognizable things from the place",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Zero or one nameable thing in the scene." },
              { score: 2, label: "Developing", descriptor: "Two nameable things in the scene." },
              {
                score: 3,
                label: "Secure",
                descriptor: "Three or more nameable things that belong to the place.",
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
              "Build your happy place with stickers: drag a background, then at least three thing-stickers that belong there.",
            responseMode: "manipulation",
            supports: ["sticker palette of places and things", "snap-to-canvas assistance"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: offer felt pieces from a favorite routine — a felt sun, a felt dog, a felt tree — on the felt board. Invite the learner to place pieces; photograph the arrangement as the summative work sample.",
            responseMode: "manipulation",
            supports: ["felt board with familiar-place pieces", "photographed work sample for the portfolio"],
          },
        },
      },
    },
    {
      id: "art-k-summ-02",
      title: "What did Leo do?",
      skillId: "ncas.arts.k2.create.revise",
      type: "multiple_choice",
      phase: "summative",
      prompt:
        "Leo drew a bus. He stopped, looked again, and added windows and wheels so riders could see out and the bus could roll. What did Leo do?",
      difficulty: "core",
      choices: [
        { id: "revised", label: "He revised his work to make it better", correct: true },
        { id: "ruined", label: "He ruined it — finished drawings must never change", correct: false },
        { id: "copied", label: "He copied the bus from a friend's paper", correct: false },
      ],
      rubric: {
        criteria: [
          {
            id: "names-revision",
            description: "Recognizes revising in another artist's process",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Calls the change ruining or copying, even after a hint.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Picks revising after hearing the stop-look-add chant again.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Identifies the change as revising on the first try.",
              },
            ],
          },
          {
            id: "explains-why",
            description: "Explains why the added parts improve the work (follow-up turn)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "No reason given, or repeats the answer." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Says the bus looks better without naming what the parts do.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Explains what the windows or wheels let the bus do now.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "art-k-summ-03",
      title: "Share your happy place at the easel",
      skillId: "ncas.arts.k2.present.share",
      type: "voice",
      phase: "summative",
      prompt:
        "Stand your happy-place picture on the easel like a real gallery artist. Share it: say what place it shows, and tell about one thing you added when you looked again.",
      freeForm: true,
      difficulty: "stretch",
      assetRefs: ["img-share-easel"],
      rubric: {
        criteria: [
          {
            id: "presents-work",
            description: "Presents the work and names its subject to an audience",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Shows the work but does not name the place, even prompted.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Names the place with a prompt or sentence stem.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Holds the work up and names the place unprompted.",
              },
            ],
          },
          {
            id: "reflects-on-revision",
            description: "Tells about a revision they made",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Cannot recall adding or changing anything." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Points to an added part when asked what changed.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Names the added part and why it made the picture better.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Put your picture on the easel. Say one word for the place, then point to the part you added.",
            responseMode: "single_word",
            supports: ["one-word-plus-point share accepted", "tutor voices the sentence around the learner's word"],
          },
        },
      },
    },
  ],
};

export const creativeArtsKFall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Board",
  reviewedAt: "2026-07-01T00:00:00Z",
  standards: [
    "ncas.arts.k2.create.imagine",
    "ncas.arts.k2.create.draft",
    "ncas.arts.k2.create.revise",
    "ncas.arts.k2.present.share",
    "ncas.arts.k2.respond.connect",
  ],
  releaseNotes:
    "Version 2.0.0: replaces the 5-activity placeholder with a complete kindergarten instructional sequence on the artist's creative process (imagine, draft, look-again revising, sharing, and responding to feelings in art) — instruction through summative evidence with explicit five-level adaptations, authored low-communication variants, rubrics for drawing and sharing evidence, and six checksum-verified inline-SVG assets.",
});
