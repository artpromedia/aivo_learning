/** Pixel Grades 3–5, candidate for curriculum-owner review. */
import type { Activity, ContentPack, Rubric } from "../types.js";
import { sealAuthoredPack } from "../digest.js";

const ROUTE = "csta.1B-AP-08.revision";
const PROGRAM = "csta.1B-AP-10";
const PARTS = "csta.1B-AP-11";
const DATE = "2026-11-06T00:00:00Z";

function access(
  supported: string,
  lowVerbal: string,
  nonVerbal: string,
  preSymbolic: string,
  context = "",
): Activity["adaptations"] {
  const withContext = (prompt: string) => `${context} ${prompt}`.trim();
  return {
    functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
    variants: {
      SUPPORTED: {
        prompt: withContext(supported),
        responseMode: "selection",
        supports: ["reveal one instruction at a time", "keep the program or model in view"],
      },
      LOW_VERBAL: {
        prompt: withContext(lowVerbal),
        responseMode: "selection",
        supports: ["replay short directions", "pair commands with direction or action cards"],
      },
      NON_VERBAL: {
        prompt: withContext(nonVerbal),
        responseMode: "selection",
        supports: ["fixed positions for partner scanning", "allow time for gaze, reach, or switch confirmation"],
      },
      PRE_SYMBOLIC: {
        prompt: withContext(preSymbolic),
        responseMode: "selection",
        supports: ["large one-piece tactile materials", "use the learner's established intentional signal"],
      },
    },
  };
}

function choices(correctIndex: number, ...labels: string[]): Activity["choices"] {
  return labels.map((label, index) => ({
    id: `choice-${index + 1}`, label, correct: index === correctIndex,
  }));
}

function rubric(
  ...criteria: Array<[id: string, description: string, emerging: string, developing: string, secure: string]>
): Rubric {
  return {
    criteria: criteria.map(([id, description, emerging, developing, secure]) => ({
      id,
      description,
      levels: [
        { score: 0, label: "Emerging", descriptor: emerging },
        { score: 1, label: "Developing", descriptor: developing },
        { score: 2, label: "Secure", descriptor: secure },
      ],
    })),
  };
}

function routeGrid(start: string, stop: string, finish: string): string {
  const marks = [[start, "S", "#d1ecec"], [stop, "C", "#fff0b6"], [finish, "F", "#e2daf5"]];
  const cells = marks.map(([label, symbol, fill]) => {
    const x = 53 + 40 * (Number(label[1]) - 1);
    const y = 45 + 40 * (label.charCodeAt(0) - 65);
    return `<rect x="${x}" y="${y}" width="40" height="40" fill="${fill}"/><text x="${x + 20}" y="${y + 25}">${symbol}</text>`;
  }).join("");
  const labels = ["A", "B", "C", "D"].map((label, index) =>
    `<text x="31" y="${70 + 40 * index}">${label}</text><text x="${73 + 40 * index}" y="33">${index + 1}</text>`,
  ).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 266 242"><g fill="#1e3046" font-size="14" text-anchor="middle" font-family="sans-serif">${cells}${labels}<text x="133" y="226">S start   C checkpoint   F finish</text></g><path d="M53 45h160v160H53z M93 45v160m40-160v160m40-160v160 M53 85h160m-160 40h160m-160 40h160" fill="none" stroke="#35506d" stroke-width="2"/></svg>`;
}

const EVENT_LOOP = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 344 208"><g font-family="sans-serif" font-size="15" fill="#1e3046"><rect x="20" y="10" width="304" height="33" rx="6" fill="#d7e9fb" stroke="#35506d" stroke-width="2"/><text x="33" y="31">WHEN Play is pressed</text><rect x="20" y="53" width="304" height="145" rx="6" fill="#fff1c6" stroke="#695623" stroke-width="2"/><text x="33" y="78">REPEAT 3 times</text><rect x="42" y="91" width="259" height="36" rx="5" fill="#edf4fb" stroke="#35506d"/><text x="56" y="114">Move to the next tile</text><rect x="42" y="139" width="259" height="40" rx="5" fill="#e2ece3" stroke="#285548"/><text x="56" y="164">IF the new tile has a bell, flash</text></g></svg>`;
const TRACE_BOARD = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 368 142"><g fill="#f2f5f8" stroke="#35506d" stroke-width="2"><rect x="14" y="33" width="340" height="88"/><path d="M82 33v88m68-88v88m68-88v88m68-88v88M14 65h340" fill="none"/></g><g fill="#1e3046" font-family="sans-serif" font-size="14" text-anchor="middle"><text x="48" y="54">Start</text><text x="116" y="54">Tile 1</text><text x="184" y="54">Tile 2</text><text x="252" y="54">Tile 3</text><text x="320" y="54">Tile 4</text><text x="184" y="21">Blank trace: mark only the tiles that flash</text></g></svg>`;
const TASK_CHAIN = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 139"><g fill="#edf4fb" stroke="#35506d" stroke-width="2"><rect x="9" y="27" width="106" height="77" rx="5"/><rect x="147" y="27" width="106" height="77" rx="5"/><rect x="285" y="27" width="106" height="77" rx="5"/></g><g fill="none" stroke="#35506d" stroke-width="2"><path d="M116 66h29l-7-5m7 5-7 5M254 66h29l-7-5m7 5-7 5"/></g><g fill="#1e3046" font-family="sans-serif" font-size="14" text-anchor="middle"><text x="62" y="53">Sort cards</text><text x="62" y="79">Labeled piles</text><text x="200" y="53">Count piles</text><text x="200" y="79">Category totals</text><text x="338" y="53">Build chart</text><text x="338" y="79">Chart to show</text><text x="200" y="126">Each arrow passes a result to the next task.</text></g></svg>`;
const TASK_BOARD = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 158"><g fill="#edf4fb" stroke="#35506d" stroke-width="2"><rect x="12" y="28" width="113" height="100" rx="5"/><rect x="144" y="28" width="113" height="100" rx="5"/><rect x="276" y="28" width="113" height="100" rx="5"/></g><g fill="#1e3046" font-family="sans-serif" font-size="15" text-anchor="middle"><text x="200" y="18">Blank planning board</text><text x="69" y="55">Task</text><text x="201" y="55">Task</text><text x="333" y="55">Task</text><text x="69" y="91">Result</text><text x="201" y="91">Result</text><text x="333" y="91">Result</text><text x="200" y="148">Add arrows only where one task needs a result.</text></g></svg>`;

