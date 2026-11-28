/**
 * Spark (Discovery lab) lesson templates.
 *
 * "What plants need" follows Spark's predict → observe → explain arc from the
 * design handoff (`specs/02-TUTOR-SHELLS.md`); the ready-stage warm-up is the
 * spark shallow-lesson copy (`lesson-data.js`) verbatim. Predictions are
 * logged, never marked wrong — evidence does the correcting.
 *
 * "Sink or float? The apple test" is the redesign's science workbench
 * (W2 §5.3): the tank experiment (jar; rock · apple · ice) run as the
 * design's three tabs — Predict → Observe → Explain — as three sequential
 * steps sharing the tank scene visual. Choice copy is the design's verbatim
 * (trailing glyphs included). Two truth decisions, made deliberately:
 *
 *  - "Any prediction counts as correct" → the predict step is a `checkin`,
 *    the schema's accepted-never-scored mechanism (score.ts routes every
 *    checkin to "accepted", no correctness verdict either way). An mcq would
 *    have to mark two predictions wrong, which the design forbids.
 *  - The design's notebook strip writes first-person notes ("My notebook:
 *    'I think it floats…'"). Those are prototype fiction — this template
 *    NEVER presents them as the learner's own notes. They are carried
 *    verbatim but reframed as example notes Spark models ("A scientist's
 *    notebook might say: …") in the predict/observe/explain feedback.
 */
import { getSeedScene } from "@aivo/content-pack/scenes";
import type { SceneSpec } from "@aivo/content-pack/scene-spec";
import type { LessonTemplate } from "../types.js";

/** Vetted hands-on sort for the tank lab — loud failure if the seed vanishes. */
function sparkScene(sceneId: string): SceneSpec {
  const scene = getSeedScene(sceneId);
  if (!scene) throw new Error(`spark: seed scene "${sceneId}" is missing from the content pack`);
  return scene;
}

const SINK_OR_FLOAT_SCENE = sparkScene("spark-sink-or-float");

