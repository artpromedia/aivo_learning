/**
 * Speech & Language, Grade 9 — Fall 2026.
 *
 * Complete authored instructional sequence anchored on the
 * `asha-speech-9-12` graph: adapting register for an audience
 * (asha.speech.9.audience), organizing extended explanations
 * (asha.speech.10.discourse), communicating support needs
 * (asha.speech.11.self-advocacy), and professional communication
 * (asha.speech.12.professional). The arc moves from direct instruction on
 * register, discourse structure, and the self-advocacy script through
 * guided and independent practice with formative checks, reteaching with
 * new representations, transfer to community and workplace contexts, and
 * summative evidence with rubrics.
 *
 * High-school register throughout: presentation skills, social
 * pragmatics, and self-advocacy for teens heading toward work, interviews,
 * and adult services. Low-communication variants treat AAC, pointing, and
 * partner-mediated exchanges as first-class ways to communicate — never as
 * watered-down text.
 */
import type { ContentPack } from "../types.js";
import { sealAuthoredPack } from "../digest.js";

const REGISTER_SCALE_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 260 90'><defs><linearGradient id='reg' x1='0' y1='0' x2='1' y2='0'><stop offset='0' stop-color='#8bc'/><stop offset='1' stop-color='#348'/></linearGradient></defs><rect x='20' y='40' width='220' height='12' rx='6' fill='url(#reg)'/><circle cx='40' cy='22' r='8' fill='#666'/><line x1='40' y1='30' x2='40' y2='40' stroke='#666' stroke-width='2'/><text x='40' y='68' font-size='9' text-anchor='middle' font-family='sans-serif'>Friend</text><circle cx='130' cy='22' r='8' fill='#666'/><line x1='130' y1='30' x2='130' y2='40' stroke='#666' stroke-width='2'/><text x='130' y='68' font-size='9' text-anchor='middle' font-family='sans-serif'>Teacher</text><circle cx='220' cy='22' r='8' fill='#666'/><line x1='220' y1='30' x2='220' y2='40' stroke='#666' stroke-width='2'/><text x='220' y='68' font-size='9' text-anchor='middle' font-family='sans-serif'>Interviewer</text><text x='20' y='84' font-size='9' font-family='sans-serif' fill='#8bc'>casual</text><text x='240' y='84' font-size='9' text-anchor='end' font-family='sans-serif' fill='#348'>formal</text></svg>`;
const TALK_MAP_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 70'><g font-family='sans-serif' font-size='9' text-anchor='middle'><rect x='5' y='20' width='50' height='30' rx='5' fill='#fda' stroke='#a70'/><text x='30' y='38'>Hook</text><rect x='75' y='20' width='55' height='30' rx='5' fill='#adf' stroke='#07a'/><text x='102' y='38'>Main idea</text><rect x='150' y='20' width='60' height='30' rx='5' fill='#cfa' stroke='#470'/><text x='180' y='34'>Points</text><text x='180' y='45'>1 - 2 - 3</text><rect x='230' y='20' width='60' height='30' rx='5' fill='#fac' stroke='#a07'/><text x='260' y='38'>Wrap-up</text></g><g stroke='#555' stroke-width='2' fill='#555'><line x1='55' y1='35' x2='72' y2='35'/><polygon points='72,31 78,35 72,39'/><line x1='130' y1='35' x2='147' y2='35'/><polygon points='147,31 153,35 147,39'/><line x1='210' y1='35' x2='227' y2='35'/><polygon points='227,31 233,35 227,39'/></g></svg>`;
const LISTENER_CUES_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 240 110'><g font-family='sans-serif' font-size='9' text-anchor='middle'><circle cx='60' cy='30' r='12' fill='#fc9' stroke='#963'/><line x1='60' y1='42' x2='55' y2='80' stroke='#963' stroke-width='3'/><line x1='57' y1='55' x2='40' y2='48' stroke='#963' stroke-width='3'/><line x1='57' y1='55' x2='42' y2='62' stroke='#963' stroke-width='3'/><text x='60' y='98'>Leaning in, nodding</text><circle cx='180' cy='30' r='12' fill='#9cf' stroke='#369'/><line x1='180' y1='42' x2='180' y2='80' stroke='#369' stroke-width='3'/><line x1='168' y1='58' x2='192' y2='58' stroke='#369' stroke-width='4'/><circle cx='215' cy='22' r='9' fill='#fff' stroke='#369' stroke-width='2'/><line x1='215' y1='22' x2='215' y2='16' stroke='#369' stroke-width='2'/><line x1='215' y1='22' x2='220' y2='24' stroke='#369' stroke-width='1.5'/><text x='180' y='98'>Arms crossed, eyeing clock</text></g></svg>`;
const SUPPORT_CARDS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 280 60'><g font-family='sans-serif' font-size='9' text-anchor='middle'><rect x='5' y='10' width='80' height='40' rx='6' fill='#def' stroke='#369' stroke-width='2'/><text x='45' y='28'>Extra time</text><text x='45' y='40'>to answer</text><rect x='100' y='10' width='80' height='40' rx='6' fill='#efd' stroke='#693' stroke-width='2'/><text x='140' y='28'>Directions</text><text x='140' y='40'>in writing</text><rect x='195' y='10' width='80' height='40' rx='6' fill='#fed' stroke='#963' stroke-width='2'/><text x='235' y='28'>Check-in</text><text x='235' y='40'>before I present</text></g></svg>`;
const INTERVIEW_SCENE_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 220 110'><rect x='60' y='60' width='100' height='10' fill='#a86'/><rect x='70' y='70' width='8' height='30' fill='#a86'/><rect x='142' y='70' width='8' height='30' fill='#a86'/><circle cx='40' cy='45' r='12' fill='#fc9' stroke='#963'/><line x1='40' y1='57' x2='40' y2='90' stroke='#963' stroke-width='3'/><line x1='40' y1='68' x2='58' y2='62' stroke='#963' stroke-width='3'/><circle cx='180' cy='45' r='12' fill='#9cf' stroke='#369'/><line x1='180' y1='57' x2='180' y2='90' stroke='#369' stroke-width='3'/><line x1='180' y1='68' x2='162' y2='62' stroke='#369' stroke-width='3'/><circle cx='110' cy='20' r='12' fill='#fff' stroke='#555' stroke-width='2'/><line x1='110' y1='20' x2='110' y2='12' stroke='#555' stroke-width='2'/><line x1='110' y1='20' x2='116' y2='22' stroke='#555' stroke-width='1.5'/><text x='110' y='106' font-size='9' text-anchor='middle' font-family='sans-serif'>Interview: greeting across the table</text></svg>`;
const PRESENTER_CHECKLIST_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 180 110'><rect x='10' y='5' width='160' height='100' rx='8' fill='#ffe' stroke='#aa5' stroke-width='2'/><text x='90' y='24' font-size='11' text-anchor='middle' font-family='sans-serif' font-weight='bold'>Speaker check</text><g font-family='sans-serif' font-size='9'><rect x='22' y='34' width='10' height='10' fill='none' stroke='#555'/><path d='M23 39 l3 4 l6 -8' stroke='#282' stroke-width='2' fill='none'/><text x='40' y='43'>Face the audience</text><rect x='22' y='52' width='10' height='10' fill='none' stroke='#555'/><path d='M23 57 l3 4 l6 -8' stroke='#282' stroke-width='2' fill='none'/><text x='40' y='61'>Loud enough to reach the back</text><rect x='22' y='70' width='10' height='10' fill='none' stroke='#555'/><path d='M23 75 l3 4 l6 -8' stroke='#282' stroke-width='2' fill='none'/><text x='40' y='79'>Pause between points</text><rect x='22' y='88' width='10' height='10' fill='none' stroke='#555'/><text x='40' y='97'>End with the wrap-up line</text></g></svg>`;

