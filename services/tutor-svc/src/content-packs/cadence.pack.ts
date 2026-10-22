/**
 * Starter content pack for Cadence (Music & Rhythm, K–2).
 *
 * Anchors: `ncas-music-k2` skills.
 *
 * Complete authored instructional sequence for the kindergarten band
 * covering all four NCAS artistic processes: keeping a steady beat,
 * reading and composing simple rhythm cards (ta = clap, rest = silent
 * beat), echoing short patterns, responding to fast/slow and loud/soft,
 * and connecting music to family and culture. Everything is taught
 * without audio-blob assets: narration models the sounds, inline-SVG
 * rhythm and beat cards carry the notation, and learners respond by
 * clapping, voicing pattern words, tapping, and dragging.
 */
import { sealAuthoredPack, type ContentPack } from "@aivo/content-pack/authoring";

const RHYTHM_4TA_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 230 64'><g fill='none' stroke='#37474f' stroke-width='3'><rect x='4' y='6' width='50' height='52' rx='6'/><rect x='61' y='6' width='50' height='52' rx='6'/><rect x='118' y='6' width='50' height='52' rx='6'/><rect x='175' y='6' width='50' height='52' rx='6'/></g><g fill='#37474f'><ellipse cx='24' cy='44' rx='8' ry='6'/><ellipse cx='81' cy='44' rx='8' ry='6'/><ellipse cx='138' cy='44' rx='8' ry='6'/><ellipse cx='195' cy='44' rx='8' ry='6'/></g><g stroke='#37474f' stroke-width='3'><line x1='31' y1='42' x2='31' y2='14'/><line x1='88' y1='42' x2='88' y2='14'/><line x1='145' y1='42' x2='145' y2='14'/><line x1='202' y1='42' x2='202' y2='14'/></g></svg>`;
const RHYTHM_TA_TA_REST_TA_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 230 64'><g fill='none' stroke='#37474f' stroke-width='3'><rect x='4' y='6' width='50' height='52' rx='6'/><rect x='61' y='6' width='50' height='52' rx='6'/><rect x='118' y='6' width='50' height='52' rx='6' stroke-dasharray='7 5'/><rect x='175' y='6' width='50' height='52' rx='6'/></g><g fill='#37474f'><ellipse cx='24' cy='44' rx='8' ry='6'/><ellipse cx='81' cy='44' rx='8' ry='6'/><ellipse cx='195' cy='44' rx='8' ry='6'/></g><g stroke='#37474f' stroke-width='3'><line x1='31' y1='42' x2='31' y2='14'/><line x1='88' y1='42' x2='88' y2='14'/><line x1='202' y1='42' x2='202' y2='14'/></g><line x1='131' y1='32' x2='155' y2='32' stroke='#c62828' stroke-width='5' stroke-linecap='round'/></svg>`;
const BEAT_DRUM_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 200 110'><ellipse cx='100' cy='30' rx='54' ry='16' fill='#ffcc80' stroke='#e65100' stroke-width='3'/><path d='M46 30 L46 66 A54 16 0 0 0 154 66 L154 30' fill='#ffb74d' stroke='#e65100' stroke-width='3'/><line x1='60' y1='36' x2='60' y2='70' stroke='#e65100' stroke-width='2'/><line x1='100' y1='42' x2='100' y2='76' stroke='#e65100' stroke-width='2'/><line x1='140' y1='36' x2='140' y2='70' stroke='#e65100' stroke-width='2'/><g fill='#1565c0'><circle cx='34' cy='98' r='7'/><circle cx='78' cy='98' r='7'/><circle cx='122' cy='98' r='7'/><circle cx='166' cy='98' r='7'/></g></svg>`;
const FAST_SLOW_DOTS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 220 90'><text x='10' y='28' font-size='12' fill='#ad1457'>fast</text><g fill='#ad1457'><circle cx='58' cy='24' r='5'/><circle cx='74' cy='24' r='5'/><circle cx='90' cy='24' r='5'/><circle cx='106' cy='24' r='5'/><circle cx='122' cy='24' r='5'/><circle cx='138' cy='24' r='5'/><circle cx='154' cy='24' r='5'/><circle cx='170' cy='24' r='5'/><circle cx='186' cy='24' r='5'/><circle cx='202' cy='24' r='5'/></g><text x='10' y='72' font-size='12' fill='#1565c0'>slow</text><g fill='#1565c0'><circle cx='70' cy='68' r='7'/><circle cx='130' cy='68' r='7'/><circle cx='190' cy='68' r='7'/></g></svg>`;
const LOUD_SOFT_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 200 100'><circle cx='55' cy='48' r='38' fill='#c62828'/><path d='M55 48 m46 -22 q10 22 0 44' fill='none' stroke='#c62828' stroke-width='4'/><text x='55' y='96' font-size='12' text-anchor='middle' fill='#c62828'>LOUD</text><circle cx='160' cy='52' r='12' fill='#90a4ae'/><text x='160' y='96' font-size='12' text-anchor='middle' fill='#607d8b'>soft</text></svg>`;
const WORLD_INSTRUMENTS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 220 110'><ellipse cx='45' cy='26' rx='30' ry='10' fill='#d7ccc8' stroke='#4e342e' stroke-width='3'/><path d='M15 26 L28 66 L38 92 L52 92 L62 66 L75 26' fill='#8d6e63' stroke='#4e342e' stroke-width='3'/><text x='45' y='106' font-size='9' text-anchor='middle' fill='#4e342e'>djembe drum</text><ellipse cx='125' cy='34' rx='16' ry='20' fill='#f9a825' stroke='#e65100' stroke-width='3'/><line x1='125' y1='54' x2='125' y2='84' stroke='#795548' stroke-width='6'/><ellipse cx='160' cy='44' rx='13' ry='16' fill='#ef5350' stroke='#b71c1c' stroke-width='3'/><line x1='160' y1='60' x2='160' y2='86' stroke='#795548' stroke-width='6'/><text x='142' y='106' font-size='9' text-anchor='middle' fill='#4e342e'>maracas</text><path d='M196 30 q14 4 12 24 l6 8 l-36 0 l6 -8 q-2 -20 12 -24' fill='#ffd54f' stroke='#f57f17' stroke-width='3'/><line x1='196' y1='30' x2='196' y2='20' stroke='#5d4037' stroke-width='4'/><circle cx='196' cy='66' r='4' fill='#5d4037'/><text x='198' y='106' font-size='9' text-anchor='middle' fill='#4e342e'>bell</text></svg>`;

