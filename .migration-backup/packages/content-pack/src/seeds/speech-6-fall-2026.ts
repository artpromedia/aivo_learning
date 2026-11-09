/**
 * Speech and Language, Grade 6 — Fall 2026.
 *
 * Complete authored instructional sequence anchored on ASHA school-age
 * skills from `@aivo/skill-graphs/seeds/asha-speech-school-age`, pitched a
 * full register above the grade-3 pack: the frame is a middle-school
 * podcast club, and the targets are the skills sixth graders actually need
 * on mic and in the hallway — fluency-enhancing strategies (easy onset,
 * light contact, phrase-and-pause), figurative language in ads and pep
 * talks, complex sentences with subordinate clauses, cohesive transitions
 * across a whole argument, tuning a message to the listener (kindergartner
 * vs. principal), quick-fire AAC in peer banter, and self-advocating for
 * the communication supports that work.
 *
 * LOW_VERBAL variants compress speaking targets to key words and
 * connector choices; NON_VERBAL variants run on tapping, card-sorting, and
 * the peer chat board; PRE_SYMBOLIC variants are facilitator-mediated
 * rhythm, switch-activation, and real-choice routines with observable
 * responses.
 */
import type { ContentPack } from "../types.js";
import { sealAuthoredPack } from "../digest.js";

