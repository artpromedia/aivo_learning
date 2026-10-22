/**
 * Music, Kindergarten — Fall 2026.
 *
 * Complete authored instructional sequence anchored on `ncas-music-k2`:
 * keeping a steady beat, echoing short patterns with the rhythm words
 * ta and ti-ti, hearing fast/slow and loud/quiet, making up a pattern of
 * your own, and connecting music to family and culture. Sequence: direct
 * instruction → guided practice → independent practice with formative
 * checks → reteaching → transfer → summative evidence.
 *
 * Deliberately audio-free: musical ideas are taught through narration,
 * visual rhythm-notation cards (inline SVG stick notation for ta and
 * ti-ti), picture-based tempo/dynamics choices, voice echo turns, tap
 * items, and drag-and-drop sorting — so the pack works in cold-start and
 * no-CDN degraded states. Every asset is checksum-verified by the
 * publish floor. Every activity declares its functioning levels
 * explicitly, and every LOW_VERBAL / NON_VERBAL / PRE_SYMBOLIC claim
 * carries an authored variant.
 */
import type { ContentPack } from "../types.js";
import { sealAuthoredPack } from "../digest.js";

const BEAT_HEARTS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 260 70'><g fill='#d43'><path d='M35 55 q-22 -16 -14 -30 a11 11 0 0 1 14 -2 a11 11 0 0 1 14 2 q8 14 -14 30 z'/><path d='M100 55 q-22 -16 -14 -30 a11 11 0 0 1 14 -2 a11 11 0 0 1 14 2 q8 14 -14 30 z'/><path d='M165 55 q-22 -16 -14 -30 a11 11 0 0 1 14 -2 a11 11 0 0 1 14 2 q8 14 -14 30 z'/><path d='M230 55 q-22 -16 -14 -30 a11 11 0 0 1 14 -2 a11 11 0 0 1 14 2 q8 14 -14 30 z'/></g></svg>`;
const RHYTHM_TA_TITI_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 280 110'><rect x='3' y='3' width='274' height='104' rx='10' fill='#fffdf5' stroke='#8a6220' stroke-width='3'/><g stroke='#123' stroke-width='6' stroke-linecap='round'><line x1='40' y1='20' x2='40' y2='70'/><line x1='105' y1='20' x2='105' y2='70'/><line x1='160' y1='20' x2='160' y2='70'/><line x1='190' y1='20' x2='190' y2='70'/><line x1='160' y1='20' x2='190' y2='20'/><line x1='245' y1='20' x2='245' y2='70'/></g><text x='40' y='95' font-size='16' text-anchor='middle' fill='#333'>ta</text><text x='105' y='95' font-size='16' text-anchor='middle' fill='#333'>ta</text><text x='175' y='95' font-size='16' text-anchor='middle' fill='#333'>ti-ti</text><text x='245' y='95' font-size='16' text-anchor='middle' fill='#333'>ta</text></svg>`;
const STEADY_VS_BUMPY_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 260 110'><text x='14' y='32' font-size='16' fill='#333'>A</text><g fill='#2b6fd4'><circle cx='60' cy='27' r='11'/><circle cx='115' cy='27' r='11'/><circle cx='170' cy='27' r='11'/><circle cx='225' cy='27' r='11'/></g><text x='14' y='87' font-size='16' fill='#333'>B</text><g fill='#d46a3a'><circle cx='52' cy='82' r='11'/><circle cx='74' cy='82' r='11'/><circle cx='96' cy='82' r='11'/><circle cx='225' cy='82' r='11'/></g></svg>`;
const LOUD_QUIET_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 260 110'><g><ellipse cx='65' cy='70' rx='40' ry='16' fill='#c9986a' stroke='#6b4a2b' stroke-width='2'/><rect x='25' y='38' width='80' height='32' fill='#e8c07a' stroke='#6b4a2b' stroke-width='2'/><ellipse cx='65' cy='38' rx='40' ry='16' fill='#fdf3e3' stroke='#6b4a2b' stroke-width='2'/><g stroke='#d43' stroke-width='4' fill='none' stroke-linecap='round'><path d='M115 30 q10 10 0 20'/><path d='M128 22 q16 16 0 36'/><path d='M141 14 q22 22 0 52'/></g><text x='65' y='102' font-size='14' text-anchor='middle' fill='#333'>LOUD</text></g><g><circle cx='205' cy='58' r='13' fill='#c0c9d4' stroke='#5b6b7a' stroke-width='2'/><rect x='202' y='42' width='6' height='10' fill='#5b6b7a'/><path d='M226 50 q6 6 0 12' stroke='#2b6fd4' stroke-width='2' fill='none' stroke-linecap='round'/><text x='205' y='102' font-size='14' text-anchor='middle' fill='#333'>quiet</text></g></svg>`;
const FAST_SLOW_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 260 110'><g><ellipse cx='70' cy='55' rx='26' ry='15' fill='#e8e0d4' stroke='#8a7a62' stroke-width='2'/><circle cx='98' cy='45' r='10' fill='#e8e0d4' stroke='#8a7a62' stroke-width='2'/><path d='M94 36 q-2 -14 4 -16 q4 6 2 16' fill='#e8e0d4' stroke='#8a7a62' stroke-width='2'/><path d='M102 36 q2 -14 8 -14 q2 6 -4 15' fill='#e8e0d4' stroke='#8a7a62' stroke-width='2'/><circle cx='101' cy='44' r='1.5' fill='#123'/><circle cx='44' cy='52' r='5' fill='#fff' stroke='#8a7a62' stroke-width='2'/><g stroke='#8a7a62' stroke-width='2' stroke-linecap='round'><line x1='12' y1='45' x2='30' y2='45'/><line x1='6' y1='55' x2='26' y2='55'/><line x1='12' y1='65' x2='30' y2='65'/></g><text x='70' y='100' font-size='14' text-anchor='middle' fill='#333'>FAST</text></g><g><path d='M190 62 a16 16 0 1 1 24 -14 a10 10 0 1 1 -14 10' fill='#e3b04a' stroke='#8a6220' stroke-width='2'/><path d='M170 68 q20 10 44 0 q-4 10 -22 10 q-18 0 -22 -10 z' fill='#9a8a3a' stroke='#6b5a17' stroke-width='2'/><line x1='172' y1='62' x2='166' y2='52' stroke='#6b5a17' stroke-width='2' stroke-linecap='round'/><line x1='178' y1='60' x2='174' y2='50' stroke='#6b5a17' stroke-width='2' stroke-linecap='round'/><text x='196' y='100' font-size='14' text-anchor='middle' fill='#333'>SLOW</text></g></svg>`;
const ECHO_CARDS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 110'><g><rect x='5' y='5' width='90' height='100' rx='8' fill='#fffdf5' stroke='#2b6fd4' stroke-width='3'/><text x='50' y='28' font-size='14' text-anchor='middle' fill='#2b6fd4'>A</text><g stroke='#123' stroke-width='5' stroke-linecap='round'><line x1='28' y1='40' x2='28' y2='72'/><line x1='46' y1='40' x2='46' y2='72'/><line x1='28' y1='40' x2='46' y2='40'/><line x1='70' y1='40' x2='70' y2='72'/></g><text x='50' y='95' font-size='12' text-anchor='middle' fill='#333'>ti-ti ta</text></g><g><rect x='105' y='5' width='90' height='100' rx='8' fill='#fffdf5' stroke='#3a8a3a' stroke-width='3'/><text x='150' y='28' font-size='14' text-anchor='middle' fill='#3a8a3a'>B</text><g stroke='#123' stroke-width='5' stroke-linecap='round'><line x1='125' y1='40' x2='125' y2='72'/><line x1='155' y1='40' x2='155' y2='72'/><line x1='173' y1='40' x2='173' y2='72'/><line x1='155' y1='40' x2='173' y2='40'/></g><text x='150' y='95' font-size='12' text-anchor='middle' fill='#333'>ta ti-ti</text></g><g><rect x='205' y='5' width='90' height='100' rx='8' fill='#fffdf5' stroke='#b0326b' stroke-width='3'/><text x='250' y='28' font-size='14' text-anchor='middle' fill='#b0326b'>C</text><g stroke='#123' stroke-width='5' stroke-linecap='round'><line x1='232' y1='40' x2='232' y2='72'/><line x1='268' y1='40' x2='268' y2='72'/></g><text x='250' y='95' font-size='12' text-anchor='middle' fill='#333'>ta ta</text></g></svg>`;
const SPEEDING_ROW_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 260 110'><text x='14' y='32' font-size='16' fill='#333'>C</text><g fill='#3a8a3a'><circle cx='60' cy='27' r='11'/><circle cx='115' cy='27' r='11'/><circle cx='170' cy='27' r='11'/><circle cx='225' cy='27' r='11'/></g><text x='14' y='87' font-size='16' fill='#333'>D</text><g fill='#7757a8'><circle cx='60' cy='82' r='11'/><circle cx='120' cy='82' r='11'/><circle cx='165' cy='82' r='11'/><circle cx='195' cy='82' r='11'/><circle cx='215' cy='82' r='11'/></g></svg>`;

