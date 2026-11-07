/** Compass Grades 3–5 life-skills candidate. Practice stores and purchases are fictional. */
import { sealAuthoredPack } from "../digest.js";
import type { Activity, Asset, ContentPack, Rubric } from "../types.js";

const CHANGE = "aivo.life.3.check-change-five";
const DIRECTORY = "aivo.life.4.find-aisle-directory";
const RECEIPT = "aivo.life.5.verify-receipt";
const DATE = "2026-11-06T00:00:00Z";

function card(id: string, heading: string, rows: string[], alt: string): Asset {
  const lines = rows.map((row, index) =>
    `<text x="30" y="${70 + index * 31}">${row}</text>`,
  ).join("");
  const height = 70 + 31 * rows.length;
  return {
    id,
    kind: "inline_svg",
    src: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 460 ${height}"><rect x="9" y="9" width="442" height="${height - 18}" rx="9" fill="#f0f5fa" stroke="#264b69" stroke-width="2"/><g fill="#20364c" font-family="sans-serif" font-size="16"><text x="30" y="36" font-weight="bold">${heading}</text>${lines}</g></svg>`,
    alt,
  };
}

type Criterion = [id: string, measure: string, emerging: string, developing: string, secure: string];

function rubric(first: Criterion, second: Criterion): Rubric {
  return {
    criteria: [first, second].map(([id, description, emerging, developing, secure]) => ({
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

function choices(correct: number, ...labels: string[]): Activity["choices"] {
  return labels.map((label, index) => ({ id: `choice-${index + 1}`, label, correct: index === correct }));
}

type Directions = [standard: string, supported: string, lowVerbal: string, nonVerbal: string, facilitator: string];

function accessible(
  activity: Omit<Activity, "prompt" | "adaptations">,
  facts: string,
  [standard, supported, lowVerbal, nonVerbal, facilitator]: Directions,
): Activity {
  const prompt = (direction: string) => `${facts} ${direction}`;
  return {
    ...activity,
    tags: activity.tags ?? ["context:stores_and_shopping_trips"],
    prompt: prompt(standard),
    adaptations: {
      functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
      variants: {
        SUPPORTED: { prompt: prompt(supported), responseMode: "selection", supports: ["reveal one action at a time", "keep the original record visible"] },
        LOW_VERBAL: { prompt: prompt(lowVerbal), responseMode: "selection", supports: ["point to a number, item or category", "offer replay without answer cues"] },
        NON_VERBAL: { prompt: prompt(nonVerbal), responseMode: "selection", supports: ["keep choice locations fixed", "use the learner's established access method"] },
        PRE_SYMBOLIC: { prompt: prompt(`Facilitator: ${facilitator}`), responseMode: "selection", supports: ["offer large one-piece materials", "wait for an intentional reach, gaze or scan signal"] },
      },
    },
  };
}

const levelAdaptations: ContentPack["levelAdaptations"] = {
  STANDARD: { description: "Compare fictional store records and make a choice or draw a check.", supports: ["blank number line", "print records"], responseModes: ["selection", "drawing"] },
  SUPPORTED: { description: "Use an unchanged record while following short directions one at a time.", supports: ["stepwise prompts", "blank organizers"], responseModes: ["selection", "drawing"] },
  LOW_VERBAL: { description: "Match a price, item or place to a compact card without a spoken response.", supports: ["short cues", "visible quantities"], responseModes: ["selection"] },
  NON_VERBAL: { description: "Use pointing or an established selection signal while comparing visible records.", supports: ["fixed choice positions", "replay on request"], responseModes: ["selection"] },
  PRE_SYMBOLIC: { description: "A facilitator presents comparable large tactile records and waits for the learner's choice.", supports: ["fixed tactile marks", "neutral scans"], responseModes: ["selection"] },
};

const draft: Omit<ContentPack, "review"> = {
  id: "life-skills-3-5-fall-2026",
  title: "Life Skills · Grades 3–5 · Fall 2026",
  version: "1.0.0",
  schemaVersion: 1,
  subject: "life_skills",
  gradeBand: "3",
  skillGraphRefs: ["k12w2-life-k-8"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0",
  publishedAt: DATE,
  defaultAdaptations: { extraThinkingTimeMs: 7000, forceSubtitles: true, reducedMotion: true },
  levelAdaptations,
  assets: [
    card("change-example", "Count up to the payment", ["Price: $3.40", "+ 60¢ reaches $4.00", "+ $1.00 reaches $5.00", "The two jumps total $1.60."], "Count from $3.40 to $4.00 by 60 cents, then to $5.00 by one dollar. The change is $1.60."),
    card("change-board", "Blank change check", ["Start at the price: __________", "Draw jumps up to the payment: __________", "Total the jumps: __________", "Compare with the change offered: __________"], "A blank organizer for the price, upward jumps, their total, and comparison with the change offered."),
    card("market-directory", "Practice market directory", ["Aisle A · Paper: notebooks, folders", "Aisle B · Dry food: rice, oats", "Aisle C · Tools: tape, rulers", "Service desk · beside the entrance"], "Paper is in aisle A, dry food in B, and tools in C. The service desk is beside the entrance."),
    card("route-board", "Blank search record", ["Item on the list: __________", "Department on the sign: __________", "Aisle to try: __________", "If signs are unclear: __________"], "A blank organizer linking a listed item to its department, aisle and what to do if the signs are unclear."),
    card("receipt-example", "Compare shelf label and receipt", ["Notebook: shelf $2.40 · receipt $2.40", "Tape: shelf $1.60 · receipt $2.10", "Ask the service desk to check the tape line."], "A model shows the notebook charge matching its shelf label, and the tape charge 50 cents higher than its shelf label."),
    card("receipt-board", "Blank receipt check", ["Item and quantity in the basket: __________", "Shelf label: __________", "Line or lines on the receipt: __________", "What should the service desk check? __________"], "A blank organizer comparing an item and shelf label with receipt entries and identifying what to ask about."),
  ],
  activities: [
    accessible({
      id: "life-35-change-instruction", title: "Build up to five dollars", skillId: CHANGE,
      type: "narration", phase: "instruction", difficulty: "intro", assetRefs: ["change-example"],
    }, "At a practice checkout, pay $5.00 for a $3.40 item. Count up 60¢ to $4.00, then $1.00 to $5.00. Together the jumps are $1.60.",
    [
      "Use the two jumps to explain why the change is $1.60.",
      "Trace the first jump, then the second. Match them to the total.",
      "Follow both jumps. See $1.60 altogether.",
      "Track the jumps on the record. Use a signal to replay either step.",
      "Use a raised track with $3.40, $4.00 and $5.00 stops. Model both jumps and pause at each stop.",
    ]),
    accessible({
      id: "life-35-change-guided", title: "Compare the change with the jumps", skillId: CHANGE,
      type: "multiple_choice", phase: "guided_practice", difficulty: "intro", assetRefs: ["change-board"],
      choices: choices(0, "35¢; short 10¢", "25¢; exact", "65¢; short 40¢"),
    }, "The price is $4.65. You pay $5.00. The practice cashier returns 25¢.",
    [
      "Count up from the price and choose the record showing the expected change and comparison.",
      "Place $4.65 at the start and $5.00 at the end. Count up in small jumps, then compare their total with 25¢.",
      "Jump to $5.00. Match the total and compare it with 25¢.",
      "Follow the two labeled endpoints. Select the report that fits the jumps and the return.",
      "Give a large blank line and wide change markers. Label both endpoints and show the offered 25¢ on a separate card. Scan the three reports in screen order.",
    ]),
    accessible({
      id: "life-35-change-independent", title: "Check a return at checkout", skillId: CHANGE,
      type: "multiple_choice", phase: "independent_practice", difficulty: "core",
      choices: choices(2, "$2.00; exact", "$2.25; over 25¢", "$2.25; short 25¢"),
    }, "The price is $2.75. You pay $5.00. You receive $2.00 back.",
    [
      "Count up on your own. Select the expected change and whether the return was exact, short or over.",
      "Work out the jumps first. Then compare the total with the amount handed back.",
      "Find expected change. Compare with $2.00.",
      "Trace or point to the jumps you choose. Signal the combined report.",
      "Present blank jump space and the three figures without making the jumps for the learner. Scan the reports and accept an intentional choice.",
    ]),
    {
      id: "life-35-change-draw", title: "Make your own change record", skillId: CHANGE,
      type: "draw", phase: "independent_practice", difficulty: "core", assetRefs: ["change-board"],
      prompt: "For a $2.60 purchase paid with $5.00, draw jumps from the price to the payment. The practice cashier gives $2.30. Mark what is different.",
      rubric: rubric(
        ["jumps", "Record upward jumps between the given prices.", "The endpoints or direction are missing.", "Starts at $2.60 and moves up, with an incomplete total.", "Shows upward jumps to $5.00 totaling $2.40."],
        ["comparison", "Compare the expected change with the return.", "Leaves the comparison blank.", "Flags a difference without the size or direction.", "Records that $2.30 is 10¢ short."],
      ),
      evidenceClaim: { demand: "independent_generation", note: "Score the learner's own jumps and comparison." },
      adaptations: { functioningLevels: ["STANDARD", "SUPPORTED"], variants: {
        SUPPORTED: { prompt: "Start at $2.60 and end at $5.00. Draw your own jumps. The cashier returned $2.30. Use a second mark to show the difference from your jump total.", responseMode: "drawing", supports: ["blank line with labeled endpoints", "separate comparison space"] },
      } },
    },
    accessible({
      id: "life-35-change-check", title: "Check whether the return was more", skillId: CHANGE,
      type: "tap", phase: "formative_check", difficulty: "core", choices: choices(1, "80¢; short 20¢", "80¢; over 20¢", "$1.00; exact"),
    }, "The price is $4.20. You pay $5.00. The cashier returns $1.00.",
    [
      "Choose the result that counts up correctly and compares the return.",
      "Use a jump from $4.20 to $5.00, then compare it with $1.00.",
      "Jump total first. Compare the returned dollar.",
      "Place the returned amount beside your jump total. Select the report.",
      "Use one large marker for the returned dollar and a blank track for the jump. Read each candidate report neutrally.",
    ]),
    accessible({
      id: "life-35-change-reteach", title: "Count dollars and cents together", skillId: CHANGE,
      type: "narration", phase: "reteach", difficulty: "intro", assetRefs: ["change-board"],
    }, "The price is $3.90. Count up 10¢ to $4.00 and one more dollar to $5.00.",
    [
      "Record the whole-dollar and cents jumps together. The change is $1.10.",
      "Make the 10¢ jump. Make the $1.00 jump. Name or show the total, $1.10.",
      "Ten cents, then one dollar. Total $1.10.",
      "Track both jumps. See that the first one stays in the total.",
      "Model a short jump to $4.00 and a longer jump to $5.00. Show the two together as $1.10.",
    ]),
    accessible({
      id: "life-35-change-transfer", title: "Verify change at a fundraiser", skillId: CHANGE,
      type: "multiple_choice", phase: "transfer", difficulty: "stretch", tags: ["context:community_places_library_clinic_gym"], choices: choices(1, "$2.20; over $1", "$3.20; exact", "$3.80; short 60¢"),
    }, "At a fictional library fundraiser, a bookmark set costs $1.80. You pay $5.00 and receive $3.20.",
    [
      "Use upward jumps in this new setting. Select the expected change and comparison.",
      "Find a round-dollar stop on the way to $5.00. Combine all jumps before checking the return.",
      "Count from $1.80 to $5.00. Compare with $3.20.",
      "Trace your own jumps and pick the report matching both figures.",
      "Set out a blank track and the $3.20 return card. Let the learner direct the jumps before scanning the options.",
    ]),
    accessible({
      id: "life-35-change-summative", title: "Audit the change report", skillId: CHANGE,
      type: "tap", phase: "summative", difficulty: "core", tags: ["context:school_classroom_and_campus"], choices: choices(3, "$1.50; exact", "$1.75; over 25¢", "$1.60; short 10¢", "$1.75; short 25¢"),
      rubric: rubric(
        ["count-up", "Identify the amount from price to payment.", "Uses the payment or price as the change.", "Shows an incomplete count up.", "Recognizes $1.75 as the upward difference."],
        ["short-return", "Identify the size and direction of the difference.", "Does not compare the two amounts.", "Finds a difference but reverses its direction.", "Recognizes that $1.50 is 25¢ short."],
      ),
    }, "A school supply stall charges $3.25. You pay $5.00. You are given $1.50 in change.",
    [
      "Choose the check record that gets both the change due and the comparison right.",
      "Write or show the jump total first. Then compare it with $1.50.",
      "Expected amount and return. Pick the matching record.",
      "Keep price, payment and return visible. Signal one report after comparing.",
      "Offer three price records and blank jump space. Give time to compare before reading the candidate reports in order.",
    ]),

    accessible({
      id: "life-35-directory-instruction", title: "Use the department before the aisle", skillId: DIRECTORY,
      type: "narration", phase: "instruction", difficulty: "intro", assetRefs: ["market-directory"],
    }, "In the practice market, A is paper, B is dry food, and C is tools. The staffed service desk is at the entrance. A notebook belongs to paper.",
    [
      "Use the directory to connect notebook, paper and aisle A. If the shelf signs are unclear, go to the staffed service desk.",
      "Find the paper row. Read its aisle. Then find the service desk line.",
      "Notebook, paper, A. Check the desk if unsure.",
      "Follow the item card to the department row and its aisle letter.",
      "Use wide labels and one raised row per department. Model notebook to paper to A, and show the separate staffed desk marker.",
    ]),
    accessible({
      id: "life-35-directory-guided", title: "Follow the directory from an item", skillId: DIRECTORY,
      type: "multiple_choice", phase: "guided_practice", difficulty: "intro", assetRefs: ["market-directory"], choices: choices(1, "Paper → A", "Dry food → B", "Tools → C"),
    }, "You need oats. The directory shows A for paper, B for dry food and C for tools.",
    [
      "Match oats to its department and choose the path to the aisle.",
      "Find the type of item. Find that department's row. Follow it to the letter.",
      "Oats. Match department and aisle.",
      "Place the oats card beside the matching row. Point or signal to its route.",
      "Offer tactile rows for all three departments and an oats marker. Read every department and aisle before scanning the routes.",
    ]),
    accessible({
      id: "life-35-directory-independent", title: "Read a new shelf list", skillId: DIRECTORY,
      type: "multiple_choice", phase: "independent_practice", difficulty: "core", assetRefs: ["market-directory"], choices: choices(2, "A: paper", "B: dry food", "C: tools"),
    }, "The shopping list says ruler. In this market, A is paper, B is dry food and C is tools. The sign includes rulers under tools.",
    [
      "Use the list and the directory to choose the aisle to try first.",
      "Compare the word ruler with the examples on the sign. Read the aisle from that row.",
      "Ruler on list. Pick its aisle.",
      "Point to the matching sign row before choosing the aisle.",
      "Offer the three raised aisle markers with the sign categories and the ruler card. Allow the learner to compare and signal.",
    ]),
    {
      id: "life-35-directory-draw", title: "Plan a search from the sign", skillId: DIRECTORY,
      type: "draw", phase: "independent_practice", difficulty: "core", assetRefs: ["route-board"],
      prompt: "A mock store has A for stationery, B for grains, C for tools and a staffed desk at the door. Your list says rice. Make a route card that shows the item, department, aisle and where you will ask if the shelf sign has changed.",
      rubric: rubric(
        ["route", "Link the item, department and correct aisle.", "The link is missing or sends rice to an unrelated department.", "Identifies grains or B without connecting both.", "Links rice to grains and aisle B."],
        ["help", "Identify a verified place to check an unclear sign.", "No fallback is recorded.", "Asks for help without identifying a verified place.", "Directs the shopper to the staffed desk at the door."],
      ),
      evidenceClaim: { demand: "independent_generation", note: "Score the learner's own route and fallback." },
      adaptations: { functioningLevels: ["STANDARD", "SUPPORTED"], variants: {
        SUPPORTED: { prompt: "Your list says rice. The sign lists stationery in A, grains in B, tools in C and the staffed desk at the door. Fill the route card one box at a time. Add where to ask if the shelf sign has changed.", responseMode: "drawing", supports: ["four empty boxes", "sign facts stay visible"] },
      } },
    },
    accessible({
      id: "life-35-directory-check", title: "Handle an unclear sign", skillId: DIRECTORY,
      type: "tap", phase: "formative_check", difficulty: "core", assetRefs: ["route-board"], choices: choices(0, "Ask staffed desk", "Try locked door", "Choose a bystander"),
    }, "The list says tape. The paper directory is smudged where the tools aisle should be. A staffed service desk is by the entrance.",
    [
      "Choose the reliable next step to find the aisle.",
      "The aisle is unreadable. Find the clearly identified place to ask.",
      "Sign unclear. Pick where to ask.",
      "Use the entrance label to locate an available verified help point.",
      "Offer a raised entrance marker, the smudged sign, and candidate locations. Read each without indicating which to choose.",
    ]),
    accessible({
      id: "life-35-directory-reteach", title: "Separate the item from the section", skillId: DIRECTORY,
      type: "narration", phase: "reteach", difficulty: "intro", assetRefs: ["market-directory"],
    }, "Rice is an item. Dry food is a department. The practice market lists dry food in aisle B.",
    [
      "Follow item to department to aisle. If signs disagree, check with the staffed desk.",
      "Move the rice card to dry food, then to B. Keep both labels visible.",
      "Rice, dry food, B. Desk if the sign is unclear.",
      "Trace the two links on the sign. Pause or replay either link.",
      "Model rice, dry food and B with three large labeled tiles. Show where the help marker sits separately.",
    ]),
    accessible({
      id: "life-35-directory-transfer", title: "Use a different directory", skillId: DIRECTORY,
      type: "multiple_choice", phase: "transfer", difficulty: "stretch", tags: ["context:community_places_library_clinic_gym"], choices: choices(2, "1: books", "3: tickets", "2: model kits"),
    }, "At a fictional museum visitor center, counter 1 is for book pickup, counter 2 is for model kits and counter 3 is for tickets. Your activity pass says to collect a model train kit.",
    [
      "Match the item to its section and choose the counter.",
      "Find the kind of thing on the list. Compare it with all three counter labels.",
      "Model train kit. Pick its counter.",
      "Compare the item card with all three category cards and signal one route.",
      "Make three raised counter markers. Read their category names and present the item card before scanning the choices.",
    ]),
    accessible({
      id: "life-35-directory-summative", title: "Choose an aisle and a fallback", skillId: DIRECTORY,
      type: "tap", phase: "summative", difficulty: "core", tags: ["context:stores_and_shopping_trips"], choices: choices(2, "C / ask a visitor", "A / staffed desk", "C / staffed desk"),
      rubric: rubric(
        ["aisle", "Match the item to the category on the sign.", "Selects an unrelated aisle.", "Finds the tools category without following its aisle.", "Selects the route to C for rulers."],
        ["fallback", "Choose a clearly identified help point if needed.", "Picks an unverified person or restricted place.", "Recognizes a need to ask without locating the point.", "Chooses the staffed desk if shelf signs are unclear."],
      ),
    }, "A school market has paper in A, food in B and tools including rulers in C. A staffed desk is by the entrance. You need a ruler.",
    [
      "Choose a plan with both an aisle to try and a place to ask if the shelf sign is unclear.",
      "Match the ruler to the sign, then compare the help points in the plans.",
      "Ruler aisle plus help place. Pick a full plan.",
      "Trace the directory row and select a plan with a verified fallback.",
      "Offer large aisle markers and a separate staffed desk marker. Let the learner direct the search and select one complete plan.",
    ]),

    accessible({
      id: "life-35-receipt-instruction", title: "Match charges one line at a time", skillId: RECEIPT,
      type: "narration", phase: "instruction", difficulty: "intro", assetRefs: ["receipt-example"],
    }, "The shelf says notebook $2.40 and tape $1.60. The receipt lists notebook $2.40 and tape $2.10.",
    [
      "Match each item to its line. The tape line is 50¢ higher. Show that line and its shelf label at the pretend service desk.",
      "Compare the notebook pair first. Then compare the tape pair and identify the line to check.",
      "Notebook matches. Tape costs 50¢ more on receipt. Show the tape line.",
      "Follow both item names across the records. Mark the tape pair as the example.",
      "Pair large item labels with two price cards each. Model the notebook match and the tape difference before pointing to the service desk marker.",
    ]),
    accessible({
      id: "life-35-receipt-guided", title: "Find the repeated line", skillId: RECEIPT,
      type: "multiple_choice", phase: "guided_practice", difficulty: "intro", assetRefs: ["receipt-board"], choices: choices(0, "Glue charged twice", "Card is missing", "Both items match"),
    }, "Your practice basket has one glue for $1.50 and one card for $2.20. The receipt lists glue $1.50, glue $1.50 and card $2.20.",
    [
      "Match items to charges and choose the issue to point out.",
      "Place one marker per item in the basket. Then match each charge to a marker.",
      "One glue in basket. Compare all receipt lines.",
      "Follow each line to an item and signal the issue.",
      "Offer one glue tile, one card tile and the three raised receipt lines. Let the learner direct matches before scanning the reports.",
    ]),
    accessible({
      id: "life-35-receipt-independent", title: "Find a price mismatch", skillId: RECEIPT,
      type: "multiple_choice", phase: "independent_practice", difficulty: "core", choices: choices(2, "Brush; 45¢ high", "Both match", "Pad; 45¢ low"),
    }, "One brush is tagged $3.25 and one pad $4.50. The receipt shows brush $3.25 and pad $4.05.",
    [
      "Compare the items and shelf labels with the receipt. Select the discrepancy.",
      "Pair by item name first. Then compare prices and calculate any difference.",
      "Match brush and pad. Pick the line and difference.",
      "Keep the two columns in view. Signal which row differs and by how much.",
      "Use large side-by-side item and charge records. Read all prices and let the learner compare before scanning.",
    ]),
    {
      id: "life-35-receipt-draw", title: "Make a service-desk check note", skillId: RECEIPT,
      type: "draw", phase: "independent_practice", difficulty: "core", assetRefs: ["receipt-board"],
      prompt: "Your mock basket has one pencil marked $0.65 and one folder marked $1.20. The receipt says pencil $0.65 and folder $1.70. Make a note or diagram matching each charge to its shelf label. Mark what you would ask the desk to check.",
      rubric: rubric(
        ["matching", "Compare each item with its receipt line.", "Records no reliable match.", "Pairs one item with its line or omits a price.", "Pairs both items with their correct shelf and receipt prices."],
        ["question", "Show the specific issue to ask about.", "No issue is communicated.", "Marks the folder but gives no comparison.", "Flags the folder charge 50¢ higher and asks the desk to check it."],
      ),
      evidenceClaim: { demand: "independent_generation", note: "Score the learner's own audit and service-desk note." },
      adaptations: { functioningLevels: ["STANDARD", "SUPPORTED"], variants: {
        SUPPORTED: { prompt: "Basket: pencil $0.65, folder $1.20. Receipt: pencil $0.65, folder $1.70. Add one item at a time to the blank check note. Mark the line to ask the desk about and why.", responseMode: "drawing", supports: ["paired rows", "blank question box"] },
      } },
    },
    accessible({
      id: "life-35-receipt-check", title: "Check counts before prices", skillId: RECEIPT,
      type: "tap", phase: "formative_check", difficulty: "core", choices: choices(1, "Price is wrong", "One extra cup", "Nothing differs"),
    }, "The mock basket has one cup tagged $2.00. The receipt has two cup lines at $2.00 each.",
    [
      "Identify whether the quantity, unit price or neither needs checking.",
      "Count cup items and receipt entries separately, then compare the unit prices.",
      "One cup. Two receipt lines. Choose what differs.",
      "Mark the item count and line count in separate spots. Signal the difference.",
      "Offer one large cup marker and both receipt line cards at the same price. Wait for the learner to compare before scanning.",
    ]),
    accessible({
      id: "life-35-receipt-reteach", title: "Check lines even if totals match", skillId: RECEIPT,
      type: "narration", phase: "reteach", difficulty: "intro", assetRefs: ["receipt-board"],
    }, "Shelf: markers $2.00 and clips $1.00. Receipt: markers $2.25 and clips $0.75. Both totals equal $3.00.",
    [
      "Compare by item. The markers are 25¢ high and the clips 25¢ low even though the total matches.",
      "Cover the totals. Compare the marker pair and then the clip pair. Notice both changes.",
      "Same total. Check each line. Both prices differ.",
      "Match the item names before comparing the paired amounts.",
      "Show the two shelf cards beside the two receipt cards. Model checking one pair at a time without using the total as the check.",
    ]),
    accessible({
      id: "life-35-receipt-transfer", title: "Ask about a line in a new setting", skillId: RECEIPT,
      type: "multiple_choice", phase: "transfer", difficulty: "stretch", tags: ["context:school_classroom_and_campus"], choices: choices(0, "Check $3.40 ticket", "Check the free map", "All lines match"),
    }, "At a fictional school theater fundraiser, one ticket is marked $2.40 and one map is free. The receipt charges ticket $3.40 and map $0.00.",
    [
      "Choose what to ask the pretend desk to check. Show the relevant receipt line and label.",
      "Compare ticket to ticket and map to map. Pick the request tied to the mismatch.",
      "Compare two lines. Choose a specific request.",
      "Signal the item and request using the receipt and its shelf label.",
      "Offer tactile ticket and map records with all amounts. Let the learner match them before scanning the requests.",
    ]),
    accessible({
      id: "life-35-receipt-summative", title: "Choose the report for an extra charge", skillId: RECEIPT,
      type: "tap", phase: "summative", difficulty: "core", tags: ["context:stores_and_shopping_trips"], choices: choices(2, "Reprice sketchbook", "Reprice eraser", "Check extra eraser"),
      rubric: rubric(
        ["type-of-issue", "Distinguish a repeated charge from a price mismatch.", "Reports no issue or a price problem.", "Flags an extra charge without identifying what was repeated.", "Selects the duplicated line as the issue to check."],
        ["item", "Identify the item with an extra charge.", "Flags the sketchbook or no item.", "Recognizes the receipt has extra lines without identifying the eraser.", "Selects the extra eraser line to show at the desk."],
      ),
    }, "The basket contains one sketchbook tagged $4.20 and one eraser tagged $0.80. The receipt lists sketchbook $4.20, eraser $0.80 and eraser $0.80.",
    [
      "Match the items, then select the report you would deliver to the pretend service desk. In partner practice, show or read that same report to the person playing the desk worker.",
      "Check each item and count its receipt lines. Choose a report to show at the pretend service desk.",
      "Match basket and receipt. Choose the report for the desk.",
      "Point to each item and matching line. Signal which report you would deliver to the pretend desk.",
      "Offer a large item marker for each basket item and three fixed receipt strips. Let the learner direct matches and choose which issue to communicate.",
    ]),
  ],
};

// The seal binds the candidate for validation. The curriculum owner reviews the PR.
export const lifeSkills35Fall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Queue",
  reviewedAt: DATE,
  standards: [CHANGE, DIRECTORY, RECEIPT],
  releaseNotes: "AI-authored Compass candidate. Three fictional shopping lessons cover counting change, following a store directory and checking receipt lines.",
});
