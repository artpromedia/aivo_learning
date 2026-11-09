/**
 * Social-Emotional Learning, K-2 band — Fall 2026 (second-semester
 * continuation).
 *
 * Complete authored instructional sequence anchored on `casel-sel-k2`,
 * positioned as the continuation of `sel-k-fall-2026`: where the first
 * pack taught SELF (naming feelings, calming strategies), this one teaches
 * TOGETHER — Relationship Skills (turn-taking with a sand timer, sharing
 * plans, kind joining words) and Responsible Decision-Making (the
 * Stop-Think-Choose traffic light for safe and kind choices), with one
 * social-awareness bridge item. All scenarios, visuals, and prompts are
 * disjoint from the first-semester pack.
 *
 * SEL rubrics score OBSERVABLE behaviors (what the learner says, hands
 * over, or places), never inner states. Every activity declares its
 * functioning levels explicitly, and every LOW_VERBAL / NON_VERBAL /
 * PRE_SYMBOLIC claim carries an authored variant.
 */
import type { ContentPack } from "../types.js";
import { sealAuthoredPack } from "../digest.js";

const TURN_BOARD_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 220 120'><rect x='6' y='10' width='98' height='84' rx='10' fill='#7aa8d6' stroke='#345f8a' stroke-width='3'/><text x='34' y='44' font-size='16' fill='#fff'>MY</text><text x='22' y='70' font-size='16' fill='#fff'>TURN</text><rect x='116' y='10' width='98' height='84' rx='10' fill='#e8e8e8' stroke='#888' stroke-width='3'/><text x='134' y='44' font-size='16' fill='#666'>YOUR</text><text x='134' y='70' font-size='16' fill='#666'>TURN</text><path d='M92 106 q18 14 36 0' stroke='#3f9c47' stroke-width='4' fill='none'/><polygon points='128,106 134,97 137,109' fill='#3f9c47'/></svg>`;
const TRAFFIC_LIGHT_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 170 210'><rect x='20' y='10' width='70' height='190' rx='14' fill='#333'/><circle cx='55' cy='48' r='24' fill='#d43a2f'/><circle cx='55' cy='105' r='24' fill='#f4c430'/><circle cx='55' cy='162' r='24' fill='#3f9c47'/><text x='96' y='53' font-size='13' fill='#d43a2f'>STOP</text><text x='96' y='110' font-size='13' fill='#a8821c'>THINK</text><text x='96' y='167' font-size='13' fill='#2c6e32'>CHOOSE</text></svg>`;
const SAND_TIMER_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 120 160'><rect x='22' y='8' width='76' height='12' rx='4' fill='#8a5a33'/><rect x='22' y='140' width='76' height='12' rx='4' fill='#8a5a33'/><path d='M34 20 L86 20 L62 80 L86 140 L34 140 L58 80 Z' fill='#dff0fa' stroke='#7a9cc6' stroke-width='3'/><polygon points='42,26 78,26 60,70' fill='#f4c430'/><polygon points='48,132 72,132 60,112' fill='#f4c430'/><line x1='60' y1='74' x2='60' y2='112' stroke='#f4c430' stroke-width='3'/></svg>`;
const PLAYGROUND_GATE_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 260 140'><rect x='0' y='96' width='170' height='44' fill='#bcd9a0'/><rect x='170' y='96' width='90' height='44' fill='#9a9a9a'/><line x1='176' y1='118' x2='194' y2='118' stroke='#fff' stroke-width='3'/><line x1='204' y1='118' x2='222' y2='118' stroke='#fff' stroke-width='3'/><line x1='232' y1='118' x2='250' y2='118' stroke='#fff' stroke-width='3'/><rect x='10' y='56' width='6' height='42' fill='#8a5a33'/><rect x='38' y='56' width='6' height='42' fill='#8a5a33'/><rect x='66' y='56' width='6' height='42' fill='#8a5a33'/><rect x='94' y='56' width='6' height='42' fill='#8a5a33'/><rect x='122' y='56' width='6' height='42' fill='#8a5a33'/><rect x='6' y='62' width='126' height='6' fill='#a8763e'/><rect x='6' y='82' width='126' height='6' fill='#a8763e'/><polygon points='134,56 160,48 160,92 134,98' fill='#c89454'/><circle cx='150' cy='104' r='9' fill='#d43a2f'/><path d='M160 104 q14 -6 26 2' stroke='#666' stroke-width='2' fill='none' stroke-dasharray='4 3'/><polygon points='188,108 182,100 192,100' fill='#666'/></svg>`;
const CRAYONS_SIX_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 240 90'><polygon points='10,30 32,30 21,12' fill='#d43a2f'/><rect x='10' y='30' width='22' height='52' fill='#d43a2f'/><polygon points='48,30 70,30 59,12' fill='#f4832f'/><rect x='48' y='30' width='22' height='52' fill='#f4832f'/><polygon points='86,30 108,30 97,12' fill='#f4c430'/><rect x='86' y='30' width='22' height='52' fill='#f4c430'/><polygon points='124,30 146,30 135,12' fill='#3f9c47'/><rect x='124' y='30' width='22' height='52' fill='#3f9c47'/><polygon points='162,30 184,30 173,12' fill='#4a7fb5'/><rect x='162' y='30' width='22' height='52' fill='#4a7fb5'/><polygon points='200,30 222,30 211,12' fill='#8a5ba8'/><rect x='200' y='30' width='22' height='52' fill='#8a5ba8'/></svg>`;
const KIND_WORDS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 240 130'><rect x='8' y='8' width='104' height='38' rx='12' fill='#e8f1fb' stroke='#7a9cc6' stroke-width='2'/><polygon points='34,46 46,46 36,58' fill='#e8f1fb' stroke='#7a9cc6'/><text x='22' y='32' font-size='12' fill='#345f8a'>Can I play?</text><rect x='126' y='16' width='104' height='38' rx='12' fill='#fdeef4' stroke='#e884a8' stroke-width='2'/><polygon points='196,54 208,54 198,66' fill='#fdeef4' stroke='#e884a8'/><text x='144' y='40' font-size='12' fill='#a84a6e'>Your turn!</text><rect x='62' y='80' width='110' height='38' rx='12' fill='#eaf7ea' stroke='#3f9c47' stroke-width='2'/><text x='80' y='104' font-size='12' fill='#2c6e32'>Thank you!</text></svg>`;

