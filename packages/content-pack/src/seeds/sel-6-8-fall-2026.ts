/**
 * Social-Emotional Learning, grades 6-8 — Fall 2026.
 *
 * Complete authored instructional sequence anchored on `k12w1-sel-k-8`
 * (grade 6-8 skills). The arc follows one realistic through-line: Team
 * Voltage, Eastside Middle School's robotics club, in the ten days before
 * the regional showcase. A failed test run, a missed coding deadline, a
 * group chat that heats up, a late-night angry draft, and an older
 * student's push to copy another team's code carry the unit through eight
 * skills in arc order:
 *
 *   1. aivo.sel.6.four-part-stress-story — break a stress moment into what
 *      happened, body, thoughts, and what I did (camera and witness tests);
 *   2. aivo.sel.6.rate-stress-technique — test a calming technique with
 *      before/after 0-10 ratings, and know when numbers that stay high
 *      mean talking with a trusted adult;
 *   3. aivo.sel.6.three-viewpoint-analysis — see the missed deadline from
 *      Amara's, Dev's, and an observer's side;
 *   4. aivo.sel.8.raise-missed-work — raise the dropped task with the
 *      teammate first, kindly AND clearly, before the advisor;
 *   5. aivo.sel.6.cool-down-group-chat — pause, check meaning, take it off
 *      text;
 *   6. aivo.sel.8.pause-before-sending — draft it, park it, then send,
 *      soften, or scrap;
 *   7. aivo.sel.6.name-pressure-moves — name normalizing, minimizing,
 *      rushing, guilt, and flattery (in person and online);
 *   8. aivo.sel.7.spot-skew-and-delay — notice rush, mood (frustration,
 *      tiredness, excitement), and the group's lean bending a decision,
 *      and slow it down (modeled, practiced, then assessed on a new
 *      showcase-day decision).
 *
 * SEL answer keys reflect defensible best practice (facts vs. thoughts,
 * data over hunches, private-first escalation, never sharing a login),
 * not "the right feeling"; constructed-response rubrics score reasoning
 * and observable moves, and accept more than one well-reasoned call.
 * Language stays non-clinical, personal disclosure is always optional,
 * and a trusted-adult pathway (club advisor, school counselor, family) is
 * taught where stress persists, safety is involved, or someone is
 * targeted.
 *
 * Levels: STANDARD and SUPPORTED get the full scenarios (SUPPORTED with
 * chunking, worked first items, and fewer on-screen choices); LOW_VERBAL
 * answers with one word or a tap; NON_VERBAL answers every item by tap,
 * drag, or AAC; PRE_SYMBOLIC variants are facilitator scripts built on
 * real, age-respectful, choke-safe materials (squeeze ball too large to
 * mouth, weighted lap pad, noise-reducing headphones, a pause card, large
 * build-kit parts, photo cards of objects and settings from the learner's
 * own day) with the evidence to OBSERVE named in each script. They use
 * only naturally occurring moments — never a stressor the facilitator
 * creates or a planned withholding — every communication bid is honored
 * at once, photos show objects, settings, or hands (never a distressed
 * learner), and any photo kept for a portfolio needs family consent.
 */
import type { ContentPack } from "../types.js";
import { sealAuthoredPack } from "../digest.js";

const STRESS_MAP_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 320 170'><g font-family='sans-serif'><text x='160' y='15' font-size='10' font-weight='bold' text-anchor='middle' fill='#223'>Amara's stress moment: test run, 10 days out</text><rect x='6' y='24' width='150' height='66' rx='6' fill='#e6f0fa' stroke='#3a6ea5' stroke-width='2'/><text x='14' y='40' font-size='9' font-weight='bold' fill='#1d3f61'>WHAT HAPPENED</text><text x='14' y='58' font-size='8.5' fill='#222'>Robot arm froze mid-lift</text><text x='14' y='72' font-size='8.5' fill='#222'>at the test run.</text><rect x='164' y='24' width='150' height='66' rx='6' fill='#fdecea' stroke='#b5483b' stroke-width='2'/><text x='172' y='40' font-size='9' font-weight='bold' fill='#7a2a20'>MY BODY</text><text x='172' y='58' font-size='8.5' fill='#222'>Heart pounding, face hot,</text><text x='172' y='72' font-size='8.5' fill='#222'>shoulders tight.</text><rect x='6' y='98' width='150' height='66' rx='6' fill='#fdf5dc' stroke='#a07a1c' stroke-width='2'/><text x='14' y='114' font-size='9' font-weight='bold' fill='#6b5110'>MY THOUGHTS</text><text x='14' y='132' font-size='8.5' fill='#222'>‘We’re going to lose.’</text><text x='14' y='146' font-size='8.5' fill='#222'>‘It’s all my fault.’</text><rect x='164' y='98' width='150' height='66' rx='6' fill='#e8f4e6' stroke='#3f7d3a' stroke-width='2'/><text x='172' y='114' font-size='9' font-weight='bold' fill='#2b5a27'>WHAT I DID</text><text x='172' y='132' font-size='8.5' fill='#222'>Snapped at Dev and</text><text x='172' y='146' font-size='8.5' fill='#222'>walked out of the lab.</text></g></svg>`;

const TECHNIQUE_LOG_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 320 152'><g font-family='sans-serif' font-size='9' fill='#222'><text x='160' y='15' font-size='10' font-weight='bold' text-anchor='middle'>Amara's technique test log (stress 0-10)</text><rect x='6' y='24' width='308' height='20' fill='#dde6f0'/><g font-weight='bold'><text x='22' y='38' text-anchor='middle'>Run</text><text x='44' y='38'>Technique</text><text x='190' y='38' text-anchor='middle'>Before</text><text x='238' y='38' text-anchor='middle'>After</text><text x='288' y='38' text-anchor='middle'>Change</text></g><text x='22' y='60' text-anchor='middle'>1</text><text x='44' y='60'>Box breathing</text><text x='190' y='60' text-anchor='middle'>8</text><text x='238' y='60' text-anchor='middle'>5</text><text x='288' y='60' text-anchor='middle'>-3</text><rect x='6' y='66' width='308' height='20' fill='#f3f6f9'/><text x='22' y='80' text-anchor='middle'>2</text><text x='44' y='80'>Walk a lap</text><text x='190' y='80' text-anchor='middle'>7</text><text x='238' y='80' text-anchor='middle'>6</text><text x='288' y='80' text-anchor='middle'>-1</text><text x='22' y='100' text-anchor='middle'>3</text><text x='44' y='100'>Box breathing</text><text x='190' y='100' text-anchor='middle'>7</text><text x='238' y='100' text-anchor='middle'>4</text><text x='288' y='100' text-anchor='middle'>-3</text><rect x='6' y='106' width='308' height='20' fill='#f3f6f9'/><text x='22' y='120' text-anchor='middle'>4</text><text x='44' y='120'>Scroll phone</text><text x='190' y='120' text-anchor='middle'>6</text><text x='238' y='120' text-anchor='middle'>7</text><text x='288' y='120' text-anchor='middle'>+1</text><line x1='6' y1='130' x2='314' y2='130' stroke='#99a'/><text x='160' y='145' font-size='8' text-anchor='middle' fill='#555'>Rated just before a practice run, then after 5 min of the technique.</text></g></svg>`;

const THREE_SIDES_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 330 130'><g font-family='sans-serif' font-size='8' fill='#222'><text x='165' y='14' font-size='10' font-weight='bold' text-anchor='middle'>The missed arm code: three sides</text><rect x='4' y='22' width='104' height='102' rx='6' fill='#e6f0fa' stroke='#3a6ea5' stroke-width='2'/><text x='56' y='38' font-weight='bold' text-anchor='middle' fill='#1d3f61'>AMARA · captain</text><text x='10' y='58'>I promised the team</text><text x='10' y='71'>a working arm by</text><text x='10' y='84'>Monday. Now we are</text><text x='10' y='97'>behind.</text><rect x='113' y='22' width='104' height='102' rx='6' fill='#fdf5dc' stroke='#a07a1c' stroke-width='2'/><text x='165' y='38' font-weight='bold' text-anchor='middle' fill='#6b5110'>DEV · coder</text><text x='119' y='58'>A sensor bug stopped</text><text x='119' y='71'>me. I was embarrassed</text><text x='119' y='84'>to say I was stuck.</text><rect x='222' y='22' width='104' height='102' rx='6' fill='#eeeaf6' stroke='#5b4b8a' stroke-width='2'/><text x='274' y='38' font-weight='bold' text-anchor='middle' fill='#3d3166'>SOFÍA · watched</text><text x='228' y='58'>Dev went quiet in</text><text x='228' y='71'>meetings. Amara kept</text><text x='228' y='84'>checking the calendar.</text></g></svg>`;

