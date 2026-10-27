/**
 * Harmony (Calm corner) lesson templates.
 *
 * "Big feelings, small steps" is the production-quality deep script from the
 * design handoff (`design_handoff_lesson_shell/lesson-data.js`) — the copy is
 * final design intent and must not be reworded casually.
 *
 * "How are you feeling?" is the redesign's SEL workbench (W2 §5.7): the
 * four-feeling radiogroup (😀 Happy · 😟 Worried · 😡 Frustrated · 😴 Tired;
 * Non-Verbal trims to the first three) as an unscored `checkin`, followed by
 * teach/guided steps carrying the design's per-feeling response copy
 * verbatim. The design's three response buttons map to REAL things only:
 *
 *  - "🌬️ Breathe with me" → the shell's actual breathing surface: the
 *    "Take a break" support item opens the timer-free breathing overlay in
 *    every lesson. The teach copy points at that, and nothing else.
 *  - "🎭 Try a scenario" → the design's scenario ("Two friends want
 *    different games.") is authored as a real guided step, not a toast.
 *  - "🔒 Private reflection" → NOT shipped. No private, unlogged reflection
 *    surface exists: step responses persist in the session record and the
 *    reflect-stage chip text surfaces to the learner's grown-ups as the
 *    session's "how it felt" line. The design footer "Private reflection
 *    stays yours. It is never scored or shared." is therefore replaced by
 *    what IS true — feelings are never marked or scored (score.ts accepts
 *    every checkin/reflect answer; Harmony's gentle mode never fails a
 *    speak step) — and no step claims "never shared".
 */
import type { LessonTemplate } from "../types.js";

