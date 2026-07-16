/**
 * Compass — Life Skills & Executive Function, grades 6+ starter pack.
 *
 * Complete authored instructional sequence for the `compass` life-skills
 * tutor, anchored on the CEC-aligned slice from
 * `@aivo/skill-graphs/seeds/cec-life-skills-6-plus`. Real routines carry
 * the arc — making lunch, the morning schedule, riding the city bus,
 * grocery prep, and self-advocacy scripts — taught through task analysis:
 * direct instruction → guided practice → independent practice with
 * formative checks → reteaching (first/then boards, visible time) →
 * transfer to community settings → summative evidence. Rubrics score the
 * independence ladder (full prompt → gesture prompt → independent), and
 * PRE_SYMBOLIC variants use object schedules, first/then boards, and
 * real-object exchanges. Tone is age-respectful throughout: these are the
 * skills of running your own life, not childish chores.
 *
 * Consent-gated by the tutor's policy because transition-planning content
 * can be sensitive.
 */
import { sealAuthoredPack, type ContentPack } from "@aivo/content-pack/authoring";

const SANDWICH_STEPS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 340 110'><g fill='#fff' stroke='#888' stroke-width='2'><rect x='2' y='2' width='78' height='96' rx='6'/><rect x='88' y='2' width='78' height='96' rx='6'/><rect x='174' y='2' width='78' height='96' rx='6'/><rect x='260' y='2' width='78' height='96' rx='6'/></g><g font-size='12' fill='#369' font-family='sans-serif'><text x='8' y='18'>1</text><text x='94' y='18'>2</text><text x='180' y='18'>3</text><text x='266' y='18'>4</text></g><rect x='16' y='42' width='50' height='34' rx='10' fill='#e9c98a' stroke='#a67a30' stroke-width='2'/><text x='14' y='94' font-size='10' fill='#555' font-family='sans-serif'>bread out</text><rect x='102' y='46' width='50' height='30' rx='10' fill='#e9c98a' stroke='#a67a30' stroke-width='2'/><rect x='108' y='40' width='38' height='10' rx='4' fill='#b9e' stroke='#96b'/><rect x='124' y='16' width='6' height='22' fill='#999'/><text x='102' y='94' font-size='10' fill='#555' font-family='sans-serif'>spread filling</text><rect x='188' y='52' width='50' height='24' rx='8' fill='#e9c98a' stroke='#a67a30' stroke-width='2'/><rect x='188' y='38' width='50' height='16' rx='8' fill='#f0d9a8' stroke='#a67a30' stroke-width='2'/><text x='186' y='94' font-size='10' fill='#555' font-family='sans-serif'>top slice on</text><circle cx='299' cy='62' r='26' fill='#eee' stroke='#999' stroke-width='2'/><polygon points='285,52 313,52 299,74' fill='#e9c98a' stroke='#a67a30' stroke-width='2'/><polygon points='285,74 313,74 299,52' fill='#f0d9a8' stroke='#a67a30' stroke-width='1.5'/><text x='266' y='94' font-size='10' fill='#555' font-family='sans-serif'>cut and plate</text></svg>`;
const VISUAL_SCHEDULE_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 240 200'><rect x='2' y='2' width='236' height='196' rx='8' fill='#f7fbff' stroke='#69c' stroke-width='2'/><text x='14' y='24' font-size='14' fill='#247' font-family='sans-serif'>Morning — 7:00 to 7:35</text><g fill='#fff' stroke='#9bc' stroke-width='1.5'><rect x='12' y='34' width='216' height='36' rx='6'/><rect x='12' y='76' width='216' height='36' rx='6'/><rect x='12' y='118' width='216' height='36' rx='6'/><rect x='12' y='160' width='216' height='36' rx='6'/></g><path d='M22 44 h20 v8 h-6 v14 h-8 v-14 h-6 z' fill='#7ab'/><text x='52' y='57' font-size='12' fill='#333' font-family='sans-serif'>Get dressed</text><rect x='196' y='42' width='18' height='18' rx='3' fill='#dfd' stroke='#7a7'/><path d='M199 51 l5 5 l8 -10' fill='none' stroke='#380' stroke-width='2.5'/><path d='M22 96 a11 8 0 0 0 22 0 z' fill='#c96'/><line x1='48' y1='86' x2='42' y2='96' stroke='#999' stroke-width='2'/><text x='52' y='99' font-size='12' fill='#333' font-family='sans-serif'>Eat breakfast</text><rect x='196' y='84' width='18' height='18' rx='3' fill='#dfd' stroke='#7a7'/><path d='M199 93 l5 5 l8 -10' fill='none' stroke='#380' stroke-width='2.5'/><rect x='24' y='128' width='7' height='18' rx='2' fill='#4a9'/><rect x='22' y='124' width='11' height='7' rx='2' fill='#8cc'/><text x='52' y='141' font-size='12' fill='#333' font-family='sans-serif'>Brush teeth</text><rect x='196' y='126' width='18' height='18' rx='3' fill='#fff' stroke='#7a7'/><path d='M20 172 h22 v16 h-22 z M25 172 q6 -8 12 0' fill='#d86' stroke='#a54' stroke-width='1.5'/><text x='52' y='183' font-size='12' fill='#333' font-family='sans-serif'>Pack bag</text><rect x='196' y='168' width='18' height='18' rx='3' fill='#fff' stroke='#7a7'/></svg>`;
const TIMER_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 220 130'><circle cx='65' cy='68' r='50' fill='#fff' stroke='#333' stroke-width='3'/><rect x='55' y='6' width='20' height='10' rx='3' fill='#333'/><path d='M65 68 L65 18 A50 50 0 0 1 108 43 z' fill='#e33' opacity='0.85'/><line x1='65' y1='68' x2='65' y2='18' stroke='#333' stroke-width='2'/><line x1='65' y1='68' x2='108' y2='43' stroke='#333' stroke-width='2'/><circle cx='65' cy='68' r='4' fill='#333'/><text x='130' y='58' font-size='16' fill='#333' font-family='sans-serif'>5:00 left</text><text x='130' y='84' font-size='12' fill='#777' font-family='sans-serif'>red = time</text><text x='130' y='102' font-size='12' fill='#777' font-family='sans-serif'>remaining</text></svg>`;
const FIRST_THEN_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 130'><rect x='4' y='4' width='136' height='122' rx='10' fill='#fff8e8' stroke='#c90' stroke-width='3'/><text x='40' y='28' font-size='16' fill='#960' font-family='sans-serif'>FIRST</text><path d='M40 60 h30 v22 h-30 z M47 60 q8 -10 16 0' fill='#d86' stroke='#a54' stroke-width='2'/><text x='36' y='108' font-size='12' fill='#555' font-family='sans-serif'>pack your bag</text><polygon points='148,55 168,55 168,45 184,65 168,85 168,75 148,75' fill='#69c'/><rect x='160' y='4' width='136' height='122' rx='10' fill='#eefaee' stroke='#390' stroke-width='3'/><text x='202' y='28' font-size='16' fill='#274' font-family='sans-serif'>THEN</text><path d='M206 74 a16 12 0 1 1 32 0 v6 a5 5 0 0 1 -10 0 v-6 a6 6 0 0 0 -12 0 v6 a5 5 0 0 1 -10 0 z' fill='#69c' stroke='#247' stroke-width='2'/><text x='196' y='108' font-size='12' fill='#555' font-family='sans-serif'>music time</text></svg>`;
const BUS_STEPS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 340 120'><g fill='#fff' stroke='#888' stroke-width='2'><rect x='2' y='2' width='78' height='106' rx='6'/><rect x='88' y='2' width='78' height='106' rx='6'/><rect x='174' y='2' width='78' height='106' rx='6'/><rect x='260' y='2' width='78' height='106' rx='6'/></g><g font-size='12' fill='#369' font-family='sans-serif'><text x='8' y='18'>1</text><text x='94' y='18'>2</text><text x='180' y='18'>3</text><text x='266' y='18'>4</text></g><line x1='40' y1='36' x2='40' y2='88' stroke='#666' stroke-width='4'/><circle cx='40' cy='40' r='15' fill='#fc3' stroke='#a80' stroke-width='2'/><text x='30' y='45' font-size='11' fill='#333' font-family='sans-serif'>12</text><text x='12' y='102' font-size='10' fill='#555' font-family='sans-serif'>wait at stop 12</text><rect x='102' y='40' width='42' height='28' rx='4' fill='#8cf' stroke='#369' stroke-width='2'/><rect x='110' y='48' width='16' height='12' rx='2' fill='#fff' stroke='#369'/><path d='M134 30 q10 12 0 24' fill='none' stroke='#369' stroke-width='2'/><text x='94' y='102' font-size='10' fill='#555' font-family='sans-serif'>tap fare card</text><rect x='184' y='40' width='58' height='34' rx='6' fill='#4a9' stroke='#166' stroke-width='2'/><rect x='190' y='46' width='12' height='10' fill='#cef'/><rect x='206' y='46' width='12' height='10' fill='#cef'/><rect x='226' y='46' width='10' height='24' fill='#cef' stroke='#166'/><circle cx='194' cy='78' r='6' fill='#222'/><circle cx='230' cy='78' r='6' fill='#222'/><text x='182' y='102' font-size='10' fill='#555' font-family='sans-serif'>board the bus</text><rect x='272' y='56' width='36' height='8' fill='#a86'/><rect x='272' y='64' width='8' height='24' fill='#a86'/><circle cx='294' cy='42' r='7' fill='#fcd7a0' stroke='#b5813c'/><rect x='288' y='50' width='12' height='16' rx='4' fill='#69c'/><text x='266' y='102' font-size='10' fill='#555' font-family='sans-serif'>sit until your stop</text></svg>`;
const HELP_CARDS_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 300 110'><rect x='4' y='6' width='140' height='96' rx='10' fill='#eef4ff' stroke='#369' stroke-width='3'/><rect x='30' y='26' width='16' height='28' rx='7' fill='#f4b'/><g stroke='#f4b' stroke-width='5' stroke-linecap='round'><line x1='24' y1='30' x2='24' y2='50'/><line x1='52' y1='30' x2='52' y2='50'/><line x1='38' y1='20' x2='38' y2='26'/></g><text x='64' y='42' font-size='13' fill='#124' font-family='sans-serif'>I need help,</text><text x='64' y='60' font-size='13' fill='#124' font-family='sans-serif'>please.</text><rect x='156' y='6' width='140' height='96' rx='10' fill='#fff2ee' stroke='#a53' stroke-width='3'/><rect x='176' y='30' width='34' height='24' rx='4' fill='#fff' stroke='#a53' stroke-width='2'/><path d='M181 42 h24 m-12 -8 v16' stroke='#a53' stroke-width='2'/><text x='220' y='42' font-size='13' fill='#421' font-family='sans-serif'>I need a</text><text x='220' y='60' font-size='13' fill='#421' font-family='sans-serif'>break, please.</text></svg>`;
const SHOPPING_PREP_SVG = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 240 140'><rect x='10' y='8' width='110' height='124' rx='6' fill='#fffdf0' stroke='#999' stroke-width='2'/><line x1='10' y1='30' x2='120' y2='30' stroke='#c99' stroke-width='2'/><text x='22' y='24' font-size='12' fill='#733' font-family='sans-serif'>To buy:</text><text x='24' y='52' font-size='13' fill='#333' font-family='sans-serif'>milk</text><text x='24' y='76' font-size='13' fill='#333' font-family='sans-serif'>bread</text><text x='24' y='100' font-size='13' fill='#333' font-family='sans-serif'>apples</text><line x1='20' y1='46' x2='20' y2='106' stroke='#daa' stroke-width='1'/><rect x='140' y='48' width='84' height='56' rx='8' fill='#8a5a2b' stroke='#5a3a1b' stroke-width='2'/><rect x='140' y='60' width='84' height='12' fill='#6a4a22'/><rect x='150' y='36' width='58' height='20' rx='4' fill='#4a9' stroke='#166' stroke-width='2'/><text x='156' y='50' font-size='10' fill='#fff' font-family='sans-serif'>FARE+PAY</text><text x='146' y='122' font-size='11' fill='#555' font-family='sans-serif'>wallet and card</text></svg>`;