const draft: Omit<ContentPack, "review"> = {
  id: "cadence-music-k2-starter",
  title: "Cadence — Music K–2 Starter",
  version: "2.0.0",
  schemaVersion: 1,
  subject: "music",
  gradeBand: "K",
  skillGraphRefs: ["ncas-music-k2"],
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
        "Rhythms are modeled in narration with pattern words (ta for a clap, rest for a silent beat) and shown on rhythm cards; learners clap, speak pattern words, tap beat visuals, and drag tiles to compose their own patterns.",
      supports: ["narrated clap-along modeling with pattern words", "rhythm-card visual beside every pattern"],
      responseModes: ["verbal", "selection", "gesture", "manipulation"],
    },
    SUPPORTED: {
      description:
        "Patterns stay at four beats with a modeled clap-through before every try; choice sets stay at three or fewer, the beat is counted aloud on-screen, and extra thinking time is always on.",
      supports: ["modeled clap-through before each pattern", "on-screen counted beat", "extra thinking time"],
      responseModes: ["gesture", "selection", "verbal"],
    },
    LOW_VERBAL: {
      description:
        "Echo and pattern items accept claps alone or one pattern word at a time — no sentences; fast/slow and loud/soft questions accept a single word or a touch on the matching card.",
      supports: ["clap-only echo responses accepted", "single-word answer stems with tappable cards"],
      responseModes: ["gesture", "single_word", "pointing"],
    },
    NON_VERBAL: {
      description:
        "All items are answerable by clapping, tapping beat dots, or dragging rhythm tiles; echo evidence comes from clapped or tapped patterns and listening evidence from touching the matching picture, never from speech.",
      supports: ["tap-the-beat-dot overlays", "drag-tile rhythm boards"],
      responseModes: ["gesture", "pointing", "manipulation", "selection"],
    },
    PRE_SYMBOLIC: {
      description:
        "Items reduce to facilitator-mediated real-sound play: patting a real drum or the learner's palms to a steady beat, feeling loud and soft on a drum head, and placing balls in cups to build a pattern. Evidence is the learner's observable patting, reaching, placing, or stilling-to-listen recorded by the facilitator.",
      supports: ["hand drum and shaker kit with co-play script", "ball-and-cup pattern-building props"],
      responseModes: ["gesture", "manipulation"],
    },
  },
  assets: [
    {
      id: "img-rhythm-4ta",
      kind: "inline_svg",
      src: RHYTHM_4TA_SVG,
      alt: "A rhythm card with four boxes in a row, each holding one quarter note: clap, clap, clap, clap.",
    },
    {
      id: "img-rhythm-ta-ta-rest-ta",
      kind: "inline_svg",
      src: RHYTHM_TA_TA_REST_TA_SVG,
      alt: "A rhythm card with four boxes: notes in the first and second boxes, a red rest dash in the dashed third box, and a note in the fourth box — clap, clap, rest, clap.",
    },
    {
      id: "img-beat-drum",
      kind: "inline_svg",
      src: BEAT_DRUM_SVG,
      alt: "An orange hand drum with four blue beat dots spaced evenly beneath it, one dot for each steady beat.",
    },
    {
      id: "img-fast-slow-dots",
      kind: "inline_svg",
      src: FAST_SLOW_DOTS_SVG,
      alt: "Two rows of beat dots: a fast row of many small dots packed close together, and a slow row of three big dots spread far apart.",
    },
    {
      id: "img-loud-soft",
      kind: "inline_svg",
      src: LOUD_SOFT_SVG,
      alt: "A big bold red circle with sound waves labeled LOUD next to a small pale grey circle labeled soft.",
    },
    {
      id: "img-world-instruments",
      kind: "inline_svg",
      src: WORLD_INSTRUMENTS_SVG,
      alt: "Three instruments played by families around the world: a djembe drum, a pair of maracas, and a golden hand bell.",
    },
  ],
  activities: [
    // ─────────────────────────── instruction ───────────────────────────
    {
      id: "cadence-music-inst-01",
      title: "The beat is music's heartbeat",
      skillId: "ncas.music.k2.perform.steady_beat",
      type: "narration",
      phase: "instruction",
      prompt:
        "Every song has a heartbeat called the steady beat. It never speeds up and never slows down — like a clock: tick, tick, tick, tick. Look at the four dots under the drum. Pat your knees one time for each dot: pat, pat, pat, pat. Same size, same wait between pats. That's a steady beat — you just played one!",
      difficulty: "intro",
      assetRefs: ["img-beat-drum"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "The beat is like a clock: tick, tick, tick, tick. Pat one time for each dot.",
            responseMode: "gesture",
            supports: ["dots light up in time to pat along", "no words needed — just pat"],
          },
          NON_VERBAL: {
            prompt: "Watch the dots light up one by one. Tap or pat each time a dot lights.",
            responseMode: "gesture",
            supports: ["light-up beat dots", "pat or tap response, no speech required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: hold the learner's hands and pat a slow steady beat together on a drum or on their knees, humming as you pat. Accept the learner's hands staying in the pat, rocking, or stilling to listen as engagement.",
            responseMode: "gesture",
            supports: ["hand drum for co-patting", "hand-over-hand steady-beat routine with humming"],
          },
        },
      },
    },
    {
      id: "cadence-music-inst-02",
      title: "Reading rhythm cards",
      skillId: "ncas.music.k2.create.idea",
      type: "narration",
      phase: "instruction",
      prompt:
        "Musicians can READ claps! On a rhythm card, each box is one beat. A box with a note means TA — one clap. An empty box with a dash means REST — hold your hands apart and stay silent for that beat. Read the card left to right, like a book. This card says: ta, ta, rest, ta — clap, clap, quiet, clap. Try reading it with me!",
      difficulty: "intro",
      assetRefs: ["img-rhythm-4ta", "img-rhythm-ta-ta-rest-ta"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Note box: clap. Empty box: quiet hands. Read the card: clap, clap, quiet, clap.",
            responseMode: "gesture",
            supports: ["boxes highlight as they are read", "clap-only reading accepted"],
          },
          NON_VERBAL: {
            prompt: "Each box glows as the card is read. Clap on the note boxes; open your hands on the empty box.",
            responseMode: "gesture",
            supports: ["glow-along card reading", "no spoken pattern words required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: set out four cups in a row; drop a ball in cups one, two, and four and leave cup three empty. Move the learner's hand along the row — pat the cups with balls, hover quietly over the empty cup. Accept guided patting and pausing as participation.",
            responseMode: "manipulation",
            supports: ["ball-and-cup rhythm row", "hand-guided pat-and-pause reading"],
          },
        },
      },
    },
    // ─────────────────────────── guided practice ────────────────────────
    {
      id: "cadence-music-guided-01",
      title: "Which drum keeps the beat?",
      skillId: "ncas.music.k2.perform.steady_beat",
      type: "tap",
      phase: "guided_practice",
      prompt:
        "Let's check our steady-beat eyes together. A steady beat looks like dots that are all the same distance apart. Tap the row of dots that shows a STEADY beat.",
      difficulty: "intro",
      assetRefs: ["img-beat-drum"],
      choices: [
        { id: "even", label: "Dots spaced evenly, the same gap between each one", correct: true },
        { id: "bunched", label: "Dots bunched up, then a big empty gap", correct: false },
        { id: "none", label: "No dots at all", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Tap the even dots — the steady beat.",
            responseMode: "pointing",
            supports: ["one-word prompt audio", "each row plays a pat animation on touch"],
          },
          NON_VERBAL: {
            prompt: "Tap the row where every dot has the same space around it.",
            responseMode: "pointing",
            supports: ["large dot-row targets", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "cadence-music-guided-02",
      title: "Echo with me: ta ta rest ta",
      skillId: "ncas.music.k2.perform.echo",
      type: "voice",
      phase: "guided_practice",
      prompt:
        "Echo time! I clap the card and you copy me like a mountain echo. My turn: clap, clap, quiet, clap. Your turn — clap it back, then SAY the pattern words: ta, ta, rest, ta.",
      expectedAnswer: "ta ta rest ta|ta, ta, rest, ta|clap clap rest clap",
      difficulty: "core",
      assetRefs: ["img-rhythm-ta-ta-rest-ta"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Copy my claps: clap, clap, quiet, clap. Just clap it back — no words needed.",
            responseMode: "gesture",
            supports: ["clap-only echo accepted", "card boxes light up with each clap heard"],
          },
        },
      },
    },
    {
      id: "cadence-music-guided-03",
      title: "Music for a sleepy baby",
      skillId: "ncas.music.k2.respond.fast_slow",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's think about how music feels. A lullaby helps a baby fall asleep. Which kind of music should a lullaby be?",
      difficulty: "core",
      assetRefs: ["img-loud-soft"],
      choices: [
        { id: "slow-soft", label: "Slow and soft, like gentle rocking", correct: true },
        { id: "fast-loud", label: "Fast and loud, like a race", correct: false },
        { id: "banging", label: "Big banging drum crashes", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    // ────────────────────────── formative checks ────────────────────────
    {
      id: "cadence-music-form-01",
      title: "Check: find the rest",
      skillId: "ncas.music.k2.create.idea",
      type: "tap",
      phase: "formative_check",
      prompt:
        "Now read on your own. This card says clap, clap, quiet, clap. Tap the box that means REST — the silent beat.",
      difficulty: "core",
      assetRefs: ["img-rhythm-ta-ta-rest-ta"],
      choices: [
        { id: "rest-box", label: "The dashed box with the red dash and no note", correct: true },
        { id: "first-box", label: "The first box with a note", correct: false },
        { id: "last-box", label: "The last box with a note", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Tap the quiet box — the rest.",
            responseMode: "pointing",
            supports: ["one-word prompt audio", "boxes play their sound (or silence) on touch"],
          },
          NON_VERBAL: {
            prompt: "Tap the empty box — the one with no note inside.",
            responseMode: "pointing",
            supports: ["large box targets", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "cadence-music-form-02",
      title: "Check: what makes a beat steady?",
      skillId: "ncas.music.k2.perform.steady_beat",
      type: "multiple_choice",
      phase: "formative_check",
      prompt: "You kept a steady beat on the drum dots. What made it STEADY?",
      difficulty: "core",
      assetRefs: ["img-beat-drum"],
      choices: [
        { id: "even-wait", label: "Every pat came after the same wait, like a ticking clock", correct: true },
        { id: "whenever", label: "The pats happened whenever I felt like it", correct: false },
        { id: "faster", label: "The pats got faster and faster every time", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "cadence-music-form-03",
      title: "Check: show me soft",
      skillId: "ncas.music.k2.respond.fast_slow",
      type: "tap",
      phase: "formative_check",
      prompt:
        "Sounds can be loud like a lion or soft like a whisper. The big bold circle stands for LOUD. Tap the circle that stands for a SOFT, quiet sound.",
      difficulty: "core",
      assetRefs: ["img-loud-soft"],
      choices: [
        { id: "small", label: "The small pale circle", correct: true },
        { id: "big", label: "The big bold circle with sound waves", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Tap soft — the small circle.",
            responseMode: "pointing",
            supports: ["one-word prompt audio", "circles demo their loudness on touch"],
          },
          NON_VERBAL: {
            prompt: "Tap the small quiet circle.",
            responseMode: "pointing",
            supports: ["large circle targets", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: play a real drum LOUD once, then whisper-soft once. Invite the learner to pat the drum softly like the second sound. Accept a gentle pat, a light touch, or leaning in to listen as the response.",
            responseMode: "gesture",
            supports: ["hand drum for loud/soft contrast", "facilitator loud-then-soft modeling protocol"],
          },
        },
      },
    },
    // ────────────────────────────── reteach ─────────────────────────────
    {
      id: "cadence-music-reteach-01",
      title: "Reteach: march the beat",
      skillId: "ncas.music.k2.perform.steady_beat",
      type: "narration",
      phase: "reteach",
      prompt:
        "If patting the beat felt wobbly, let's put the beat in our FEET instead. Stand up and march in place like a toy robot: LEFT... RIGHT... LEFT... RIGHT. A robot never hurries and never stops early — every step takes the same time. When your feet know the beat, sit down and let your hands copy what your feet just did.",
      difficulty: "intro",
      assetRefs: ["img-beat-drum"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "March like a robot: left, right, left, right. Same time for every step.",
            responseMode: "gesture",
            supports: ["footprint animation to march with", "marching response, no words"],
          },
          NON_VERBAL: {
            prompt: "March in place with the robot on screen — one step each time it steps.",
            responseMode: "gesture",
            supports: ["on-screen marching robot model", "movement response only"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: hold the learner's hands and rock or bounce together — left, right, left, right — while counting softly. Accept rocking along, bouncing, or relaxed swaying in time as participation.",
            responseMode: "gesture",
            supports: ["co-rocking steady-beat routine", "soft counting voice as the beat anchor"],
          },
        },
      },
    },
    {
      id: "cadence-music-reteach-02",
      title: "Reteach: the rest says shhh",
      skillId: "ncas.music.k2.create.idea",
      type: "narration",
      phase: "reteach",
      prompt:
        "The rest box can be sneaky, so here is a new way to feel it. When you reach an empty box, do THREE things: open your hands wide apart, whisper 'shhh', and let the quiet have its whole turn. The rest is not skipping — it is a beat of beautiful quiet, just as long as a clap. Point at each box on the card and go slow: clap... clap... shhh... clap.",
      difficulty: "intro",
      assetRefs: ["img-rhythm-ta-ta-rest-ta"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Empty box: hands open, whisper 'shhh'. Try: clap, clap, shhh, clap.",
            responseMode: "gesture",
            supports: ["slowed box-by-box highlighting", "shhh gesture accepted without the whisper"],
          },
          NON_VERBAL: {
            prompt: "Clap on the note boxes. On the empty box, open your hands wide and wait one beat.",
            responseMode: "gesture",
            supports: ["open-hands icon on the rest box", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: pat the learner's palms for each note box, and on the empty box hold their hands still and gently say 'shhh'. Accept tolerating the pause and re-joining the pats as the response.",
            responseMode: "gesture",
            supports: ["pat-and-pause hand routine", "facilitator shhh cue at each rest"],
          },
        },
      },
    },
    // ──────────────────────── independent practice ──────────────────────
    {
      id: "cadence-music-ind-01",
      title: "Echo on your own: ta rest ta ta",
      skillId: "ncas.music.k2.perform.echo",
      type: "voice",
      phase: "independent_practice",
      evidenceClaim: { demand: "reconstruction", note: "Echo of a modelled clap pattern with supplied pattern words: evidences rhythm reproduction, not composition." },
      prompt:
        "Your echo, all by yourself! Listen to my claps: clap, quiet, clap, clap. Clap it back, then say the pattern words: ta, rest, ta, ta.",
      expectedAnswer: "ta rest ta ta|ta, rest, ta, ta|clap rest clap clap",
      difficulty: "core",
      assetRefs: ["img-rhythm-4ta"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Listen: clap, quiet, clap, clap. Now clap it back.",
            responseMode: "gesture",
            supports: ["clap-only echo accepted", "pattern replays on request without penalty"],
          },
        },
      },
    },
    {
      id: "cadence-music-ind-02",
      title: "Compose your own four beats",
      skillId: "ncas.music.k2.create.idea",
      type: "drag_drop",
      phase: "independent_practice",
      prompt:
        "Be the composer! Here are four empty beat boxes. Drag a CLAP tile or a REST tile into each box to make your very own pattern — any mix you like, as long as every box gets one tile. Then clap your pattern out loud!",
      difficulty: "core",
      assetRefs: ["img-rhythm-4ta"],
      choices: [
        { id: "clap-tile-a", label: "Clap (ta)", value: "beat-box-any" },
        { id: "clap-tile-b", label: "Another clap (ta)", value: "beat-box-any" },
        { id: "rest-tile-a", label: "Rest (shhh)", value: "beat-box-any" },
        { id: "rest-tile-b", label: "Another rest (shhh)", value: "beat-box-any" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt: "Drag a clap tile or a rest tile into each of the four boxes to build your pattern, then tap play to hear it.",
            responseMode: "manipulation",
            supports: ["tap-to-play preview of the built pattern", "snap-to-box assistance"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: give the learner four cups and a bowl of soft balls. Invite them to drop a ball in some cups and leave others empty, any way they like. Then pat the cups in a row — pat where there is a ball, pause where it is empty — so the learner hears the pattern they built.",
            responseMode: "manipulation",
            supports: ["ball-and-cup composing kit", "facilitator plays back the learner's pattern"],
          },
        },
      },
    },
    {
      id: "cadence-music-ind-03",
      title: "The rabbit row and the turtle row",
      skillId: "ncas.music.k2.respond.fast_slow",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "Look at the two rows of beat dots. The top row has many dots squeezed close together — taps coming quick, quick, quick. Which word tells about the top row's music?",
      difficulty: "core",
      assetRefs: ["img-fast-slow-dots"],
      choices: [
        { id: "fast", label: "Fast", correct: true },
        { id: "slow", label: "Slow", correct: false },
        { id: "silent", label: "Silent", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Top row: dots close together. Fast or slow? Say one word.",
            responseMode: "single_word",
            supports: ["single-word answer accepted", "each row plays its tapping speed on touch"],
          },
        },
      },
    },
    {
      id: "cadence-music-ind-04",
      title: "Match the music words to their cards",
      skillId: "ncas.music.k2.perform.steady_beat",
      type: "match",
      phase: "independent_practice",
      prompt:
        "Match each music word to its picture: STEADY BEAT goes with the evenly spaced drum dots, TA goes with the box holding a note, and REST goes with the empty dashed box.",
      difficulty: "core",
      assetRefs: ["img-beat-drum", "img-rhythm-ta-ta-rest-ta"],
      choices: [
        { id: "steady", label: "Steady beat", value: "card-even-dots" },
        { id: "ta", label: "Ta (one clap)", value: "card-note-box" },
        { id: "rest", label: "Rest (silent beat)", value: "card-empty-box" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Drag each word card onto its matching picture.",
            responseMode: "manipulation",
            supports: ["word cards read aloud on touch", "snap-to-match assistance"],
          },
        },
      },
    },
    {
      id: "cadence-music-ind-05",
      title: "Grandma's song and the drum song",
      skillId: "ncas.music.k2.connect.cultures",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "Grandma hums a song from when she was little. Your friend's family plays a djembe drum song from their country. Which sentence is true?",
      difficulty: "core",
      assetRefs: ["img-world-instruments"],
      choices: [
        { id: "both-real", label: "Both are real music that families love to share", correct: true },
        { id: "radio-only", label: "Only songs from the radio are real music", correct: false },
        { id: "not-music", label: "Music from other countries is not really music", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    // ─────────────────────────────── transfer ───────────────────────────
    {
      id: "cadence-music-trans-01",
      title: "Steady beats hiding at home",
      skillId: "ncas.music.k2.perform.steady_beat",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "Steady beats hide all around your home — not just in songs! Which of these home sounds keeps a STEADY beat?",
      difficulty: "stretch",
      assetRefs: ["img-beat-drum"],
      choices: [
        { id: "clock", label: "A ticking kitchen clock — tick, tick, tick", correct: true },
        { id: "dog", label: "A dog barking whenever it wants", correct: false },
        { id: "thunder", label: "Thunder rumbling one time", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "PRE_SYMBOLIC"],
        variants: {
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: find a real steady sound at home — a ticking clock, or tap a spoon on the table steadily. Pat the learner's palm in time with it. Accept the learner stilling to listen, rocking in time, or patting along as the response.",
            responseMode: "gesture",
            supports: ["real household steady-sound hunt", "palm-patting in time with the found sound"],
          },
        },
      },
    },
    {
      id: "cadence-music-trans-02",
      title: "A song from your family",
      skillId: "ncas.music.k2.connect.cultures",
      type: "voice",
      phase: "transfer",
      prompt:
        "Every family has its own music — a birthday song, a bedtime song, a song in another language, a clapping game. Think of a song YOUR family sings. Sing or say a little bit of it, and tell me who sings it with you.",
      freeForm: true,
      difficulty: "stretch",
      assetRefs: ["img-world-instruments"],
      rubric: {
        criteria: [
          {
            id: "shares-family-music",
            description: "Shares a real song or musical game from their family or community",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Does not offer a song, or names a screen jingle with no family connection, even with prompting.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Names or hums a family song after prompts ('what do you sing at birthdays?').",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Independently sings, hums, or names a song their family shares.",
              },
            ],
          },
          {
            id: "connects-to-people",
            description: "Connects the music to the people or times it belongs to",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Cannot say who sings it or when, even when asked." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Names who sings it when asked directly ('who sings that with you?').",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Spontaneously tells who sings it and when ('Papa sings it at bedtime').",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Hum a little of a song your family sings. Then say one word: who sings it?",
            responseMode: "single_word",
            supports: ["humming accepted instead of singing words", "family photo prompt to pick the person"],
          },
        },
      },
    },
    // ─────────────────────────────── summative ──────────────────────────
    {
      id: "cadence-music-summ-01",
      title: "The grand echo: ta ta ta rest",
      skillId: "ncas.music.k2.perform.echo",
      type: "voice",
      phase: "summative",
      evidenceClaim: { demand: "reconstruction", note: "Echo of a modelled clap pattern with supplied pattern words: evidences rhythm reproduction, not composition." },
      prompt:
        "The grand echo challenge! Listen carefully — this one ends with the quiet: clap, clap, clap, quiet. Clap it back with steady beats, then say the pattern words: ta, ta, ta, rest.",
      expectedAnswer: "ta ta ta rest|ta, ta, ta, rest|clap clap clap rest",
      difficulty: "stretch",
      assetRefs: ["img-rhythm-4ta"],
      rubric: {
        criteria: [
          {
            id: "pattern-accuracy",
            description: "Echoes the pattern with claps and rest in the right places (observed performance)",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Claps a different number of sounds or puts the rest in the wrong place after two listens.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Echoes correctly on the second listen, or first time with the card in view.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Echoes claps and rest correctly on the first listen without the card.",
              },
            ],
          },
          {
            id: "steady-tempo",
            description: "Keeps the beats even while echoing (observed timing)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Claps rush together or stall; no even spacing." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Mostly even claps with one rush or stall, self-corrected.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "All beats evenly spaced, including a full-length silent rest.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Listen: clap, clap, clap, quiet. Clap it back — claps only is perfect.",
            responseMode: "gesture",
            supports: ["clap-only echo accepted", "one replay allowed without penalty"],
          },
        },
      },
    },
    {
      id: "cadence-music-summ-02",
      title: "Pick the music for teddy's nap",
      skillId: "ncas.music.k2.respond.fast_slow",
      type: "multiple_choice",
      phase: "summative",
      prompt:
        "Show what your listening ears know! Your teddy bear needs a nap. Think about fast and slow, loud and soft. Which music do you choose for teddy?",
      difficulty: "core",
      assetRefs: ["img-fast-slow-dots", "img-loud-soft"],
      choices: [
        { id: "slow-soft-hum", label: "A slow, soft humming song", correct: true },
        { id: "parade", label: "Fast, loud parade music", correct: false },
        { id: "louder", label: "Music that keeps getting louder and louder", correct: false },
      ],
      rubric: {
        criteria: [
          {
            id: "tempo-dynamics-choice",
            description: "Matches tempo and volume to the purpose (observed choice)",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Chooses fast or loud music for the nap, even after the purpose is restated.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Chooses the slow, soft music after prompting ('what helps a body rest?').",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Chooses the slow, soft music on the first ask.",
              },
            ],
          },
          {
            id: "music-words",
            description: "Uses music words — fast, slow, loud, soft — to explain the choice (follow-up turn)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "No music words; says only 'it's nice' or restates the answer." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Uses one music word when offered a stem ('is it loud or soft?').",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Uses two music words unprompted ('it's slow and soft, so teddy sleeps').",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Teddy needs a nap. Tap the picture of the right music: the small soft circle with slow dots.",
            responseMode: "selection",
            supports: ["picture-card choices instead of sentences", "large answer targets"],
          },
        },
      },
    },
    {
      id: "cadence-music-summ-03",
      title: "Make and play your rhythm card",
      skillId: "ncas.music.k2.create.idea",
      type: "draw",
      phase: "summative",
      prompt:
        "Composer's final show! Draw your own rhythm card: make four boxes in a row. In each box, draw a note for a CLAP or leave it empty with a little dash for a REST. Use at least one rest. Then read your card out loud and clap it, just like a real musician.",
      difficulty: "stretch",
      assetRefs: ["img-rhythm-ta-ta-rest-ta"],
      rubric: {
        criteria: [
          {
            id: "notation-complete",
            description: "Card shows four beat boxes, each clearly a note or a rest, with at least one rest",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Boxes missing or unreadable; claps and rests cannot be told apart.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Four boxes readable but the rest is missing or added only after a reminder.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Four clear boxes with distinct notes and at least one rest, unprompted.",
              },
            ],
          },
          {
            id: "performs-own-pattern",
            description: "Claps their own card so the claps and silences match what is drawn (observed performance)",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Performance does not match the card even with the boxes pointed to one by one.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Matches the card while an adult points to each box in turn.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Reads and claps their own card correctly, keeping the rest silent for its whole beat.",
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
              "Build your rhythm card with tiles: drag notes and at least one rest dash into the four boxes, then tap each box in order while the screen claps for you.",
            responseMode: "manipulation",
            supports: ["note and rest tile palette replaces drawing", "screen performs the pattern as the learner taps"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: set out the four cups and balls again. Invite the learner to fill any cups they choose, leaving at least one empty if they can. Pat the row back to them — pat on balls, pause on empties — and photograph the cup row as the learner's composition.",
            responseMode: "manipulation",
            supports: ["ball-and-cup composing kit", "photographed cup-row composition for the portfolio"],
          },
        },
      },
    },
  ],
};

export const cadenceStarterPack: ContentPack = sealAuthoredPack(draft, {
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
    "Version 2.0.0: replaces the 4-activity placeholder with a complete 20-activity instructional sequence across all four NCAS artistic processes — direct instruction on steady beat and rhythm-card reading, guided echo and listening work, independent composing and matching with formative checks, march-the-beat and shhh-rest reteaches, home-sounds and family-song transfer, and summative echo, listening, and composition evidence with performance rubrics. Taught entirely without audio assets via narration modeling and visual rhythm notation; adds explicit five-level adaptations with authored low-communication variants and six checksum-verified inline-SVG rhythm, beat, and instrument assets.",
});