export const SPARK_TEMPLATES: LessonTemplate[] = [
  {
    id: "spark.what-plants-need.v1",
    tutorSlug: "spark",
    version: 1,
    skillCode: "SCI.3.LS1",
    graphSkillIds: ["ngss.3-LS1-1"],
    difficultyBand: "on_grade",
    gradeBand: "3",
    lesson: {
      title: "What plants need",
      objective: "Name the four things plants need to live and grow.",
      why: "When you know what plants need, you can grow your own — beans, sunflowers, even a pizza garden.",
      already: ["Plants are living things", "Seeds grow into plants"],
      byEnd: "You’ll name what every plant needs and explain why a plant in the dark goes droopy.",
      skillCode: "SCI.3.LS1 — What plants need to live and grow",
      steps: [
        { id: "sp1", stage: "ready", kind: "welcome", prompt: "", hints: [] },
        {
          id: "sp2", stage: "ready", kind: "checkin",
          prompt: "Quick check-in before we experiment: how curious are you feeling today?",
          simplePrompt: "How curious are you today?",
          choices: [{ t: "Super curious", e: "🤩" }, { t: "A little curious", e: "🙂" }, { t: "Still waking up", e: "😴" }],
          hints: [],
          brainWhy: "Your answer helps me pick how much to show you and how much to ask you.",
        },
        {
          id: "sp3", stage: "ready", kind: "mcq",
          prompt: "Warm-up: Predict: a plant in a dark closet for a week will…",
          simplePrompt: "Predict: what happens to a plant kept in the dark?",
          choices: [
            { t: "Droop — plants need light", e: "🥀", correct: true },
            { t: "Grow twice as tall", e: "🌱" },
            { t: "Turn blue", e: "🫐" },
          ],
          reduced: [0, 1],
          hints: ["What do plants soak up from the sun?"],
          anotherWay: "No sunlight = no plant food. The plant gets weak and droopy.",
          feedbackRight: "Prediction logged, scientist! Light is plant food.",
          masteryDelta: 10,
          brainWhy: "Warm-ups start from something you’ve seen before.",
        },
        {
          id: "sp4", stage: "learn", kind: "teach",
          title: "The plant need list",
          prompt: "You made your prediction. Now let’s find out why.",
          vocab: ["sunlight — light from the sun", "soil — the dirt where roots live"],
          chunks: [
            "Plants are alive, like you. Every living thing needs certain things to stay alive.",
            "Plants don’t eat lunch — they make their own food using sunlight, water and air.",
            "So every plant needs four things: light, water, air and soil for its roots. Take one away, and the plant gets weak — like the droopy closet plant!",
          ],
          visual: { type: "scene", emoji: "🌱", caption: "Light + water + air + soil = one happy plant" },
          readAloud:
            "Plants are alive, like you. They make their own food using sunlight, water and air. Every plant needs light, water, air and soil. Take one away, and the plant gets weak.",
          hints: [],
          brainWhy: "You predicted first — now we find out why. That’s how real scientists work.",
        },
        {
          id: "sp5", stage: "guided", kind: "guided",
          prompt:
            "Let’s observe together. Two bean plants sat in the same sunny window. I watered Plant A every day. Plant B got no water at all. After one week, Plant B is droopy with dry, crunchy leaves. Your turn: what was Plant B missing?",
          simplePrompt: "Plant B got no water and went droopy. What did it need?",
          visual: { type: "scene", emoji: "🪴", caption: "Two plants, one sunny window — only one got water" },
          choices: [{ t: "Water", e: "💧", correct: true }, { t: "A song", e: "🎵" }, { t: "A bigger window", e: "🪟" }],
          reduced: [0, 1],
          hints: ["Both plants got the same light. What did only Plant A get?", "Dry, crunchy leaves are a clue. What makes leaves soft and full?"],
          anotherWay: "Think how you feel on a hot day with nothing to drink. Plants get thirsty too — Plant B needed a drink.",
          feedbackRight: "Great observing! Same light, same air — water made the difference.",
          masteryDelta: 10,
          brainWhy: "We observe one together before you explain on your own. That’s the lab way.",
        },
        {
          id: "sp6", stage: "practice", kind: "mcq",
          prompt:
            "Your turn: Mia’s plant sits in a sunny window and gets water every day — but Mia sealed it inside a glass jar with no air holes. Predict what happens.",
          simplePrompt: "The plant has light and water but no fresh air. What happens?",
          choices: [
            { t: "It gets weak — plants need air", e: "💨", correct: true },
            { t: "It grows better in the jar", e: "🫙" },
            { t: "It turns into a flower", e: "🌸" },
          ],
          reduced: [0, 1],
          hints: ["Light? Yes. Water? Yes. What’s the jar shutting out?", "Plants breathe air through tiny holes in their leaves."],
          anotherWay: "Plants need air just like you. A sealed jar is like holding your breath — you can’t do it for long!",
          feedbackRight: "Prediction logged, and it’s a strong one — air is on the plant’s need list!",
          masteryDelta: 10,
          brainWhy: "This is the exact skill on your science path this week.",
        },
        {
          id: "sp7", stage: "practice", kind: "order",
          prompt: "Lab sort: what does a plant do with light? Tap the steps in order.",
          simplePrompt: "Tap in order: catch light, make food, grow.",
          items: [
            { t: "The plant makes its food", e: "🍃" },
            { t: "Leaves catch sunlight", e: "☀️" },
            { t: "The plant grows bigger", e: "🌿" },
          ],
          answer: [1, 0, 2],
          hints: ["What has to land on the leaves before anything else can happen?", "Catch the light first. Then make food. Then…"],
          anotherWay: "It’s like a kitchen: sunlight is the delivery, the leaves cook the food, and the plant grows from eating it.",
          feedbackRight: "That’s the plant’s secret recipe — light in, food made, growth out!",
          runLine: "☀️ → 🍃 → 🌿 grow!",
          masteryDelta: 12,
          brainWhy: "Sorting the steps shows me you see the whole story, not just the ending.",
        },
        {
          id: "sp8", stage: "show", kind: "mcq",
          prompt: "Show what you know: a plant gets light, air and good soil — but no water for two weeks. What will you observe?",
          simplePrompt: "No water for two weeks. What will the plant look like?",
          visual: { type: "scene", emoji: "🥀", caption: "Two weeks, zero water…" },
          noHintPenalty: true,
          choices: [{ t: "Droopy stems and dry leaves", correct: true }, { t: "Taller than ever" }, { t: "Brand-new flowers" }],
          reduced: [0, 1],
          hints: ["Water keeps stems standing tall. Take it away and…"],
          anotherWay: "A plant with no water is like a balloon losing air — it slowly flops over.",
          feedbackRight: "Observed like a pro! No water means droopy and dry.",
          masteryDelta: 12,
          isCheck: true,
        },
        {
          id: "sp9", stage: "show", kind: "speak",
          prompt: "Last check: explain your idea — say or type what plants need to live and grow.",
          simplePrompt: "Say it: what do plants need?",
          micSeed: "Plants need light, water, air and soil to live and grow.",
          micLabel: "Explain your idea",
          hints: ["Start with “Plants need…” and name the four things."],
          anotherWay: "Count them on your fingers: light, water, air, soil — four needs, four fingers.",
          feedbackRight: "That’s scientist talk — you explained your idea with evidence!",
          masteryDelta: 10,
          isCheck: true,
          brainWhy: "Explaining your idea is the last step of every experiment — your words count as much as your taps.",
        },
        {
          id: "sp10", stage: "reflect", kind: "reflect",
          prompt: "What made you feel most like a scientist today?",
          choices: [
            { t: "Making a prediction", e: "🔮" },
            { t: "Observing the plants", e: "👀" },
            { t: "Sorting the steps", e: "🧩" },
            { t: "Explaining my idea", e: "🗣️" },
          ],
          reduced: [0, 1],
          hints: [],
        },
        {
          id: "sp11", stage: "reflect", kind: "exit",
          prompt: "Exit ticket: what happens to a plant kept in the dark?",
          simplePrompt: "A plant in the dark. What happens?",
          choices: [{ t: "It droops: no light, no food", correct: true }, { t: "It grows faster" }, { t: "Nothing changes" }],
          reduced: [0, 1],
          hints: ["Remember the plant in the dark closet…"],
          anotherWay: "No light = no plant food. That’s why the closet plant drooped.",
          feedbackRight: "Exit ticket: perfect. Keep wondering, scientist!",
          masteryDelta: 6,
        },
      ],
      nextUp: "Do plants drink through their leaves or their roots?",
      homeworkTie: "Science journal: check one plant at home or school — is it getting light, water and air?",
    },
  },
  {
    id: "spark.sink-or-float-lab.v1",
    tutorSlug: "spark",
    version: 1,
    skillCode: "SCI.2.PS1",
    graphSkillIds: ["ngss.2-PS1-1"],
    difficultyBand: "on_grade",
    gradeBand: "2",
    lesson: {
      title: "Sink or float? The apple test",
      objective: "Run one real experiment: predict, observe, then explain why the apple floats.",
      why: "Predict first — then we test and explain. That loop is the whole job of science.",
      already: ["Some things sink in water and some float", "Watching closely and saying what you see"],
      byEnd: "You’ll lock in a prediction, observe the apple test, and explain the result with evidence.",
      skillCode: "SCI.2.PS1 — Predict, test, explain: sink or float",
      steps: [
        { id: "sf1", stage: "ready", kind: "welcome", prompt: "", hints: [] },
        {
          id: "sf2", stage: "ready", kind: "checkin",
          prompt: "The tank is set up: a rock, an apple and some ice are waiting. How’s your scientist curiosity today?",
          simplePrompt: "Ready to test the tank?",
          choices: [{ t: "Ready to test!", e: "🧪" }, { t: "Curious", e: "🤔" }, { t: "Watching first", e: "👀" }],
          hints: [],
          brainWhy: "Check-ins aren’t scored — they help me pick how much to show and how much to ask.",
        },
        {
          id: "sf3", stage: "ready", kind: "mcq",
          prompt: "Warm-up: the rock goes into the tank first… and drops straight to the bottom. Did it sink or float?",
          simplePrompt: "The rock dropped to the bottom. Sink or float?",
          choices: [{ t: "It sank", e: "⚓", correct: true }, { t: "It floated", e: "🫧" }, { t: "It vanished", e: "✨" }],
          reduced: [0, 1],
          // Design hint ladder tier 1 (W2 §4.5, spark), verbatim.
          hints: ["What is the question asking? Sink means go down, float means stay up."],
          anotherWay: "Sink = down to the bottom, like an anchor. Float = stay up top, like a bubble.",
          feedbackRight: "Straight down — the rock sank. First clue in the notebook!",
          masteryDelta: 10,
          brainWhy: "Warm-ups start from something you just watched happen.",
        },
        {
          id: "sf4", stage: "learn", kind: "teach",
          title: "Predict, test, explain",
          prompt: "Here’s how the lab works today.",
          vocab: [
            "predict — say what you think will happen, before the test",
            "observe — watch closely and note what really happens",
          ],
          chunks: [
            "Scientists work in three moves: predict, test, explain. The predicting comes FIRST — before anyone knows the answer.",
            "Our tank so far: the rock sank. The ice floated. Two results, safely in the notebook.",
            "Next up: the apple. Any prediction is a good prediction — the test does the checking, not me.",
          ],
          visual: { type: "scene", emoji: "🫙", caption: "The tank: rock · apple · ice" },
          readAloud:
            "Scientists predict, test, then explain. So far the rock sank and the ice floated. Next up: the apple — and any prediction is a good prediction, because the test does the checking.",
          hints: [],
          brainWhy: "Predict before you peek — that’s what makes it an experiment instead of a guess-check.",
        },
        {
          // PREDICT (design W2 §5.3, tab 1). Kind `checkin` on purpose: the
          // design says any prediction counts as correct, and checkin is the
          // schema's accepted-never-scored mechanism — no choice here can ever
          // be marked wrong. Choice copy verbatim, trailing glyphs included.
          id: "sf5", stage: "guided", kind: "checkin",
          prompt: "My prediction: will the apple sink or float? Lock one in — any prediction counts.",
          simplePrompt: "Make your prediction.",
          choices: [{ t: "It will sink 🔻" }, { t: "It will float 🔺" }, { t: "Half and half ➖" }],
          reduced: [0, 1],
          hints: [],
          // Design ok-feedback (W2 §4.6 FBOK spark), verbatim.
          feedbackRight: "Prediction + reason = real science. Now let's test it.",
          // Notebook note reframed as a modelled example, never the learner's own note.
          brainWhy: "A scientist's notebook might say: “I think it floats because apples bob at Halloween.” Any reason you have is a fine reason.",
        },
        {
          id: "sf6", stage: "guided", kind: "teach",
          title: "The test",
          prompt: "Prediction locked. Time to watch the tank.",
          chunks: [
            // Design retry-feedback line (W2 §4.6 FBRT spark), verbatim — here
            // it is Spark's honest next beat for EVERY prediction, since no
            // prediction is ever marked wrong.
            "Interesting guess! Let's watch what the apple actually does, then explain.",
            "In goes the apple… it dips under, bobs back up, and settles — most of it under the water, a little poking out the top.",
            "If you predicted float: the test agrees. If you predicted sink or half and half: even better — a surprise means the test just taught you something.",
          ],
          visual: { type: "scene", emoji: "🍎", caption: "The apple settles: mostly under, a little poking out" },
          readAloud:
            "In goes the apple. It dips under, bobs back up, and settles with most of it under the water and a little poking out. Whatever you predicted, the test just taught you something.",
          hints: [],
          brainWhy: "The tank answers, not me — that’s why we watch before we explain.",
        },
        {
          // OBSERVE (design W2 §5.3, tab 2). Choice copy verbatim.
          id: "sf7", stage: "practice", kind: "mcq",
          prompt: "Notebook time. What did we observe the apple do?",
          simplePrompt: "What did the apple do?",
          visual: { type: "scene", emoji: "🫙", caption: "The tank: rock · apple · ice" },
          choices: [{ t: "It floated high" }, { t: "It floated low", correct: true }, { t: "It sank" }],
          reduced: [0, 1],
          hints: [
            "Look again: most of the apple sat under the water, with a little poking out.",
            "Under the surface but not at the bottom — is that floating high, floating low, or sinking?",
          ],
          anotherWay: "Floating high = riding on top like a beach ball. Floating low = hanging mostly under, like our apple.",
          // Notebook note carried verbatim, framed as an example note.
          feedbackRight: "Observed like a pro — a notebook note might read: “It floated with a little poking out.”",
          masteryDelta: 10,
          brainWhy: "Observing is saying what the tank showed — not what we hoped it would show.",
        },
        {
          // EXPLAIN (design W2 §5.3, tab 3). Choice copy verbatim. Two of the
          // design's three explanations fit the evidence (air inside = why the
          // apple is light for its size; the water pushing up = the force that
          // floats it), so BOTH are marked correct — only "Apples are heavy"
          // contradicts what the tank showed.
          id: "sf8", stage: "practice", kind: "guided",
          prompt: "My explanation: WHY did the apple float? Pick the reason that fits the evidence.",
          simplePrompt: "Why did the apple float?",
          choices: [
            { t: "Apples hold air inside", correct: true },
            { t: "Apples are heavy" },
            { t: "The water pushed it up", correct: true },
          ],
          reduced: [0, 1],
          // Design hint ladder tiers 2 and 3, verbatim.
          hints: [
            "You know: the rock sank. The ice floated.",
            "Think about which the apple is more like — heavy-for-its-size or light-for-its-size.",
          ],
          // Design hint ladder tier 4 (the worked example), verbatim.
          anotherWay: "Worked example: the ice floated because it's lighter than the water it pushes away.",
          feedbackRight: "That's an explanation, not just an answer — a notebook might say: “Apples must be lighter than the water they push away.”",
          masteryDelta: 12,
          brainWhy: "Explaining is the third move: prediction, test, and now the why.",
        },
        {
          id: "sf9", stage: "practice", kind: "manipulate",
          prompt: "More things want testing! Predict in your head, then sort: float or sink.",
          simplePrompt: "Sort: float or sink.",
          scene: SINK_OR_FLOAT_SCENE,
          // The scene's own support ladder (nudge → oops → win) is the
          // scaffold inside the tool; a second hint stack would talk over it.
          hints: [],
          feedbackRight: "Sorted! Light things float, heavy things sink.",
          masteryDelta: 12,
          brainWhy: "Predict first, every time — that’s the lab rule.",
        },
        {
          id: "sf9a", stage: "practice", kind: "order",
          prompt: "Run the lab like a scientist: tap the steps in order.",
          simplePrompt: "Scientist steps, in order.",
          items: [{ t: "Test it in the tank" }, { t: "Explain what happened" }, { t: "Predict: sink or float?" }, { t: "Observe where it ends up" }],
          answer: [2,  0,  3,  1],
          hints: ["Scientists guess before they test.", "Predict, test, observe, then explain."],
          feedbackRight: "Predict, test, observe, explain. That is the science loop.",
          masteryDelta: 10,
        },
        {
          id: "sf9b", stage: "practice", kind: "order",
          prompt: "Fix the notebook note: tap the parts in order.",
          simplePrompt: "Build the notebook sentence.",
          items: [{ t: "but the test showed" }, { t: "I predicted" }, { t: "it floated low." }, { t: "the apple would sink," }],
          answer: [1,  3,  0,  2],
          hints: ["Start with what you predicted.", "Prediction first, then what the test showed."],
          feedbackRight: "“I predicted the apple would sink, but the test showed it floated low.” Honest science!",
          masteryDelta: 10,
        },
        {
          id: "sf10", stage: "show", kind: "mcq",
          prompt: "Show what you know: the ice floated. Why?",
          simplePrompt: "Why did the ice float?",
          noHintPenalty: true,
          choices: [
            { t: "It's lighter than the water it pushes away", correct: true },
            { t: "Ice is heavier than rock" },
            { t: "The tank was too small" },
          ],
          reduced: [0, 1],
          hints: ["Light-for-its-size floats. Is ice light or heavy for its size?"],
          anotherWay: "Same rule as the apple: lighter than the water it pushes away → it floats.",
          feedbackRight: "Predict, test, explain — you closed the whole scientist loop.",
          masteryDelta: 14,
          isCheck: true,
        },
        {
          id: "sf11", stage: "reflect", kind: "reflect",
          prompt: "Which move felt most like real science today?",
          choices: [
            { t: "Predicting first", e: "🔮" },
            { t: "Watching the test", e: "👀" },
            { t: "Explaining why", e: "🗣️" },
            { t: "Sorting the tank", e: "🫧" },
          ],
          reduced: [0, 1],
          hints: [],
        },
        {
          id: "sf12", stage: "reflect", kind: "exit",
          prompt: "Exit ticket: your prediction turns out different from the test. What’s true?",
          simplePrompt: "Your prediction was different from the test. Is that okay?",
          choices: [
            { t: "The test taught you something — that’s good science", correct: true },
            { t: "The prediction was a mistake to erase" },
            { t: "Change your notes to match your guess" },
          ],
          reduced: [0, 1],
          hints: ["Why do scientists predict BEFORE testing?"],
          anotherWay: "A surprise result is the tank talking to you — that’s data, not a mistake.",
          feedbackRight: "Exactly. Wrong predictions grow the best scientists. Keep testing!",
          masteryDelta: 6,
        },
      ],
      nextUp: "Why ice floats: the water it pushes away",
      homeworkTie: "Kitchen lab: fill a bowl with water and test one fruit — predict first!",
    },
  },
];