export const HARMONY_TEMPLATES: LessonTemplate[] = [
  {
    id: "harmony.big-feelings-small-steps.v1",
    tutorSlug: "harmony",
    version: 1,
    skillCode: "SEL.2",
    graphSkillIds: ["casel.k2.self_management.calm"],
    difficultyBand: "on_grade",
    gradeBand: "K-2",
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
  {
    id: "harmony.how-are-you-feeling.v1",
    tutorSlug: "harmony",
    version: 1,
    skillCode: "SEL.3",
    graphSkillIds: ["casel.sa.feelings.3"],
    difficultyBand: "on_grade",
    gradeBand: "3-5",
    lesson: {
      title: "How are you feeling?",
      objective: "Name your feeling, hear what it’s telling you, and pick a next step that fits.",
      why: "Feelings give us information. When you can read the message, you can choose what helps.",
      already: ["Naming happy, sad, mad", "Feelings can change during a day"],
      byEnd: "You’ll check in with a feeling, try a two-friends scenario, and pick a next step that fits.",
      skillCode: "SEL.3 — Feelings check-ins & perspective taking",
      steps: [
        { id: "hf1", stage: "ready", kind: "welcome", prompt: "", hints: [] },
        {
          // The workbench radiogroup (W2 §5.7): four feelings, verbatim, as
          // an unscored checkin — no Check CTA exists for checkins and no
          // pick can be marked wrong (score.ts: checkin → "accepted").
          // Non-Verbal trims to the first three, per the design.
          id: "hf2", stage: "ready", kind: "checkin",
          prompt: "How are you feeling right now?",
          simplePrompt: "Pick the feeling closest to yours.",
          choices: [
            { t: "Happy", e: "😀" },
            { t: "Worried", e: "😟" },
            { t: "Frustrated", e: "😡" },
            { t: "Tired", e: "😴" },
          ],
          reduced: [0, 1, 2],
          hints: [],
          // Design ok-feedback (W2 §4.6 FBOK harmony), verbatim.
          feedbackRight: "Thanks for sharing your feeling. Naming it is the strong first step.",
          // TRUTH: says only what is true — never marked or scored. It does
          // NOT claim "never shared": check-in words appear in the session
          // story your grown-ups can see.
          brainWhy: "There are no wrong answers here. Your pick is never marked or scored — it helps me choose what fits next.",
        },
        {
          id: "hf3", stage: "learn", kind: "teach",
          title: "Feelings give us information",
          prompt: "Whatever you picked, it brought a message with it.",
          vocab: ["scenario — a small what-if story we can practice inside"],
          chunks: [
            // Design line (W2 §5.7), verbatim.
            "Every feeling is okay. Feelings give us information. 💜",
            // The four per-feeling response messages (W2 §5.7), verbatim.
            "Happy is wonderful — let's carry it into a scenario.",
            "Worried makes sense sometimes. Want to breathe together first?",
            "Frustration means you care. Let's cool the engine, then look at what happened.",
            "Tired is real. A slow activity might fit better right now.",
          ],
          visual: { type: "scene", emoji: "💜", caption: "Four feelings — each one brings its own next step" },
          readAloud:
            "Every feeling is okay. Feelings give us information. Happy can carry into a scenario. Worried might want to breathe together first. Frustration means you care. And tired is real — a slower activity might fit better.",
          hints: [],
          brainWhy: "Today’s goal is feeling steady — not speed, not points.",
        },
        {
          // "Breathe with me" made real: this copy points at the shell's
          // actual breathing surface (the "Take a break" support item opens
          // the timer-free breathing overlay), not at a button that isn't there.
          id: "hf4", stage: "guided", kind: "teach",
          title: "Breathe with me",
          prompt: "Let’s try the Worried plan right now — together.",
          chunks: [
            "Breathe in slowly, like smelling warm bread… and out slowly, like cooling it down. Twice more, your pace.",
            "Any time a feeling gets big in a lesson, tap “Take a break” in the support menu — the breathing cloud opens, the lesson waits, and there’s no timer and no penalty.",
          ],
          visual: { type: "scene", emoji: "🌬️", caption: "In… and out. The cloud breathes with you." },
          readAloud:
            "Breathe in slowly, like smelling warm bread, and out slowly, like cooling it down. Any time a feeling gets big, tap Take a break — the breathing cloud opens and the lesson waits.",
          hints: [],
          brainWhy: "Practicing calm while you ARE calm makes the tool easier to reach later.",
        },
        {
          // "Try a scenario" made real: the design's scenario line (W2 §5.7
          // toast copy), authored as an actual guided step.
          id: "hf5", stage: "guided", kind: "guided",
          prompt: "Try a scenario with me: “Two friends want different games.” What could help both friends feel okay?",
          simplePrompt: "Two friends want different games. What could help?",
          visual: { type: "scene", emoji: "🎭", caption: "Two friends, two games, one afternoon" },
          choices: [
            { t: "Take turns — one game now, the other one next", e: "🔁", correct: true },
            { t: "Grab the game and play alone", e: "😤" },
            { t: "Give up on playing anything", e: "🚫" },
          ],
          reduced: [0, 1],
          hints: ["How would EACH friend feel with each plan?", "Is there a plan where both friends get a turn?"],
          anotherWay: "Flip the scenario: if your friend always picked first, what would feel fair to you?",
          feedbackRight: "You explored both perspectives — taking turns lets both friends feel okay.",
          masteryDelta: 10,
          brainWhy: "Scenarios are practice rounds — the feelings are real, the stakes are tiny.",
        },
        {
          id: "hf6", stage: "practice", kind: "mcq",
          prompt: "Your friend says: “I’m so tired today.” Which idea fits what that feeling is telling them?",
          simplePrompt: "Your friend is tired. What fits?",
          choices: [
            { t: "A slow activity might fit better right now", e: "🐢", correct: true },
            { t: "The loudest, fastest game ever", e: "📣" },
            { t: "Ignore it and rush", e: "🏃" },
          ],
          reduced: [0, 1],
          hints: ["Tired is information. What is it asking for?"],
          anotherWay: "Feelings are messengers: tired asks for slow, worried asks for breath, frustrated asks for a cool-down.",
          feedbackRight: "You listened to what the feeling was saying — that’s using its information.",
          masteryDelta: 12,
          brainWhy: "Reading a friend’s feeling uses the same skill as reading your own.",
        },
        {
          // Gentle scoring: Harmony speak steps are always accepted — this
          // check can never land as wrong (score.ts gentle path).
          id: "hf7", stage: "show", kind: "speak",
          prompt: "Your turn: say or type your check-in — name your feeling and one next step that fits it.",
          simplePrompt: "Say it: “I feel…, so I want to…”",
          micSeed: "I feel worried, so I want to breathe slowly first.",
          micLabel: "Name it, then pick a next step",
          hints: ["Start with “I feel …”, then add “so I want to …”."],
          feedbackRight: "Feeling named, next step picked — that’s the whole skill, and it’s yours.",
          masteryDelta: 12,
          noHintPenalty: true,
          isCheck: true,
          brainWhy: "Saying it in your own words is how the tool becomes yours.",
        },
        {
          id: "hf8", stage: "reflect", kind: "reflect",
          prompt: "Quick check-out: how is the feeling now?",
          choices: [
            { t: "Lighter", e: "😌" },
            { t: "About the same", e: "🙂" },
            { t: "Still big — and that’s okay", e: "🌊" },
          ],
          reduced: [0, 1],
          hints: [],
          brainWhy: "No marks here either — feelings aren’t scored. Noticing them is the skill.",
        },
        {
          // Unscored exit (no correct choice): score.ts treats a choiceless-
          // correct exit as a check-in, so every pick is accepted.
          id: "hf9", stage: "reflect", kind: "exit",
          prompt: "Which tool goes home in your pocket?",
          simplePrompt: "Pick your favorite tool from today.",
          choices: [
            { t: "Naming my feeling", e: "🗣️" },
            { t: "Breathing with the cloud", e: "🌬️" },
            { t: "Taking turns in a scenario", e: "🎭" },
          ],
          reduced: [0, 1],
          hints: [],
          feedbackRight: "It’s yours now. Big feelings are okay here — every single time.",
        },
      ],
      nextUp: "Using your tools when feelings get big",
      homeworkTie: null,
    },
  },
];
