import { sealAuthoredPack } from "../digest.js";
import type { Activity, ContentPack, Rubric } from "../types.js";

const OPEN_SPACE = "aivo.physical-education.3.move-into-open-space";
const FITNESS = "shape.pe.s3.4";
const SEQUENCE = "shape.pe.s1.5";
const HANDS = "nhes.s1.5";
const DATE = "2026-11-07T00:00:00Z";

function choices(...options: [label: string, correct: boolean][]): NonNullable<Activity["choices"]> {
  return options.map(([label, correct], index) => ({ id: `option-${index + 1}`, label, correct }));
}

function access(
  context: string,
  supported: string,
  lowVerbal: string,
  nonVerbal: string,
  preSymbolic: string,
): NonNullable<Activity["adaptations"]> {
  const prompt = (instruction: string) => `${context} ${instruction}`;
  return {
    functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
    variants: {
      SUPPORTED: {
        prompt: prompt(supported),
        responseMode: "selection",
        supports: ["Present one step at a time.", "Leave the evidence in view during the response."],
      },
      LOW_VERBAL: {
        prompt: prompt(lowVerbal),
        responseMode: "selection",
        supports: ["Use the labels in the display.", "Accept a choice without speech."],
      },
      NON_VERBAL: {
        prompt: prompt(nonVerbal),
        responseMode: "selection",
        supports: ["Keep choices in stable positions.", "Use the learner’s chosen access signal."],
      },
      PRE_SYMBOLIC: {
        prompt: prompt(`Facilitator: ${preSymbolic}`),
        responseMode: "selection",
        supports: ["Offer large one-piece boards or cards.", "Pause equally for each choice and confirm the chosen signal."],
      },
    },
  };
}

type Criterion = [id: string, description: string, emerging: string, developing: string, secure: string];