const RAISE_LADDER_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 320 176'><g font-family='sans-serif' font-size='8' fill='#222'><text x='160' y='14' font-size='10' font-weight='bold' text-anchor='middle'>Raise it: start at the bottom rung</text><rect x='8' y='24' width='168' height='34' rx='5' fill='#fdecea' stroke='#b5483b' stroke-width='1.5'/><text x='16' y='38' font-weight='bold'>3 · Plan fell through?</text><text x='16' y='51'>Bring in Ms. Castillo (advisor).</text><rect x='8' y='66' width='168' height='34' rx='5' fill='#fdf5dc' stroke='#a07a1c' stroke-width='1.5'/><text x='16' y='80' font-weight='bold'>2 · Make a plan together,</text><text x='16' y='93'>with a time to check back.</text><rect x='8' y='108' width='168' height='34' rx='5' fill='#e8f4e6' stroke='#3f7d3a' stroke-width='1.5'/><text x='16' y='122' font-weight='bold'>1 · Teammate first:</text><text x='16' y='135'>privately and kindly.</text><g stroke='#555' stroke-width='2' fill='#555'><line x1='186' y1='134' x2='186' y2='36'/><polygon points='181,40 186,30 191,40'/></g><rect x='198' y='24' width='116' height='118' rx='6' fill='#fff' stroke='#3a6ea5' stroke-width='2'/><text x='256' y='40' font-weight='bold' text-anchor='middle' fill='#1d3f61'>OPENER FRAME</text><text x='206' y='64'>I noticed…</text><text x='212' y='76' fill='#555'>(the fact, no labels)</text><text x='206' y='96'>I’m worried because…</text><text x='212' y='108' fill='#555'>(why it matters)</text><text x='206' y='126'>What would help?</text><text x='212' y='138' fill='#555'>(then listen)</text><rect x='8' y='150' width='306' height='20' rx='4' fill='#b5483b'/><text x='161' y='164' text-anchor='middle' fill='#fff' font-weight='bold'>Safety, or someone targeted? Go to a trusted adult right away.</text></g></svg>`;

const GROUP_CHAT_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 220 210'><g font-family='sans-serif' font-size='8.5' fill='#222'><rect x='10' y='4' width='200' height='202' rx='14' fill='#f4f4f6' stroke='#333' stroke-width='3'/><rect x='13' y='7' width='194' height='24' rx='11' fill='#3a6ea5'/><text x='110' y='23' text-anchor='middle' fill='#fff' font-weight='bold'>Team Voltage · 5 members</text><text x='22' y='46' font-size='7' fill='#666'>Malik · 9:12 PM</text><rect x='20' y='50' width='150' height='18' rx='8' fill='#fff' stroke='#bbb'/><text x='28' y='62'>arm code STILL not done??</text><text x='22' y='82' font-size='7' fill='#666'>Keiko</text><rect x='20' y='86' width='160' height='18' rx='8' fill='#fff' stroke='#bbb'/><text x='28' y='98'>classic Dev. always last minute</text><text x='22' y='118' font-size='7' fill='#666'>Dev</text><rect x='20' y='122' width='130' height='18' rx='8' fill='#fff' stroke='#bbb'/><text x='28' y='134'>wow ok. thanks everyone</text><text x='22' y='154' font-size='7' fill='#666'>Malik</text><rect x='20' y='158' width='176' height='18' rx='8' fill='#fff' stroke='#bbb'/><text x='28' y='170'>just saying what we’re all thinking</text><text x='22' y='194' font-size='7.5' fill='#3a6ea5' font-style='italic'>Amara is typing…</text></g></svg>`;

const DRAFT_PARK_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 320 156'><g font-family='sans-serif' font-size='8.5' fill='#222'><text x='160' y='14' font-size='10' font-weight='bold' text-anchor='middle'>Draft it, park it, then decide</text><rect x='6' y='24' width='128' height='80' rx='6' fill='#fdecea' stroke='#b5483b' stroke-width='2'/><text x='70' y='38' text-anchor='middle' font-weight='bold'>9:40 PM · DRAFT</text><text x='70' y='50' text-anchor='middle' font-size='7.5' fill='#7a2a20'>anger 9/10</text><text x='14' y='68'>Thanks for NOTHING Dev.</text><text x='14' y='81'>If we lose at the</text><text x='14' y='94'>showcase, it’s on you.</text><g stroke='#555' stroke-width='2' fill='#555'><line x1='138' y1='64' x2='176' y2='64'/><polygon points='176,59 186,64 176,69'/></g><text x='162' y='54' text-anchor='middle' font-size='7'>parked in drafts</text><text x='162' y='80' text-anchor='middle' font-size='7'>wait: 20 min</text><rect x='190' y='24' width='124' height='80' rx='6' fill='#e6f0fa' stroke='#3a6ea5' stroke-width='2'/><text x='252' y='38' text-anchor='middle' font-weight='bold'>10:00 PM · RE-READ</text><text x='252' y='50' text-anchor='middle' font-size='7.5' fill='#1d3f61'>anger 5/10</text><text x='252' y='72' text-anchor='middle'>Same words.</text><text x='252' y='86' text-anchor='middle'>Calmer reader.</text><rect x='20' y='118' width='84' height='26' rx='13' fill='#3f7d3a'/><text x='62' y='135' text-anchor='middle' fill='#fff' font-weight='bold'>SEND</text><rect x='118' y='118' width='84' height='26' rx='13' fill='#a07a1c'/><text x='160' y='135' text-anchor='middle' fill='#fff' font-weight='bold'>SOFTEN</text><rect x='216' y='118' width='84' height='26' rx='13' fill='#b5483b'/><text x='258' y='135' text-anchor='middle' fill='#fff' font-weight='bold'>SCRAP</text></g></svg>`;

const PRESSURE_MSG_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 260 196'><g font-family='sans-serif' font-size='8.5' fill='#222'><rect x='4' y='4' width='252' height='188' rx='12' fill='#f4f4f6' stroke='#333' stroke-width='2'/><text x='14' y='22' font-weight='bold'>Jordan (8th grade, former member)</text><text x='246' y='22' text-anchor='end' font-size='7' fill='#666'>11:02 PM</text><rect x='14' y='30' width='120' height='17' rx='8' fill='#fff' stroke='#bbb'/><text x='21' y='42'>hey how’s the arm going?</text><rect x='14' y='52' width='228' height='17' rx='8' fill='#fff' stroke='#bbb'/><text x='21' y='64' font-size='7.5'>just copy Ridgeview’s arm code, it’s on their page</text><rect x='14' y='74' width='150' height='17' rx='8' fill='#fff' stroke='#bbb'/><text x='21' y='86'>everyone does it. nobody checks.</text><rect x='14' y='96' width='146' height='17' rx='8' fill='#fff' stroke='#bbb'/><text x='21' y='108'>decide NOW, we’re out of time</text><rect x='14' y='118' width='130' height='17' rx='8' fill='#fff' stroke='#bbb'/><text x='21' y='130'>don’t be the reason we lose</text><rect x='14' y='146' width='232' height='38' rx='5' fill='#fdf5dc' stroke='#a07a1c' stroke-width='1.5'/><text x='22' y='160' font-weight='bold' fill='#6b5110'>PINNED · SHOWCASE RULE 4</text><text x='22' y='175'>All robot code must be written by your own team.</text></g></svg>`;

