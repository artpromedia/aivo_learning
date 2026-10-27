/**
 * Vigor (Movement mat) lesson templates.
 *
 * "Move & freeze" is authored to the Vigor shell archetype in
 * `specs/02-TUTOR-SHELLS.md`: every move names a seated variant inline, and
 * movement itself never has a failure state — only the game rules are checked.
 * The warm-up step is the design-handoff copy from `lesson-data.js`
 * (`shallowLesson` vigor entry) and must not be reworded casually.
 *
 * "March at your pace" is the redesign's Vigor workbench (W2 §5.10) with ONE
 * deliberate difference from the prototype, resolved in the repo's favour:
 * the prototype counts DOWN from 0:20 — the repo invariant (`types.ts`
 * `move` kind: "Learner-paced movement counter — real jumps, never a timer")
 * wins, so the marching is expressed as learner-paced `move` steps counting
 * real marches. The design's warm copy ships ("Knees up, arms swinging —
 * your pace", "however you moved, it counts! 💚", "Resting — rest is part of
 * training", the safety strip verbatim); its "20 seconds" strings do not.
 * The Standing/Seated toggle can't branch a linear step list, so it maps to
 * an unscored position check-in plus BOTH variants authored inline on every
 * movement step (the file's existing pattern). The effort scale is an
 * unscored reflect step — feelings about effort are never graded. Recorded
 * demo media does not exist (backend-dependency-ledger, external blocker 2):
 * the teach card says truthfully that the school's demo video is coming and
 * the illustrated text instructions carry the lesson.
 */
import type { LessonTemplate } from "../types.js";

