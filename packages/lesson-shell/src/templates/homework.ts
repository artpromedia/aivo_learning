/**
 * Homework help (Homework desk) lesson templates.
 *
 * "Tonight's homework" is the guided-support script from the design handoff
 * (`design_handoff_lesson_shell/lesson-data.js`) — the copy is final design
 * intent and must not be reworded casually.
 *
 * v2 carries the refreshed Understand → Connect → Solve → Prove → Plan copy
 * from the Adaptive Lesson Shell design package (`all-tutors-data.js`,
 * `homework.steps`); v1 stays registered as the rollback target. The Solve
 * check rides `isCheck` (1.5× base credit) instead of an authored delta, and
 * the exit ticket has no wrong answers.
 */
import type { LessonTemplate } from "../types.js";

export const HOMEWORK_TEMPLATES: LessonTemplate[] = [
  {
    id: "homework.guided-support.v2",
    tutorSlug: "homework",
    version: 2,
    skillCode: "HW.guided-support",
    // BX01: the homework frame teaches no graph skill — session mastery still
    // folds for the tutor, but no graph-skill evidence or level signal is emitted.
    graphSkillIds: [],
    evidenceRole: "practice_only",
    difficultyBand: "on_grade",
    gradeBand: "K-12",
    lesson: {
      title: "Tonight’s homework",
      objective: "Understand the question, solve it yourself, and prove it.",
      why: "I won’t do it for you. I’ll make sure you CAN do it.",
      already: ["Fraction bars from Nova’s lessons"],
      byEnd: "By the end you’ll solve question 1 yourself — and have a plan for the rest.",
      skillCode: "Guided homework support",
      steps: [
        {
          id: "hw1", stage: "ready", kind: "intake",
          prompt: "Show me tonight’s homework. Snap a photo, upload it, or tell me about it.",
          subjects: [{ t: "Math", e: "🔢" }, { t: "Reading", e: "📚" }, { t: "Science", e: "🔬" }, { t: "Other", e: "✨" }],
          hints: [],
          brainWhy: "I match your homework to your class curriculum so we practice it the same way.",
        },
        {
          id: "hw2", stage: "learn", kind: "teach",
          prompt: "Before we solve question 1 (\"Circle the bigger fraction: 1/2 or 1/4\"), let’s unpack what the problem is asking you to do: \"circle the bigger\" means compare piece sizes — never add the numbers.",
          simplePrompt: "First, look at what the problem is asking: \"bigger\" means compare.",
          hints: ["Read the first word of the question again: CIRCLE the bigger one.", "It wants a comparison — bigger or smaller."],
          anotherWay: "Underline the doing-word in the question. “Circle the bigger…” — so your job is to compare.",
        },
        {
          id: "hw3", stage: "guided", kind: "guided",
          prompt: "Let’s connect what you learned with Nova: I’ll picture a bar cut into 2 pieces — you finish the rule for a bar cut into 4 pieces.",
          choices: [{ t: "A bigger bottom number means SMALLER pieces", correct: true }, { t: "A bigger bottom number means bigger pieces" }],
          hints: ["Picture a fraction bar cut into 2 pieces, and one cut into 4. Which pieces are bigger?"],
          anotherWay: "Fraction bars: halves are big pieces. Fourths are small pieces.",
          feedbackRight: "Yes — your Nova learning just showed up for homework duty.",
          guidedWorkedExample: {
            pattern: "i_start_you_finish",
            tutorTurnPrompt: "I’ll start: cutting one whole bar into 2 pieces makes halves (2 big pieces).",
            learnerTurnPrompt: "Now you finish: when we cut the same bar into 4 pieces, what happens to each piece?",
            blanks: [{ id: "hw3-rule", hint: "More cuts on the same bar make each piece smaller.", expectedAnswer: "smaller" }],
          },
        },
        {
          id: "hw4", stage: "practice", kind: "mcq",
          prompt: "Your turn — solve it. Which is bigger: 1/2 or 1/4?",
          choices: [{ t: "1/2", correct: true }, { t: "1/4" }],
          hints: ["Halves are bigger pieces than fourths."],
          anotherWay: "Fold a paper in half. Fold another in fourths. Which piece is bigger?",
          feedbackRight: "Solved — by you, not me. That’s the deal!",
          isCheck: true,
        },
        {
          id: "hw5", stage: "show", kind: "mcq",
          prompt: "Check your work — how can you PROVE it on your worksheet?",
          choices: [{ t: "Draw two bars, shade 1/2 and 1/4, compare", correct: true }, { t: "Circle one and hope" }, { t: "Ask me for the answer" }],
          reduced: [0, 1],
          hints: ["Proof is something your teacher can SEE."],
          anotherWay: "Draw it: a bar cut in 2 with one shaded, a bar cut in 4 with one shaded. The shading shows it.",
          feedbackRight: "That’s proof a teacher can see. Strong work.",
        },
        {
          id: "hw6", stage: "reflect", kind: "exit",
          prompt: "Question 1 is done — by you. What should you submit, and what’s the plan for 2 and 3?",
          choices: [{ t: "Yes — I’ve got this", e: "💪" }, { t: "One more together first", e: "🤝" }],
          hints: [],
          feedbackRight: "Go get it. I’m right here if a question fights back. 🎒",
        },
      ],
      nextUp: "Questions 4–6 solo · I’ll tell Nova what we practiced",
      homeworkTie: "Fractions worksheet · due tomorrow",
    },
  },
  {
    id: "homework.guided-support.v1",
    tutorSlug: "homework",
    version: 1,
    skillCode: "HW.guided-support",
    // BX01: the homework frame teaches no graph skill — session mastery still
    // folds for the tutor, but no graph-skill evidence or level signal is emitted.
    graphSkillIds: [],
    evidenceRole: "practice_only",
    difficultyBand: "on_grade",
    gradeBand: "K-12",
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
          id: "w2", stage: "learn", kind: "teach",
          prompt: "Look at question 3: \"Circle the bigger fraction: 1/3 or 1/4.\" First we spot the job: \"circle the bigger\" asks us to compare piece sizes, not add the fractions.",
          simplePrompt: "Spot the action word first: \"bigger\" means compare.",
          hints: ["\"Circle the bigger\" — that’s a comparing job, not an adding job."],
          anotherWay: "Underline the action word: \"circle the BIGGER\". You’re comparing.",
        },
        {
          id: "w3", stage: "guided", kind: "guided",
          prompt: "I’ll start with Nova’s fraction bar cut into 3 pieces — you finish the rule for cutting the same bar into more pieces.",
          choices: [{ t: "More pieces = smaller pieces", correct: true }, { t: "Bigger bottom number = bigger fraction" }, { t: "Fractions can’t be compared" }],
          reduced: [0, 1],
          hints: ["Think about the fraction bars — cutting into more pieces makes each piece…"],
          anotherWay: "Cut a candy bar into 4 vs. 3. Which pieces are smaller? The 4-cut ones.",
          feedbackRight: "Yes! You already own the tool this problem needs.",
          masteryDelta: 10,
          guidedWorkedExample: {
            pattern: "i_start_you_finish",
            tutorTurnPrompt: "I’ll start: 1/3 cuts the bar into 3 pieces.",
            learnerTurnPrompt: "Now you finish: when we cut the same bar into 4 pieces instead of 3, what happens to each piece?",
            blanks: [{ id: "w3-rule", hint: "More cuts means smaller pieces.", expectedAnswer: "smaller" }],
          },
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
