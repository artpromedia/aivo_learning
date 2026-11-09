/**
 * Compass (Planning desk) lesson templates.
 *
 * "Plan a big task" is the production-quality deep script from the design
 * handoff (`design_handoff_lesson_shell/lesson-data.js`) — the copy is final
 * design intent and must not be reworded casually.
 *
 * "Build a study plan" is the redesign's Compass workbench (W2 §5.13): the
 * reorderable steps list maps to an `order` step carrying the design's four
 * study steps with their authored minutes (Plan total: 40 min), and the
 * design's ordering (read → flash cards → quiz → mark tricky ones) is the
 * scored answer — Compass is a graded tutor, the design's own retry copy
 * treats order as meaningful ("Quizzing yourself before reading is hard
 * mode"), and the wrong path stays gentle: kind hints, then solve-together
 * with an anotherWay that names why this order flows while conceding plans
 * can flex. Deliberately not shipped: "💾 Save as my routine" (no routine
 * persistence exists anywhere in the learner app today — a dead control or a
 * toast-instead-of-action are both banned) and an in-lesson "from your real
 * homework list →" link (the shell renders no links inside steps; the
 * truthful tie to the real homework surface is the lesson's `homeworkTie`
 * line, which points at the Homework helper that ships today at
 * /learner/homework).
 */
import type { LessonTemplate } from "../types.js";

