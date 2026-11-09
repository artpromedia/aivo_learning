/**
 * Speech and Language, Grade 3 — Fall 2026.
 *
 * Complete authored instructional sequence anchored on ASHA school-age
 * skills from `@aivo/skill-graphs/seeds/asha-speech-school-age`. The
 * grade-3 arc rides a classroom science unit (the butterfly life cycle) so
 * every speech target has real curriculum to chew on: syllable-chunking
 * strategies for multisyllabic words (clap it, chunk it, glue it), keeping
 * speech clear across whole sentences, academic vocabulary in context
 * (metamorphosis, predict), noticing and repairing communication
 * breakdowns with a fix-it toolkit, telling a beginning-middle-end
 * personal narrative, and using an AAC device to join academic discussion.
 *
 * LOW_VERBAL variants shrink targets to single chunks and single words;
 * NON_VERBAL variants run on tapping, dragging, and the classroom talk
 * board; PRE_SYMBOLIC variants are facilitator-mediated rhythm and
 * real-object routines with observable responses.
 */
import type { ContentPack } from "../types.js";
import { sealAuthoredPack } from "../digest.js";

const WORD_CHUNKS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 260 110'><circle cx='40' cy='14' r='4' fill='#e05252'/><circle cx='100' cy='14' r='4' fill='#e05252'/><circle cx='160' cy='14' r='4' fill='#e05252'/><circle cx='220' cy='14' r='4' fill='#e05252'/><rect x='14' y='24' width='52' height='30' rx='5' fill='#ffe0a3' stroke='#c8956c' stroke-width='2'/><text x='40' y='45' font-size='16' text-anchor='middle'>wa</text><rect x='74' y='24' width='52' height='30' rx='5' fill='#c3e6cb' stroke='#5a9367' stroke-width='2'/><text x='100' y='45' font-size='16' text-anchor='middle'>ter</text><rect x='134' y='24' width='52' height='30' rx='5' fill='#bde0fe' stroke='#5588aa' stroke-width='2'/><text x='160' y='45' font-size='16' text-anchor='middle'>mel</text><rect x='194' y='24' width='52' height='30' rx='5' fill='#f5c6cb' stroke='#aa3355' stroke-width='2'/><text x='220' y='45' font-size='16' text-anchor='middle'>on</text><path d='M130 60 v12' stroke='#666' stroke-width='2'/><polygon points='130,78 125,70 135,70' fill='#666'/><text x='130' y='98' font-size='20' text-anchor='middle'>watermelon</text></svg>`;
const STORY_MAP_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 290 110'><rect x='6' y='14' width='82' height='78' rx='6' fill='#fff' stroke='#5588aa' stroke-width='2'/><text x='47' y='30' font-size='10' text-anchor='middle' fill='#336699'>BEGINNING</text><circle cx='34' cy='50' r='8' fill='#fcd7a1' stroke='#c8956c'/><path d='M26 68 q8 -10 16 0' fill='#7fb3d5' stroke='#34608a'/><circle cx='62' cy='48' r='7' fill='none' stroke='#d9534f' stroke-width='2'/><path d='M62 55 v12' stroke='#d9534f' stroke-width='2'/><text x='47' y='88' font-size='9' text-anchor='middle' fill='#666'>who + where</text><polygon points='94,53 102,48 102,58' fill='#888'/><rect x='104' y='14' width='82' height='78' rx='6' fill='#fff' stroke='#e0a800' stroke-width='2'/><text x='145' y='30' font-size='10' text-anchor='middle' fill='#a67c00'>MIDDLE</text><polygon points='145,38 133,58 143,58 135,76 157,52 147,52 155,38' fill='#e0a800'/><text x='145' y='88' font-size='9' text-anchor='middle' fill='#666'>what happened</text><polygon points='192,53 200,48 200,58' fill='#888'/><rect x='202' y='14' width='82' height='78' rx='6' fill='#fff' stroke='#2e8b57' stroke-width='2'/><text x='243' y='30' font-size='10' text-anchor='middle' fill='#2e8b57'>END</text><line x1='230' y1='38' x2='230' y2='76' stroke='#555' stroke-width='2'/><rect x='230' y='38' width='24' height='16' fill='#fff' stroke='#555'/><rect x='230' y='38' width='8' height='8' fill='#555'/><rect x='246' y='38' width='8' height='8' fill='#555'/><rect x='238' y='46' width='8' height='8' fill='#555'/><text x='243' y='88' font-size='9' text-anchor='middle' fill='#666'>how it wrapped up</text></svg>`;
const FIXIT_TOOLS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 250 130'><rect x='4' y='4' width='242' height='122' rx='8' fill='#f5f5f5' stroke='#666' stroke-width='2'/><text x='125' y='22' font-size='12' text-anchor='middle' fill='#333'>FIX-IT TOOLKIT</text><rect x='12' y='30' width='72' height='88' rx='6' fill='#fff' stroke='#5588aa' stroke-width='2'/><path d='M48 52 a14 14 0 1 1 -10 24' fill='none' stroke='#336699' stroke-width='3'/><polygon points='34,80 30,68 42,72' fill='#336699'/><text x='48' y='100' font-size='9' text-anchor='middle' fill='#333'>SAY IT AGAIN,</text><text x='48' y='111' font-size='9' text-anchor='middle' fill='#333'>SLOWER</text><rect x='90' y='30' width='72' height='88' rx='6' fill='#fff' stroke='#e0a800' stroke-width='2'/><path d='M104 52 h36 v20 h-20 l-8 8 v-8 h-8 Z' fill='#ffe0a3' stroke='#a67c00' stroke-width='2'/><path d='M112 88 h16 M124 84 l6 4 -6 4' stroke='#a67c00' stroke-width='2' fill='none'/><text x='126' y='104' font-size='9' text-anchor='middle' fill='#333'>USE NEW</text><text x='126' y='114' font-size='9' text-anchor='middle' fill='#333'>WORDS</text><rect x='168' y='30' width='72' height='88' rx='6' fill='#fff' stroke='#2e8b57' stroke-width='2'/><circle cx='196' cy='66' r='9' fill='#fcd7a1' stroke='#c8956c'/><path d='M205 62 l18 -8' stroke='#2e8b57' stroke-width='3'/><polygon points='226,52 218,51 221,58' fill='#2e8b57'/><text x='204' y='104' font-size='9' text-anchor='middle' fill='#333'>SHOW IT OR</text><text x='204' y='114' font-size='9' text-anchor='middle' fill='#333'>POINT TO IT</text></svg>`;
const LIFE_CYCLE_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 220 230'><ellipse cx='110' cy='38' rx='22' ry='10' fill='#c3e6cb' stroke='#5a9367' stroke-width='2'/><circle cx='110' cy='33' r='5' fill='#fff' stroke='#999'/><text x='110' y='16' font-size='10' text-anchor='middle' fill='#333'>egg on a leaf</text><circle cx='170' cy='104' r='7' fill='#8bc34a' stroke='#5a9367'/><circle cx='181' cy='108' r='7' fill='#8bc34a' stroke='#5a9367'/><circle cx='192' cy='112' r='7' fill='#8bc34a' stroke='#5a9367'/><line x1='166' y1='98' x2='162' y2='91' stroke='#5a9367' stroke-width='2'/><line x1='172' y1='97' x2='172' y2='89' stroke='#5a9367' stroke-width='2'/><text x='178' y='134' font-size='10' text-anchor='middle' fill='#333'>caterpillar</text><line x1='100' y1='176' x2='122' y2='170' stroke='#8a5a3b' stroke-width='3'/><path d='M110 174 q-9 22 0 36 q9 -14 0 -36' fill='#c8a165' stroke='#8a5a3b' stroke-width='2'/><text x='110' y='226' font-size='10' text-anchor='middle' fill='#333'>chrysalis</text><line x1='40' y1='96' x2='40' y2='122' stroke='#333' stroke-width='3'/><ellipse cx='28' cy='100' rx='12' ry='9' fill='#f7a6c1' stroke='#aa3355'/><ellipse cx='52' cy='100' rx='12' ry='9' fill='#f7a6c1' stroke='#aa3355'/><ellipse cx='30' cy='116' rx='10' ry='7' fill='#f5c6cb' stroke='#aa3355'/><ellipse cx='50' cy='116' rx='10' ry='7' fill='#f5c6cb' stroke='#aa3355'/><text x='40' y='142' font-size='10' text-anchor='middle' fill='#333'>butterfly</text><path d='M138 46 q28 14 38 42' fill='none' stroke='#888' stroke-width='2'/><polygon points='178,92 170,86 178,82' fill='#888'/><path d='M172 130 q-14 30 -44 42' fill='none' stroke='#888' stroke-width='2'/><polygon points='124,174 132,168 133,177' fill='#888'/><path d='M92 178 q-40 -14 -48 -46' fill='none' stroke='#888' stroke-width='2'/><polygon points='42,128 38,136 48,136' fill='#888'/><path d='M46 84 q14 -34 42 -44' fill='none' stroke='#888' stroke-width='2'/><polygon points='92,38 84,44 92,48' fill='#888'/></svg>`;
const CLASS_BOARD_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 240 150'><rect x='2' y='2' width='236' height='146' rx='8' fill='#f5f5f5' stroke='#666' stroke-width='2'/><rect x='10' y='10' width='106' height='60' rx='6' fill='#fff' stroke='#5588aa' stroke-width='2'/><path d='M40 36 q23 -16 46 0 q-23 16 -46 0 Z' fill='#fff' stroke='#336699' stroke-width='2'/><circle cx='63' cy='36' r='6' fill='#336699'/><text x='63' y='62' font-size='11' text-anchor='middle' fill='#333'>I notice...</text><rect x='124' y='10' width='106' height='60' rx='6' fill='#fff' stroke='#e0a800' stroke-width='2'/><path d='M144 40 h34' stroke='#a67c00' stroke-width='3'/><polygon points='182,40 174,35 174,45' fill='#a67c00'/><polygon points='196,28 199,36 208,36 201,42 204,50 196,45 188,50 191,42 184,36 193,36' fill='#e0a800'/><text x='177' y='62' font-size='11' text-anchor='middle' fill='#333'>I predict...</text><rect x='10' y='78' width='106' height='60' rx='6' fill='#fff' stroke='#2e8b57' stroke-width='2'/><rect x='34' y='98' width='24' height='12' rx='6' fill='none' stroke='#2e8b57' stroke-width='3'/><rect x='52' y='98' width='24' height='12' rx='6' fill='none' stroke='#2e8b57' stroke-width='3'/><text x='63' y='130' font-size='11' text-anchor='middle' fill='#333'>...because...</text><rect x='124' y='78' width='106' height='60' rx='6' fill='#fff' stroke='#aa3355' stroke-width='2'/><text x='177' y='114' font-size='26' text-anchor='middle' fill='#aa3355'>?</text><text x='177' y='130' font-size='11' text-anchor='middle' fill='#333'>I have a question</text></svg>`;

