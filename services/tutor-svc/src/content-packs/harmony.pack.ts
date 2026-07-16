/**
 * Starter content pack for Harmony (Social-Emotional Learning, K–2).
 *
 * Anchors: `casel-sel-k2` skills. Consent-gated by the tutor's policy.
 *
 * Complete authored instructional sequence teaching the five CASEL
 * competencies at the kindergarten band: naming feelings in myself,
 * using a calm-down strategy (star breathing), noticing how others feel,
 * taking turns and sharing, and choosing safe and kind options. SEL
 * rubrics score observable behaviors — what the learner says, points to,
 * or does — never inferred inner states. Inline-SVG emotion faces and
 * scene cards keep the pack self-contained; every activity declares its
 * functioning levels explicitly with authored low-communication variants.
 */
import { sealAuthoredPack, type ContentPack } from "@aivo/content-pack/authoring";

const FACE_HAPPY_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 80 80'><circle cx='40' cy='40' r='34' fill='#ffd23f' stroke='#b8860b' stroke-width='3'/><circle cx='28' cy='32' r='4' fill='#333'/><circle cx='52' cy='32' r='4' fill='#333'/><path d='M24 48 Q40 64 56 48' fill='none' stroke='#333' stroke-width='4' stroke-linecap='round'/></svg>`;
const FACE_SAD_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 80 80'><circle cx='40' cy='40' r='34' fill='#9ecbff' stroke='#2b6cb0' stroke-width='3'/><circle cx='28' cy='32' r='4' fill='#333'/><circle cx='52' cy='32' r='4' fill='#333'/><path d='M24 58 Q40 44 56 58' fill='none' stroke='#333' stroke-width='4' stroke-linecap='round'/><path d='M56 40 q6 9 0 13 q-6 -4 0 -13' fill='#2b6cb0'/></svg>`;
const FACE_ANGRY_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 80 80'><circle cx='40' cy='40' r='34' fill='#ff8a70' stroke='#c53030' stroke-width='3'/><line x1='20' y1='24' x2='34' y2='30' stroke='#333' stroke-width='4'/><line x1='60' y1='24' x2='46' y2='30' stroke='#333' stroke-width='4'/><circle cx='28' cy='37' r='4' fill='#333'/><circle cx='52' cy='37' r='4' fill='#333'/><line x1='26' y1='57' x2='54' y2='57' stroke='#333' stroke-width='4' stroke-linecap='round'/></svg>`;
const FACE_CALM_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 80 80'><circle cx='40' cy='40' r='34' fill='#b5e8b0' stroke='#2f855a' stroke-width='3'/><path d='M22 33 q6 -7 12 0' fill='none' stroke='#333' stroke-width='3' stroke-linecap='round'/><path d='M46 33 q6 -7 12 0' fill='none' stroke='#333' stroke-width='3' stroke-linecap='round'/><path d='M28 52 Q40 59 52 52' fill='none' stroke='#333' stroke-width='3' stroke-linecap='round'/></svg>`;
const BREATHING_STAR_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><polygon points='50,6 61,38 95,38 67,58 78,92 50,71 22,92 33,58 5,38 39,38' fill='#c9b2f2' stroke='#6b46c1' stroke-width='3'/><circle cx='22' cy='92' r='5' fill='#6b46c1'/><path d='M22 86 L33 60' stroke='#44337a' stroke-width='2' stroke-dasharray='4 3' fill='none'/><path d='M33 60 L50 12' stroke='#44337a' stroke-width='2' stroke-dasharray='4 3' fill='none'/></svg>`;
const SHARING_BLOCKS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 160 90'><circle cx='30' cy='22' r='10' fill='#f6c78a' stroke='#a05a2c' stroke-width='2'/><line x1='30' y1='32' x2='30' y2='60' stroke='#a05a2c' stroke-width='3'/><line x1='30' y1='42' x2='52' y2='54' stroke='#a05a2c' stroke-width='3'/><line x1='30' y1='42' x2='14' y2='54' stroke='#a05a2c' stroke-width='3'/><line x1='30' y1='60' x2='22' y2='82' stroke='#a05a2c' stroke-width='3'/><line x1='30' y1='60' x2='38' y2='82' stroke='#a05a2c' stroke-width='3'/><circle cx='130' cy='22' r='10' fill='#c98a5a' stroke='#7b3f10' stroke-width='2'/><line x1='130' y1='32' x2='130' y2='60' stroke='#7b3f10' stroke-width='3'/><line x1='130' y1='42' x2='108' y2='54' stroke='#7b3f10' stroke-width='3'/><line x1='130' y1='42' x2='146' y2='54' stroke='#7b3f10' stroke-width='3'/><line x1='130' y1='60' x2='122' y2='82' stroke='#7b3f10' stroke-width='3'/><line x1='130' y1='60' x2='138' y2='82' stroke='#7b3f10' stroke-width='3'/><g fill='#e53e3e' stroke='#742a2a' stroke-width='2'><rect x='66' y='66' width='13' height='13'/><rect x='82' y='66' width='13' height='13'/><rect x='74' y='52' width='13' height='13'/></g></svg>`;

