/** Pixel Grades 9–12. Synthetic examples, pending curriculum-owner review. */
import { sealAuthoredPack } from "../digest.js";
import type { Activity, Asset, ContentPack, Rubric } from "../types.js";

const DATA = "csta.3A-AP-15";
const MODULES = "csta.3A-AP-17";
const STRUCTURES = "csta.3B-AP-12";
const EFFICIENCY = "csta.3B-AP-15";
const DATE = "2026-11-07T00:00:00Z";
const LEVELS = ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"] as const;

type Criterion = [id: string, description: string, emerging: string, developing: string, secure: string];
type Access = [supported: string, lowVerbal: string, nonVerbal: string, preSymbolic: string];
type Item = Pick<Activity, "title" | "skillId" | "type" | "difficulty" | "phase" | "assetRefs" | "evidenceClaim" | "rubric">;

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

function choices(key: 0 | 1 | 2, labels: [string, string, string]): Activity["choices"] {
  return labels.map((label, index) => ({ id: `choice-${index + 1}`, label, correct: index === key }));
}

function task(
  id: string,
  context: string,
  item: Item,
  source: string,
  question: string,
  cues: Access,
  response?: { key: 0 | 1 | 2; labels: [string, string, string] },
): Activity {
  const [supported, lowVerbal, nonVerbal, preSymbolic] = cues;
  const withSource = (cue: string) => item.type === "narration"
    ? `${source}\n\n${question}\n\n${cue}`
    : `${source}\n\n${cue}`;
  const makes = item.type === "draw";
  return {
    ...item,
    id: `coding-hs-${id}`,
    tags: [`context:${context}`],
    prompt: `${source}\n\n${question}`,
    ...(response && {
      choices: choices(response.key, response.labels),
      evidenceClaim: {
        demand: "recognition",
        note: "Score the selected trace, interface, or plan. Use the separate design task to assess independently constructed work.",
      },
    }),
    adaptations: {
      functioningLevels: [...LEVELS],
      variants: {
        SUPPORTED: { prompt: withSource(supported), responseMode: makes ? "drawing" : "selection", supports: ["keep all test data visible", "revisit one operation at a time"] },
        LOW_VERBAL: { prompt: withSource(lowVerbal), responseMode: makes ? "manipulation" : "selection", supports: ["pair names with fixed cards", "accept an arranged trace or selection without speech"] },
        NON_VERBAL: { prompt: withSource(nonVerbal), responseMode: makes ? "manipulation" : "selection", supports: ["use fixed positions and established pointing, gaze, or switch signals", "record only learner-directed placements or selections"] },
        PRE_SYMBOLIC: { prompt: withSource(`Facilitator: ${preSymbolic}`), responseMode: makes ? "manipulation" : "selection", supports: ["use broad tactile boards and safely sized one-piece cards", "pause for each intentional signal and offer a reset"] },
      },
    },
  };
}

function board(id: string, title: string, headers: readonly string[], rows: readonly (readonly string[])[], alt: string): Asset {
  const width = 400;
  const height = 70 + 29 * rows.length;
  const step = 376 / headers.length;
  const lines = [headers, ...rows].map((row, index) => {
    const y = 36 + 29 * index;
    const fill = index === 0 ? "#e2edf5" : "#f6f8f8";
    const cells = row.map((value, col) => `<text x="${12 + step * (col + 0.5)}" y="${y + 19}">${value}</text>`).join("");
    return `<rect x="12" y="${y}" width="376" height="29" fill="${fill}" stroke="#597183"/>${cells}`;
  }).join("");
  const dividers = headers.slice(1).map((_, index) => `<path d="M${12 + step * (index + 1)} 36V${height - 5}" stroke="#597183"/>`).join("");
  return {
    id,
    kind: "inline_svg",
    src: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}"><g fill="#20364b" font-family="sans-serif" text-anchor="middle" font-size="14"><text x="200" y="23" font-size="17" font-weight="bold">${title}</text>${lines}${dividers}</g></svg>`,
    alt,
  };
}

const assets: Asset[] = [
  board("station-events", "Station updates in arrival order", ["Arrival", "Station ID", "State"], [
    ["1", "H7", "READY"], ["2", "J2", "HOLD"], ["3", "H7", "HOLD"], ["4", "K4", "READY"],
  ], "A four-row table in arrival order: H7 READY, J2 HOLD, H7 HOLD, K4 READY."),
  board("module-contracts", "Tool inventory module contracts", ["Module", "Input", "Output"], [
    ["Parse", "Text line", "Record or error"], ["Validate", "Parsed record", "Record or error"], ["Format", "Valid record", "Display row"],
  ], "Three module contracts: Parse receives text and returns a record or error. Validate receives a parsed record and returns that record as valid or an error. Format receives a valid record and returns a display row."),
  board("operation-map", "Compare which action each structure serves", ["Structure", "Operation", "Rule"], [
    ["Queue", "Remove next", "First in, first out"], ["Stack", "Undo latest", "Last in, first out"], ["Map", "Find by ID", "Key gives value"],
  ], "A queue removes oldest first. A stack removes newest first. A map retrieves a value by its key."),
  board("cost-ledger", "Distinct input operation counts", ["IDs read", "Pair checks", "Set lookups", "Set entries"], [
    ["4", "6", "4", "4"], ["8", "28", "8", "8"], ["16", "120", "16", "16"],
  ], "The pair scan checks 6, 28 and 120 pairs for 4, 8 and 16 distinct IDs. The set scan makes 4, 8 and 16 lookups and stores 4, 8 and 16 entries."),
  board("trace-blank", "Record each step before checking the result", ["Input or action", "State or handoff", "Output"], [
    ["", "", ""], ["", "", ""], ["", "", ""],
  ], "A blank trace board with columns Input or action, State or handoff, and Output."),
  board("tradeoff-blank", "Record each cost separately", ["Approach", "Work or count", "Extra storage"], [
    ["", "", ""], ["", "", ""],
  ], "An empty comparison table with columns Approach, Work or count, and Extra storage."),
];