const draft: Omit<ContentPack, "review"> = {
  id: "sel-k2-fall-2026",
  title: "Social-Emotional Learning · K-2 · Fall 2026 — Friendship Builders",
  version: "2.0.0",
  schemaVersion: 1,
  subject: "sel",
  gradeBand: "K",
  skillGraphRefs: ["casel-sel-k2"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: "2026-07-01T00:00:00Z",
  defaultAdaptations: {
    maxOnScreenChoices: 3,
    extraThinkingTimeMs: 6000,
    forceSubtitles: true,
    reducedMotion: true,
  },
  levelAdaptations: {
    STANDARD: {
      description:
        "Full spoken and written social scenarios with turn-board, timer, and traffic-light visuals; learners respond by selecting, speaking, dragging, or drawing without additional scaffolds.",
      supports: ["read-aloud prompt audio", "scenario visuals beside every choice set"],
      responseModes: ["selection", "verbal", "manipulation", "drawing"],
    },
    SUPPORTED: {
      description:
        "Scenarios are told one sentence at a time and role-played with puppets before each question; choice sets stay at three or fewer and extra thinking time is always on.",
      supports: ["puppet role-play before each item", "reduced choice sets", "extra thinking time"],
      responseModes: ["selection", "verbal", "pointing"],
    },
    LOW_VERBAL: {
      description:
        "Sharing and safety items accept a short phrase, a single word, or a touch: joining words can be picked from printed word cards, and Stop-Think-Choose steps can be answered by pointing at the light.",
      supports: ["printed kind-word cards to tap or hand over", "single-word and point answers accepted"],
      responseModes: ["single_word", "pointing", "selection"],
    },
    NON_VERBAL: {
      description:
        "Every item is answerable by pointing, tapping, or dragging: turn-taking evidence comes from moving the turn card or handing over a token, safety evidence from sorting choice cards onto the red or green light, never from speech.",
      supports: ["drag-to-sort choice cards on the traffic light", "turn-token hand-over boards"],
      responseModes: ["pointing", "selection", "manipulation"],
    },
    PRE_SYMBOLIC: {
      description:
        "Items reduce to real turn-taking and sorting routines: the facilitator runs short games with one toy, a real sand timer, and red/green baskets, reading the response from whether the learner hands the toy over, waits, reaches, or places cards; social evidence is observed action, never symbols.",
      supports: ["real sand timer, turn token, and red/green sorting baskets", "facilitator hand-over and wait observation script"],
      responseModes: ["manipulation", "gesture"],
    },
  },
  assets: [
    {
      id: "img-turn-board",
      kind: "inline_svg",
      src: TURN_BOARD_SVG,
      alt: "A turn-taking board with two cards, MY TURN in blue and YOUR TURN in gray, and a green arrow showing the turn passing between them.",
    },
    {
      id: "img-traffic-light",
      kind: "inline_svg",
      src: TRAFFIC_LIGHT_SVG,
      alt: "A stop-think-choose traffic light: a red light labeled STOP, a yellow light labeled THINK, and a green light labeled CHOOSE.",
    },
    {
      id: "img-sand-timer",
      kind: "inline_svg",
      src: SAND_TIMER_SVG,
      alt: "An hourglass sand timer with yellow sand falling from the top bulb into a small pile in the bottom bulb.",
    },
    {
      id: "img-playground-gate",
      kind: "inline_svg",
      src: PLAYGROUND_GATE_SVG,
      alt: "A playground fence with an open gate; a red ball is rolling through the gate toward a gray street with white lane lines.",
    },
    {
      id: "img-crayons-six",
      kind: "inline_svg",
      src: CRAYONS_SIX_SVG,
      alt: "Six crayons in a row: red, orange, yellow, green, blue, and purple.",
    },
    {
      id: "img-kind-words",
      kind: "inline_svg",
      src: KIND_WORDS_SVG,
      alt: "Three speech bubbles with kind words: 'Can I play?', 'Your turn!', and 'Thank you!'.",
    },
  ],
  activities: [
    // ─────────────────────────── instruction ───────────────────────────
    {
      id: "sel-k2-inst-01",
      title: "Ask, wait, trade: how turns work",
      skillId: "casel.k2.relationship.share",
      type: "narration",
      phase: "instruction",
      prompt:
        "Friends take turns, and turns have three steps: ASK, WAIT, TRADE. Watch me with the turn board. I ASK: 'Can I have a turn when you are done?' Then I WAIT while the sand timer runs — the card says YOUR TURN. When the sand runs out, we TRADE: the toy comes to me and the card flips to MY TURN. Ask, wait, trade — that is how both friends get to play.",
      difficulty: "intro",
      assetRefs: ["img-turn-board", "img-sand-timer"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Turns: ask, wait, trade. Point to the turn card. Point to the timer. Point to the trade arrow.",
            responseMode: "pointing",
            supports: ["each step highlights as it is named", "step words printed under each picture"],
          },
          NON_VERBAL: {
            prompt: "The turn card, the timer, and the trade arrow light up one at a time. Tap each one as it lights up.",
            responseMode: "pointing",
            supports: ["tap-along highlighting", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: play a short turn game with one toy and a real sand timer. Model holding the toy while the sand runs, then handing it over saying 'your turn'. Watch for the learner holding out a hand, waiting, or releasing the toy.",
            responseMode: "manipulation",
            supports: ["real sand timer and single-toy turn game", "hand-over and wait observation script"],
          },
        },
      },
    },
    {
      id: "sel-k2-inst-02",
      title: "The Stop-Think-Choose light",
      skillId: "casel.k2.decision.safe",
      type: "narration",
      phase: "instruction",
      prompt:
        "When a tricky moment pops up, we use the Stop-Think-Choose traffic light. RED means STOP your body — freeze like a statue. YELLOW means THINK — ask yourself two questions: 'Is it safe? Is it kind?' GREEN means CHOOSE — pick the choice that is safe AND kind, then go. Stop, think, choose. Let's say it together: stop... think... choose!",
      difficulty: "intro",
      assetRefs: ["img-traffic-light"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Red: stop. Yellow: think. Green: choose. Point to each light as it is named.",
            responseMode: "pointing",
            supports: ["one light highlighted at a time", "step words printed beside each light"],
          },
          NON_VERBAL: {
            prompt: "The red, yellow, and green lights glow one at a time. Tap each light while it glows.",
            responseMode: "pointing",
            supports: ["tap-along light highlighting", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: play a freeze game — walk together, then hold up a red card and stop your whole body. Hold up the green card and walk again. Watch for the learner stopping and starting with the cards.",
            responseMode: "gesture",
            supports: ["red and green stop-go cards", "freeze-game modeling with pauses"],
          },
        },
      },
    },
    // ─────────────────────────── guided practice ────────────────────────
    {
      id: "sel-k2-guided-01",
      title: "Ask for a turn together",
      skillId: "casel.k2.relationship.share",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "You and Sam grab the red truck at the very same time. Let's use ASK, WAIT, TRADE together. What can you SAY for the ask step?",
      difficulty: "intro",
      assetRefs: ["img-turn-board"],
      choices: [
        { id: "ask", label: "'Can I have a turn when you are done?'", correct: true },
        { id: "grab", label: "'I had it first — give it!'", correct: false },
        { id: "never", label: "'I will never play with you again.'", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Two friends, one truck. Tap the asking words, or say 'turn, please'.",
            responseMode: "selection",
            supports: ["choices read aloud one at a time", "'turn, please' word card to tap or hand over"],
          },
        },
      },
    },
    {
      id: "sel-k2-guided-02",
      title: "Which step comes first?",
      skillId: "casel.k2.decision.safe",
      type: "tap",
      phase: "guided_practice",
      prompt:
        "A tricky moment pops up: someone cuts in front of you in line. Let's use the traffic light together. Tap the light for the step that comes FIRST.",
      difficulty: "intro",
      assetRefs: ["img-traffic-light"],
      choices: [
        { id: "red", label: "Red — STOP your body", correct: true },
        { id: "yellow", label: "Yellow — THINK the questions", correct: false },
        { id: "green", label: "Green — CHOOSE and go", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Tap the first step. Red, yellow, or green?",
            responseMode: "pointing",
            supports: ["one-word prompt audio", "lights named on touch"],
          },
          NON_VERBAL: {
            prompt: "Tap the light at the very top — the one that means stop.",
            responseMode: "pointing",
            supports: ["large light targets", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: hold out the red, yellow, and green cards. Say 'stop' and watch for the learner reaching for, touching, or looking at the red card.",
            responseMode: "gesture",
            supports: ["physical stop-go card set", "reach-and-look observation protocol"],
          },
        },
      },
    },
    {
      id: "sel-k2-guided-03",
      title: "Why the small frown?",
      skillId: "casel.k2.social_awareness.perspective",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "The sand timer runs out, and Sam hands you the truck — with a small frown. Let's think about Sam together. Why might Sam frown while still handing the truck over?",
      difficulty: "core",
      assetRefs: ["img-sand-timer"],
      choices: [
        { id: "hard", label: "Stopping a fun turn is a little sad, even when it is fair", correct: true },
        { id: "hate", label: "Sam does not like you anymore", correct: false },
        { id: "trick", label: "Sam never wanted to play at all", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    // ────────────────────────── formative checks ────────────────────────
    {
      id: "sel-k2-form-01",
      title: "Check: one swing, two friends",
      skillId: "casel.k2.relationship.share",
      type: "multiple_choice",
      phase: "formative_check",
      prompt: "Only ONE swing is free, and you and Mia both want it. Which plan is fair to both friends?",
      difficulty: "core",
      assetRefs: ["img-sand-timer"],
      choices: [
        { id: "timer", label: "Use the sand timer — Mia swings, then you swing", correct: true },
        { id: "fastest", label: "The fastest runner keeps the swing all recess", correct: false },
        { id: "nobody", label: "Nobody swings, so it is even", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Tap the plan picture where both friends get a swing turn.",
            responseMode: "selection",
            supports: ["picture icons on each plan card", "large answer targets"],
          },
        },
      },
    },
    {
      id: "sel-k2-form-02",
      title: "Check: the ball and the gate",
      skillId: "casel.k2.decision.safe",
      type: "tap",
      phase: "formative_check",
      prompt:
        "Your ball rolls through the open playground gate toward the street. Stop! Think! Now tap the SAFE choice.",
      difficulty: "core",
      assetRefs: ["img-playground-gate"],
      choices: [
        { id: "tell", label: "Stay inside the fence and tell a grown-up", correct: true },
        { id: "chase", label: "Chase the ball into the street fast", correct: false },
        { id: "send", label: "Send a smaller friend to get it", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Ball in the street. Tap the safe choice.",
            responseMode: "pointing",
            supports: ["choices read aloud with pictures", "one-word prompt audio"],
          },
          NON_VERBAL: {
            prompt: "Tap the picture where the child stays inside the fence.",
            responseMode: "pointing",
            supports: ["picture-card answers", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "sel-k2-form-03",
      title: "Check: words to join the game",
      skillId: "casel.k2.relationship.share",
      type: "voice",
      phase: "formative_check",
      prompt: "Your friend is building a tall block tower, and you want to build too. Say the words you can use to join.",
      expectedAnswer:
        "can i play|can i play with you|can i help|can i build|can i build with you|may i play|can i join|do you want help|want to build together",
      difficulty: "core",
      assetRefs: ["img-kind-words"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Say or tap the joining words: 'Can I play?'",
            responseMode: "single_word",
            supports: ["'Can I play?' word card to tap", "short-phrase answer accepted"],
          },
        },
      },
    },
    // ────────────────────────────── reteach ─────────────────────────────
    {
      id: "sel-k2-reteach-01",
      title: "Reteach: the timer is the turn boss",
      skillId: "casel.k2.relationship.share",
      type: "narration",
      phase: "reteach",
      prompt:
        "Waiting for a turn is hard, so let's give the job to a helper: the sand timer is the TURN BOSS. When the sand is falling, it is still your friend's turn — watch the sand, not the toy. When the last bit of sand drops, the turn boss says TRADE! Hand the toy over and flip the card. Nobody has to argue, because the timer decides — the same way for both friends, every time.",
      difficulty: "intro",
      assetRefs: ["img-sand-timer", "img-turn-board"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "The timer is the turn boss. Sand falling: wait. Sand done: trade. Point to the sand. Point to the trade arrow.",
            responseMode: "pointing",
            supports: ["timer animation slowed down", "wait and trade words printed with pictures"],
          },
          NON_VERBAL: {
            prompt: "Watch the sand fall. When the sand is done, tap the trade arrow to flip the turn card.",
            responseMode: "pointing",
            supports: ["tap-to-trade arrow target", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: run one more toy-and-timer round, slower. Tap the timer when the sand runs out, then open your hand for the toy. Watch for the learner releasing the toy toward your open hand.",
            responseMode: "manipulation",
            supports: ["real sand timer and single toy", "open-hand trade cue with wait time"],
          },
        },
      },
    },
    {
      id: "sel-k2-reteach-02",
      title: "Reteach: the two THINK questions",
      skillId: "casel.k2.decision.safe",
      type: "multiple_choice",
      phase: "reteach",
      prompt:
        "Let's slow down at the YELLOW light. THINK means asking yourself two little questions before you pick. Which TWO questions do we ask at the yellow light?",
      difficulty: "intro",
      assetRefs: ["img-traffic-light"],
      choices: [
        { id: "safekind", label: "'Is it safe? Is it kind?'", correct: true },
        { id: "fastfun", label: "'Is it fast? Is it fun?'", correct: false },
        { id: "watchwin", label: "'Who is watching? Can I win?'", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Yellow light. Tap the two think questions: safe and kind.",
            responseMode: "selection",
            supports: ["safe and kind picture icons on the correct card", "choices read aloud slowly"],
          },
        },
      },
    },
    // ──────────────────────── independent practice ──────────────────────
    {
      id: "sel-k2-ind-01",
      title: "Sort the choices: green or red?",
      skillId: "casel.k2.decision.safe",
      type: "drag_drop",
      phase: "independent_practice",
      prompt:
        "Sort the choice cards yourself! Drag each card to the GREEN light if it is safe and kind, or to the RED light if it needs a big STOP: 'Hold the railing on the stairs.' 'Push past friends to be first.' 'Ask before petting a dog.' 'Run into the street for a ball.'",
      difficulty: "core",
      assetRefs: ["img-traffic-light"],
      choices: [
        { id: "railing", label: "Hold the railing on the stairs", value: "zone-green" },
        { id: "push", label: "Push past friends to be first", value: "zone-red" },
        { id: "dog", label: "Ask before petting a dog", value: "zone-green" },
        { id: "street", label: "Run into the street for a ball", value: "zone-red" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Drag each card: green for safe, red for stop.",
            responseMode: "manipulation",
            supports: ["cards read aloud on touch", "one card offered at a time"],
          },
          NON_VERBAL: {
            prompt: "Drag each picture card onto the green light or the red light.",
            responseMode: "manipulation",
            supports: ["picture cards replace word cards", "snap-to-light assistance"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: set out a green basket and a red basket. Hand the learner one photo card at a time (holding a railing, running into a street) and invite placing it in a basket, guiding gently toward the match.",
            responseMode: "manipulation",
            supports: ["green and red sorting baskets with photo cards", "hand-under-hand placement guidance"],
          },
        },
      },
    },
    {
      id: "sel-k2-ind-02",
      title: "The crayon share plan",
      skillId: "casel.k2.relationship.share",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "You have six crayons. Your partner has none and needs to color the same picture. What is a real sharing plan?",
      difficulty: "core",
      assetRefs: ["img-crayons-six"],
      choices: [
        { id: "half", label: "Give your partner three crayons, so you both can color", correct: true },
        { id: "broken", label: "Give the one broken crayon you do not want", correct: false },
        { id: "faster", label: "Color faster, so you finish before sharing starts", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Six crayons, two friends. Tap the fair share.",
            responseMode: "selection",
            supports: ["crayon-split pictures on each answer card", "one-word prompt audio"],
          },
        },
      },
    },
    {
      id: "sel-k2-ind-03",
      title: "Tap the kind joining words",
      skillId: "casel.k2.relationship.share",
      type: "tap",
      phase: "independent_practice",
      prompt: "Some kids are playing a farm game. You want in! Tap the speech bubble with kind joining words.",
      difficulty: "core",
      assetRefs: ["img-kind-words"],
      choices: [
        { id: "canip", label: "'Can I play?'", correct: true },
        { id: "mine", label: "'Move, it is mine!'", correct: false },
        { id: "slow", label: "'You are too slow to play.'", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Tap the kind words.",
            responseMode: "pointing",
            supports: ["bubbles read aloud on touch", "one-word prompt audio"],
          },
          NON_VERBAL: {
            prompt: "Tap the bubble with the smiling border — the kind words.",
            responseMode: "pointing",
            supports: ["kind bubble marked with a friendly icon", "large tap targets"],
          },
        },
      },
    },
    {
      id: "sel-k2-ind-04",
      title: "The fence dare",
      skillId: "casel.k2.decision.safe",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "A big kid you do not know says, 'Climb over the playground fence with me — it will be fun!' Use Stop-Think-Choose all by yourself. What do you choose?",
      difficulty: "stretch",
      assetRefs: ["img-playground-gate"],
      choices: [
        { id: "stay", label: "Stay inside the fence and tell your teacher about the dare", correct: true },
        { id: "climb", label: "Climb over — big kids always know best", correct: false },
        { id: "secret", label: "Watch them climb and keep it a secret", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "sel-k2-ind-05",
      title: "Say the three steps",
      skillId: "casel.k2.decision.safe",
      type: "voice",
      phase: "independent_practice",
      prompt: "Say the three traffic-light steps in order, from the red light to the green light.",
      expectedAnswer: "stop think choose|stop, think, choose|stop then think then choose|red yellow green",
      difficulty: "core",
      assetRefs: ["img-traffic-light"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Point to the lights in order: red, then yellow, then green.",
            responseMode: "pointing",
            supports: ["point-in-order accepted instead of speech", "lights say their step when touched"],
          },
        },
      },
    },
    // ─────────────────────────────── transfer ───────────────────────────
    {
      id: "sel-k2-trans-01",
      title: "Sharing tools work at home",
      skillId: "casel.k2.relationship.share",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "At home, you and your cousin both want the same game controller. School is far away — but your sharing tools are not! What can you do?",
      difficulty: "stretch",
      choices: [
        { id: "timer", label: "Set a kitchen timer — one plays, then you trade", correct: true },
        { id: "grab", label: "Whoever grabs harder keeps it", correct: false },
        { id: "hide", label: "Hide the controller so no one plays", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "PRE_SYMBOLIC"],
        variants: {
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: at home, run the toy-and-timer trade with one favorite toy and a kitchen timer. When the timer rings, open your hand and say 'trade'. Watch for the learner handing the toy over or reaching to receive it.",
            responseMode: "manipulation",
            supports: ["home kitchen timer and favorite toy", "trade-on-ring routine card for the family"],
          },
        },
      },
    },
    {
      id: "sel-k2-trans-02",
      title: "Tell about your safe choice",
      skillId: "casel.k2.decision.safe",
      type: "voice",
      phase: "transfer",
      prompt:
        "Think of a real time you made a safe choice at home, outside, or at the store. Tell what happened: what did you STOP and THINK about, and what did you CHOOSE?",
      freeForm: true,
      difficulty: "stretch",
      rubric: {
        criteria: [
          {
            id: "real-example",
            description: "Recounts a real, specific situation with a choice point",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Gives no situation, or repeats the lesson words only." },
              { score: 2, label: "Developing", descriptor: "Names a situation after adult prompts (where? who?)." },
              {
                score: 3,
                label: "Secure",
                descriptor: "Independently tells a specific situation with a real choice in it.",
              },
            ],
          },
          {
            id: "steps-used",
            description: "Describes the stop/think/choose actions taken",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Describes only the ending, with no steps." },
              { score: 2, label: "Developing", descriptor: "Names one step (stopped, or thought, or chose) when asked." },
              {
                score: 3,
                label: "Secure",
                descriptor: "Describes stopping, what was considered, and the choice made.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Tell your safe choice in a few words — like 'stopped at street'.",
            responseMode: "single_word",
            supports: ["short-phrase answer accepted", "photo prompts of home and street moments"],
          },
        },
      },
    },
    // ─────────────────────────────── summative ──────────────────────────
    {
      id: "sel-k2-summ-01",
      title: "The spinner moment",
      skillId: "casel.k2.relationship.share",
      type: "multiple_choice",
      phase: "summative",
      prompt:
        "Game time! You spin first and win a point. Your partner has not had a turn yet and asks, 'My turn?' What do you do?",
      difficulty: "core",
      assetRefs: ["img-turn-board"],
      choices: [
        { id: "hand", label: "Hand over the spinner and say, 'Your turn!'", correct: true },
        { id: "more", label: "Take one more turn, since you are winning", correct: false },
        { id: "quit", label: "Quit the game, so turns do not matter", correct: false },
      ],
      rubric: {
        criteria: [
          {
            id: "turn-action",
            description: "Passes the turn when it is the partner's turn",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Keeps the material or leaves the game when asked to trade." },
              { score: 2, label: "Developing", descriptor: "Hands the material over after an adult reminder." },
              {
                score: 3,
                label: "Secure",
                descriptor: "Hands the material over on the partner's ask, without a reminder.",
              },
            ],
          },
          {
            id: "friendly-words",
            description: "Uses friendly turn words during the trade",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Trades silently or with unkind words." },
              { score: 2, label: "Developing", descriptor: "Says a turn word ('your turn') when coached." },
              {
                score: 3,
                label: "Secure",
                descriptor: "Says friendly turn words on their own while trading.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Your partner signs 'my turn?'. Tap the picture where the spinner moves to the partner's hands.",
            responseMode: "selection",
            supports: ["picture-card answers showing the trade", "large answer targets"],
          },
        },
      },
    },
    {
      id: "sel-k2-summ-02",
      title: "The wet-floor race",
      skillId: "casel.k2.decision.safe",
      type: "multiple_choice",
      phase: "summative",
      prompt:
        "At the pool, your friends shout, 'Race us on the wet floor!' The floor is shiny and slippery. Use Stop-Think-Choose. Which choice is safe AND kind?",
      difficulty: "stretch",
      assetRefs: ["img-traffic-light"],
      choices: [
        { id: "walk", label: "Say, 'Let's race walking fast — slipping hurts!'", correct: true },
        { id: "run", label: "Run — friends' ideas are always fine", correct: false },
        { id: "push", label: "Push past them so you win the race", correct: false },
      ],
      rubric: {
        criteria: [
          {
            id: "applies-steps",
            description: "Applies stop-think-choose to a new situation",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Picks impulsively with no pause or stated thinking." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Pauses and picks the safe choice when the steps are read aloud.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Pauses on their own and names a think question before picking.",
              },
            ],
          },
          {
            id: "safe-and-kind",
            description: "Choice protects bodies AND keeps the friendship",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Choice is unsafe, or safe but unkind (pushing, mocking)." },
              { score: 2, label: "Developing", descriptor: "Choice is safe but ignores the friends entirely." },
              {
                score: 3,
                label: "Secure",
                descriptor: "Choice is safe and offers the friends a kind alternative.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Slippery floor. Friends want to race. Tap the safe and kind choice.",
            responseMode: "selection",
            supports: ["picture icons on each choice card", "choices read aloud slowly"],
          },
        },
      },
    },
    {
      id: "sel-k2-summ-03",
      title: "Draw the trade",
      skillId: "casel.k2.relationship.share",
      type: "draw",
      phase: "summative",
      prompt:
        "Draw yourself and a friend taking turns with one toy. Show WHO has the toy, show the timer or the turn card, and give both friends a face that matches the fair trade.",
      difficulty: "stretch",
      assetRefs: ["img-turn-board", "img-sand-timer"],
      rubric: {
        criteria: [
          {
            id: "trade-content",
            description: "Drawing shows a turn structure (two people, one item, a turn marker)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Drawing shows one person, or no shared item." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Drawing shows both people and the item; the turn marker is added when reminded.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Drawing shows both people, the shared item, and a timer or turn card.",
              },
            ],
          },
          {
            id: "telling-the-turn",
            description: "Learner shows or tells whose turn it is",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Cannot show or tell whose turn is drawn." },
              { score: 2, label: "Developing", descriptor: "Points to the turn-holder when asked directly." },
              {
                score: 3,
                label: "Secure",
                descriptor: "Points to or names the turn-holder and what happens at the trade, unprompted.",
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
              "Build the turn picture with stickers: drag two friend stickers, one toy sticker, and the timer sticker onto the canvas to show a fair trade.",
            responseMode: "manipulation",
            supports: ["turn-scene sticker palette replaces freehand drawing", "snap-to-canvas assistance"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: run one real toy-and-timer trade at the table and photograph the hand-over moment. Then invite the learner to place the toy photo card next to the friend card whose turn it is; photograph the arrangement for the portfolio.",
            responseMode: "manipulation",
            supports: ["photo cards of the learner's own trade", "photographed work sample for the portfolio"],
          },
        },
      },
    },
  ],
};

export const selK2Fall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Board",
  reviewedAt: "2026-07-01T00:00:00Z",
  standards: [
    "casel.k2.relationship.share",
    "casel.k2.decision.safe",
    "casel.k2.social_awareness.perspective",
  ],
  releaseNotes:
    "Version 2.0.0: replaces the 7-activity stub with the second-semester 'Friendship Builders' arc continuing sel-k-fall-2026 — direct instruction on Ask-Wait-Trade turn-taking and the Stop-Think-Choose traffic light, guided and independent practice with formative checks, reteaching through the timer-as-turn-boss representation, home-transfer sharing routines, and summative evidence with rubrics that score observable trading and safety behaviors. All scenarios are new (no overlap with the first-semester pack), with explicit five-level adaptations, authored low-communication variants, and six checksum-verified inline-SVG visuals (turn board, traffic light, sand timer, playground gate, crayons, kind-word bubbles).",
});