const draft: Omit<ContentPack, "review"> = {
  id: "harmony-sel-k2-starter",
  title: "Harmony — SEL K–2 Starter",
  version: "2.0.0",
  schemaVersion: 1,
  subject: "sel",
  gradeBand: "K",
  skillGraphRefs: ["casel-sel-k2"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "Proprietary",
  publishedAt: "2026-07-01T00:00:00Z",
  defaultAdaptations: {
    extraThinkingTimeMs: 5000,
    forceSubtitles: true,
  },
  levelAdaptations: {
    STANDARD: {
      description:
        "Feeling scenarios are presented with spoken narration, printed text, and emotion-face visuals; learners name feelings aloud, pick strategies from choice cards, and retell scenarios in their own words.",
      supports: ["read-aloud prompt audio", "emotion-face visual beside every scenario"],
      responseModes: ["selection", "verbal", "pointing", "drawing"],
    },
    SUPPORTED: {
      description:
        "Scenarios are chunked into one sentence at a time with a modeled think-aloud before each choice; choice sets stay at three or fewer, feelings vocabulary is pre-taught with the face cards, and extra thinking time is always on.",
      supports: ["modeled feeling think-aloud before each item", "reduced choice sets", "extra thinking time"],
      responseModes: ["selection", "verbal", "pointing"],
    },
    LOW_VERBAL: {
      description:
        "Every feelings item accepts a single feeling word or a touch on a face card instead of a sentence; strategy items are answered by pointing at a picture of the strategy.",
      supports: ["single-word feeling stems", "tappable emotion-face cards"],
      responseModes: ["single_word", "pointing", "selection"],
    },
    NON_VERBAL: {
      description:
        "All items are answerable by tapping or pointing at emotion faces and strategy pictures; regulation practice is evidenced by doing the breath trace on screen, never by speech.",
      supports: ["tap-a-face answer boards", "on-screen finger-trace breathing star"],
      responseModes: ["pointing", "selection", "gesture"],
    },
    PRE_SYMBOLIC: {
      description:
        "Items reduce to facilitator-mediated real-object routines: a hand mirror for noticing faces, a foam breathing star to trace, real blocks for turn-taking. Evidence is the learner's observable action — reaching, tracing, handing over, co-breathing — recorded by the facilitator.",
      supports: ["mirror and foam-star regulation kit", "facilitator co-engagement script with turn-taking props"],
      responseModes: ["manipulation", "gesture"],
    },
  },
  assets: [
    {
      id: "img-face-happy",
      kind: "inline_svg",
      src: FACE_HAPPY_SVG,
      alt: "A yellow face with open eyes and a big upturned smile, showing happy.",
    },
    {
      id: "img-face-sad",
      kind: "inline_svg",
      src: FACE_SAD_SVG,
      alt: "A blue face with a downturned mouth and a tear under one eye, showing sad.",
    },
    {
      id: "img-face-angry",
      kind: "inline_svg",
      src: FACE_ANGRY_SVG,
      alt: "A red face with eyebrows slanted down toward the nose and a tight straight mouth, showing angry.",
    },
    {
      id: "img-face-calm",
      kind: "inline_svg",
      src: FACE_CALM_SVG,
      alt: "A green face with softly closed eyes and a gentle small smile, showing calm.",
    },
    {
      id: "img-breathing-star",
      kind: "inline_svg",
      src: BREATHING_STAR_SVG,
      alt: "A purple five-pointed star with a dotted finger-trace path starting at a dot on one point, used for star breathing.",
    },
    {
      id: "img-sharing-blocks",
      kind: "inline_svg",
      src: SHARING_BLOCKS_SVG,
      alt: "Two children reaching toward a small stack of red blocks sitting between them, ready to share.",
    },
  ],
  activities: [
    // ─────────────────────────── instruction ───────────────────────────
    {
      id: "harmony-sel-inst-01",
      title: "Faces tell us feelings",
      skillId: "casel.k2.self_awareness.feelings",
      type: "narration",
      phase: "instruction",
      prompt:
        "Our faces give clues about our feelings. When I feel HAPPY, my mouth curves up like a rainbow. When I feel SAD, my mouth curves down and my eyes might make tears. When I feel ANGRY, my eyebrows push down and my mouth gets tight. When I feel CALM, my eyes rest soft and my smile is small and easy. Look at each face and make it with your own face!",
      difficulty: "intro",
      assetRefs: ["img-face-happy", "img-face-sad", "img-face-angry", "img-face-calm"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Look. Happy: mouth up. Sad: mouth down. Angry: eyebrows down. Calm: soft eyes. Point to each face when you hear its word.",
            responseMode: "pointing",
            supports: ["one face shown at a time", "feeling word spoken and printed under each face"],
          },
          NON_VERBAL: {
            prompt:
              "Each feeling face lights up while its word plays. Tap the face that lights up, then try making that face yourself.",
            responseMode: "pointing",
            supports: ["tap-along face highlighting", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: sit with the learner and a hand mirror. Make a big happy face together, then a sad face, looking in the mirror each time. Accept the learner looking at, touching, or copying the mirror face as engagement.",
            responseMode: "gesture",
            supports: ["hand mirror kit", "facilitator face-copy co-engagement script"],
          },
        },
      },
    },
    {
      id: "harmony-sel-inst-02",
      title: "Star breathing",
      skillId: "casel.k2.self_management.calm",
      type: "narration",
      phase: "instruction",
      prompt:
        "When a feeling gets BIG, star breathing helps our body get calm again. Put your finger on the dot at the bottom of the star. Trace UP one side and breathe IN through your nose. Trace DOWN the other side and breathe OUT through your mouth, slow like blowing a bubble. Go around the whole star — five slow breaths — and feel your body get quiet.",
      difficulty: "intro",
      assetRefs: ["img-breathing-star"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Finger on the dot. Trace up: breathe in. Trace down: breathe out. Five times.",
            responseMode: "gesture",
            supports: ["animated trace path with breath cues", "no talking needed — just trace and breathe"],
          },
          NON_VERBAL: {
            prompt:
              "Follow the glowing dot around the star with your finger. Up means air in, down means air out.",
            responseMode: "gesture",
            supports: ["glowing trace guide on the star", "breath timing shown by the dot's speed"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: place the foam star in the learner's hands. Guide their finger up and down one point at a time while you breathe audibly in and out. Accept the learner's hand staying on the star and slowing body movement as participation.",
            responseMode: "manipulation",
            supports: ["foam breathing-star kit", "hand-under-hand tracing with audible breath model"],
          },
        },
      },
    },
    // ─────────────────────────── guided practice ────────────────────────
    {
      id: "harmony-sel-guided-01",
      title: "Find the happy face together",
      skillId: "casel.k2.self_awareness.feelings",
      type: "tap",
      phase: "guided_practice",
      prompt:
        "Let's read face clues together. A mouth that curves UP like a rainbow means happy. Tap the face that shows HAPPY.",
      difficulty: "intro",
      assetRefs: ["img-face-happy", "img-face-sad", "img-face-angry"],
      choices: [
        { id: "happy", label: "The smiling face with the mouth curved up", correct: true },
        { id: "sad", label: "The face with a tear and the mouth curved down", correct: false },
        { id: "angry", label: "The face with pushed-down eyebrows and a tight mouth", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Tap the happy face.",
            responseMode: "pointing",
            supports: ["faces speak their feeling word on touch", "one-word prompt audio"],
          },
          NON_VERBAL: {
            prompt: "Tap the face with the mouth that curves up.",
            responseMode: "pointing",
            supports: ["large face targets", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "harmony-sel-guided-02",
      title: "The tower crashes",
      skillId: "casel.k2.self_management.calm",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Your block tower crashes down and your body feels hot and angry. Let's think together: what is a good FIRST step to help your body calm down?",
      difficulty: "core",
      assetRefs: ["img-breathing-star"],
      choices: [
        { id: "breathe", label: "Trace the star and take five slow breaths", correct: true },
        { id: "kick", label: "Kick the blocks across the rug", correct: false },
        { id: "scream", label: "Scream until the tower comes back", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "harmony-sel-guided-03",
      title: "How does Mia feel?",
      skillId: "casel.k2.social_awareness.perspective",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Mia's drawing ripped right down the middle. Look at her face clues: her mouth turns down and a tear rolls on her cheek. How does Mia feel?",
      difficulty: "core",
      assetRefs: ["img-face-sad"],
      choices: [
        { id: "sad", label: "Sad", correct: true },
        { id: "excited", label: "Excited", correct: false },
        { id: "sleepy", label: "Sleepy", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Mia's drawing ripped. Look at her face. Say one word: how does she feel?",
            responseMode: "single_word",
            supports: ["single-word answer accepted", "face card shown while the story plays"],
          },
          NON_VERBAL: {
            prompt: "Mia's drawing ripped. Tap the face that matches how Mia feels.",
            responseMode: "selection",
            supports: ["emotion-face answer board", "story shown as a two-picture strip"],
          },
        },
      },
    },
    // ────────────────────────── formative checks ────────────────────────
    {
      id: "harmony-sel-form-01",
      title: "Check: spot the angry face",
      skillId: "casel.k2.self_awareness.feelings",
      type: "tap",
      phase: "formative_check",
      prompt:
        "Now you try on your own. Eyebrows pushed down, tight straight mouth — tap the face that shows ANGRY.",
      difficulty: "core",
      assetRefs: ["img-face-angry", "img-face-happy", "img-face-calm"],
      choices: [
        { id: "angry", label: "The red face with slanted eyebrows", correct: true },
        { id: "happy", label: "The yellow smiling face", correct: false },
        { id: "calm", label: "The green face with closed resting eyes", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Tap the angry face.",
            responseMode: "pointing",
            supports: ["one-word prompt audio", "faces speak their feeling word on touch"],
          },
          NON_VERBAL: {
            prompt: "Tap the face with eyebrows that push down.",
            responseMode: "pointing",
            supports: ["large face targets", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: lay out the happy and angry face cards. Make an exaggerated angry face and voice ('grr!'), then ask the learner to touch the card that matches. Accept a reach, touch, or sustained look at the angry card.",
            responseMode: "gesture",
            supports: ["printed face-card pair", "facilitator modeled-expression protocol"],
          },
        },
      },
    },
    {
      id: "harmony-sel-form-02",
      title: "Check: which way is the air going?",
      skillId: "casel.k2.self_management.calm",
      type: "voice",
      phase: "formative_check",
      prompt:
        "Show me you remember star breathing. When your finger traces UP the star point, does the air go IN or OUT?",
      expectedAnswer: "in|breathe in|air in|in through your nose",
      difficulty: "core",
      assetRefs: ["img-breathing-star"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Trace up the star. Air in or air out? Say one word.",
            responseMode: "single_word",
            supports: ["single-word answer accepted", "repeat-prompt button"],
          },
        },
      },
    },
    {
      id: "harmony-sel-form-03",
      title: "Check: Leo wins the game",
      skillId: "casel.k2.social_awareness.perspective",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Leo just won a game of tag. He is jumping up and down, clapping, with a giant smile. What is Leo probably feeling?",
      difficulty: "core",
      assetRefs: ["img-face-happy"],
      choices: [
        { id: "happy", label: "Happy and excited", correct: true },
        { id: "angry", label: "Angry", correct: false },
        { id: "scared", label: "Scared", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    // ────────────────────────────── reteach ─────────────────────────────
    {
      id: "harmony-sel-reteach-01",
      title: "Reteach: feelings live in our whole body",
      skillId: "casel.k2.self_awareness.feelings",
      type: "narration",
      phase: "reteach",
      prompt:
        "Let's find feelings a new way — not just the face, the WHOLE body. Happy: your body feels light and bouncy, like a balloon. Sad: your body feels heavy and slow, and your shoulders droop. Angry: your hands squeeze into fists and your tummy feels hot. Calm: your body feels loose and soft, like a sleepy cat. Where do YOU feel your feelings?",
      difficulty: "intro",
      assetRefs: ["img-face-sad", "img-face-calm"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Happy: bouncy body. Sad: heavy body. Angry: squeezed fists. Calm: soft body. Show me one with your body.",
            responseMode: "gesture",
            supports: ["one body clue at a time with a picture", "act-it-out response instead of words"],
          },
          NON_VERBAL: {
            prompt:
              "Watch the body clues: bouncy, heavy, squeezed fists, soft and loose. Copy one body clue with your own body.",
            responseMode: "gesture",
            supports: ["slow-motion body-clue animation", "copy-the-pose response, no speech needed"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: gently model the body clues with the learner — bounce shoulders for happy, droop together for sad, squeeze a soft ball for angry, go floppy for calm. Accept the learner joining or tolerating each movement as engagement.",
            responseMode: "gesture",
            supports: ["soft squeeze-ball prop", "facilitator body-mirroring script"],
          },
        },
      },
    },
    {
      id: "harmony-sel-reteach-02",
      title: "Reteach: counting breaths on fingers",
      skillId: "casel.k2.self_management.calm",
      type: "narration",
      phase: "reteach",
      prompt:
        "Here is another way to calm down if the star feels tricky: finger counting breaths. Hold up one hand like a high-five. Breathe in slow... and fold one finger down. Breathe out slow... that finger stays down. When all five fingers are folded into a fist, your calm-down is done. One hand, five breaths — you can do it anywhere!",
      difficulty: "intro",
      assetRefs: ["img-face-calm"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "High-five hand up. Breathe. Fold one finger. Again. Five fingers, five breaths.",
            responseMode: "gesture",
            supports: ["on-screen hand folds fingers along with you", "no words needed — just breathe and fold"],
          },
          NON_VERBAL: {
            prompt: "Copy the hand on the screen: one slow breath, fold one finger, until your hand is a fist.",
            responseMode: "gesture",
            supports: ["animated hand model", "breath pacing chime"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: hold the learner's open hand in yours. With each of your slow, audible breaths, gently fold one of their fingers down. Accept relaxed posture or the learner watching their own hand as participation.",
            responseMode: "manipulation",
            supports: ["hand-over-hand finger folding", "audible slow-breath model"],
          },
        },
      },
    },
    // ──────────────────────── independent practice ──────────────────────
    {
      id: "harmony-sel-ind-01",
      title: "The present",
      skillId: "casel.k2.self_awareness.feelings",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "You open a box and inside is the puppy toy you wished for! Your mouth smiles big and your body feels bouncy. Which feeling word fits?",
      difficulty: "core",
      assetRefs: ["img-face-happy"],
      choices: [
        { id: "happy", label: "Happy", correct: true },
        { id: "scared", label: "Scared", correct: false },
        { id: "tired", label: "Tired", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "You get the toy you wished for. Say one feeling word.",
            responseMode: "single_word",
            supports: ["single-word answer accepted", "face cards shown as answer hints"],
          },
        },
      },
    },
    {
      id: "harmony-sel-ind-02",
      title: "Sort the calm-down helpers",
      skillId: "casel.k2.self_management.calm",
      type: "drag_drop",
      phase: "independent_practice",
      prompt:
        "Some choices help big feelings get smaller, and some make them bigger. Drag each card to its box: put the HELPERS in the calm-down toolbox and the NOT-HELPERS in the trash can.",
      difficulty: "core",
      assetRefs: ["img-breathing-star"],
      choices: [
        { id: "star-breath", label: "Trace the star and breathe", value: "zone-toolbox" },
        { id: "count-five", label: "Count to five slowly", value: "zone-toolbox" },
        { id: "ask-hug", label: "Ask a grown-up for a hug", value: "zone-toolbox" },
        { id: "stomp-scream", label: "Stomp and scream louder", value: "zone-trash" },
        { id: "grab-throw", label: "Throw a toy at the wall", value: "zone-trash" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Drag helpers to the toolbox. Drag not-helpers to the trash.",
            responseMode: "manipulation",
            supports: ["cards read aloud on touch", "one card offered at a time"],
          },
          NON_VERBAL: {
            prompt: "Drag each picture card into the toolbox or the trash can.",
            responseMode: "manipulation",
            supports: ["picture-only cards replace word cards", "snap-to-zone assistance"],
          },
        },
      },
    },
    {
      id: "harmony-sel-ind-03",
      title: "Cut in line at the slide",
      skillId: "casel.k2.social_awareness.perspective",
      type: "tap",
      phase: "independent_practice",
      prompt:
        "Your friend waited and waited for the slide, and then someone cut right in front. Your friend's eyebrows push down and their fists squeeze. Tap the face that shows how your friend feels.",
      difficulty: "stretch",
      assetRefs: ["img-face-angry", "img-face-happy"],
      choices: [
        { id: "angry", label: "The angry face", correct: true },
        { id: "excited", label: "The excited jumping-for-joy face", correct: false },
        { id: "silly", label: "The giggly silly face", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Someone cut in front of your friend at the slide. Tap the face that matches your friend's feeling.",
            responseMode: "pointing",
            supports: ["story shown as a picture strip", "large face targets"],
          },
        },
      },
    },
    {
      id: "harmony-sel-ind-04",
      title: "One red crayon, two friends",
      skillId: "casel.k2.relationship.share",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "You and Sam both want the red crayon at the same time. What is a fair way to share it?",
      difficulty: "core",
      assetRefs: ["img-sharing-blocks"],
      choices: [
        { id: "turns", label: "Take turns — Sam uses it first, then you", correct: true },
        { id: "grab", label: "Grab it out of Sam's hand", correct: false },
        { id: "hide", label: "Hide it so nobody can use it", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Two friends, one crayon. Point to the fair picture: taking turns.",
            responseMode: "pointing",
            supports: ["choices shown as pictures", "one-sentence prompt audio"],
          },
        },
      },
    },
    {
      id: "harmony-sel-ind-05",
      title: "The ball rolls toward the street",
      skillId: "casel.k2.decision.safe",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "Your ball rolls toward the street where cars drive. Stop and think: what is the SAFE choice?",
      difficulty: "core",
      choices: [
        { id: "grownup", label: "Stop at the edge and ask a grown-up for help", correct: true },
        { id: "chase", label: "Chase the ball into the street without looking", correct: false },
        { id: "friend", label: "Send a smaller friend to get it fast", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "The ball rolls to the street. Tap the safe picture: stop and get a grown-up.",
            responseMode: "selection",
            supports: ["choices shown as picture cards", "large answer targets"],
          },
        },
      },
    },
    // ─────────────────────────────── transfer ───────────────────────────
    {
      id: "harmony-sel-trans-01",
      title: "A big feeling at home",
      skillId: "casel.k2.self_management.calm",
      type: "voice",
      phase: "transfer",
      prompt:
        "Think about a time AT HOME when a feeling got really big — maybe at bedtime, or when you had to stop playing. Tell me what you felt, and which calm-down tool you could try next time: star breathing or finger counting.",
      freeForm: true,
      difficulty: "stretch",
      assetRefs: ["img-breathing-star"],
      rubric: {
        criteria: [
          {
            id: "names-feeling",
            description: "Names the feeling from their own real experience",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Retells an event but does not name a feeling, even with prompting.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Names a feeling word after an adult prompt or offered choices.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Independently names a feeling word that matches the event described.",
              },
            ],
          },
          {
            id: "names-strategy",
            description: "Connects a taught calm-down strategy to the situation",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Does not mention a strategy, or names an unhelpful action.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Picks a taught strategy when the two options are re-offered.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Spontaneously names star breathing or finger counting as their plan.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Big feeling at home — say the feeling word. Then point to your calm-down tool: star or fingers.",
            responseMode: "single_word",
            supports: ["single-word plus pointing accepted", "strategy pictures shown as choices"],
          },
        },
      },
    },
    {
      id: "harmony-sel-trans-02",
      title: "One swing, two kids",
      skillId: "casel.k2.relationship.share",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "At the playground there is ONE swing, and you and another kid both run to it. What could you do so it is fair for both of you?",
      difficulty: "stretch",
      assetRefs: ["img-sharing-blocks"],
      choices: [
        { id: "count-turns", label: "Take turns — each kid swings while the other counts to twenty", correct: true },
        { id: "keep-all-day", label: "Hold on to the swing all day so it stays yours", correct: false },
        { id: "claim", label: "Say the swing belongs only to you", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "PRE_SYMBOLIC"],
        variants: {
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: play a turn-taking game with one favorite toy or a ball. Say 'my turn', take a short turn, then offer it saying 'your turn'. Observe whether the learner releases the toy back when you hold out your hand after their turn.",
            responseMode: "manipulation",
            supports: ["single-toy turn-taking protocol", "my-turn/your-turn spoken and signed cues"],
          },
        },
      },
    },
    // ─────────────────────────────── summative ──────────────────────────
    {
      id: "harmony-sel-summ-01",
      title: "Show what faces tell you",
      skillId: "casel.k2.self_awareness.feelings",
      type: "tap",
      phase: "summative",
      prompt:
        "Feelings detective, final case! All four faces are here — happy, sad, angry, and calm. Listen to the word SAD and tap the face that matches it.",
      difficulty: "core",
      assetRefs: ["img-face-happy", "img-face-sad", "img-face-angry", "img-face-calm"],
      choices: [
        { id: "sad", label: "The face with the tear", correct: true },
        { id: "happy", label: "The face with the big rainbow smile", correct: false },
        { id: "angry", label: "The face with the tight straight mouth", correct: false },
        { id: "calm", label: "The face with soft closed eyes", correct: false },
      ],
      rubric: {
        criteria: [
          {
            id: "expression-match",
            description: "Matches a spoken feeling word to a facial expression (observed selection)",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Taps a face that does not match the word, even after the word is repeated.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Taps the matching face after one repeat or after face clues are re-narrated.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Taps the matching face on the first listen with no extra clues.",
              },
            ],
          },
          {
            id: "clue-talk",
            description: "Points to or names the face clue that gave the answer (follow-up turn)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Cannot show or say which part of the face was the clue." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Points to the clue (mouth, tear, eyebrows) when asked directly.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Spontaneously points to or names the clue ('the tear means sad').",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Listen: sad. Tap the sad face.",
            responseMode: "pointing",
            supports: ["one-word prompt audio", "faces enlarged with high contrast"],
          },
          NON_VERBAL: {
            prompt: "The word plays out loud. Tap the one face that matches it.",
            responseMode: "pointing",
            supports: ["large face targets", "word repeated on request with no penalty"],
          },
        },
      },
    },
    {
      id: "harmony-sel-summ-02",
      title: "The safe and kind plan",
      skillId: "casel.k2.decision.safe",
      type: "multiple_choice",
      phase: "summative",
      prompt:
        "Big test of your stop-and-think power! Your tower crashes AND your friend laughs. Your body feels hot. Which plan is safe AND kind?",
      difficulty: "stretch",
      assetRefs: ["img-face-angry"],
      choices: [
        {
          id: "breathe-talk",
          label: "Do star breathing first, then tell your friend 'that hurt my feelings'",
          correct: true,
        },
        { id: "throw-blocks", label: "Throw the blocks across the room", correct: false },
        { id: "knock-tower", label: "Knock down your friend's tower too", correct: false },
      ],
      rubric: {
        criteria: [
          {
            id: "safe-kind-selection",
            description: "Selects the option that is both safe and kind (observed choice)",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Chooses an unsafe or unkind option, even after the scenario is re-read.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Chooses the safe-and-kind plan after prompting to 'stop and think first'.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Chooses the safe-and-kind plan on the first try.",
              },
            ],
          },
          {
            id: "regulation-first",
            description: "Explains why calming down comes before talking (follow-up turn)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "No reason given, or restates the choice only." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Says calming helps, with adult scaffolding ('what do the breaths do?').",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Explains that a calm body helps them use kind words ('breathe first, then talk').",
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
      id: "harmony-sel-summ-03",
      title: "Draw sharing with a friend",
      skillId: "casel.k2.relationship.share",
      type: "draw",
      phase: "summative",
      prompt:
        "Draw a picture of you and a friend sharing something you both love — blocks, a swing, crayons, anything! Show both of you in the picture and show whose turn it is.",
      difficulty: "stretch",
      assetRefs: ["img-sharing-blocks"],
      rubric: {
        criteria: [
          {
            id: "two-people-sharing",
            description: "Drawing shows two people engaged with one shared thing",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Drawing shows one person, or people with separate unshared objects.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Shows two people and a shared object after a prompt to add the friend.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Independently shows two people oriented toward one shared object or activity.",
              },
            ],
          },
          {
            id: "turn-talk",
            description: "Tells or shows whose turn it is in the picture (observable telling or pointing)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Cannot indicate a turn when asked about the picture." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Points to who has the turn when asked 'whose turn is it?'.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Spontaneously explains the turn-taking in the picture ('first her, then me').",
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
              "Build the sharing picture with stickers: drag two kid stickers and one toy sticker onto the canvas so the kids are sharing the toy.",
            responseMode: "manipulation",
            supports: ["sticker palette replaces freehand drawing", "snap-to-canvas assistance"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: set out a felt board with two felt kids and one felt ball. Invite the learner to place the ball between or moving toward the kids; photograph the arrangement as the work sample.",
            responseMode: "manipulation",
            supports: ["felt board sharing kit", "photographed work sample for the portfolio"],
          },
        },
      },
    },
  ],
};

export const harmonyStarterPack: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Board",
  reviewedAt: "2026-07-01T00:00:00Z",
  standards: [
    "casel.k2.self_awareness.feelings",
    "casel.k2.self_management.calm",
    "casel.k2.social_awareness.perspective",
    "casel.k2.relationship.share",
    "casel.k2.decision.safe",
  ],
  releaseNotes:
    "Version 2.0.0: replaces the 4-activity placeholder with a complete 20-activity instructional sequence across all five CASEL competencies — direct instruction on feeling faces and star breathing, guided and independent practice with formative checks, body-clue and finger-counting reteaches, home and playground transfer, and summative evidence with observable-behavior SEL rubrics. Adds explicit five-level adaptations with authored low-communication variants and six checksum-verified inline-SVG emotion and scene assets.",
});
