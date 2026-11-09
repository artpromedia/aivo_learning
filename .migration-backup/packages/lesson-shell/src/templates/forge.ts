/**
 * Forge (Maker bench) lesson templates.
 *
 * "Build a strong bridge" is authored to the Forge shell archetype in
 * `specs/02-TUTOR-SHELLS.md`: a design → build → test → improve loop that
 * celebrates iteration ("sag = data!") — success is a better version, not a
 * right answer. The warm-up step carries the design-handoff copy from
 * `lesson-data.js` verbatim and must not be reworded.
 *
 * "The bridge test lab" is the redesign's Forge workbench (W2 §5.12). The
 * challenge banner and growth strip ship verbatim as teach content. The
 * prototype PRE-FILLS the learner's test log ("Try 1 — held for 4 seconds…")
 * — that is fabricated learner history, so here the same iteration story is
 * told honestly as FORGE's example build ("MY try 1…"), and "🧪 Log a test"
 * becomes a real interaction: an unscored check-in where the learner reports
 * what happened with THEIR real offline build (any answer accepted,
 * including "haven't tested yet"). A `checkin` carries it rather than an
 * mcq/guided because the schema requires those kinds to grade a correct
 * choice, and a real-world report has no wrong answers. The prototype's
 * "📸 Add photo" button is deliberately not shipped — no camera path exists
 * in the shell.
 */
import type { LessonTemplate } from "../types.js";

