/**
 * Music, K-2 band — Fall 2026 (second-semester continuation).
 *
 * Complete authored instructional sequence anchored on `ncas-music-k2`,
 * positioned as the continuation of `music-k-fall-2026`: where the first
 * pack builds steady beat, loud/quiet, and fast/slow foundations, this
 * pack teaches rhythm-pattern LITERACY and call-and-response performance —
 * reading ta / ti-ti notation cards, echoing patterns by voice and clap,
 * composing an original four-beat rhythm, and connecting shared songs to
 * family and culture. Arc: direct instruction → guided practice →
 * formative checks → reteaching → independent practice → transfer →
 * summative evidence.
 *
 * No audio/video activity types are used: rhythm is taught through
 * narration, visual notation cards (inline SVG), voice echo, tap, and
 * drag-and-drop composition, so the pack stays fully self-contained.
 */
import type { ContentPack } from "../types.js";
import { sealAuthoredPack } from "../digest.js";

/** Four-beat rhythm card: ta, ta, ti-ti, ta (stick notation). */
const CARD_TA_TA_TITI_TA_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 240 90'><rect x='2' y='2' width='236' height='86' rx='8' fill='#fffbe6' stroke='#b8860b' stroke-width='2'/><g stroke='#222' stroke-width='5' stroke-linecap='round'><line x1='35' y1='18' x2='35' y2='56'/><line x1='90' y1='18' x2='90' y2='56'/><line x1='138' y1='18' x2='138' y2='56'/><line x1='162' y1='18' x2='162' y2='56'/><line x1='210' y1='18' x2='210' y2='56'/></g><rect x='135' y='13' width='30' height='6' fill='#222'/><g font-size='15' fill='#333' text-anchor='middle' font-family='sans-serif'><text x='35' y='78'>ta</text><text x='90' y='78'>ta</text><text x='150' y='78'>ti-ti</text><text x='210' y='78'>ta</text></g></svg>`;
/** Two-beat rhythm card: ti-ti, ta. */
const CARD_TITI_TA_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 140 90'><rect x='2' y='2' width='136' height='86' rx='8' fill='#eef7ff' stroke='#3a6ea5' stroke-width='2'/><g stroke='#222' stroke-width='5' stroke-linecap='round'><line x1='32' y1='18' x2='32' y2='56'/><line x1='56' y1='18' x2='56' y2='56'/><line x1='104' y1='18' x2='104' y2='56'/></g><rect x='29' y='13' width='30' height='6' fill='#222'/><g font-size='15' fill='#333' text-anchor='middle' font-family='sans-serif'><text x='44' y='78'>ti-ti</text><text x='104' y='78'>ta</text></g></svg>`;
/** Two-beat rhythm card: ta, ti-ti. */
const CARD_TA_TITI_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 140 90'><rect x='2' y='2' width='136' height='86' rx='8' fill='#f2fbef' stroke='#4a8f3c' stroke-width='2'/><g stroke='#222' stroke-width='5' stroke-linecap='round'><line x1='36' y1='18' x2='36' y2='56'/><line x1='84' y1='18' x2='84' y2='56'/><line x1='108' y1='18' x2='108' y2='56'/></g><rect x='81' y='13' width='30' height='6' fill='#222'/><g font-size='15' fill='#333' text-anchor='middle' font-family='sans-serif'><text x='36' y='78'>ta</text><text x='96' y='78'>ti-ti</text></g></svg>`;
/** Call-and-response diagram: leader sings to a group, group answers back. */
const CALL_RESPONSE_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 220 100'><circle cx='30' cy='30' r='10' fill='#f4b183' stroke='#7a4a1f' stroke-width='2'/><line x1='30' y1='40' x2='30' y2='66' stroke='#7a4a1f' stroke-width='3'/><line x1='30' y1='48' x2='16' y2='58' stroke='#7a4a1f' stroke-width='3'/><line x1='30' y1='48' x2='46' y2='42' stroke='#7a4a1f' stroke-width='3'/><ellipse cx='52' cy='16' rx='4' ry='3' fill='#333'/><line x1='56' y1='16' x2='56' y2='4' stroke='#333' stroke-width='2'/><path d='M64 34 H140' stroke='#c0392b' stroke-width='3'/><polygon points='140,28 152,34 140,40' fill='#c0392b'/><text x='102' y='26' font-size='12' fill='#c0392b' text-anchor='middle' font-family='sans-serif'>call</text><circle cx='178' cy='34' r='8' fill='#9dc3e6' stroke='#2e5a86' stroke-width='2'/><line x1='178' y1='42' x2='178' y2='64' stroke='#2e5a86' stroke-width='3'/><circle cx='202' cy='34' r='8' fill='#a9d18e' stroke='#3f6c2a' stroke-width='2'/><line x1='202' y1='42' x2='202' y2='64' stroke='#3f6c2a' stroke-width='3'/><ellipse cx='186' cy='14' rx='4' ry='3' fill='#333'/><line x1='190' y1='14' x2='190' y2='2' stroke='#333' stroke-width='2'/><path d='M160 78 H70' stroke='#2e75b6' stroke-width='3'/><polygon points='70,72 58,78 70,84' fill='#2e75b6'/><text x='114' y='94' font-size='12' fill='#2e75b6' text-anchor='middle' font-family='sans-serif'>response</text></svg>`;
/** Four empty beat boxes with a small heart pulse above each. */
const FOUR_BEAT_GRID_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 260 80'><g fill='#e05a72'><path d='M32 10 c-3-6-12-4-12 2 c0 6 12 11 12 11 c0 0 12-5 12-11 c0-6-9-8-12-2Z'/><path d='M96 10 c-3-6-12-4-12 2 c0 6 12 11 12 11 c0 0 12-5 12-11 c0-6-9-8-12-2Z'/><path d='M160 10 c-3-6-12-4-12 2 c0 6 12 11 12 11 c0 0 12-5 12-11 c0-6-9-8-12-2Z'/><path d='M224 10 c-3-6-12-4-12 2 c0 6 12 11 12 11 c0 0 12-5 12-11 c0-6-9-8-12-2Z'/></g><g fill='none' stroke='#3a6ea5' stroke-width='2' stroke-dasharray='6 4'><rect x='6' y='28' width='52' height='46' rx='6'/><rect x='70' y='28' width='52' height='46' rx='6'/><rect x='134' y='28' width='52' height='46' rx='6'/><rect x='198' y='28' width='52' height='46' rx='6'/></g></svg>`;
/** Long and short sound blocks: one long bar over two short bars. */
const LONG_SHORT_BLOCKS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 200 90'><rect x='10' y='12' width='150' height='26' rx='5' fill='#4a8f3c' stroke='#2d5a24' stroke-width='2'/><text x='85' y='30' font-size='14' fill='#fff' text-anchor='middle' font-family='sans-serif'>ta</text><rect x='10' y='52' width='68' height='26' rx='5' fill='#e8853d' stroke='#8f4c17' stroke-width='2'/><rect x='92' y='52' width='68' height='26' rx='5' fill='#e8853d' stroke='#8f4c17' stroke-width='2'/><text x='44' y='70' font-size='14' fill='#fff' text-anchor='middle' font-family='sans-serif'>ti</text><text x='126' y='70' font-size='14' fill='#fff' text-anchor='middle' font-family='sans-serif'>ti</text></svg>`;
/** A pair of crossed wooden rhythm sticks. */
const RHYTHM_STICKS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 90 90'><g stroke='#a0692c' stroke-width='9' stroke-linecap='round'><line x1='18' y1='72' x2='72' y2='18'/><line x1='18' y1='18' x2='72' y2='72'/></g><g stroke='#7a4a1f' stroke-width='2' fill='none'><path d='M10 78 q4 -3 8 0'/><path d='M74 12 q4 -3 8 0'/></g></svg>`;