const draft: Omit<ContentPack, "review"> = {
  id: "coding-9-12-fall-2026",
  title: "Coding · Grades 9–12 · Fall 2026",
  version: "1.0.0",
  schemaVersion: 1,
  subject: "coding",
  gradeBand: "9",
  skillGraphRefs: ["csta-coding-3-12"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: DATE,
  defaultAdaptations: { extraThinkingTimeMs: 5000, reducedMotion: true, forceSubtitles: true },
  levelAdaptations: {
    STANDARD: { description: "Trace and design code over synthetic data. Draw a state, contract, or cost record to make assumptions and tests visible.", supports: ["static diagrams paired with text", "blank trace and comparison boards"], responseModes: ["selection", "drawing"] },
    SUPPORTED: { description: "Track one input or operation at a time with the full test and constraints in view.", supports: ["one operation at a time", "source and output record side by side"], responseModes: ["selection", "drawing"] },
    LOW_VERBAL: { description: "Follow brief directions over the same data. Arrange code, operation, or result cards to show work without speech.", supports: ["compact cues with the complete test case retained", "large text and symbol cards"], responseModes: ["selection", "manipulation"] },
    NON_VERBAL: { description: "Select or direct an arrangement through the learner's established signal while keeping input and result positions fixed.", supports: ["stable positions for scanning", "partner records only indicated work"], responseModes: ["selection", "manipulation", "eye_gaze"] },
    PRE_SYMBOLIC: { description: "Use broad tactile boards to represent the same synthetic records, stages, or counts. A facilitator follows the learner's signals.", supports: ["large fixed tactile markings and one-piece cards", "neutral scan with wait time and optional reset"], responseModes: ["selection", "manipulation"] },
  },
  assets,
  activities: [
    // Grade 9: design and test algorithms with composite data.
    task("data-model", "station-dashboard", {
      title: "Fold a list of updates into current states", skillId: DATA, type: "narration", phase: "instruction", difficulty: "intro",
      assetRefs: ["station-events"],
    }, "A sensor dashboard has an ordered list of updates: H7 READY, J2 HOLD, H7 HOLD, K4 READY. Each update contains a station ID and a state. The most recent update for an ID wins.",
    "Start with an empty map. Read one list record at a time and set map[ID] to the new state. The third row replaces H7's value instead of adding another H7 key. After the fourth row the map is H7 HOLD, J2 HOLD, K4 READY. An ID never seen in the list has no entry.", [
      "Keep the full list on the left. Show each change to the map on the right, then check what happened at the repeated ID.",
      "Read one row. Set its ID to the new state. H7 changes to HOLD. Keep one value per ID.",
      "Track each input record and each change in its map slot. Inspect both states for H7 in arrival order.",
      "Use four broad record cards and a board with fixed ID slots. Model moving through the cards in order and replacing the state in the H7 slot. Pause on request.",
    ]),
    task("data-worked", "analogous-equipment-log", {
      title: "Work through a current-state query", skillId: DATA, type: "narration", phase: "guided_practice", difficulty: "intro",
      assetRefs: ["trace-blank"],
    }, "An analogous equipment log reads N8 READY, P2 READY, N8 HOLD in arrival order. The latest state replaces any earlier state for that ID. An unseen queried ID returns UNKNOWN.",
    "Start with no keys. Row 1 stores N8 READY. Row 2 adds P2 READY. Row 3 replaces N8's READY with HOLD while leaving P2 unchanged. The final lookup of N8 returns HOLD. Querying Q0 returns UNKNOWN because no event created that key. A repeated record changes one value, while an absent record follows the separate lookup rule.", [
      "Follow all three rows and mark the map after each. Then compare the repeated-key query with the absent-key query.",
      "Trace three updates. N8 changes to HOLD. Q0 never appears, so its query is UNKNOWN.",
      "Track fixed N8 and P2 slots, then a separate missing-key query slot. Follow each modeled state and result.",
      "Model all three updates on broad fixed ID slots. Read each state change and both query outputs, then invite the learner to retrace one handoff.",
    ]),
    task("data-guided", "station-dashboard", {
      title: "Read a repeated key after the final update", skillId: DATA, type: "match", phase: "guided_practice", difficulty: "intro",
      assetRefs: ["station-events"],
    }, "The dashboard receives H7 READY, J2 HOLD, H7 HOLD, K4 READY in that order. For every record it assigns map[ID] to that record's state, replacing an earlier value if there is one.",
    "Match a lookup of H7 after all four updates to the result it returns.", [
      "Find each update for H7, then use the one that arrives last. Choose the returned state.",
      "Find H7 after the last row. Pick its stored state.",
      "Track the H7 slot through all four records. Indicate the final lookup result.",
      "Set up the four broad records in arrival order. Let the learner direct placements in fixed ID slots. Scan READY, HOLD, and NO ENTRY in order without indicating a preferred option.",
    ], { key: 1, labels: ["READY", "HOLD", "NO ENTRY"] }),
    task("data-design", "equipment-state-query", {
      title: "Design and test a latest-state query", skillId: DATA, type: "draw", phase: "independent_practice", difficulty: "core",
      assetRefs: ["trace-blank"],
      evidenceClaim: { demand: "independent_generation", note: "Assess the learner's data representation, rule, and traces. Accept a learner-directed arrangement of blank operation and state slots." },
      rubric: rubric(
        ["algorithm", "Use an ordered input and one current state per ID, with an explicit missing-ID rule.", "Records no executable steps or composite structure.", "Uses a list or keyed state but omits replacement or the absent-key result.", "Shows a reproducible pass over the input, replacement of repeated IDs, and a lookup that returns UNKNOWN when absent."],
        ["tests", "Trace both the repeated ID and the unseen ID with the given data.", "Shows neither lookup correctly.", "Shows one correct result or both without an intermediate state trace.", "Shows M2 changing FREE to BUSY and correctly reports M2 BUSY and Z9 UNKNOWN."],
      ),
    }, "A tool checkout app reads these events in order: M2 FREE, R8 FREE, M2 BUSY. It must return the last state of any queried ID or UNKNOWN if that ID never appeared. Test queries M2 and Z9 after processing all events.",
    "Design the algorithm in pseudocode or as a diagram. Label the data you read and the data you store. Show how each event changes the state, then record the output of both tests.", [
      "Label the input and state on a blank trace board. Write your rule for processing each record and each query. Show all states and both outputs.",
      "Build your rule. Arrange three event steps. Show the stored state and both query results.",
      "Direct placement of input records and blank state or operation cards. Construct the update rule, then indicate the state and the output for each query.",
      "Offer the same three records and two query cards plus a broad blank board. Keep the program and state slots empty. Record the learner's indicated rule and state changes for both tests without supplying a finished plan.",
    ]),
    task("data-practice", "supply-state-list", {
      title: "Filter current values after processing the log", skillId: DATA, type: "multiple_choice", phase: "independent_practice", difficulty: "core",
      assetRefs: ["trace-blank"],
    }, "Supply events arrive in this order: A OPEN, B OPEN, A CLOSED, C OPEN. One map slot holds the last state of each ID. After processing all events, a report lists every OPEN ID once, in alphabetical order.",
    "Which report does the algorithm produce?", [
      "Trace the final state of each key first. Then keep only the OPEN values and read their IDs in alphabetical order.",
      "Keep the last state per ID. List the OPEN IDs. Pick the report.",
      "Track the three ID slots from start to finish. Indicate the report that contains only IDs still marked OPEN.",
      "Read the four input cards in order and let the learner direct map updates on a broad board. Scan the three reports without moving a key to the report yourself.",
    ], { key: 2, labels: ["A, B, C", "A, C", "B, C"] }),
    task("data-check", "empty-status-log", {
      title: "Trace a query on an empty input", skillId: DATA, type: "tap", phase: "formative_check", difficulty: "core",
    }, "A program starts with an empty map and processes an empty event list. It then looks up P5. Its lookup rule is: return the stored state if the ID exists, otherwise return UNKNOWN.",
    "What does the program return?", [
      "Check whether the update loop had any rows to process. Then apply the lookup rule to P5.",
      "No input rows. Query P5. Pick the result.",
      "Inspect the empty input and empty map slots. Indicate the result of the query.",
      "Present an empty row strip, a map board, and a P5 query card. Read the three output choices in order after the learner inspects the state.",
    ], { key: 0, labels: ["UNKNOWN", "OPEN", "CLOSED"] }),
    task("data-reteach", "gate-state-debug", {
      title: "Debug a first-write-only update", skillId: DATA, type: "narration", phase: "reteach", difficulty: "intro",
      assetRefs: ["trace-blank"],
    }, "Gate events arrive in order: G1 OPEN, G1 CLOSED. The requirement is to store the latest state. A first draft assigns the state only when the ID is absent.",
    "Trace the first draft. It inserts OPEN and skips CLOSED because G1 is already present. Now remove that condition and assign on every row. The same trace ends with CLOSED. Keep the two traces so you can see which instruction caused the difference.", [
      "Compare the before and after values at the second row. Point out which condition stopped the update in the first draft.",
      "First draft skips the second row. Revised draft updates it. Trace both results.",
      "Use separate state slots for the two versions. Compare how each handles the second event.",
      "Use two broad boards, matching G1 update cards, and a removable condition card. Model both traces in order and pause for a signal to revisit a step.",
    ]),
    task("data-transfer", "studio-slot-availability", {
      title: "Use a current-state algorithm for studio reservations", skillId: DATA, type: "multiple_choice", phase: "transfer", difficulty: "stretch",
    }, "A studio log records full updates in this order: 10:00 OPEN, 11:00 BOOKED, 10:00 BOOKED, 12:00 OPEN. Use the time as the key and keep only its latest state. Show the available times in time order after the final update.",
    "Which list of available times is correct?", [
      "Build one current slot for each time. Read only slots whose last state is OPEN.",
      "Use the latest record for each time. Pick the OPEN list.",
      "Track all three time slots. Indicate the final list of open times.",
      "Present four broad update cards and three stable slots. Let the learner direct updates. Read each available-time option in order before recording the choice.",
    ], { key: 1, labels: ["10:00 and 12:00", "12:00 only", "11:00 only"] }),
    task("data-summative", "exhibit-status-debug", {
      title: "Approve an update and lookup rule", skillId: DATA, type: "tap", phase: "summative", difficulty: "core",
      rubric: rubric(
        ["updates", "Select a rule that retains only the latest state for each ID.", "No update rule is selected.", "Selects a keyed rule that ignores a later state.", "Selects a rule that assigns the newest state for every row."],
        ["absent-key", "Select a rule that keeps an unseen ID distinct from a known state.", "No lookup rule is selected.", "Selects the rule that gives an unseen ID a known state.", "Selects a rule that returns UNKNOWN for an unseen ID."],
      ),
    }, "An exhibit log reads X1 ONLINE, Y2 ONLINE, X1 OFFLINE in order. The system must report X1 OFFLINE and Q7 UNKNOWN. Rule A assigns only on an ID's first row and returns UNKNOWN for an absent ID. Rule B assigns every row and returns ONLINE for an absent ID. Rule C assigns every row and returns UNKNOWN for an absent ID.",
    "Which rule satisfies both test queries?", [
      "Try each rule on the same event list, then test X1 and Q7 separately.",
      "Check X1 and Q7. Pick the rule that passes both tests.",
      "Use two result slots for each candidate. Indicate the rule whose two results match the requirements.",
      "Offer three broad rule cards in screen order. Reuse the same event strip and both query cards for every rule. Record the learner's selection after exploration.",
    ], { key: 2, labels: ["A: first write", "B: missing ONLINE", "C: missing UNKNOWN"] }),
    // Grade 10: name responsibilities, interface assumptions, and error boundaries.
    task("modules-model", "tool-inventory-import", {
      title: "Trace responsibilities across module contracts", skillId: MODULES, type: "narration", phase: "instruction", difficulty: "intro",
      assetRefs: ["module-contracts"],
    }, "A tool inventory imports lines like SAW,3. Parse accepts text and returns an ID and integer quantity, or a parse error. Validate accepts a parsed record and returns that record as valid, or an error if quantity is negative. Format accepts only a valid record and returns a display row.",
    "Trace SAW,3: Parse returns (SAW, 3). Validate accepts it. Format produces a row. Now trace SAW,-1: Parse still succeeds because -1 is an integer. Validate rejects it. The controller reports the error and never calls Format. Each handoff must match the next module's input contract.", [
      "Use the contract table to trace one accepted line, then the negative quantity. Stop the rejected input where the error occurs.",
      "Parse text. Check quantity. Format only a valid record. Compare the two traces.",
      "Track the record or error card after each handoff. Indicate where the rejected record stops.",
      "Set out broad labeled module mats and the two input cards. Model both runs with separate record and error pieces. Let the learner signal a handoff to repeat.",
    ]),
    task("modules-worked", "analogous-import-handoff", {
      title: "Work through a valid record and a parse error", skillId: MODULES, type: "narration", phase: "guided_practice", difficulty: "intro",
      assetRefs: ["module-contracts"],
    }, "In an analogous importer, Parse accepts ID,quantity text and returns an ID and integer quantity or a text error. Validate returns a nonnegative record as valid or a range error. Format accepts a valid record only. Compare K2,3 and K2,many.",
    "For K2,3, Parse creates the record (K2, 3). Validate accepts 3 as nonnegative and passes the record. Format produces its display row. For K2,many, Parse cannot create an integer quantity, so it returns a text error. The controller reports that error and calls neither Validate nor Format. The different paths follow the types promised at each interface.", [
      "Keep the two inputs on separate rows. Follow the successful record across all contracts and the parse error to the reporting path.",
      "K2,3 reaches Format. K2,many stops at Parse. Trace the reason for each path.",
      "Follow the modeled record and error cards. Compare what each next module can accept.",
      "Model both paths on wide module mats using separate record and error pieces. Pause at every handoff and invite a replay.",
    ]),
    task("modules-guided", "tool-inventory-import", {
      title: "Match an invalid line to the stopping module", skillId: MODULES, type: "match", phase: "guided_practice", difficulty: "intro",
      assetRefs: ["module-contracts"],
    }, "Parse accepts text containing an ID and integer quantity. Validate accepts a parsed record and rejects negative quantities. Format accepts only a valid record. The line is SAW,three. The word three is not an integer in this input format.",
    "At which module does processing stop?", [
      "Compare the input text with Parse's contract. If it cannot create a record, check which module reports the error.",
      "Read SAW,three. Pick the module where it stops.",
      "Check each input contract in order. Indicate the first module that cannot accept the data.",
      "Place the text card at the start of a broad module strip. Read each contract and let the learner direct the trace. Scan Parse, Validate, and Format in that order.",
    ], { key: 0, labels: ["Parse", "Validate", "Format"] }),
    task("modules-design", "equipment-loan-import", {
      title: "Specify interfaces for a checkout import", skillId: MODULES, type: "draw", phase: "independent_practice", difficulty: "core",
      assetRefs: ["trace-blank"],
      evidenceClaim: { demand: "independent_generation", note: "Assess the learner's division of responsibilities, contracts, and tests. Blank cards or a partner can record the same design." },
      rubric: rubric(
        ["contracts", "Account for reading, checking, and publishing, with compatible types and assumptions.", "Uses one undifferentiated action or misses a required behavior.", "Names responsibilities but leaves one handoff type or error condition unclear.", "Specifies compatible inputs and outputs across modules, and limits confirmation to requests accepted by validation."],
        ["integration", "Trace successful and rejected cases through the interfaces.", "No reproducible path is shown.", "Shows the accepted path or a rejection without an interface trace.", "Shows D4,2 producing a confirmation and D4,0 stopping on the range check without a confirmation."],
      ),
    }, "A checkout importer reads text in the form ID,days. The ID must be present and days must be an integer from 1 through 7. A valid request produces a confirmation with ID and days. Invalid text or values return a reason and no confirmation. Trace D4,2 and D4,0.",
    "Split the work into modules. Specify each module's input, output, and assumption. Draw or write both end-to-end traces, including where the rejected input stops.", [
      "Use blank module boxes. Give each a responsibility, input, and result. Show which result feeds the next box. Trace both cases and mark where a rejection stops.",
      "Build modules. Label inputs and outputs. Run D4,2 and D4,0. Mark confirmation or reason.",
      "Arrange blank responsibility, input, and output cards. Indicate the handoffs for both tests and where each test ends.",
      "Offer broad blank module boxes and both original input cards. Let the learner direct responsibility and handoff cards in their chosen order. Record both traces without supplying modules or outcomes.",
    ]),
    task("modules-practice", "workshop-import-contract", {
      title: "Find the contract mismatch before integration", skillId: MODULES, type: "multiple_choice", phase: "independent_practice", difficulty: "core",
      assetRefs: ["trace-blank"],
    }, "A workshop importer has Decode(text) → {code, seats} or error, Check(record) → approved record or error, and Publish(approved record) → receipt. A controller calls Publish with Check's result whether it is approved or an error.",
    "Which change fixes the mismatched handoff while preserving each module's contract?", [
      "Trace the rejected case. Compare the value Check returns with the value Publish expects.",
      "Check may return an error. Pick a safe handoff to Publish.",
      "Compare the rejection card with Publish's accepted input. Choose the controller change that preserves both module contracts.",
      "Use broad result cards for approved record and error. Offer the three proposed handoff rules in order. Let the learner test each rule against Publish's input.",
    ], { key: 2, labels: ["Publish raw text", "Publish all results", "Publish approved"] }),
    task("modules-check", "review-score-pipeline", {
      title: "Keep a parse error separate from a range error", skillId: MODULES, type: "tap", phase: "formative_check", difficulty: "core",
    }, "ReadScore turns integer text into a number or returns BAD TEXT. RangeCheck accepts a number and rejects values outside 0–100 with OUT OF RANGE. Format accepts only a passing number. The input text is 105.",
    "Which result leaves the pipeline?", [
      "Check whether 105 can be parsed before checking its value. Read the rule for the next module.",
      "Read 105. Check its range. Pick the output.",
      "Track the input text into the numeric slot. Choose the result of the range check.",
      "Use a text tile and a number tile for 105. Read both module contracts. Let the learner direct the trace, then scan the three output choices.",
    ], { key: 1, labels: ["BAD TEXT", "OUT OF RANGE", "Formatted 105"] }),
    task("modules-reteach", "sensor-import-debug", {
      title: "Trace an error as its own kind of result", skillId: MODULES, type: "narration", phase: "reteach", difficulty: "intro",
      assetRefs: ["trace-blank"],
    }, "A controller sends a parsing result to a calculator. Parsing can return a number or ERROR. The calculator takes only a number. A failing trace shows that ERROR reaches the calculator.",
    "Keep the parser and calculator contracts. Add a branch in the controller. When parsing returns ERROR, stop and report it. When it returns a number, pass only the number to the calculator. Retest both paths so the repair does not block a valid input.", [
      "Lay out the accepted and rejected runs separately. Find the one point where the controller needs to branch.",
      "Number goes on. Error stops. Trace both routes.",
      "Compare the two possible results at the handoff. Track each through the branch.",
      "Use distinct broad number and error markers on a two-path board. Model which path continues and which reports an error. Pause between the traces.",
    ]),
    task("modules-transfer", "audio-cue-planner", {
      title: "Choose the correct boundary for a media scheduler", skillId: MODULES, type: "multiple_choice", phase: "transfer", difficulty: "stretch",
    }, "An audio cue sheet has text fields track and startSeconds. Decode returns a track ID and integer or a text error. CheckCue accepts a decoded cue, verifies the track exists and startSeconds is nonnegative, then returns an approved cue or error. Schedule accepts only an approved cue. Cue B7,-2 decodes correctly, and B7 exists.",
    "What should the controller do with this cue?", [
      "Trace Decode and CheckCue in order. Compare CheckCue's result with what Schedule accepts.",
      "B7 exists. Start is -2. Pick where the cue stops.",
      "Track the decoded cue against both checks. Select the action compatible with Schedule's input contract.",
      "Offer broad Decode, CheckCue, and Schedule mats. Read the cue and let the learner trace it. Scan the three controller actions in order.",
    ], { key: 0, labels: ["Reject at Check", "Schedule the cue", "Reject at Decode"] }),
    task("modules-summative", "booking-contract-integration", {
      title: "Approve a handoff plan for booking requests", skillId: MODULES, type: "tap", phase: "summative", difficulty: "core",
      rubric: rubric(
        ["sequence", "Select the plan that checks a parsed request before publishing.", "Selects no sequence.", "Selects the plan that passes raw text to the publishing module.", "Selects Parse followed by Check, with Publish used for an approved result only."],
        ["failed-input", "Keep a failed request out of Publish and report its reason.", "Selects no response to failure.", "Selects the plan that forwards an error to Publish.", "Selects the plan that reports an error without publishing."],
      ),
    }, "A booking importer must parse ID,seats as text, reject seat counts outside 1–4, and publish valid bookings only. Trace Z3,2 and Z3,5. Plan A sends text straight to Publish. Plan B parses and checks, publishes approved bookings, and reports errors separately. Plan C parses and checks but sends all Check results to Publish.",
    "Which controller plan handles both test inputs?", [
      "Compare the plans on each test. Look for a valid booking on the first and a reported rejection on the second.",
      "Test Z3,2 and Z3,5. Pick the controller that handles both.",
      "Use two blank outcome spaces for each plan. Select the plan that handles both traces.",
      "Offer both input cards and all three plan cards in screen order. Allow a reset after each trace. Record the learner's selection without completing it for them.",
    ], { key: 1, labels: ["A: send raw text", "B: branch on check", "C: send all results"] }),
    // Grade 11: compare operation traces and match structures to access needs.
    task("structures-model", "service-operation-choices", {
      title: "Compare removal order with lookup by ID", skillId: STRUCTURES, type: "narration", phase: "instruction", difficulty: "intro",
      assetRefs: ["operation-map"],
    }, "Three records arrive in order: A with value 6, B with value 9, C with value 4. An ordinary sequence can be read by position. A queue removes the earliest pending record. A stack removes the latest pending record. A map retrieves a value by its ID.",
    "Read position 2 of the sequence using one-based positions and you get B. Remove next from a queue and you get A. Pop the stack and you get C. Look up B in a map and you get 9. The map lookup here does not remove the entry. Choose a structure for the required operation.", [
      "Follow one operation at a time. Compare whether it uses a position, order of arrival, or an ID, and note whether it changes stored state.",
      "Position 2 gives B. Oldest gives A. Latest gives C. B by key gives 9.",
      "Use separate boards for each structure. Trace each operation and inspect whether the record remains afterward.",
      "Set out four broad record boards labeled sequence, queue, stack, and map. Model the different access requests using the same three input records. Pause after each result.",
    ]),
    task("structures-worked", "analogous-order-and-lookup", {
      title: "Work through two different access requests", skillId: STRUCTURES, type: "narration", phase: "guided_practice", difficulty: "intro",
      assetRefs: ["operation-map", "trace-blank"],
    }, "An analogous tool has a queue R, S, T from oldest to newest, with a map R→10, S→20, T→30. Looking up an ID does not remove it. A separate dispatch operation removes the oldest queue ID and its map entry.",
    "Looking up T returns 30 while the queue remains R, S, T and all three map entries remain. Dispatch then returns R because R arrived first. It leaves queue S, T and removes only R from the pending map. A later R lookup reports NOT PENDING. The queue controls service order, while the map answers exact-ID requests.", [
      "Trace the read-only lookup first. Then trace both state changes made by the dispatch operation.",
      "Lookup T keeps state. Dispatch removes R from queue and map. Trace both rules.",
      "Follow the two structures separately and compare their state before and after each modeled request.",
      "Use separate broad queue and map boards. Model the lookup without moving a record, then the synchronized removal. Let the learner request a replay.",
    ]),
    task("structures-guided", "undo-and-service-order", {
      title: "Match a removal requirement to its structure", skillId: STRUCTURES, type: "match", phase: "guided_practice", difficulty: "intro",
      assetRefs: ["operation-map"],
    }, "A layout tool records edits in this order: move title, add icon, change border. Undo must remove the most recent edit each time and keep the others in order for later undo.",
    "Which structure provides that removal rule directly?", [
      "Trace the first two undo operations. Compare the removal rule to each structure in the table.",
      "Undo the latest edit first. Pick the structure.",
      "Track the arrival order of edits. Select the structure whose removal rule matches undo.",
      "Offer broad cards for the three edits. Read the three structure labels in screen order and let the learner direct a removal trace for each candidate.",
    ], { key: 1, labels: ["Queue", "Stack", "Map lookup"] }),
    task("structures-design", "dispatch-with-lookup", {
      title: "Design pending dispatch with a separate lookup", skillId: STRUCTURES, type: "draw", phase: "independent_practice", difficulty: "core",
      assetRefs: ["operation-map", "trace-blank"],
      evidenceClaim: { demand: "independent_generation", note: "Assess the learner's structure choice, operation rules, and trace. Diagrams, arrangements, and partner-recorded directions can show the same evidence." },
      rubric: rubric(
        ["structure-and-update", "Represent FIFO dispatch and direct ID lookup with synchronized insert and removal rules.", "Does not represent either required access pattern.", "Represents one access pattern or leaves synchronization after dispatch unclear.", "Uses compatible ordering and keyed state, inserts new jobs in both, and removes a dispatched ID from pending lookup."],
        ["operation-trace", "Show the effects of lookup, dispatch, and the final lookup.", "Provides no reproducible trace.", "Shows some correct outcomes but omits the state update or final lookup.", "Looks up S6 without removal, dispatches Q4 first, then returns NOT PENDING for Q4."],
      ),
    }, "A dispatch tool accepts unique IDs in arrival order. Q4 has destination North, then S6 has destination East. Dispatch removes the oldest pending job. An ID lookup must return pending details directly by key without scanning other jobs and must not remove a record. A dispatched ID returns NOT PENDING. Test: look up S6, dispatch next, look up Q4.",
    "Choose or combine structures, and specify what insertion, lookup, and dispatch do to each. Draw or arrange the state and output after each test step.", [
      "Make one blank board per structure you choose. Mark each operation and what changes. Trace the two lookups and one dispatch in order.",
      "Build pending order and ID lookup. Run lookup S6, dispatch, lookup Q4. Show state and outputs.",
      "Choose structure cards and place the records. Direct each operation. Indicate all changes and return values on the blank trace board.",
      "Offer broad blank structure boards, job cards, and operation labels. Keep every state empty at first. Record the learner's design and test placements without choosing which structure or operation rule to use.",
    ]),
    task("structures-practice", "pending-operations", {
      title: "Trace one read-only lookup and one removal", skillId: STRUCTURES, type: "multiple_choice", phase: "independent_practice", difficulty: "core",
      assetRefs: ["trace-blank"],
    }, "A queue contains P, Q, R from oldest to newest. A separate map has P→5, Q→7, R→9. A map lookup does not affect the queue or map. Run lookup(Q), then remove the oldest item from the queue.",
    "What value and ID are returned in order?", [
      "Record the value returned by the keyed lookup. Then trace the separate queue removal.",
      "Look up Q. Then take the oldest queue item. Pick both outputs.",
      "Track the map and queue on separate boards. Indicate the paired outputs in operation order.",
      "Set up stable map slots and a queue strip. Let the learner direct the two actions. Scan the three output pairs without changing either board yourself.",
    ], { key: 0, labels: ["7, then P", "7, then Q", "5, then R"] }),
    task("structures-check", "id-retrieval-constraint", {
      title: "Choose a structure for lookup without a scan", skillId: STRUCTURES, type: "tap", phase: "formative_check", difficulty: "core",
    }, "A ticket tool must retrieve a status from a known ticket ID. It should look up that exact ID without scanning unrelated entries. The stored ID is not a list position and a lookup must not remove anything.",
    "Which structure serves the required operation directly?", [
      "Check whether the request gives a position, removal order, or a key. Choose the matching structure.",
      "Known ID, no scan, no removal. Pick the structure.",
      "Compare direct key lookup with the two removal rules. Indicate which meets the brief.",
      "Offer broad reference boards with the three structures. Read their operation rules evenly, then scan the options in screen order.",
    ], { key: 2, labels: ["FIFO queue", "LIFO stack", "Key-value map"] }),
    task("structures-reteach", "support-inbox-debug", {
      title: "Debug a reversed service order", skillId: STRUCTURES, type: "narration", phase: "reteach", difficulty: "intro",
      assetRefs: ["operation-map"],
    }, "A service inbox receives J1 then J2. It must handle requests in arrival order. A prototype uses a stack and removes its latest entry first.",
    "Run both structures on the same arrivals. The stack returns J2 first, so it breaks the service rule. A queue returns J1 first, then J2. Keep the map separate if the system also needs to find a request by its ID. An ordering rule and a lookup rule solve different access needs.", [
      "Trace a removal on both boards. Compare the returned ID with the service rule.",
      "Stack takes J2. Queue takes J1. Match oldest first to queue.",
      "Run both first removals with the same arrival strip. Compare the difference in order.",
      "Offer broad arrival cards and separate stack and queue boards. Model both runs. Invite the learner to signal a run to repeat.",
    ]),
    task("structures-transfer", "audio-editor-undo", {
      title: "Choose storage for an audio editing history", skillId: STRUCTURES, type: "multiple_choice", phase: "transfer", difficulty: "stretch",
    }, "An audio editor records actions in order: trim, fade, normalize. Undo must remove the newest remaining action. Separately, a track code such as T4 must retrieve metadata directly without scanning unrelated tracks.",
    "Which pair serves the two requirements in order: undo, then metadata lookup?", [
      "Trace two undo removals, then compare a track lookup with the second structure's rule.",
      "Newest edit first. Track lookup by code. Choose two structures in order.",
      "Compare each pair against both access requests. Indicate the one whose rules fit both.",
      "Present broad edit and track-code cards. Read the two access requests, then scan the three pairs in order. Let the learner test the pair before choosing.",
    ], { key: 1, labels: ["Queue and stack", "Stack and map", "Map and queue"] }),
    task("structures-summative", "archive-delivery-needs", {
      title: "Approve structures for a document routing tool", skillId: STRUCTURES, type: "tap", phase: "summative", difficulty: "core",
      rubric: rubric(
        ["ordered-service", "Select a structure that removes the oldest unprocessed document.", "Selects no service structure.", "Selects a stack that would remove the newest document.", "Selects a queue for oldest-first removal."],
        ["direct-lookup", "Select a structure that retrieves an owner by a document ID without scanning.", "Selects no lookup structure.", "Selects a queue that provides ordering rather than keyed lookup.", "Selects a map for direct retrieval by ID."],
      ),
    }, "An archive must process documents in order of arrival. Separately, knowing a document ID must allow direct lookup of its owner code without removing anything or scanning other documents. The proposed pairs list the service structure first and the lookup structure second.",
    "Which pair serves both operations?", [
      "Check the service and lookup needs separately before comparing both parts of each pair.",
      "Oldest first. Owner by ID. Pick two structures in order.",
      "Match one structure to removal order and the other to direct key lookup. Indicate the whole pair.",
      "Present large labels for arrival order and lookup by ID. Read both roles for each pair in choice order. Let the learner choose without placing an answer card.",
    ], { key: 2, labels: ["Stack and map", "Queue and queue", "Queue and map"] }),
    // Grade 12: compare cost models without confusing operation counts with measured time.
    task("efficiency-model", "duplicate-cost-model", {
      title: "Compare growth in work and storage", skillId: EFFICIENCY, type: "narration", phase: "instruction", difficulty: "intro",
      assetRefs: ["cost-ledger"],
    }, "Two algorithms return whether an unchanged list contains a duplicate. Pair Scan checks each pair of positions once and stops on a match. Set Scan reads the list in order, checks each ID in a set, and inserts it if absent. On an all-distinct list, both run to the end. Assume expected constant-time set lookup and insertion.",
    "For n distinct IDs, Pair Scan checks n(n−1)/2 pairs and stores only a fixed number of working values. Set Scan makes n lookups and n insertions and stores n keys. The first uses quadratic time and constant auxiliary space in this model. The second uses expected linear time and linear auxiliary space. These operation counts are not elapsed seconds.", [
      "Read the ledger across each input size. Compare Pair Scan's growth in checks with Set Scan's growth in both lookups and entries.",
      "Distinct input. Pair checks grow faster. Set lookups grow with input length, and so do stored keys.",
      "Track checks and storage in separate columns. Compare how each changes when input size doubles.",
      "Offer broad count boards with separate positions for pair checks, set lookups, and set entries. Read all rows in order and model comparisons without equating operation counts with seconds.",
    ]),
    task("efficiency-worked", "five-distinct-id-trace", {
      title: "Work through a count before naming its growth", skillId: EFFICIENCY, type: "narration", phase: "guided_practice", difficulty: "intro",
      assetRefs: ["tradeoff-blank"],
    }, "An analogous duplicate check reads five distinct IDs A, B, C, D, E. Pair Scan compares each position with all later positions. Set Scan checks membership once per visited ID and then inserts an absent ID. Assume expected constant-time set operations.",
    "Pair Scan makes 4 checks from A, then 3 from B, 2 from C and 1 from D, totaling 10. It reuses its index variables. Set Scan makes 5 membership lookups and 5 insertions, ending with 5 stored keys. Doubling a long distinct input roughly quadruples the pair work but doubles the set work and set entries. The quicker expected growth of Set Scan comes with extra storage that grows with the input.", [
      "Build the four pair-check counts, then a separate lookup and entry row. Compare work and storage independently.",
      "Pair work 4+3+2+1=10. Set makes 5 lookups and stores 5 keys. Trace the trade-off.",
      "Follow each count into its own work or storage column. Keep operation types separate.",
      "Model the pair groups with large counters and the set with five fixed entry spaces. Read each modeled total and connect it to the appropriate resource.",
    ]),
    task("efficiency-guided", "duplicate-cost-model", {
      title: "Match a pair count to a distinct input", skillId: EFFICIENCY, type: "match", phase: "guided_practice", difficulty: "intro",
      assetRefs: ["cost-ledger"],
    }, "Pair Scan checks each unordered pair of positions exactly once unless it finds a match. The input has 8 distinct IDs, so there is no early exit.",
    "Match the input size to the number of pair checks.", [
      "Read the pair-check column for 8 IDs. Confirm the total by adding the seven, six, and later checks from successive starting positions.",
      "8 distinct IDs. Find the pair-check count, then pick it.",
      "Locate the 8-ID row and the pair-check column. Indicate the count at their intersection.",
      "Provide the count ledger on a broad board, preserving the headings and row order. Let the learner locate the requested entry, then scan the three numbers.",
    ], { key: 1, labels: ["8 checks", "28 checks", "64 checks"] }),
    task("efficiency-design", "lot-id-test-ledger", {
      title: "Compare actual traces and modeled growth", skillId: EFFICIENCY, type: "draw", phase: "independent_practice", difficulty: "core",
      assetRefs: ["tradeoff-blank"],
      evidenceClaim: { demand: "independent_generation", note: "Assess a learner-constructed operation table and reasoned choice. Accept labeled symbols or partner-recorded comparisons." },
      rubric: rubric(
        ["trace-counts", "Record both outputs and count the specified operations on each supplied test.", "Shows no reproducible result or operation record.", "Gets both outputs or one complete pair of counts, but omits part of the record.", "Shows TRUE with 5 pair checks and 4 set lookups on [2,5,7,5], and FALSE with 6 pair checks and 4 set lookups on [2,5,7,9]."],
        ["growth-and-choice", "Compare growing all-distinct inputs and choose for the storage constraint.", "Provides no growth comparison or selects a method without a constraint-based reason.", "Identifies one growth pattern or a suitable choice but leaves the storage reason unclear.", "Compares quadratic pair work and fixed extra storage with expected linear set work and growing extra storage, then chooses Pair Scan for the stated cap."],
      ),
    }, "A shipment app tests for any repeated lot ID without changing the input. Pair Scan tries every later position for the first position, then repeats for each next position, stopping at the first equal pair. Set Scan checks each ID once and stops when it already appears, otherwise it inserts the ID. Compare [2,5,7,5] and [2,5,7,9]. Assume expected constant-time set operations. The deployment can store at most two extra IDs even on longer all-distinct inputs.",
    "Make a cost record. Show each algorithm's Boolean result and count pair comparisons or set membership lookups separately for each test. Then compare operation growth and extra storage for longer all-distinct inputs. Choose one approach for the stated deployment and indicate the trade-off.", [
      "Use one trace for each input and each method. Record the Boolean output and count the named operations. Then show which cost grows and choose a method for the storage cap.",
      "Test both lists with both methods. Mark true or false and the operation counts. Compare growth and storage. Choose for the cap.",
      "Direct each pair check or set lookup with input cards. Mark outputs and counts for both tests. Arrange growth and storage labels and indicate a method for the deployment.",
      "Offer both four-ID strips and broad blank operation ledgers. Count an operation only after the learner directs it. Record each indicated result and the learner's comparison and method choice without filling a row in advance.",
    ]),
    task("efficiency-practice", "early-exit-trace", {
      title: "Distinguish a short trace from a growth model", skillId: EFFICIENCY, type: "multiple_choice", phase: "independent_practice", difficulty: "core",
      assetRefs: ["tradeoff-blank"],
    }, "The list is [A,A,B,C]. Pair Scan starts with the first A and checks later positions in order. Set Scan performs one membership lookup per visited ID, starting with an empty set. Both stop on a duplicate.",
    "How many pair checks and set lookups occur on this input, in that order?", [
      "Trace the early exit for both algorithms. Count a lookup on the first A even though the set starts empty.",
      "First two values match. Count Pair Scan checks and Set Scan lookups separately.",
      "Track each algorithm until it stops. Indicate the pair of counts in the requested order.",
      "Lay out four fixed ID cards and separate broad pair and set operation counters. Follow the learner's directions for both runs, then scan the output pairs in order.",
    ], { key: 0, labels: ["1 check, 2 lookups", "1 check, 1 lookup", "6 checks, 4 lookups"] }),
    task("efficiency-check", "distinct-growth-tradeoff", {
      title: "Identify the resource each method trades", skillId: EFFICIENCY, type: "tap", phase: "formative_check", difficulty: "core",
      assetRefs: ["cost-ledger"],
    }, "For a long all-distinct list, Pair Scan does a check for every pair and keeps only a fixed number of working values. Set Scan keeps one set entry for each distinct ID and does one membership lookup per input ID.",
    "Which cost increases with the number of IDs for Set Scan but stays fixed for Pair Scan?", [
      "Separate working storage from the number of operations. Compare the same resource for both methods.",
      "Compare storage and checks. Pick the one that grows only for Set Scan.",
      "Use a separate space and operation row. Indicate the cost that meets both conditions.",
      "Place broad labels for the three possible costs. Let the learner explore each cost in the two modeled runs, then scan the labels in order.",
    ], { key: 2, labels: ["Input list length", "Comparison work", "Extra storage"] }),
    task("efficiency-reteach", "separate-input-and-auxiliary-space", {
      title: "Count the extra workspace separately", skillId: EFFICIENCY, type: "narration", phase: "reteach", difficulty: "intro",
      assetRefs: ["tradeoff-blank"],
    }, "Both duplicate checks read the same existing input list without editing it. The Pair Scan keeps indices and a fixed amount of working state. The Set Scan creates a new collection of seen IDs.",
    "The input list is supplied to both methods, so record it separately. Auxiliary space is extra storage used while running. The index variables do not grow in number as the list grows. On distinct inputs the set gains a key for every input ID. Compare those costs separately from how many checks occur.", [
      "Keep the input list between two workspace boards. Add each method's working state to its own board, then compare on a longer input.",
      "Same input. Extra indices stay fixed. Extra set grows. Keep storage separate from checks.",
      "Inspect the given input and both working areas. Track what changes in the working areas as inputs grow.",
      "Use a broad shared input strip and two separate working areas. Model reusing index markers and adding set entries on distinct inputs. Offer a pause between changes.",
    ]),
    task("efficiency-transfer", "sorted-catalog-search", {
      title: "Compare search plans under a sorted-input guarantee", skillId: EFFICIENCY, type: "multiple_choice", phase: "transfer", difficulty: "stretch",
    }, "A catalog is an existing sorted array with 32 IDs. It permits direct reads at any index and must stay unchanged. A linear scan can need 32 comparisons to report an absent target. Iterative binary search repeatedly halves the remaining interval and needs at most 6 comparisons here. Each method uses only a fixed number of index variables.",
    "Which plan meets the unchanged-input rule and has the smaller worst-case comparison count?", [
      "Check the access and order assumptions. Compare the two worst-case counts before choosing.",
      "Sorted, direct index reads. Keep the array. Pick the smaller worst-case count.",
      "Track the given operation counts and whether the input changes. Indicate the plan that meets both requirements.",
      "Offer a broad sorted array strip and the three proposal cards in order. Read the given counts and the unchanged-input rule before recording the learner's choice.",
    ], { key: 1, labels: ["Linear scan", "Binary search", "Reorder then scan"] }),
    task("efficiency-summative", "inspection-memory-budget", {
      title: "Approve a duplicate check under a storage cap", skillId: EFFICIENCY, type: "tap", phase: "summative", difficulty: "core",
      rubric: rubric(
        ["operation-growth", "Select a plan that states the work trade-off on all-distinct inputs.", "Selects no work comparison.", "Selects a plan that states Pair Scan's work as linear in the number of IDs.", "Selects a plan that states the pair-check count grows quadratically."],
        ["storage-budget", "Select a method that fits the hard cap without modifying the input.", "Selects no usable storage plan.", "Selects Set Scan despite the cap on stored IDs.", "Selects Pair Scan with fixed extra workspace under the cap."],
      ),
    }, "An inspection tool must detect any duplicate in an unchanged list. It can store at most two extra IDs. Inputs may contain 12 or more distinct IDs. Pair Scan checks each pair once when all IDs differ and keeps only indices and up to two current IDs. Set Scan keeps all distinct IDs it has read. Proposal A uses Set Scan for fewer checks. Proposal B uses Pair Scan, expecting quadratic pair work and fixed extra storage. Proposal C uses Pair Scan, expecting linear pair work and fixed extra storage.",
    "Which proposal both fits the cap and accurately describes the work trade-off?", [
      "Test each proposal against the storage cap first. For any remaining plan, check how the pair count grows on distinct inputs.",
      "At most two extra IDs. Check storage and work. Pick a proposal that gets both right.",
      "Compare each proposal on two separate budget and growth slots. Indicate the one that satisfies both.",
      "Offer broad proposal cards and separate workspace and comparison labels. Scan the proposals in screen order after exploring both constraints. Record the choice without suggesting one.",
    ], { key: 1, labels: ["A: set scan", "B: quadratic pairs", "C: linear pairs"] }),
  ],
};

export const coding912Fall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Queue",
  reviewedAt: DATE,
  standards: [DATA, MODULES, STRUCTURES, EFFICIENCY],
  releaseNotes: "AI-authored candidate for curriculum-owner review. Grades 9–12 lessons use synthetic data to design composite-data algorithms, test module contracts, choose data structures, and compare operation and workspace costs.",
});
