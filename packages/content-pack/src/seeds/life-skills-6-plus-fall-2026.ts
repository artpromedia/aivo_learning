/**
 * Life Skills, Grade 6+ — Fall 2026.
 *
 * Complete authored instructional sequence anchored on
 * `cec-life-skills-6-plus`: breaking tasks into plans (cec.ls.6.ef.plan),
 * using schedules and timers (cec.ls.6.ef.time), daily living routines
 * (cec.ls.6.daily.routine), navigating community settings — ordering food,
 * paying with money, riding transit (cec.ls.6.community.navigate) — and
 * self-advocacy scripts (cec.ls.6.advocacy.request). The arc runs
 * instruction → guided practice → independent practice with formative
 * checks → reteaching with new representations → transfer to new community
 * contexts → summative evidence scored on both accuracy and independence
 * level (full physical prompt → gesture prompt → independent).
 *
 * Tone is deliberately age-respectful: these are teen-and-up independence
 * skills (laundry, café ordering, buses, workplaces), and the PRE_SYMBOLIC
 * variants use dignified real-object routines — object schedules, help-card
 * exchanges, hand-under-hand task steps — never childish materials.
 */
import type { ContentPack } from "../types.js";
import { sealAuthoredPack } from "../digest.js";

const TASK_BOARD_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 100'><g font-family='sans-serif' font-size='9' text-anchor='middle'><rect x='5' y='28' width='72' height='44' rx='6' fill='#347' stroke='#125'/><text x='41' y='46' fill='#fff' font-weight='bold'>BIG TASK</text><text x='41' y='60' fill='#cde'>do laundry</text><g stroke='#555' stroke-width='2' fill='#555'><line x1='77' y1='50' x2='92' y2='50'/><polygon points='92,46 98,50 92,54'/></g><rect x='100' y='10' width='58' height='34' rx='5' fill='#e8f2e0' stroke='#470'/><text x='129' y='24'>Step 1</text><text x='129' y='36'>sort clothes</text><rect x='100' y='54' width='58' height='34' rx='5' fill='#e8f2e0' stroke='#470'/><text x='129' y='68'>Step 2</text><text x='129' y='80'>load + soap</text><rect x='170' y='10' width='58' height='34' rx='5' fill='#e8f2e0' stroke='#470'/><text x='199' y='24'>Step 3</text><text x='199' y='36'>start washer</text><rect x='170' y='54' width='58' height='34' rx='5' fill='#e8f2e0' stroke='#470'/><text x='199' y='68'>Step 4</text><text x='199' y='80'>dry + fold</text><rect x='240' y='28' width='55' height='44' rx='6' fill='#fdf3d8' stroke='#a70'/><text x='267' y='46'>CHECK:</text><text x='267' y='60'>done?</text></g></svg>`;
const VISUAL_TIMER_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 200 110'><circle cx='60' cy='55' r='42' fill='#fff' stroke='#333' stroke-width='3'/><path d='M60 55 L60 13 A42 42 0 0 1 96 34 Z' fill='#e66'/><line x1='60' y1='55' x2='60' y2='13' stroke='#333' stroke-width='2'/><line x1='60' y1='55' x2='96' y2='34' stroke='#333' stroke-width='2'/><circle cx='60' cy='55' r='3' fill='#333'/><rect x='120' y='35' width='70' height='40' rx='6' fill='#123' stroke='#345'/><text x='155' y='61' font-size='16' text-anchor='middle' font-family='monospace' fill='#6f6'>10:00</text><text x='100' y='102' font-size='9' text-anchor='middle' font-family='sans-serif'>Red wedge = time left: 10 minutes</text></svg>`;
const MONEY_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 110'><rect x='5' y='10' width='120' height='55' rx='6' fill='#dfeadf' stroke='#252' stroke-width='2'/><circle cx='65' cy='37' r='18' fill='none' stroke='#252' stroke-width='2'/><text x='65' y='42' font-size='14' text-anchor='middle' font-family='serif' fill='#252'>5</text><text x='16' y='24' font-size='10' font-family='serif' fill='#252'>$5</text><text x='114' y='60' font-size='10' text-anchor='end' font-family='serif' fill='#252'>$5</text><rect x='140' y='10' width='120' height='55' rx='6' fill='#e8efe8' stroke='#363' stroke-width='2'/><circle cx='200' cy='37' r='18' fill='none' stroke='#363' stroke-width='2'/><text x='200' y='42' font-size='14' text-anchor='middle' font-family='serif' fill='#363'>1</text><text x='151' y='24' font-size='10' font-family='serif' fill='#363'>$1</text><text x='249' y='60' font-size='10' text-anchor='end' font-family='serif' fill='#363'>$1</text><circle cx='40' cy='90' r='14' fill='#ddd' stroke='#777' stroke-width='2'/><text x='40' y='94' font-size='8' text-anchor='middle' font-family='sans-serif'>25¢</text><circle cx='75' cy='90' r='14' fill='#ddd' stroke='#777' stroke-width='2'/><text x='75' y='94' font-size='8' text-anchor='middle' font-family='sans-serif'>25¢</text><circle cx='110' cy='90' r='11' fill='#eda' stroke='#a85' stroke-width='2'/><text x='110' y='94' font-size='8' text-anchor='middle' font-family='sans-serif'>10¢</text><text x='200' y='94' font-size='9' font-family='sans-serif' text-anchor='middle'>Bills and coins for paying</text></svg>`;
const MENU_BOARD_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 220 130'><rect x='5' y='5' width='210' height='120' rx='8' fill='#232' stroke='#575'/><text x='110' y='26' font-size='12' text-anchor='middle' font-family='sans-serif' fill='#fda' font-weight='bold'>CORNER CAFE</text><g font-family='sans-serif' font-size='10' fill='#fff'><text x='20' y='48'>Turkey sandwich</text><text x='200' y='48' text-anchor='end'>$6.50</text><text x='20' y='68'>Fruit cup</text><text x='200' y='68' text-anchor='end'>$2.25</text><text x='20' y='88'>Cookie</text><text x='200' y='88' text-anchor='end'>$1.75</text><text x='20' y='108'>Smoothie</text><text x='200' y='108' text-anchor='end'>$4.00</text></g></svg>`;
const LAUNDRY_STEPS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 320 100'><g font-family='sans-serif' font-size='8' text-anchor='middle'><rect x='4' y='4' width='70' height='80' rx='6' fill='#eef' stroke='#347' stroke-width='2'/><rect x='16' y='22' width='20' height='26' rx='3' fill='#fff' stroke='#347'/><rect x='44' y='22' width='20' height='26' rx='3' fill='#345' stroke='#123'/><text x='39' y='62'>1. Sort lights</text><text x='39' y='72'>and darks</text><rect x='84' y='4' width='70' height='80' rx='6' fill='#efe' stroke='#470' stroke-width='2'/><rect x='98' y='18' width='42' height='42' rx='4' fill='#ddd' stroke='#555'/><circle cx='119' cy='39' r='14' fill='#9cf' stroke='#369' stroke-width='2'/><text x='119' y='72'>2. Load washer</text><rect x='164' y='4' width='70' height='80' rx='6' fill='#ffe' stroke='#a70' stroke-width='2'/><rect x='186' y='20' width='16' height='22' rx='2' fill='#fc6' stroke='#a70'/><path d='M186 28 h16' stroke='#a70'/><ellipse cx='210' cy='44' rx='6' ry='3' fill='#adf'/><text x='199' y='72'>3. Add detergent</text><rect x='244' y='4' width='70' height='80' rx='6' fill='#fef' stroke='#749' stroke-width='2'/><rect x='258' y='18' width='42' height='42' rx='4' fill='#ddd' stroke='#555'/><circle cx='279' cy='39' r='14' fill='#efe' stroke='#470' stroke-width='2'/><polygon points='274,32 274,46 288,39' fill='#470'/><text x='279' y='72'>4. Press start</text></g></svg>`;
const TRANSIT_MAP_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 90'><line x1='20' y1='45' x2='280' y2='45' stroke='#347' stroke-width='6'/><g fill='#fff' stroke='#347' stroke-width='3'><circle cx='40' cy='45' r='8'/><circle cx='100' cy='45' r='8'/><circle cx='160' cy='45' r='8'/><circle cx='220' cy='45' r='8'/><circle cx='272' cy='45' r='8'/></g><g font-family='sans-serif' font-size='8' text-anchor='middle'><text x='40' y='28'>Elm</text><text x='100' y='28'>Park</text><text x='160' y='28'>Library</text><text x='220' y='28'>Market</text><text x='272' y='28'>Downtown</text></g><polygon points='34,62 46,62 40,72' fill='#e33'/><text x='40' y='84' font-size='8' text-anchor='middle' font-family='sans-serif' fill='#e33'>You are here</text><text x='276' y='68' font-size='8' text-anchor='end' font-family='sans-serif'>→ toward Downtown</text></svg>`;
const HELP_CARD_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 200 110'><rect x='15' y='10' width='170' height='90' rx='10' fill='#fff' stroke='#347' stroke-width='4'/><circle cx='55' cy='50' r='20' fill='#fda' stroke='#a70' stroke-width='2'/><line x1='55' y1='38' x2='55' y2='54' stroke='#a70' stroke-width='4'/><circle cx='55' cy='61' r='2.5' fill='#a70'/><text x='125' y='44' font-size='13' text-anchor='middle' font-family='sans-serif' font-weight='bold' fill='#347'>I need help,</text><text x='125' y='62' font-size='13' text-anchor='middle' font-family='sans-serif' font-weight='bold' fill='#347'>please.</text><text x='100' y='90' font-size='8' text-anchor='middle' font-family='sans-serif' fill='#888'>show this card to staff</text></svg>`;

