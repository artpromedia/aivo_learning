/**
 * Harmony (Calm corner) lesson templates.
 *
 * "Big feelings, small steps" is the production-quality deep script from the
 * design handoff (`design_handoff_lesson_shell/lesson-data.js`) — the copy is
 * final design intent and must not be reworded casually.
 */
import type { LessonTemplate } from "../types.js";

export const HARMONY_TEMPLATES: LessonTemplate[] = [
  {
    id: "harmony.big-feelings-small-steps.v1",
    tutorSlug: "harmony",
    version: 1,
    skillCode: "SEL.2",
    difficultyBand: "on_grade",
    lesson: {
      title: "Big feelings, small steps",
      objective: "Name a feeling and pick a tool that helps.",
      why: "Naming a feeling makes it about 30% less bossy. Really!",
      already: ["Naming happy, sad, mad"],
      byEnd: "You’ll have one calm-down tool that’s truly yours.",
      skillCode: "SEL.2 — Self-awareness & regulation",
      steps: [
        { id: "h1", stage: "ready", kind: "welcome", prompt: "", hints: [] },
        {
          id: "h2", stage: "ready", kind: "checkin",
          prompt: "Check-in first: how are you feeling right now? Every answer is a good answer.",
          choices: [
            { t: "Happy", e: "😊" },
            { t: "Wiggly", e: "🤸" },
            { t: "Worried", e: "😟" },
            { t: "Mad", e: "😠" },
            { t: "Tired", e: "😴" },
            { t: "Not sure", e: "🤍" },
          ],
          reduced: [0, 2, 5],
          hints: [],
          brainWhy: "There are no wrong feelings. This just helps me be a better friend today.",
        },
        {
          id: "h3", stage: "learn", kind: "teach",
          title: "Name it to tame it",
          prompt: "Feelings are like waves — they rise, and they always come back down.",
          chunks: [
            "Every feeling is okay. Even the big stormy ones.",
            "When you NAME a feeling — \"I’m frustrated\" — your brain calms down a little. Scientists proved it!",
            "Then you can pick a tool: breathe, squeeze your hands, ask for help, or take a break.",
          ],
          visual: { type: "scene", emoji: "🌊", caption: "Feelings rise… and come back down" },
          readAloud:
            "Every feeling is okay. When you name a feeling, your brain calms down a little. Then you can pick a tool that helps.",
          hints: [],
          brainWhy: "Today’s goal is feeling steady — not speed, not points.",
        },
        {
          id: "h4", stage: "guided", kind: "mcq",
          prompt:
            "Story time: Jo’s tower fell over — third time! Jo’s face is hot and fists are tight. What is Jo probably feeling?",
          simplePrompt: "Jo’s tower fell. Hot face, tight fists. What is Jo feeling?",
          visual: { type: "scene", emoji: "🧱", caption: "Jo’s tower fell… again" },
          choices: [{ t: "Frustrated", e: "😤", correct: true }, { t: "Sleepy", e: "😴" }, { t: "Excited", e: "🤩" }],
          reduced: [0, 1],
          hints: ["Hot face + tight fists usually means a big, stormy feeling."],
          anotherWay: "Frustrated = when you try hard and it keeps not working. Sound like Jo?",
          feedbackRight: "Yes — frustrated. And now that it has a name, Jo can pick a tool.",
          masteryDelta: 12,
        },
        {
          id: "h5", stage: "practice", kind: "mcq",
          prompt: "Which tool could help Jo’s body calm down first?",
          choices: [
            { t: "Slow belly breaths", e: "🫁", correct: true },
            { t: "Kick the blocks", e: "🦵" },
            { t: "Give up forever", e: "🚫" },
          ],
          reduced: [0, 1],
          hints: ["Which one helps a body feel slower and softer?"],
          anotherWay: "Breathing slow tells your whole body: we’re safe, we can try again.",
          feedbackRight: "Slow breaths first — then hands and brain can try again.",
          masteryDelta: 12,
        },
        {
          id: "h6", stage: "show", kind: "speak",
          prompt: "Your turn: say or type your own calm-down plan. \"When I feel ___, I will ___.\"",
          micSeed: "When I feel mad, I will take three belly breaths.",
          feedbackRight: "That’s YOUR plan now. I’ll remember it with you. 💜",
          masteryDelta: 12,
          isCheck: true,
          hints: [],
        },
        {
          id: "h7", stage: "reflect", kind: "exit",
          prompt: "Last check-in: how are you feeling now?",
          choices: [{ t: "Calmer", e: "😌" }, { t: "The same", e: "🙂" }, { t: "Still big feelings", e: "🌊" }],
          hints: [],
          feedbackRight: "Thank you for sharing your feelings with me today.",
        },
      ],
      nextUp: "Using your plan when feelings get big",
      homeworkTie: null,
    },
  },
];