const draft: Omit<ContentPack, "review"> = {
  id: "speech-9-fall-2026",
  title: "Speech & Language · Grade 9 · Fall 2026",
  version: "2.0.0",
  schemaVersion: 1,
  subject: "speech",
  gradeBand: "9",
  skillGraphRefs: ["asha-speech-9-12"],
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
        "Full scenario prompts with realistic teen and workplace language; learners respond by selecting, speaking, recording, or sequencing without added scaffolds.",
      supports: ["read-aloud prompt audio", "scenario replay button"],
      responseModes: ["selection", "verbal", "manipulation"],
    },
    SUPPORTED: {
      description:
        "Scenarios are chunked into one decision at a time with a modeled example of the target register before each item; choice sets stay at three or fewer, sentence starters are always visible, and extra thinking time is on.",
      supports: [
        "modeled register example before each item",
        "sentence-starter bank on screen",
        "extra thinking time",
      ],
      responseModes: ["selection", "verbal", "pointing"],
    },
    LOW_VERBAL: {
      description:
        "Speaking tasks accept a single word, short phrase, or scripted sentence read from a card; scenario judgments become touch responses. Communication competence is scored on message success, never on sentence length.",
      supports: ["scripted phrase cards to read or point to", "single-word answer stems"],
      responseModes: ["single_word", "pointing", "selection"],
    },
    NON_VERBAL: {
      description:
        "Every task is answerable by tapping, dragging, or pointing — including AAC symbol selection for greetings and requests. Presentation and advocacy evidence comes from selecting, sequencing, or composing messages on a device, never from speech.",
      supports: ["AAC core-board overlay with social phrases", "drag-to-order discourse cards"],
      responseModes: ["selection", "pointing", "aac_symbol", "manipulation"],
    },
    PRE_SYMBOLIC: {
      description:
        "Items reduce to facilitator-mediated, real-partner exchanges appropriate to a teen: greeting a familiar adult with a wave or handshake, handing over a help card, and choosing between two real objects to signal a preference. Evidence is the observed exchange — initiation, orientation to the partner, and acceptance of a turn.",
      supports: [
        "partner-assisted greeting and request routines",
        "physical help-card and preference-object exchange kit",
      ],
      responseModes: ["gesture", "manipulation", "eye_gaze"],
    },
  },
  assets: [
    {
      id: "img-register-scale",
      kind: "inline_svg",
      src: REGISTER_SCALE_SVG,
      alt: "A horizontal scale from casual to formal with three listeners marked along it: a friend at the casual end, a teacher in the middle, and an interviewer at the formal end.",
    },
    {
      id: "img-talk-map",
      kind: "inline_svg",
      src: TALK_MAP_SVG,
      alt: "A presentation map of four connected boxes with arrows: Hook, then Main idea, then Points 1-2-3, then Wrap-up.",
    },
    {
      id: "img-listener-cues",
      kind: "inline_svg",
      src: LISTENER_CUES_SVG,
      alt: "Two listeners side by side: one leaning in and nodding, and one with arms crossed glancing at a wall clock.",
    },
    {
      id: "img-support-cards",
      kind: "inline_svg",
      src: SUPPORT_CARDS_SVG,
      alt: "Three self-advocacy support cards: extra time to answer, directions in writing, and a check-in before I present.",
    },
    {
      id: "img-interview-scene",
      kind: "inline_svg",
      src: INTERVIEW_SCENE_SVG,
      alt: "An interview scene: two people greeting each other across a table with a wall clock above them.",
    },
    {
      id: "img-presenter-checklist",
      kind: "inline_svg",
      src: PRESENTER_CHECKLIST_SVG,
      alt: "A speaker checklist card with items: face the audience, loud enough to reach the back, pause between points, and end with the wrap-up line; the first three are checked off.",
    },
  ],
  activities: [
    // ─────────────────────────── instruction ───────────────────────────
    {
      id: "speech-9-inst-01",
      title: "Register: match your words to your listener",
      skillId: "asha.speech.9.audience",
      type: "narration",
      phase: "instruction",
      prompt:
        "Every message has a register — how casual or formal it sounds. Watch the scale: the same news, three ways. To a friend: 'dude, I made the team!' To a teacher: 'I wanted to let you know I made the soccer team.' To an interviewer: 'I'm proud to say I earned a spot on the varsity soccer team.' The message is identical; the words, tone, and detail shift to fit the listener. Before you speak, ask: who is listening, and what do they expect?",
      difficulty: "intro",
      assetRefs: ["img-register-scale"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Same news, different words. Friend: casual. Teacher: polite. Interviewer: formal. Point to each listener on the scale as their version plays.",
            responseMode: "pointing",
            supports: ["each listener highlights while their version plays", "one example per screen"],
          },
          NON_VERBAL: {
            prompt:
              "Three versions of one message play with captions. Tap the listener on the scale who matches each version you hear.",
            responseMode: "pointing",
            supports: ["tap-along listener highlighting", "captioned examples, no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: practice two real greetings with the learner — a casual wave for a peer who enters the room, and an offered handshake for an adult visitor. Model each, then invite the learner to greet each partner; accept any oriented gesture toward the right partner.",
            responseMode: "gesture",
            supports: ["partner-assisted greeting routine with two live partners", "modeled wave and handshake with wait time"],
          },
        },
      },
    },
    {
      id: "speech-9-inst-02",
      title: "Build a talk with a map",
      skillId: "asha.speech.10.discourse",
      type: "narration",
      phase: "instruction",
      prompt:
        "Strong explanations follow a map so listeners never get lost. Hook: one line that earns attention — a question or surprising fact. Main idea: say your point in a single sentence. Points 1-2-3: give your reasons or steps in order, with a signpost word before each one — 'first', 'next', 'finally'. Wrap-up: repeat the main idea in fresh words and tell the audience what to do or remember. Watch me map a talk about why our school should add a late bus.",
      difficulty: "intro",
      assetRefs: ["img-talk-map"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "A talk has four parts: Hook. Main idea. Points 1-2-3. Wrap-up. Point to each box on the map as it lights up.",
            responseMode: "pointing",
            supports: ["one map box lights up at a time", "spoken and printed part names"],
          },
          NON_VERBAL: {
            prompt:
              "The four parts of a talk light up on the map in order while captions play. Tap each box as it lights up to follow the structure.",
            responseMode: "pointing",
            supports: ["tap-along map highlighting", "captioned narration, no spoken response required"],
          },
        },
      },
    },
    {
      id: "speech-9-inst-03",
      title: "The self-advocacy script",
      skillId: "asha.speech.11.self-advocacy",
      type: "narration",
      phase: "instruction",
      prompt:
        "Self-advocacy is a skill with a script, not a favor you beg for. Three moves. Name the barrier: 'Spoken directions move too fast for me.' Name the support that works: 'Directions in writing help me get it right the first time.' Make the request: 'Could you post the steps on the board?' Barrier, support, request — calm and specific. You are the expert on what helps you learn; this script is how you put that expertise into words.",
      difficulty: "intro",
      assetRefs: ["img-support-cards"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Three moves: barrier, support, request. Short version: 'Too fast. Writing helps. Please post it.' Point to each support card as it is named.",
            responseMode: "pointing",
            supports: ["three-word script cards to read or point to", "one move modeled at a time"],
          },
          NON_VERBAL: {
            prompt:
              "Watch each support card light up while its script plays with captions. Tap the card that shows the support being requested.",
            responseMode: "pointing",
            supports: ["AAC overlay with 'I need', 'help', and support symbols", "tap-along card highlighting"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: set up the learner's real help card within reach during a slightly-too-hard task. Model tapping the card and immediately receiving help. Then wait; when the learner touches, lifts, or looks at the card, honor it as a request right away.",
            responseMode: "manipulation",
            supports: ["physical help-card exchange kit", "immediate honoring of any card-directed gesture or gaze"],
          },
        },
      },
    },
    // ─────────────────────────── guided practice ────────────────────────
    {
      id: "speech-9-guided-01",
      title: "Pick the opening that fits the room",
      skillId: "asha.speech.9.audience",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "You are introducing a guest speaker at a school assembly — students AND staff are in the audience. Think about the register scale before you choose. Which opening fits the audience and the occasion?",
      difficulty: "intro",
      assetRefs: ["img-register-scale"],
      choices: [
        {
          id: "formal",
          label: "Good morning, everyone. It's my honor to introduce today's speaker.",
          correct: true,
        },
        { id: "casual", label: "Hey guys, so this dude is here to talk about whatever.", correct: false },
        { id: "none", label: "You don't need an intro — just start clapping.", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt:
              "An assembly: students and staff. Tap the opening line that matches a formal room.",
            responseMode: "selection",
            supports: ["choices read aloud with captions", "register scale shown beside the choices"],
          },
        },
      },
    },
    {
      id: "speech-9-guided-02",
      title: "Order the parts of the talk",
      skillId: "asha.speech.10.discourse",
      type: "drag_drop",
      phase: "guided_practice",
      prompt:
        "Here are the four parts of a talk about starting a coding club — scrambled. Drag them onto the talk map in the order a listener needs: hook first, wrap-up last.",
      difficulty: "core",
      assetRefs: ["img-talk-map"],
      choices: [
        { id: "hook", label: "“What if an app you built ran on every phone in this school?”", value: "slot-1" },
        { id: "main", label: "“We should start a coding club this semester.”", value: "slot-2" },
        { id: "points", label: "“First, it's free. Next, a teacher volunteered. Finally, thirty students signed up.”", value: "slot-3" },
        { id: "wrap", label: "“A coding club costs nothing and thirty of us are ready — sign the sheet by Friday.”", value: "slot-4" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Drag each card to its map box: hook, main idea, points, wrap-up.",
            responseMode: "manipulation",
            supports: ["cards read aloud on touch", "map box names spoken when a card hovers"],
          },
          NON_VERBAL: {
            prompt: "Drag the four talk cards onto the map in order, hook to wrap-up.",
            responseMode: "manipulation",
            supports: ["snap-to-slot assistance", "captioned card audio, no spoken response required"],
          },
        },
      },
    },
    {
      id: "speech-9-guided-03",
      title: "Read the room",
      skillId: "asha.speech.9.audience",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Mid-presentation, you notice a listener with crossed arms glancing at the clock. Look at the cue picture, then let's decode it together. What is that body language most likely telling you?",
      difficulty: "core",
      assetRefs: ["img-listener-cues"],
      choices: [
        {
          id: "wrapup",
          label: "Time to tighten up — get to the point or invite a question",
          correct: true,
        },
        { id: "more", label: "They are fascinated — add more technical details", correct: false },
        { id: "louder", label: "They want you to speak faster and louder", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Crossed arms, eyes on the clock. What does it mean? Tap the answer.",
            responseMode: "selection",
            supports: ["cue picture zoomed with the clock circled", "choices shortened to key words"],
          },
          NON_VERBAL: {
            prompt:
              "Tap the listener who is ready for you to finish, then tap what a speaker should do next.",
            responseMode: "pointing",
            supports: ["two-step tap with the picture as the answer space", "captioned prompt, no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: during a shared activity, exaggerate two live cues — lean in with open hands (keep going) then turn slightly away and check your watch (time to stop). Pause after each; accept the learner continuing or stopping the activity as reading the cue.",
            responseMode: "gesture",
            supports: ["live partner cue modeling with wait time", "consistent pairing of cue and outcome across sessions"],
          },
        },
      },
    },
    // ────────────────────────── formative checks ────────────────────────
    {
      id: "speech-9-form-01",
      title: "Check: choose the transition",
      skillId: "asha.speech.10.discourse",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "In your robotics-club talk you just finished explaining how the team builds its robots, and now you want to talk about competition season. Which transition keeps the audience with you?",
      difficulty: "core",
      choices: [
        {
          id: "bridge",
          label:
            "“Now that you've seen how we build the robots, let me show you what happens when they compete.”",
          correct: true,
        },
        { id: "flat", label: "“Anyway. Different topic now.”", correct: false },
        { id: "shrug", label: "“So yeah. Competitions exist, I guess.”", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "speech-9-form-02",
      title: "Check: shift the register yourself",
      skillId: "asha.speech.9.audience",
      type: "voice",
      phase: "formative_check",
      prompt:
        "Your friend just got this text from you: 'gonna be late, my bad.' Now say the version you would send your teacher about arriving late to class — one polite sentence.",
      expectedAnswer:
        "i'm sorry i will be late|i apologize for being late|i'm sorry i'm running late|please excuse me for being late|i wanted to let you know i will be late",
      difficulty: "core",
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Teacher version of 'gonna be late, my bad.' Read the polite card aloud, or say 'sorry, late.'",
            responseMode: "single_word",
            evidenceClaim: { demand: "reconstruction", note: "Reads a supplied polite card or a two-word form: evidences choosing the polite register with a model, not formulating the polite sentence." },
            supports: ["scripted polite-sentence card to read", "two-word answer accepted"],
          },
        },
      },
    },
    {
      id: "speech-9-form-03",
      title: "Check: complaint or request?",
      skillId: "asha.speech.11.self-advocacy",
      type: "tap",
      phase: "formative_check",
      prompt:
        "A complaint names a problem; a self-advocacy request names a support. Tap every line that actually requests a support.",
      difficulty: "core",
      choices: [
        { id: "written", label: "“Could I get the directions in writing?”", correct: true },
        { id: "impossible", label: "“This class is impossible.”", correct: false },
        { id: "pause", label: "“Can I have a minute to gather my thoughts before I answer?”", correct: true },
        { id: "nobody", label: "“Nobody around here ever explains anything.”", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Tap only the lines that ask for a support.",
            responseMode: "selection",
            supports: ["lines read aloud with captions on touch", "request lines confirmed with a checkmark"],
          },
        },
      },
    },
    // ────────────────────────────── reteach ─────────────────────────────
    {
      id: "speech-9-reteach-01",
      title: "Reteach: register is a dress code for words",
      skillId: "asha.speech.9.audience",
      type: "narration",
      phase: "reteach",
      prompt:
        "Still deciding how formal to be? Try the dress-code test. You wouldn't wear pajamas to a job interview or a suit to shoot hoops — clothes match the setting, and words do too. Slang is pajama words: perfect with friends. Polite full sentences are school-clothes words. Titles and precise language — 'Good afternoon, Ms. Rivera' — are interview-suit words. Before you speak, picture the setting and dress your words for it.",
      difficulty: "intro",
      assetRefs: ["img-register-scale"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "Words are like clothes. Pajama words: friends. School words: teachers. Suit words: interviews. Point to the outfit that matches each listener.",
            responseMode: "pointing",
            supports: ["outfit icons paired with each listener", "one pairing shown at a time"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: offer two real greeting props — a fist-bump hand and a handshake hand — as a peer and then a visiting adult approach. Guide hand-under-hand if needed so the learner offers the matching greeting to each partner, then fade your support.",
            responseMode: "gesture",
            supports: ["hand-under-hand greeting practice with fading", "two live partners with contrasting roles"],
          },
        },
      },
    },
    {
      id: "speech-9-reteach-02",
      title: "Reteach: tell them three times",
      skillId: "asha.speech.10.discourse",
      type: "narration",
      phase: "reteach",
      prompt:
        "If the four-box map felt like a lot, use the older, simpler rule: tell them what you'll tell them, tell them, then tell them what you told them. One sentence of preview — 'I'm going to give you three reasons to join stage crew.' The middle — the three reasons, slowly, one at a time. One sentence of echo — 'Free pizza, real tools, and your name in the program: that's stage crew.' Preview, middle, echo. That's the whole structure.",
      difficulty: "intro",
      assetRefs: ["img-talk-map"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    // ──────────────────────── independent practice ──────────────────────
    {
      id: "speech-9-ind-01",
      title: "Same news, right audience",
      skillId: "asha.speech.9.audience",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "Your science-fair project won first place. Which version belongs in a thank-you email to the judges?",
      difficulty: "core",
      choices: [
        {
          id: "email",
          label:
            "“Thank you for the time you spent with my project — I'm honored it was selected for first place.”",
          correct: true,
        },
        { id: "chat", label: "“WE WON LOL 🏆🏆🏆”", correct: false },
        { id: "cold", label: "“First place. Obviously.”", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "speech-9-ind-02",
      title: "Map a how-to explanation",
      skillId: "asha.speech.10.discourse",
      type: "drag_drop",
      phase: "independent_practice",
      prompt:
        "You're explaining to a new club member how to check out equipment. Drag the four moves of a clear process explanation into speaking order.",
      difficulty: "core",
      assetRefs: ["img-presenter-checklist"],
      choices: [
        { id: "goal", label: "State the goal: “Here's how to check out a camera for the weekend.”", value: "slot-1" },
        { id: "steps", label: "Give the steps in order, with a signpost word before each one", value: "slot-2" },
        { id: "example", label: "Walk through one real example, start to finish", value: "slot-3" },
        { id: "invite", label: "Invite questions: “What part should I go over again?”", value: "slot-4" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Drag the four explanation moves into the order a listener needs.",
            responseMode: "manipulation",
            supports: ["cards read aloud with captions on touch", "snap-to-slot assistance"],
          },
        },
      },
    },
    {
      id: "speech-9-ind-03",
      title: "Strongest advocacy statement",
      skillId: "asha.speech.11.self-advocacy",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "You want extended time on Friday's history test. Which statement uses the full script — barrier, support, request?",
      difficulty: "core",
      choices: [
        {
          id: "script",
          label:
            "“I process written questions slowly, and extended time lets me show what I know. Could we set that up for Friday's test?”",
          correct: true,
        },
        { id: "complaint", label: "“Tests in this class are unfair.”", correct: false },
        { id: "giveup", label: "“I guess I'll just fail the test then.”", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Which line has all three: barrier, support, request? Tap it.",
            responseMode: "selection",
            supports: ["script moves color-coded inside each choice", "choices read aloud on touch"],
          },
        },
      },
    },
    {
      id: "speech-9-ind-04",
      title: "Record a signposted explanation",
      skillId: "asha.speech.10.discourse",
      type: "voice",
      phase: "independent_practice",
      prompt:
        "Pick something you genuinely know how to do — a game move, a recipe, a skateboard trick. Record a short explanation using 'first', 'next', and 'finally' — one sentence per step.",
      freeForm: true,
      difficulty: "core",
      rubric: {
        criteria: [
          {
            id: "signposts",
            description: "Uses sequential signpost words to mark each step",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Steps run together with no signpost words; listener cannot tell where one step ends.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Uses at least one signpost word, but order words are missing or repeated confusingly.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Marks each step with a distinct signpost ('first', 'next', 'finally') in correct order.",
              },
            ],
          },
          {
            id: "completeness",
            description: "Explanation could actually be followed by a listener",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Steps are missing or out of order; a listener could not complete the task.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Most steps present; a listener would need one clarifying question.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "All essential steps present and ordered; a listener could do the task from the recording alone.",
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
              "Teach me something in three short steps. Say one word or phrase per step: 'first...', 'next...', 'last...'.",
            responseMode: "single_word",
            supports: ["one-word-per-step accepted", "signpost starter cards on screen"],
          },
        },
      },
    },
    {
      id: "speech-9-ind-05",
      title: "Professional reply under pressure",
      skillId: "asha.speech.12.professional",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "Your shift manager texts: 'Any chance you can cover Saturday?' You can't. Which reply is professional AND honest?",
      difficulty: "stretch",
      assetRefs: ["img-interview-scene"],
      choices: [
        {
          id: "pro",
          label:
            "“I'm not available Saturday, but I could cover Sunday afternoon if that helps.”",
          correct: true,
        },
        { id: "oneword", label: "“nah”", correct: false },
        { id: "ghost", label: "Ignore the text until the shift has passed", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    // ─────────────────────────────── transfer ───────────────────────────
    {
      id: "speech-9-trans-01",
      title: "Coach voice: explaining to third graders",
      skillId: "asha.speech.9.audience",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "You volunteer with your cousin's third-grade soccer team and need to explain the offside rule. Your audience just changed from teammates to eight-year-olds. What's the right adaptation?",
      difficulty: "stretch",
      choices: [
        {
          id: "adapt",
          label: "Short sentences, everyday words, and a walk-through demonstration on the field",
          correct: true,
        },
        {
          id: "same",
          label: "Use the same technical explanation you gave your teammates",
          correct: false,
        },
        { id: "skip", label: "Skip the explanation — third graders can't learn rules", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "speech-9-trans-02",
      title: "Advocate in a brand-new place",
      skillId: "asha.speech.11.self-advocacy",
      type: "voice",
      phase: "transfer",
      prompt:
        "First day at a volunteer job. The coordinator is explaining five tasks at once, fast. Record what you would actually say, using the script: barrier, support, request.",
      freeForm: true,
      difficulty: "stretch",
      assetRefs: ["img-support-cards"],
      rubric: {
        criteria: [
          {
            id: "script-moves",
            description: "Includes the three script moves: barrier, support, request",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "States frustration or says nothing actionable; no support or request named.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Names a support or makes a request, but one script move is missing.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Names the barrier, the support that works, and a specific request the coordinator can act on.",
              },
            ],
          },
          {
            id: "tone",
            description: "Delivers the request in a calm, respectful register for a new workplace",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Tone is blaming, apologetic to the point of withdrawal, or too casual for a workplace.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Respectful overall with minor register slips (slang, trailing off).",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Calm, matter-of-fact workplace register throughout the request.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt:
              "New job, directions too fast. Say the short script: 'Too fast for me. One at a time helps. Can you show me the first one?' — or your own three short phrases.",
            responseMode: "single_word",
            supports: ["scripted phrase card to read aloud", "phrase-at-a-time recording accepted"],
          },
          NON_VERBAL: {
            prompt:
              "New job, directions too fast. Tap the support card you would hand the coordinator, then tap the message your device would speak.",
            responseMode: "aac_symbol",
            supports: ["AAC message bar with prebuilt request phrases", "support cards as tappable answer space"],
          },
        },
      },
    },
    // ─────────────────────────────── summative ──────────────────────────
    {
      id: "speech-9-summ-01",
      title: "Audience analysis: the big adaptation",
      skillId: "asha.speech.9.audience",
      type: "multiple_choice",
      phase: "summative",
      prompt:
        "You built a slide deck on climate data for your AP class. Tomorrow you give the SAME talk to fifth graders. You get one hour to revise. Which revision plan shows real audience analysis?",
      difficulty: "stretch",
      choices: [
        {
          id: "revise",
          label:
            "Swap jargon for everyday words, cut the data tables to one big chart, and open with a question kids care about",
          correct: true,
        },
        { id: "identical", label: "Keep the slides identical — good content is good content", correct: false },
        { id: "cancel", label: "Cancel the presentation — fifth graders won't get it", correct: false },
      ],
      rubric: {
        criteria: [
          {
            id: "adaptation-choice",
            description: "Selects revisions that change language, evidence, and hook for the new audience",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Chooses to keep or abandon the talk rather than adapt it.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Chooses adaptation after prompting to compare the two audiences.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Independently selects the full adaptation on the first attempt.",
              },
            ],
          },
          {
            id: "justification",
            description: "Explains WHY each revision serves fifth graders (follow-up turn)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "No reason given, or restates the answer choice." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Gives one audience-based reason (e.g., 'kids don't know those words').",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Connects each revision to a specific audience need: vocabulary, attention, background knowledge.",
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
              "Same talk, new audience: fifth graders. Tap the revision plan that changes words, evidence, and hook for kids.",
            responseMode: "selection",
            supports: ["plans read aloud with captions", "audience icons beside each plan"],
          },
        },
      },
    },
    {
      id: "speech-9-summ-02",
      title: "Deliver the thirty-second opening",
      skillId: "asha.speech.10.discourse",
      type: "voice",
      phase: "summative",
      prompt:
        "Final recording: deliver the first thirty seconds of a talk on a topic you choose — hook, main idea, and a preview of your three points. Use the speaker checklist before you press record.",
      freeForm: true,
      difficulty: "stretch",
      assetRefs: ["img-presenter-checklist", "img-talk-map"],
      rubric: {
        criteria: [
          {
            id: "structure",
            description: "Opening contains hook, main idea, and a preview of the points",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Starts mid-content; no identifiable hook or main-idea sentence.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Two of the three opening elements present and identifiable.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Hook, one-sentence main idea, and a numbered preview all present in order.",
              },
            ],
          },
          {
            id: "delivery",
            description: "Delivery supports the message: audible volume and deliberate pauses",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Inaudible, rushed, or trails off; no pauses between elements.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Audible with occasional rushing; pauses at some element boundaries.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Consistently audible, paced, with a clear pause between hook, main idea, and preview.",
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
              "Record your opening in three short pieces: your hook phrase, your main idea phrase, your three point words. Pause between pieces as long as you need.",
            responseMode: "single_word",
            supports: ["piece-by-piece recording with pauses", "talk-map cards as prompts for each piece"],
          },
        },
      },
    },
    {
      id: "speech-9-summ-03",
      title: "The interview question",
      skillId: "asha.speech.12.professional",
      type: "multiple_choice",
      phase: "summative",
      prompt:
        "Mock interview, final question: 'Tell me about a challenge you've faced.' Which answer shows professional communication?",
      difficulty: "stretch",
      assetRefs: ["img-interview-scene"],
      choices: [
        {
          id: "strategy",
          label:
            "“Reading long instructions takes me extra time, so I break them into steps and check each one off — that system got me through my hardest class.”",
          correct: true,
        },
        { id: "deny", label: "“I don't have weaknesses,” said with a smile", correct: false },
        {
          id: "overshare",
          label: "List every difficulty you've ever had, in detail, for five minutes",
          correct: false,
        },
      ],
      rubric: {
        criteria: [
          {
            id: "answer-quality",
            description: "Recognizes the challenge-plus-strategy structure of a strong interview answer",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Chooses denial or oversharing; does not identify the strategy-based answer.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Identifies the strong answer after a hint about what interviewers listen for.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Independently selects the answer pairing an honest challenge with a working strategy.",
              },
            ],
          },
          {
            id: "transfer-explanation",
            description: "Frames their OWN challenge-plus-strategy answer (follow-up turn)",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Cannot name a personal example, or names a challenge with no strategy.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Names a personal challenge and strategy with prompting for the strategy half.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Independently states a personal challenge and the specific strategy that manages it.",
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

export const speech9Fall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Board",
  reviewedAt: "2026-07-01T00:00:00Z",
  standards: [
    "asha.speech.9.audience",
    "asha.speech.10.discourse",
    "asha.speech.11.self-advocacy",
    "asha.speech.12.professional",
  ],
  releaseNotes:
    "Version 2.0.0: replaces the 5-activity placeholder with a complete 21-activity instructional sequence on audience register, discourse organization, self-advocacy scripting, and professional communication — instruction through guided/independent practice, formative checks, reteaching, community/workplace transfer, and rubric-scored summative evidence, with authored variants for all five functioning levels and six checksum-verified inline-SVG assets.",
});
