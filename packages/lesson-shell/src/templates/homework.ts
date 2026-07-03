/**
 * Homework help (Homework desk) lesson templates.
 *
 * "Tonight's homework" is the guided-support script from the design handoff
 * (`design_handoff_lesson_shell/lesson-data.js`) — the copy is final design
 * intent and must not be reworded casually.
 */
import type { LessonTemplate } from "../types.js";

export const HOMEWORK_TEMPLATES: LessonTemplate[] = [
  {
    id: "homework.guided-support.v1",
    tutorSlug: "homework",
    version: 1,
    skillCode: "HW.guided-support",
    difficultyBand: "on_grade",
    lesson: {
      title: "Tonight’s homework",
      objective: "Understand it, try it, check it — together.",
      why: "I won’t do it for you. I’ll make sure you CAN do it.",
      already: [],
      byEnd: "One problem fully solved by YOU, and a plan for the rest.",
      skillCode: "Guided homework support",
      steps: [
        {
          // Live assignment detection (the prototype's hardcoded `detected` line) is supplied by the runtime, not the script.
          id: "w1", stage: "ready", kind: "intake",
          prompt: "Show me tonight’s homework. Snap a photo, upload it, or tell me about it.",
          subjects: [{ t: "Math", e: "🔢" }, { t: "Reading", e: "📚" }, { t: "Science", e: "🔬" }, { t: "Other", e: "✨" }],
          hints: [],
          brainWhy: "I match your homework to your class curriculum so we practice it the same way.",
        },
        {
          id: "w2", stage: "learn", kind: "mcq",
          prompt: "Question 3 says: \"Circle the bigger fraction: 1/3 or 1/4.\" First — what is this problem ASKING you to do?",
          simplePrompt: "What is question 3 asking?",
          choices: [{ t: "Compare two fractions and pick the bigger one", correct: true }, { t: "Add the fractions" }, { t: "Draw a pizza" }],
          reduced: [0, 1],
          hints: ["\"Circle the bigger\" — that’s a comparing job, not an adding job."],
          anotherWay: "Underline the action word: \"circle the BIGGER\". You’re comparing.",
          feedbackRight: "Right — understanding the ask is half the battle.",
          masteryDelta: 8,
        },
        {
          id: "w3", stage: "guided", kind: "mcq",
          prompt: "What do you already know that can help? (You learned this with Nova!)",
          choices: [{ t: "More pieces = smaller pieces", correct: true }, { t: "Bigger bottom number = bigger fraction" }, { t: "Fractions can’t be compared" }],
          reduced: [0, 1],
          hints: ["Think about the fraction bars — cutting into more pieces makes each piece…"],
          anotherWay: "Cut a candy bar into 4 vs. 3. Which pieces are smaller? The 4-cut ones.",
          feedbackRight: "Yes! You already own the tool this problem needs.",
          masteryDelta: 10,
        },
        {
          id: "w4", stage: "practice", kind: "mcq",
          prompt: "Your turn — solve it. 1/3 or 1/4: which is bigger?",
          choices: [{ t: "1/3", correct: true }, { t: "1/4" }],
          hints: ["Thirds are bigger pieces than fourths."],
          anotherWay: "Same candy bar: 3 big pieces or 4 small pieces. One piece of which is more?",
          feedbackRight: "Solved — by you, not me. That’s the deal! ✅",
          masteryDelta: 14,
          isCheck: true,
        },
        {
          id: "w5", stage: "show", kind: "mcq",
          prompt: "Check your work: how can you PROVE 1/3 > 1/4 on your worksheet?",
          choices: [{ t: "Draw two same-size bars and shade them", correct: true }, { t: "Write \"because I said so\"" }, { t: "Skip the proof" }],
          reduced: [0, 1],
          hints: ["Teachers love a picture proof."],
          anotherWay: "A quick sketch of two bars shows your thinking — that’s your proof.",
          feedbackRight: "Draw the bars on your paper — that’s your proof and your credit.",
          masteryDelta: 8,
        },
        {
          id: "w6", stage: "reflect", kind: "exit",
          prompt: "What should you submit? Your answer circled, your bar drawing, and… questions 4–6 done the same way. Ready to finish the rest yourself?",
          choices: [{ t: "Yes — I’ve got this", e: "💪", correct: true }, { t: "One more together first", e: "🤝" }],
          hints: [],
          feedbackRight: "Go get it. I’m right here if a question fights back. 🎒",
        },
      ],
      nextUp: "Questions 4–6 solo · I’ll tell Nova what we practiced",
      homeworkTie: "Linked to: Fractions worksheet 12 (due tomorrow)",
    },
  },
];