export const VIGOR_TEMPLATES: LessonTemplate[] = [
  {
    id: "vigor.move-and-freeze.v1",
    tutorSlug: "vigor",
    version: 1,
    skillCode: "PE.K2.M1",
    graphSkillIds: ["shape.k2.s1.locomotor", "prek.pe-health.move-safely"],
    difficultyBand: "on_grade",
    gradeBand: "K-2",
    lesson: {
      title: "Move & freeze",
      objective: "Play move & freeze: move your body, stop it, and take one calm breath.",
      why: "Moving wakes up your body — and freezing shows your brain is the boss.",
      already: ["Wiggling, stretching and dancing", "Stopping when a game says stop"],
      byEnd: "You’ll move, freeze like a statue, and take one calm breath — standing or sitting.",
      skillCode: "PE.K2.M1 — Move & freeze (body control)",
      steps: [
        { id: "v1", stage: "ready", kind: "welcome", prompt: "", hints: [] },
        {
          id: "v2", stage: "ready", kind: "checkin",
          prompt: "Quick check-in first. How is your body feeling today?",
          simplePrompt: "How does your body feel today?",
          choices: [{ t: "Full of wiggles", e: "⚡" }, { t: "Kind of sleepy", e: "😴" }, { t: "Just right", e: "🙂" }],
          hints: [],
          brainWhy: "Every answer is a good one — it helps me pick the right amount of moving.",
        },
        {
          id: "v3", stage: "ready", kind: "mcq",
          prompt: "Warm-up: Freeze dance rule: when the music stops, you…",
          simplePrompt: "When the music stops, what do you do?",
          choices: [{ t: "Freeze like a statue", e: "🗽", correct: true }, { t: "Run faster", e: "💨" }, { t: "Sit down", e: "🪑" }],
          reduced: [0, 1],
          hints: ["The game is called move & FREEZE."],
          anotherWay: "Music on = move. Music off = statue. That’s the whole game!",
          feedbackRight: "Statue mode: perfect. Your body listened to your brain!",
          masteryDelta: 10,
          brainWhy: "Warm-ups start from something you’ve seen before.",
        },
        {
          id: "v4", stage: "learn", kind: "teach",
          title: "Your body listens to your brain",
          prompt: "Here’s the big idea for today.",
          vocab: ["freeze — stop your whole body and hold still", "statue — a stone person that never moves"],
          chunks: [
            "Your brain is the boss of your body. When your brain says GO, your body moves — arms, legs, even eyebrows!",
            "When your brain says FREEZE, everything stops. Try it: wiggle your arms — or wiggle just your fingers if you’re sitting — then hold still like a statue.",
            "Stopping is a real skill. Every time you freeze, your brain and body get better at working as a team.",
          ],
          visual: { type: "scene", emoji: "🏃", caption: "Brain says GO — brain says FREEZE" },
          readAloud:
            "Your brain is the boss of your body. When your brain says go, your body moves. When your brain says freeze, everything stops, like a statue. Stopping is a real skill, and you get better every time you try.",
          hints: [],
          brainWhy: "We try the idea with our bodies first — moving helps it stick.",
        },
        {
          id: "v5", stage: "guided", kind: "guided",
          prompt:
            "Let’s do one together. I’ll freeze first: feet still, hands still, face still — I’m a statue! Your turn to be the judge: which one shows a real freeze?",
          simplePrompt: "Which one shows a real freeze?",
          visual: { type: "scene", emoji: "🗽", caption: "Freeze check: what does a statue look like?" },
          choices: [
            { t: "Feet still but arms flapping", e: "👋" },
            { t: "Whole body still — hands, feet and face", e: "🧍", correct: true },
            { t: "Running in a circle", e: "🌀" },
          ],
          reduced: [0, 1],
          hints: ["A statue doesn’t move ANY part — not even hands.", "Which one has every part holding still?"],
          anotherWay: "Could a flapping-arm statue fool anyone? A real freeze means every part rests — and you can freeze sitting down too.",
          feedbackRight: "Yes! A real freeze is your whole body holding still — standing or sitting.",
          masteryDelta: 10,
          brainWhy: "We judge one together before you play the whole game.",
        },
        {
          id: "v6", stage: "practice", kind: "order",
          prompt:
            "Game time! The moves go: wiggle your arms — or just your fingers if you’re sitting — then freeze, then take one slow breath. Tap the cards in that order.",
          simplePrompt: "Tap in order: wiggle, freeze, breathe.",
          items: [
            { t: "Freeze like a statue", e: "🗽" },
            { t: "Wiggle your arms (or just your fingers)", e: "👐" },
            { t: "Take one slow breath", e: "🌬️" },
          ],
          answer: [1, 0, 2],
          hints: ["The game starts with moving. What comes first?", "Wiggle first. Then freeze. Then…"],
          anotherWay: "Say it like a chant: wiggle, wiggle… FREEZE… breeeathe. Move, stop, rest — in that order.",
          feedbackRight: "That’s the whole game — wiggle, freeze, breathe. Now play it with your body, your way!",
          masteryDelta: 12,
          brainWhy: "Putting the steps in order helps your body remember them.",
        },
        {
          id: "v7", stage: "practice", kind: "mcq",
          prompt: "Healthy-choice round: after lots of moving, your body feels thirsty. What helps it most?",
          simplePrompt: "After moving, what helps a thirsty body?",
          choices: [
            { t: "Holding your breath", e: "😤" },
            { t: "A big drink of water", e: "💧", correct: true },
            { t: "Never resting again", e: "🌀" },
          ],
          reduced: [1, 2],
          hints: ["Thirsty means your body wants a drink.", "Which one puts water back in your body?"],
          anotherWay: "Moving makes you sweat, and sweat is water leaving your body. A drink of water puts it right back!",
          feedbackRight: "Yes — water is your body’s favorite drink after moving!",
          masteryDelta: 10,
          brainWhy: "Strong bodies need moves AND healthy choices — that’s the Vigor way.",
        },
        {
          id: "v8", stage: "show", kind: "mcq",
          prompt:
            "Show what you know: the music stops in move & freeze, but your friend keeps dancing. What does a freeze champion do?",
          simplePrompt: "Music stops. What does a freeze champion do?",
          noHintPenalty: true,
          choices: [
            { t: "Hold my own freeze — still as a statue", e: "🗽", correct: true },
            { t: "Keep dancing too", e: "💃" },
            { t: "Shout at my friend", e: "📣" },
          ],
          reduced: [0, 1],
          hints: ["You’re the boss of YOUR body. What does your brain say when the music stops?"],
          anotherWay: "Eyes on your own statue! Music off means your body stops — standing tall or sitting, both count.",
          feedbackRight: "Champion freeze! You steered your own body — that’s real body control.",
          masteryDelta: 12,
          isCheck: true,
        },
        {
          id: "v9", stage: "reflect", kind: "reflect",
          prompt: "What was your favorite part of moving today?",
          choices: [
            { t: "The wiggling", e: "👐" },
            { t: "Freezing like a statue", e: "🗽" },
            { t: "The slow breath", e: "🌬️" },
            { t: "Doing it my own way", e: "⭐" },
          ],
          reduced: [0, 1],
          hints: [],
        },
        {
          id: "v10", stage: "reflect", kind: "exit",
          prompt: "Exit ticket: in move & freeze, when does your body stop?",
          simplePrompt: "When does your body stop in move & freeze?",
          choices: [{ t: "When the music stops", correct: true }, { t: "Never — you keep moving forever" }],
          reduced: [0, 1],
          hints: ["Music on = move. Music off = …"],
          anotherWay: "The music is your brain’s helper: sound on, body on. Sound off, statue on!",
          feedbackRight: "Exit ticket: perfect. Strong body, happy brain — see you next time, mover!",
          masteryDelta: 6,
        },
      ],
      nextUp: "Animal moves — hop, stomp and glide (or do them with your hands)",
      homeworkTie: null,
    },
  },
  {
    id: "vigor.march-at-your-pace.v1",
    tutorSlug: "vigor",
    version: 1,
    skillCode: "PE.35.M2",
    graphSkillIds: ["shape.depth.3.s3.fitness-concept"],
    difficultyBand: "on_grade",
    gradeBand: "3-5",
    lesson: {
      title: "March at your pace",
      objective: "March in place — standing or seated — at a pace you choose, and rest on purpose.",
      why: "Moving strong isn’t about beating a clock. It’s your body, your pace.",
      already: ["Marching, stepping or pumping your arms", "Taking a rest when your body asks for one"],
      byEnd: "You’ll do two rounds of marching your way — standing or seated — and name how hard it felt.",
      skillCode: "PE.35.M2 — Steady movement & self-pacing",
      steps: [
        { id: "vm1", stage: "ready", kind: "welcome", prompt: "", hints: [] },
        {
          id: "vm2", stage: "ready", kind: "checkin",
          prompt: "First pick: how will you move today? Standing and seated are the same workout — you choose what fits your body.",
          simplePrompt: "Standing or seated today?",
          choices: [{ t: "Standing", e: "🧍" }, { t: "Seated", e: "🪑" }, { t: "I’ll switch as I go", e: "🔀" }],
          hints: [],
          brainWhy: "Both ways count just the same — this only helps me cheer for the version you picked.",
        },
        {
          id: "vm3", stage: "learn", kind: "teach",
          title: "March in place",
          prompt: "Here’s today’s move — your coach card.",
          vocab: [
            "march — lift one knee (or one heel), then the other, in a steady beat",
            "pace — the speed that feels right for YOUR body",
          ],
          chunks: [
            "Standing march: knees up, arms swinging — your pace.",
            "Seated march: lift heels, pump arms — same workout, seated.",
            "🦺 Safety first: clear space around you. Stop any time — resting is part of training. There's no losing in movement.",
            "A demo video from your school is on its way. Until it arrives, this card IS the demo — the words above are the whole move.",
          ],
          visual: { type: "scene", emoji: "🏃", caption: "Knees up, arms swinging — your pace" },
          readAloud:
            "Standing march: knees up, arms swinging, your pace. Seated march: lift heels, pump arms — same workout, seated. Safety first: clear space around you, and stop any time. Resting is part of training.",
          hints: [],
          brainWhy: "You read the move before you do the move — every coach starts there.",
        },
        {
          id: "vm4", stage: "guided", kind: "guided",
          prompt: "Form check together before we march. Which one is a real march — standing or seated?",
          simplePrompt: "Which one is a real march?",
          visual: { type: "scene", emoji: "🧐", caption: "Coach’s eye: what makes it a march?" },
          choices: [
            { t: "Steady lifts, arms moving, my own pace", e: "🏃", correct: true },
            { t: "Holding perfectly still", e: "🗿" },
            { t: "As fast as possible until it hurts", e: "💨" },
          ],
          reduced: [0, 1],
          hints: ["Knees up, arms swinging — your pace.", "You know: seated version = lift heels and pump arms."],
          anotherWay: "Say the beat out loud: lift, lift, lift. Steady beats fast every time — and heel lifts count exactly like knee lifts.",
          feedbackRight: "That’s the move — steady lifts at your pace, standing or seated.",
          masteryDelta: 10,
          brainWhy: "We check the move together once, so your body knows it before round 1.",
        },
        {
          id: "vm5", stage: "practice", kind: "move",
          prompt: "Round 1: do 6 real marches — knees up or heels up, arms going, your pace. Tap the button after each one.",
          simplePrompt: "March 6 times. Tap after each one.",
          moves: 6,
          hints: ["Break it up: three marches, rest, three more.", "Any movement you can do IS the exercise. Rest is training too."],
          feedbackRight: "Round 1 done — however you moved, it counts! 💚",
          masteryDelta: 10,
          brainWhy: "You set the pace here. The counter waits for you — there is no clock in this room.",
        },
        {
          id: "vm6", stage: "practice", kind: "checkin",
          prompt: "Rest stop. Shake it out, breathe. Resting — rest is part of training. How’s your body feeling?",
          simplePrompt: "Rest. How does your body feel?",
          choices: [
            { t: "Ready for round 2", e: "💪" },
            { t: "Resting a little longer", e: "🫧" },
            { t: "That was plenty for today", e: "💚" },
          ],
          hints: [],
          brainWhy: "Every answer is a good one — the lesson waits for you, and rest never costs points.",
        },
        {
          id: "vm7", stage: "practice", kind: "move",
          prompt: "Round 2 — try it seated if you like: lift heels, pump arms — same workout, seated. 5 marches, still your pace. Tap after each one.",
          simplePrompt: "5 more marches, your way. Tap after each one.",
          moves: 5,
          hints: ["Seated counts exactly the same: heels lift, arms pump."],
          feedbackRight: "Two rounds! Standing, seated, or your own way — it all counts. 💚",
          masteryDelta: 10,
          brainWhy: "Round 2 shows the seated version is the same workout — because it is.",
        },
        {
          id: "vm8", stage: "show", kind: "mcq",
          prompt: "Show what you know: halfway through marching, your legs feel tired. What does a strong mover do?",
          simplePrompt: "Legs feel tired. What does a strong mover do?",
          noHintPenalty: true,
          choices: [
            { t: "Rest, then start again at my own pace", e: "🫧", correct: true },
            { t: "Push through until it hurts", e: "😖" },
            { t: "Decide moving isn’t for me", e: "🚫" },
          ],
          reduced: [0, 1],
          hints: ["Remember the safety card: stop any time — resting is part of training."],
          anotherWay: "Rest isn’t quitting — it’s training. Movers rest, then go again at their own pace.",
          feedbackRight: "Exactly — rest, then your pace. That’s what training looks like.",
          masteryDelta: 14,
          isCheck: true,
        },
        {
          id: "vm9", stage: "reflect", kind: "reflect",
          prompt: "How hard did that feel?",
          simplePrompt: "How hard did that feel?",
          choices: [
            { t: "1 · Barely warm", e: "💗" },
            { t: "2 · A little puffed", e: "💗" },
            { t: "3 · Working", e: "💗" },
            { t: "4 · Working hard", e: "💗" },
            { t: "5 · My very hardest", e: "💗" },
          ],
          hints: [],
          brainWhy: "Effort is yours to name — every number is a right answer, and none of them is graded.",
        },
        {
          id: "vm10", stage: "reflect", kind: "exit",
          prompt: "Exit ticket: who sets the pace when you move?",
          simplePrompt: "Who sets your pace?",
          choices: [{ t: "I do — my body, my pace", e: "⭐", correct: true }, { t: "A stopwatch", e: "⏱️" }],
          hints: ["There’s no clock in this room — just you."],
          anotherWay: "Fast days, slow days, seated days — all of them are training, and all of them are yours.",
          feedbackRight: "You do — always. See you next time, mover! 💚",
          masteryDelta: 6,
        },
      ],
      nextUp: "Stretch & breathe — reach tall, fold soft (seated reaches count the same)",
      homeworkTie: null,
    },
  },
];
