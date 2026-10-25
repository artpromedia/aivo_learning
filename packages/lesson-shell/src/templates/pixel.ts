/**
 * Pixel (Code studio) lesson templates.
 *
 * "Putting steps in order" is the production-quality deep script from the
 * design handoff (`design_handoff_lesson_shell/lesson-data.js`) — the copy is
 * final design intent and must not be reworded casually. The handoff's six
 * steps skip the "show" stage, so the solo-build check (p5, isCheck) moves to
 * "show" and one additive practice step (p4b, predict-the-output — a Pixel
 * activity named in specs/02) fills the practice stage. All handoff strings
 * are verbatim.
 *
 * "Fix the bug: the turtle's square" is the redesign's coding workbench
 * (W2 §5.5): the turtle program (repeat 3: move_forward / turn_right /
 * draw_star), the run output ("drew 3 sides — a triangle, not a square"),
 * the design-approved error-coach box copy and the repeat 3 → repeat 4 fix
 * — expressed with what the shell genuinely renders:
 *
 *  - the loop BODY is an `order` step whose items are the design's block
 *    vocabulary (⬆️ move forward · ↩️ turn right · ⭐ draw star), played
 *    through the shell's tap-to-place block list with a console `runLine`;
 *  - the error-coach box and console lines are carried verbatim as authored
 *    prompt/teach copy — the shell has no live repeat-loop interpreter, so
 *    the coach text is presented as Pixel reporting the run, never as a
 *    console the learner is falsely told is live;
 *  - the hands-on run → watch → fix loop is the REAL one the shell ships:
 *    the vetted `pixel-fix-the-bug` code scene (CodeGrid: build/edit a plan,
 *    Run, watch Robo miss, fix, run again), whose seed plan provably misses
 *    the goal until the learner edits it.
 *
 * NOT expressible without renderer work (reported, not faked): the dark
 * text-editor Code view for Middle/HS, a literal Step/Reset console, and a
 * live repeat-N loop block.
 */
import { getSeedScene } from "@aivo/content-pack/scenes";
import type { SceneSpec } from "@aivo/content-pack/scene-spec";
import type { LessonTemplate } from "../types.js";

/** Vetted CodeGrid debug scene — loud failure if the seed vanishes. */
function pixelScene(sceneId: string): SceneSpec {
  const scene = getSeedScene(sceneId);
  if (!scene) throw new Error(`pixel: seed scene "${sceneId}" is missing from the content pack`);
  if (scene.primitive !== "code") throw new Error(`pixel: seed scene "${sceneId}" is not a code scene`);
  return scene;
}

const FIX_THE_BUG_SCENE = pixelScene("pixel-fix-the-bug");

