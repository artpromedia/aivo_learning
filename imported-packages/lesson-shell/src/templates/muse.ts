/**
 * Muse (Art studio) lesson templates.
 *
 * "Shapes become animals" is authored to the Art-studio shell archetype in
 * `specs/02-TUTOR-SHELLS.md`: Muse never grades creative work — the engine
 * runs it unscored and reflection replaces scoring. The warm-up step is the
 * design-handoff muse warm-up (`lesson-data.js` shallowLesson) verbatim and
 * must not be reworded. `correct` flags and mastery deltas mark structural
 * choices only so the shell can celebrate — the copy never says "wrong".
 *
 * "A picture that feels like morning" (Phase 5) is the W2 §5.14 workbench
 * lesson: the design's canvas prompt on the EXISTING ink renderer (an `ink`
 * step → InkPanel/CanvasInk, unscored by construction, so "No grades in art
 * — only your ideas." ships as a true sentence), plus the inspiration card
 * as real authored teach content ("What color is the first sound you hear
 * at breakfast?"). Deliberately NOT shipped, never faked: the six-swatch
 * palette (InkPanel offers its two ink colors + eraser + undo; authoring
 * cannot add swatches, and dead swatches are worse than fewer colors),
 * "Start fresh" (InkPanel has undo, not clear-all), and "📸 Photograph my
 * real artwork" (no camera/upload capture path exists in the lesson shell —
 * a button that only toasts is a dead control).
 */
import { getSeedScene } from "@aivo/content-pack/scenes";
import type { SceneSpec } from "@aivo/content-pack/scene-spec";
import type { LessonTemplate } from "../types.js";

/** A vetted seed, or a loud failure at import time (nova-band pattern). */
function workbenchScene(sceneId: string): SceneSpec {
  const scene = getSeedScene(sceneId);
  if (!scene) throw new Error(`muse: seed scene "${sceneId}" is missing from the content pack`);
  return scene;
}

const MORNING_PICTURE = workbenchScene("muse-morning-picture");