const draft: Omit<ContentPack, "review"> = {
  id: "sel-6-8-fall-2026",
  title: "SEL · Grades 6-8 · Fall 2026",
  version: "1.0.0",
  schemaVersion: 1,
  subject: "sel",
  gradeBand: "6",
  skillGraphRefs: ["k12w1-sel-k-8"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: "2026-11-07T00:00:00Z",
  defaultAdaptations: {
    maxOnScreenChoices: 4,
    extraThinkingTimeMs: 8000,
    forceSubtitles: true,
    reducedMotion: true,
  },
  levelAdaptations: {
    STANDARD: {
      description:
        "Full Team Voltage scenarios — the stress map, technique log, group chat, drafts timeline, and pressure message stay beside each item; learners select, sort, match, record spoken reasoning, or draw their own stress map, and constructed responses are scored on reasoning rather than on a single 'right' feeling.",
      supports: ["read-aloud prompt audio", "scenario visual pinned beside every item"],
      responseModes: ["selection", "manipulation", "verbal", "drawing"],
    },
    SUPPORTED: {
      description:
        "Each scenario is chunked into one decision at a time with the first item of every new task type worked aloud; choice sets are capped at four, the opener frame, camera test, and witness test are kept on screen as reference cards, and extra thinking time is always on.",
      supports: [
        "worked first item for each new task type",
        "opener-frame, camera-test, and witness-test reference cards on screen",
        "extra thinking time",
      ],
      responseModes: ["selection", "pointing", "verbal"],
    },
    LOW_VERBAL: {
      description:
        "Prompts shrink to one short scene and one question; learners answer with a single word (fact / thought, send / soften / scrap, a technique name) or by tapping a choice, and recorded responses accept short phrases built from a word bank.",
      supports: ["single-word answer cards with icons", "one scene and one question per screen"],
      responseModes: ["single_word", "selection", "pointing"],
    },
    NON_VERBAL: {
      description:
        "Every item is fully answerable without speech: sorting the stress map by drag, tapping chat replies and pressure lines, matching drafts to send/soften/scrap, and building spoken-task answers on an AAC bar with need, slow-down, and reason cards.",
      supports: ["AAC message bar with unit-specific phrase cards", "drag-and-drop boards with snap-to-slot"],
      responseModes: ["selection", "manipulation", "aac_symbol", "pointing"],
    },
    PRE_SYMBOLIC: {
      description:
        "Facilitator-mediated routines with real, age-respectful, choke-safe materials — a squeeze ball too large to mouth, a weighted lap pad, noise-reducing headphones, a pause card on a lanyard, large build-kit gears and beams, and photo cards of objects and settings from the learner's own day. Facilitators use only naturally occurring moments (never a stressor they create, never a planned withholding), honor every communication bid immediately, never photograph a distressed learner, and keep portfolio photos only with family consent. They record observable evidence: reaching for a calming option, easing of posture or breath, directing a bid to a peer partner before an adult, and using the pause card.",
      supports: [
        "calming-option kit (squeeze ball, lap pad, headphones) offered by choice",
        "pause card honored by the whole group every time it is used",
        "observation notes recorded after each session",
      ],
      responseModes: ["manipulation", "gesture", "eye_gaze"],
    },
  },
  assets: [
    {
      id: "img-stress-map",
      kind: "inline_svg",
      src: STRESS_MAP_SVG,
      alt: "Amara's four-part stress map for the test run ten days before the showcase: WHAT HAPPENED — the robot arm froze mid-lift at the test run; MY BODY — heart pounding, face hot, shoulders tight; MY THOUGHTS — 'We're going to lose' and 'It's all my fault'; WHAT I DID — snapped at Dev and walked out of the lab.",
    },
    {
      id: "img-technique-log",
      kind: "inline_svg",
      src: TECHNIQUE_LOG_SVG,
      alt: "Amara's technique test log with stress rated 0 to 10 before a practice run and after 5 minutes of the technique: run 1 box breathing 8 to 5, change minus 3; run 2 walk a lap 7 to 6, minus 1; run 3 box breathing 7 to 4, minus 3; run 4 scroll phone 6 to 7, plus 1.",
    },
    {
      id: "img-three-sides",
      kind: "inline_svg",
      src: THREE_SIDES_SVG,
      alt: "Three panels on the missed arm code. Amara, captain: 'I promised the team a working arm by Monday. Now we are behind.' Dev, coder: 'A sensor bug stopped me. I was embarrassed to say I was stuck.' Sofía, who watched: 'Dev went quiet in meetings. Amara kept checking the calendar.'",
    },
    {
      id: "img-raise-ladder",
      kind: "inline_svg",
      src: RAISE_LADDER_SVG,
      alt: "A three-rung raise-it ladder read from the bottom: 1, teammate first, privately and kindly; 2, make a plan together with a time to check back; 3, plan fell through — bring in Ms. Castillo, the advisor. Beside it an opener frame: 'I noticed…' (the fact, no labels), 'I'm worried because…' (why it matters), 'What would help?' (then listen). A red banner reads: safety, or someone targeted? Go to a trusted adult right away.",
    },
    {
      id: "img-group-chat",
      kind: "inline_svg",
      src: GROUP_CHAT_SVG,
      alt: "A phone showing the Team Voltage group chat at 9:12 PM. Malik: 'arm code STILL not done??' Keiko: 'classic Dev. always last minute' Dev: 'wow ok. thanks everyone' Malik: 'just saying what we're all thinking' Below: Amara is typing.",
    },
    {
      id: "img-draft-park",
      kind: "inline_svg",
      src: DRAFT_PARK_SVG,
      alt: "A drafts timeline. At 9:40 PM, anger 9 out of 10, Amara drafts 'Thanks for NOTHING Dev. If we lose at the showcase, it's on you.' An arrow marks it parked in drafts with a 20-minute wait. At 10:00 PM, anger 5 out of 10, she re-reads the same words. Three buttons follow: SEND, SOFTEN, SCRAP.",
    },
    {
      id: "img-pressure-msg",
      kind: "inline_svg",
      src: PRESSURE_MSG_SVG,
      alt: "An 11:02 PM message thread from Jordan, an 8th grader and former team member: 'hey how's the arm going?', 'just copy Ridgeview's arm code, it's on their page', 'everyone does it. nobody checks.', 'decide NOW, we're out of time', 'don't be the reason we lose'. A pinned note reads: Showcase Rule 4 — all robot code must be written by your own team.",
    },
  ],
  activities: [
    // ─────────────────────────── instruction ───────────────────────────
    {
      id: "sel-68-inst-01",
      title: "Team Voltage, ten days out",
      skillId: "aivo.sel.6.four-part-stress-story",
      type: "narration",
      phase: "instruction",
      prompt:
        "Meet Team Voltage, Eastside Middle School's robotics club, ten days before the regional showcase. At the test run, the robot arm froze mid-lift — and Amara, the captain, snapped at Dev and walked out of the lab. That night she broke the moment into four parts, shown on her stress map. What happened: just the facts — the arm froze at the test run. My body: heart pounding, face hot, shoulders tight. My thoughts: 'We're going to lose. It's all my fault.' What I did: snapped at Dev and walked out. Where do feelings like panic or embarrassment go? Next to the body signal where you noticed them — 'panic: heart pounding' — because WHAT I DID holds only actions someone could watch. Splitting a moment this way shows you where you can step in next time — for Amara, the body signals showed up first, before the snap. Stress before a big event is normal. It's information, not a verdict about who you are.",
      difficulty: "intro",
      assetRefs: ["img-stress-map"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Amara's stress moment has four parts: happened, body, thoughts, did. Point to each box as it is read.",
            responseMode: "pointing",
            supports: ["one box highlighted at a time", "four part names printed as one-word labels"],
          },
          NON_VERBAL: {
            prompt:
              "Watch the four boxes of Amara's map fill in one at a time, with captions. Then tap the body signal box — the warning that came before the snap.",
            responseMode: "selection",
            supports: ["captioned box-by-box reveal", "tap response — no speech required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: after a naturally occurring tense moment in the learner's day (a fire-drill bell, a cancelled outing) — never one you create — sit side by side with a palm-sized squeeze ball too large to mouth and noise-reducing headphones within reach. Name one body signal you see ('shoulders up'), then model a slow shoulder drop. OBSERVE: does the learner look toward, reach for, or use the ball or headphones, and does their posture or breathing ease? Record what happened, the body signal you saw, and what the learner did.",
            responseMode: "manipulation",
            supports: ["choke-safe calming kit within reach", "facilitator names one visible body signal, then models easing it"],
          },
        },
      },
    },
    {
      id: "sel-68-inst-02",
      title: "Test a technique like an engineer",
      skillId: "aivo.sel.6.rate-stress-technique",
      type: "narration",
      phase: "instruction",
      prompt:
        "Amara decided to test calming techniques the way the team tests robot parts. The method: right before something stressful, rate your stress from 0 to 10. Use one technique for a few minutes. Rate again, and log the change. Look at her log. Box breathing — in for 4, hold for 4, out for 4, hold for 4 — took her from 8 to 5 on run 1 and from 7 to 4 on run 3. Walking a lap: 7 to 6. Scrolling her phone: 6 to 7 — it felt like a break, but her number went UP. One test is a hint; two matching tests are evidence. And if your numbers stay high for days, or stress starts getting in the way of sleep, eating, or school, that is the signal to talk with a trusted adult — a family member, Ms. Castillo, or the school counselor. Asking is a skill, not a failure.",
      difficulty: "intro",
      assetRefs: ["img-technique-log"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Rate before. Try a technique. Rate after. Point to a row where the number went down.",
            responseMode: "pointing",
            supports: ["before and after numbers shown as shrinking or growing bars", "three-step method card: rate, try, rate"],
          },
          NON_VERBAL: {
            prompt:
              "Each row of the log appears with captions, and its Change cell turns green when stress went down. Tap the one row where stress went up.",
            responseMode: "selection",
            supports: ["color-coded Change cells", "captioned row-by-row reveal"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: before a transition the learner usually finds hard, offer two real calming options side by side — a weighted lap pad and noise-reducing headphones. Note the learner's body first (breathing pace, hands, posture), let them choose by reaching or looking, allow three minutes, then note their body again. OBSERVE across several days which option is followed by visible easing; that pattern is the learner's own technique test. Share the pattern with the learner's family and team.",
            responseMode: "eye_gaze",
            supports: ["two-option choice by reach or gaze", "before/after body-observation log kept over several days"],
          },
        },
      },
    },
    {
      id: "sel-68-inst-03",
      title: "One deadline, three sides",
      skillId: "aivo.sel.6.three-viewpoint-analysis",
      type: "narration",
      phase: "instruction",
      prompt:
        "The arm code was due Monday and still wasn't in, and Amara was furious. Before saying anything, she tried the three-sides move. Side one, hers: she had promised the team a working arm by Monday, and now they are behind. Side two, Dev's: a sensor bug stopped him, and he was embarrassed to admit he was stuck. Side three, Sofía, who watched both of them: Dev went quiet in meetings while Amara kept checking the calendar. No single side is the whole picture — and seeing Dev's side doesn't erase Amara's problem; the arm is still late. What changes is what she'll say next. 'Why are you so lazy?' turns into 'Are you stuck on something?'",
      difficulty: "intro",
      assetRefs: ["img-three-sides"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Three sides: Amara, Dev, Sofía. Point to each person as their side is read.",
            responseMode: "pointing",
            supports: ["each panel highlights as it is read", "names printed large on each panel"],
          },
          NON_VERBAL: {
            prompt:
              "Each panel lights up with captions as its side is read. Then tap the panel that explains WHY the code was late.",
            responseMode: "selection",
            supports: ["captioned panel-by-panel reveal", "tap response — no speech required"],
          },
        },
      },
    },
    {
      id: "sel-68-inst-04",
      title: "Name the pressure moves",
      skillId: "aivo.sel.6.name-pressure-moves",
      type: "narration",
      phase: "instruction",
      prompt:
        "Three days before the showcase, Dev's fix is still buggy, and Jordan — an eighth grader who used to be on the team — messages the group. Read it like a detective. 'Everyone does it' is normalizing: making something sound standard so saying no feels weird. 'Nobody checks' is minimizing: shrinking the risk. 'Decide NOW, we're out of time' is rushing: no time to think means no time to say no. 'Don't be the reason we lose' is guilt: making the person who says no into the villain. Watch for two more in other scenes: flattery ('you're the smart one, you get it') and the loyalty test ('if you were really my friend, you'd do it'). Now notice the pinned Rule 4: all robot code must be written by your own team. Naming a move out loud — 'that's a rush move' — takes away some of its power and buys you a second to think. If pressure is ever about something unsafe, that's the moment to bring in a trusted adult.",
      difficulty: "intro",
      assetRefs: ["img-pressure-msg"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Pressure moves push you. Jordan uses four: everyone, nobody checks, now, guilt. Point to each line as it is named.",
            responseMode: "pointing",
            supports: ["each message line highlights as its move is named", "move names on icon cards"],
          },
          NON_VERBAL: {
            prompt:
              "Each line of Jordan's message highlights with its move name in a caption. Then tap the line that tries to rush the team.",
            responseMode: "selection",
            supports: ["captioned line-by-line reveal", "tap response — no speech required"],
          },
        },
      },
    },
    // ───────────────────────── guided practice ─────────────────────────
    {
      id: "sel-68-guided-01",
      title: "Map Malik's moment",
      skillId: "aivo.sel.6.four-part-stress-story",
      type: "drag_drop",
      phase: "guided_practice",
      prompt:
        "Your turn, with Amara's map as the model. At a practice match, Malik's controller wouldn't connect when the timer started. Drag each piece of his moment into the right box — what happened, my body, my thoughts, what I did. I'll check each card as you place it, and if one lands wrong I'll ask: could a camera see it, or is it inside his head?",
      difficulty: "intro",
      assetRefs: ["img-stress-map"],
      choices: [
        { id: "happened", label: "The practice timer started and the controller wouldn't connect", value: "what-happened" },
        { id: "body", label: "Hands shaking, stomach dropping", value: "my-body" },
        { id: "thought", label: "'Everyone's staring. I'm going to blow this.'", value: "my-thoughts" },
        { id: "did", label: "Restarted the controller and called a 30-second timeout", value: "what-i-did" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Malik's moment, one card at a time. Point to the box each card goes in: happened, body, thoughts, or did.",
            responseMode: "pointing",
            supports: ["one card shown at a time", "four boxes with one-word labels and icons as pointing targets"],
          },
          NON_VERBAL: {
            prompt: "Drag Malik's four cards onto the four boxes of the map. Each card reads aloud when touched.",
            responseMode: "manipulation",
            supports: ["snap-to-slot boxes", "cards read aloud with captions on touch"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: after a real, naturally occurring hiccup in the learner's routine (the tablet won't charge, the music won't start) and once the learner is calm, photograph two things — the problem object, and the learner's hands doing what they did (plugging in the charger, handing over a help card); never photograph a distressed learner, and keep photos only with family consent. Lay the problem photo on the table, then guide the learner hand-under-hand to place their own-action photo beside it, saying 'This happened… then you…'. OBSERVE: does the learner look at or touch the photo of their own action, and over sessions place it with less support?",
            responseMode: "manipulation",
            supports: ["two real photo cards from the learner's own day", "hand-under-hand placement faded across sessions"],
          },
        },
      },
    },
    {
      id: "sel-68-guided-02",
      title: "Read Amara's technique log",
      skillId: "aivo.sel.6.rate-stress-technique",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Let's read Amara's log together. First find each technique's change from before to after, then compare techniques that were tested more than once. Based on the numbers, which technique did the most for her?",
      difficulty: "core",
      assetRefs: ["img-technique-log"],
      choices: [
        { id: "breathing", label: "Box breathing — it dropped her rating by 3 points both times she tested it", correct: true },
        { id: "walk", label: "Walking a lap — moving your body always works best", correct: false },
        { id: "scroll", label: "Scrolling her phone — it's the one that felt most like a break", correct: false },
        { id: "same", label: "They're all about the same — every one changed her number", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Look at the Change column. Tap the card for what helped most: breathing, walking, scrolling, or all the same.",
            responseMode: "selection",
            supports: ["Change column highlighted", "four answer cards with icons, one per real choice"],
          },
          NON_VERBAL: {
            prompt: "Tap the technique whose stress number dropped the most. Each Change cell reads aloud when touched.",
            responseMode: "selection",
            supports: ["Change cells read aloud on touch", "technique choices shown as icon buttons"],
          },
        },
      },
    },
    {
      id: "sel-68-guided-03",
      title: "Bottom rung first",
      skillId: "aivo.sel.8.raise-missed-work",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "The arm code missed Monday's deadline. Look at the raise-it ladder and start at the bottom rung. Let's think it through together: who hears about it first, where, and how? What should Amara's FIRST move be?",
      difficulty: "core",
      assetRefs: ["img-raise-ladder"],
      choices: [
        {
          id: "private",
          label: "Find Dev alone before practice: 'I noticed the arm code isn't in yet, and I'm worried about the showcase. What's getting in the way?'",
          correct: true,
        },
        { id: "advisor", label: "Tell Ms. Castillo first so the advisor can deal with Dev", correct: false },
        { id: "chat", label: "Post in the team chat so everyone knows the code is late", correct: false },
        { id: "silent", label: "Rewrite the code herself tonight and never mention it", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "The code is late. Tap who Amara talks to first: Dev alone, Ms. Castillo, the team chat, or nobody.",
            responseMode: "selection",
            supports: ["bottom rung of the ladder highlighted", "four photo cards, one per real choice"],
          },
          NON_VERBAL: {
            prompt:
              "Tap the bottom rung of the ladder. Then tap who Amara talks to first: Dev, Ms. Castillo, or the team chat.",
            responseMode: "selection",
            supports: ["two-step tap sequence", "person choices shown as photo buttons"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: during a real partner task — passing the large gears and beams of a club build kit back and forth — watch for natural pauses, when the peer partner is busy fitting a part and the learner needs the next one. Nothing is withheld on purpose. Give the usual few seconds of wait time before you step in. OBSERVE: does the learner orient to, touch, or reach toward the PARTNER before turning to you? The partner hands the part over the moment the learner bids; if the learner bids to you first, honor it too, then point out the partner for next time.",
            responseMode: "gesture",
            supports: ["large build-kit parts too big to mouth", "every bid honored immediately, whoever receives it"],
          },
        },
      },
    },
    {
      id: "sel-68-guided-04",
      title: "Amara is typing",
      skillId: "aivo.sel.6.cool-down-group-chat",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Here's the team chat the night of the test run. It's heating up fast, and Amara is typing. A cool-down message can do three things: pause the pile-on, check what someone meant, or move the talk off text. Let's weigh each option together. Which reply is most likely to bring this chat back down?",
      difficulty: "core",
      assetRefs: ["img-group-chat"],
      choices: [
        {
          id: "pause",
          label: "'Hey, let's pause this. I don't think any of us knows the whole story — can we talk at lunch tomorrow instead of here?'",
          correct: true,
        },
        { id: "pile", label: "'Malik's right. Dev, you need to step up.'", correct: false },
        { id: "joke", label: "'lol this chat is so dramatic'", correct: false },
        { id: "mute", label: "Mute the chat and let them argue it out", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "The chat is getting hot. Point to the reply that would calm it down.",
            responseMode: "pointing",
            supports: ["replies shown one at a time as chat bubbles", "hot / calm thermometer icon beside the chat"],
          },
          NON_VERBAL: {
            prompt:
              "Four possible replies appear as chat bubbles, read aloud with captions. Tap the one that would make the chat calmer.",
            responseMode: "selection",
            supports: ["captioned read-aloud of each reply", "tapped reply previews in the chat"],
          },
        },
      },
    },
    {
      id: "sel-68-guided-05",
      title: "Send, soften, or scrap?",
      skillId: "aivo.sel.8.pause-before-sending",
      type: "match",
      phase: "guided_practice",
      prompt:
        "Besides her angriest draft, Amara parked three other messages that night and waited 20 minutes, like the drafts timeline shows. Now she re-reads them. Match each draft to the SEND, SOFTEN, or SCRAP button. I'll talk through the first: the sensor-file request is clear and kind, so it's a SEND. For the others, ask: is there a useful message inside the heat (soften), or is it only heat (scrap)?",
      difficulty: "core",
      assetRefs: ["img-draft-park"],
      choices: [
        { id: "file", label: "'Can you send me the sensor file tonight? I need it for tomorrow.'", value: "send" },
        { id: "still", label: "'Why is the arm STILL broken?? Seriously??'", value: "soften" },
        { id: "worst", label: "'Honestly Dev, you're the worst coder on the team.'", value: "scrap" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Drag each of the three drafts onto SEND, SOFTEN, or SCRAP. Each draft reads aloud when touched.",
            responseMode: "manipulation",
            supports: ["three colored drop targets matching the timeline buttons", "drafts read aloud with captions"],
          },
        },
      },
    },
    {
      id: "sel-68-guided-06",
      title: "Not tonight: mood is voting",
      skillId: "aivo.sel.7.spot-skew-and-delay",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Rewind to 6:30 p.m. on test-run day. Everyone is frustrated and hungry, and Malik says, 'Let's scrap the whole arm and build a new one. Vote right now.' Watch Amara think aloud: 'Who is deciding? Five tired, upset people, ten minutes after a fail. Rush, mood, and the group's lean can all bend a call — and right now all three are in the room. The arm decision can wait a day; nothing breaks if we sleep on it.' Your turn to finish her thinking: what is her best move?",
      difficulty: "core",
      choices: [
        {
          id: "delay",
          label: "Name it and set a time: 'We're all upset right now. Let's watch the test video Thursday and decide then.'",
          correct: true,
        },
        { id: "energy", label: "Vote now while everyone is fired up — strong feelings mean people really care", correct: false },
        { id: "first", label: "Let Malik decide, since he spoke up first", correct: false },
        { id: "proof", label: "Scrap the arm — one failed test proves the design is bad", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Upset, hungry team. 'Vote right now!' Tap Amara's best move from four cards.",
            responseMode: "selection",
            supports: ["four short answer cards with icons, one per real choice", "Amara's think-aloud replayed in three short lines"],
          },
          NON_VERBAL: {
            prompt:
              "The scene and Amara's think-aloud play with captions. Tap the move that slows the decision down to a calmer time.",
            responseMode: "selection",
            supports: ["captioned think-aloud", "answer cards read aloud on touch"],
          },
        },
      },
    },
    // ─────────────────────── independent practice ──────────────────────
    {
      id: "sel-68-indep-01",
      title: "Who gets to drive?",
      skillId: "aivo.sel.6.three-viewpoint-analysis",
      type: "match",
      phase: "independent_practice",
      prompt:
        "A new disagreement on Team Voltage: Sofía and Malik both want to be the showcase driver. Sofía has driven every practice since September. Malik joined in October but had the fastest lap times last week. Keiko kept the lap sheet and watched both runs. Match each statement to the side it comes from — Sofía's, Malik's, or Keiko's as the observer.",
      difficulty: "core",
      choices: [
        { id: "hours", label: "'I've put in the most hours at the controls — switching now feels like being benched.'", value: "sofia" },
        { id: "fastest", label: "'The fastest laps should drive. That's how we win.'", value: "malik" },
        { id: "sheet", label: "'Their best times are two seconds apart, and both got tense when the other was picked.'", value: "keiko" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Three teammates, three statements about who drives. Drag each statement onto Sofía, Malik, or Keiko. Statements read aloud on touch.",
            responseMode: "manipulation",
            supports: ["photo drop targets with one-line role captions", "statements read aloud with captions"],
          },
        },
      },
    },
    {
      id: "sel-68-indep-02",
      title: "Spot the moves in Malik's invite",
      skillId: "aivo.sel.6.name-pressure-moves",
      type: "tap",
      phase: "independent_practice",
      prompt:
        "Malik catches Amara in the hallway: 'Skip the last practice and come to the arcade Friday. Sofía and Keiko are already in. One practice won't matter. You've earned it, captain. Bus leaves at 3:15 — yes or no, right now?' Tap EVERY pressure move his invitation actually uses.",
      difficulty: "core",
      choices: [
        { id: "normal", label: "Normalizing — 'Sofía and Keiko are already in'", correct: true },
        { id: "minimize", label: "Minimizing — 'One practice won't matter'", correct: true },
        { id: "flattery", label: "Flattery — 'You've earned it, captain'", correct: true },
        { id: "rush", label: "Rushing — 'yes or no, right now?'", correct: true },
        { id: "loyalty", label: "Loyalty test — 'If you were really on this team, you'd come'", correct: false },
        { id: "guilt", label: "Guilt — 'Don't be the reason we lose'", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Malik's invite has pushes in it. Hear each card, then tap every push he really said.",
            responseMode: "selection",
            supports: ["invite replayed one sentence at a time", "move cards with icons and short quotes"],
          },
          NON_VERBAL: {
            prompt:
              "Each move card reads aloud with captions. Tap every move Malik used; tapped cards slide into the 'push' pile.",
            responseMode: "selection",
            supports: ["tapped cards collect in a visible pile", "captioned read-aloud of the invite"],
          },
        },
      },
    },
    {
      id: "sel-68-indep-03",
      title: "The 10:00 p.m. re-read",
      skillId: "aivo.sel.8.pause-before-sending",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "It's 10:00 p.m. Amara's 20-minute wait is up, and she re-reads the draft on the timeline. Her anger has dropped from 9 to 5, but the words haven't changed. What is her best decision?",
      difficulty: "core",
      assetRefs: ["img-draft-park"],
      choices: [
        {
          id: "scrap",
          label: "Scrap that wording — it pins the showcase on Dev and can't be unsent — and raise the code with him in person tomorrow",
          correct: true,
        },
        { id: "waited", label: "Send it — she waited the full 20 minutes, so it's fair to send now", correct: false },
        { id: "jk", label: "Soften it by adding 'jk lol' at the end", correct: false },
        { id: "sofia", label: "Send it only to Sofía, so Dev never sees it", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "The wait is over. Same angry words. Tap the best plan from four short cards.",
            responseMode: "selection",
            supports: ["draft read aloud once", "four short plan cards, one per real choice: scrap these words and talk tomorrow / send now / add 'jk lol' / send to Sofía only"],
          },
          NON_VERBAL: {
            prompt: "The draft reads aloud with captions. Four plans appear below the timeline. Tap the plan Amara should follow.",
            responseMode: "selection",
            supports: ["four plan cards, one per real choice, read aloud on touch", "captioned read-aloud of the draft"],
          },
        },
      },
    },
    {
      id: "sel-68-indep-04",
      title: "11:15 p.m.: what's bending the call?",
      skillId: "aivo.sel.7.spot-skew-and-delay",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "It's 11:15 p.m., just after Jordan's message. Three teammates have already voted 'copy it' in the chat. Amara has been up since 6 a.m. and is still rattled from the buggy test run. She's about to type 'fine, whatever.' What is bending her judgment, and what is her best next move?",
      difficulty: "stretch",
      assetRefs: ["img-pressure-msg"],
      choices: [
        {
          id: "slow",
          label: "Rush, tiredness, and the group's lean — she posts: 'Not deciding tonight. Let's check Rule 4 with Ms. Castillo at practice tomorrow.'",
          correct: true,
        },
        { id: "majority", label: "Nothing — three teammates agree, so the group is probably right", correct: false },
        { id: "relief", label: "Her stress — so she should decide fast and make the stress stop", correct: false },
        { id: "older", label: "Jordan's age — an eighth grader knows the rules, so she should go along", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "sel-68-indep-05",
      title: "Turn a hunch into a test",
      skillId: "aivo.sel.6.rate-stress-technique",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "Malik says listening to music before matches 'kind of helps, I think.' Which plan turns his hunch into a real test like Amara's?",
      difficulty: "core",
      choices: [
        {
          id: "test",
          label: "Rate his stress 0-10 right before a match, listen for three minutes, rate again, and repeat on at least two match days",
          correct: true,
        },
        { id: "survey", label: "Ask the rest of the team whether music calms them down", correct: false },
        { id: "after", label: "Rate his stress once, after the match — he'll know if he feels better", correct: false },
        { id: "hour", label: "Listen for an hour straight and see if he forgets about the match", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Malik wants to test music. Hear four plans. Tap the one that is a real test.",
            responseMode: "selection",
            supports: ["four short plan cards with icons, one per real choice", "each plan read aloud on touch"],
          },
        },
      },
    },
    // ───────────────────────── formative checks ────────────────────────
    {
      id: "sel-68-form-01",
      title: "Check: fact or thought?",
      skillId: "aivo.sel.6.four-part-stress-story",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Check: Sofía maps her own stress moment using Amara's map as the layout. In her WHAT HAPPENED box she writes: 'Everyone hated my gripper design.' What is the problem with that box?",
      difficulty: "core",
      assetRefs: ["img-stress-map"],
      choices: [
        {
          id: "thought",
          label: "It's a thought, not what happened — the facts are closer to 'Two teammates suggested changing my gripper'",
          correct: true,
        },
        { id: "fine", label: "Nothing — it's how it felt to her, so it belongs there", correct: false },
        { id: "names", label: "It's fine — she just needs to add which teammates 'everyone' means", correct: false },
        { id: "short", label: "It's too short — the box needs more detail about the design", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "'Everyone hated my design' in the WHAT HAPPENED box. Tap the card that says what is wrong.",
            responseMode: "selection",
            supports: ["four short cards, one per real choice, with icons", "sentence read aloud twice"],
          },
          NON_VERBAL: {
            prompt:
              "'Everyone hated my design' reads aloud with captions. Tap the box of the map where it really belongs.",
            responseMode: "selection",
            supports: ["the four map boxes are the tap targets", "captioned read-aloud"],
          },
        },
      },
    },
    {
      id: "sel-68-form-02",
      title: "Check: kind AND clear",
      skillId: "aivo.sel.8.raise-missed-work",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Check: Amara is ready to talk to Dev privately. Which opener raises the late code kindly AND clearly?",
      difficulty: "core",
      choices: [
        {
          id: "frame",
          label: "'Hey Dev, the arm code didn't come in Monday and I'm worried about the showcase. What's getting in the way?'",
          correct: true,
        },
        { id: "vague", label: "'No worries at all if you can't finish! I'll figure something out.'", correct: false },
        { id: "label", label: "'You always do this. Why can't you just finish something?'", correct: false },
        { id: "handoff", label: "'So… Ms. Castillo wants to talk to you.'", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Four openers read aloud one at a time with captions. Tap the one that is kind AND says what the problem is.",
            responseMode: "selection",
            supports: ["captioned one-at-a-time read-aloud", "kind / clear checkmark icons fill in on the chosen opener"],
          },
        },
      },
    },
    {
      id: "sel-68-form-03",
      title: "Check: cool-down moves",
      skillId: "aivo.sel.6.cool-down-group-chat",
      type: "tap",
      phase: "formative_check",
      prompt: "Check: look at the team chat again. Tap EVERY move that would steer it back down.",
      difficulty: "core",
      assetRefs: ["img-group-chat"],
      choices: [
        { id: "breath", label: "Pause it: 'Can we all take a breath before anyone posts again?'", correct: true },
        { id: "meaning", label: "Check the meaning: 'Malik, did you mean Dev, or the deadline we're all stressed about?'", correct: true },
        { id: "offtext", label: "Take it off text: 'Let's talk this through at practice, face to face.'", correct: true },
        { id: "caps", label: "Reply in all caps so everyone finally reads it", correct: false },
        { id: "screenshot", label: "Post a screenshot of Dev's old messages to prove the point", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Hot chat. Tap each move that makes it calmer.",
            responseMode: "selection",
            supports: ["moves shown with pause / question / face-to-face icons", "one move read aloud at a time"],
          },
          NON_VERBAL: {
            prompt:
              "Each move reads aloud with captions. Tap every move that would make the chat calmer; tapped moves preview in the chat.",
            responseMode: "selection",
            supports: ["tapped moves preview as chat bubbles", "captioned read-aloud"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: during a real small-group activity that tends to get loud (a club build session or a shared game), give the learner a pause card on a lanyard. Early on, model it: when voices rise, hold up the card, and the whole group stops and lowers its voices for ten seconds. Then wait for the next naturally loud moment. OBSERVE: does the learner lift, touch, or hand over the pause card when voices rise? Honor it immediately by pausing the whole group.",
            responseMode: "gesture",
            supports: ["pause card on a lanyard", "group agreement to honor the card every time"],
          },
        },
      },
    },
    // ─────────────────────────────── reteach ───────────────────────────
    {
      id: "sel-68-reteach-01",
      title: "The witness test",
      skillId: "aivo.sel.6.four-part-stress-story",
      type: "narration",
      phase: "reteach",
      prompt:
        "In the check, lots of people kept 'Everyone hated my gripper design' in the WHAT HAPPENED box, even after the camera question. Here's a different angle: the witness test. Picture everyone who was in the lab — Sofía, the two teammates, Ms. Castillo, even someone who loves the design. Would EVERY one of them agree with the sentence? 'Two teammates suggested changing the gripper' — yes, everyone saw that. 'Everyone hated it' — the teammates themselves would say no, they just had an idea. When witnesses would argue about a sentence, it's a thought, so it moves to MY THOUGHTS. Look at Amara's map the same way: every witness would agree the arm froze and that she walked out. Those two pass, and the difference between them is simple — WHAT HAPPENED is what came at her; WHAT I DID is what she did back. Only Amara can report her pounding heart, so that one is MY BODY.",
      difficulty: "core",
      assetRefs: ["img-stress-map"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Witness test: would everyone in the room agree? Point to a box on Amara's map that everyone would agree on.",
            responseMode: "pointing",
            supports: ["row of witness faces shown above the map", "agree / argue icon cards"],
          },
          NON_VERBAL: {
            prompt:
              "Witness faces appear above Amara's map with captions. Tap each box that every witness would agree on — there are two.",
            responseMode: "selection",
            supports: ["multi-tap selection with captions", "witness faces nod or shake for each tapped box"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: at a calm time, re-show the two photo cards from the learner's earlier hiccup (the problem object and their hands taking action). Hold the real object from the problem photo — for example the uncharged tablet — next to its photo and invite the learner to touch the matching photo. Then say 'and then you…' and wait. OBSERVE: does the learner match the real object to its photo, and look at or touch their own-action photo after your cue? Stop and put the photos away if the learner shows any distress.",
            responseMode: "manipulation",
            supports: ["real object paired with its photo", "same two photo cards reused for consistency"],
          },
        },
      },
    },
    {
      id: "sel-68-reteach-02",
      title: "Kind is how, clear is what",
      skillId: "aivo.sel.8.raise-missed-work",
      type: "narration",
      phase: "reteach",
      prompt:
        "In the check, 'No worries, I'll figure something out!' tempted a lot of people. It sounds kind, but it hides the problem — Dev never finds out the team needs him, and Amara quietly gets more stressed. Kind is not the same as vague. Try it this way: kind is HOW you say it — private, calm, no labels like 'always' or 'lazy.' Clear is WHAT you say. Use the opener frame next to the ladder: 'I noticed…' — the fact. 'I'm worried because…' — why it matters to you. 'What would help?' — then actually listen. The ladder only climbs if it has to: if you raised it and the plan fell through, bring in Ms. Castillo — ideally together. And if it's ever about someone's safety or someone being targeted, skip straight to a trusted adult.",
      difficulty: "core",
      assetRefs: ["img-raise-ladder"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Kind means how. Clear means what. Point to each part of the frame: noticed, worried, help.",
            responseMode: "pointing",
            supports: ["frame lines highlight one at a time", "kind / clear icon cards"],
          },
          NON_VERBAL: {
            prompt:
              "The opener frame lights up line by line with captions. Tap 'What would help?' — the part where you stop and listen.",
            responseMode: "selection",
            supports: ["captioned line-by-line reveal", "frame lines are the tap targets"],
          },
        },
      },
    },
    // ─────────────────────────────── transfer ──────────────────────────
    {
      id: "sel-68-trans-01",
      title: "Pressure online: the squad login",
      skillId: "aivo.sel.6.name-pressure-moves",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "New setting, same skill. In an online game, a squad-mate called Vex messages you: 'Everyone on the squad shares logins so we can grind for each other. Send yours in the next 5 minutes or the event bonus is gone. If you don't, you're not really squad.' Which response names the pressure moves AND keeps you safe?",
      difficulty: "stretch",
      choices: [
        {
          id: "safe",
          label: "'That's normalizing, rushing, and a loyalty test. My login stays mine — I'll play the event myself.' If Vex keeps pushing: block, report, and tell a trusted adult.",
          correct: true,
        },
        { id: "onlygame", label: "'It's only a game account, so this isn't real pressure' — and share it", correct: false },
        { id: "fast", label: "'He's rushing me' — so send it fast before the timer runs out", correct: false },
        { id: "loyal", label: "'He's on my squad, so sharing proves I'm loyal'", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Vex says: everyone shares, 5 minutes, you're not squad. Hear four replies. Tap the one that NAMES the push moves and keeps your login.",
            responseMode: "selection",
            supports: ["message shortened to three push phrases", "four short reply cards, one per real choice, read aloud on touch"],
          },
          NON_VERBAL: {
            prompt:
              "Vex's message reads aloud with captions. Tap the reply that names the push and keeps your login private, then tap the block-and-report button.",
            responseMode: "selection",
            supports: ["captioned read-aloud", "reply bubbles plus a block-and-report button as tap targets"],
          },
        },
      },
    },
    {
      id: "sel-68-trans-02",
      title: "The court after dark",
      skillId: "aivo.sel.6.three-viewpoint-analysis",
      type: "voice",
      phase: "transfer",
      prompt:
        "Transfer to a community issue. Your town park has one lit basketball court. Skaters like Tomás want to use it after 7 p.m. because the skate spot has no lights. A neighbor, Mrs. Greene, says the noise after dark keeps her up. Ray, a park worker, has seen both groups there in the evening. Record the situation from all three sides — what each person needs or has seen — then one question you'd ask that could help both sides.",
      freeForm: true,
      difficulty: "stretch",
      rubric: {
        criteria: [
          {
            id: "three-sides",
            description: "Covers all three viewpoints, including the observer's",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Describes one side only, usually the skaters', or retells the facts with no viewpoints." },
              { score: 2, label: "Developing", descriptor: "Gives the skaters' and Mrs. Greene's sides but leaves out what Ray has seen." },
              { score: 3, label: "Secure", descriptor: "States a need for Tomás (light, a place to skate), a need for Mrs. Greene (quiet at night), and what Ray observed as a watcher." },
            ],
          },
          {
            id: "fairness",
            description: "Describes each side in terms its owner would accept",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Casts one side as the villain ('she just hates kids', 'skaters are wrecking it')." },
              { score: 2, label: "Developing", descriptor: "Mostly neutral, with one loaded word or a side that is described dismissively." },
              { score: 3, label: "Secure", descriptor: "Each side is stated as a reasonable need; no blame words; the learner's own preference, if given, is labeled as theirs." },
            ],
          },
          {
            id: "bridge-question",
            description: "Asks a question that could help both sides",
            levels: [
              { score: 1, label: "Emerging", descriptor: "No question, or a question that only serves one side ('Why can't she just wear earplugs?')." },
              { score: 2, label: "Developing", descriptor: "A question that invites talk but has no clear path ('Can't everyone just get along?')." },
              { score: 3, label: "Secure", descriptor: "A specific question that could serve both needs, e.g. 'Could the court stay open until 9 with a quiet rule?' or 'Could the skate spot get lights?'" },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Skater, neighbor, park worker. Say one word for what each person needs or saw. Then one word for a fix.",
            responseMode: "single_word",
            supports: ["three photo cards, one person at a time", "word bank available if a word won't come"],
          },
          NON_VERBAL: {
            prompt:
              "Drag a card onto each person — Tomás, Mrs. Greene, Ray — showing what they need or saw. Then tap a question card that could help both sides.",
            responseMode: "manipulation",
            supports: ["need cards (lights, quiet, saw both groups) and question cards with icons", "cards read aloud on touch"],
          },
        },
      },
    },
    // ─────────────────────────────── summative ─────────────────────────
    {
      id: "sel-68-summ-01",
      title: "Raise it again, the right way",
      skillId: "aivo.sel.8.raise-missed-work",
      type: "drag_drop",
      phase: "summative",
      prompt:
        "End-of-unit task: two days before the showcase, the fix Dev promised still fails the lift test. Without looking back at the ladder, drag the six steps of how Amara should raise it into the order that gives the problem its best chance of getting fixed — with the friendship still standing. Then say or type your reasons: why the step with Ms. Castillo comes where it does, and when you would skip straight to a trusted adult.",
      difficulty: "stretch",
      choices: [
        { id: "private", label: "Find Dev privately at a calm moment, not in the chat", value: "slot-1" },
        { id: "noticed", label: "Say what she noticed, no labels: 'The fix still fails the lift test'", value: "slot-2" },
        { id: "worried", label: "Say why it matters to her: 'I'm worried about the showcase'", value: "slot-3" },
        { id: "listen", label: "Ask and listen: 'What's getting in the way?'", value: "slot-4" },
        { id: "plan", label: "Agree on one next step together, with a time to check back", value: "slot-5" },
        { id: "advisor", label: "If that plan falls through, bring it to Ms. Castillo together", value: "slot-6" },
      ],
      rubric: {
        criteria: [
          {
            id: "sequence",
            description: "Orders the six steps into a workable private-first conversation",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Advisor or chat step placed first, or three or more steps out of order." },
              { score: 2, label: "Developing", descriptor: "Private-first and advisor-last are right, but the noticed / worried / listen steps are shuffled (e.g., asking before naming the problem)." },
              { score: 3, label: "Secure", descriptor: "All six steps in a workable order on the first attempt." },
            ],
          },
          {
            id: "escalation-reasoning",
            description: "Explains when and why the problem moves up the ladder (the reasons part of the prompt)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "No reason given, or 'adults fix things faster' with no mention of the teammate." },
              { score: 2, label: "Developing", descriptor: "Says Dev deserves to hear it first, but gives no rule for when to involve the advisor or a trusted adult." },
              { score: 3, label: "Secure", descriptor: "Explains that Dev gets the first chance to fix it, the advisor comes in if the agreed plan falls through, and safety or targeting goes to a trusted adult right away." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Six steps for raising the broken fix with Dev. Drag them into order from first to last. Then build your reasons on the AAC bar: pick WHY Ms. Castillo comes in where she does, and WHEN you'd go straight to a trusted adult.",
            responseMode: "manipulation",
            supports: ["snap-to-slot step strip", "AAC reason cards (some that don't apply) for the why and when answers"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: across a week of real partner build sessions, note each naturally occurring moment when the learner needs something the peer partner has (the next large gear, a turn with the tool). Nothing is withheld on purpose, and every bid is honored right away by whoever receives it. OBSERVE and record whom the learner bids to first — the partner or an adult. On days the partner is naturally away from the table, offer two photo cards (the partner and the advisor) and record whether the learner chooses the advisor card to ask for help instead. Note the support level for each bid.",
            responseMode: "gesture",
            supports: ["large build-kit parts too big to mouth", "per-bid recording sheet: who received the bid and support level"],
          },
        },
      },
    },
    {
      id: "sel-68-summ-02",
      title: "Showcase morning: the bonus bracket",
      skillId: "aivo.sel.7.spot-skew-and-delay",
      type: "voice",
      phase: "summative",
      prompt:
        "End-of-unit task: it's showcase morning. Team Voltage just ran its best practice match ever, the crowd cheered, and everyone is buzzing. A volunteer announces an optional bonus bracket — three extra matches starting at 2 p.m. — and sign-up closes in 10 minutes. Malik shouts, 'We're on fire, sign us up!' and the others start chanting. The facts: the team has two charged batteries, each lasts about two matches, and if Voltage wins its morning rounds, its main-bracket final is at 3 p.m. You're Amara. Record what you would say to the team: what could be bending this decision, how you'd use the 10 minutes to slow it down, and the call you'd stand behind — with your reasons. Signing up or passing can both be strong; you're scored on your reasoning.",
      freeForm: true,
      difficulty: "stretch",
      rubric: {
        criteria: [
          {
            id: "names-skew",
            description: "Names what could be bending this decision",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Names nothing, or only 'Malik is being annoying'." },
              { score: 2, label: "Developing", descriptor: "Names one general factor ('we're excited') without tying it to this moment." },
              { score: 3, label: "Secure", descriptor: "Names at least two specific forces in this scene — the high from one great run, the 10-minute deadline, or the chanting group." },
            ],
          },
          {
            id: "delay-move",
            description: "Uses the time available to slow the decision down",
            levels: [
              { score: 1, label: "Emerging", descriptor: "No delay; signs up or refuses on the spot." },
              { score: 2, label: "Developing", descriptor: "Says 'let's think' with no concrete step for the 10 minutes." },
              { score: 3, label: "Secure", descriptor: "A concrete use of the time, e.g. a two-minute huddle to count batteries and check the 2 p.m. and 3 p.m. times, or asking Ms. Castillo or the volunteer a specific question." },
            ],
          },
          {
            id: "call-reasoning",
            description: "Stands behind a call with reasons tied to the facts",
            levels: [
              { score: 1, label: "Emerging", descriptor: "A call with no reason, or a reason that ignores the battery and schedule facts ('we're hot, so we'll win')." },
              { score: 2, label: "Developing", descriptor: "A call with one fact-based reason and no plan for the risk it carries." },
              { score: 3, label: "Secure", descriptor: "A call grounded in the facts (three extra matches would use the batteries needed for a 3 p.m. final, or a charger plan that makes both possible) plus a plan for the risk — said without putting down excited teammates." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Bonus bracket, 10 minutes to sign up, everyone cheering. Record three short answers, one at a time: what's pushing, how you'd use the 10 minutes, and your call with one reason.",
            responseMode: "single_word",
            supports: ["three prompts asked one at a time", "picture fact strip: 2 batteries, 2 p.m. bracket, 3 p.m. final"],
          },
          NON_VERBAL: {
            prompt:
              "Build Amara's message on the AAC bar: pick what could be bending the decision (from six cards — some don't apply), pick a slow-down move, then pick your call and a reason card.",
            responseMode: "aac_symbol",
            supports: ["AAC bar with push, slow-down, call, and reason card sets including non-applicable cards", "picture fact strip and message preview read aloud before sending"],
          },
        },
      },
    },
    {
      id: "sel-68-summ-03",
      title: "My stress map",
      skillId: "aivo.sel.6.four-part-stress-story",
      type: "draw",
      phase: "summative",
      prompt:
        "End-of-unit task: draw a four-part stress map using Amara's as the layout. You choose the moment — one from your own life, or Malik's or Sofía's from this unit; you never have to share something private. Fill all four boxes: what happened (camera test!), my body, my thoughts, what I did. Then add a strip along the bottom: one technique you'd test next time, and how you'd rate it before and after. Last, mark the spot on your map where you could step in next time, and write or say why that spot.",
      difficulty: "stretch",
      assetRefs: ["img-stress-map"],
      rubric: {
        criteria: [
          {
            id: "four-parts",
            description: "Separates the moment into four correct parts",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Two or more boxes mix parts (a thought in WHAT HAPPENED, an action in MY BODY)." },
              { score: 2, label: "Developing", descriptor: "Three boxes are right; one mixes a thought into WHAT HAPPENED or a feeling into WHAT I DID." },
              { score: 3, label: "Secure", descriptor: "All four boxes hold the right kind of content; WHAT HAPPENED passes the camera and witness tests." },
            ],
          },
          {
            id: "technique-test",
            description: "Plans a real before/after technique test",
            levels: [
              { score: 1, label: "Emerging", descriptor: "No technique, or a technique with no way to tell whether it helped." },
              { score: 2, label: "Developing", descriptor: "Names a technique and rates only before or only after." },
              { score: 3, label: "Secure", descriptor: "Names a technique and plans a 0-10 rating right before and again after — ideally on more than one day." },
            ],
          },
          {
            id: "step-in-point",
            description: "Marks where they could step in next time (any well-reasoned point counts)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "No step-in point marked." },
              { score: 2, label: "Developing", descriptor: "Marks a step-in point without saying why it's a good moment." },
              { score: 3, label: "Secure", descriptor: "Marks a step-in point (often the first body signal) and explains why stepping in there could change what happened next." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt:
              "Build your map with tiles: pick a moment (yours, Malik's, or Sofía's), drag picture-and-word tiles into the four boxes, pick a technique tile and set the before and after sliders, then drop a star on your step-in spot and pick a reason card for it.",
            responseMode: "manipulation",
            supports: ["tile palette replaces freehand drawing", "before/after 0-10 sliders, a step-in star, and reason cards"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: over a week, build a board with the learner on a three-section mat: a photo of the object or setting from a real, naturally occurring hard moment (the fire-drill alarm, the uncharged tablet — never the learner while upset), the real calming option they chose (headphones, lap pad, or squeeze ball), and a photo of the activity they returned to afterward. At a calm time, show the object-or-setting photo and offer the real calming objects; stop if the learner shows distress. OBSERVE and record: does the learner reach for or look at a calming option — and which one — and how much support was needed? Photograph the finished board for the portfolio only with family consent.",
            responseMode: "manipulation",
            supports: ["three-section mat with real calming objects", "support-level notes; board photographed only with family consent"],
          },
        },
      },
    },
  ],
};

export const sel68Fall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Board",
  reviewedAt: "2026-11-07T00:00:00Z",
  standards: [
    "aivo.sel.6.four-part-stress-story",
    "aivo.sel.6.rate-stress-technique",
    "aivo.sel.6.three-viewpoint-analysis",
    "aivo.sel.6.cool-down-group-chat",
    "aivo.sel.6.name-pressure-moves",
    "aivo.sel.7.spot-skew-and-delay",
    "aivo.sel.8.raise-missed-work",
    "aivo.sel.8.pause-before-sending",
  ],
  releaseNotes:
    "Version 1.0.0: first grades 6-8 pack for harmony (sel) (K12-4 Wave 4), replacing the fail-closed 'still being checked' card for grades 6, 7 and 8. AI-authored; this sealed attestation is self-asserted — the curriculum owner's approval of the pack PR is the review of record. Content: one robotics-club through-line (Team Voltage's ten days before a regional showcase) teaches eight k12w1 SEL skills across grades 6-8 — mapping a stress moment, testing a calming technique with before/after ratings, three-sided perspective-taking, raising missed work with a teammate first, cooling a group chat, parking a hot draft, naming pressure moves in person and online, and slowing a decision bent by mood, rush, or the group — with a trusted-adult pathway, reasoning-based rubrics, authored variants for all five functioning levels, and seven checksum-verified inline-SVG assets.",
});