const draft: Omit<ContentPack, "review"> = {
  id: "life-skills-6-plus-fall-2026",
  title: "Life Skills · Grade 6+ · Fall 2026",
  version: "2.0.0",
  schemaVersion: 1,
  subject: "life_skills",
  gradeBand: "6",
  skillGraphRefs: ["cec-life-skills-6-plus"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: "2026-07-01T00:00:00Z",
  defaultAdaptations: {
    maxOnScreenChoices: 4,
    extraThinkingTimeMs: 8000,
    forceSubtitles: true,
    reducedMotion: true,
  },
  levelAdaptations: {
    STANDARD: {
      description:
        "Real-world scenarios (laundry, cafés, buses, workplaces) with authentic prices and times; learners respond by selecting, sequencing task steps, or recording requests without added scaffolds.",
      supports: ["read-aloud prompt audio", "scenario replay with the visual re-shown"],
      responseModes: ["selection", "verbal", "manipulation"],
    },
    SUPPORTED: {
      description:
        "Each scenario is chunked into one decision at a time with the relevant visual (menu, schedule, money) kept on screen; a worked example precedes each new task type, choice sets stay small, and steps are confirmed before moving on.",
      supports: [
        "worked example before each new task type",
        "anchor visual pinned on screen",
        "step-confirmed pacing with extra time",
      ],
      responseModes: ["selection", "pointing", "verbal"],
    },
    LOW_VERBAL: {
      description:
        "Community interactions are practiced with short scripts and single words ('help, please', 'that one', 'how much?'); ordering, asking, and declining can all be done by reading a phrase card or giving a one-word answer plus a point.",
      supports: ["phrase cards to read or hand over", "single-word plus pointing accepted for orders and requests"],
      responseModes: ["single_word", "pointing", "selection"],
    },
    NON_VERBAL: {
      description:
        "Every task is answerable by tapping, dragging, or AAC message selection: orders are built by tapping menu items, schedules are read by pointing, and requests are made with an AAC phrase bar or a printed help card — full community participation without speech.",
      supports: ["AAC phrase bar with order/request messages", "tap-to-build order and payment screens"],
      responseModes: ["selection", "pointing", "aac_symbol", "manipulation"],
    },
    PRE_SYMBOLIC: {
      description:
        "Tasks reduce to dignified real-object routines with a facilitator: an object schedule announces each activity (detergent cap = laundry, fare card = bus, cup = break), task steps are practiced hand-under-hand with real materials, and requests happen through a physical help-card exchange. Evidence is observed participation — reaching, grasping, completing a step, or initiating the exchange — as support fades.",
      supports: [
        "age-respectful object schedule kit (detergent cap, fare card, cup)",
        "hand-under-hand task-step practice with planned fading",
        "physical help-card exchange honored immediately",
      ],
      responseModes: ["manipulation", "gesture", "eye_gaze"],
    },
  },
  assets: [
    {
      id: "img-task-board",
      kind: "inline_svg",
      src: TASK_BOARD_SVG,
      alt: "A task planning board: the big task 'do laundry' breaks into four step cards — sort clothes, load plus soap, start washer, dry and fold — ending in a CHECK: done? box.",
    },
    {
      id: "img-visual-timer",
      kind: "inline_svg",
      src: VISUAL_TIMER_SVG,
      alt: "A visual timer with a red wedge showing ten minutes left, next to a digital display reading 10:00.",
    },
    {
      id: "img-money",
      kind: "inline_svg",
      src: MONEY_SVG,
      alt: "Money for paying: a five-dollar bill, a one-dollar bill, two quarters, and a dime.",
    },
    {
      id: "img-menu-board",
      kind: "inline_svg",
      src: MENU_BOARD_SVG,
      alt: "The Corner Cafe menu board: turkey sandwich $6.50, fruit cup $2.25, cookie $1.75, smoothie $4.00.",
    },
    {
      id: "img-laundry-steps",
      kind: "inline_svg",
      src: LAUNDRY_STEPS_SVG,
      alt: "Four laundry step cards in order: 1 sort lights and darks, 2 load the washer, 3 add detergent, 4 press start.",
    },
    {
      id: "img-transit-map",
      kind: "inline_svg",
      src: TRANSIT_MAP_SVG,
      alt: "A bus line map with five stops — Elm, Park, Library, Market, Downtown — a 'you are here' marker at Elm, and an arrow pointing toward Downtown.",
    },
    {
      id: "img-help-card",
      kind: "inline_svg",
      src: HELP_CARD_SVG,
      alt: "A printed communication card reading 'I need help, please' with a person icon and the note 'show this card to staff'.",
    },
  ],
  activities: [
    // ─────────────────────────── instruction ───────────────────────────
    {
      id: "ls6p-inst-01",
      title: "Break it down: every big task is small steps",
      skillId: "cec.ls.6.ef.plan",
      type: "narration",
      phase: "instruction",
      prompt:
        "A big task feels impossible until you break it down. Watch me plan laundry on the task board. Big task: do laundry. Now I slice it: step 1, sort lights and darks. Step 2, load the washer and add detergent. Step 3, press start. Step 4, dry and fold. Last box: CHECK — is every step done? Goal, steps in order, check at the end. That's the whole planning move, and it works on homework, cooking, and packing too.",
      difficulty: "intro",
      assetRefs: ["img-task-board"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Big task: laundry. Small steps: sort, load, start, fold. Point to each step card as it's named.",
            responseMode: "pointing",
            supports: ["one step highlighted at a time", "one-word step names spoken and printed"],
          },
          NON_VERBAL: {
            prompt: "Watch the laundry plan build itself, card by card, with captions. Tap each step card as it appears.",
            responseMode: "pointing",
            supports: ["tap-along card highlighting", "captioned narration, no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: at a real washer, hand the learner the detergent cap as the object cue that laundry is starting. Do the task together hand-under-hand — sort, load, pour, press start — narrating one word per step, and let the learner press the start button themselves.",
            responseMode: "manipulation",
            supports: ["detergent-cap object cue for laundry time", "hand-under-hand steps with the learner pressing start"],
          },
        },
      },
    },
    {
      id: "ls6p-inst-02",
      title: "Timers and backward planning",
      skillId: "cec.ls.6.ef.time",
      type: "narration",
      phase: "instruction",
      prompt:
        "Two tools keep you on time. Tool one: the visual timer — the red wedge is the time you have left, and when the red is gone, the time is gone. Set it when you start a task, glance at it instead of guessing. Tool two: backward planning — start from when you must BE somewhere and subtract. Bus comes at 3:30, walking takes 10 minutes, shoes and bag take 5. So 3:30 minus 15 means you start getting ready at 3:15. Plan backward, then let the timer keep you honest.",
      difficulty: "intro",
      assetRefs: ["img-visual-timer"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Red wedge = time left. Red gone = time's up. Point to the timer when the red wedge is small.",
            responseMode: "pointing",
            supports: ["timer states shown side by side", "two-phrase script: 'time left' / 'time's up'"],
          },
          NON_VERBAL: {
            prompt: "Watch the red wedge shrink with captions. Tap the timer the moment the red disappears.",
            responseMode: "pointing",
            supports: ["tap-when-done timer interaction", "captioned narration, no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: run a real visual timer during a preferred activity. When the red wedge empties, gently show the empty face and start the transition. Over sessions, pause before transitioning to see whether the learner looks at, touches, or hands you the timer at the end tone.",
            responseMode: "gesture",
            supports: ["consistent timer-then-transition pairing", "learner response to the end cue observed and honored"],
          },
        },
      },
    },
    {
      id: "ls6p-inst-03",
      title: "The three-part request",
      skillId: "cec.ls.6.advocacy.request",
      type: "narration",
      phase: "instruction",
      prompt:
        "Asking for help is a skill you'll use at school, at work, and everywhere else — here is the three-part move. Part one: get their attention politely — 'Excuse me.' Part two: say or show what you need — 'Could you show me how the fare card works?' Part three: wait, then thank them. Attention, need, thanks. Your words, your AAC device, or your printed card all count — the move is the same. People help people who ask clearly.",
      difficulty: "intro",
      assetRefs: ["img-help-card"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Three parts: 'Excuse me.' Say the need. 'Thanks.' Practice the short version: 'Excuse me... help, please... thanks.'",
            responseMode: "single_word",
            supports: ["three-phrase script card", "one part practiced at a time"],
          },
          NON_VERBAL: {
            prompt: "Attention, need, thanks — watch each part with captions. Tap the help card when it's the 'show what you need' part.",
            responseMode: "aac_symbol",
            supports: ["AAC phrase bar with 'excuse me', 'I need help', 'thank you'", "help card as the tappable answer"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: keep the learner's physical help card clipped within reach. Model the exchange: tap a staff member's counter with the card, receive help immediately. Then create a small real need (a wrapper that won't open) and wait — honor any reach toward the card, touch, or handoff as the request.",
            responseMode: "manipulation",
            supports: ["clipped help card always in reach", "modeled card exchange with immediate honoring"],
          },
        },
      },
    },
    // ─────────────────────────── guided practice ────────────────────────
    {
      id: "ls6p-guided-01",
      title: "Build the laundry plan",
      skillId: "cec.ls.6.ef.plan",
      type: "drag_drop",
      phase: "guided_practice",
      prompt:
        "Your turn to build the plan — I'll check each card as you place it. Drag the laundry steps into the order that actually works.",
      difficulty: "intro",
      assetRefs: ["img-laundry-steps"],
      choices: [
        { id: "sort", label: "Sort lights and darks", value: "slot-1" },
        { id: "load", label: "Load the washer", value: "slot-2" },
        { id: "soap", label: "Add detergent", value: "slot-3" },
        { id: "start", label: "Press start", value: "slot-4" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Order the cards: sort, load, soap, start.",
            responseMode: "manipulation",
            supports: ["cards speak one word on touch", "one card offered at a time"],
          },
          NON_VERBAL: {
            prompt: "Drag the four laundry cards onto the strip in working order.",
            responseMode: "manipulation",
            supports: ["shadow outlines on the strip", "snap-to-slot assistance"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: at the washer, present the real materials in sequence — laundry basket, detergent, start button. Guide each step hand-under-hand, then pause before the start button to see if the learner reaches for it unprompted.",
            responseMode: "manipulation",
            supports: ["real laundry materials as the sequence", "pause-and-wait probe at the final step"],
          },
        },
      },
    },
    {
      id: "ls6p-guided-02",
      title: "Work backward to the start time",
      skillId: "cec.ls.6.ef.time",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Practice starts at 4:30. The walk takes 15 minutes and packing your gym bag takes 10. Let's subtract together: 4:30 minus 25 minutes. When should you START getting ready?",
      difficulty: "core",
      assetRefs: ["img-visual-timer"],
      choices: [
        { id: "t405", label: "4:05", correct: true },
        { id: "t415", label: "4:15 — the walk is the only part that counts", correct: false },
        { id: "t430", label: "4:30 — leave when practice starts", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "4:30 practice. 15 walk + 10 pack. Tap the start time on the clock choices.",
            responseMode: "selection",
            supports: ["clock-face answer choices", "subtraction shown as timer wedges"],
          },
        },
      },
    },
    {
      id: "ls6p-guided-03",
      title: "Your turn at the counter",
      skillId: "cec.ls.6.community.navigate",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "You're at the Corner Cafe and the cashier says 'Next!' You want a turkey sandwich and a smoothie. Let's walk through it — what do you do first?",
      difficulty: "core",
      assetRefs: ["img-menu-board"],
      choices: [
        {
          id: "order",
          label: "Step up, greet them, and say your order clearly: 'Hi — a turkey sandwich and a smoothie, please.'",
          correct: true,
        },
        { id: "money", label: "Hand over your money before saying anything", correct: false },
        { id: "wait", label: "Stay quiet at the back until the line is empty", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Cashier says 'Next!' Point to the sandwich on the menu and say 'this, please.' Show me.",
            responseMode: "pointing",
            supports: ["point-plus-phrase ordering modeled", "menu photo as the pointing target"],
          },
          NON_VERBAL: {
            prompt: "Cashier says 'Next!' Tap the menu items to build your order, then tap 'show order' to present it.",
            responseMode: "selection",
            supports: ["tap-to-build order screen", "AAC 'here is my order' message button"],
          },
        },
      },
    },
    // ────────────────────────── formative checks ────────────────────────
    {
      id: "ls6p-form-01",
      title: "Check: first step of the slip",
      skillId: "cec.ls.6.ef.plan",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Your field-trip permission slip is due Friday, and it needs a guardian's signature. Today is Tuesday. Which FIRST step makes the plan work?",
      difficulty: "core",
      choices: [
        {
          id: "tonight",
          label: "Put the slip in your backpack pocket now and ask for the signature tonight",
          correct: true,
        },
        { id: "friday", label: "Wait until Friday morning and ask on the way out the door", correct: false },
        { id: "self", label: "Sign it yourself — a signature is a signature", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "ls6p-form-02",
      title: "Check: what belongs in the morning routine?",
      skillId: "cec.ls.6.daily.routine",
      type: "tap",
      phase: "formative_check",
      prompt:
        "A solid school-morning routine gets you out the door ready. Tap every step that belongs in it.",
      difficulty: "core",
      choices: [
        { id: "teeth", label: "Brush your teeth", correct: true },
        { id: "deo", label: "Put on deodorant", correct: true },
        { id: "bag", label: "Check your bag against your schedule", correct: true },
        { id: "episode", label: "Start one more episode of your show", correct: false },
        { id: "towel", label: "Leave the wet towel on your bed", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Tap only the real morning-routine steps. Tapped steps join the checklist.",
            responseMode: "selection",
            supports: ["steps read aloud with captions on touch", "checklist builds visually as you tap"],
          },
        },
      },
    },
    {
      id: "ls6p-form-03",
      title: "Check: cover the total",
      skillId: "cec.ls.6.community.navigate",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Your snack total is $6.25. Look at the money picture. Which handful actually covers the total?",
      difficulty: "core",
      assetRefs: ["img-money"],
      choices: [
        { id: "seven", label: "The $5 bill and two $1 bills — $7 covers it, you'll get change", correct: true },
        { id: "five25", label: "The $5 bill and one quarter — that's $5.25", correct: false },
        { id: "coins", label: "The two quarters and the dime — coins add up fast", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Total: $6.25. Tap the money pile that is ENOUGH.",
            responseMode: "selection",
            supports: ["money piles as picture choices", "enough/not-enough spoken on touch"],
          },
        },
      },
    },
    // ────────────────────────────── reteach ─────────────────────────────
    {
      id: "ls6p-reteach-01",
      title: "Reteach: sticky-note steps",
      skillId: "cec.ls.6.ef.plan",
      type: "narration",
      phase: "reteach",
      prompt:
        "If the task board felt like too much, shrink it: one sticky note per step. Write each laundry step on its own note and line them up on the machine — sort, load, soap, start. Do the step, pull the note off, crumple it. When the machine has no notes left, the plan is done. You can SEE the task shrinking. Notes on the machine, not in your head.",
      difficulty: "intro",
      assetRefs: ["img-laundry-steps"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "One note = one step. Do it, pull it, done. Point to the next note each time one comes off.",
            responseMode: "pointing",
            supports: ["notes removed with a satisfying animation", "one-word step names on the notes"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: attach one real object to each laundry step — a sock to sort, the detergent cap to pour, a big button card to start. Hand the learner each object as its step begins, then place the used object in a 'finished' basket together so the end of the task is visible and felt.",
            responseMode: "manipulation",
            supports: ["object-per-step sequence with a finished basket", "hand-under-hand step completion with fading"],
          },
        },
      },
    },
    {
      id: "ls6p-reteach-02",
      title: "Reteach: the afternoon number line",
      skillId: "cec.ls.6.ef.time",
      type: "narration",
      phase: "reteach",
      prompt:
        "Backward planning, drawn out flat. Picture your afternoon as a number line: 3:00 ... 3:15 ... 3:30, with the bus at the end. Now walk LEFT from the bus: one jump of 10 for the walk lands on 3:20; one jump of 5 for shoes and bag lands on 3:15. The line does the math — you just count the jumps. Draw it once on paper and the start time is sitting right there.",
      difficulty: "intro",
      assetRefs: ["img-visual-timer"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    // ──────────────────────── independent practice ──────────────────────
    {
      id: "ls6p-ind-01",
      title: "Order the kitchen close-down",
      skillId: "cec.ls.6.daily.routine",
      type: "drag_drop",
      phase: "independent_practice",
      prompt:
        "After dinner it's your night to close down the kitchen. Drag the steps into an order that works — no hints this time.",
      difficulty: "core",
      choices: [
        { id: "clear", label: "Clear the plates from the table", value: "slot-1" },
        { id: "scrape", label: "Scrape scraps into the bin", value: "slot-2" },
        { id: "load", label: "Load the dishwasher", value: "slot-3" },
        { id: "wipe", label: "Wipe the counters", value: "slot-4" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Drag the four kitchen steps into working order.",
            responseMode: "manipulation",
            supports: ["snap-to-slot assistance", "steps read aloud with captions on touch"],
          },
        },
      },
    },
    {
      id: "ls6p-ind-02",
      title: "Ride to the right stop",
      skillId: "cec.ls.6.community.navigate",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "You board at Elm, riding toward Downtown. Your dentist is at the THIRD stop after you get on. Read the map: where do you get off?",
      difficulty: "core",
      assetRefs: ["img-transit-map"],
      choices: [
        { id: "market", label: "Market", correct: true },
        { id: "library", label: "Library — the third circle on the map counting Elm", correct: false },
        { id: "downtown", label: "Downtown — ride to the end to be safe", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Board at Elm. Count three stops toward Downtown. Tap your stop on the map.",
            responseMode: "pointing",
            supports: ["map itself is the answer space", "stops pulse as they are counted"],
          },
        },
      },
    },
    {
      id: "ls6p-ind-03",
      title: "Ten dollars at the Corner Cafe",
      skillId: "cec.ls.6.community.navigate",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "You have exactly $10 for lunch at the Corner Cafe. Check the menu prices. Which order stays inside your $10?",
      difficulty: "stretch",
      assetRefs: ["img-menu-board", "img-money"],
      choices: [
        { id: "fits", label: "Turkey sandwich + fruit cup ($8.75)", correct: true },
        { id: "over", label: "Turkey sandwich + smoothie ($10.50)", correct: false },
        { id: "wayover", label: "Turkey sandwich + smoothie + cookie ($12.25)", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "You have $10. Tap the order that fits.",
            responseMode: "selection",
            supports: ["running total shown as each order is tapped", "over-budget orders flash the total in red"],
          },
        },
      },
    },
    {
      id: "ls6p-ind-04",
      title: "Ask to see it again",
      skillId: "cec.ls.6.advocacy.request",
      type: "voice",
      phase: "independent_practice",
      prompt:
        "At your volunteer shift, the supervisor showed you the shelving system once — too fast. Use the three-part move and record what you'd say to ask them to show you one more time.",
      expectedAnswer:
        "excuse me could you show me|excuse me can you show me|could you show me one more time|can you show me again|would you show me that again|excuse me can you help me",
      difficulty: "core",
      assetRefs: ["img-help-card"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Short version: 'Excuse me... again, please?' Say it your way — two phrases is plenty.",
            responseMode: "single_word",
            supports: ["two-phrase script card to read", "phrase-at-a-time recording accepted"],
          },
          NON_VERBAL: {
            prompt: "Tap the AAC messages in order to make the request: 'Excuse me' → 'Show me again, please' → 'Thank you.'",
            responseMode: "aac_symbol",
            supports: ["three-message AAC sequence bar", "messages play aloud as they are tapped"],
          },
        },
      },
    },
    // ─────────────────────────────── transfer ───────────────────────────
    {
      id: "ls6p-trans-01",
      title: "Plan the birthday gift",
      skillId: "cec.ls.6.ef.plan",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "New situation, same planning move. Your friend's birthday is in two weeks and the gift you want to give costs $18. You get $10 allowance each week. Which plan actually works?",
      difficulty: "stretch",
      choices: [
        {
          id: "save",
          label: "Save $9 from each of the next two allowances, then buy the gift",
          correct: true,
        },
        { id: "spend", label: "Spend freely this week and hope the gift goes on sale", correct: false },
        { id: "lastday", label: "Wait until the day before and borrow the difference", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
      },
    },
    {
      id: "ls6p-trans-02",
      title: "Speak up at the library",
      skillId: "cec.ls.6.advocacy.request",
      type: "voice",
      phase: "transfer",
      prompt:
        "Brand-new place, same three-part move. The library printer ate your page and you already paid for it. Record what you would say to the person at the desk — attention, what happened plus what you need, thanks.",
      freeForm: true,
      difficulty: "stretch",
      rubric: {
        criteria: [
          {
            id: "request-structure",
            description: "Uses the three-part request: attention, need, thanks",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "States the problem to no one in particular, or walks away without asking.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Makes the request but skips the attention-getter or the thanks.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Gets attention politely, states the problem and the needed fix, and closes with thanks.",
              },
            ],
          },
          {
            id: "specificity",
            description: "Request gives the staff member enough to act on",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Says only 'it's broken' or 'this is wrong' with no actionable detail.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Names the printer problem OR the paid page, but not both.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Names what happened (printer jammed, page paid for) and what would fix it (reprint or refund).",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Printer ate your paid page. Short script: 'Excuse me... printer broke... I paid... help, please.' Record your version.",
            responseMode: "single_word",
            supports: ["four-phrase script card", "phrase-at-a-time recording accepted"],
          },
          NON_VERBAL: {
            prompt: "Printer ate your paid page. Build the message on the AAC bar and tap 'speak' to deliver it to the desk.",
            responseMode: "aac_symbol",
            supports: ["AAC message builder with problem/need phrases", "help card offered as a backup exchange"],
          },
        },
      },
    },
    // ─────────────────────────────── summative ──────────────────────────
    {
      id: "ls6p-summ-01",
      title: "The whole lunch run",
      skillId: "cec.ls.6.community.navigate",
      type: "drag_drop",
      phase: "summative",
      prompt:
        "Final task analysis: buying lunch at the Corner Cafe, start to finish. Drag ALL six steps into the order that gets you fed with no drama.",
      difficulty: "stretch",
      assetRefs: ["img-menu-board", "img-money"],
      choices: [
        { id: "read", label: "Read the menu and decide before the line moves", value: "slot-1" },
        { id: "line", label: "Wait your turn in line", value: "slot-2" },
        { id: "greet", label: "Greet the cashier and say your order", value: "slot-3" },
        { id: "pay", label: "Pay and wait for your change", value: "slot-4" },
        { id: "thank", label: "Say thanks and step aside", value: "slot-5" },
        { id: "seat", label: "Take your food and find a seat", value: "slot-6" },
      ],
      rubric: {
        criteria: [
          {
            id: "task-sequence",
            description: "Orders the six community-task steps so the transaction works",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Three or more steps out of order (e.g., paying before ordering).",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "One or two adjacent steps swapped; the transaction would still recover.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "All six steps in workable order on the first attempt.",
              },
            ],
          },
          {
            id: "independence-level",
            description: "Prompting needed to complete the sequence (task-analysis independence scale)",
            levels: [
              {
                score: 1,
                label: "Full physical prompt",
                descriptor: "Adult guides the learner's hand through most card placements.",
              },
              {
                score: 2,
                label: "Gesture prompt",
                descriptor: "Learner places cards after an adult points toward the next one.",
              },
              {
                score: 3,
                label: "Verbal reminder",
                descriptor: "Learner completes the order with only a spoken 'what's next?' nudge.",
              },
              {
                score: 4,
                label: "Independent",
                descriptor: "Learner sequences all six steps with no prompts.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          NON_VERBAL: {
            prompt: "Six cards, one lunch. Drag every step into working order, menu to seat.",
            responseMode: "manipulation",
            supports: ["snap-to-slot assistance", "cards read aloud with captions on touch"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: run the real (or classroom-simulated) café purchase with the learner's fare of choice. Support each step hand-under-hand only as needed — approaching the counter, handing the order card, handing money, receiving the item — and record the independence level reached at each step.",
            responseMode: "manipulation",
            supports: ["real or simulated purchase with order card and real money", "per-step independence recording sheet for the portfolio"],
          },
        },
      },
    },
    {
      id: "ls6p-summ-02",
      title: "Catch the right bus to the movie",
      skillId: "cec.ls.6.ef.time",
      type: "multiple_choice",
      phase: "summative",
      prompt:
        "The movie starts at 3:40. The bus ride to the theater takes 25 minutes, and buses leave at 2:30, 3:00, and 3:30. Which is the LATEST bus you can take and still be seated before the movie starts?",
      difficulty: "stretch",
      choices: [
        { id: "b300", label: "The 3:00 bus — it arrives at 3:25, fifteen minutes early", correct: true },
        { id: "b330", label: "The 3:30 bus — it's the closest to showtime", correct: false },
        { id: "b230", label: "The 2:30 bus — always take the earliest one there is", correct: false },
      ],
      rubric: {
        criteria: [
          {
            id: "time-computation",
            description: "Adds the ride time to each departure and compares against the deadline",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Picks by closeness to showtime without adding the 25-minute ride.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Computes arrival times correctly with a worked-example reminder.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Independently computes 3:30+25=3:55 is late and 3:00+25=3:25 works.",
              },
            ],
          },
          {
            id: "constraint-reasoning",
            description: "Explains why 'latest workable' beats both 'closest' and 'earliest' (follow-up turn)",
            levels: [
              { score: 1, label: "Emerging", descriptor: "No reason, or 'the last bus is always best'." },
              {
                score: 2,
                label: "Developing",
                descriptor: "Explains why 3:30 fails, but not why 2:30 wasn't the answer.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "States both constraints: must arrive before 3:40, and the question asked for the latest option that does.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Movie at 3:40. Ride is 25 minutes. Tap the latest bus that still gets you there in time.",
            responseMode: "selection",
            supports: ["arrival time revealed under each bus as it is tapped", "timeline strip showing each ride"],
          },
        },
      },
    },
    {
      id: "ls6p-summ-03",
      title: "The schedule changed — handle it",
      skillId: "cec.ls.6.advocacy.request",
      type: "voice",
      phase: "summative",
      prompt:
        "Final scenario: you arrive at school and your class has moved rooms — nobody told you where. Record exactly how you would handle it: who you'd go to, and word for word what you'd say or show.",
      freeForm: true,
      difficulty: "stretch",
      assetRefs: ["img-help-card"],
      rubric: {
        criteria: [
          {
            id: "resource-choice",
            description: "Chooses an appropriate person or resource for the information",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "Would wander, wait in the old room, or go home rather than ask anyone.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Asks someone, but a peer guess rather than office staff or a teacher.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Goes to office staff, a teacher, or the posted schedule — a source that will actually know.",
              },
            ],
          },
          {
            id: "request-delivery",
            description: "Delivers a complete three-part request in the recording",
            levels: [
              {
                score: 1,
                label: "Emerging",
                descriptor: "States confusion ('I don't know where to go') without a request.",
              },
              {
                score: 2,
                label: "Developing",
                descriptor: "Asks where the class moved but skips the attention-getter or the thanks.",
              },
              {
                score: 3,
                label: "Secure",
                descriptor: "Full move: 'Excuse me — my class moved rooms and I need the new room number. Thank you.'",
              },
            ],
          },
          {
            id: "independence-level",
            description: "Prompting needed to produce the plan (independence scale)",
            levels: [
              {
                score: 1,
                label: "Full prompt",
                descriptor: "Adult supplies both the person to ask and the words; learner repeats.",
              },
              {
                score: 2,
                label: "Partial prompt",
                descriptor: "Learner produces the plan after one nudge ('who would know?').",
              },
              {
                score: 3,
                label: "Independent",
                descriptor: "Learner produces the person and the full request unprompted.",
              },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Class moved, room unknown. Your short script to the office: 'Excuse me... room for Ms. Lee's class?' Record your version.",
            responseMode: "single_word",
            supports: ["short script card to read", "phrase-at-a-time recording accepted"],
          },
          NON_VERBAL: {
            prompt: "Class moved, room unknown. Show what you'd do: tap the person you'd go to, then build the AAC message you'd show them.",
            responseMode: "aac_symbol",
            supports: ["person-choice screen then AAC message builder", "printed help card as an accepted alternative"],
          },
        },
      },
    },
  ],
};

export const lifeSkills6PlusFall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Board",
  reviewedAt: "2026-07-01T00:00:00Z",
  standards: [
    "cec.ls.6.ef.plan",
    "cec.ls.6.ef.time",
    "cec.ls.6.daily.routine",
    "cec.ls.6.community.navigate",
    "cec.ls.6.advocacy.request",
  ],
  releaseNotes:
    "Version 2.0.0: replaces the 7-activity placeholder with a complete 20-activity instructional sequence on independence skills — task breakdown and planning, visual timers and backward time planning, daily living routines (laundry, kitchen close-down, morning hygiene), community navigation (café ordering, paying with money, transit), and the three-part self-advocacy request — through instruction, guided and independent practice, formative checks, reteaching (sticky-note steps, time number line), transfer to new community settings, and summative evidence scored on both accuracy and independence level (full physical prompt to independent). Age-respectful PRE_SYMBOLIC authoring throughout: object schedules, help-card exchanges, and hand-under-hand practice with real materials, plus seven checksum-verified inline-SVG assets.",
});