const draft: Omit<ContentPack, "review"> = {
  id: "music-k-fall-2026",
  title: "Music K — Fall 2026",
  version: "2.0.0",
  schemaVersion: 1,
  subject: "music",
  gradeBand: "K",
  skillGraphRefs: ["ncas-music-k2"],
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
        "Spoken prompts with visual rhythm cards and picture cues for tempo and dynamics; learners respond by chanting rhythm words, clapping and patting, tapping pictures, or dragging cards to mats.",
      supports: ["read-aloud prompt audio", "stick-notation rhythm cards beside every pattern"],
      responseModes: ["verbal", "selection", "gesture", "manipulation"],
    },
    SUPPORTED: {
      description:
        "One musical idea is taught at a time with a modeled clap or chant before every performing turn; patterns stay four beats or shorter, choice sets stay at three or fewer, and extra thinking time is always on.",
      supports: ["modeled clap or chant before each turn", "four-beat maximum patterns", "extra thinking time"],
      responseModes: ["verbal", "gesture", "selection", "pointing"],
    },
    LOW_VERBAL: {
      description:
        "Chanting turns accept clapping the pattern instead of saying it, or a single rhythm word; prompts are re-authored so the beat and the pattern can be shown with hands, not sentences.",
      supports: ["clap-instead-of-chant always accepted", "single rhythm-word answers (ta, ti-ti)"],
      responseModes: ["gesture", "single_word", "pointing"],
    },
    NON_VERBAL: {
      description:
        "All items are answerable by tapping cards and pictures, dragging cards to mats, or patting and clapping along; echo and beat evidence comes from motion and card matching, never from speech.",
      supports: ["pat-and-clap response capture", "picture cards for every tempo and dynamics word"],
      responseModes: ["gesture", "pointing", "selection", "manipulation"],
    },
    PRE_SYMBOLIC: {
      description:
        "Items reduce to facilitator-mediated instrument and movement routines: a real drum, a soft shaker, and rocking or hand-over-hand patting to the beat; beat, dynamics, and echo evidence is observed from the learner's motion, reach, and sustained engagement.",
      supports: ["real drum and shaker kit", "rocking and hand-over-hand patting routines with wait time"],
      responseModes: ["manipulation", "gesture"],
    },
  },
  assets: [
    {
      id: "img-beat-hearts",
      kind: "inline_svg",
      src: BEAT_HEARTS_SVG,
      alt: "Four red hearts in a row, evenly spaced, one for each steady beat.",
    },
    {
      id: "img-rhythm-ta-titi",
      kind: "inline_svg",
      src: RHYTHM_TA_TITI_SVG,
      alt: "A rhythm card in stick notation reading ta, ta, ti-ti, ta: two single sticks, a joined pair of sticks, and one more single stick.",
    },
    {
      id: "img-steady-vs-bumpy",
      kind: "inline_svg",
      src: STEADY_VS_BUMPY_SVG,
      alt: "Two rows of drum dots: row A has four dots evenly spaced; row B has three dots squeezed together and one far away.",
    },
    {
      id: "img-loud-quiet",
      kind: "inline_svg",
      src: LOUD_QUIET_SVG,
      alt: "A big drum with big red sound waves labeled LOUD, and a small bell with one tiny blue sound wave labeled quiet.",
    },
    {
      id: "img-fast-slow",
      kind: "inline_svg",
      src: FAST_SLOW_SVG,
      alt: "A rabbit with zooming motion lines labeled FAST, and a snail with a spiral shell labeled SLOW.",
    },
    {
      id: "img-echo-cards",
      kind: "inline_svg",
      src: ECHO_CARDS_SVG,
      alt: "Three rhythm answer cards in stick notation: card A reads ti-ti ta, card B reads ta ti-ti, and card C reads ta ta.",
    },
    {
      id: "img-speeding-row",
      kind: "inline_svg",
      src: SPEEDING_ROW_SVG,
      alt: "Two rows of drum dots: row C has four dots evenly spaced; row D has five dots that squeeze closer and closer together, like a beat speeding up.",
    },
  ],
  activities: [
    // ─────────────────────────── instruction ───────────────────────────
    {
      id: "music-k-inst-01",
      title: "The heartbeat of music",
      skillId: "ncas.music.k2.perform.steady_beat",
      type: "narration",
      phase: "instruction",
      prompt:
        "Music has a heartbeat called the STEADY BEAT. Steady means it never speeds up and never slows down — like a clock: tick, tock, tick, tock. Look at the four hearts. Pat your knees once for each heart with me: pat... pat... pat... pat. Every pat the same. That is keeping the beat!",
      difficulty: "intro",
      assetRefs: ["img-beat-hearts"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Four hearts. Pat your knees, one pat for each heart. Pat... pat... pat... pat.",
            responseMode: "gesture",
            supports: ["hearts light up one at a time to pace the pats", "no words required — patting is the answer"],
          },
          NON_VERBAL: {
            prompt: "Each heart lights up in turn. Tap or pat along with the lit heart.",
            responseMode: "gesture",
            supports: ["light-up pacing hearts", "pat-along capture, no speech needed"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: sit with the learner and pat their knees gently, one pat per lit heart, or rock together with each beat. Pause and observe any patting or rocking the learner continues on their own.",
            responseMode: "gesture",
            supports: ["hand-over-hand knee patting", "pause-and-wait for self-started motion"],
          },
        },
      },
    },
    {
      id: "music-k-inst-02",
      title: "Fast, slow, loud, quiet",
      skillId: "ncas.music.k2.respond.fast_slow",
      type: "narration",
      phase: "instruction",
      prompt:
        "Music can move and sound in different ways. FAST is how the rabbit zooms; SLOW is how the snail slides. LOUD is a big drum boom you feel in your tummy; QUIET is a tiny bell you lean in to hear. When you listen, ask two questions: is it fast or slow? Is it loud or quiet?",
      difficulty: "intro",
      assetRefs: ["img-fast-slow", "img-loud-quiet"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Rabbit: fast. Snail: slow. Big drum: loud. Little bell: quiet. Point to each picture and say its one word.",
            responseMode: "single_word",
            supports: ["one picture highlighted at a time", "single-word echo accepted"],
          },
          NON_VERBAL: {
            prompt:
              "The rabbit, snail, drum, and bell light up one at a time while their words play. Tap each picture as it lights up.",
            responseMode: "pointing",
            supports: ["tap-along highlighting", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: tap the learner's palm quickly like the rabbit, then slowly like the snail; drum loudly, then touch a soft shaker gently. Observe the learner's changing response — stilling, smiling, or reaching — to each contrast.",
            responseMode: "gesture",
            supports: ["real drum and soft shaker", "contrast-and-observe engagement protocol"],
          },
        },
      },
    },
    {
      id: "music-k-inst-03",
      title: "Echo me: ta and ti-ti",
      skillId: "ncas.music.k2.perform.echo",
      type: "narration",
      phase: "instruction",
      prompt:
        "An ECHO copies exactly what it hears — same sounds, same order, nothing added. Musicians write rhythms with two little words: TA is one sound on a beat, and TI-TI is two quick sounds on one beat. Read the card with me, clapping as we say it: ta... ta... ti-ti... ta. Now you are reading music!",
      difficulty: "intro",
      assetRefs: ["img-rhythm-ta-titi"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Ta is one clap. Ti-ti is two quick claps. Clap the card with me: clap... clap... quick-quick... clap.",
            responseMode: "gesture",
            supports: ["clap-instead-of-chant accepted", "card symbols light up as they are clapped"],
          },
          NON_VERBAL: {
            prompt:
              "Watch the card: each stick lights up in turn. Tap once for every single stick, and tap twice quickly for the joined pair.",
            responseMode: "gesture",
            supports: ["light-up stick pacing", "tap capture instead of speech"],
          },
        },
      },
    },
    // ─────────────────────────── guided practice ────────────────────────
    {
      id: "music-k-guided-01",
      title: "Which row keeps the beat?",
      skillId: "ncas.music.k2.perform.steady_beat",
      type: "tap",
      phase: "guided_practice",
      prompt:
        "Look with your musician eyes. In one row the drum dots are spread out evenly — pat, pat, pat, pat. In the other row they bunch up and then wait. Tap the row that shows a STEADY beat.",
      difficulty: "core",
      assetRefs: ["img-steady-vs-bumpy"],
      choices: [
        { id: "row-a", label: "Row A — the evenly spaced dots", correct: true },
        { id: "row-b", label: "Row B — the bunched-up dots", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Tap the row where the dots are even.",
            responseMode: "pointing",
            supports: ["one-word prompt audio", "rows read aloud as pat patterns on touch"],
          },
          NON_VERBAL: {
            prompt: "Tap the dot row that matches the clock symbol: tick, tock, always even.",
            responseMode: "pointing",
            supports: ["clock symbol as the steady cue", "each row is one large tap target"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: pat a steady beat on the learner's palm, then a bumpy stop-and-start pattern. Return to the steady beat and observe which pattern the learner relaxes into or keeps patting with you.",
            responseMode: "gesture",
            supports: ["palm-patting contrast routine", "engagement observation between patterns"],
          },
        },
      },
    },
    {
      id: "music-k-guided-02",
      title: "Echo the rhythm card",
      skillId: "ncas.music.k2.perform.echo",
      type: "voice",
      phase: "guided_practice",
      prompt:
        "Let's echo together. I read the card: ta, ta, ti-ti, ta. Now it is your turn — say it back exactly the same: ta, ta, ti-ti, ta.",
      expectedAnswer: "ta ta ti-ti ta|ta ta ti ti ta",
      difficulty: "core",
      assetRefs: ["img-rhythm-ta-titi"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Clap the card back to me instead of saying it: clap, clap, quick-quick, clap.",
            responseMode: "gesture",
            supports: ["clap echo accepted in place of chanting", "card sticks light up to pace the claps"],
          },
        },
      },
    },
    {
      id: "music-k-guided-03",
      title: "March like the giant",
      skillId: "ncas.music.k2.respond.fast_slow",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "We are marching like giants today — big, heavy, slooow stomps. Look at the animal pictures. Which animal moves the way our giant stomps sound?",
      difficulty: "core",
      assetRefs: ["img-fast-slow"],
      choices: [
        { id: "snail", label: "The snail — it slides along slowly", correct: true },
        { id: "rabbit", label: "The rabbit — it zooms and hops fast", correct: false },
        { id: "bird", label: "A hummingbird — its wings buzz super fast", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Giant stomps are slow. Tap the animal that moves slowly like the giant.",
            responseMode: "selection",
            supports: ["animal pictures as tap targets", "stomp icon shown beside the prompt"],
          },
        },
      },
    },
    {
      id: "music-k-guided-04",
      title: "Sing to the sleepy baby",
      skillId: "ncas.music.k2.respond.fast_slow",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "We are singing a lullaby to help a sleepy baby drift off. Think about loud and quiet. How should our singing voices be?",
      difficulty: "core",
      assetRefs: ["img-loud-quiet"],
      choices: [
        { id: "quiet", label: "Quiet and gentle, like a whisper", correct: true },
        { id: "siren", label: "Loud, like a fire-truck siren", correct: false },
        { id: "cheer", label: "Shouting, like cheering at a game", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    // ────────────────────────── formative checks ────────────────────────
    {
      id: "music-k-form-01",
      title: "Check: find the exact echo",
      skillId: "ncas.music.k2.perform.echo",
      type: "tap",
      phase: "formative_check",
      prompt:
        "The leader claps this pattern: ti-ti, ta — two quick claps, then one. An echo copies EXACTLY. Tap the answer card that shows the exact echo.",
      difficulty: "core",
      assetRefs: ["img-echo-cards"],
      choices: [
        { id: "card-a", label: "Card A: ti-ti ta", correct: true },
        { id: "card-b", label: "Card B: ta ti-ti", correct: false },
        { id: "card-c", label: "Card C: ta ta", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "The leader clapped: quick-quick, clap. Tap the matching card.",
            responseMode: "pointing",
            supports: ["cards clap themselves aloud on touch", "one-word prompt audio"],
          },
          NON_VERBAL: {
            prompt: "Watch the leader's pattern flash: short-short, long. Tap the card with the same sticks.",
            responseMode: "pointing",
            supports: ["visual flash pattern instead of spoken words", "large card tap targets"],
          },
        },
      },
    },
    {
      id: "music-k-form-02",
      title: "Check: the racing-car chase",
      skillId: "ncas.music.k2.respond.fast_slow",
      type: "multiple_choice",
      phase: "formative_check",
      prompt: "A movie shows racing cars zooming around a track. The chase music is usually...",
      difficulty: "core",
      choices: [
        { id: "fast", label: "Fast, like wheels spinning", correct: true },
        { id: "slow", label: "Slow, like a snail parade", correct: false },
        { id: "silent", label: "Silent, with no sound at all", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "music-k-form-03",
      title: "Check: find the quiet sound",
      skillId: "ncas.music.k2.respond.fast_slow",
      type: "tap",
      phase: "formative_check",
      prompt:
        "Look at the two instruments and their sound waves. Big waves mean a big sound. Tap the instrument that makes the QUIET sound.",
      difficulty: "core",
      assetRefs: ["img-loud-quiet"],
      choices: [
        { id: "bell", label: "The small bell with one tiny wave", correct: true },
        { id: "drum", label: "The big drum with big waves", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Tap the quiet one.",
            responseMode: "pointing",
            supports: ["one-word prompt audio", "hush icon beside the word quiet"],
          },
          NON_VERBAL: {
            prompt: "Tap the instrument with the smallest sound waves.",
            responseMode: "pointing",
            supports: ["wave size as the visual cue", "large tap targets"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: play a big drum tap, then a feather-soft shaker shake. Say quiet and hold out both instruments; observe which one the learner reaches for or touches.",
            responseMode: "manipulation",
            supports: ["real drum and shaker contrast", "reach-and-choice observation protocol"],
          },
        },
      },
    },
    // ────────────────────────────── reteach ─────────────────────────────
    {
      id: "music-k-reteach-01",
      title: "Reteach: your heart knows the beat",
      skillId: "ncas.music.k2.perform.steady_beat",
      type: "narration",
      phase: "reteach",
      prompt:
        "If the steady beat feels tricky, you already carry one with you! Put your hand on your chest. Feel it? Thump... thump... thump. Your heart never rushes and never stops to rest. Now rock side to side like a boat, one rock per thump. Here is the secret: even when a song's WORDS wiggle fast, the BEAT underneath stays even — thump, thump, thump.",
      difficulty: "intro",
      assetRefs: ["img-beat-hearts"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Hand on chest. Feel the thump. Rock side to side with it. No words needed — just rock.",
            responseMode: "gesture",
            supports: ["rocking accepted as the response", "hearts pulse on screen to pace the rocking"],
          },
          NON_VERBAL: {
            prompt: "The hearts pulse slowly on screen. Rock or pat along with each pulse.",
            responseMode: "gesture",
            supports: ["pulsing visual pacing", "motion response capture"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: hold the learner's hand to your chest to feel your heartbeat, then rock together, one rock per beat. Pause the rocking and observe whether the learner restarts the motion.",
            responseMode: "gesture",
            supports: ["heartbeat-and-rocking co-regulation routine", "pause-and-wait for self-started rocking"],
          },
        },
      },
    },
    {
      id: "music-k-reteach-02",
      title: "Reteach: the mountain echo game",
      skillId: "ncas.music.k2.perform.echo",
      type: "narration",
      phase: "reteach",
      prompt:
        "Here is another way to think about echoes. You stand on a mountain and shout HELLO! The mountain sends back... HELLO! Never GOODBYE, never HELLO-HELLO — the mountain copies everything: same sounds, same order, same number. When you echo a clap pattern, be the mountain: give back exactly what you got.",
      difficulty: "intro",
      assetRefs: ["img-echo-cards"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Be the mountain. I clap two times. You clap two times back. Same claps, no extra.",
            responseMode: "gesture",
            supports: ["short two-clap patterns only", "clap echo accepted in place of speech"],
          },
          NON_VERBAL: {
            prompt: "Be the mountain with your hands: watch my claps flash on screen, then tap the same number back.",
            responseMode: "gesture",
            supports: ["visual clap flashes", "tap-back response capture"],
          },
        },
      },
    },
    // ──────────────────────── independent practice ──────────────────────
    {
      id: "music-k-ind-01",
      title: "Sort the sound pictures",
      skillId: "ncas.music.k2.respond.fast_slow",
      type: "drag_drop",
      phase: "independent_practice",
      prompt:
        "Sorting time, all by yourself! Drag each picture to its mat: the rabbit to the FAST mat, the snail to the SLOW mat, the big drum to the LOUD mat, and the little bell to the QUIET mat.",
      difficulty: "core",
      assetRefs: ["img-fast-slow", "img-loud-quiet"],
      choices: [
        { id: "rabbit-card", label: "The zooming rabbit", value: "mat-fast" },
        { id: "snail-card", label: "The sliding snail", value: "mat-slow" },
        { id: "drum-card", label: "The big booming drum", value: "mat-loud" },
        { id: "bell-card", label: "The tiny bell", value: "mat-quiet" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Drag each picture to its mat. Mats say their word when you touch them.",
            responseMode: "manipulation",
            supports: ["mats speak their word on touch", "one picture offered at a time"],
          },
          NON_VERBAL: {
            prompt:
              "Drag each picture to its symbol mat: zooming lines for fast, a turtle-pace icon for slow, big waves for loud, a tiny wave for quiet.",
            responseMode: "manipulation",
            supports: ["symbol mats replace word labels", "snap-to-mat assistance"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: offer the real drum and the soft shaker. Play each one, then ask for the loud one and the quiet one in turn; observe which instrument the learner hands over or reaches for each time.",
            responseMode: "manipulation",
            supports: ["real drum and shaker", "give-the-instrument observation protocol"],
          },
        },
      },
    },
    {
      id: "music-k-ind-02",
      title: "Read the card: ta ti-ti",
      skillId: "ncas.music.k2.perform.echo",
      type: "tap",
      phase: "independent_practice",
      prompt:
        "Reading practice, musician! Say this pattern quietly in your head: ta, ti-ti — one clap, then two quick claps. Now tap the answer card whose sticks say exactly that.",
      difficulty: "core",
      assetRefs: ["img-echo-cards"],
      choices: [
        { id: "card-b", label: "Card B: ta ti-ti", correct: true },
        { id: "card-a", label: "Card A: ti-ti ta", correct: false },
        { id: "card-c", label: "Card C: ta ta", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "The pattern flashes: long, short-short. Tap the card whose sticks match the flashes.",
            responseMode: "pointing",
            supports: ["flash pattern replaces spoken rhythm words", "large card tap targets"],
          },
        },
      },
    },
    {
      id: "music-k-ind-03",
      title: "Count four steady pats",
      skillId: "ncas.music.k2.perform.steady_beat",
      type: "voice",
      phase: "independent_practice",
      evidenceClaim: { demand: "reconstruction", note: "Counting the modelled beat aloud: evidences steady beat (the music construct); the counting words are supplied, so it is not language production." },
      prompt:
        "Pat your knees and count out loud with your pats, nice and even: one, two, three, four. One number for every pat — no rushing!",
      expectedAnswer: "one two three four|1 2 3 4",
      difficulty: "core",
      assetRefs: ["img-beat-hearts"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Pat your knees four times, nice and even. Counting out loud is optional.",
            responseMode: "gesture",
            supports: ["patting accepted without counting words", "hearts light up to pace the four pats"],
          },
        },
      },
    },
    {
      id: "music-k-ind-04",
      title: "Build your own rhythm",
      skillId: "ncas.music.k2.create.idea",
      type: "drag_drop",
      phase: "independent_practice",
      prompt:
        "Composer time! Drag ta cards and ti-ti cards into the four beat boxes any way YOU like — your very own pattern. Then clap your creation from left to right.",
      difficulty: "stretch",
      assetRefs: ["img-rhythm-ta-titi"],
      choices: [
        { id: "ta-card-1", label: "A ta card (one clap)", value: "beat-box-any" },
        { id: "ta-card-2", label: "Another ta card (one clap)", value: "beat-box-any" },
        { id: "titi-card-1", label: "A ti-ti card (two quick claps)", value: "beat-box-any" },
        { id: "titi-card-2", label: "Another ti-ti card (two quick claps)", value: "beat-box-any" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Drag cards into the boxes to make your pattern. Then clap it — no words needed.",
            responseMode: "manipulation",
            supports: ["clap performance accepted without chanting", "cards sound out when placed"],
          },
          NON_VERBAL: {
            prompt: "Drag ta and ti-ti cards into the boxes to build your pattern, then tap each box in order to play it.",
            responseMode: "manipulation",
            supports: ["tap-to-play boxes replace clapping", "snap-to-box assistance"],
          },
        },
      },
    },
    {
      id: "music-k-ind-05",
      title: "Grandma's rocking song",
      skillId: "ncas.music.k2.respond.fast_slow",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "Grandma hums a gentle song while rocking in her chair, so soft you scoot closer to hear. Which two words tell about her song?",
      difficulty: "core",
      choices: [
        { id: "slow-quiet", label: "Slow and quiet, like the rocking chair", correct: true },
        { id: "fast-loud", label: "Fast and loud, like a parade", correct: false },
        { id: "loud-slow", label: "Loud and slow, like giant footsteps", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    // ─────────────────────────────── transfer ───────────────────────────
    {
      id: "music-k-trans-01",
      title: "Steady beats hiding at home",
      skillId: "ncas.music.k2.perform.steady_beat",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "Steady beats hide outside of music class too! Your heart makes one when you rest. Which of these also moves like a steady beat?",
      difficulty: "stretch",
      choices: [
        { id: "clock", label: "A ticking clock: tick, tock, tick, tock", correct: true },
        { id: "sneeze", label: "A sneeze — it bursts out just once", correct: false },
        { id: "popcorn", label: "Popcorn popping — it pops whenever it wants", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "music-k-trans-02",
      title: "A song from your family",
      skillId: "ncas.music.k2.connect.cultures",
      type: "voice",
      phase: "transfer",
      prompt:
        "Music lives in every family. Ask someone at home for a song they love — from bedtime, a holiday, or when they were little. Sing or say a little bit of it, and tell who shared it with you.",
      freeForm: true,
      difficulty: "stretch",
      rubric: {
        criteria: [
          {
            id: "brings-song",
            description: "Brings back a real song from home or family",
            levels: [
              { score: 1, label: "Emerging", descriptor: "No song offered, or repeats a classroom song." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Offers a family song with adult help recalling it.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Independently sings or says part of a song learned at home.",
              },
            ],
          },
          {
            id: "names-connection",
            description: "Connects the song to a person, place, or tradition",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Cannot say where the song comes from." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Names the person who shared it when asked.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Tells who shared it and when the family sings it.",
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
              "Ask your family for a favorite song. Hum a tiny bit of it, or say just its name — one word or a hum is plenty.",
            responseMode: "single_word",
            supports: ["humming accepted in place of words", "family member may help start the tune"],
          },
        },
      },
    },
    // ─────────────────────────────── summative ──────────────────────────
    {
      id: "music-k-summ-01",
      title: "The clock drummer's row",
      skillId: "ncas.music.k2.perform.steady_beat",
      type: "tap",
      phase: "summative",
      prompt:
        "Final beat check! The clock drummer NEVER speeds up. Look at rows C and D: in one row the drum dots stay evenly spaced; in the other they squeeze closer and closer, like a beat rushing faster. Tap the row that plays like the clock drummer.",
      difficulty: "core",
      assetRefs: ["img-speeding-row"],
      choices: [
        { id: "row-c", label: "Row C — the dots stay evenly spaced", correct: true },
        { id: "row-d", label: "Row D — the dots squeeze closer and closer", correct: false },
      ],
      rubric: {
        criteria: [
          {
            id: "identifies-steady",
            description: "Identifies steadiness from the visual spacing of beats",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Picks the speeding row, or picks without looking at spacing.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Picks the steady row after tracing both rows with a finger.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Picks the steady row at once and points to the even spacing.",
              },
            ],
          },
          {
            id: "performs-steady",
            description: "Pats the chosen row's beat evenly (follow-up performance)",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Patting rushes or stalls; does not hold an even beat for four pats.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Holds an even beat for four pats with a visual pacing cue.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Holds an even beat for eight pats without a pacing cue.",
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
              "Tap the dot row that matches the clock symbol, then pat along with it while its dots light up.",
            responseMode: "pointing",
            supports: ["clock symbol as the steady cue", "light-up dots pace the follow-up patting"],
          },
        },
      },
    },
    {
      id: "music-k-summ-02",
      title: "The big echo performance",
      skillId: "ncas.music.k2.perform.echo",
      type: "voice",
      phase: "summative",
      evidenceClaim: { demand: "reconstruction", note: "Echo of a modelled rhythm: evidences pattern reproduction (the echo construct), not independent composition." },
      prompt:
        "Your echo performance! Listen to the whole pattern first: ti-ti, ti-ti, ta, ta. Now be the mountain and send it back exactly: ti-ti, ti-ti, ta, ta.",
      expectedAnswer: "ti-ti ti-ti ta ta|ti ti ti ti ta ta",
      difficulty: "stretch",
      rubric: {
        criteria: [
          {
            id: "pattern-accuracy",
            description: "Echoes the sounds in the correct order with nothing added or dropped",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Echo changes the order or the number of sounds.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Echoes correctly on the second try or with the card visible.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Echoes the full pattern exactly on the first try.",
              },
            ],
          },
          {
            id: "even-tempo",
            description: "Keeps the echo on a steady underlying beat",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Echo rushes, drags, or stops mid-pattern." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Keeps the beat with a patting or visual pacing cue.",
              },
              { score: 3, label: "Secure", descriptor: "Keeps an even beat through the whole echo unaided." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Be the mountain with your hands: clap back quick-quick, quick-quick, clap, clap.",
            responseMode: "gesture",
            supports: ["clap echo accepted in place of chanting", "pattern flashes on screen before the learner's turn"],
          },
        },
      },
    },
    {
      id: "music-k-summ-03",
      title: "The bedtime music box",
      skillId: "ncas.music.k2.respond.fast_slow",
      type: "multiple_choice",
      phase: "summative",
      prompt:
        "Last listening puzzle: a bedtime music box plays tiny, gentle notes that come slowly, one... by... one. Which two words describe the music-box song?",
      difficulty: "stretch",
      assetRefs: ["img-loud-quiet"],
      choices: [
        { id: "quiet-slow", label: "Quiet and slow", correct: true },
        { id: "loud-fast", label: "Loud and fast, like a marching band", correct: false },
        { id: "quiet-fast", label: "Quiet and fast, like buzzing bees", correct: false },
      ],
      rubric: {
        criteria: [
          {
            id: "dynamics-word",
            description: "Identifies the dynamics (loud/quiet) of a described sound",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Chooses loud for the tiny, gentle notes." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Chooses quiet after re-hearing the description with the wave pictures.",
              },
              { score: 3, label: "Secure", descriptor: "Chooses quiet immediately from the description." },
            ],
          },
          {
            id: "tempo-word",
            description: "Identifies the tempo (fast/slow) of a described sound",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Chooses fast for notes that come one by one." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Chooses slow after acting out the one-by-one notes.",
              },
              { score: 3, label: "Secure", descriptor: "Chooses slow immediately and can say why." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt:
              "The music box notes appear as tiny dots drifting slowly, far apart. Tap the picture pair that matches: small wave plus snail.",
            responseMode: "selection",
            supports: ["symbol pairs (wave size + animal) replace text choices", "drifting-dot animation shows the tempo"],
          },
        },
      },
    },
  ],
};

export const musicKFall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Board",
  reviewedAt: "2026-07-01T00:00:00Z",
  standards: [
    "ncas.music.k2.perform.steady_beat",
    "ncas.music.k2.perform.echo",
    "ncas.music.k2.respond.fast_slow",
    "ncas.music.k2.create.idea",
    "ncas.music.k2.connect.cultures",
  ],
  releaseNotes:
    "Version 2.0.0: replaces the 5-activity placeholder with a complete, audio-free kindergarten music sequence — steady beat, ta/ti-ti echo reading with visual stick-notation cards, fast/slow and loud/quiet listening choices, composing a four-beat pattern, and a family-song culture connection — instruction through summative evidence with explicit five-level adaptations, authored low-communication variants, rubrics for performance and constructed-response evidence, and seven checksum-verified inline-SVG assets.",
});