export const MUSE_TEMPLATES: LessonTemplate[] = [
  {
    id: "muse.shapes-become-animals.v1",
    tutorSlug: "muse",
    version: 1,
    skillCode: "ART.K2.C1",
    graphSkillIds: ["ncas.arts.k2.create.imagine", "prek.creative-arts.explore-material"],
    difficultyBand: "on_grade",
    gradeBand: "K-2",
    lesson: {
      title: "Shapes become animals",
      objective: "Turn simple shapes into an animal drawing.",
      why: "There’s no wrong way to make art — and shapes make every drawing easy to start.",
      already: ["Drawing circles, squares and triangles", "Naming the shapes you see"],
      byEnd: "You’ll know the artist’s order and have your own shape-animal idea to draw.",
      skillCode: "ART.K2.C1 — Shapes become pictures",
      steps: [
        { id: "m1", stage: "ready", kind: "welcome", prompt: "", hints: [] },
        {
          id: "m2", stage: "ready", kind: "checkin",
          prompt: "The studio is open! How is your imagination feeling today?",
          simplePrompt: "How is your imagination today?",
          choices: [{ t: "Full of ideas", e: "💡" }, { t: "A little quiet", e: "🙂" }, { t: "Still waking up", e: "😌" }],
          hints: [],
          brainWhy: "Every answer is a good one. The studio is ready whenever you are.",
        },
        {
          id: "m3", stage: "ready", kind: "mcq",
          prompt: "Warm-up: a circle plus two triangles on top makes a…",
          simplePrompt: "Circle + two triangles on top. What does it make?",
          choices: [{ t: "Cat face", e: "🐱", correct: true }, { t: "Rocket", e: "🚀" }, { t: "Mistake", e: "❌" }],
          reduced: [0, 1],
          hints: ["Triangles on a circle… like little ears."],
          anotherWay: "Circle = head, triangles = ears. Meow! Shapes become animals.",
          feedbackRight: "Shapes become animals — you’re seeing like an artist!",
          masteryDelta: 10,
          brainWhy: "Warm-ups start from something you’ve seen before.",
        },
        {
          id: "m4", stage: "learn", kind: "teach",
          title: "Shapes hide inside every drawing",
          prompt: "Here’s the artist’s secret for today.",
          vocab: ["shape — a circle, square or triangle", "details — the small touches that make a drawing yours"],
          chunks: [
            "Look closely at any drawing — a cat, a truck, a dragon. Shapes are hiding inside every one.",
            "A circle can be a head. A triangle can be an ear, a wing, or a party hat.",
            "Artists start with the big shape, add small shapes, then add the details. That’s the whole secret!",
          ],
          visual: { type: "scene", emoji: "🎨", caption: "Big shapes first — the details come last" },
          readAloud:
            "Shapes hide inside every drawing. A circle can be a head. A triangle can be an ear or a wing. Artists start with the big shape, add small shapes, then add the details.",
          hints: [],
          brainWhy: "Seeing the secret first makes your own drawing feel easy.",
        },
        {
          id: "m5", stage: "guided", kind: "guided",
          prompt:
            "Let’s spot shapes together. I’ll go first: a snowman’s body is round — a big snowball on the bottom, smaller ones on top. Your turn: which shapes make a snowman?",
          simplePrompt: "Which shapes make a snowman?",
          visual: { type: "scene", emoji: "⛄", caption: "A snowman is hiding in the shapes" },
          choices: [{ t: "Three circles, stacked up", e: "⚪", correct: true }, { t: "Ten pointy triangles", e: "🔺" }, { t: "One long rectangle", e: "📏" }],
          reduced: [0, 1],
          hints: ["Look at a snowman’s body — is it round or pointy?", "Round bottom, round middle, round head. Which shape is round?"],
          anotherWay: "Roll three snowballs: big, medium, small. Stack them up — that’s three circles wearing a scarf!",
          feedbackRight: "You spotted it — a snowman is three circles all along!",
          masteryDelta: 8,
          brainWhy: "We spot shapes together before you build your own. That’s the plan every time.",
        },
        {
          id: "m6", stage: "practice", kind: "order",
          prompt: "Now the artist’s order. You’re drawing a cat. Tap the steps in the order an artist would do them.",
          simplePrompt: "Tap the drawing steps in order.",
          items: [{ t: "Add the small shapes", e: "🔺" }, { t: "Draw the big shape", e: "⭕" }, { t: "Add the details", e: "✨" }],
          answer: [1, 0, 2],
          hints: ["Which shape gives the whole drawing a place to live?", "Big shape first. Then the small shapes. Then…"],
          anotherWay: "Build it like a snowman: the big circle is the head, the little triangles are the ears, and the whiskers come last.",
          feedbackRight: "That’s the artist’s order — big shape, small shapes, details. Meow!",
          runLine: "⭕ → 🔺🔺 → ✨ = 🐱",
          masteryDelta: 12,
          brainWhy: "An order to follow makes a blank page feel friendly.",
        },
        {
          id: "m7", stage: "practice", kind: "speak",
          prompt: "Free-create time! If YOU could turn shapes into any animal, what would you make? Say or type your idea — every idea belongs in the studio.",
          simplePrompt: "What animal would you make from shapes?",
          micSeed: "I would draw a dog with circles",
          micLabel: "Tell me your idea",
          feedbackRight: "What an idea! That animal is yours — nobody else would have made it just like that.",
          masteryDelta: 10,
          hints: [],
          brainWhy: "Your own idea is the most important part of art. The shapes just help it out.",
        },
        {
          id: "m8", stage: "show", kind: "mcq",
          prompt: "Artist’s eye — just for fun, no pressure: you want to draw a bird. Which shape would you draw FIRST?",
          simplePrompt: "Drawing a bird — which shape comes first?",
          visual: { type: "scene", emoji: "🐦", caption: "A bird is waiting inside the shapes" },
          noHintPenalty: true,
          choices: [{ t: "A big circle for the body", e: "⭕", correct: true }, { t: "The tiny eye dots", e: "👀" }, { t: "Every feather, one by one", e: "🪶" }],
          reduced: [0, 1],
          hints: ["Remember the artist’s order — what comes first?"],
          anotherWay: "Details are the last stop. The big shape is the whole bird’s home — start there.",
          feedbackRight: "Artist’s eye confirmed — big shape first, every time!",
          masteryDelta: 12,
          isCheck: true,
          brainWhy: "You’ve been seeing like an artist all lesson — this is just a chance to notice it.",
        },
        {
          id: "m9", stage: "reflect", kind: "reflect",
          prompt: "Studio reflection: what part of making art felt best today?",
          choices: [
            { t: "Spotting the hidden shapes", e: "🔍" },
            { t: "Learning the artist’s order", e: "🪜" },
            { t: "Dreaming up my own animal", e: "💭" },
            { t: "All of it", e: "🎨" },
          ],
          reduced: [0, 2],
          hints: [],
        },
        {
          id: "m10", stage: "reflect", kind: "exit",
          prompt: "Your shape-animal idea is up on the studio wall. Want to draw it on real paper after this?",
          choices: [{ t: "Yes — I’ll draw it", e: "✏️", correct: true }, { t: "I’ll dream about it first", e: "💭", correct: true }],
          hints: ["Pick the one that sounds like you — both are artist answers."],
          anotherWay: "Some artists draw right away. Some let the idea grow overnight. Both are real artist moves.",
          feedbackRight: "Either way, that idea is yours forever. See you next time, artist!",
          masteryDelta: 6,
        },
      ],
      nextUp: "Follow-along drawing: your shape animal, step by step",
      homeworkTie: null,
    },
  },
  {
    id: "muse.morning-picture.v1",
    tutorSlug: "muse",
    version: 1,
    skillCode: "ART.K2.E1",
    graphSkillIds: ["ncas.arts.k2.create.draft"],
    difficultyBand: "on_grade",
    gradeBand: "K-2",
    lesson: {
      title: "A picture that feels like morning",
      objective: "Turn the feeling of 'morning' into a picture that is all yours.",
      why: "There’s no wrong way to make art — and feelings make the best paint.",
      already: ["Drawing with colors you like", "Noticing how mornings feel"],
      byEnd: "You’ll pull an inspiration card and paint a morning feeling only you could paint.",
      skillCode: "ART.K2.E1 — Feelings become pictures",
      steps: [
        { id: "mo1", stage: "ready", kind: "welcome", prompt: "", hints: [] },
        {
          id: "mo2", stage: "ready", kind: "checkin",
          prompt: "The studio is open! How does 'morning' feel to you today?",
          simplePrompt: "How does morning feel today?",
          choices: [{ t: "Bright and loud", e: "🌞" }, { t: "Slow and cozy", e: "🛌" }, { t: "I’m not sure yet", e: "😌" }],
          hints: [],
          brainWhy: "Every answer is a good one. Your morning is the only one that matters here.",
        },
        {
          id: "mo3", stage: "ready", kind: "mcq",
          prompt: "Warm-up: Muse once painted 'morning' as a yellow line over blue — sunrise over blankets. What was that picture about?",
          simplePrompt: "A yellow line over blue — what is it about?",
          choices: [{ t: "A feeling — how waking up feels", e: "🌅", correct: true }, { t: "Only things you can touch", e: "🪨" }, { t: "A mistake", e: "❌" }],
          reduced: [0, 1],
          hints: ["There’s no yellow line in a real bedroom — so what is the picture holding?"],
          anotherWay: "Pictures can hold things OR feelings. Sunrise-over-blankets is the FEELING of waking up.",
          feedbackRight: "Yes — pictures can hold feelings. Yours will be different — good.",
          masteryDelta: 10,
          brainWhy: "Warm-ups start from something you’ve seen before.",
        },
        {
          id: "mo4", stage: "learn", kind: "teach",
          title: "Your inspiration card",
          prompt: "Artists warm up with an inspiration card. Here comes yours.",
          vocab: ["inspiration — the little spark that starts a picture"],
          chunks: [
            "An inspiration card is a question with no wrong answer — just a spark to get your hand moving.",
            "Here’s yours: What color is the first sound you hear at breakfast? 💡",
            "Hold your answer in your head — any idea is the right idea. No grades in art — only your ideas. 🎨",
          ],
          visual: { type: "scene", emoji: "💡", caption: "What color is the first sound you hear at breakfast?" },
          readAloud:
            "An inspiration card is a question with no wrong answer. Here is yours: what color is the first sound you hear at breakfast? Any idea is the right idea. No grades in art — only your ideas.",
          hints: [],
          brainWhy: "A little question makes a blank canvas feel friendly.",
        },
        {
          id: "mo5", stage: "guided", kind: "guided",
          prompt:
            "Let’s plan together. Muse’s tip says: start with just two colors that feel like waking up — and your studio canvas has two inks ready to go. Why is starting small a good artist move?",
          simplePrompt: "Why is starting small a good artist move?",
          choices: [
            { t: "A small start gets your hand moving", e: "🎨", correct: true },
            { t: "Because big ideas are against the rules", e: "🚫" },
            { t: "Because your picture must match Muse’s", e: "🖼️" },
          ],
          reduced: [0, 1],
          hints: ["Pick just two colors that feel like waking up.", "There are no rules to break — starting small just makes the blank page feel friendly."],
          anotherWay: "Muse's example: a yellow line over blue — sunrise over blankets. Yours will be different — good.",
          feedbackRight: "Right — a small start, your choices. That’s how every picture begins.",
          masteryDelta: 8,
          brainWhy: "We plan one together before your hands take over. That’s the studio way.",
        },
        {
          id: "mo6", stage: "practice", kind: "ink",
          prompt: "Make a picture that feels like 'morning'.",
          simplePrompt: "Paint your morning.",
          scene: MORNING_PICTURE,
          hints: [],
          feedbackRight: "You made choices only you could make. That's what artists do.",
          brainWhy: "This canvas is yours — nothing here is marked, ever.",
        },
        {
          id: "mo7", stage: "show", kind: "mcq",
          prompt: "Artist’s eye — just for fun, no pressure: your morning picture is done when…",
          simplePrompt: "When is your picture done?",
          noHintPenalty: true,
          choices: [
            { t: "When it feels like morning to YOU", e: "🌅", correct: true },
            { t: "When it looks exactly like Muse’s example", e: "🖼️" },
            { t: "When somebody gives it a grade", e: "📋" },
          ],
          reduced: [0, 1],
          hints: ["There's no wrong picture — what does morning FEEL like to you?"],
          anotherWay: "No grades in art — only your ideas. The artist is the one who decides when it’s done.",
          feedbackRight: "Yes — you decide. No grades in art — only your ideas. 🎨",
          masteryDelta: 12,
          isCheck: true,
          brainWhy: "You’ve been the artist all lesson — this is just a chance to notice it.",
        },
        {
          id: "mo8", stage: "reflect", kind: "reflect",
          prompt: "Studio reflection: what felt best today?",
          choices: [
            { t: "The inspiration card", e: "💡" },
            { t: "Choosing my colors", e: "🎨" },
            { t: "Painting my morning", e: "✏️" },
            { t: "All of it", e: "🌞" },
          ],
          reduced: [0, 2],
          hints: [],
        },
        {
          id: "mo9", stage: "reflect", kind: "exit",
          prompt: "Your morning picture lives in the studio now. Want to keep making morning art on real paper too?",
          choices: [{ t: "Yes — real paper next", e: "✏️", correct: true }, { t: "I’ll let the idea grow first", e: "💭", correct: true }],
          hints: ["Both are artist answers — pick the one that sounds like you."],
          anotherWay: "Some artists paint again right away. Some let the feeling grow overnight. Both are real artist moves.",
          feedbackRight: "Either way, the morning you made is yours forever. See you next time, artist!",
          masteryDelta: 6,
        },
      ],
      nextUp: "A picture that feels like 'rainy day'",
      homeworkTie: null,
    },
  },
];