const draft: Omit<ContentPack, "review"> = {
  id: "coding-3-5-fall-2026",
  title: "Coding · Grades 3–5 · Fall 2026",
  version: "1.0.0",
  schemaVersion: 1,
  subject: "coding",
  gradeBand: "3",
  skillGraphRefs: ["csta-coding-3-12", "k12w2-coding-k-8"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: DATE,
  defaultAdaptations: { extraThinkingTimeMs: 5000, forceSubtitles: true, reducedMotion: true },
  levelAdaptations: {
    STANDARD: {
      description: "Learners trace and revise routes, simulate blocks, and diagram task dependencies.",
      supports: ["numbered route grids", "blank trace and dependency boards"],
      responseModes: ["selection", "drawing"],
    },
    SUPPORTED: {
      description: "Directions are presented a step at a time. The learner can revisit the unchanged start state before making a choice.",
      supports: ["one-command-at-a-time replay", "start state kept visible"],
      responseModes: ["selection", "drawing"],
    },
    LOW_VERBAL: {
      description: "Short cues and command cards let the learner trace the same sequence without speaking.",
      supports: ["abbreviated direction cards", "short re-playable prompts"],
      responseModes: ["selection"],
    },
    NON_VERBAL: {
      description: "The learner tracks program changes with tokens and makes a choice through their usual signal.",
      supports: ["fixed positions for scanning", "token-based traces with no spoken answer"],
      responseModes: ["selection"],
    },
    PRE_SYMBOLIC: {
      description: "A facilitator runs a slow tactile simulation. The learner directs or chooses a model through a consistent intentional response.",
      supports: ["large one-piece tiles and textured tokens", "facilitator records each intentional signal"],
      responseModes: ["selection"],
    },
  },
  assets: [
    {
      id: "route-model", kind: "inline_svg", src: routeGrid("C1", "C3", "A4"),
      alt: "Grid with rows A through D from top to bottom and columns 1 through 4 from left to right. Start C1, checkpoint C3, finish A4. No route is drawn.",
    },
    {
      id: "route-delivery", kind: "inline_svg", src: routeGrid("D1", "B2", "A4"),
      alt: "Four-by-four grid with start D1 at the bottom left, checkpoint B2 and finish A4 at the top right. No route is drawn.",
    },
    {
      id: "event-loop", kind: "inline_svg", src: EVENT_LOOP,
      alt: "When Play is pressed, repeat three times: move to the next tile, then flash if that new tile has a bell. Both actions are inside the repeat block.",
    },
    {
      id: "trace-board", kind: "inline_svg", src: TRACE_BOARD,
      alt: "Blank trace strip labeled Start, Tile 1, Tile 2, Tile 3 and Tile 4. None of the tiles is marked as flashing.",
    },
    {
      id: "task-chain", kind: "inline_svg", src: TASK_CHAIN,
      alt: "Sort cards produces labeled piles. An arrow leads to Count piles, which produces category totals. An arrow leads to Build chart, which produces the chart to show.",
    },
    {
      id: "task-board", kind: "inline_svg", src: TASK_BOARD,
      alt: "Three empty task-and-result boxes, with no arrows filled in. Draw arrows only where one task needs another task's result.",
    },
  ],
  activities: [
    // Grade 3: revise a route without dropping a required stop.
    {
      id: "coding-35-route-instruction", title: "Keep every stop while trimming steps",
      skillId: ROUTE, type: "narration", phase: "instruction", difficulty: "intro",
      tags: ["context:museum-route"],
      assetRefs: ["route-model"],
      prompt: "A museum cart must start at C1, check in at C3 and finish at A4. Run right, right, down, up, up, up, right. The first down and the up after it return the cart to C3. Remove that pair and trace right, right, up, up, right. The revised program still checks in at C3 and reaches A4. It uses five commands instead of seven.",
      adaptations: access(
        "Trace from C1 to the checkpoint. Put down and up in neighboring slots. See where they leave the cart. Cover that pair, then run the remaining program from C1.",
        "C1 start. Touch C3. Down, then up, lands at C3 again. Cover those two cards and run what is left.",
        "Follow the token to C3. Compare its position before and after the down–up pair. Indicate the pair to cover. Run the rest with the checkpoint marker still visible.",
        "Facilitator: place a square token on a raised C1 cell and a distinct checkpoint marker at C3. Model the longer route with large arrow tiles. Let the learner feel the down–up excursion and the return to the same cell. Invite an intentional signal to replay the route after you cover those two tiles.",
      ),
    },
    {
      id: "coding-35-route-guided", title: "Find the pair that cancels",
      skillId: ROUTE, type: "multiple_choice", phase: "guided_practice", difficulty: "intro",
      tags: ["context:museum-route"],
      assetRefs: ["route-model"],
      prompt: "Try this second program from C1: right, right, up, down, up, up, right. The cart must visit C3 and finish at A4. Which two neighboring commands can be removed together? First trace where each pair starts and ends.",
      choices: choices(1, "Right, right", "Up, down", "Up, right"),
      adaptations: access(
        "Trace the first two commands to C3. At each candidate pair, check whether the cart lands back on the same square. Then test the shortened route.",
        "Run the arrows. Pick a pair that returns the cart to its starting square.",
        "Compare two moves at a time with the token. Select a pair that returns the token to its old cell without removing C3 or the finish.",
        "Facilitator: trace the shown sequence on a raised grid. Present the three neighboring pairs in their displayed order as arrow cards. Let the learner feel or track the token's start and end for each pair before they choose which to remove.",
        "Start at C1, visit C3 and finish at A4. The program is right, right, up, down, up, up, right.",
      ),
    },
    {
      id: "coding-35-route-independent", title: "Test a shorter delivery route",
      skillId: ROUTE, type: "multiple_choice", phase: "independent_practice", difficulty: "core",
      tags: ["context:delivery-route"],
      assetRefs: ["route-delivery"],
      prompt: "Start at D1, visit B2 and finish at A4. The old route is U R D U U R R U, where U is up, D is down and R is right. Choose a shorter program that still reaches both required places.",
      choices: choices(2, "U U U R R R", "U U R U R", "U R U R R U"),
      evidenceClaim: { demand: "recognition", note: "The learner selects a tested route from supplied alternatives. Use the revision drawing to assess generation." },
      adaptations: access(
        "Use a spare copy of the board to trace one program at a time. Restart at D1 for each. Record the checkpoint and final cell before choosing.",
        "Start D1. Check B2 and A4. Run each strip. Pick one that visits both and uses fewer moves.",
        "Trace each strip from the same start. Move a check marker when the token visits B2 and leave the token on its final cell. Select the shorter route that meets both tests.",
        "Facilitator: prepare three large arrow strips in screen order. Reset the token to the same raised start before each trial. Allow the learner to direct each advance or ask for a repeat, then choose a strip after checking the tactile checkpoint and finish markers.",
        "The old program uses eight moves. U means up, D means down, and R means right.",
      ),
    },
    {
      id: "coding-35-route-draw", title: "Record a revision another coder can test",
      skillId: ROUTE, type: "draw", phase: "independent_practice", difficulty: "core",
      tags: ["context:delivery-route"],
      prompt: "Draw a four-by-four grid. Start at B1, visit D2 and finish at D4. The old program is down, right, down, up, down, right, right. Write or draw a shorter arrow program and mark where it checks in and finishes. Keep the arrows you changed visible beside the new program.",
      rubric: rubric(
        ["requirements", "The revised program visits D2 and finishes at D4 from B1.", "Neither required stop is shown correctly.", "One required stop is shown correctly.", "Both stops are shown at the correct positions in the trace."],
        ["revision", "The learner identifies removed commands and tests the new program.", "No revision or test trace is shown.", "A shorter program is shown without a reproducible trace or marked change.", "The marked edit shortens the program and the trace reproduces both required stops."],
      ),
      evidenceClaim: { demand: "independent_generation", note: "Score the learner's own revised arrow sequence and trace." },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
        variants: {
          SUPPORTED: { prompt: "Draw B1, D2 and D4 on an empty grid. Copy D R D U D R R in order, with D for down, U for up and R for right. Cross out your proposed edit and trace the remaining arrows from B1.", responseMode: "drawing", supports: ["grid template", "keep the original command strip visible"] },
        },
      },
    },
    {
      id: "coding-35-route-check", title: "Catch a shortcut that drops a stop",
      skillId: ROUTE, type: "tap", phase: "formative_check", difficulty: "core",
      tags: ["context:museum-route"],
      assetRefs: ["route-model"],
      prompt: "Someone tries R U R U R from C1. This ends at A4. Why does it still fail the original job?",
      choices: choices(0, "Misses C3", "Misses A4", "Starts at A4"),
      adaptations: access(
        "Trace R U R U R. Compare the visited cells with the required checkpoint C3 and finish A4.",
        "Start C1. Run the strip. Touch each stop the cart visits. What is missing?",
        "Follow the token and mark any visit to C3 and A4. Select the statement matching the marks.",
        "Facilitator: let the learner trace the five steps using a large program strip. Pause at each cell without moving the two target markers. Present a checkpoint, finish and start card and accept the learner's choice of the failed requirement.",
        "The proposed strip is right, up, right, up, right. Start at C1.",
      ),
    },
    {
      id: "coding-35-route-reteach", title: "Reset, trace, compare",
      skillId: ROUTE, type: "narration", phase: "reteach", difficulty: "intro",
      tags: ["context:delivery-route"],
      assetRefs: ["route-delivery"],
      prompt: "On the delivery board, run U R from D1. The token is at C2. D U returns it to C2 and visits neither target. Cross out D U. Reset to D1, run U R U R R U, then check B2 and A4. A shorter strip earns the change only when the retest still meets both conditions.",
      adaptations: access(
        "Make a before and after strip on paper. Put both strips beside the same board. Retest the revised strip from the beginning.",
        "Run U R to C2. Down, up, returns to C2. Cover that pair. Reset, run, check both stops.",
        "Place a removable cover over the two canceled tiles. Trace the uncovered strip from D1. Mark the checkpoint and finish only when reached.",
        "Facilitator: trace the extra down and up with a large token and let the learner compare the same raised cell before and after. Rewind the token. Invite the learner to request or stop each step of the revised route while you maintain the same target markers.",
      ),
    },
    {
      id: "coding-35-route-transfer", title: "Preserve a cart's inspection stop",
      skillId: ROUTE, type: "multiple_choice", phase: "transfer", difficulty: "stretch",
      tags: ["context:repair-cart"],
      prompt: "A repair cart starts at B1, must pass the inspection station B4, then parks at D4. An old route is R R R D U D D. Compare the new routes. Which shortens the route and preserves the inspection before parking?",
      choices: choices(1, "D R R R D", "R R R D D", "R R D D R"),
      adaptations: access(
        "Put B1, B4 and D4 on your grid. Test each strip from B1. Count the moves only after checking the inspection and parking cells.",
        "Find B4 before D4. Run the strips. Pick the shorter one with both stops.",
        "Use separate inspection and parking markers. For each candidate, confirm both events in order with the token. Then select the valid shortened strip.",
        "Facilitator: give a raised grid with a rough inspection marker and a smooth parking marker. Run the alternatives at the learner's pace. Let the learner mark a visit and choose a route that touches the rough marker before the smooth one.",
        "Start at B1. The old strip has seven moves. Visit B4 for inspection, then park at D4. R means right, D means down.",
      ),
    },
    {
      id: "coding-35-route-summative", title: "Check a revision before shipping it",
      skillId: ROUTE, type: "tap", phase: "summative", difficulty: "core",
      tags: ["context:cart-route"],
      prompt: "A cart starts at C1, visits C3 and stops at A3. Its first program is R R R L U U. Choose an edit that shortens it without losing either required place.",
      choices: choices(1, "Cut first RR", "Cut third R + L", "Cut final UU"),
      rubric: rubric(
        ["visit", "The selected edit preserves the required visit to C3.", "The chosen sequence does not reach C3.", "The learner finds C3 in the original trace but selects an edit that loses it.", "The selected edit preserves the checkpoint visit in the revised trace."],
        ["finish", "The selected edit preserves the finish at A3 with fewer moves.", "The chosen sequence ends elsewhere or no selection is recorded.", "The learner spots the lost finish when testing a competing edit but has not selected a valid one.", "The selection removes a canceling pair and preserves A3 with four commands."],
      ),
      evidenceClaim: { demand: "recognition", note: "The item assesses selection of a valid edit, with any observed trace scored separately. It does not establish independently written code." },
      adaptations: access(
        "Copy the old sequence. Try one proposed edit at a time. Reset at C1 and record the visit and finish before choosing.",
        "Keep C3 and A3. Try each cut. Pick a cut that keeps both.",
        "Trace each candidate edit on the same grid from C1. Mark C3 and the final cell with distinct tokens before you choose.",
        "Facilitator: present the original arrows in fixed slots and offer each cut by covering the named pair. Let the learner run the shortened strip with a large token. Record the selected cover pattern and any checkpoint or finish signal the learner produced.",
        "Start at C1, visit C3 and finish at A3. Old strip: R R R L U U. R is right, L is left and U is up.",
      ),
    },

    // Grade 4: start a sequence with an event and trace a conditional inside a loop.
    {
      id: "coding-35-program-instruction", title: "An event starts a loop",
      skillId: PROGRAM, type: "narration", phase: "instruction", difficulty: "intro",
      tags: ["context:bell-strip"],
      assetRefs: ["event-loop", "trace-board"],
      prompt: "The program waits for Play. After one press, it repeats these instructions three times: move one tile, then flash if the new tile has a bell. Start before Tile 1. With bells at Tiles 1 and 3, the trace is flash at 1, stay dark at 2, flash at 3. A false condition skips the flash while the repeat keeps running.",
      adaptations: access(
        "Point out the Play event. Keep move and check inside the repeat frame. Trace each of the three passes with a fresh mark on the tile reached.",
        "Press Play. Move, feel for a bell, flash only on a bell. Repeat three times. Mark the flash tiles.",
        "Track the Play card, then the paired move and check cards. Follow the three tile visits and compare bell tiles with flash marks.",
        "Facilitator: set a large token at the start of a raised strip. Use a broad Play tile and large textured bell markers at 1 and 3. Wait for the learner's start signal. Model three move-then-check passes, adding a raised flash token at a bell and leaving an empty tile unmarked.",
      ),
    },
    {
      id: "coding-35-program-guided", title: "Trace one bell through three passes",
      skillId: PROGRAM, type: "multiple_choice", phase: "guided_practice", difficulty: "intro",
      tags: ["context:bell-strip"],
      assetRefs: ["event-loop", "trace-board"],
      prompt: "Run the same program with a bell at Tile 2 only. Press Play once. Which trace shows every flash and the final tile?",
      choices: choices(0, "Flash 2, end 3", "Flash 2, end 2", "Flash all, end 3"),
      adaptations: access(
        "Reset before Tile 1. On each pass move first, check the new tile, then use the trace strip. Compare the complete trace and the endpoint.",
        "Play once. Run three moves. Flash only on a bell. Pick the flash tile and finish together.",
        "Mark each visit with the token. Place a flash mark only where the bell card matches the new tile. Select the trace and endpoint.",
        "Facilitator: put the textured bell on Tile 2. Present the three candidate traces in display order. Let the learner signal or follow each advance, then choose a trace using the flash markers and the final token location.",
        "The bell is only on Tile 2. Start before Tile 1 and press Play once.",
      ),
    },
    {
      id: "coding-35-program-independent", title: "Read a trace with two true cases",
      skillId: PROGRAM, type: "multiple_choice", phase: "independent_practice", difficulty: "core",
      tags: ["context:bell-strip"],
      assetRefs: ["trace-board"],
      prompt: "A new block says: WHEN Go is pressed, REPEAT four times: move one tile, then flash if the new tile has a bell. Start before Tile 1. The bells are on Tiles 2 and 4. Go is pressed once. Which trace shows all flashes?",
      choices: choices(2, "Flash on 4", "Flash on 1 and 3", "Flash on 2 and 4"),
      evidenceClaim: { demand: "recognition", note: "The learner identifies a trace from supplied alternatives. Use the block-design drawing to assess generation." },
      adaptations: access(
        "Read Go, then use four repeat counters. On each pass move, check the bell and add any flash to the blank strip. Choose the record that matches.",
        "Go. Four passes: move, check, mark. Choose all flash tiles.",
        "Run the four passes on the tile strip. Mark a flash with a separate token. Compare your marks with the three trace cards.",
        "Facilitator: offer a raised strip with bell textures at 2 and 4 and four large counters to track passes. Keep each candidate trace in a fixed position. Let the learner follow all visits and select the trace matching their flash markers.",
        "Start before Tile 1. Go runs four passes. Move to a new tile each pass and flash only if the new tile has a bell. Bells are at 2 and 4.",
      ),
    },
    {
      id: "coding-35-program-draw", title: "Build and test a button program",
      skillId: PROGRAM, type: "draw", phase: "independent_practice", difficulty: "core",
      tags: ["context:alarm-cart"],
      assetRefs: ["trace-board"],
      prompt: "Design an alarm cart. It waits for Start, then visits four tiles in order. After each move, it rings only if the new tile has a triangle. Draw the event and repeat blocks, showing exactly where the IF belongs. Trace your program twice: once with triangles at Tiles 1 and 4, and once with no triangles. Mark when it rings in each trace.",
      rubric: rubric(
        ["blocks", "The design links the Start event to four moves and checks each destination inside the loop.", "The design omits the event or does not put a working condition with the moves.", "The event and loop are present, but the timing or placement of the check is unclear.", "Start triggers a loop with four move-then-check passes, and a triangle controls ringing."],
        ["traces", "The design is tested with a true and a false condition.", "No reproducible trace is recorded.", "One input is traced correctly, or the other has incomplete output evidence.", "The first trace rings on 1 and 4 only. The second completes four moves without ringing."],
      ),
      evidenceClaim: { demand: "independent_generation", note: "Score the learner's own block design and the two resulting traces, including the all-false case." },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
        variants: {
          SUPPORTED: { prompt: "Start should trigger four moves. After each move, ring only if the new tile has a triangle. Draw the trigger and repeat blocks, and place the check where it belongs. Put triangles on Tiles 1 and 4 of the first trace board. Leave the second board empty. Trace four visits on each board and mark each ring.", responseMode: "drawing", supports: ["blank repeat frame", "two copies of the same trace strip"] },
        },
      },
    },
    {
      id: "coding-35-program-check", title: "Spot a condition in the wrong place",
      skillId: PROGRAM, type: "tap", phase: "formative_check", difficulty: "core",
      tags: ["context:bell-strip"],
      prompt: "A learner accidentally puts IF bell, flash after the three-pass loop instead of inside it. Inside the loop there is only Move. Bells are on Tiles 1 and 3. What does the changed program do after Play?",
      choices: choices(1, "Flashes at 1, 3", "Flashes at 3", "Never flashes"),
      adaptations: access(
        "Trace all three moves before reading the line after the loop. Read that last line once, using only the tile the token is now on.",
        "Move three times. Then check once. Choose the flash trace.",
        "Advance the token through the entire repeat. Use the check card only after the final move. Select the output matching what happened.",
        "Facilitator: arrange three Move passes inside a tactile frame and leave one check card after the frame. Let the learner follow the cart through the frame before presenting the check card. Offer the three output traces in their displayed order and record the learner's choice.",
        "Start before Tile 1. After Play, move three times. Then flash only if the current tile has a bell. Bells are on Tiles 1 and 3.",
      ),
    },
    {
      id: "coding-35-program-reteach", title: "Know which tile is being checked",
      skillId: PROGRAM, type: "narration", phase: "reteach", difficulty: "intro",
      tags: ["context:bell-strip"],
      assetRefs: ["event-loop", "trace-board"],
      prompt: "Compare move then check with check then move. Start before Tile 1 and place a bell on Tile 1 only. Move then check finds the bell on the first pass. Check then move checks the start on the first pass and finds that bell on the second. The same command changes behavior when you change its place in the sequence.",
      adaptations: access(
        "Put a move card and a check card in two slots. Run them twice in their first order. Swap them and replay from the start, noting which pass flashes.",
        "Run move, check. Swap the cards and reset. On which pass does the bell get checked?",
        "Place two tactile command cards in order, then reverse them. Mark the first flash pass in each trace using a separate counter.",
        "Facilitator: set the same token and bell strip for both trials. Model moving before the check on the first trial. Reset, then check before moving on the second. Invite the learner to indicate when a flash mark should be placed in each trial.",
      ),
    },
    {
      id: "coding-35-program-transfer", title: "Test a greenhouse robot",
      skillId: PROGRAM, type: "multiple_choice", phase: "transfer", difficulty: "stretch",
      tags: ["context:greenhouse"],
      prompt: "A greenhouse robot waits for Start. Then it repeats three times: roll to the next pot, check the soil, and water if it is dry. In a test, Pot 1 is wet, Pot 2 is dry and Pot 3 is wet. Which log shows what happens?",
      choices: choices(2, "Waters 1 and 3", "Waters every pot", "Waters only 2"),
      adaptations: access(
        "Put the three moisture cards in order. Walk one pot at a time and use a water marker only when the card at that pot says dry.",
        "Start. Visit all three pots. Water on dry. Pick the matching log.",
        "Move the robot token to each pot. Compare its moisture card with the dry marker. Select the log that matches the water markers.",
        "Facilitator: set out three large pot mats with smooth wet and rough dry cards. After the learner's start signal, trace the three visits at their pace. Keep the pot mats in place and offer the three watering logs in their displayed order.",
        "The robot starts before Pot 1. After Start, visit all three pots in order and water a pot only if dry. Pot 1 is wet, Pot 2 is dry and Pot 3 is wet.",
      ),
    },
    {
      id: "coding-35-program-summative", title: "Check that a program fits both trials",
      skillId: PROGRAM, type: "tap", phase: "summative", difficulty: "core",
      tags: ["context:sample-collection"],
      prompt: "Choose code for a sampler that visits three tiles and collects a sample only after landing on a star. It must collect at Tiles 1 and 2 in one trial with stars there and collect none in a second trial with no stars. Every card begins with WHEN Start. Check means collect only if the current tile has a star. The number 3× repeats the command or pair immediately after it. Which card fits both trials?",
      choices: choices(0, "3×(Move, check)", "3×Move; check", "3×(Move, sample)"),
      rubric: rubric(
        ["control", "The selected card checks the current tile after each move.", "The chosen sequence checks only once or samples without a condition.", "The learner notices that all three moves are needed but has not chosen the correct placement of the check.", "The chosen card puts move and conditional sample together inside each pass."],
        ["trials", "The selected card can produce both required outcomes.", "The selected card is incompatible with both traces.", "The selected card fits only one trial or the learner's observed check considers only one case.", "The selected card collects on 1 and 2 in the first trial and never in the second."],
      ),
      evidenceClaim: { demand: "recognition", note: "Selection supports comparison of supplied program cards. It does not show that the learner generated the program unaided." },
      adaptations: access(
        "Run each card with the star tiles, then reset and run the same card with no stars. Compare both logs against the goal.",
        "Try two strips: stars at 1 and 2, then none. Find a code card that fits both.",
        "Use two tile strips and the same three code cards. Track where a sample would be collected in both trials before selecting.",
        "Facilitator: offer large tactile star and blank tiles. Present the three code cards in screen order. Run each candidate on both boards on request, leaving the sample markers visible for the learner's final choice.",
        "All cards start when Start is pressed. Check means collect only on a star. The number 3× repeats the command or pair immediately after it. In trial 1 stars are at Tiles 1 and 2. In trial 2 there are no stars.",
      ),
    },

    // Grade 5: split a program goal into tasks and connect their results.
    {
      id: "coding-35-parts-instruction", title: "Give each part a result to pass on",
      skillId: PARTS, type: "narration", phase: "instruction", difficulty: "intro",
      tags: ["context:lost-and-found"],
      assetRefs: ["task-chain"],
      prompt: "Plan a program that reads lost-and-found item cards and shows a chart. One task sorts the cards into labeled piles. The next task counts each pile and passes category totals. A third task turns the totals into a chart. Draw an arrow when one task needs the result of another. Sorting comes before counting here because this counting task needs the labeled piles.",
      adaptations: access(
        "Read the goal first. Point to each task's result, then follow the arrow to the task that needs it. Notice which result has to be ready first.",
        "Sort cards. Count labeled piles. Show totals on a chart. Follow what each task hands to the next.",
        "Track the card piles, tally tokens and chart template on the model. Mark where the result of one box becomes the input to the next.",
        "Facilitator: set out large item cards, labeled trays, a tactile tally strip and an empty chart frame. Move from sorted trays to tallies to chart while pausing at each handoff. Invite the learner to request each handoff with their usual signal.",
      ),
    },
    {
      id: "coding-35-parts-guided", title: "Repair a missing handoff",
      skillId: PARTS, type: "multiple_choice", phase: "guided_practice", difficulty: "intro",
      tags: ["context:lost-and-found"],
      assetRefs: ["task-chain"],
      prompt: "The chart task is designed to take category totals as its input. It has the chart template and receives only labeled piles. What result must another part produce so the chart task can work?",
      choices: choices(2, "More labels", "A finished chart", "Category totals"),
      adaptations: access(
        "Find Build chart. Follow the arrow into it. Compare the result passed on that arrow with the three choices.",
        "The chart needs a number for each category. Pick what another task must pass.",
        "Match the chart's empty number spaces to the three possible handoffs. Choose the one whose values can fill those spaces.",
        "Facilitator: offer the tactile chart frame and three large handoff cards in screen order. Explore the empty height slots together. Let the learner choose a result that supplies the size for each category without placing the answer for them.",
      ),
    },
    {
      id: "coding-35-parts-independent", title: "Plan a hall-display vote",
      skillId: PARTS, type: "multiple_choice", phase: "independent_practice", difficulty: "core",
      tags: ["context:hall-display"],
      assetRefs: ["task-board"],
      prompt: "A display accepts one ballot per visitor, totals votes by color and names every color tied for first place. Collect produces a set of accepted ballots. Count uses that set to produce color totals. Report chooses all colors with the highest total. Which order respects both handoffs?",
      choices: choices(1, "Count→Report→Collect", "Collect→Count→Report", "Report→Collect→Count"),
      evidenceClaim: { demand: "recognition", note: "The learner selects a valid dependency order from supplied alternatives. Use the kiosk diagram to assess generation." },
      adaptations: access(
        "Put accepted ballots, color totals and tied winners in the result boxes. Match each result to the task that needs it. Then pick an order.",
        "Report needs totals. Count needs ballots. Pick a plan that has both ready in time.",
        "Use the ballot, tally and tied-winner cards. Trace what Count needs and what Report needs. Select a sequence that delivers both results in time.",
        "Facilitator: present large ballot, tally and winner symbols. Put the three candidate strips in display order. Let the learner follow or direct a pretend handoff on each strip, then select the one that passes both required results in time.",
        "Count needs accepted ballots. Report needs color totals to find all tied winners. Collect produces accepted ballots, and Count produces color totals.",
      ),
    },
    {
      id: "coding-35-parts-draw", title: "Make a plan another builder could follow",
      skillId: PARTS, type: "draw", phase: "independent_practice", difficulty: "core",
      tags: ["context:club-kiosk"],
      assetRefs: ["task-board"],
      prompt: "A club kiosk needs to show the times of two sessions, count how many of its fictional tickets were claimed for each session, and display a schedule with the counts. The schedule list already has Robot Sketch at 10:00 and Light Maze at 11:00. A separate stack of fictional claimed tickets reads Light Maze, Robot Sketch, Light Maze. Draw three task boxes, label each result, and draw arrows where a result is needed. Circle two tasks that can begin independently.",
      rubric: rubric(
        ["parts", "The plan accounts for times, per-session ticket counts and a combined display.", "The plan omits two outputs or has no usable task descriptions.", "Most outputs appear, but one task's result is missing or ambiguous.", "Each task has an observable result and the three results account for the goal."],
        ["connections", "The two source results feed the display and the source tasks can begin separately.", "Arrows do not match any required handoff.", "One source result is linked to the display or both are linked with an unnecessary prerequisite.", "Arrows show schedule and ticket counts feeding the display, with both source tasks identified as independently startable."],
      ),
      evidenceClaim: { demand: "independent_generation", note: "Score the learner's own diagram and the task results it communicates." },
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
        variants: {
          SUPPORTED: { prompt: "The club kiosk shows session times and the number of fictional tickets claimed for each. The schedule is Robot Sketch at 10:00 and Light Maze at 11:00. The ticket stack says Light Maze, Robot Sketch, Light Maze. Use three blank boxes. Give each task a result and draw a line only when a task needs that result. Circle which two can start before the other finishes.", responseMode: "drawing", supports: ["large blank task boxes", "read the fictional kiosk goal aloud on request"] },
        },
      },
    },
    {
      id: "coding-35-parts-check", title: "Find what can start now",
      skillId: PARTS, type: "tap", phase: "formative_check", difficulty: "core",
      tags: ["context:reading-display"],
      prompt: "A reading display has three tasks. A takes book totals from a separate count and makes a graph. B writes a heading using only the exhibit name. C counts book cards into totals. The book cards have not arrived, but the exhibit name is already available. Which task can finish now?",
      choices: choices(2, "A: graph", "C: count", "B: heading"),
      adaptations: access(
        "Mark that the book cards are unavailable. Check what A, B and C each need. Choose a task with everything it needs already available.",
        "No book cards yet. Graph needs totals. Count needs cards. Heading uses the exhibit name. Pick what can finish now.",
        "Place a missing marker beside the book cards. Trace which tasks need that input or a result made from it. Select a task whose material is available.",
        "Facilitator: offer tactile graph, count and heading cards in screen order. Leave the book-card tray empty but provide the exhibit-name card. Let the learner inspect the materials and select which task can finish with what is present.",
        "The graph needs book totals. Count needs book cards. The heading needs the exhibit name. Only the name is ready.",
      ),
    },
    {
      id: "coding-35-parts-reteach", title: "Draw arrows where work actually depends",
      skillId: PARTS, type: "narration", phase: "reteach", difficulty: "intro",
      tags: ["context:station-map"],
      assetRefs: ["task-board"],
      prompt: "One team makes a map showing station locations. Another writes a legend from the list of station symbols. The print layout needs both. Place the map and legend side by side with no arrow between them. Add one arrow from each to the layout. Those arrows tell the printer when it has enough to finish.",
      adaptations: access(
        "Ask what Map needs, then what Legend needs. Put a line to Print only when Print needs that result. Leave Map and Legend side by side.",
        "Map and legend can start together. Print needs both. Trace two arrows into Print.",
        "Place the map and legend cards side by side. Move each result to the print box when it is ready. Notice what happens while only one result has arrived.",
        "Facilitator: arrange two tactile source mats and a layout mat with two receiving spaces. Model passing each source result directly to the layout. Pause so the learner can request the next piece or identify an empty receiving space.",
      ),
    },
    {
      id: "coding-35-parts-transfer", title: "Troubleshoot a bird-count report",
      skillId: PARTS, type: "multiple_choice", phase: "transfer", difficulty: "stretch",
      tags: ["context:bird-count"],
      prompt: "A team builds a bird-count report. One part totals sightings by species, one part draws species icons from a supplied key, and one part combines totals with icons. The icons are ready, but there is no count result to hand to the report. Which small task should the team check first?",
      choices: choices(0, "Species totals", "Icon drawing", "Page heading"),
      adaptations: access(
        "Separate the icon result from the count result. Trace the empty count boxes back to the task that was supposed to fill them.",
        "Icons are ready. Count boxes are empty. Pick the task that supplies counts.",
        "Match the completed icon tile to its report space. Match the empty count slot to the task responsible for that result. Choose that task.",
        "Facilitator: use a tactile report mat with a filled icon slot and empty count slot. Offer tally, icon and heading cards in their displayed order. Let the learner inspect the open slot and choose a result to investigate.",
        "The bird report needs a species icon and a count for each species. The icons are ready, but there is no count result to hand over.",
      ),
    },
    {
      id: "coding-35-parts-summative", title: "Select a plan that completes the kiosk",
      skillId: PARTS, type: "tap", phase: "summative", difficulty: "core",
      tags: ["context:library-kiosk"],
      assetRefs: ["task-board"],
      prompt: "A library kiosk takes a fictional book category. It must show the right return shelf and one direction to that shelf. Task A matches category to shelf. Task B looks up a direction using the shelf. Task C displays both results. Choose the plan whose order supplies both results to the display.",
      choices: choices(1, "C, then A and B", "A, then B, then C", "B, then A, then C"),
      rubric: rubric(
        ["dependencies", "The selected plan passes a shelf result to the direction lookup.", "The chosen plan looks up directions before any shelf is known.", "The learner identifies the shelf result but chooses a plan that does not deliver it in time.", "The selected plan completes the shelf match before looking up its direction."],
        ["coverage", "The selected plan finishes with both requested outputs ready.", "The chosen plan displays before either result is ready.", "The plan delivers one result before display or its second result cannot be produced.", "The selected plan passes the known shelf and its direction to the final display."],
      ),
      evidenceClaim: { demand: "recognition", note: "The learner selects among supplied decompositions. Assess an original plan separately using the drawing task." },
      adaptations: access(
        "Look at the results needed by the display and direction tasks. Test both handoffs against the order cards.",
        "A gives shelf. B needs shelf and gives direction. C shows both. Choose a working order.",
        "Follow the category, shelf and direction cards through the task boxes. Choose the strip that passes both result cards to the display.",
        "Facilitator: prepare large task and result cards for category-to-shelf, shelf-to-direction and display. Lay the three candidate orders in screen order. Let the learner test each handoff using a distinct result token, then signal which strip supplies the final display.",
        "A finds the shelf for a book category. B needs that shelf to find a direction. C displays both the shelf and its direction.",
      ),
    },
  ],
};

export const coding35Fall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Queue",
  reviewedAt: DATE,
  standards: [ROUTE, PROGRAM, PARTS],
  releaseNotes: "Grades 3–5 lessons for route revision, event-driven loops with conditions, and decomposition. AI-authored candidate for curriculum owner review.",
});