export const COMPASS_TEMPLATES: LessonTemplate[] = [
  {
    id: "compass.plan-a-big-task.v1",
    tutorSlug: "compass",
    version: 1,
    skillCode: "EF.4",
    graphSkillIds: ["executive-function.4.working-memory"],
    difficultyBand: "on_grade",
    gradeBand: "4",
    lesson: {
      title: "Plan a big task",
      objective: "Break a big task into 3 small steps.",
      why: "A big task is scary. Three small steps? You’ve got that.",
      already: ["Finishing small tasks with a checklist"],
      byEnd: "You’ll turn \"book report\" into a checklist you can actually start.",
      skillCode: "EF.4 — Task initiation & planning",
      steps: [
        { id: "c1", stage: "ready", kind: "welcome", prompt: "", hints: [] },
        {
          id: "c2", stage: "ready", kind: "checkin",
          prompt: "Your book report is due Friday. When you think about it, you feel…",
          choices: [{ t: "Ready", e: "💪" }, { t: "A little stuck", e: "😅" }, { t: "Very stuck", e: "🫠" }],
          hints: [],
          brainWhy: "Stuck is normal! Stuck just means the first step is hiding.",
        },
        {
          id: "c3", stage: "learn", kind: "teach",
          title: "Slice it small",
          prompt: "Big tasks hide small steps inside.",
          chunks: [
            "\"Do a book report\" is too big to start. Your brain says NOPE.",
            "So we slice it: 1) pick the book, 2) write 3 things that happened, 3) draw the cover.",
            "Each slice takes 10 minutes or less. Brains LOVE small slices.",
          ],
          visual: { type: "scene", emoji: "🍕", caption: "Big task → small slices" },
          readAloud: "Big tasks hide small steps inside. We slice them small. Each slice takes ten minutes or less.",
          hints: [],
          brainWhy: "Your plan says starting is the hard part — so we make starting tiny.",
        },
        {
          id: "c4", stage: "guided", kind: "order",
          prompt: "Let’s order the slices together. Tap them in the order you’d do them.",
          simplePrompt: "Tap the steps in order.",
          items: [{ t: "Write 3 things that happened", e: "✍️" }, { t: "Pick the book", e: "📖" }, { t: "Draw the cover", e: "🎨" }],
          answer: [1, 0, 2],
          hints: ["Which step is impossible until you’ve chosen a book?"],
          anotherWay: "You can’t write about a book you haven’t picked. Picking comes first.",
          feedbackRight: "That’s a real plan now — pick, write, draw!",
          masteryDelta: 14,
        },
        // Additive practice step (not in the 6-step handoff script, which skips
        // the practice stage): one solo rep of "slice it small" on a new task,
        // in Compass voice, so the roadmap's six stages are all real.
        {
          id: "c4b", stage: "practice", kind: "mcq",
          prompt: "Solo try: \"Clean my whole room\" feels HUGE. Which slice starts the snowball?",
          simplePrompt: "Pick the small first step for cleaning your room.",
          choices: [
            { t: "Put 5 things away — 5 minutes", e: "🧸", correct: true },
            { t: "Clean everything at once", e: "🌪️" },
            { t: "Think about it all day", e: "💭" },
          ],
          reduced: [0, 1],
          hints: ["Which one is small enough to finish before a song ends?"],
          anotherWay: "Slices are tiny on purpose. 5 things is a slice. \"Everything\" is the whole pizza.",
          feedbackRight: "Yes — a 5-minute slice gets the snowball rolling!",
          masteryDelta: 12,
          brainWhy: "One more rep on a brand-new task makes the trick yours.",
        },
        // Adjusted from the handoff: c5 (isCheck) moves "practice" → "show" so the roadmap's show-what-you-know stage is real.
        {
          id: "c5", stage: "show", kind: "mcq",
          prompt: "Which slice should you do TODAY? (Hint: the smallest one that starts the snowball.)",
          choices: [{ t: "Pick the book — 5 minutes", e: "📖", correct: true }, { t: "All of it tonight", e: "😵" }, { t: "Wait until Thursday", e: "⏳" }],
          reduced: [0, 2],
          hints: ["Small start today beats big panic Thursday."],
          anotherWay: "Starting is the hardest part — so make the start tiny: just pick the book.",
          feedbackRight: "Five-minute start today = calm Thursday. That’s executive thinking!",
          masteryDelta: 14,
          isCheck: true,
        },
        {
          id: "c6", stage: "reflect", kind: "exit",
          prompt: "Your checklist is saved. What’s your step for today?",
          choices: [{ t: "Pick the book", e: "📖", correct: true }, { t: "I’ll decide later" }],
          hints: [],
          feedbackRight: "Saved to your planner — I’ll check in with you tomorrow. 🧭",
          masteryDelta: 6,
        },
      ],
      nextUp: "Estimating how long steps really take",
      homeworkTie: "This plan IS your homework: book report, sliced into 3 steps.",
    },
  },
  {
    id: "compass.study-plan-builder.v1",
    tutorSlug: "compass",
    version: 1,
    skillCode: "EF.5",
    graphSkillIds: ["executive-function.5.monitor"],
    difficultyBand: "on_grade",
    gradeBand: "5",
    lesson: {
      title: "Build a study plan",
      objective: "Order four real study steps into a 40-minute plan you can start today.",
      why: "A quiz on Friday feels big. A four-step plan with minutes on it feels doable.",
      already: ["Slicing a big task into small steps", "Reading a checklist top to bottom"],
      byEnd: "You’ll build a four-step, 40-minute study plan — and know exactly which step opens it.",
      skillCode: "EF.5 — Planning: ordering steps & estimating time",
      steps: [
        { id: "sp1", stage: "ready", kind: "welcome", prompt: "", hints: [] },
        {
          id: "sp2", stage: "ready", kind: "checkin",
          prompt: "Big task: “Study for Friday's science quiz”. When you picture it, you feel…",
          simplePrompt: "How does Friday’s quiz feel?",
          choices: [{ t: "Ready", e: "💪" }, { t: "A little stuck", e: "😅" }, { t: "Where do I even start?", e: "🌀" }],
          hints: [],
          brainWhy: "Stuck just means the plan isn’t written yet. That’s exactly what today builds.",
        },
        {
          id: "sp3", stage: "learn", kind: "teach",
          title: "Four steps, 40 minutes",
          prompt: "Big tasks hide small steps — this one hides four.",
          vocab: ["plan — your steps, written down, in an order that flows"],
          chunks: [
            "“Study for Friday's science quiz” is too big to start. So we slice it into four small steps.",
            "The slices: read my science notes (10 min) · make 5 flash cards (15 min) · quiz myself once (10 min) · mark tricky ones for Nova (5 min).",
            "Plan total: 40 min. Not one scary mountain — four small hills, and the first one is only 10 minutes.",
          ],
          visual: { type: "scene", emoji: "🧭", caption: "Four steps · 40 minutes · one calm Friday" },
          readAloud:
            "Study for Friday's science quiz is too big to start, so we slice it into four small steps: read my notes, make five flash cards, quiz myself once, and mark the tricky ones for Nova. Forty minutes in total.",
          hints: [],
          brainWhy: "Minutes make a plan honest — you can see it fits real life before you start.",
        },
        {
          id: "sp4", stage: "guided", kind: "guided",
          prompt: "Think it through with me: why does “read my science notes” come before “quiz myself once”?",
          simplePrompt: "Why read notes before quizzing yourself?",
          choices: [
            { t: "The quiz needs something in my head to quiz", e: "🧠", correct: true },
            { t: "Because reading takes the longest", e: "⏳" },
            { t: "The order never matters", e: "🎲" },
          ],
          reduced: [0, 1],
          hints: [
            "You know: reading notes usually comes before quizzing yourself.",
            "What would a quiz find in a head that hasn’t read yet?",
          ],
          anotherWay: "Quizzing yourself before reading is hard mode — first fill your head, then test what’s in it.",
          feedbackRight: "Exactly — in first, out second. That’s an order that flows.",
          masteryDelta: 10,
          brainWhy: "One ordering rule, understood — then you build the whole plan with it.",
        },
        {
          id: "sp5", stage: "practice", kind: "order",
          prompt: "Build the plan: four steps, 40 minutes total. Tap them in the order that flows best.",
          simplePrompt: "Tap the study steps in a smart order.",
          items: [
            { t: "Make 5 flash cards — 15 min", e: "🃏" },
            { t: "Read my science notes — 10 min", e: "📖" },
            { t: "Mark tricky ones for Nova — 5 min", e: "⭐" },
            { t: "Quiz myself once — 10 min", e: "❓" },
          ],
          answer: [1, 0, 3, 2],
          hints: [
            "Which step fills your head before anything can quiz it?",
            "Flash cards come FROM the notes — so the notes come first.",
            "Mark the tricky ones last, so Friday-you knows exactly where to look.",
          ],
          anotherWay:
            "Plans can flex, but this one flows: read to load your head, cards to squeeze it small, a quiz to test it, and the tricky ones marked at the end as a note to Friday-you.",
          runLine: "📖 → 🃏 → ❓ → ⭐ · Plan total: 40 min",
          feedbackRight: "Your plan starts small and builds — that order will carry you to Friday.",
          masteryDelta: 14,
          brainWhy: "Ordering the steps yourself is the skill — the plan is just the proof.",
        },
        {
          id: "sp6", stage: "practice", kind: "mcq",
          prompt: "Reality check: the plan says 40 minutes, but you only have 15 free today. What’s the smart move?",
          simplePrompt: "Only 15 minutes today. What do you do?",
          choices: [
            { t: "Do step 1 today — read my notes, 10 min", e: "📖", correct: true },
            { t: "Save all 40 minutes for Friday", e: "😵" },
            { t: "Skip straight to marking tricky ones", e: "⭐" },
          ],
          reduced: [0, 1],
          hints: [
            "Which step is quickest? Sometimes starting small builds momentum.",
            "40 minutes doesn’t need one sitting — plans can split across days.",
          ],
          anotherWay: "10 today, 15 tomorrow, 15 Thursday — the plan flexes, and Friday stays calm.",
          feedbackRight: "A 10-minute start today — that’s the snowball rolling.",
          masteryDelta: 12,
          brainWhy: "A plan you can start TODAY beats a perfect plan you can’t.",
        },
        {
          id: "sp7", stage: "show", kind: "mcq",
          prompt: "Show what you know: a new big task lands — “study for the spelling test”. What’s your first planning move?",
          simplePrompt: "New big task. What’s your first planning move?",
          noHintPenalty: true,
          choices: [
            { t: "Slice it into small steps and give each one minutes", e: "🍕", correct: true },
            { t: "Wait until the night before", e: "🌙" },
            { t: "Start anywhere, no plan", e: "🎲" },
          ],
          reduced: [0, 1],
          hints: ["Worked example: for a spelling test — read, cover, write, check."],
          anotherWay: "Same trick every time: find the small steps hiding inside, put minutes on them, then order them so they flow.",
          feedbackRight: "That’s the planner’s move — small steps, real minutes, smart order.",
          masteryDelta: 14,
          isCheck: true,
        },
        {
          id: "sp8", stage: "reflect", kind: "reflect",
          prompt: "Which part of planning helped most today?",
          choices: [
            { t: "Minutes on every step", e: "⏱️" },
            { t: "Finding the order that flows", e: "🧭" },
            { t: "Starting with just 10 minutes", e: "🌱" },
          ],
          hints: [],
        },
        {
          id: "sp9", stage: "reflect", kind: "exit",
          prompt: "Exit ticket: your plan is built. Which step opens it?",
          simplePrompt: "Which step starts your plan?",
          choices: [
            { t: "Read my science notes — 10 min", e: "📖", correct: true },
            { t: "Quiz myself first", e: "❓" },
          ],
          hints: ["The first step fills your head — every other step uses it."],
          anotherWay: "Cards need notes, quizzes need cards — everything downstream drinks from step 1.",
          feedbackRight: "Plan built, first step known. Friday is going to feel easy. 🧭",
          masteryDelta: 6,
        },
      ],
      nextUp: "Estimating how long steps really take — then checking your guess",
      homeworkTie: "Got a real quiz coming? Open the Homework helper from your home screen — this same four-step plan works on your real assignment.",
    },
  },
];