const draft: Omit<ContentPack, "review"> = {
  id: "compass-life-skills-6-plus-starter",
  title: "Compass — Life Skills & EF 6+ Starter",
  version: "2.0.0",
  schemaVersion: 1,
  subject: "life_skills",
  gradeBand: "6",
  skillGraphRefs: ["cec-life-skills-6-plus"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "Proprietary",
  publishedAt: "2026-07-01T00:00:00Z",
  defaultAdaptations: {
    extraThinkingTimeMs: 8000,
    forceSubtitles: true,
  },
  levelAdaptations: {
    STANDARD: {
      description:
        "Routines are taught with full task-analysis strips, realistic scenarios, and age-respectful language; learners respond by ordering steps, choosing strategies, and rehearsing self-advocacy scripts aloud.",
      supports: ["numbered task-analysis strip beside every routine", "realistic middle-school scenarios, never childish framing"],
      responseModes: ["verbal", "selection", "manipulation"],
    },
    SUPPORTED: {
      description:
        "One routine step is presented at a time with the picture strip always visible; scripts come with sentence starters, scenarios are re-read on request, and extra thinking time is always on.",
      supports: ["step-at-a-time presentation with the full strip in view", "sentence starters for every script rehearsal"],
      responseModes: ["verbal", "single_word", "selection", "pointing"],
    },
    LOW_VERBAL: {
      description:
        "Script items accept one power word ('help', 'again', 'no') or a card touch in place of a sentence; sequencing items run by pointing at the next picture rather than describing it.",
      supports: ["one-word script versions of every self-advocacy item", "point-to-next-step alternative on all routine sequences"],
      responseModes: ["single_word", "pointing", "selection", "aac_symbol"],
    },
    NON_VERBAL: {
      description:
        "Every routine and script is completable without speech: steps are dragged into order, strategies are tapped, and advocacy is done with communication cards (help / break / no thanks) the tutor voices aloud.",
      supports: ["voiced help, break, and no-thanks communication cards", "drag-and-drop versions of every sequencing task"],
      responseModes: ["selection", "pointing", "manipulation", "aac_symbol", "gesture"],
    },
    PRE_SYMBOLIC: {
      description:
        "Routines run on object schedules and first/then boards with real objects: the facilitator hands the object that starts each step (toothbrush, spoon, fare card), honors a reach, hand-over, or look as the learner's choice, and pairs every transition with the same object cue so the day becomes predictable.",
      supports: ["object-schedule kit (toothbrush, spoon, backpack tag, fare card) with a left-to-right finished box", "first/then board pairing each task object with a preferred-activity object"],
      responseModes: ["manipulation", "gesture", "eye_gaze"],
    },
  },
  assets: [
    {
      id: "img-sandwich-steps",
      kind: "inline_svg",
      src: SANDWICH_STEPS_SVG,
      alt: "A four-panel task-analysis strip for making a sandwich, numbered 1 to 4: bread out, spread filling with a knife, top slice on, cut and plate.",
    },
    {
      id: "img-visual-schedule",
      kind: "inline_svg",
      src: VISUAL_SCHEDULE_SVG,
      alt: "A morning visual schedule from 7:00 to 7:35 with four icon rows and checkboxes: get dressed (checked), eat breakfast (checked), brush teeth (unchecked), pack bag (unchecked).",
    },
    {
      id: "img-timer",
      kind: "inline_svg",
      src: TIMER_SVG,
      alt: "A visual countdown timer whose red wedge shows the time remaining, labeled '5:00 left — red = time remaining'.",
    },
    {
      id: "img-first-then",
      kind: "inline_svg",
      src: FIRST_THEN_SVG,
      alt: "A first/then board: the FIRST box shows a backpack labeled 'pack your bag', an arrow points to the THEN box showing headphones labeled 'music time'.",
    },
    {
      id: "img-bus-steps",
      kind: "inline_svg",
      src: BUS_STEPS_SVG,
      alt: "A four-panel strip for riding the city bus, numbered 1 to 4: wait at stop 12, tap your fare card, board the bus, sit until your stop.",
    },
    {
      id: "img-help-cards",
      kind: "inline_svg",
      src: HELP_CARDS_SVG,
      alt: "Two communication cards: a raised-hand card reading 'I need help, please' and a card with a paused window reading 'I need a break, please'.",
    },
    {
      id: "img-shopping-prep",
      kind: "inline_svg",
      src: SHOPPING_PREP_SVG,
      alt: "A shopping list on a notepad reading milk, bread, apples, next to a wallet with a payment card labeled 'wallet and card'.",
    },
  ],
  activities: [
    // ─────────────────────────── instruction ───────────────────────────
    {
      id: "compass-inst-01",
      title: "Task analysis: shrink the mountain",
      skillId: "cec.ls.6.ef.plan",
      type: "narration",
      phase: "instruction",
      prompt:
        "Big tasks feel like mountains — 'make lunch' can freeze anyone. The strategy that unfreezes it is called TASK ANALYSIS: break the mountain into small steps and walk them in order. Watch me task-analyze a sandwich: step 1, bread out. Step 2, spread the filling. Step 3, top slice on. Step 4, cut it and plate it. Four small moves — no mountain left. Any task you'll ever face, from laundry to a science project, can be shrunk exactly this way: list the steps, order the steps, do ONE step at a time.",
      difficulty: "intro",
      assetRefs: ["img-sandwich-steps"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Big task? Cut it into steps. Sandwich: bread... spread... top... cut. Point to each panel as it's named, and say any step word you like.",
            responseMode: "pointing",
            supports: ["one panel highlighted at a time", "single step words invited, never required"],
          },
          NON_VERBAL: {
            prompt: "The sandwich strip lights up one panel at a time: bread, spread, top, cut. Tap each panel as it lights to walk the steps.",
            responseMode: "pointing",
            supports: ["tap-along panel highlighting", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: make a real half-sandwich together using the picture strip as an object schedule. Before each step, offer the real item (bread, spreader, top slice, plate) and wait for a reach or look before starting it, hand-under-hand as needed. Move each panel to the finished box as its step ends.",
            responseMode: "manipulation",
            supports: ["real sandwich-making kit keyed to the picture strip", "finished box so completed steps visibly disappear"],
          },
        },
      },
    },
    {
      id: "compass-inst-02",
      title: "Make time visible",
      skillId: "cec.ls.6.ef.time",
      type: "narration",
      phase: "instruction",
      prompt:
        "Time is invisible — that's why it sneaks away. Two tools make it visible. Tool one: a VISUAL SCHEDULE, your morning drawn as a checklist — get dressed, breakfast, brush teeth, pack bag — where every check mark shows you exactly where you are. Tool two: a COUNTDOWN TIMER, where the red wedge IS the time left; when the red is gone, time's up — no surprises. Schedule tells you WHAT'S NEXT, timer tells you HOW LONG. Run both and your morning runs itself.",
      difficulty: "intro",
      assetRefs: ["img-visual-schedule", "img-timer"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Schedule shows what's next. Timer shows how long. Point to the next unchecked step. Point to the red on the timer. Say 'next' or 'time' if you can.",
            responseMode: "pointing",
            supports: ["one tool introduced at a time", "single-word labels for each tool"],
          },
          NON_VERBAL: {
            prompt: "Tap each schedule row as it's read. Then watch the red wedge shrink and tap the timer when the red runs out.",
            responseMode: "pointing",
            supports: ["tap-along schedule reading", "animated shrinking wedge with a tap target"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: run an object schedule for one real transition. Hand the learner the toothbrush while pointing to its schedule picture, walk together to the sink, and drop the picture in the finished box afterward. Same object, same order, every day — the object becomes the schedule.",
            responseMode: "manipulation",
            supports: ["object-to-picture schedule pairing", "identical object cue at every occurrence of the routine"],
          },
        },
      },
    },
    // ─────────────────────────── guided practice ────────────────────────
    {
      id: "compass-guided-01",
      title: "Order the sandwich steps",
      skillId: "cec.ls.6.ef.plan",
      type: "drag_drop",
      phase: "guided_practice",
      prompt:
        "Let's rebuild the task analysis together. The four sandwich panels got shuffled. Drag each step into its slot, first to last — remember, you can't spread filling on bread that's still in the bag.",
      difficulty: "core",
      assetRefs: ["img-sandwich-steps"],
      choices: [
        { id: "bread", label: "Take the bread out", value: "zone-step-1" },
        { id: "spread", label: "Spread the filling", value: "zone-step-2" },
        { id: "top", label: "Put the top slice on", value: "zone-step-3" },
        { id: "cut", label: "Cut it and plate it", value: "zone-step-4" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Shuffled steps. Drag them into order: 1, 2, 3, 4.",
            responseMode: "manipulation",
            supports: ["slots numbered and spoken on touch", "one panel offered at a time"],
          },
          NON_VERBAL: {
            prompt: "Drag the sandwich panels into the numbered slots so the strip reads first to last.",
            responseMode: "manipulation",
            supports: ["ghost outline of the finished strip", "snap-to-slot assistance"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: lay out the four real items — bread bag, spreader, top slice plate, knife-and-plate tray — and build the sandwich again, offering the items in a scrambled pile. Honor the learner's reach for each item, guiding so the reached item is used at its correct step.",
            responseMode: "manipulation",
            supports: ["real-object step kit", "reach-honoring with gentle re-ordering guidance"],
          },
        },
      },
    },
    {
      id: "compass-guided-02",
      title: "Five minutes left",
      skillId: "cec.ls.6.ef.time",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Your schedule says homework ends at 4:30, and the countdown timer shows a thin red wedge — 5:00 left. What's the move?",
      difficulty: "core",
      assetRefs: ["img-timer"],
      choices: [
        { id: "wrapup", label: "Start wrapping up — finish the problem you're on, not a new page", correct: true },
        { id: "newpage", label: "Start a brand-new worksheet — five minutes is plenty", correct: false },
        { id: "broken", label: "Assume the timer is broken and keep working", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Small red wedge = almost done. Tap the 'finish up' choice.",
            responseMode: "selection",
            supports: ["choices read aloud on touch", "timer wedge animated beside the choices"],
          },
          NON_VERBAL: {
            prompt: "The red wedge is thin. Tap the card that shows finishing your current problem.",
            responseMode: "selection",
            supports: ["icon cards for each choice", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "compass-guided-03",
      title: "Pick your script",
      skillId: "cec.ls.6.advocacy.request",
      type: "multiple_choice",
      phase: "guided_practice",
      prompt:
        "Self-advocacy means using your words — or your cards — to get what you need. In class, the directions flew by too fast and now you're lost. Which script gets you back on track while keeping your dignity?",
      difficulty: "core",
      assetRefs: ["img-help-cards"],
      choices: [
        { id: "ask", label: "“Could you repeat the directions, please?”", correct: true },
        { id: "mask", label: "Stay quiet and try to copy whatever your neighbor does", correct: false },
        { id: "leave", label: "Walk out of the room without telling anyone", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Lost in class? One power word fixes it: 'again?'. Tap the ask-again choice, then practice the word once.",
            responseMode: "single_word",
            supports: ["one-word script version ('again?')", "choices read aloud on touch"],
          },
          NON_VERBAL: {
            prompt: "You're lost and need the directions again. Tap the card you would show your teacher.",
            responseMode: "aac_symbol",
            supports: ["help card as a tappable communication card the tutor voices", "card matches the learner's real desk card"],
          },
        },
      },
    },
    // ────────────────────────── formative checks ────────────────────────
    {
      id: "compass-form-01",
      title: "Check: first step to Friday",
      skillId: "cec.ls.6.ef.plan",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Your science project is due Friday. It's Monday. Using task analysis, which is the strongest FIRST move?",
      difficulty: "core",
      choices: [
        { id: "steps", label: "List the steps, put them in order, and pick today's step", correct: true },
        { id: "wait", label: "Wait until Thursday night so the ideas are fresh", correct: false },
        { id: "fun", label: "Start with decorating the poster because it's the fun part", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Project due Friday. Tap the card that breaks it into steps before anything else.",
            responseMode: "selection",
            supports: ["numbered-list icon on the correct card", "cards read aloud on touch"],
          },
        },
      },
    },
    {
      id: "compass-form-02",
      title: "Check: what's next on the schedule?",
      skillId: "cec.ls.6.ef.time",
      type: "multiple_choice",
      phase: "formative_check",
      prompt:
        "Read the morning schedule: get dressed is checked, eat breakfast is checked, brush teeth and pack bag are still empty. What do you do next?",
      difficulty: "core",
      assetRefs: ["img-visual-schedule"],
      choices: [
        { id: "teeth", label: "Brush teeth — it's the first unchecked step", correct: true },
        { id: "bag", label: "Pack bag — skip ahead to the last step", correct: false },
        { id: "again", label: "Get dressed again to be thorough", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Two checks done. Point to the next empty box on the schedule.",
            responseMode: "pointing",
            supports: ["schedule rows spoken on touch", "checked rows dimmed"],
          },
          NON_VERBAL: {
            prompt: "Tap the schedule row that comes next — the first one without a check mark.",
            responseMode: "pointing",
            supports: ["rows as large tap targets", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: after breakfast, hold out the toothbrush and the backpack tag together. The schedule says teeth come next — honor a reach to either, but always start the toothbrush routine while naming it, so the object order stays constant.",
            responseMode: "gesture",
            supports: ["two-object next-step offer", "constant object order matched to the schedule"],
          },
        },
      },
    },
    {
      id: "compass-form-03",
      title: "Check: build the brushing routine",
      skillId: "cec.ls.6.daily.routine",
      type: "tap",
      phase: "formative_check",
      prompt:
        "Quality check on a daily routine. Tap BOTH steps that belong in a solid tooth-brushing routine.",
      difficulty: "core",
      choices: [
        { id: "paste", label: "Put a pea-sized dab of toothpaste on the brush", correct: true },
        { id: "twomin", label: "Brush for the full two minutes — set the timer", correct: true },
        { id: "skip", label: "Skip rinsing the sink to save time", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Tap the two picture cards that belong in tooth brushing: the toothpaste card and the timer card.",
            responseMode: "selection",
            supports: ["picture cards for each step", "confirmation chime after each correct tap"],
          },
        },
      },
    },
    // ────────────────────────────── reteach ─────────────────────────────
    {
      id: "compass-reteach-01",
      title: "Reteach: the two-box plan",
      skillId: "cec.ls.6.ef.plan",
      type: "narration",
      phase: "reteach",
      prompt:
        "If a full step list still feels like too much, shrink the plan to its smallest working size: TWO boxes. FIRST one task, THEN one good thing. First pack your bag — then music time. That's it. The first/then board isn't babyish — it's the same tool adults use when they say 'coffee after inbox zero'. Win the FIRST box, collect the THEN box, and when two boxes feel easy, we grow the plan to three.",
      difficulty: "intro",
      assetRefs: ["img-first-then"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Two boxes. FIRST: bag. THEN: music. Point to FIRST. Point to THEN. Say either word if you can.",
            responseMode: "pointing",
            supports: ["boxes highlighted as named", "two-word vocabulary only"],
          },
          NON_VERBAL: {
            prompt: "Tap the FIRST box, do its job on screen, then tap the THEN box to collect music time.",
            responseMode: "selection",
            supports: ["interactive two-box walkthrough", "no spoken response required"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: set up a real first/then board — the backpack tag velcroed in FIRST, the learner's headphones in THEN. Guide one packing action hand-under-hand, then immediately hand over the headphones from the THEN box so the trade is felt, not explained.",
            responseMode: "manipulation",
            supports: ["velcro first/then board with real objects", "instant THEN payoff after the FIRST action"],
          },
        },
      },
    },
    {
      id: "compass-reteach-02",
      title: "Reteach: feel a minute",
      skillId: "cec.ls.6.ef.time",
      type: "narration",
      phase: "reteach",
      prompt:
        "Numbers on a clock can stay slippery, so let's teach your body what time feels like. We'll run the timer for exactly ONE minute, and while the red wedge shrinks you do slow breathing — in for four counts, out for four. That's about eight breaths per minute. Now you own a body-sized ruler for time: a short task is a five-breath job, tooth brushing is about sixteen breaths. When someone says 'five minutes', your body already knows the size of that.",
      difficulty: "intro",
      assetRefs: ["img-timer"],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Watch the red shrink for one minute. Breathe slow with the circle. Say 'done' when the red is gone.",
            responseMode: "single_word",
            supports: ["breathing circle animation synced to the wedge", "single-word completion signal"],
          },
          NON_VERBAL: {
            prompt: "Breathe with the circle while the red wedge shrinks. When the red disappears, raise your hand or tap the timer.",
            responseMode: "gesture",
            supports: ["visual breathing pacer", "gesture or tap as the done signal"],
          },
        },
      },
    },
    // ──────────────────────── independent practice ──────────────────────
    {
      id: "compass-ind-01",
      title: "Order the laundry steps",
      skillId: "cec.ls.6.daily.routine",
      type: "drag_drop",
      phase: "independent_practice",
      prompt:
        "Your turn, new routine: washing your own clothes. Drag the four steps into working order — think about what physically has to happen before what.",
      difficulty: "core",
      choices: [
        { id: "sort", label: "Sort clothes: lights in one pile, darks in another", value: "zone-step-1" },
        { id: "load", label: "Load one pile into the washer drum", value: "zone-step-2" },
        { id: "soap", label: "Add one pod or one capful of detergent", value: "zone-step-3" },
        { id: "start", label: "Close the door and press start", value: "zone-step-4" },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Laundry steps, shuffled. Drag into order: sort, load, soap, start.",
            responseMode: "manipulation",
            supports: ["steps spoken on touch", "one card offered at a time"],
          },
          NON_VERBAL: {
            prompt: "Drag the laundry picture cards into the numbered slots, first to last.",
            responseMode: "manipulation",
            supports: ["picture cards with icons for each step", "snap-to-slot assistance"],
          },
        },
      },
    },
    {
      id: "compass-ind-02",
      title: "On the bus",
      skillId: "cec.ls.6.community.navigate",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "You're riding city bus 12 to the library on your own — a big deal, and you've got this. You've just tapped your fare card at the front. What's the next right move?",
      difficulty: "core",
      assetRefs: ["img-bus-steps"],
      choices: [
        { id: "seat", label: "Find a seat or a handhold and settle in until your stop", correct: true },
        { id: "doorway", label: "Stand in the open doorway so you can't miss your stop", correct: false },
        { id: "interview", label: "Ask each rider where they're getting off", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Card tapped. What's next? Point to panel 4: sit until your stop.",
            responseMode: "pointing",
            supports: ["bus strip visible with panels spoken on touch", "one-word confirmation ('sit') invited"],
          },
          NON_VERBAL: {
            prompt: "You tapped your card. Tap the strip panel that shows what happens next on the bus.",
            responseMode: "pointing",
            supports: ["strip panels as answer targets", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "compass-ind-03",
      title: "Saying no like a pro",
      skillId: "cec.ls.6.advocacy.request",
      type: "multiple_choice",
      phase: "independent_practice",
      prompt:
        "Self-advocacy isn't only asking for help — it's also declining. A classmate asks to copy your homework, and you're not okay with it. Which response states your boundary and keeps your respect?",
      difficulty: "stretch",
      choices: [
        { id: "boundary", label: "“No, I'm not comfortable with that — but I can show you how I did the first one.”", correct: true },
        { id: "cave", label: "Hand it over so they won't be upset with you", correct: false },
        { id: "resent", label: "Say yes, then feel angry about it all day", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Someone wants your homework. You don't want to share. Your power word is 'no'. Tap the no-thanks choice, then practice saying 'no' once, firm and calm.",
            responseMode: "single_word",
            supports: ["one-word script ('no') with calm-voice model", "choices read aloud on touch"],
          },
        },
      },
    },
    {
      id: "compass-ind-04",
      title: "Before you leave for the store",
      skillId: "cec.ls.6.community.navigate",
      type: "tap",
      phase: "independent_practice",
      prompt:
        "You're heading to the corner store for the family. Tap BOTH things to check before you walk out the door.",
      difficulty: "core",
      assetRefs: ["img-shopping-prep"],
      choices: [
        { id: "list", label: "Your list — milk, bread, apples", correct: true },
        { id: "money", label: "Your wallet — is the payment card actually in it?", correct: true },
        { id: "line", label: "Which checkout line you'll pick when you get there", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Going to the store. Tap the list. Tap the wallet.",
            responseMode: "selection",
            supports: ["two-target task named one at a time", "items spoken on touch"],
          },
          NON_VERBAL: {
            prompt: "Tap the two pictures you must have in hand before leaving: the list and the wallet.",
            responseMode: "selection",
            supports: ["large picture targets", "no spoken response required"],
          },
        },
      },
    },
    {
      id: "compass-ind-05",
      title: "Say your after-school plan",
      skillId: "cec.ls.6.ef.plan",
      type: "voice",
      phase: "independent_practice",
      prompt:
        "Plan out loud, like checking a map before the trip. Tell me your real after-school plan for today as three ordered steps: 'First I..., next I..., last I...'.",
      freeForm: true,
      difficulty: "stretch",
      rubric: {
        criteria: [
          {
            id: "step-structure",
            description: "Produces a plan with distinct, ordered steps",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Names one activity or an unordered jumble of ideas." },
              { score: 2, label: "Developing", descriptor: "Two or three steps given, order shaky or one step vague." },
              { score: 3, label: "Secure", descriptor: "Three distinct steps in a workable first/next/last order." },
            ],
          },
          {
            id: "independence",
            description: "Level of prompting needed to produce the plan (independence ladder)",
            levels: [
              { score: 1, label: "Full prompt", descriptor: "Needs each step modeled or asked for one at a time." },
              { score: 2, label: "Gesture prompt", descriptor: "Completes the plan with only a gesture or 'and then?' nudge." },
              { score: 3, label: "Independent", descriptor: "Delivers the full three-step plan with no prompts." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Your afternoon in three words — like 'snack... homework... game'. Say your three, in order.",
            responseMode: "single_word",
            supports: ["three single words accepted as the full plan", "first/next/last frames voiced by the tutor"],
          },
          NON_VERBAL: {
            prompt: "Build your after-school plan: drag three activity cards into the first, next, and last slots.",
            responseMode: "manipulation",
            supports: ["activity card deck (snack, homework, chores, game, practice)", "slots voiced as cards land"],
          },
        },
      },
    },
    // ─────────────────────────────── transfer ───────────────────────────
    {
      id: "compass-trans-01",
      title: "Plan the movie trip",
      skillId: "cec.ls.6.community.navigate",
      type: "multiple_choice",
      phase: "transfer",
      prompt:
        "New territory, same skills. A friend invites you to a movie on Saturday. Task-analyze the outing like you did the bus ride: which is the strongest FIRST step?",
      difficulty: "stretch",
      choices: [
        { id: "plan", label: "Check the showtime and figure out your ride there and back", correct: true },
        { id: "snacks", label: "Buy the popcorn money snacks tonight so you're ready", correct: false },
        { id: "wing", label: "Just show up Saturday and figure it out at the theater", correct: false },
      ],
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Movie Saturday. Tap the planning card that locks in the time and the ride first.",
            responseMode: "selection",
            supports: ["clock-and-bus icon on the correct card", "cards read aloud on touch"],
          },
        },
      },
    },
    {
      id: "compass-trans-02",
      title: "Use a script in the wild",
      skillId: "cec.ls.6.advocacy.request",
      type: "voice",
      phase: "transfer",
      prompt:
        "This week's real-world mission: use one self-advocacy script OUTSIDE of school — order your own food, ask a librarian where a book lives, or ask for quiet time at home. Come back and tell me: what did you say (or show), and what happened next?",
      freeForm: true,
      difficulty: "stretch",
      rubric: {
        criteria: [
          {
            id: "script-use",
            description: "Reports an actual self-advocacy act (request, preference, or decline) aimed at a real person",
            levels: [
              { score: 1, label: "Emerging", descriptor: "No real attempt reported, or someone else did the asking." },
              { score: 2, label: "Developing", descriptor: "Attempted the script with a helper starting or finishing it." },
              { score: 3, label: "Secure", descriptor: "Delivered the script (spoken, signed, or card) to the person themselves." },
            ],
          },
          {
            id: "independence",
            description: "Prompt level needed in the real setting (independence ladder)",
            levels: [
              { score: 1, label: "Full prompt", descriptor: "Needed the words or card handed to them in the moment." },
              { score: 2, label: "Gesture prompt", descriptor: "Needed only a nod, point, or waiting look from a helper." },
              { score: 3, label: "Independent", descriptor: "Initiated and completed the script with no support." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL"],
        variants: {
          LOW_VERBAL: {
            prompt: "Mission: use one power word out in the world — 'help', 'water', 'no thanks'. Back here, say the word you used.",
            responseMode: "single_word",
            supports: ["single-word mission menu", "one-word report accepted"],
          },
          NON_VERBAL: {
            prompt: "Mission: show your help or break card to one real person this week. Back here, tap the card you used and where you used it.",
            responseMode: "aac_symbol",
            supports: ["take-along printed cards matching the on-screen ones", "where-did-it-happen picture choices for the report"],
          },
        },
      },
    },
    // ─────────────────────────────── summative ──────────────────────────
    {
      id: "compass-summ-01",
      title: "Run your whole morning",
      skillId: "cec.ls.6.daily.routine",
      type: "drag_drop",
      phase: "summative",
      prompt:
        "Show me the whole system. Build your complete morning routine: drag all five pieces into an order that actually works — one of them is the wake-up alarm, and breakfast beats brushing (juice after toothpaste is a crime).",
      difficulty: "stretch",
      assetRefs: ["img-visual-schedule"],
      choices: [
        { id: "alarm", label: "Turn off the alarm and get up", value: "zone-slot-1" },
        { id: "dressed", label: "Get dressed", value: "zone-slot-2" },
        { id: "breakfast", label: "Eat breakfast", value: "zone-slot-3" },
        { id: "teeth", label: "Brush teeth", value: "zone-slot-4" },
        { id: "bag", label: "Pack bag and head out", value: "zone-slot-5" },
      ],
      rubric: {
        criteria: [
          {
            id: "sequence-logic",
            description: "Orders the routine so each step physically enables the next",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Two or more steps in an unworkable order (packing before dressing, alarm mid-list)." },
              { score: 2, label: "Developing", descriptor: "One adjacent pair swapped; the routine would still roughly work." },
              { score: 3, label: "Secure", descriptor: "All five steps in a fully workable order on the first build." },
            ],
          },
          {
            id: "independence",
            description: "Prompt level needed to complete the build (independence ladder)",
            levels: [
              { score: 1, label: "Full prompt", descriptor: "Each placement modeled or verbally directed." },
              { score: 2, label: "Gesture prompt", descriptor: "Completed with only a point or pause-and-look toward the next slot." },
              { score: 3, label: "Independent", descriptor: "Completed the entire sequence unaided." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Five morning cards. Drag them into order, wake-up first.",
            responseMode: "manipulation",
            supports: ["cards spoken on touch", "completed slots lock and dim"],
          },
          NON_VERBAL: {
            prompt: "Drag all five morning picture cards into the schedule slots, top to bottom.",
            responseMode: "manipulation",
            supports: ["icon cards matching the visual schedule", "snap-to-slot assistance"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: at the real morning shelf, set the five object cues (alarm clock, shirt, bowl, toothbrush, backpack tag) in a scrambled row. Rebuild the left-to-right object schedule together, offering objects one at a time and honoring the learner's reach before placing each in line.",
            responseMode: "manipulation",
            supports: ["five-object schedule shelf", "reach-then-place co-building with constant object order"],
          },
        },
      },
    },
    {
      id: "compass-summ-02",
      title: "The 7:10 decision",
      skillId: "cec.ls.6.ef.time",
      type: "multiple_choice",
      phase: "summative",
      prompt:
        "Final time-management call. It's 7:10. The bus comes at 7:35. Left to do: brush teeth (5 min), pack bag (10 min), find your shoes (5 min). Add it up against the clock — what's the verdict?",
      difficulty: "stretch",
      assetRefs: ["img-timer"],
      choices: [
        { id: "fits", label: "20 minutes of tasks, 25 minutes until the bus — it fits, start now and don't add anything", correct: true },
        { id: "skip", label: "It can't fit — skip brushing your teeth today", correct: false },
        { id: "vibes", label: "Time can't really be planned — just hurry and hope", correct: false },
      ],
      rubric: {
        criteria: [
          {
            id: "time-reasoning",
            description: "Compares total task time against available time to reach the verdict",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Guesses without combining the task times." },
              { score: 2, label: "Developing", descriptor: "Adds the tasks to 20 minutes but needs help comparing to 25." },
              { score: 3, label: "Secure", descriptor: "States 20 vs 25 and the five-minute margin unaided." },
            ],
          },
          {
            id: "independence",
            description: "Prompt level needed for the decision (independence ladder)",
            levels: [
              { score: 1, label: "Full prompt", descriptor: "Needed the addition and comparison walked through." },
              { score: 2, label: "Gesture prompt", descriptor: "Needed only a tap on the clock or task list as a nudge." },
              { score: 3, label: "Independent", descriptor: "Reached and justified the verdict with no support." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "NON_VERBAL"],
        variants: {
          NON_VERBAL: {
            prompt: "Three task tiles (5 + 10 + 5) and a 25-minute timer bar. Drag the tiles onto the bar, then tap 'fits' or 'doesn't fit'.",
            responseMode: "manipulation",
            supports: ["task tiles sized to their minutes", "visual fit check replaces mental math"],
          },
        },
      },
    },
    {
      id: "compass-summ-03",
      title: "The jammed locker",
      skillId: "cec.ls.6.advocacy.request",
      type: "voice",
      phase: "summative",
      prompt:
        "Final scenario, real stakes: your locker is jammed, your book for next period is inside, and the hallway is emptying. A teacher is nearby. Show me exactly how you'd handle it — say (or show) your full ask, the way you would in that hallway.",
      freeForm: true,
      difficulty: "stretch",
      assetRefs: ["img-help-cards"],
      rubric: {
        criteria: [
          {
            id: "request-quality",
            description: "The ask identifies the problem and what's needed, aimed at the right person",
            levels: [
              { score: 1, label: "Emerging", descriptor: "Expresses frustration without a request, or asks no one in particular." },
              { score: 2, label: "Developing", descriptor: "Makes a request but leaves out the problem or the need ('help' with no context, card shown without approach)." },
              { score: 3, label: "Secure", descriptor: "Approaches the teacher with problem + need ('My locker is jammed — can you help me get my book?') in any modality." },
            ],
          },
          {
            id: "independence",
            description: "Prompt level needed to deliver the ask (independence ladder)",
            levels: [
              { score: 1, label: "Full prompt", descriptor: "Needed the script modeled line by line or the card placed in hand." },
              { score: 2, label: "Gesture prompt", descriptor: "Needed only a gesture toward the teacher or card to begin." },
              { score: 3, label: "Independent", descriptor: "Initiated and delivered the complete ask unaided." },
            ],
          },
        ],
      },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
        variants: {
          LOW_VERBAL: {
            prompt: "Locker stuck. Teacher nearby. Walk up, point at the locker, and say your power word: 'help'.",
            responseMode: "single_word",
            supports: ["point-plus-word script", "practice run with the tutor before the real ask"],
          },
          NON_VERBAL: {
            prompt: "Locker stuck, teacher nearby. Show how you'd get help: tap the help card you would hand them, then tap the locker in the scene.",
            responseMode: "aac_symbol",
            supports: ["help card voiced when tapped", "scene walk-through with card-then-problem sequence"],
          },
          PRE_SYMBOLIC: {
            prompt:
              "Facilitator: stage it for real — put a wanted item in a latched box the learner can't open, and stand nearby. Wait. When the learner brings you the box, pulls your hand toward it, or looks between you and the box, name it ('Help! You asked for help!') and open it together immediately.",
            responseMode: "gesture",
            supports: ["latched-box staged request with a motivating item", "hand-over, hand-pull, or gaze honored as the full ask"],
          },
        },
      },
    },
  ],
};

export const compassStarterPack: ContentPack = sealAuthoredPack(draft, {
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
    "Version 2.0.0: full life-skills instructional sequence built on real routines with task-analysis strips — making lunch, the morning schedule, laundry, riding the city bus, store prep, and self-advocacy scripts for asking, repeating, and declining — with rubrics that score the independence ladder (full prompt → gesture prompt → independent), authored object-schedule and first/then-board PRE_SYMBOLIC variants, voiced communication-card NON_VERBAL variants, and seven checksum-verified inline-SVG visuals.",
});