function rubric(...criteria: [Criterion, Criterion]): Rubric {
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

function board(
  zones: readonly [string, string, string],
  occupied: readonly [number, number, number],
): string {
  const cells = zones.map((zone, i) => {
    const x = 17 + 117 * i;
    const symbols = Array.from({ length: occupied[i] }, (_, j) =>
      `<circle cx="${x + 29 + j * 25}" cy="75" r="8" fill="#69467a" stroke="#271c37" stroke-width="2"/>`,
    ).join("");
    return `<rect x="${x}" y="39" width="105" height="65" rx="5" fill="#edf2fb" stroke="#203950"/><text x="${x + 52}" y="28">${zone}</text>${symbols}`;
  }).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 374 139"><g font-family="sans-serif" font-size="14" text-anchor="middle" fill="#203950">${cells}<text x="187" y="125">Each circle represents one other player.</text></g></svg>`;
}

const draft: Omit<ContentPack, "review"> = {
  id: "pe-health-3-5-fall-2026",
  title: "Physical Education & Health · Grades 3–5 · Fall 2026",
  version: "1.0.0",
  schemaVersion: 1,
  subject: "pe_health",
  gradeBand: "3",
  skillGraphRefs: ["shape-pe-health-3-12", "k12w2-physical-education-k-8"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: DATE,
  defaultAdaptations: { extraThinkingTimeMs: 5000, forceSubtitles: true, reducedMotion: true },
  levelAdaptations: {
    STANDARD: {
      description: "Use maps, sequences, and short examples to make and explain choices. Model or try movements at a comfortable pace.",
      supports: ["screen and paper models", "choice of observation or adult-supervised movement"],
      responseModes: ["selection", "drawing"],
    },
    SUPPORTED: {
      description: "Work with one cue or comparison at a time. Use the same model and words throughout an activity.",
      supports: ["one step at a time", "blank diagrams for drawing routes and sequences"],
      responseModes: ["selection", "drawing"],
    },
    LOW_VERBAL: {
      description: "Use short prompts and visual cues to show which zone, move, or health action fits.",
      supports: ["brief option labels", "answers selected without speech"],
      responseModes: ["selection"],
    },
    NON_VERBAL: {
      description: "Use the learner’s established scan, gaze, or pointing method to make choices and direct models.",
      supports: ["stable option positions", "time to inspect one model at a time"],
      responseModes: ["selection", "pointing", "eye_gaze"],
    },
    PRE_SYMBOLIC: {
      description: "Use whole-object or raised picture boards to explore the same examples. The learner can signal the next action and an adult can carry it out on the model.",
      supports: ["large boards with no loose small pieces", "facilitator-led scan using the learner’s agreed response"],
      responseModes: ["selection", "gesture"],
    },
  },
  assets: [
    {
      id: "open-space-court",
      kind: "inline_svg",
      src: board(["Oak", "Pine", "Maple"], [2, 0, 1]),
      alt: "Three adjacent zones. Oak has two player circles, Pine has no player circles, and Maple has one player circle.",
    },
    {
      id: "open-space-switch",
      kind: "inline_svg",
      src: board(["Blue", "Gold", "Green"], [0, 1, 2]),
      alt: "Three adjacent zones. Blue has no player circles, Gold has one player circle, and Green has two player circles.",
    },
    {
      id: "movement-fitness-cards",
      kind: "inline_svg",
      src: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 450 122"><g font-family="sans-serif" text-anchor="middle" font-size="14" fill="#203950"><rect x="10" y="10" width="135" height="101" rx="8" fill="#e7f3ee" stroke="#294a46"/><rect x="157" y="10" width="135" height="101" rx="8" fill="#eceffa" stroke="#294a46"/><rect x="304" y="10" width="135" height="101" rx="8" fill="#f8eddd" stroke="#294a46"/><path d="M40 55h11l9-17 10 32 9-15h29M181 58h84m-77-13v26m69-26v26M329 64h24q16 0 23-21m-3 8l5-10 10 6" fill="none" stroke="#2e5a6e" stroke-width="3"/><text x="77" y="85">Steady movement</text><text x="77" y="103">Heart and lungs</text><text x="225" y="85">Gentle resistance</text><text x="225" y="103">Muscles</text><text x="371" y="85">Comfortable reach</text><text x="371" y="103">Ease of movement</text></g></svg>`,
      alt: "Three reference cards: steady movement uses heart and lungs; gentle resistance uses muscles; reaching comfortably practices ease of movement.",
    },
    {
      id: "travel-stop-send",
      kind: "inline_svg",
      src: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 390 140"><g fill="#1e3746" font-family="sans-serif" text-anchor="middle" font-size="14"><rect x="9" y="13" width="372" height="101" rx="12" fill="#ebf2f5" stroke="#1e3746"/><path d="M34 62h70m-12-9l12 9-12 9m67-9h64m-12-9l12 9-12 9m46-9h52m-12-9l12 9-12 9" stroke="#265d6b" fill="none" stroke-width="3"/><rect x="125" y="44" width="28" height="33" fill="#f6e4ca" stroke="#855322" stroke-width="2"/><circle cx="243" cy="62" r="8" fill="#854d78"/><rect x="330" y="38" width="25" height="48" fill="#bddece" stroke="#294a46" stroke-width="2"/><text x="56" y="97">Travel</text><text x="144" y="97">Stop zone</text><text x="257" y="97">Soft ball</text><text x="344" y="97">Target</text><text x="194" y="131">Move, steady, then send.</text></g></svg>`,
      alt: "Arrows mark a route from travel to a stop zone, then a soft ball and broad target. Caption: Move, steady, then send.",
    },
    {
      id: "contact-path",
      kind: "inline_svg",
      src: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 440 133"><g font-family="sans-serif" font-size="15" text-anchor="middle" fill="#23374d"><rect x="13" y="20" width="119" height="79" rx="8" fill="#e4eef7" stroke="#23374d"/><rect x="161" y="20" width="119" height="79" rx="8" fill="#f7efde" stroke="#23374d"/><rect x="309" y="20" width="119" height="79" rx="8" fill="#e6f3ed" stroke="#23374d"/><path d="M134 56h23m-7-5l7 5-7 5m133-5h23m-7-5l7 5-7 5" fill="none" stroke="#23374d" stroke-width="2"/><g fill="#70435c"><circle cx="55" cy="51" r="5"/><circle cx="72" cy="46" r="5"/><circle cx="89" cy="53" r="5"/><circle cx="214" cy="51" r="5"/><circle cx="231" cy="46" r="5"/><circle cx="368" cy="50" r="5"/></g><text x="72" y="82">Shared handle</text><text x="220" y="82">Hand</text><text x="368" y="82">Snack</text><text x="220" y="120">Dots stand for possible germs.</text></g></svg>`,
      alt: "Arrows connect a shared handle with three dots, a hand with two dots, and a snack with one dot. Dots represent possible germs in this model.",
    },
  ],
  activities: [
    // Grade 3: identify and direct a move into open space.
    {
      id: "vigor-35-space-model", skillId: OPEN_SPACE, title: "Make room for a pass",
      type: "narration", phase: "instruction", difficulty: "intro",
      prompt: "A teammate holding the ball needs somewhere clear to pass. In the map, each circle is another player. Oak has two players, Maple has one, and Pine is empty. Choosing Pine makes a new passing option. You can direct a game piece on the board without moving around the room.",
      assetRefs: ["open-space-court"], tags: ["context:practice-court", "representation:pictorial"],
      adaptations: access("Each circle in the court model represents another player.",
        "Find the occupied zones first. Compare them with empty Pine. Trace the passing option to Pine.",
        "Oak: two. Maple: one. Pine: empty. Trace or show the open zone.",
        "Explore the three zones, then direct a model player to empty Pine to offer a passing option.",
        "Present a wide raised court board. Trace its borders, then explore player bumps in Oak and Maple. Name Pine and demonstrate a game piece entering it. Accept the learner’s signal to replay."),
    },
    {
      id: "vigor-35-space-guide", skillId: OPEN_SPACE, title: "Choose the clear zone for a teammate",
      type: "match", phase: "guided_practice", difficulty: "core",
      prompt: "The practice game switches to this map. Each circle is a player. Start by checking which zones have players, then match the model teammate to a clear place to receive a pass.",
      choices: choices(["Gold zone", false], ["Green zone", false], ["Blue zone", true]),
      assetRefs: ["open-space-switch"], tags: ["context:practice-court"],
      adaptations: access("Each circle on the new map represents another player.",
        "Check one zone at a time. Choose an unoccupied zone to receive the pass.",
        "Find a zone with no player. Match the teammate to it.",
        "Compare the marked zones. Select where a new receiver can move without joining the cluster.",
        "Offer three broad textured zones with fixed raised player circles. Name each zone and let the learner explore all three. Scan Gold, Green, and Blue in that order and move the model to the chosen zone."),
    },
    {
      id: "vigor-35-space-practice", skillId: OPEN_SPACE, title: "Direct a model receiver",
      type: "tap", phase: "independent_practice", difficulty: "core",
      prompt: "The model receiver starts in the middle. A teammate is ready to pass. Two defenders are in the middle and one is on the left. Nobody is on the right. Choose where the receiver should move to open a passing option.",
      choices: choices(["Right", true], ["Middle", false], ["Left", false]),
      tags: ["context:middle-start"],
      adaptations: access("Receiver starts in the middle. Defenders: middle two, left one, right zero. A teammate is ready to pass.",
        "Choose the receiver’s new position. Direct a model receiver there if a board is available.",
        "Pick where the receiver should go for a pass.",
        "Scan the three destinations. Select where to move the model receiver.",
        "Provide a large three-zone board with fixed defender marks. Put the receiver at the middle start marker. Scan Right, Middle, and Left, then move the receiver exactly where the learner indicates."),
    },
    {
      id: "vigor-35-space-check", skillId: OPEN_SPACE, title: "Update a choice when players move",
      type: "multiple_choice", phase: "formative_check", difficulty: "core",
      prompt: "Your teammate is ready to pass. The model’s north zone was empty, but a defender just moved into it. The west zone has one defender and the east zone has none. Choose a zone for a receiver now.",
      choices: choices(["North", false], ["East", true], ["West", false]),
      tags: ["context:defender-moved"],
      adaptations: access("A teammate is ready to pass. A defender just entered North. West has one defender; East has zero.",
        "Use the new positions. Pick a destination for the receiver.",
        "Players moved. Pick the receiver’s zone now.",
        "Inspect the current zones and select a new position for the receiver.",
        "On a wide three-zone board, show a defender entering North. Identify the current North, East, and West positions, then scan those three choices neutrally."),
    },
    {
      id: "vigor-35-space-reteach", skillId: OPEN_SPACE, title: "Separate an empty zone from a less crowded zone",
      type: "tap", phase: "reteach", difficulty: "intro",
      prompt: "A zone with one player has more room than a zone with two, but it is still occupied. On this map, check the number of player circles before directing the receiver. Which zone has zero players?",
      choices: choices(["Oak", false], ["Maple", false], ["Pine", true]),
      assetRefs: ["open-space-court"], tags: ["context:practice-court"],
      adaptations: access("One circle stands for one player. A clear zone has zero circles.",
        "Check all three zones from the map. Then select the clear destination.",
        "Find the zone with no circles.",
        "Compare the player marks in each zone. Select the clear zone.",
        "Let the learner explore a raised zone containing one player mark before returning to the whole court. Scan Oak, Maple, and Pine and move the model to the learner’s choice."),
    },
    {
      id: "vigor-35-space-transfer", skillId: OPEN_SPACE, title: "Find an open station in a rolling game",
      type: "multiple_choice", phase: "transfer", difficulty: "stretch",
      prompt: "In a tabletop rolling game, the receiver must reach a free station with a clear route. The bell station is occupied. The flag station is empty, but a barrier blocks its route. The star station is empty and its route is clear. Where should you direct the model receiver?",
      choices: choices(["Star station", true], ["Bell station", false], ["Flag station", false]),
      tags: ["context:tabletop-rolling"],
      adaptations: access("Bell is occupied. Flag is empty with a blocked route. Star is empty with a clear route.",
        "Check the destination and its route. Choose a free station with a clear route.",
        "Choose a free station the receiver can reach.",
        "Scan the three stations. Select an unoccupied destination with no barrier in its route.",
        "Model each station on a large board with a fixed mark for a person or barrier where needed. Let the learner inspect routes. Scan Star, Bell, and Flag, then direct the model where indicated."),
    },
    {
      id: "vigor-35-space-summative", skillId: OPEN_SPACE, title: "Send a receiver to a reachable open zone",
      type: "multiple_choice", phase: "summative", difficulty: "core",
      prompt: "In a new keep-away model, Red is empty with a clear route. Silver is empty behind a boundary. Purple has one defender and a clear route. Choose a zone the receiver can move into to give a teammate a passing option.",
      choices: choices(["Purple", false], ["Red", true], ["Silver", false]),
      tags: ["context:keep-away-final"],
      rubric: rubric(
        ["open-destination", "Select a destination with no defender.", "Chooses the zone occupied by a defender.", "Identifies that a zone should be empty but leaves the choice unconfirmed.", "Selects an empty zone."],
        ["clear-route", "Select an open zone that can be reached by the receiver.", "Selects an unreachable zone behind the boundary.", "Selects a clear route to an occupied zone.", "Selects the clear route to the empty Red zone."]),
      adaptations: access("Red is empty with a clear route. Silver is empty behind a boundary. Purple has one defender and a clear route.",
        "Choose the receiver’s destination for a new passing option.",
        "Pick a clear route to a free zone.",
        "Inspect each zone and its route. Select where to direct the receiver.",
        "On a wide board, add the boundary and defender using different fixed textures. Provide neutral descriptions and scan Purple, Red, and Silver. Let the learner direct the model without a demonstration of this answer."),
    },
    // Grade 4: choose and model participation in fitness-related activities.
    {
      id: "vigor-35-fitness-model", skillId: FITNESS, title: "Match a move to its purpose",
      type: "narration", phase: "instruction", difficulty: "intro",
      prompt: "Read the fitness cards. Steady movement, such as a comfortable walk or roll, can give the heart and lungs practice working during activity. Gentle resistance makes muscles work. Moving a joint through a comfortable range can help you practice reaching. Different activities can serve more than one purpose.",
      assetRefs: ["movement-fitness-cards"], tags: ["context:fitness-cards", "representation:pictorial"],
      adaptations: access("The cards pair steady movement with heart and lungs, resistance with muscles, and comfortable reaching with ease of movement.",
        "Explore one card at a time. Give or show an example that fits each purpose.",
        "Read each move and its purpose. Trace the pair.",
        "Inspect the three cards. Direct a model to show one movement or replay a demonstration.",
        "Show three broad cards with distinct tactile cues for a steady path, light resistance, and an easy reach. Model one comfortable motion on each; allow the learner to select one to revisit."),
    },
    {
      id: "vigor-35-fitness-guide", skillId: FITNESS, title: "Read the fitness station plan",
      type: "match", phase: "guided_practice", difficulty: "core",
      prompt: "An activity station calls for gentle resistance. Resistance means the muscles work against a push or a pull. Use the cards to match that station to its main purpose.",
      choices: choices(["Heart and lungs", false], ["Muscles", true], ["Ease of movement", false]),
      assetRefs: ["movement-fitness-cards"], tags: ["context:station-practice"],
      adaptations: access("The station uses gentle resistance, a push or pull that makes muscles work.",
        "Find the resistance card. Select the purpose named on it.",
        "Resistance station. Match its purpose.",
        "Locate the resistance card, then select its matching purpose.",
        "Show the three large fitness cards and identify the resistance card by its name and texture. Scan Heart and lungs, Muscles, and Ease of movement."),
    },
    {
      id: "vigor-35-fitness-practice", skillId: FITNESS, title: "Choose an accessible steady activity",
      type: "tap", phase: "independent_practice", difficulty: "core",
      prompt: "A class station asks for a steady movement that uses the heart and lungs. Which plan fits? You may direct the model or, with the supervising adult, try a movement already approved for you at your own pace.",
      choices: choices(["One easy reach", false], ["Steady walk/roll", true], ["One still pose", false]),
      tags: ["context:steady-station"],
      evidenceClaim: { demand: "recognition", note: "The digital response shows selection of a fitting activity. An adult observes any participation separately." },
      adaptations: access("This station calls for steady movement that uses the heart and lungs. You may direct a model.",
        "Compare the plans. Choose one that gives steady movement and try it only with adult supervision if it is already approved for you.",
        "Pick a steady move for this station.",
        "Select an option to direct the model. The model can move at its own pace.",
        "Show three large cards for one reach, a steady walk or roll, and a still pose, in that order. Scan the cards and show the selected action on the model. Offer the learner a pause at any time."),
    },
    {
      id: "vigor-35-fitness-check", skillId: FITNESS, title: "Identify what a reach station practices",
      type: "multiple_choice", phase: "formative_check", difficulty: "core",
      prompt: "A model player slowly reaches forward and returns to the start a few times. The player chooses a comfortable reach and uses no weight. Which purpose best fits this station?",
      choices: choices(["Easier reach", true], ["Faster turns", false], ["Heavier lifts", false]),
      tags: ["context:reach-station"],
      adaptations: access("A player slowly reaches forward and returns several times with no weight and a comfortable range.",
        "Compare what the player does with the purposes listed. Pick the best fit.",
        "Slow, comfortable reach. Pick the station’s purpose.",
        "Scan the descriptions and select the purpose that matches this movement.",
        "Show a raised start marker and a near reach marker on a large board. Demonstrate the model’s travel between them. Scan the three station purposes without emphasis."),
    },
    {
      id: "vigor-35-fitness-reteach", skillId: FITNESS, title: "Separate steady movement from resistance",
      type: "tap", phase: "reteach", difficulty: "intro",
      prompt: "Look at the fitness cards. If you choose a steady walk or roll, the movement asks the heart and lungs to work over time. If you press gently against a fixed pad, the muscles work against resistance. Which card matches the press?",
      choices: choices(["Steady movement", false], ["Comfortable reach", false], ["Gentle resistance", true]),
      assetRefs: ["movement-fitness-cards"], tags: ["context:fitness-cards"],
      adaptations: access("The example compares a steady walk or roll with a gentle press against a fixed pad.",
        "Read the steady and resistance cards. Match the press to its card.",
        "Which card matches a gentle press against a pad?",
        "Inspect the comparison. Select the activity card for the press.",
        "Use the raised path to model a steady roll. Use a fixed pad on the board to model a gentle press. Scan Steady movement, Comfortable reach, and Gentle resistance."),
    },
    {
      id: "vigor-35-fitness-transfer", skillId: FITNESS, title: "Adapt the steady station in a small space",
      type: "multiple_choice", phase: "transfer", difficulty: "stretch",
      prompt: "The usual walking lane is closed. The teacher has approved slow seated arm movements for this fictional group. The goal stays the same: a steady movement each participant can do at their own pace. Which plan keeps that goal?",
      choices: choices(["One quick reach", false], ["Repeat at own pace", true], ["Hold arms still", false]),
      tags: ["context:small-space-station"],
      adaptations: access("The walking lane is closed. The teacher has approved slow seated arm movements for this fictional group.",
        "Choose the plan that keeps movement steady and gives each person control of pace.",
        "Pick a steady way to move at your own pace.",
        "Select the plan that keeps the station’s steady-movement goal.",
        "Represent the closed lane and a stationary activity station on a large model. Scan One quick reach, Repeat at own pace, and Hold arms still. Show the selected plan on the model."),
    },
    {
      id: "vigor-35-fitness-summative", skillId: FITNESS, title: "Read a class fitness log",
      type: "multiple_choice", phase: "summative", difficulty: "core",
      prompt: "A model class logged two approved activities: a steady walk or roll, then a gentle push against a pad. For each, choose its main purpose. Options list the steady activity first and the push second. In the choices, heart means heart and lungs.",
      choices: choices(["Heart, muscles", true], ["Muscles, heart", false], ["Reach, muscles", false], ["Heart, reach", false]),
      tags: ["context:class-fitness-log"],
      rubric: rubric(
        ["steady-purpose", "Identify the purpose of steady activity in this log.", "Assigns steady activity only to reach.", "Associates the two activities with fitness but reverses their purposes.", "Selects heart and lungs for the steady activity."],
        ["resistance-purpose", "Identify the purpose of the gentle pad push.", "Selects reach as the purpose of the pad push.", "Identifies muscle work as a purpose but assigns it to the wrong activity.", "Selects muscle work for the pad push."]),
      adaptations: access("The class tried a steady walk or roll, then a gentle pad push. Options list the steady activity first and the push second. Heart stands for heart and lungs.",
        "Match each activity to its main purpose. Choose the full pair in order.",
        "Pick both purposes in the same order as the activities.",
        "Compare the two actions in order. Select a pair that matches both.",
        "Model each action separately with a fixed path and pad. Let the learner explore without naming either purpose. Scan all four pairs in order."),
    },
    // Grade 5: connect travel and object control into one sequence.
    {
      id: "vigor-35-sequence-model", skillId: SEQUENCE, title: "Travel, get steady, then send",
      type: "narration", phase: "instruction", difficulty: "intro",
      prompt: "The route model links travel with sending a soft ball. The player travels to a marked zone, gets steady there, then sends toward a broad target when the lane is clear. A teacher-led example might use a run and a small jump, then a steady landing before a soft throw. An adapted route can use a roll, a stable pause, and a push or slide. Direct the model if you prefer.",
      assetRefs: ["travel-stop-send"], tags: ["context:move-and-send", "representation:pictorial"],
      adaptations: access("The route links travel, a steady stop, and sending a soft object toward a broad target.",
        "Trace all three parts. Pause at the stop zone before showing the object move.",
        "Move, get steady, then send. Trace the route or direct a model.",
        "Inspect the three cues. Direct a model in order from travel to stop to send.",
        "Use a large relief route with a rough stop zone and distinct fixed ball and target symbols. Demonstrate the three parts at a steady pace. Offer a choice of which part to replay."),
    },
    {
      id: "vigor-35-sequence-guide", skillId: SEQUENCE, title: "Match the stop zone to its action",
      type: "match", phase: "guided_practice", difficulty: "core",
      prompt: "Trace the route. A model player has reached the marked stop zone and is still moving. Match this zone with the next action before the player sends the ball.",
      choices: choices(["Get steady", true], ["Send while moving", false], ["Skip the stop", false]),
      assetRefs: ["travel-stop-send"], tags: ["context:move-and-send"],
      adaptations: access("The player reaches the marked stop zone but is still moving.",
        "Find the stop zone. Match it to what the player does before sending.",
        "At the stop zone. Which action comes next?",
        "Inspect the stop cue on the route. Select the model player’s next action.",
        "Use a broad raised route. Move the model to the stop patch without sending the ball. Scan Get steady, Send while moving, and Skip the stop, then carry out the chosen action on the model."),
    },
    {
      id: "vigor-35-sequence-practice", skillId: SEQUENCE, title: "Choose a complete movement sequence",
      type: "tap", phase: "independent_practice", difficulty: "core",
      prompt: "A tabletop station uses three actions: slide a soft object to a clear target, travel to the marker, and stop. The object starts at the marker. The player needs to be steady for a controlled slide. Pick the sequence to model.",
      choices: choices(["Slide, move, stop", false], ["Move, slide, stop", false], ["Move, stop, slide", true]),
      tags: ["context:tabletop-slide"],
      evidenceClaim: { demand: "recognition", note: "Selecting a sequence shows recognition of movement order. It does not demonstrate the learner’s motor execution." },
      adaptations: access("A soft object is at the marker. The player starts away from it and needs a steady position for a controlled slide.",
        "Check where the object starts and what the player needs before sliding it. Pick a sequence.",
        "The slide needs a steady player. Pick the order.",
        "Scan the three action sequences and select one that fits the station.",
        "Show the three candidate sequences as large strips. Read them in the displayed order at an even pace. After the learner selects a strip, carry out its steps on the tabletop model."),
    },
    {
      id: "vigor-35-sequence-draw", skillId: SEQUENCE, title: "Sketch a route from travel to target",
      type: "draw", phase: "independent_practice", difficulty: "stretch",
      prompt: "Draw a movement route for a tabletop game. Show where the player starts, where the player gets steady, and where the soft ball goes. Use arrows or numbers to show when the player moves and when the object moves.",
      tags: ["context:design-a-route"],
      evidenceClaim: { demand: "independent_generation", note: "The drawing shows sequence planning and cue placement. Observe any physical execution separately." },
      rubric: rubric(
        ["player-path", "Show where the player starts and where the player gets steady.", "Omits the player route or stop zone.", "Shows both positions but leaves their order unclear.", "Connects the start to a distinct stop zone in the correct order."],
        ["object-path", "Show the send as a separate action after the stable pause.", "Omits the object path or target.", "Shows an object path but leaves its timing unclear.", "Shows the soft object moving to the target after the player reaches the stop zone."]),
      adaptations: {
        functioningLevels: ["STANDARD", "SUPPORTED"],
        variants: {
          SUPPORTED: {
            prompt: "In a blank sketch, add a starting place, a stop zone, and a target. Draw an arrow for the player’s movement and a separate arrow for the soft ball’s movement. Show what happens first and next.",
            responseMode: "drawing",
            supports: ["Offer a blank page or plain frame.", "Accept marks or labels that make the same order clear."],
          },
        },
      },
    },
    {
      id: "vigor-35-sequence-check", skillId: SEQUENCE, title: "Read a coach’s transition cue",
      type: "multiple_choice", phase: "formative_check", difficulty: "core",
      prompt: "In a teacher-led example, a player travels to the line and lands after a small jump. The target lane is clear, but the player is still settling from the landing. When should the player send the soft ball?",
      choices: choices(["During the landing", false], ["Once steady", true], ["Before the jump", false]),
      tags: ["context:coach-transition"],
      adaptations: access("In a teacher-led example, a player travels to the line and lands after a small jump. The target lane is clear, but the player is still settling. The player will send a soft ball.",
        "Think about the transition from landing to sending. Select the appropriate moment.",
        "The player is still settling after landing. Pick when to send.",
        "Inspect the three timing choices. Select the moment that keeps the send controlled.",
        "Show three full-width event cards for landing, a stable position, and before jumping. Scan them in the option order. Keep this a model exercise."),
    },
    {
      id: "vigor-35-sequence-reteach", skillId: SEQUENCE, title: "Break a quick sequence into three cues",
      type: "tap", phase: "reteach", difficulty: "intro",
      prompt: "Follow the route: travel, stop and get steady, then send. The stop is a short transition between the player’s movement and the ball’s movement. Which part of the diagram represents that transition?",
      choices: choices(["Start of travel", false], ["Broad target", false], ["Stop zone", true]),
      assetRefs: ["travel-stop-send"], tags: ["context:move-and-send"],
      adaptations: access("A model player travels, pauses to get steady, then sends the ball.",
        "Trace the two different movements. Identify where the player pauses between them.",
        "Find where the player gets steady before sending.",
        "Trace from travel to target. Select where the player pauses.",
        "Model travel and sending separately. Let the learner feel the stop patch between them. Scan Start of travel, Broad target, and Stop zone and replay the selected part."),
    },
    {
      id: "vigor-35-sequence-transfer", skillId: SEQUENCE, title: "Keep the transition in a different game",
      type: "multiple_choice", phase: "transfer", difficulty: "stretch",
      prompt: "In tabletop bowling, the player piece starts with a soft ball at a tray away from the ramp. Move means take the player piece and ball to the ramp marker. Wait means pause until a crossing player clears the lane. Send means release the ball down the ramp from the marker. Choose the sequence that brings the ball to the ramp and sends it when the lane is clear.",
      choices: choices(["Move, wait, send", true], ["Wait, send, move", false], ["Move, send, wait", false]),
      tags: ["context:tabletop-ramp"],
      adaptations: access("In tabletop bowling, the player piece and soft ball start at a tray away from the ramp. Move takes both to the ramp marker. Wait lets a crossing player clear the lane. Send releases the ball down the ramp from the marker.",
        "Check where the player and ball start and when the lane clears. Choose a sequence that gets to the ramp and sends into a clear lane.",
        "Pick an order that reaches the ramp and sends into a clear lane.",
        "Compare the three orders. Select one that guides the player and ball to the ramp and sends after the lane clears.",
        "Use a wide raised board with a start tray, travel path, ramp marker, and fixed crossing symbol. Name all four parts. Scan the three candidate sequences without acting them out. After the learner chooses, carry out that order on the model."),
    },
    {
      id: "vigor-35-sequence-summative", skillId: SEQUENCE, title: "Choose a safe order for a new station",
      type: "multiple_choice", phase: "summative", difficulty: "core",
      prompt: "The model station uses three cues. Move means travel to the marker. Steady means settle at the marker and check the lane. Send means roll a soft ball to the target after the lane clears. Which order joins the two moves with the intended transition?",
      choices: choices(["Steady, send, move", false], ["Move, steady, send", true], ["Move, send, steady", false]),
      tags: ["context:roll-to-target-final"],
      rubric: rubric(
        ["travel-before-send", "Order the two movement parts.", "Places the roll before traveling to the marker.", "Shows travel before the roll but leaves the next step unconfirmed.", "Selects travel before the roll in a complete sequence."],
        ["steady-transition", "Place a stable pause and lane check between travel and sending.", "Places the stable pause after the roll.", "Includes a pause but places it before travel.", "Places the steady and lane-check cue after travel and before the roll."]),
      adaptations: access("Move means travel to the marker. Steady means settle at the marker and check the lane. Send means roll the soft ball after the lane clears.",
        "Select the order that joins travel with the roll using a steady transition.",
        "Pick the order with the steady cue in the right place.",
        "Inspect the three orders and choose the sequence that fits the station cues.",
        "Identify the three cue shapes on a large board, then offer all candidate strips in the same order as the screen. Scan them without acting out any sequence before the response."),
    },
    // Grade 5 health: connect a hygiene behavior to reduced opportunity for spread.
    {
      id: "vigor-35-hands-model", skillId: HANDS, title: "Trace a possible path from a handle to food",
      type: "narration", phase: "instruction", difficulty: "intro",
      prompt: "In this diagram, dots stand for possible germs. A hand touches a shared handle and later touches food. Some germs can move along that path even when the hand looks clean. Washing hands with soap and water before handling food removes germs from hands and can reduce what passes to the food. The dots show one possible path. They do not predict how many germs transfer.",
      assetRefs: ["contact-path"], tags: ["context:shared-handle-model", "representation:pictorial"],
      adaptations: access("Dots stand for possible germs. The arrows show contact from handle to hand and from hand to snack.",
        "Trace the two contacts one at a time. Show where a soap-and-water wash could reduce germs on the hand before it touches food.",
        "Handle to hand to snack. Washing with soap and water before touching food removes germs from hands.",
        "Inspect the two arrows. Direct a model wash after the first contact and before the second.",
        "Use large fixed relief boards for handle, hand, and food. Trace the arrows one at a time. Model washing the hand between the two contacts and let the learner signal which part to replay. Use only the diagram or tactile model."),
    },
    {
      id: "vigor-35-hands-guide", skillId: HANDS, title: "Match an arrow to a contact",
      type: "match", phase: "guided_practice", difficulty: "core",
      prompt: "Find the hand in the middle of the diagram. Follow the arrow that starts at the hand. Match that arrow to the contact it shows.",
      choices: choices(["Hand touches snack", true], ["Hand touches floor", false], ["Snack touches door", false]),
      assetRefs: ["contact-path"], tags: ["context:shared-handle-model"],
      adaptations: access("The diagram shows a shared handle, a hand, and a snack. The hand is in the middle.",
        "Follow only the arrow that starts at the hand. Select the contact that it shows.",
        "Follow the arrow from the hand. Pick its contact.",
        "Locate the hand. Inspect where its outgoing arrow ends and select the matching contact.",
        "Use three large relief panels with raised arrows. Let the learner follow the arrow leaving the hand. Scan Hand touches snack, Hand touches floor, and Snack touches door."),
    },
    {
      id: "vigor-35-hands-practice", skillId: HANDS, title: "Find the useful time to wash",
      type: "tap", phase: "independent_practice", difficulty: "core",
      prompt: "In a story, Leo uses the bathroom and then helps set out sandwiches. A sink with soap and water is available. When can one wash reduce transfer from the first activity to the food?",
      choices: choices(["Before bathroom", false], ["Between both steps", true], ["After food setup", false]),
      tags: ["context:sandwich-setup"],
      adaptations: access("Leo uses the bathroom, then helps set out sandwiches. A sink with soap and water is available.",
        "Choose where washing would reduce what can pass from the first step to the food.",
        "Where should the wash go to reduce transfer to food?",
        "Scan the three places in the sequence. Select where washing can change what reaches the food.",
        "Offer a broad bathroom-to-food timeline with three wash positions. Scan Before bathroom, Between both steps, and After food setup, then mark the learner’s selected position."),
    },
    {
      id: "vigor-35-hands-check", skillId: HANDS, title: "Distinguish appearance from possible transfer",
      type: "multiple_choice", phase: "formative_check", difficulty: "core",
      prompt: "Mina handles a shared ball. Her hands look clean, and she is about to eat a snack. Which statement best explains why washing her hands with soap and water before eating can help?",
      choices: choices(["Unseen germs", true], ["Clean look = safe", false], ["Wash cleans snack", false]),
      tags: ["context:ball-and-snack"],
      adaptations: access("Mina handles a shared ball. Her hands look clean. She will eat a snack next. Wash means wash hands with soap and water.",
        "Choose the explanation that fits a wash before eating.",
        "Hands look clean. Why can washing help before eating?",
        "Select an explanation of how the wash may affect what reaches the snack.",
        "Provide two large cards for shared ball and snack. Describe the clean-looking hands without drawing dots. Read all explanations and wait for a selection."),
    },
    {
      id: "vigor-35-hands-reteach", skillId: HANDS, title: "Separate a handwash from a food change",
      type: "tap", phase: "reteach", difficulty: "intro",
      prompt: "Trace the example from handle to hand to snack. A wash with soap and water removes germs from hands. In the model, which part does the wash act on directly?",
      choices: choices(["Snack", false], ["Shared handle", false], ["Hand", true]),
      assetRefs: ["contact-path"], tags: ["context:shared-handle-model"],
      adaptations: access("The model shows handle, hand, then snack. Washing changes the surface being washed.",
        "Track one arrow at a time. Select the surface receiving the wash in this example.",
        "Which part gets washed before the snack?",
        "Inspect the model. Select the surface the handwash acts on.",
        "Use three large relief panels and replay the contact route. Model a soap-and-water wash on a separate hand outline, then scan Snack, Shared handle, and Hand."),
    },
    {
      id: "vigor-35-hands-transfer", skillId: HANDS, title: "Reduce transfer during a class cooking activity",
      type: "multiple_choice", phase: "transfer", difficulty: "stretch",
      prompt: "In a classroom cooking story, Jo washes hands with soap and water and then moves a shared recycling bin. Jo’s next task is to put fruit pieces on plates. A sink is still available. In the options, Wash means wash hands with soap and water. Which action would reduce what can pass from the bin to the fruit?",
      choices: choices(["Wash before fruit", true], ["Wash after fruit", false], ["Check for dirt", false]),
      tags: ["context:class-cooking"],
      adaptations: access("Jo washed hands, moved a shared recycling bin, then plans to put fruit on plates. A sink is available. Wash means wash hands with soap and water.",
        "Notice what Jo touched since the first wash. Choose an action that reduces transfer to fruit.",
        "Choose an action before the fruit is served.",
        "Inspect the contact order. Select a next action that can reduce transfer to the fruit.",
        "Offer three large event cards for first wash, bin, and fruit. Let the learner explore the order, then scan the three next actions without placing another wash cue."),
    },
    {
      id: "vigor-35-hands-summative", skillId: HANDS, title: "Choose a health action and a reason",
      type: "multiple_choice", phase: "summative", difficulty: "core",
      prompt: "A student uses shared art supplies before helping serve snack. Which plan includes a helpful action and an accurate reason? In the options, Wash means wash with soap and water before serving, and Look means check the appearance of the hands.",
      choices: choices(["Wash: fewer germs", true], ["Wash: no risk left", false], ["Look: clean = safe", false]),
      tags: ["context:art-and-snack-final"],
      rubric: rubric(
        ["wash-action", "Choose a wash with soap and water before serving food.", "Uses appearance as the only check.", "Indicates a wash without confirming that it happens before food.", "Selects an option that washes before serving food."],
        ["accurate-effect", "Recognize that washing removes germs and reduces transfer without eliminating risk.", "Treats a clean appearance as proof of no germs.", "Recognizes washing as useful but claims it removes all risk.", "Selects that washing removes germs and can reduce transfer."]),
      adaptations: access("A student uses shared art supplies and will help serve snack. Choose an action and reason. Wash means wash with soap and water before serving. Look means check the appearance of the hands.",
        "Check each reason as well as the action. Choose the pair that fits.",
        "Pick an action and a reason that both fit.",
        "Inspect each action and reason as one pair. Select the pair that explains what changes.",
        "Present large picture cards for art, hand, and food. Read each action-and-reason pair in option order. Avoid presenting a completed example before the learner responds."),
    },
  ],
};

// This candidate seal binds the content. Curriculum owners record approval
// on the pull request before merge. Hand hygiene reference: CDC, About Hand
// Hygiene in Schools and Early Care and Education Settings.
// https://www.cdc.gov/clean-hands/prevention/about-hand-hygiene-in-schools-and-early-care-and-education-settings.html
export const peHealth35Fall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Queue",
  reviewedAt: DATE,
  standards: [OPEN_SPACE, FITNESS, SEQUENCE, HANDS],
  releaseNotes: "AI-authored candidate for curriculum-owner review. Four Grades 3–5 sequences cover open-space choices, fitness-related activities, movement transitions, and hand hygiene.",
});