export const PIXEL_TEMPLATES: LessonTemplate[] = [
  {
    id: "pixel.putting-steps-in-order.v1",
    tutorSlug: "pixel",
    version: 1,
    skillCode: "CS.K2.A",
    graphSkillIds: ["csta.1A.AP.8", "prek.coding.sequence"],
    difficultyBand: "on_grade",
    gradeBand: "K-2",
    lesson: {
      title: "Putting steps in order",
      objective: "Arrange code blocks so the cat does a trick.",
      why: "Computers only do EXACTLY what you say — in exactly your order.",
      already: ["Following 2-step directions"],
      byEnd: "You’ll sequence 3 blocks and run your first program.",
      skillCode: "CS.K2.A — Sequences",
      steps: [
        { id: "p1", stage: "ready", kind: "welcome", prompt: "", hints: [] },
        {
          id: "p2", stage: "ready", kind: "mcq",
          prompt: "Warm-up: a program is…",
          choices: [{ t: "A list of steps the computer follows", correct: true }, { t: "A TV show" }, { t: "A kind of snack" }],
          reduced: [0, 1],
          hints: ["Think: steps, in order, that a computer follows."],
          anotherWay: "A program is like a recipe — steps in order, no skipping!",
          feedbackRight: "Exactly — a list of steps in order!",
          brainWhy: "You’re great with routines. Coding is just routines for computers.",
        },
        {
          id: "p3", stage: "learn", kind: "teach",
          title: "Order matters",
          prompt: "Watch what happens when steps swap.",
          chunks: [
            "Put on socks, THEN shoes. Works great.",
            "Put on shoes, THEN socks?! Disaster. Same steps — wrong order.",
            "Computers are the same. Your blocks run top to bottom, one at a time.",
          ],
          visual: { type: "scene", emoji: "🧦", caption: "Socks → shoes. Never shoes → socks." },
          readAloud:
            "Order matters. Socks then shoes works. Shoes then socks is a disaster. Blocks run top to bottom, one at a time.",
          hints: [],
          brainWhy: "Short steps, then you build. Watching first works for you.",
        },
        {
          id: "p4", stage: "guided", kind: "order",
          prompt: "Build with me: make the cat walk to the fish and eat it. Tap the blocks in the right order.",
          simplePrompt: "Tap the blocks in order: walk, then eat.",
          items: [{ t: "walk to fish", e: "🚶" }, { t: "eat fish", e: "😋" }],
          answer: [0, 1],
          hints: ["Can the cat eat the fish before reaching it?"],
          anotherWay: "The cat can’t eat what it can’t reach — moving comes first.",
          feedbackRight: "Program complete! Walk, then eat. Watch it run! 🐱",
          runLine: "🐱 → → 🐟 → 😋",
          masteryDelta: 14,
        },
        // Additive practice step (the 6-step handoff script skips the practice
        // stage): predict-the-output is a named Pixel activity in specs/02.
        {
          id: "p4b", stage: "practice", kind: "mcq",
          prompt: "Predict the output: the blocks say jump, then spin. What does the cat do?",
          simplePrompt: "Blocks: jump, then spin. What happens?",
          choices: [
            { t: "Jumps first, then spins", e: "🐱", correct: true },
            { t: "Spins first, then jumps", e: "🌀" },
            { t: "Takes a nap", e: "😴" },
          ],
          reduced: [0, 1],
          hints: ["Blocks run top to bottom — which block is on top?"],
          anotherWay: "Read the blocks like a list: first line first, second line second.",
          feedbackRight: "You predicted it — top block runs first, every time!",
          runLine: "🐱 ⬆️ … 🌀",
          masteryDelta: 12,
          brainWhy: "Predicting before running is how programmers think ahead.",
        },
        {
          // Adjusted from the handoff (which marked p5 stage "practice"): the solo build IS the show-what-you-know check.
          id: "p5", stage: "show", kind: "order",
          prompt: "Solo build: make the cat wake up, stretch, and meow. Three blocks — tap them in order.",
          simplePrompt: "Tap in order: wake, stretch, meow.",
          items: [{ t: "stretch", e: "🙆" }, { t: "wake up", e: "🌅" }, { t: "meow", e: "🔊" }],
          answer: [1, 0, 2],
          hints: ["What has to happen before the cat can do anything?", "Wake up first. Then stretch. Then…"],
          anotherWay: "Think about YOUR morning: wake up → stretch → talk.",
          feedbackRight: "You’re programming! The cat did your morning routine.",
          runLine: "🌅 🐱 🙆 … meow! 🔊",
          masteryDelta: 14,
          isCheck: true,
        },
        {
          id: "p6", stage: "reflect", kind: "exit",
          prompt: "Exit ticket: why did \"wake up\" have to be first?",
          choices: [
            { t: "The cat can’t do anything while asleep", correct: true },
            { t: "It’s the longest block" },
            { t: "Cats love mornings" },
          ],
          hints: ["What can a sleeping cat do? Nothing yet!"],
          anotherWay: "Every step needs the one before it. Sleeping cats can’t stretch.",
          feedbackRight: "Programmer brain: unlocked. 🎉",
          masteryDelta: 8,
        },
      ],
      nextUp: "Loops — making the cat dance 4 times",
      homeworkTie: null,
    },
  },
  {
    id: "pixel.fix-the-bug-square.v1",
    tutorSlug: "pixel",
    version: 1,
    skillCode: "CS.3.B",
    graphSkillIds: ["csta.depth.3.AP.15"],
    difficultyBand: "on_grade",
    gradeBand: "3",
    lesson: {
      // The workbench task (W2 §4.4, pixel): the turtle should draw a square
      // but draws a triangle; run it, watch the output, then fix the bug.
      title: "Fix the bug: the turtle’s square",
      objective: "Read a program’s output, find the bug, and fix the repeat count.",
      why: "Run it, watch the output, then fix the bug — that loop is how every programmer works.",
      already: ["Blocks run top to bottom, in order", "A square has 4 sides"],
      byEnd: "You’ll debug a real program: spot why repeat 3 draws a triangle, and fix it to repeat 4.",
      skillCode: "CS.3.B — Loops & debugging",
      steps: [
        { id: "px1", stage: "ready", kind: "welcome", prompt: "", hints: [] },
        {
          id: "px2", stage: "ready", kind: "checkin",
          prompt: "A bug report just landed: my turtle should draw a square, but something’s off. Ready to look?",
          simplePrompt: "Ready to find a bug?",
          choices: [{ t: "Let’s debug!", e: "🔍" }, { t: "Show me the turtle", e: "🐢" }, { t: "What’s a bug?", e: "🤔" }],
          hints: [],
          brainWhy: "Check-ins aren’t scored — they tell me how much to show before we dive in.",
        },
        {
          id: "px3", stage: "ready", kind: "mcq",
          prompt: "Warm-up: in code, a “bug” is…",
          simplePrompt: "What is a bug in code?",
          choices: [
            { t: "A mistake in the program that makes it do the wrong thing", e: "🐛", correct: true },
            { t: "A real insect inside the computer", e: "🐞" },
            { t: "A secret bonus level", e: "🎁" },
          ],
          reduced: [0, 1],
          hints: ["The turtle did something wrong. Was it the turtle’s idea — or the program’s?"],
          anotherWay: "Computers follow the program EXACTLY. If the result is wrong, the instructions are wrong — that’s the bug.",
          feedbackRight: "Exactly — and finding bugs is what programmers do all day.",
          masteryDelta: 10,
          brainWhy: "Naming the thing we’re hunting makes it easier to spot.",
        },
        {
          id: "px4", stage: "learn", kind: "teach",
          title: "Run it, watch the output",
          prompt: "Here’s the program — and here’s what happened when I ran it.",
          vocab: [
            "loop — a part of the program that repeats",
            "output — what the program shows you after it runs",
          ],
          chunks: [
            "My program says: repeat 3 times — move forward, turn right, draw a star. That should trace a square with a star at each corner… right?",
            // The design's console run output (W2 §5.5), lines verbatim,
            // reported by Pixel — the shell has no live turtle console.
            "I pressed Run. The console printed: “› running… › drew 3 sides 🐢 › hmm — that's a triangle, not a square”.",
            "The output is the clue. The turtle did EXACTLY what the code said — so the bug is in the code, not the turtle.",
          ],
          visual: { type: "scene", emoji: "🐢", caption: "Wanted: a square. Got: a triangle." },
          readAloud:
            "My program repeats three times: move forward, turn right, draw a star. But the run drew three sides — a triangle, not a square. The output is the clue: the bug is in the code, not the turtle.",
          hints: [],
          brainWhy: "Watching a run before touching the code is the first debugging habit.",
        },
        {
          // The design's block vocabulary (W2 §5.5 blocks view), as the
          // shell's tap-to-place block list. Items shuffled; the loop body
          // order comes from the design's code: move_forward → turn_right →
          // draw_star.
          id: "px5", stage: "guided", kind: "order",
          prompt: "Build the loop body with me. The blocks got shuffled — what does the turtle do first, next, last on each side?",
          simplePrompt: "Tap the blocks in order: move, turn, star.",
          items: [
            { t: "turn right", e: "↩️" },
            { t: "move forward", e: "⬆️" },
            { t: "draw star", e: "⭐" },
          ],
          answer: [1, 0, 2],
          hints: ["The turtle can’t turn a corner before it walks the side.", "Walk the side, turn the corner — then stamp the star."],
          anotherWay: "Say it like a dance: step, turn, star. Step, turn, star.",
          feedbackRight: "That’s the loop body — move forward, turn right, draw star. Now: how many times must it repeat?",
          runLine: "🐢 ⬆️ ↩️ ⭐ — one side done. A square needs more…",
          masteryDelta: 10,
          brainWhy: "First the body, then the count — one bug layer at a time.",
        },
        {
          id: "px6", stage: "practice", kind: "mcq",
          // The design-approved error-coach box copy (W2 §5.5), verbatim.
          prompt: "Another run, another triangle. Then the error coach box pops up: 🔍 Your loop runs 3 times, but the star needs 4 turns. Try changing “repeat 3” to “repeat 4”. Which fix does the coach mean?",
          simplePrompt: "The coach says the loop runs 3 times but needs 4. What’s the fix?",
          choices: [
            { t: "Change “repeat 3” to “repeat 4”", e: "🔧", correct: true },
            { t: "Delete the turn right block", e: "🗑️" },
            { t: "Add a second star to each corner", e: "⭐" },
          ],
          reduced: [0, 1],
          // Design retry-feedback (W2 §4.6 FBRT pixel) + hint ladder tier 3, verbatim.
          hints: [
            "The turtle turned 3 times. A square needs one more turn. Where's the number 3 in your code?",
            "Compare: repeat 3 gives 3 turns. What would give 4?",
          ],
          // Design hint ladder tier 4 (the worked example), verbatim.
          anotherWay: "Worked example: a hexagon needs repeat 6 — the shape's sides match the repeats.",
          // Design ok-feedback (W2 §4.6 FBOK pixel), verbatim.
          feedbackRight: "repeat 4 — the turtle drew a perfect square. You debugged like a pro.",
          masteryDelta: 12,
          brainWhy: "Error coaches point at the line — the fix is still yours to make.",
        },
        {
          // The REAL run → watch → fix loop the shell ships: the vetted
          // CodeGrid debug scene. Its seed plan misses the goal until the
          // learner edits it; support (nudge/oops/win) lives in the scene's
          // own ladder, so no second hint stack here.
          id: "px7", stage: "practice", kind: "order",
          prompt: "Now debug a live one: Robo’s plan has a bug. Run it, watch what happens, then fix the plan and run again.",
          simplePrompt: "Run Robo’s plan, then fix it.",
          scene: FIX_THE_BUG_SCENE,
          hints: [],
          feedbackRight: "You found the bug and fixed it — that is debugging!",
          masteryDelta: 12,
          brainWhy: "Run, watch, fix — the same loop you just used on the turtle.",
        },
        {
          id: "px8", stage: "show", kind: "mcq",
          prompt: "Show what you know: to draw a hexagon — 6 sides — the loop should say…",
          simplePrompt: "A hexagon has 6 sides. The loop says…",
          noHintPenalty: true,
          choices: [
            { t: "repeat 6", e: "6️⃣", correct: true },
            { t: "repeat 3", e: "3️⃣" },
            { t: "repeat 100", e: "💯" },
          ],
          reduced: [0, 1],
          hints: ["Count the hexagon’s sides — the repeats must match."],
          anotherWay: "The square needed repeat 4 — one repeat per side. A hexagon has six sides.",
          feedbackRight: "The shape’s sides match the repeats — you saw the pattern, not just one bug.",
          masteryDelta: 14,
          isCheck: true,
        },
        {
          id: "px9", stage: "reflect", kind: "reflect",
          prompt: "Best debugging moment today?",
          choices: [
            { t: "Reading the output clue", e: "🔍" },
            { t: "Fixing the repeat number", e: "🔧" },
            { t: "Watching the fixed run", e: "▶️" },
          ],
          reduced: [0, 1],
          hints: [],
        },
        {
          id: "px10", stage: "reflect", kind: "exit",
          prompt: "Exit ticket: your program draws the wrong shape. What’s the FIRST debugging move?",
          simplePrompt: "Wrong shape! What do you do first?",
          choices: [
            { t: "Run it and read the output for clues", correct: true },
            { t: "Erase the whole program" },
            { t: "Decide the turtle is broken" },
          ],
          reduced: [0, 1],
          hints: ["The triangle TOLD us what the bug was. How did we hear it?"],
          anotherWay: "Output is the program explaining itself. Read it first, change code second.",
          feedbackRight: "Run, watch, fix — the debugging loop is yours now. 🐢",
          masteryDelta: 6,
        },
      ],
      nextUp: "Loops that draw: squares, hexagons, stars",
      homeworkTie: null,
    },
  },
];