export const FORGE_TEMPLATES: LessonTemplate[] = [
  {
    id: "forge.build-a-strong-bridge.v1",
    tutorSlug: "forge",
    version: 1,
    skillCode: "STEM.3.E1",
    graphSkillIds: ["ngss.eng.3-5.ETS1-1"],
    difficultyBand: "on_grade",
    gradeBand: "3",
    lesson: {
      title: "Build a strong bridge",
      objective: "Use the engineering loop to make a wobbly bridge strong.",
      why: "Every strong bridge started as a wobbly first try. Wobble is welcome here.",
      already: ["Folding paper", "Stacking and building with blocks"],
      byEnd: "You'll use the loop — design, build, test, improve — to make a bridge stronger.",
      skillCode: "STEM.3.E1 — Engineering design: test & improve",
      steps: [
        { id: "f1", stage: "ready", kind: "welcome", prompt: "", hints: [] },
        {
          id: "f2", stage: "ready", kind: "checkin",
          prompt: "Builder check-in first: how does making things feel today?",
          simplePrompt: "How does building feel today?",
          choices: [{ t: "Ready to build", e: "🔨" }, { t: "A little wobbly", e: "😬" }, { t: "Not sure yet", e: "🤔" }],
          hints: [],
          brainWhy: "Wobbly is welcome at the maker bench. Every build starts somewhere.",
        },
        {
          id: "f3", stage: "ready", kind: "mcq",
          prompt: "Warm-up: Your paper bridge sags in the middle. A real engineer would…",
          simplePrompt: "Your bridge sags. What would an engineer do?",
          choices: [
            { t: "Test a new fold and try again", e: "🔁", correct: true },
            { t: "Give up", e: "🚫" },
            { t: "Blame the paper", e: "📄" },
          ],
          reduced: [0, 1],
          hints: ["Engineers expect the first try to wobble."],
          anotherWay: "Sag = data! Fold a triangle rib underneath and test again.",
          feedbackRight: "Test, tweak, retry — that's real engineering!",
          masteryDelta: 10,
          brainWhy: "Warm-ups start from something you've seen before.",
        },
        {
          id: "f4", stage: "learn", kind: "teach",
          title: "Triangles are strong shapes",
          prompt: "Time for the builder's secret.",
          vocab: ["engineer — a person who designs, builds and tests things", "test — trying your build to see what it can do"],
          chunks: [
            "Push on a square and it leans over into a droopy diamond. Squares wobble.",
            "Push on a triangle and it keeps its shape. Its three sides hold each other up.",
            "That's why real bridges are full of triangles — engineers use them to make weak spots strong!",
          ],
          visual: { type: "scene", emoji: "🌉", caption: "Look close — real bridges are full of triangles" },
          readAloud:
            "Push on a square and it wobbles into a droopy diamond. Push on a triangle and it keeps its shape. That's why real bridges are full of triangles.",
          hints: [],
          brainWhy: "Watch first, then build — that's how the maker bench works.",
        },
        {
          id: "f5", stage: "guided", kind: "guided",
          prompt:
            "Let's run a shape test together. I'll push on the square first — whoa, it leans sideways! Your turn: push on each shape in your mind. Which one keeps its shape?",
          simplePrompt: "Which shape stays strong when you push it?",
          visual: { type: "scene", emoji: "🔺", caption: "The push test: which shape holds?" },
          choices: [{ t: "The square", e: "🟥" }, { t: "The triangle", e: "🔺", correct: true }, { t: "The circle", e: "⚪" }],
          reduced: [0, 1],
          hints: ["The square leaned when I pushed it. Cross it off!", "Which shape has three sides that hold each other up?"],
          anotherWay:
            "Make a triangle with your fingers and press down on the top. It doesn't squish — every side gets help from the other two.",
          feedbackRight: "The triangle wins the push test! Engineers use it everywhere.",
          masteryDelta: 10,
          brainWhy: "We test one together before you build solo — that's the bench rule.",
        },
        {
          id: "f6", stage: "practice", kind: "order",
          prompt: "Your turn at the bench: put the engineering loop in order. Tap the steps the way a real engineer works.",
          simplePrompt: "Tap in order: design, build, test, improve.",
          items: [{ t: "test it", e: "🔍" }, { t: "design it", e: "✏️" }, { t: "improve it", e: "🔁" }, { t: "build it", e: "🔨" }],
          answer: [1, 3, 0, 2],
          hints: [
            "Engineers draw a plan before they touch the paper.",
            "You can't test something that isn't built yet.",
            "Testing shows you what to fix — improving comes last.",
          ],
          anotherWay:
            "Think of your paper bridge: draw it, fold it, load it with coins, then fix the saggy spot. Design, build, test, improve.",
          feedbackRight: "That's the loop! Design, build, test, improve — around and around until it's strong.",
          runLine: "✏️ → 🔨 → 🔍 → 🔁 … version 2 is stronger!",
          masteryDelta: 12,
          brainWhy: "This loop is the whole secret of the maker bench. Every project uses it.",
        },
        {
          id: "f7", stage: "practice", kind: "mcq",
          prompt: "Improve it: your paper bridge held 5 coins, then the middle started to sag. Which fix uses the builder's secret?",
          simplePrompt: "The middle sags. Which fix adds a strong shape?",
          visual: { type: "scene", emoji: "🪙", caption: "Coin 5 goes on… and the middle starts to sag" },
          choices: [
            { t: "Take the coins off and never test again", e: "🚫" },
            { t: "Fold a triangle rib under the middle", e: "🔺", correct: true },
            { t: "Ask the paper to try harder", e: "🗣️" },
          ],
          reduced: [0, 1],
          hints: ["Which shape won the push test?", "The sag is in the middle — put your strong shape right under it."],
          anotherWay: "Sag = data! The bridge just showed you its weak spot. A triangle rib braces the middle so it can't droop.",
          feedbackRight: "Version 2 unlocked! A triangle rib turns a saggy middle into a strong one.",
          masteryDelta: 12,
          brainWhy: "Sag isn't a fail — it's your bridge handing you a clue.",
        },
        {
          id: "f8", stage: "show", kind: "mcq",
          prompt: "Show what you know: a builder's tower leans after its first test. What would a real engineer do next?",
          simplePrompt: "The tower leans. What does an engineer do next?",
          noHintPenalty: true,
          choices: [
            { t: "Look at the lean, add a triangle brace, test again", e: "🔺", correct: true },
            { t: "Knock it down and quit", e: "🚫" },
            { t: "Hide it so no one sees", e: "🙈" },
          ],
          reduced: [0, 1],
          hints: ["The lean is a clue. What is it pointing to?"],
          anotherWay: "Wobble is welcome — it shows you the weak spot. Brace it and run the loop again.",
          feedbackRight: "That's engineer thinking — the lean was data, and you used it!",
          masteryDelta: 14,
          isCheck: true,
        },
        {
          id: "f9", stage: "reflect", kind: "reflect",
          prompt: "What was your favorite part of the maker bench today?",
          choices: [
            { t: "The shape push test", e: "🔺" },
            { t: "Ordering the loop", e: "🔁" },
            { t: "Fixing the saggy bridge", e: "🌉" },
            { t: "The hints", e: "💡" },
          ],
          reduced: [0, 2],
          hints: [],
        },
        {
          id: "f10", stage: "reflect", kind: "exit",
          prompt: "Exit ticket: your very first build wobbles. What does the wobble mean?",
          simplePrompt: "Your build wobbles. What does that mean?",
          choices: [
            { t: "It's time to give up", e: "🚫" },
            { t: "It's data — test and improve!", e: "🔍", correct: true },
            { t: "The paper is bad", e: "📄" },
          ],
          reduced: [0, 1],
          hints: ["Remember the bench rule: sag = data. So wobble = …?"],
          anotherWay: "Every strong bridge started as a wobbly version 1. The wobble points at what to improve next.",
          feedbackRight: "Exit ticket: nailed it. Go build version 2, engineer!",
          masteryDelta: 6,
        },
      ],
      nextUp: "Build a tower that doesn't tip",
      homeworkTie: "Home build: lay paper across two books and test your bridge with coins.",
    },
  },
  {
    id: "forge.bridge-test-lab.v1",
    tutorSlug: "forge",
    version: 1,
    skillCode: "STEM.35.E2",
    graphSkillIds: ["ngss.eng.3-5.ETS1-3.test"],
    difficultyBand: "on_grade",
    gradeBand: "3-5",
    lesson: {
      title: "The bridge test lab",
      objective: "Plan a fair bridge test, read a test log, and log a real try of your own.",
      why: "Engineers don't guess whether a bridge is strong — they test it, log it, improve it.",
      already: ["Building with sticks, blocks or paper", "The engineering loop: design, build, test, improve"],
      byEnd: "You'll run the bridge test in the right order and keep an engineer's log — wobbles and all.",
      skillCode: "STEM.35.E2 — Engineering: fair tests & the iteration log",
      steps: [
        { id: "bt1", stage: "ready", kind: "welcome", prompt: "", hints: [] },
        {
          id: "bt2", stage: "ready", kind: "checkin",
          prompt: "Builder check-in: where's your real bridge at?",
          simplePrompt: "Where is your build right now?",
          choices: [
            { t: "Built and ready to test", e: "🌉" },
            { t: "Half-built", e: "🔨" },
            { t: "Not started — planning first", e: "✏️" },
          ],
          hints: [],
          brainWhy: "Every answer works. Planning the test before the build is real engineering too.",
        },
        {
          id: "bt3", stage: "learn", kind: "teach",
          title: "Your challenge",
          prompt: "Read it like an engineer — the goal first, the materials second.",
          vocab: [
            "load — the weight your build has to hold",
            "iteration — one full try: test it, learn from it, improve it",
          ],
          chunks: [
            "🎯 Challenge: build a bridge from 10 craft sticks that holds one full water bottle.",
            "Materials: 10 craft sticks · glue dots · one water bottle. The bottle is the LOAD — the weight your bridge must hold.",
            "The building happens at YOUR bench, with your real hands. In here, we plan the test and learn to log it like an engineer.",
            "🔁 Engineers iterate! Every wobble teaches you something a first-try success can't.",
          ],
          visual: { type: "scene", emoji: "🌉", caption: "10 sticks, glue dots, one bottle — the load" },
          readAloud:
            "Your challenge: build a bridge from ten craft sticks that holds one full water bottle. Materials: ten craft sticks, glue dots, and one water bottle — the load. Engineers iterate! Every wobble teaches you something a first-try success can't.",
          hints: [],
          brainWhy: "The goal comes first so every test you run has something to measure against.",
        },
        {
          id: "bt4", stage: "learn", kind: "teach",
          title: "How a test log works",
          prompt: "A test log is where an engineer writes what REALLY happened. Here's mine, from my example bridge.",
          chunks: [
            "My try 1 — held for 4 seconds, then leaned left. Not a fail: the lean is data pointing straight at the weak spot.",
            "My fix idea: cross two sticks in an X under the middle, right where the lean started.",
            "My try 2 — held the full 10 seconds with crossed sticks! 🎉 The log is why: it remembered the lean so I could fix it.",
          ],
          visual: { type: "scene", emoji: "📓", caption: "Forge's example log: try 1, fix idea, try 2" },
          readAloud:
            "A test log is where an engineer writes what really happened. My example bridge, try one: held for four seconds, then leaned left. My fix idea: crossed sticks under the middle. Try two: held the full ten seconds.",
          hints: [],
          brainWhy: "You watch me log one iteration before you log your own — bench rule.",
        },
        {
          id: "bt5", stage: "guided", kind: "guided",
          prompt: "Read my log with me: my try 1 leaned left after 4 seconds. Which fix should try 2 test?",
          simplePrompt: "The bridge leaned left. Which fix do we test?",
          visual: { type: "scene", emoji: "🔍", caption: "The lean is a clue — follow it" },
          choices: [
            { t: "Cross two sticks in an X under the middle", e: "✖️", correct: true },
            { t: "Add a heavier bottle", e: "🍶" },
            { t: "Rebuild it exactly the same", e: "🔁" },
          ],
          reduced: [0, 1],
          hints: [
            "What could stop the lean? More sticks low, or crossed sticks?",
            "Worked example: triangles don't fold — squares do. Where could a triangle go?",
          ],
          anotherWay: "Crossed sticks make triangles under the deck — and triangles keep their shape where squares fold over.",
          feedbackRight: "That's using the wobble as data — the lean told us where, the X answers how.",
          masteryDelta: 10,
          brainWhy: "We read one log together before you keep your own.",
        },
        {
          id: "bt6", stage: "practice", kind: "order",
          prompt: "Your turn: put the bridge test in order, exactly how you'll run it at your bench.",
          simplePrompt: "Tap the test steps in order.",
          items: [
            { t: "Log what happened — hold, wobble or lean", e: "📓" },
            { t: "Set the bridge across the gap", e: "🌉" },
            { t: "Watch it and count how long it holds", e: "👀" },
            { t: "Place the bottle gently in the middle", e: "🍶" },
          ],
          answer: [1, 3, 2, 0],
          hints: [
            "You can't test a bridge that isn't across the gap yet.",
            "The bottle goes on before there's anything to watch.",
            "The log comes last — it needs something to write about.",
          ],
          anotherWay: "Say it like a lab chant: set it, load it, watch it, log it.",
          runLine: "🌉 → 🍶 → 👀 → 📓 … one real iteration, ready to run!",
          feedbackRight: "Set, load, watch, log — that's a fair test, every time.",
          masteryDelta: 12,
          brainWhy: "A test run the same way every time is a FAIR test — that's what makes the log trustworthy.",
        },
        {
          id: "bt7", stage: "practice", kind: "checkin",
          prompt: "🧪 Log a real test: have you tried YOUR bridge yet? Whatever happened — that's the data. Log it here.",
          simplePrompt: "What happened when you tested your bridge?",
          choices: [
            { t: "It held the bottle!", e: "🎉" },
            { t: "It wobbled or leaned", e: "😬" },
            { t: "It fell — great data", e: "🔍" },
            { t: "Haven't tested yet — my try 1 is coming", e: "🔜" },
          ],
          hints: [],
          feedbackRight: "Logged. An honest log — even \"not yet\" — is how real engineering moves.",
          brainWhy: "There's no wrong line in a test log. A fall is data, a wobble is data — and \"not yet\" just means your try 1 is still ahead of you.",
        },
        {
          id: "bt8", stage: "show", kind: "mcq",
          prompt: "Show what you know: your real bridge holds for 4 seconds, then leans. What goes in the log?",
          simplePrompt: "The bridge leaned. What do you write in the log?",
          noHintPenalty: true,
          choices: [
            { t: "What happened AND a fix idea to test next", e: "📓", correct: true },
            { t: "Nothing — only perfect tries get written down", e: "🙈" },
            { t: "\"The sticks are bad\"", e: "📄" },
          ],
          reduced: [0, 1],
          hints: ["An engineer's log keeps what REALLY happened — especially the lean."],
          anotherWay: "The log isn't a trophy shelf — it's a map of what to try next. The lean is the most useful line on the page.",
          feedbackRight: "You logged what broke AND a fix idea — that's engineering.",
          masteryDelta: 14,
          isCheck: true,
        },
        {
          id: "bt9", stage: "reflect", kind: "reflect",
          prompt: "Which part of the test lab goes home to your real bench?",
          choices: [
            { t: "Set, load, watch, log", e: "🌉" },
            { t: "Writing down every try", e: "📓" },
            { t: "The crossed-sticks fix", e: "✖️" },
            { t: "Wobble = data", e: "🔍" },
          ],
          reduced: [0, 1],
          hints: [],
        },
        {
          id: "bt10", stage: "reflect", kind: "exit",
          prompt: "Exit ticket: your try 1 of a brand-new build wobbles. What's the engineer move?",
          simplePrompt: "Your try 1 wobbles. What next?",
          choices: [
            { t: "Log it, fix it, test again", e: "🔁", correct: true },
            { t: "Skip the log and hope", e: "🙈" },
          ],
          hints: ["The wobble is data — where does data go?"],
          anotherWay: "Log the wobble, aim a fix at it, run the test again. Around the loop — that's the whole job.",
          feedbackRight: "Exit ticket: nailed it. Go run try 1 — and log it!",
          masteryDelta: 6,
        },
      ],
      nextUp: "Stronger shapes: where the next triangle goes",
      homeworkTie: "Real build: 10 craft sticks, glue dots, one water bottle. Test your bridge at home — then log what happened next time you're at the bench.",
    },
  },
];