const draft: Omit<ContentPack, "review"> = {
  id: "speech-3-fall-2026",
  title: "Speech and Language · Grade 3 · Fall 2026",
  version: "2.0.0",
  schemaVersion: 1,
  subject: "speech",
  gradeBand: "3",
  skillGraphRefs: ["asha-speech-school-age"],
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
        "Prompts pair spoken directions with classroom-style visuals (syllable blocks, the story map, the fix-it toolkit). Learners speak at word, sentence, and story level, and choose or drag on strategy items; speech targets ride grade-3 science content.",
      supports: ["strategy visual on screen during every speaking task", "one modeled example before each new task type"],
      responseModes: ["verbal", "selection", "manipulation"],
    },
    SUPPORTED: {
      description:
        "Each task opens with a fresh model and a strategy reminder (clap it first, check the map); long words are pre-chunked on screen, story tasks show the three-box map while the learner talks, and wait time is extended throughout.",
      supports: ["pre-chunked syllable blocks for every long word", "story map visible during every narrative task", "extended wait time"],
      responseModes: ["verbal", "selection", "pointing"],
    },
    LOW_VERBAL: {
      description:
        "Multisyllabic targets shrink to one chunk or one word at a time with credit for close attempts; story and discussion tasks accept one word per story part or a single on-topic word, with pointing alternatives on every check item.",
      supports: ["chunk-at-a-time speaking targets", "one-word-per-story-part recounts accepted"],
      responseModes: ["single_word", "pointing", "selection"],
    },
    NON_VERBAL: {
      description:
        "Every item runs without speech: syllable work becomes tap-the-beats and drag-the-chunks, discussion runs through the I notice / I predict classroom talk board, and narratives are built by sequencing picture cards.",
      supports: ["tap-the-beats syllable counting", "classroom talk board mirrored on screen for discussion items"],
      responseModes: ["selection", "pointing", "aac_symbol", "manipulation"],
    },
    PRE_SYMBOLIC: {
      description:
        "Items become facilitator-mediated rhythm and real-object routines: feeling and joining syllable beats on a drum, handling real objects from a just-shared event to rebuild its order, and joint attention to the class science materials. Evidence is read from beat participation, reach, gaze, and object placement.",
      supports: ["drum-beat syllable routines with pause-and-wait", "real-object story sequencing with facilitator observation notes"],
      responseModes: ["gesture", "manipulation", "eye_gaze"],
    },
  },
  assets: [
    {
      id: "img-word-chunks",
      kind: "inline_svg",
      src: WORD_CHUNKS_SVG,
      alt: "The word watermelon split into four colored syllable blocks — wa, ter, mel, on — each with a red clap dot above it, and an arrow joining them into the whole word below.",
    },
    {
      id: "img-story-map",
      kind: "inline_svg",
      src: STORY_MAP_SVG,
      alt: "A three-box story map with arrows: BEGINNING with a person and a map pin for who and where, MIDDLE with a lightning bolt for what happened, and END with a checkered flag for how it wrapped up.",
    },
    {
      id: "img-fixit-tools",
      kind: "inline_svg",
      src: FIXIT_TOOLS_SVG,
      alt: "A fix-it toolkit card with three tools: a circular arrow for say it again slower, a speech bubble with a swap arrow for use new words, and a pointing person for show it or point to it.",
    },
    {
      id: "img-life-cycle",
      kind: "inline_svg",
      src: LIFE_CYCLE_SVG,
      alt: "The butterfly life cycle in a circle of arrows: an egg on a leaf, a green caterpillar, a brown chrysalis hanging from a twig, and a pink butterfly.",
    },
    {
      id: "img-class-board",
      kind: "inline_svg",
      src: CLASS_BOARD_SVG,
      alt: "A classroom talk board with four buttons: I notice with an eye, I predict with an arrow pointing to a star, because with two links of a chain, and I have a question with a question mark.",
    },
  ],
  activities: [
    // ─────────────────────────── instruction ───────────────────────────
    {
      id: "speech-3-inst-01",
      title: "Clap it, chunk it, glue it",
      skillId: "asha.school.art.multi",
      type: "narration",
      phase: "instruction",
      prompt:
        "Big words are just small chunks wearing a trench coat! Here is the strategy: CLAP it — clap once for each beat: wa-ter-mel-on, four claps. CHUNK it — say each beat on its own: wa... ter... mel... on. GLUE it — say the chunks faster and faster until they stick into one smooth word: watermelon! If a big word ever trips your tongue, do not skip it — clap it, chunk it, glue it.",
      difficulty: "intro",
      assetRefs: ["img-word-chunks"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Big words come apart. Clap the beats with me: wa (clap), ter (clap), mel (clap), on (clap). Say just ONE chunk out loud — any chunk you pick.",
            responseMode: "single_word",
            supports: ["one chunk at a time earns credit", "clap-along highlighting on each block"],
          },
          NON_VERBAL: {
            prompt: "Each syllable block lights up with a drumbeat: wa, ter, mel, on. Tap each block as it lights to count the beats.",
            responseMode: "pointing",
            supports: ["tap-along beat highlighting", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: tap a steady four-beat pattern on a drum or tabletop while saying wa-ter-mel-on, then pause with your hands hovering. Watch for the learner reaching for the drum, tapping, rocking to the beat, or vocalizing — join and extend any rhythm they offer.",
            responseMode: "gesture",
            supports: ["drum-beat syllable routine with pause-and-wait", "facilitator joins and extends any learner rhythm"],
          },
        },
      },
    },
    {
      id: "speech-3-inst-02",
      title: "The fix-it toolkit",
      skillId: "asha.school.prag.repair",
      type: "narration",
      phase: "instruction",
      prompt:
        "Even great talkers get the LOOK — squinty eyes, tilted head — the listener is lost! That is not a disaster; it is a signal to grab your fix-it toolkit. Tool one: SAY IT AGAIN, SLOWER. Tool two: USE NEW WORDS — swap the tricky word for an easier one. Tool three: SHOW IT — point, gesture, or hold up the thing itself. Watch me: I say 'the chrysalis split' and my friend squints. I try tool two: 'the butterfly's hard shell — it cracked open!' Now she nods. Fixed!",
      difficulty: "intro",
      assetRefs: ["img-fixit-tools"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Listener lost? Three fixes: again... new words... show. Point to each tool card as I name it, then say the one you like best.",
            responseMode: "single_word",
            supports: ["tool names shortened to one word each", "tool cards highlight as they are named"],
          },
          NON_VERBAL: {
            prompt: "The three fix-it tools light up one at a time: say it again, use new words, show it. Tap each tool as it lights up.",
            responseMode: "pointing",
            supports: ["tap-along tool highlighting", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: play a give-me game with two real objects. Ask for one with your hand out; if the learner does not respond, model the repair yourself — ask again slower, then point directly at the object. Celebrate any reach, look, or hand-over as a repaired message.",
            responseMode: "gesture",
            supports: ["give-me game with modeled repairs", "any reach or look celebrated as message received"],
          },
        },
      },
    },
    // ─────────────────────────── guided practice ────────────────────────
    {
      id: "speech-3-guided-01",
      title: "Glue the word: butterfly",
      skillId: "asha.school.art.multi",
      type: "voice",
      phase: "guided_practice",
      prompt: "Let's run the strategy together on a science word. Clap with me: bu-tter-fly — three claps! Chunk it: bu... tter... fly. Now glue it and say the whole smooth word: BUTTERFLY.",
      expectedAnswer: "butterfly|bu tter fly butterfly|butter fly",
      difficulty: "core",
      assetRefs: ["img-life-cycle"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Three chunks: bu... tter... fly. Say one chunk after me, then one more, then the last.",
            responseMode: "single_word",
            supports: ["chunk-at-a-time target with credit per chunk", "clap cue before each chunk"],
          },
        },
      },
    },
    {
      id: "speech-3-guided-02",
      title: "Find the missing chunk",
      skillId: "asha.school.art.multi",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Rosa is telling the class about her project and says 'puter' instead of 'computer.' Her word lost a chunk! Clap it with me — com-pu-ter, three claps. Which chunk did Rosa's word leave out?",
      difficulty: "core",
      assetRefs: ["img-word-chunks"],
      choices: [
        { id: "first", label: "The first chunk: com", correct: true },
        { id: "last", label: "The last chunk: ter", correct: false },
        { id: "middle", label: "The middle chunk: pu", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Listen: computer... then puter. Tap the syllable block that disappeared from the word.",
            responseMode: "selection",
            supports: ["both versions replay on request", "syllable blocks as large tap targets"],
          },
        },
      },
    },
    {
      id: "speech-3-guided-03",
      title: "Fix the chrysalis breakdown",
      skillId: "asha.school.prag.repair",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "You tell Sam: 'The chrysalis opened this morning!' Sam frowns and says: 'The what?' Time for the toolkit — which fix works best here?",
      difficulty: "core",
      assetRefs: ["img-fixit-tools"],
      choices: [
        { id: "rephrase", label: "Try new words: The butterfly's hard shell — it cracked open!", correct: true },
        { id: "louder", label: "Say 'the chrysalis opened' again, just louder", correct: false },
        { id: "quit", label: "Walk away — Sam was not listening hard enough", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Sam did not understand 'chrysalis.' Tap the best fix.",
            responseMode: "selection",
            supports: ["choices read aloud one at a time", "tool icons shown beside each choice"],
          },
        },
      },
    },
    // ────────────────────────── formative checks ────────────────────────
    {
      id: "speech-3-form-01",
      title: "Check: glue the word spaghetti",
      skillId: "asha.school.art.multi",
      type: "voice",
      phase: "formative_check",
      prompt: "Your turn, solo! Run the whole strategy on this cafeteria word: clap it, chunk it — spa... ghe... tti — then glue it and say it smoothly: SPAGHETTI.",
      expectedAnswer: "spaghetti|spa ghe tti spaghetti|spaghetti spaghetti",
      difficulty: "core",
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Three chunks: spa... ghe... tti. Say each chunk after the beep, one at a time.",
            responseMode: "single_word",
            supports: ["chunk-at-a-time credit", "beep pacing between chunks"],
          },
        },
      },
    },
    {
      id: "speech-3-form-02",
      title: "Check: the big-change word",
      skillId: "asha.school.sem.word",
      type: "tap",
      phase: "formative_check",
      prompt: "Science vocabulary check! The caterpillar's whole-body transformation into a butterfly has a fancy name. Tap the word that means that big change.",
      difficulty: "core",
      assetRefs: ["img-life-cycle"],
      choices: [
        { id: "meta", label: "Metamorphosis", correct: true },
        { id: "chrys", label: "Chrysalis", correct: false },
        { id: "migr", label: "Migration", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Which word means the caterpillar's big change? Tap it.",
            responseMode: "pointing",
            supports: ["words read aloud on touch", "life-cycle picture stays on screen"],
          },
          NON_VERBAL: {
            prompt: "Tap the word for the caterpillar-to-butterfly change. Each word plays its meaning picture when touched.",
            responseMode: "selection",
            supports: ["meaning pictures on touch", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "speech-3-form-03",
      title: "Check: what is Maya's story missing?",
      skillId: "asha.school.narr.story",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Maya tells her story like this: 'Then it fell out! The tooth fairy came that night. The end.' Something important never showed up. Check the story map — what is missing from the BEGINNING?",
      difficulty: "core",
      assetRefs: ["img-story-map"],
      choices: [
        { id: "setup", label: "The who-where-when setup, like: At lunch on Tuesday, I bit into a crunchy apple", correct: true },
        { id: "joke", label: "A funny joke for the ending", correct: false },
        { id: "loud", label: "A louder voice for the exciting part", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    // ────────────────────────────── reteach ─────────────────────────────
    {
      id: "speech-3-reteach-01",
      title: "Reteach: build the word backwards",
      skillId: "asha.school.art.multi",
      type: "narration",
      phase: "reteach",
      prompt:
        "Still tripping on a long word? Here is a sneaky new trick: build it BACKWARDS. Take watermelon. Say just the ending: on. Easy. Now add one chunk in front: mel-on. Now another: ter-mel-on. Now the whole thing: wa-ter-mel-on. Starting from the back means your mouth always finishes on chunks it already knows. Robots build towers from the top down — you can build words from the back forward!",
      difficulty: "intro",
      assetRefs: ["img-word-chunks"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Backwards building! Say: on. Now: mel-on. That is the whole game — one small piece, then one more.",
            responseMode: "single_word",
            supports: ["two-chunk ceiling on every backward build", "each chunk modeled right before the learner's turn"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: stack four blocks one at a time while saying one chunk per block: on... mel-on... ter-mel-on... wa-ter-mel-on. Pause before each block and wait for the learner to reach for it, look at you, or vocalize before adding it — their signal builds the word.",
            responseMode: "manipulation",
            supports: ["block-per-chunk stacking routine", "each block added only on the learner's reach or look"],
          },
        },
      },
    },
    {
      id: "speech-3-reteach-02",
      title: "Reteach: climb the story mountain",
      skillId: "asha.school.narr.story",
      type: "narration",
      phase: "reteach",
      prompt:
        "Let's rebuild stories a different way — as a mountain hike. At the TRAILHEAD you meet the hiker and see the map: that is your beginning — who, where, when. The CLIMB is steep and something always happens on it: that is your middle. At the TOP you plant the flag and look back at how it all worked out: that is your end. No trailhead? Your listener starts lost. No flag? They never find out how it ended. Trailhead, climb, flag — every story is a hike.",
      difficulty: "intro",
      assetRefs: ["img-story-map"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt: "The story mountain has three stops: trailhead, climb, flag. Trace the path with your finger and tap each stop as it lights up.",
            responseMode: "pointing",
            supports: ["trace-the-trail highlighting", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: right after a shared activity (a walk to the library), lay out three real things from it in order — the hall pass, the book, the return slip. Guide the learner's hand along the row while you tell the story in three short sentences; watch which object the learner reaches for or looks at longest.",
            responseMode: "manipulation",
            supports: ["real objects from a just-shared event", "facilitator observation notes on reach and gaze"],
          },
        },
      },
    },
    // ──────────────────────── independent practice ──────────────────────
    {
      id: "speech-3-ind-01",
      title: "Solo glue: vocabulary",
      skillId: "asha.school.art.multi",
      type: "voice",
      phase: "independent_practice",
      prompt: "Here is the longest word of the day — five chunks: vo-cab-u-lar-y. Clap it, chunk it, then glue it into one smooth word: VOCABULARY.",
      expectedAnswer: "vocabulary|vo cab u lar y vocabulary",
      difficulty: "stretch",
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Five chunks is a lot! Say just the first two after me: vo... cab.",
            responseMode: "single_word",
            supports: ["two-chunk target with credit per chunk", "remaining chunks modeled, not required"],
          },
        },
      },
    },
    {
      id: "speech-3-ind-02",
      title: "What does predict mean?",
      skillId: "asha.school.sem.word",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt: "Your teacher says: 'Predict what the chrysalis will do next week.' To answer well, you need the word itself. What does PREDICT mean?",
      difficulty: "core",
      assetRefs: ["img-class-board"],
      choices: [
        { id: "before", label: "Say what you think will happen, before it happens", correct: true },
        { id: "after", label: "Write down what already happened", correct: false },
        { id: "tools", label: "List the tools you will use in the experiment", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "speech-3-ind-03",
      title: "Keep it clear, whole sentence",
      skillId: "asha.school.art.connected",
      type: "voice",
      phase: "independent_practice",
      evidenceClaim: { demand: "reconstruction", note: "Repeating a supplied sentence: evidences articulation in connected speech, not sentence formulation." },
      prompt: "Chunking works inside sentences too! Say this whole report sentence with every sound clear — do not let the long words mush: 'The hungry caterpillar turned into a beautiful butterfly.'",
      expectedAnswer: "the hungry caterpillar turned into a beautiful butterfly|hungry caterpillar turned into a beautiful butterfly",
      difficulty: "core",
      assetRefs: ["img-life-cycle"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "One clear word at a time: caterpillar. Then: butterfly. Two big words, two turns.",
            responseMode: "single_word",
            supports: ["sentence shrunk to its two key words", "model before each word"],
          },
        },
      },
    },
    {
      id: "speech-3-ind-04",
      title: "Map Jade's pillow-fort story",
      skillId: "asha.school.narr.story",
      type: "drag_drop",
      phase: "independent_practice",
      prompt:
        "Jade's story cards got shuffled! Drag each card to its spot on the story map: 'One rainy Saturday my cousin came over' — 'We built a giant pillow fort and got trapped inside' — 'We laughed, crawled out, and rebuilt it with a door.'",
      difficulty: "core",
      assetRefs: ["img-story-map"],
      choices: [
        { id: "setup", label: "One rainy Saturday my cousin came over", value: "zone-beginning" },
        { id: "problem", label: "We built a giant pillow fort and got trapped inside", value: "zone-middle" },
        { id: "resolve", label: "We laughed, crawled out, and rebuilt it with a door", value: "zone-end" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt: "Drag Jade's three story cards onto the map: beginning, middle, end.",
            responseMode: "manipulation",
            supports: ["cards read aloud on touch", "snap-to-zone assistance"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: retell Jade's story with three props — a toy figure, a pillow, a small door cutout — acting each part. Then hand the learner the props one at a time and watch whether they place, stack, or return them in story order; any consistent ordering counts.",
            responseMode: "manipulation",
            supports: ["three-prop retelling kit", "hand-under-hand guidance that fades"],
          },
        },
      },
    },
    {
      id: "speech-3-ind-05",
      title: "Add your observation to the discussion",
      skillId: "asha.school.aac.acad",
      type: "tap",
      phase: "independent_practice",
      prompt:
        "Science circle! The class is discussing what the caterpillars did overnight, and you are on your communication device. Tap the board message that adds YOUR observation to the discussion.",
      difficulty: "core",
      assetRefs: ["img-class-board"],
      choices: [
        { id: "notice", label: "I notice the chrysalis turned darker today", correct: true },
        { id: "greet", label: "Good morning, everyone", correct: false },
        { id: "recess", label: "Can I go to recess now?", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "The class is talking about the caterpillars. Tap the message that joins THAT talk.",
            responseMode: "selection",
            supports: ["messages read aloud on touch", "discussion topic pictured beside the board"],
          },
          NON_VERBAL: {
            prompt: "Discussion time: what did the caterpillars do overnight? Press the board message that shares what you saw.",
            responseMode: "aac_symbol",
            supports: ["talk board mirrored full-screen", "no spoken response required"],
          },
        },
      },
    },
    // ─────────────────────────────── transfer ───────────────────────────
    {
      id: "speech-3-trans-01",
      title: "Tell your lost-thing story",
      skillId: "asha.school.narr.story",
      type: "voice",
      phase: "transfer",
      prompt:
        "Real-life story time — no cards, no script. Tell about a time YOU lost something (a tooth, a shoe, your water bottle...). Hike the whole mountain: who-where-when trailhead, what-happened climb, how-it-ended flag.",
      freeForm: true,
      difficulty: "stretch",
      rubric: {
        criteria: [
          {
            id: "story-grammar",
            description: "Narrative includes a setup (who/where/when), a central event, and a resolution",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Produces isolated statements with no recognizable setup or resolution, even with map prompts." },
              { score: 2, label: "Developing", descriptor: "Two of three parts present, or all three with the facilitator prompting between parts." },
              { score: 3, label: "Secure", descriptor: "All three parts delivered independently in order." },
            ],
          },
          {
            id: "listener-orientation",
            description: "A listener who was not there can follow who did what",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Referents unclear throughout (unnamed he/it); listener must interrupt to follow." },
              { score: 2, label: "Developing", descriptor: "Mostly followable; one clarifying question needed." },
              { score: 3, label: "Secure", descriptor: "Fully followable on first telling with people and places named." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Lost-thing story in three words: WHAT you lost... WHERE it went... HOW it ended (found? new one?). One word per part.",
            responseMode: "single_word",
            supports: ["one-word-per-part telling accepted", "adult expands each word into a sentence aloud"],
          },
          NON_VERBAL: {
            prompt: "Show your lost-thing story: pick or draw three pictures — the thing, where it disappeared, how it ended — and put them in story order.",
            responseMode: "manipulation",
            supports: ["picture bank of common lost items and places", "sequenced pictures honored as the full story"],
          },
        },
      },
    },
    {
      id: "speech-3-trans-02",
      title: "Fix it on the phone",
      skillId: "asha.school.prag.repair",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "New place for your toolkit: a phone call, where Grandma cannot see your face OR your hands. You tell her about the science fair and she says: 'I can't quite hear you, sweetie.' Which fix fits a phone call best?",
      difficulty: "stretch",
      choices: [
        { id: "adapt", label: "Move somewhere quiet and say it again slower, with simpler words", correct: true },
        { id: "same", label: "Keep telling it in exactly the same words at the same speed", correct: false },
        { id: "drop", label: "Say never mind and change the subject", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Grandma cannot hear you on the phone. Tap the fix that works when she cannot see you.",
            responseMode: "selection",
            supports: ["choices read aloud one at a time", "phone icon marks the no-pointing rule"],
          },
        },
      },
    },
    // ─────────────────────────────── summative ──────────────────────────
    {
      id: "speech-3-summ-01",
      title: "The museum sentence",
      skillId: "asha.school.art.connected",
      type: "voice",
      phase: "summative",
      evidenceClaim: { demand: "reconstruction", note: "Repeating a supplied sentence: evidences articulation in connected speech, not sentence formulation." },
      prompt:
        "Final sound check! Say this whole sentence smoothly, keeping every chunk of the long words: 'On Saturday we visited the natural history museum.' No mushing, no skipping — glue as you go.",
      expectedAnswer: "on saturday we visited the natural history museum|on saturday, we visited the natural history museum",
      difficulty: "stretch",
      rubric: {
        criteria: [
          {
            id: "multisyllabic-integrity",
            description: "Every syllable of Saturday, visited, natural, history, and museum is produced",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Chunks dropped or collapsed in three or more target words (natral, musem)." },
              { score: 2, label: "Developing", descriptor: "At most one word loses a chunk, or all words are complete after one self-correction." },
              { score: 3, label: "Secure", descriptor: "All target words fully chunked and glued on the first attempt." },
            ],
          },
          {
            id: "sentence-flow",
            description: "The sentence stays connected and understandable, not word-by-word",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Sentence fragments or long silent gaps; a listener loses the thread." },
              { score: 2, label: "Developing", descriptor: "Connected with a few choppy spots; fully understandable." },
              { score: 3, label: "Secure", descriptor: "Smooth, natural phrasing a listener follows effortlessly." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Two museum words, one at a time, every chunk in: say HISTORY. Now say MUSEUM.",
            responseMode: "single_word",
            supports: ["sentence reduced to two target words", "chunk blocks shown for each word"],
          },
        },
      },
    },
    {
      id: "speech-3-summ-02",
      title: "Book-report rescue plan",
      skillId: "asha.school.prag.repair",
      type: "multiple_choice",
      phase: "summative",
      prompt:
        "You are presenting your book report and say the author 'foreshadowed' the ending. A classmate raises his hand: 'Huh? What do you mean?' The whole class is watching. Choose your best rescue move.",
      difficulty: "stretch",
      choices: [
        { id: "toolkit", label: "Try new words and show it: She left clues early — like this one on my poster", correct: true },
        { id: "repeat", label: "Repeat 'the author foreshadowed the ending,' just louder", correct: false },
        { id: "skip", label: "Skip to the next slide and hope nobody asks again", correct: false },
      ],
      rubric: {
        criteria: [
          {
            id: "breakdown-recognition",
            description: "Treats the classmate's question as a breakdown signal that the speaker owns",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Blames the listener or ignores the signal; chooses louder repetition or escape." },
              { score: 2, label: "Developing", descriptor: "Recognizes the breakdown after a prompt to re-read the classmate's words." },
              { score: 3, label: "Secure", descriptor: "Immediately identifies the question as my message needs fixing." },
            ],
          },
          {
            id: "strategy-quality",
            description: "Selects a repair that changes the message, not just its volume (follow-up: explain your choice)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Chooses repetition or avoidance; explanation does not mention changing words or showing." },
              { score: 2, label: "Developing", descriptor: "Chooses the rephrase-and-show repair but explains it only as being nicer or clearer." },
              { score: 3, label: "Secure", descriptor: "Chooses rephrase-and-show and explains that new words plus a visual give the listener two fresh routes." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Your classmate did not understand a word in your report. Tap the rescue move that gives him new words AND something to look at.",
            responseMode: "selection",
            supports: ["choices illustrated with tool icons", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "speech-3-summ-03",
      title: "Your helping story, start to summit",
      skillId: "asha.school.narr.story",
      type: "voice",
      phase: "summative",
      prompt:
        "Final story hike — this one is the real assessment, so bring your best trail gear. Tell a complete, true story about a time you HELPED someone. Trailhead: who, where, when. Climb: what went wrong and what you did. Flag: how it turned out and how you felt.",
      freeForm: true,
      difficulty: "stretch",
      rubric: {
        criteria: [
          {
            id: "narrative-completeness",
            description: "Story includes setting, initiating event, the helping action, and an outcome",
            levels: [
              { score: 1, label: "Emerging", descriptor: "One or two story elements; the helping action is missing or unclear." },
              { score: 2, label: "Developing", descriptor: "Three elements present, or all four with one prompt from the map." },
              { score: 3, label: "Secure", descriptor: "All four elements delivered independently, in order." },
            ],
          },
          {
            id: "cohesion",
            description: "Ideas are linked with time and cause words (then, so, because, after)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Ideas listed with no linking words; listener must infer the order." },
              { score: 2, label: "Developing", descriptor: "Uses and/then chains consistently; at least one cause link." },
              { score: 3, label: "Secure", descriptor: "Varied links (because, so, after that) that make the sequence and causes explicit." },
            ],
          },
          {
            id: "speech-clarity",
            description: "Multisyllabic words stay intact across the whole story",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Chunk deletions in most long words make parts hard to follow." },
              { score: 2, label: "Developing", descriptor: "Occasional chunk slips; self-corrects at least once." },
              { score: 3, label: "Secure", descriptor: "Long words fully produced throughout the telling." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Helping story, short trail: WHO you helped (one word)... WHAT you did (one or two words)... HOW it ended (one word). Three stops, three answers.",
            responseMode: "single_word",
            supports: ["three-stop single-word telling accepted", "adult voices the full story back for confirmation"],
          },
        },
      },
    },
  ],
};

export const speech3Fall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Board",
  reviewedAt: "2026-07-01T00:00:00Z",
  standards: [
    "asha.school.art.multi",
    "asha.school.art.connected",
    "asha.school.sem.word",
    "asha.school.prag.repair",
    "asha.school.narr.story",
    "asha.school.aac.acad",
  ],
  releaseNotes:
    "Version 2.0.0: replaces the 5-activity starter with a complete 20-activity instructional sequence for grade-3 speech-language — the clap-chunk-glue multisyllabic strategy with back-chaining reteach, connected-speech sentence work, science vocabulary in context (metamorphosis, predict), a three-tool communication-repair toolkit applied in class and on the phone, story-map personal narratives, and AAC participation in academic discussion — with authored LOW_VERBAL, NON_VERBAL, and PRE_SYMBOLIC variants (chunk-at-a-time targets, talk-board responses, drum-beat and real-object routines), rubrics for all constructed-response evidence, and five checksum-verified inline-SVG strategy visuals.",
});