const draft: Omit<ContentPack, "review"> = {
  id: "music-k2-fall-2026",
  title: "Music · K-2 · Fall 2026",
  version: "2.0.0",
  schemaVersion: 1,
  subject: "music",
  gradeBand: "K",
  skillGraphRefs: ["ncas-music-k2"],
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
        "Full spoken and printed prompts with rhythm-notation cards on screen; learners echo with their voices, tap and drag cards, and perform their own compositions with claps.",
      supports: ["read-aloud prompt audio", "notation cards displayed beside every rhythm task"],
      responseModes: ["verbal", "selection", "manipulation", "gesture"],
    },
    SUPPORTED: {
      description:
        "Every echo and card-reading task is modeled first at half speed; patterns stay at four beats or fewer, choice sets stay at three or fewer, and a replay button repeats any call before the learner responds.",
      supports: ["half-speed modeled example before each item", "replay-the-call button", "reduced choice sets"],
      responseModes: ["verbal", "selection", "pointing"],
    },
    LOW_VERBAL: {
      description:
        "Echo tasks accept a clapped or one-word response instead of full sung phrases; card-reading prompts reduce to one symbol at a time with the symbol name spoken and printed.",
      supports: ["clapped-echo response accepted", "one-symbol-at-a-time card reading"],
      responseModes: ["single_word", "gesture", "pointing"],
    },
    NON_VERBAL: {
      description:
        "All rhythm evidence comes from tapping, dragging, or clapping — never speech: cards are enlarged tap targets, echoes are answered on a drum picture or with body percussion, and compositions are built by drag-and-drop with a playback button.",
      supports: ["tap-the-drum echo response", "drag-and-snap composition boxes with playback"],
      responseModes: ["pointing", "selection", "manipulation", "gesture"],
    },
    PRE_SYMBOLIC: {
      description:
        "Items reduce to facilitator-mediated real-object music play: rhythm sticks, a hand drum, and long/short block kits mirror the screen, and evidence is the learner's observable actions — patting back after an expectant pause, continuing a steady tap, or placing blocks in a tray.",
      supports: ["rhythm stick, drum, and block kits mirrored on screen", "expectant-pause call-and-response script"],
      responseModes: ["gesture", "manipulation"],
    },
  },
  assets: [
    {
      id: "img-card-ta-ta-titi-ta",
      kind: "inline_svg",
      src: CARD_TA_TA_TITI_TA_SVG,
      alt: "A four-beat rhythm card reading ta, ta, ti-ti, ta: single stick symbols on beats one, two, and four, and a pair of sticks joined by a beam on beat three.",
    },
    {
      id: "img-card-titi-ta",
      kind: "inline_svg",
      src: CARD_TITI_TA_SVG,
      alt: "A two-beat rhythm card reading ti-ti, ta: a pair of sticks joined by a beam, then one single stick.",
    },
    {
      id: "img-card-ta-titi",
      kind: "inline_svg",
      src: CARD_TA_TITI_SVG,
      alt: "A two-beat rhythm card reading ta, ti-ti: one single stick, then a pair of sticks joined by a beam.",
    },
    {
      id: "img-call-response",
      kind: "inline_svg",
      src: CALL_RESPONSE_SVG,
      alt: "A song leader with a music note sends a red arrow labeled call to two friends, and a blue arrow labeled response comes back from the friends to the leader.",
    },
    {
      id: "img-four-beat-grid",
      kind: "inline_svg",
      src: FOUR_BEAT_GRID_SVG,
      alt: "Four empty dashed beat boxes in a row, each with a small heart pulse above it, waiting for rhythm cards.",
    },
    {
      id: "img-long-short-blocks",
      kind: "inline_svg",
      src: LONG_SHORT_BLOCKS_SVG,
      alt: "One long green block labeled ta above two short orange blocks labeled ti and ti, showing one long sound next to two short sounds.",
    },
    {
      id: "img-rhythm-sticks",
      kind: "inline_svg",
      src: RHYTHM_STICKS_SVG,
      alt: "Two crossed wooden rhythm sticks.",
    },
  ],
  activities: [
    // ─────────────────────────── instruction ───────────────────────────
    {
      id: "music-k2-inst-01",
      title: "Call and response: my turn, your turn",
      skillId: "ncas.music.k2.perform.echo",
      type: "narration",
      phase: "instruction",
      prompt:
        "Some songs work like a friendly conversation. The leader sings the CALL — that is the musical question. Then everyone sings the RESPONSE — that is the answer. Listen: I sing 'Hel-lo, hel-lo!' That was my call. Now you sing 'Hel-lo, hel-lo!' right back — that is your response. My turn, then your turn, back and forth, like tossing a ball made of sound.",
      difficulty: "intro",
      assetRefs: ["img-call-response"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "My turn: 'Hello!' Your turn: say 'Hello!' back. One word is the whole answer.",
            responseMode: "single_word",
            supports: ["one-word call-and-response", "my-turn / your-turn picture cue"],
          },
          NON_VERBAL: {
            prompt:
              "Watch the leader light up while the call plays. When it is answer time, the two friends light up. Tap the friends every time it is their turn to answer.",
            responseMode: "pointing",
            supports: ["turn-taking highlight cue", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: sit facing the learner and play pat-a-response — pat the drum or tabletop twice as your call, then pause with open hands and wait. Any answering pat, reach, or vocalization counts as the learner's response.",
            responseMode: "gesture",
            supports: ["real drum or tabletop call-and-response", "expectant-pause waiting script"],
          },
        },
      },
    },
    {
      id: "music-k2-inst-02",
      title: "Reading rhythm cards: ta and ti-ti",
      skillId: "ncas.music.k2.create.idea",
      type: "narration",
      phase: "instruction",
      prompt:
        "Rhythm cards let us SEE sounds! One tall stick is TA — one sound that fills a whole beat. Two sticks holding hands under one roof are TI-TI — two quick sounds that share a single beat. Read this card with me while we clap: ta, ta, ti-ti, ta. See it, say it, clap it — now you can read rhythms like a musician.",
      difficulty: "intro",
      assetRefs: ["img-card-ta-ta-titi-ta"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "One stick: say 'ta'. Two sticks together: say 'ti-ti'. Read the card one symbol at a time: ta. ta. ti-ti. ta.",
            responseMode: "single_word",
            supports: ["one symbol shown at a time", "clap-along modeling"],
          },
          NON_VERBAL: {
            prompt:
              "Each symbol on the card lights up while its sound plays. Tap each symbol as it lights up, left to right.",
            responseMode: "pointing",
            supports: ["light-up card reading", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: give the learner one long stick and a pair of short sticks. Guide their hand to touch the long stick each time the card says ta and the short-stick pair for ti-ti, then fade your help and watch for independent touches.",
            responseMode: "manipulation",
            supports: ["long and short stick kit", "hand-under-hand touch guidance"],
          },
        },
      },
    },
    // ─────────────────────────── guided practice ────────────────────────
    {
      id: "music-k2-guided-01",
      title: "Echo game: first pattern",
      skillId: "ncas.music.k2.perform.echo",
      type: "voice",
      phase: "guided_practice",
      prompt:
        "Echo game! My turn first, nice and slow: ta, ti-ti, ta. Now your turn — say it back exactly the same.",
      expectedAnswer: "ta ti-ti ta|ta titi ta|ta ti ti ta",
      difficulty: "intro",
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "My turn: ta, ti-ti, ta. Your turn: clap it back — long, quick-quick, long.",
            responseMode: "gesture",
            supports: ["clapped echo accepted instead of spoken", "half-speed model with visual clap cue"],
          },
        },
      },
    },
    {
      id: "music-k2-guided-02",
      title: "How do we clap ti-ti?",
      skillId: "ncas.music.k2.create.idea",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Look at beat three of our card — two sticks joined under one roof. That is ti-ti. How do we clap ti-ti?",
      difficulty: "core",
      assetRefs: ["img-card-ta-ta-titi-ta"],
      choices: [
        { id: "two-quick", label: "Two quick claps that share one beat", correct: true },
        { id: "one-slow", label: "One slow clap that lasts two whole beats", correct: false },
        { id: "no-clap", label: "Zero claps — ti-ti means rest and stay silent", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "music-k2-guided-03",
      title: "Sticks on the steady beat",
      skillId: "ncas.music.k2.perform.steady_beat",
      type: "tap",
      phase: "guided_practice",
      prompt:
        "Pick up your rhythm sticks (two pencils work too). We tap the steady beat under our hello chant — it never speeds up and never stops, just like a ticking clock. Tap the choice that sounds like a steady beat.",
      difficulty: "core",
      assetRefs: ["img-rhythm-sticks"],
      choices: [
        { id: "even", label: "Tap… tap… tap… tap… — even, like a ticking clock", correct: true },
        {
          id: "bunched",
          label: "Tap-tap-tap, stop, TAP — bunched up with a surprise at the end",
          correct: false,
        },
        { id: "one-tap", label: "One giant tap at the very end of the chant", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Tap your sticks with the clock: tap… tap… tap… Then tap the picture of the even beat.",
            responseMode: "pointing",
            supports: ["visual pulse to tap along with", "one-word cue words"],
          },
          NON_VERBAL: {
            prompt: "Tap along with the pulsing dot — one stick tap for every pulse. Then tap the even-beat answer.",
            responseMode: "pointing",
            supports: ["pulsing visual metronome", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: place rhythm sticks in the learner's hands and tap a slow, steady beat together on the floor, hand-over-hand. Pause your help and watch — any continued tapping, rocking, or swaying with the beat is the response.",
            responseMode: "manipulation",
            supports: ["rhythm stick kit", "hand-over-hand fade-out protocol"],
          },
        },
      },
    },
    // ────────────────────────── formative checks ────────────────────────
    {
      id: "music-k2-form-01",
      title: "Check: find the quick sounds",
      skillId: "ncas.music.k2.create.idea",
      type: "multiple_choice",
      phase: "formative_check",
      prompt: "Read the card on your own: ta, ta, ti-ti, ta. Which beat holds TWO quick sounds?",
      difficulty: "core",
      assetRefs: ["img-card-ta-ta-titi-ta"],
      choices: [
        { id: "beat-3", label: "Beat three — the two joined sticks are ti-ti", correct: true },
        { id: "beat-1", label: "Beat one — cards always start with the quick sounds", correct: false },
        { id: "none", label: "No beat — a beat can only ever hold one sound", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Tap the spot on the card where two sticks hold hands under one roof.",
            responseMode: "pointing",
            supports: ["enlarged card with tappable beats", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "music-k2-form-02",
      title: "Check: echo round two",
      skillId: "ncas.music.k2.perform.echo",
      type: "voice",
      phase: "formative_check",
      prompt: "Echo check — this one starts quick, listen closely: ti-ti, ti-ti, ta. Sing or say it back.",
      expectedAnswer: "ti-ti ti-ti ta|titi titi ta|ti ti ti ti ta",
      difficulty: "core",
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Listen: ti-ti, ti-ti, ta. Clap it back: quick-quick, quick-quick, long.",
            responseMode: "gesture",
            supports: ["clapped echo accepted", "listen-again replay button"],
          },
        },
      },
    },
    {
      id: "music-k2-form-03",
      title: "Check: what did the train chant do?",
      skillId: "ncas.music.k2.respond.fast_slow",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Our train chant starts slow — 'chug… chug…' — and by the end it races: 'chug-chug-chug-chug!' What did the chant do?",
      difficulty: "core",
      choices: [
        { id: "faster", label: "It got faster and faster, like a train speeding up", correct: true },
        { id: "slower", label: "It got slower and slower, until the train fell asleep", correct: false },
        { id: "same", label: "It stayed exactly the same from start to finish", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Did the train chant get faster or slower? Say one word.",
            responseMode: "single_word",
            supports: ["two-choice picture backup", "one-word answer accepted"],
          },
        },
      },
    },
    // ────────────────────────────── reteach ─────────────────────────────
    {
      id: "music-k2-reteach-01",
      title: "Reteach: rhythms made of food words",
      skillId: "ncas.music.k2.create.idea",
      type: "narration",
      phase: "reteach",
      prompt:
        "Let's feel ta and ti-ti a brand-new way — with words we eat! Say 'pie'. One word, one bite: that is TA, the one long block. Now say 'ap-ple'. Two little bites in the same amount of time: that is TI-TI, the two short blocks. Pie, pie, ap-ple, pie — you just read a whole rhythm using food words.",
      difficulty: "intro",
      assetRefs: ["img-long-short-blocks"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Say 'pie' — that is ta. Say 'ap-ple' — that is ti-ti. Pie. Ap-ple. Pie.",
            responseMode: "single_word",
            supports: ["food-word syllable cards", "one word at a time pacing"],
          },
          NON_VERBAL: {
            prompt:
              "The long block lights up for 'pie'. The two short blocks light up for 'ap-ple'. Tap each block as it lights up.",
            responseMode: "pointing",
            supports: ["light-up block cues", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: set out one long block and two short cubes. Tap the long block once for 'pie', tap the two cubes quickly for 'ap-ple', then guide the learner's hand to do the same. Watch for the learner touching the blocks on their own.",
            responseMode: "manipulation",
            supports: ["long and short block kit", "model-then-fade guidance"],
          },
        },
      },
    },
    {
      id: "music-k2-reteach-02",
      title: "Reteach: the tiny echo",
      skillId: "ncas.music.k2.perform.echo",
      type: "narration",
      phase: "reteach",
      prompt:
        "If echoing feels tricky, we make it tiny. Rule one: when it is MY turn, your hands rest on your knees and your ears do all the work. Rule two: when it is YOUR turn, copy me like a mirror. We start with just two sounds: ta… ta. Rest… listen… now you. Listen first, copy second — that is the whole game.",
      difficulty: "intro",
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Hands on knees. Listen: ta, ta. Now you — two claps.",
            responseMode: "gesture",
            supports: ["hands-on-knees waiting cue", "two-sound starter patterns"],
          },
          NON_VERBAL: {
            prompt:
              "Hands on knees while the pattern plays. When the screen says YOUR TURN, tap the drum picture the same way: tap, tap.",
            responseMode: "pointing",
            supports: ["your-turn visual cue", "tap-the-drum response"],
          },
        },
      },
    },
    // ──────────────────────── independent practice ──────────────────────
    {
      id: "music-k2-ind-01",
      title: "Composer time: build a rhythm",
      skillId: "ncas.music.k2.create.idea",
      type: "drag_drop",
      phase: "independent_practice",
      prompt:
        "Composer time! Drag a ta card or a ti-ti card into each of the four beat boxes to build your very own rhythm. Then clap what you built.",
      difficulty: "core",
      assetRefs: ["img-four-beat-grid", "img-card-titi-ta"],
      choices: [
        { id: "card-ta", label: "ta — one long sound", value: "beat-box" },
        { id: "card-titi", label: "ti-ti — two quick sounds", value: "beat-box" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Drag a card into each of the four boxes to build your rhythm. Press play and the app claps your pattern for you.",
            responseMode: "manipulation",
            supports: ["drag-and-snap beat boxes", "playback button claps the built pattern"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: offer the long block and pairs of short cubes. Invite the learner to fill a four-well tray in any order they choose, then clap the pattern their blocks make while tapping each well.",
            responseMode: "manipulation",
            supports: ["four-well tray with block kit", "facilitator claps back the learner's arrangement"],
          },
        },
      },
    },
    {
      id: "music-k2-ind-02",
      title: "What kind of singing is that?",
      skillId: "ncas.music.k2.perform.echo",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "In the game song 'Che Che Kule', the leader sings a line and the whole circle sings the very same line right back. What kind of singing is that?",
      difficulty: "core",
      assetRefs: ["img-call-response"],
      choices: [
        {
          id: "call-response",
          label: "Call and response — the leader calls, the group answers",
          correct: true,
        },
        { id: "solo", label: "A solo — one singer performs alone from start to finish", correct: false },
        { id: "round", label: "A round — groups start the same song at different times", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "music-k2-ind-03",
      title: "Read the cards with your eyes",
      skillId: "ncas.music.k2.create.idea",
      type: "tap",
      phase: "independent_practice",
      prompt:
        "Reading time — no clapping yet, just eyes. Tap the rhythm card that shows two quick sounds FIRST and then one long sound.",
      difficulty: "core",
      assetRefs: ["img-card-titi-ta", "img-card-ta-titi", "img-card-ta-ta-titi-ta"],
      choices: [
        { id: "titi-ta", label: "The ti-ti ta card", correct: true },
        { id: "ta-titi", label: "The ta ti-ti card", correct: false },
        { id: "four-beat", label: "The ta ta ti-ti ta card", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Tap the card that says ti-ti ta.",
            responseMode: "pointing",
            supports: ["cards read aloud on touch", "one-word cue prompt"],
          },
          NON_VERBAL: {
            prompt: "Tap the card with the two joined sticks first and the single stick after.",
            responseMode: "pointing",
            supports: ["enlarged tappable cards", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "music-k2-ind-04",
      title: "Humming with the butterfly",
      skillId: "ncas.music.k2.respond.fast_slow",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "A butterfly drifts past sooo slowly, and you hum along with its floating wings. How should your humming sound?",
      difficulty: "core",
      choices: [
        { id: "slow", label: "Slow and floaty, drifting like the butterfly", correct: true },
        { id: "fast", label: "Fast and pounding, like a drum race to the finish", correct: false },
        { id: "any", label: "Any speed — humming cannot be fast or slow", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Butterfly music: fast or slow? Say one word.",
            responseMode: "single_word",
            supports: ["butterfly picture cue", "one-word answer accepted"],
          },
        },
      },
    },
    {
      id: "music-k2-ind-05",
      title: "March and count the beat",
      skillId: "ncas.music.k2.perform.steady_beat",
      type: "voice",
      phase: "independent_practice",
      evidenceClaim: { demand: "reconstruction", note: "Counting the modelled beat aloud while marching: evidences steady beat; the counting words are supplied." },
      prompt:
        "March in place and count the four steady beats of our chant out loud — one number for every step: one, two, three, four.",
      expectedAnswer: "one two three four|1 2 3 4|one, two, three, four",
      difficulty: "core",
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    // ─────────────────────────────── transfer ───────────────────────────
    {
      id: "music-k2-trans-01",
      title: "A song from your family",
      skillId: "ncas.music.k2.connect.cultures",
      type: "voice",
      phase: "transfer",
      prompt:
        "Music lives at home too! Ask someone in your family to teach you a song, chant, or clapping game they loved when they were little. Tell me its name, or share how a little bit of it goes.",
      freeForm: true,
      difficulty: "stretch",
      rubric: {
        criteria: [
          {
            id: "song-sharing",
            description: "Shares a real song, chant, or game learned from a family member",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Cannot name a song, or names one unrelated to family sharing.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Names or hums a family song with adult prompting.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Independently names or performs part of a song a family member taught them.",
              },
            ],
          },
          {
            id: "connection",
            description: "Connects the music to a person, place, or family tradition",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Shares the song with no connection to anyone." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Says who taught the song when asked directly.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Spontaneously tells who taught the song or when the family sings it.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "What song does your family sing? Say its name — one or two words is plenty.",
            responseMode: "single_word",
            supports: ["one-word song name accepted", "family-song photo prompt"],
          },
          NON_VERBAL: {
            prompt:
              "Show your family's clapping game with your hands, or invite the family member to show it together while you clap along.",
            responseMode: "gesture",
            supports: ["show-with-hands response accepted", "facilitator confirms the shared game"],
          },
        },
      },
    },
    {
      id: "music-k2-trans-02",
      title: "Rhythms on the sidewalk",
      skillId: "ncas.music.k2.create.idea",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "Your shoes make a pattern on the sidewalk: stomp, stomp, tip-tip, stomp. Which rhythm card matches your feet?",
      difficulty: "stretch",
      assetRefs: ["img-card-ta-ta-titi-ta", "img-card-titi-ta", "img-card-ta-titi"],
      choices: [
        {
          id: "match",
          label: "The ta, ta, ti-ti, ta card — long, long, quick-quick, long",
          correct: true,
        },
        { id: "short-1", label: "The ti-ti ta card — quick-quick, then long", correct: false },
        { id: "short-2", label: "The ta ti-ti card — long, then quick-quick", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Tap the card that matches your feet: stomp, stomp, tip-tip, stomp.",
            responseMode: "pointing",
            supports: ["stomp pattern replays on demand", "enlarged card targets"],
          },
        },
      },
    },
    // ─────────────────────────────── summative ──────────────────────────
    {
      id: "music-k2-summ-01",
      title: "Final composition: your own rhythm",
      skillId: "ncas.music.k2.create.idea",
      type: "drag_drop",
      phase: "summative",
      prompt:
        "Final composer challenge: build a brand-new four-beat rhythm that uses at least one ta card AND at least one ti-ti card. Fill all four boxes, then perform your rhythm with claps.",
      difficulty: "stretch",
      assetRefs: ["img-four-beat-grid"],
      choices: [
        { id: "ta-card", label: "ta card — one long sound", value: "beat-slot" },
        { id: "titi-card", label: "ti-ti card — two quick sounds", value: "beat-slot" },
      ],
      rubric: {
        criteria: [
          {
            id: "pattern-construction",
            description: "Builds a complete four-beat pattern using both note values",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Leaves boxes empty or uses only one card type after prompting.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Fills all four boxes but needs a reminder to include both ta and ti-ti.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Independently fills all four boxes with at least one ta and one ti-ti.",
              },
            ],
          },
          {
            id: "performance",
            description: "Performs the built pattern with claps that match the cards",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Claps do not correspond to the cards in the boxes.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Claps the pattern correctly after one modeled playback.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Claps their own pattern accurately on the first try, quick sounds paired.",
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
              "Drag cards to fill all four boxes — use at least one ta and one ti-ti. Then tap each box in order while the app claps your rhythm out loud.",
            responseMode: "manipulation",
            supports: ["drag-and-snap boxes", "tap-to-play performance mode"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: invite the learner to fill the four-well tray with any mix of long blocks and short-cube pairs. Clap whatever they build while tapping each well, and photograph the tray as the work sample.",
            responseMode: "manipulation",
            supports: ["four-well tray and block kit", "photographed work sample for the portfolio"],
          },
        },
      },
    },
    {
      id: "music-k2-summ-02",
      title: "The longest echo",
      skillId: "ncas.music.k2.perform.echo",
      type: "voice",
      phase: "summative",
      evidenceClaim: { demand: "reconstruction", note: "Echo of a modelled rhythm: evidences pattern reproduction (the echo construct), not independent composition." },
      prompt:
        "The longest echo of the whole unit — ready? Listen: ta, ti-ti, ti-ti, ta. Sing or say it back exactly.",
      expectedAnswer: "ta ti-ti ti-ti ta|ta titi titi ta|ta ti ti ti ti ta",
      difficulty: "stretch",
      rubric: {
        criteria: [
          {
            id: "echo-accuracy",
            description: "Reproduces the four-beat pattern with sounds in the right order",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Echo has extra, missing, or reordered sounds even after a replay.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Echoes accurately after one replay or with the pattern chunked in halves.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Echoes all four beats accurately on the first hearing.",
              },
            ],
          },
          {
            id: "steady-tempo",
            description: "Keeps the echo at the same speed as the call",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Echo rushes, drags, or stalls between sounds." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Echo keeps a mostly even speed with one hesitation.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Echo flows at the call's speed with quick sounds evenly paired.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Listen: long, quick-quick, quick-quick, long. Clap it back.",
            responseMode: "gesture",
            supports: ["clapped echo accepted", "half-speed replay button"],
          },
        },
      },
    },
    {
      id: "music-k2-summ-03",
      title: "Music from Mei's family",
      skillId: "ncas.music.k2.connect.cultures",
      type: "multiple_choice",
      phase: "summative",
      prompt:
        "Mei's grandmother taught her a New Year song in Cantonese, and today Mei teaches it to the class. What is Mei sharing with us?",
      difficulty: "stretch",
      choices: [
        { id: "culture", label: "Music from her family and its culture", correct: true },
        { id: "invented", label: "A song she invented all by herself this morning", correct: false },
        { id: "rule", label: "A rule that every family must sing the same songs", correct: false },
      ],
      rubric: {
        criteria: [
          {
            id: "cultural-connection",
            description: "Explains that songs can come from and belong to families and cultures",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Chooses incorrectly or cannot say where Mei's song comes from.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Chooses correctly and names the grandmother when prompted.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Chooses correctly and explains the song travels from family to classroom.",
              },
            ],
          },
          {
            id: "respectful-response",
            description: "Responds to another culture's music with interest and respect (follow-up turn)",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Dismisses or ignores the shared song.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Listens attentively when reminded of listening expectations.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Listens attentively and asks a question or shares a kind observation.",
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

export const musicK2Fall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Board",
  reviewedAt: "2026-07-01T00:00:00Z",
  standards: [
    "ncas.music.k2.create.idea",
    "ncas.music.k2.perform.steady_beat",
    "ncas.music.k2.perform.echo",
    "ncas.music.k2.respond.fast_slow",
    "ncas.music.k2.connect.cultures",
  ],
  releaseNotes:
    "Version 2.0.0: replaces the 7-activity starter with a complete second-semester instructional sequence (instruction, guided practice, formative checks, reteaching, independent practice, transfer, summative evidence) focused on rhythm-pattern literacy (ta / ti-ti notation cards), call-and-response echo performance, original four-beat composition, and family/culture song connections — complementing music-k-fall-2026's steady-beat and dynamics focus. Adds five-level adaptations with authored low-communication variants, rubrics for constructed-response evidence, and seven checksum-verified inline-SVG notation and diagram assets.",
});
