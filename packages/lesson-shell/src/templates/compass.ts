/**
 * Compass (Planning desk) lesson templates.
 *
 * "Plan a big task" is the production-quality deep script from the design
 * handoff (`design_handoff_lesson_shell/lesson-data.js`) — the copy is final
 * design intent and must not be reworded casually.
 */
import type { LessonTemplate } from "../types.js";

export const COMPASS_TEMPLATES: LessonTemplate[] = [
  {
    id: "compass.plan-a-big-task.v1",
    tutorSlug: "compass",
    version: 1,
    skillCode: "EF.4",
    difficultyBand: "on_grade",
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
];