const ONSET_GRAPH_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 230 130'><line x1='20' y1='110' x2='220' y2='110' stroke='#666' stroke-width='2'/><line x1='20' y1='110' x2='20' y2='18' stroke='#666' stroke-width='2'/><text x='210' y='124' font-size='10' fill='#666'>time</text><text x='6' y='16' font-size='10' fill='#666'>voice</text><path d='M30 108 C 60 106 74 74 108 62' fill='none' stroke='#2e8b57' stroke-width='3'/><text x='60' y='52' font-size='11' fill='#2e8b57'>easy start</text><path d='M150 110 v-62 h44' fill='none' stroke='#d9534f' stroke-width='3'/><text x='158' y='36' font-size='11' fill='#d9534f'>hard start</text></svg>`;
const IDIOM_PANELS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 260 130'><text x='130' y='16' font-size='12' text-anchor='middle' fill='#333'>HIT THE BOOKS</text><rect x='6' y='24' width='120' height='96' rx='6' fill='#fff' stroke='#d9534f' stroke-width='2'/><text x='66' y='40' font-size='10' text-anchor='middle' fill='#d9534f'>what it sounds like</text><rect x='30' y='78' width='44' height='28' fill='#7fb3d5' stroke='#34608a' stroke-width='2'/><line x1='30' y1='86' x2='74' y2='86' stroke='#34608a'/><circle cx='88' cy='64' r='12' fill='#e05252' stroke='#932222' stroke-width='2'/><rect x='94' y='52' width='12' height='9' rx='3' fill='#932222'/><polygon points='72,74 64,70 70,80 62,78 68,86' fill='#e0a800'/><rect x='106' y='24' width='0' height='0'/><rect x='134' y='24' width='120' height='96' rx='6' fill='#fff' stroke='#2e8b57' stroke-width='2'/><text x='194' y='40' font-size='10' text-anchor='middle' fill='#2e8b57'>what it means</text><line x1='146' y1='106' x2='242' y2='106' stroke='#8a5a3b' stroke-width='3'/><circle cx='170' cy='62' r='9' fill='#fcd7a1' stroke='#c8956c'/><path d='M162 84 q8 -12 16 0' fill='#7fb3d5' stroke='#34608a'/><path d='M188 92 l16 -8 l16 8 l-16 4 Z' fill='#fff' stroke='#555' stroke-width='2'/><line x1='204' y1='84' x2='204' y2='96' stroke='#555'/><path d='M228 66 l8 -10 h6 l-8 12 Z' fill='#f7d154' stroke='#a67c00'/><text x='194' y='118' font-size='9' text-anchor='middle' fill='#666'>studying hard</text></svg>`;
const TRANSITION_SIGNS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 270 130'><line x1='34' y1='58' x2='34' y2='112' stroke='#8a5a3b' stroke-width='3'/><rect x='8' y='22' width='52' height='34' rx='6' fill='#2e8b57'/><text x='34' y='43' font-size='11' fill='#fff' text-anchor='middle'>First</text><line x1='100' y1='66' x2='100' y2='112' stroke='#8a5a3b' stroke-width='3'/><polygon points='100,14 132,46 100,78 68,46' fill='#f7d154' stroke='#a67c00' stroke-width='2'/><path d='M92 52 v-10 a8 8 0 0 1 16 0 v6' fill='none' stroke='#a67c00' stroke-width='2'/><polygon points='108,50 104,42 113,43' fill='#a67c00'/><text x='100' y='34' font-size='8' text-anchor='middle' fill='#5a4500'>However</text><line x1='170' y1='70' x2='170' y2='112' stroke='#8a5a3b' stroke-width='3'/><circle cx='170' cy='44' r='27' fill='#336699'/><circle cx='164' cy='38' r='8' fill='none' stroke='#fff' stroke-width='2'/><line x1='170' y1='44' x2='178' y2='52' stroke='#fff' stroke-width='2'/><text x='170' y='63' font-size='7' fill='#fff' text-anchor='middle'>For example</text><line x1='222' y1='26' x2='222' y2='112' stroke='#555' stroke-width='3'/><rect x='222' y='26' width='40' height='26' fill='#fff' stroke='#555'/><rect x='222' y='26' width='10' height='13' fill='#555'/><rect x='242' y='26' width='10' height='13' fill='#555'/><rect x='232' y='39' width='10' height='13' fill='#555'/><rect x='252' y='39' width='10' height='13' fill='#555'/><text x='242' y='66' font-size='9' text-anchor='middle' fill='#333'>Finally</text></svg>`;
const AAC_CHAT_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 240 160'><rect x='2' y='2' width='236' height='156' rx='10' fill='#f5f5f5' stroke='#666' stroke-width='2'/><path d='M14 14 h100 v42 h-72 l-10 10 v-10 h-18 Z' fill='#fff' stroke='#336699' stroke-width='2'/><text x='64' y='40' font-size='12' text-anchor='middle' fill='#333'>Same here</text><path d='M126 14 h100 v42 h-72 l-10 10 v-10 h-18 Z' fill='#fff' stroke='#d9534f' stroke-width='2'/><text x='176' y='40' font-size='12' text-anchor='middle' fill='#333'>No way!</text><path d='M14 84 h100 v42 h-72 l-10 10 v-10 h-18 Z' fill='#fff' stroke='#2e8b57' stroke-width='2'/><text x='64' y='110' font-size='12' text-anchor='middle' fill='#333'>Tell me more</text><path d='M126 84 h100 v42 h-72 l-10 10 v-10 h-18 Z' fill='#fff' stroke='#e0a800' stroke-width='2'/><text x='176' y='110' font-size='12' text-anchor='middle' fill='#333'>Your turn</text></svg>`;
const AUDIENCE_DIAL_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 220 140'><path d='M20 120 a90 90 0 0 1 60 -85 l14 38 a50 50 0 0 0 -34 47 Z' fill='#c3e6cb' stroke='#5a9367' stroke-width='2'/><path d='M84 33 a90 90 0 0 1 52 0 l-12 39 a50 50 0 0 0 -28 0 Z' fill='#ffe0a3' stroke='#c8956c' stroke-width='2'/><path d='M140 35 a90 90 0 0 1 60 85 l-40 0 a50 50 0 0 0 -32 -46 Z' fill='#f5c6cb' stroke='#aa3355' stroke-width='2'/><circle cx='48' cy='66' r='5' fill='#5a9367'/><path d='M43 80 q5 -7 10 0' fill='#5a9367'/><text x='48' y='96' font-size='8' text-anchor='middle' fill='#333'>little kid</text><circle cx='110' cy='52' r='6' fill='#c8956c'/><path d='M103 68 q7 -9 14 0' fill='#c8956c'/><text x='110' y='84' font-size='8' text-anchor='middle' fill='#333'>friend</text><circle cx='172' cy='66' r='6' fill='#aa3355'/><path d='M165 82 q7 -9 14 0' fill='#aa3355'/><polygon points='172,74 169,82 175,82' fill='#333'/><text x='172' y='96' font-size='8' text-anchor='middle' fill='#333'>principal</text><line x1='110' y1='120' x2='110' y2='72' stroke='#333' stroke-width='3'/><circle cx='110' cy='120' r='6' fill='#333'/><text x='110' y='136' font-size='9' text-anchor='middle' fill='#666'>match your words to your listener</text></svg>`;
const PAUSE_MAP_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 280 90'><rect x='4' y='10' width='272' height='50' rx='6' fill='#fff' stroke='#666' stroke-width='2'/><text x='14' y='40' font-size='13' fill='#333'>When I got to school</text><line x1='140' y1='20' x2='132' y2='50' stroke='#d9534f' stroke-width='3'/><text x='148' y='40' font-size='13' fill='#333'>I saw the door</text><line x1='236' y1='20' x2='228' y2='50' stroke='#d9534f' stroke-width='3'/><text x='244' y='40' font-size='13' fill='#333'>was</text><text x='14' y='56' font-size='13' fill='#333'>locked.</text><path d='M126 72 q8 -8 16 0' fill='none' stroke='#336699' stroke-width='2'/><path d='M222 72 q8 -8 16 0' fill='none' stroke='#336699' stroke-width='2'/><text x='134' y='86' font-size='9' text-anchor='middle' fill='#336699'>breathe</text><text x='230' y='86' font-size='9' text-anchor='middle' fill='#336699'>breathe</text></svg>`;

const draft: Omit<ContentPack, "review"> = {
  id: "speech-6-fall-2026",
  title: "Speech and Language · Grade 6 · Fall 2026",
  version: "2.0.0",
  schemaVersion: 1,
  subject: "speech",
  gradeBand: "6",
  skillGraphRefs: ["asha-speech-school-age"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: "2026-07-01T00:00:00Z",
  defaultAdaptations: {
    extraThinkingTimeMs: 7000,
    forceSubtitles: true,
  },
  levelAdaptations: {
    STANDARD: {
      description:
        "Prompts use an authentic middle-school register (podcast club, lunch table, class presentations) with strategy visuals on screen. Learners speak at sentence and discourse level, revise text, and sort or drag on strategy items.",
      supports: ["strategy visual (onset curve, pause map, audience dial) during every speaking task", "one worked example before each new task type"],
      responseModes: ["verbal", "selection", "manipulation"],
    },
    SUPPORTED: {
      description:
        "Every task opens with a fresh model and a named strategy cue (easy onset first, check the dial); sentences to combine or revise stay on screen while the learner works, choices are read aloud, and wait time is extended without social penalty.",
      supports: ["named strategy cue before each item", "stimulus sentences stay visible during the response", "extended wait time"],
      responseModes: ["verbal", "selection", "pointing"],
    },
    LOW_VERBAL: {
      description:
        "Discourse-level targets compress to key words and connector choices: one easy-onset word instead of a sentence, the connector alone instead of the combined sentence, one word per story slot. Selection alternatives ride alongside every spoken item.",
      supports: ["key-word and connector-only speaking targets", "selection alternative on every spoken item"],
      responseModes: ["single_word", "selection", "pointing"],
    },
    NON_VERBAL: {
      description:
        "Every item runs without speech: fluency items become breath-curve tracing and pause-slash placement, syntax and cohesion items become card sorts, and peer-conversation items run on the quick-fire chat board.",
      supports: ["peer chat board mirrored on screen for conversation items", "card-sort versions of syntax and cohesion tasks"],
      responseModes: ["selection", "pointing", "aac_symbol", "manipulation"],
    },
    PRE_SYMBOLIC: {
      description:
        "Items become facilitator-mediated rhythm, switch, and real-choice routines matched to age-respectful materials: joining a slow-vs-sudden movement rhythm, activating a single switch message to hold a turn in peer banter, and choosing between two real communication supports. Evidence is read from beat participation, switch activation, reach, and gaze.",
      supports: ["switch-activated turn-holding in real peer games", "two-object support choices with facilitator observation notes"],
      responseModes: ["gesture", "manipulation", "aac_symbol", "eye_gaze"],
    },
  },
  assets: [
    {
      id: "img-onset-graph",
      kind: "inline_svg",
      src: ONSET_GRAPH_SVG,
      alt: "A voice-over-time graph comparing two ways to start a word: a smooth green curve labeled easy start that rises gently, and a red line labeled hard start that jumps straight up.",
    },
    {
      id: "img-idiom-panels",
      kind: "inline_svg",
      src: IDIOM_PANELS_SVG,
      alt: "Two panels for the idiom hit the books: on the left, what it sounds like — a boxing glove striking a book; on the right, what it means — a student at a desk studying hard by a lamp.",
    },
    {
      id: "img-transition-signs",
      kind: "inline_svg",
      src: TRANSITION_SIGNS_SVG,
      alt: "Four transition words drawn as road signs: a green sign for First, a yellow diamond with a U-turn arrow for However, a blue circle with a magnifying glass for For example, and a checkered flag for Finally.",
    },
    {
      id: "img-aac-chat",
      kind: "inline_svg",
      src: AAC_CHAT_SVG,
      alt: "A quick-fire chat board with four speech-bubble buttons: Same here, No way!, Tell me more, and Your turn.",
    },
    {
      id: "img-audience-dial",
      kind: "inline_svg",
      src: AUDIENCE_DIAL_SVG,
      alt: "A dial with three zones showing listeners — a little kid, a friend, and a principal with a tie — a needle pointing at the friend zone, and the caption match your words to your listener.",
    },
    {
      id: "img-pause-map",
      kind: "inline_svg",
      src: PAUSE_MAP_SVG,
      alt: "A sentence marked with red pause slashes — When I got to school / I saw the door / was locked — with a small breathe curve under each slash.",
    },
  ],
  activities: [
    // ─────────────────────────── instruction ───────────────────────────
    {
      id: "speech-6-inst-01",
      title: "Easy onset: start the engine gently",
      skillId: "asha.school.flu.strategy",
      type: "narration",
      phase: "instruction",
      prompt:
        "Before you ever touch a mic, learn the smoothest trick in speech: the easy onset. A hard start slams the vocal folds together — the voice jumps out like a popped balloon, and that is exactly where speech gets stuck. An easy onset starts the air FIRST, then lets the voice fade in on top of it, like turning up a volume slider instead of flipping a switch. Try the difference on the word 'episode': hard — Episode! — versus easy — hhh-Episode, air first, voice second. Add light contact — let your lips and tongue touch softly, not press — and the whole word glides.",
      difficulty: "intro",
      assetRefs: ["img-onset-graph"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Two ways to start a word: slam, or slide. Slide with me on one word — let a little air out first, then say: easy. Just that one word, gently.",
            responseMode: "single_word",
            supports: ["one-word easy-onset target", "air-first model replayed before each try"],
          },
          NON_VERBAL: {
            prompt: "Look at the graph: the green curve rises gently, the red line jumps. Trace the green easy-start curve with your finger each time the gentle voice plays.",
            responseMode: "pointing",
            supports: ["trace-the-curve interaction", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: contrast slow and sudden with movement — glide a scarf slowly through the air, then snap it quickly. Offer the scarf and wait. Join whichever rhythm the learner starts, gradually stretching their sudden movements into slow glides while humming softly on the glides.",
            responseMode: "gesture",
            supports: ["scarf glide-versus-snap rhythm routine", "facilitator matches then stretches the learner's rhythm"],
          },
        },
      },
    },
    {
      id: "speech-6-inst-02",
      title: "The audience dial",
      skillId: "asha.school.prag.persp",
      type: "narration",
      phase: "instruction",
      prompt:
        "Strong speakers own more than one voice — they own a dial. Same message, three listeners: to a kindergartner you say, 'We make fun shows you can listen to!' To your friend: 'We drop a new episode every Friday — last one was chaos.' To the principal: 'Our club produces a weekly podcast, and we would like permission to record in the library.' The facts never changed; the words, detail, and formality moved with the listener. Before you speak, spin the dial: What does this listener already know? What do they care about? How formal do they expect me to be?",
      difficulty: "intro",
      assetRefs: ["img-audience-dial"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "One message, three listeners: kid, friend, principal. As each listener lights up on the dial, say the ONE word that fits them best: fun... chaos... permission.",
            responseMode: "single_word",
            supports: ["one signature word per audience", "dial zones light up in turn"],
          },
          NON_VERBAL: {
            prompt: "Three versions of the same message play in turn. Point to the listener on the dial — little kid, friend, or principal — that each version fits.",
            responseMode: "pointing",
            supports: ["dial zones as large pointing targets", "versions replay on request"],
          },
        },
      },
    },
    // ─────────────────────────── guided practice ────────────────────────
    {
      id: "speech-6-guided-01",
      title: "Easy onsets on air",
      skillId: "asha.school.flu.strategy",
      type: "voice",
      phase: "guided_practice",
      prompt:
        "Mic check! This tagline is loaded with vowel starts — perfect easy-onset practice. Air first, voice fading in, on every capital-letter word: 'Every Episode Opens with an Interesting Angle.' Say the whole tagline with easy onsets.",
      expectedAnswer: "every episode opens with an interesting angle|every episode opens with an interesting angle.",
      difficulty: "core",
      assetRefs: ["img-onset-graph"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "One easy-onset word at a time: hhh-Every. Now: hhh-Angle. Two gentle starts, two turns.",
            responseMode: "single_word",
            supports: ["tagline reduced to two vowel-start words", "air-first model before each word"],
          },
        },
      },
    },
    {
      id: "speech-6-guided-02",
      title: "Leave it all on the field",
      skillId: "asha.school.sem.figurative",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Your soccer coach huddles the team and says: 'Today, leave it ALL on the field.' Nobody is being asked to abandon their gear. Figurative language has a sounds-like and a means — what does the coach MEAN?",
      difficulty: "core",
      assetRefs: ["img-idiom-panels"],
      choices: [
        { id: "effort", label: "Give every bit of effort you have until the final whistle", correct: true },
        { id: "gear", label: "Drop your cleats and shin guards on the grass", correct: false },
        { id: "stay", label: "Stay on the field after everyone else goes home", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Coach says: leave it all on the field. Tap what she really means.",
            responseMode: "selection",
            supports: ["choices read aloud", "sounds-like and means panels shown side by side"],
          },
        },
      },
    },
    {
      id: "speech-6-guided-03",
      title: "Combine with although",
      skillId: "asha.school.syn.complex",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Two flat sentences: 'I practiced my speech.' 'I was still nervous.' A subordinate clause can weld them into one stronger sentence. Which combination uses ALTHOUGH correctly?",
      difficulty: "core",
      choices: [
        { id: "correct", label: "Although I practiced my speech, I was still nervous.", correct: true },
        { id: "comma", label: "I practiced my speech although, I was still nervous.", correct: false },
        { id: "fragment", label: "Although I practiced my speech. I was still nervous.", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    // ────────────────────────── formative checks ────────────────────────
    {
      id: "speech-6-form-01",
      title: "Check: pick the transition",
      skillId: "asha.school.syn.cohesion",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "You are arguing for a streaming pass on the podcast: 'My first reason is cost. ___, a monthly pass is five dollars, while single tickets are twelve.' Which road sign fits the blank?",
      difficulty: "core",
      assetRefs: ["img-transition-signs"],
      choices: [
        { id: "example", label: "For example", correct: true },
        { id: "however", label: "However", correct: false },
        { id: "finally", label: "Finally", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "The argument needs a sign in the blank: evidence is coming next. Tap the road sign that announces evidence.",
            responseMode: "selection",
            supports: ["sentence and blank stay on screen", "signs as large tap targets"],
          },
        },
      },
    },
    {
      id: "speech-6-form-02",
      title: "Check: break the ice, your words",
      skillId: "asha.school.sem.figurative",
      type: "voice",
      phase: "formative_check",
      prompt: "First meeting of a new club, and someone suggests a game to 'break the ice.' In your own words — one sentence — what does BREAK THE ICE mean?",
      expectedAnswer:
        "start a conversation|get people talking|help people feel comfortable|make people comfortable|make it less awkward|help strangers start talking|get people comfortable with each other",
      difficulty: "core",
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Break the ice means helping people start to ___. Say the one missing word.",
            responseMode: "single_word",
            evidenceClaim: { demand: "cued_formulation", note: "One missing word in a supplied frame: evidences the idiom's meaning with a cue, not a full-sentence explanation." },
            supports: ["cloze frame reduces the target to one word", "talk and chat both accepted"],
          },
        },
      },
    },
    {
      id: "speech-6-form-03",
      title: "Check: podcast pitch for a kindergartner",
      skillId: "asha.school.prag.persp",
      type: "tap",
      phase: "formative_check",
      prompt:
        "Career-day visitors are touring your club, and a kindergartner asks what you do. Spin the audience dial all the way down. Tap the version that fits THIS listener.",
      difficulty: "core",
      assetRefs: ["img-audience-dial"],
      choices: [
        { id: "kid", label: "We make fun radio shows you can listen to!", correct: true },
        { id: "formal", label: "We produce serialized audio content with editorial oversight.", correct: false },
        { id: "dismiss", label: "You would not get it — it is a middle-school thing.", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "A little kid asks about your club. Tap the words a little kid would understand.",
            responseMode: "selection",
            supports: ["choices read aloud", "dial pointing at the little-kid zone as a cue"],
          },
          NON_VERBAL: {
            prompt: "The listener is five years old. Tap the message written for five-year-old ears.",
            responseMode: "selection",
            supports: ["listener pictured beside the choices", "no spoken response required"],
          },
        },
      },
    },
    // ────────────────────────────── reteach ─────────────────────────────
    {
      id: "speech-6-reteach-01",
      title: "Reteach: phrase and pause",
      skillId: "asha.school.flu.strategy",
      type: "narration",
      phase: "reteach",
      prompt:
        "If easy onsets alone are not smoothing things out, zoom out from the word to the WHOLE sentence. Speech is not one long sprint; it is a relay with baton passes. Look at the pause map: 'When I got to school / I saw the door / was locked.' Each slash is a legal rest stop — you breathe there, on purpose, before the next phrase. Short phrases mean your air never runs out, and every phrase gets its own easy start. Sprint less, pass the baton more.",
      difficulty: "intro",
      assetRefs: ["img-pause-map"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Talk in short pieces with a breath between. Copy me, one piece at a time: When I got to school... (breathe) ...I saw the door... (breathe) ...was locked. Say any ONE piece.",
            responseMode: "single_word",
            supports: ["one phrase (or one word of it) per turn", "breath cue animated at each slash"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: build a beat-pause-beat rhythm — two drum taps, a clear stop with hands lifted, two more taps. Offer the drum and wait. Celebrate any pattern where the learner taps AND stops, however brief; the stop is the skill.",
            responseMode: "gesture",
            supports: ["beat-pause-beat drum routine", "the pause itself praised as the target behavior"],
          },
        },
      },
    },
    {
      id: "speech-6-reteach-02",
      title: "Reteach: transitions are road signs",
      skillId: "asha.school.syn.cohesion",
      type: "narration",
      phase: "reteach",
      prompt:
        "Still losing listeners between sentences? Think of your talk as a road trip where the listener is driving blind — your transition words are the only road signs they get. FIRST is the green sign at the on-ramp: we are starting. HOWEVER is the U-turn arrow: the idea is about to flip, hold on. FOR EXAMPLE is the magnifying glass: slowing down to zoom in on evidence. FINALLY is the checkered flag: last stretch, bring it home. Drop the signs and your listener misses every turn — plant one at each idea change and nobody gets lost.",
      difficulty: "intro",
      assetRefs: ["img-transition-signs"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Each road sign lights up while its job plays: starting, flipping, zooming in, finishing. Tap each sign as it lights.",
            responseMode: "pointing",
            supports: ["tap-along sign highlighting", "no spoken response required"],
          },
        },
      },
    },
    // ──────────────────────── independent practice ──────────────────────
    {
      id: "speech-6-ind-01",
      title: "Read the pause map solo",
      skillId: "asha.school.flu.strategy",
      type: "voice",
      phase: "independent_practice",
      evidenceClaim: { demand: "reconstruction", note: "Reading a supplied, phrase-mapped sentence: evidences fluency-strategy use (breath, easy onset), not formulation." },
      prompt: "Your turn at the mic, no co-host. Read the mapped sentence aloud, breathing at every slash and easing into each phrase: 'When I got to school / I saw the door / was locked.'",
      expectedAnswer: "when i got to school i saw the door was locked|when i got to school, i saw the door was locked",
      difficulty: "core",
      assetRefs: ["img-pause-map"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "One phrase only, with a gentle start: When I got to school. Breathe first, then say it.",
            responseMode: "single_word",
            supports: ["single-phrase target", "breath cue before the attempt"],
          },
        },
      },
    },
    {
      id: "speech-6-ind-02",
      title: "This phone is a rocket",
      skillId: "asha.school.sem.figurative",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt: "An ad shouts: 'This phone is a ROCKET.' The store is not selling spacecraft. What is the metaphor telling shoppers?",
      difficulty: "core",
      choices: [
        { id: "fast", label: "The phone is extremely fast", correct: true },
        { id: "fly", label: "The phone can fly", correct: false },
        { id: "shape", label: "The phone is shaped like a rocket", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "speech-6-ind-03",
      title: "Weld it with because",
      skillId: "asha.school.syn.complex",
      type: "voice",
      phase: "independent_practice",
      prompt: "Two flat sentences from the club log: 'We postponed the recording.' 'The fire alarm went off.' Weld them into ONE sentence using BECAUSE — say your combined sentence out loud.",
      expectedAnswer:
        "we postponed the recording because the fire alarm went off|because the fire alarm went off, we postponed the recording|because the fire alarm went off we postponed the recording",
      difficulty: "core",
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Which connector welds these two sentences — because, although, or while? Say just the connector.",
            responseMode: "single_word",
            evidenceClaim: { demand: "recognition", note: "Connector selection only (because / although / while): evidences choosing the causal connector, not producing the combined sentence." },
            supports: ["connector-only spoken target", "both sentences stay on screen"],
          },
        },
      },
    },
    {
      id: "speech-6-ind-04",
      title: "Plant the signs in your how-to",
      skillId: "asha.school.syn.cohesion",
      type: "drag_drop",
      phase: "independent_practice",
      prompt:
        "Your how-to segment on editing audio has three idea changes and zero signs. Drag each road sign to its slot: FIRST to the opening step, HOWEVER to the warning about deleting the wrong track, FINALLY to the wrap-up step.",
      difficulty: "core",
      assetRefs: ["img-transition-signs"],
      choices: [
        { id: "first", label: "First", value: "zone-opening-step" },
        { id: "however", label: "However", value: "zone-warning-turn" },
        { id: "finally", label: "Finally", value: "zone-wrap-up" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Drag each road sign into the speech skeleton: the opener, the warning turn, the wrap-up.",
            responseMode: "manipulation",
            supports: ["skeleton slots read aloud on touch", "snap-to-slot assistance"],
          },
        },
      },
    },
    {
      id: "speech-6-ind-05",
      title: "Quick-fire at the lunch table",
      skillId: "asha.school.aac.peer",
      type: "tap",
      phase: "independent_practice",
      prompt:
        "Lunch table, full speed. Jordan groans: 'That science test was BRUTAL.' You are on your device and the moment is now. Tap the quick-fire message that keeps the conversation rolling.",
      difficulty: "core",
      assetRefs: ["img-aac-chat"],
      choices: [
        { id: "match", label: "Same here — which part wrecked you?", correct: true },
        { id: "greet", label: "Good morning, teacher.", correct: false },
        { id: "request", label: "Please open the window.", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Jordan says the test was brutal. Tap the reply that stays in THAT conversation.",
            responseMode: "selection",
            supports: ["replies read aloud on touch", "conversation topic pictured above the board"],
          },
          NON_VERBAL: {
            prompt: "Jordan is venting about the test. Press the chat-board message that answers him and hands the turn back.",
            responseMode: "aac_symbol",
            supports: ["chat board mirrored full-screen", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: set up a real turn-taking game with a peer (passing a ball or UNO card flip) and a single switch pre-recorded with 'your turn!' Pause the game and wait; when the learner presses the switch, looks at the peer, or pushes the ball, the peer takes their turn instantly — the activation IS the conversational turn.",
            responseMode: "aac_symbol",
            supports: ["single-switch turn-holding in a real peer game", "peer responds instantly to every activation"],
          },
        },
      },
    },
    // ─────────────────────────────── transfer ───────────────────────────
    {
      id: "speech-6-trans-01",
      title: "New sub, your move",
      skillId: "asha.school.advocacy",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "Transfer the skills OFF the podcast: there is a substitute teacher today who talks fast and cold-calls. You use fluency strategies and sometimes need a beat before answering. What is the strongest self-advocacy move?",
      difficulty: "stretch",
      choices: [
        { id: "advocate", label: "Before class starts, tell the sub: I sometimes need a few extra seconds to answer — please wait for me", correct: true },
        { id: "hide", label: "Stay silent all class and hope you are never called on", correct: false },
        { id: "shrink", label: "Answer only in one-word replies so nobody notices anything", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Fast-talking sub today. Tap the move that tells them what YOU need.",
            responseMode: "selection",
            supports: ["choices read aloud", "a printable I-need card offered as the same move"],
          },
        },
      },
    },
    {
      id: "speech-6-trans-02",
      title: "One game, two listeners",
      skillId: "asha.school.prag.persp",
      type: "voice",
      phase: "transfer",
      prompt:
        "Dial challenge, outside school: explain your favorite game or app TWICE. Round one: to your five-year-old cousin. Round two: to your principal, asking to start a club for it. Same game, two totally different pitches — go.",
      freeForm: true,
      difficulty: "stretch",
      rubric: {
        criteria: [
          {
            id: "audience-shift",
            description: "The two versions genuinely differ in vocabulary, detail, and formality",
            levels: [
              { score: 1, label: "Emerging", descriptor: "The two versions are near-identical, or only volume/length changes." },
              { score: 2, label: "Developing", descriptor: "One clear shift dimension (simpler words OR more formal framing); other dimensions unchanged." },
              { score: 3, label: "Secure", descriptor: "Both versions are fitted: simple, concrete words for the child; formal purpose-driven framing for the principal." },
            ],
          },
          {
            id: "message-integrity",
            description: "Both versions stay accurate about the same game",
            levels: [
              { score: 1, label: "Emerging", descriptor: "One or both versions drift off the game or contradict each other." },
              { score: 2, label: "Developing", descriptor: "Both describe the game; minor facts wobble between versions." },
              { score: 3, label: "Secure", descriptor: "Both versions convey the same core facts, resized for the listener." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Two listeners, two single words for your game: the word you would use with a little kid, then the word you would use with the principal. Say both.",
            responseMode: "single_word",
            supports: ["one signature word per audience", "word pairs modeled first (fun/organized, cool/educational)"],
          },
          NON_VERBAL: {
            prompt: "Sort the message cards about your game into two columns: cards for the five-year-old, cards for the principal.",
            responseMode: "manipulation",
            supports: ["pre-written message cards at two registers", "columns labeled with listener pictures"],
          },
        },
      },
    },
    // ─────────────────────────────── summative ──────────────────────────
    {
      id: "speech-6-summ-01",
      title: "Record your 30-second intro",
      skillId: "asha.school.flu.strategy",
      type: "voice",
      phase: "summative",
      prompt:
        "Season finale, part one: record a 30-second podcast intro of yourself — name, one interest, one thing listeners should expect from your episodes. Deploy your full kit on purpose: easy onsets on the vowel starts, light contact, and at least two planned pause breaks.",
      freeForm: true,
      difficulty: "stretch",
      rubric: {
        criteria: [
          {
            id: "strategy-use",
            description: "Observable use of easy onset and planned pausing during the intro",
            levels: [
              { score: 1, label: "Emerging", descriptor: "No observable strategy use; hard onsets and breathless runs throughout." },
              { score: 2, label: "Developing", descriptor: "Strategies appear on some sentences or only after a self-reminder; at least one planned pause lands." },
              { score: 3, label: "Secure", descriptor: "Easy onsets and two or more planned pauses used deliberately across the intro." },
            ],
          },
          {
            id: "tension-management",
            description: "Speech stays forward-moving; moments of struggle are handled with a strategy, not pushed through",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Visible or audible pushing through blocks; no strategy applied at struggle points." },
              { score: 2, label: "Developing", descriptor: "At least one struggle point met with a slide-out, restart, or pause instead of force." },
              { score: 3, label: "Secure", descriptor: "Struggle points, if any, are consistently met with a chosen strategy and the message continues." },
            ],
          },
          {
            id: "message-structure",
            description: "The intro delivers name, interest, and expectation in an organized way",
            levels: [
              { score: 1, label: "Emerging", descriptor: "One element present; listener cannot say what the show will be." },
              { score: 2, label: "Developing", descriptor: "Two or three elements present but loosely ordered." },
              { score: 3, label: "Secure", descriptor: "All three elements in a deliberate order a listener can retell." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Short-form intro: your name with a gentle start, then one word for your favorite thing. Two easy-onset turns — that is the whole recording.",
            responseMode: "single_word",
            supports: ["two-turn intro accepted as complete", "easy-onset model before each turn"],
          },
        },
      },
    },
    {
      id: "speech-6-summ-02",
      title: "Pick the tightest revision",
      skillId: "asha.school.syn.cohesion",
      type: "multiple_choice",
      phase: "summative",
      prompt:
        "Final edit test. The raw script reads: 'Our school should start a recycling program. It saves money. Paper. The custodians already collect bins from every classroom.' Which revision connects the ideas most clearly for a listener?",
      difficulty: "stretch",
      choices: [
        {
          id: "cohesive",
          label: "Our school should start a recycling program because it would save money on paper. Also, the custodians already collect bins from every classroom, so the routine exists.",
          correct: true,
        },
        {
          id: "list",
          label: "Our school should start a recycling program. Money. Paper. Bins. Classrooms. Custodians.",
          correct: false,
        },
        {
          id: "soup",
          label: "Our school should start it, and it saves it, and they already collect it, so it would work with it.",
          correct: false,
        },
      ],
      rubric: {
        criteria: [
          {
            id: "device-recognition",
            description: "Identifies the revision whose connectors and references make relationships explicit",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Chooses the keyword list or pronoun-soup revision even after re-reading." },
              { score: 2, label: "Developing", descriptor: "Chooses the cohesive revision after hearing the options read aloud." },
              { score: 3, label: "Secure", descriptor: "Independently chooses the cohesive revision on first read." },
            ],
          },
          {
            id: "justification",
            description: "Explains WHY the winning revision holds together (follow-up talk turn)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Cannot explain, or says it sounds better without naming a feature." },
              { score: 2, label: "Developing", descriptor: "Names one feature: a connector like because, or the clear naming of custodians." },
              { score: 3, label: "Secure", descriptor: "Names both the cause/addition connectors and the unambiguous references as what guides the listener." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Three edits of the recycling script. Tap the one where every idea is connected and every 'it' has a name.",
            responseMode: "selection",
            supports: ["revisions displayed side by side with connectors highlighted", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "speech-6-summ-03",
      title: "Your communication toolkit pitch",
      skillId: "asha.school.advocacy",
      type: "voice",
      phase: "summative",
      prompt:
        "Season finale, part two — the most important pitch you will ever make is for yourself. Name TWO supports that genuinely help you communicate at school (extra wait time, a pause before presenting, your device within reach, written directions...). Then deliver ONE sentence you could actually say to a teacher to ask for them.",
      freeForm: true,
      difficulty: "stretch",
      rubric: {
        criteria: [
          {
            id: "self-knowledge",
            description: "Names supports that match the learner's real communication profile",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Cannot name a support, or names items unrelated to their communication." },
              { score: 2, label: "Developing", descriptor: "Names one genuine support, or two with facilitator suggestions." },
              { score: 3, label: "Secure", descriptor: "Independently names two supports that fit their documented needs." },
            ],
          },
          {
            id: "request-delivery",
            description: "The ask is respectful, specific, and usable with a real teacher",
            levels: [
              { score: 1, label: "Emerging", descriptor: "No ask produced, or the ask names no specific support." },
              { score: 2, label: "Developing", descriptor: "Produces a usable ask with a sentence starter or model." },
              { score: 3, label: "Secure", descriptor: "Independently delivers a specific, respectful ask a teacher could act on today." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Your toolkit in two words: say the support that helps you most (time? device? writing?), then say please-wait, show-me, or my-talker as your ask.",
            responseMode: "single_word",
            supports: ["two-word pitch accepted as complete", "support menu pictured while choosing"],
          },
          NON_VERBAL: {
            prompt: "Build your toolkit pitch on your device or card set: pick the two supports that help you most, then the ready-made ask message that requests them.",
            responseMode: "aac_symbol",
            supports: ["support symbols and ready-made ask messages preloaded", "pitch delivered by device to a real staff member"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: offer two real supports the learner knows — noise-reducing headphones and the picture schedule — one in each hand. Wait. Honor whichever the learner reaches for, looks at longest, or leans toward, and narrate it: you chose your headphones — you told me what helps. Log the choice as the self-advocacy evidence.",
            responseMode: "gesture",
            supports: ["two-real-support choice routine", "choice honored immediately and logged as the pitch"],
          },
        },
      },
    },
  ],
};

export const speech6Fall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Board",
  reviewedAt: "2026-07-01T00:00:00Z",
  standards: [
    "asha.school.flu.strategy",
    "asha.school.prag.persp",
    "asha.school.sem.figurative",
    "asha.school.syn.complex",
    "asha.school.syn.cohesion",
    "asha.school.aac.peer",
    "asha.school.advocacy",
  ],
  releaseNotes:
    "Version 2.0.0: replaces the 5-activity starter with a complete 20-activity instructional sequence in a middle-school register — fluency-enhancing strategies (easy onset, light contact, phrase-and-pause) taught and assessed on-mic, figurative language in coach talk and advertising, sentence combining with subordinate clauses, cohesive transitions across whole arguments, audience-dial perspective taking, quick-fire peer AAC, and a self-advocacy toolkit pitch — with authored LOW_VERBAL, NON_VERBAL, and PRE_SYMBOLIC variants (key-word targets, chat-board and card-sort responses, switch-activated peer turns, real-support choice routines), rubrics for all constructed-response evidence, and six checksum-verified inline-SVG strategy visuals.",
});
