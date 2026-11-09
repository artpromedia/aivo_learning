import { sealAuthoredPack } from "../digest.js";
import type { Activity, Asset, ContentPack, Rubric } from "../types.js";

const DEFINE = "ngss.HS-ETS1-1.stem";
const DECOMPOSE = "ngss.HS-ETS1-2.stem";
const EVALUATE = "ngss.HS-ETS1-3.stem";
const SIMULATE = "ngss.HS-ETS1-4.stem";
const DATE = "2026-11-07T00:00:00Z";
const MODEL = "This is an illustrative engineering case with invented records. Use the supplied models and existing safety arrangements.";

function card(id: string, title: string, lines: readonly string[]): Asset {
  const height = 71 + lines.length * 26;
  return {
    id, kind: "inline_svg",
    src: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 650 ${height}"><rect x="9" y="9" width="632" height="${height - 18}" rx="8" fill="#eef3f5" stroke="#2e4a5b"/><g font-family="sans-serif" fill="#183346"><text x="24" y="36" font-size="18" font-weight="bold">${title}</text>${lines.map((line, i) => `<text x="24" y="${65 + i * 26}" font-size="15">${line}</text>`).join("")}</g></svg>`,
    alt: `${title}. ${lines.join(" ")}`,
  };
}

const waterBrief = card("forge-hs-water-brief", "Water-access design packet", [
  "Existing supply already meets the required water-quality standard.",
  "120 households agreed on 20 L delivered per household each day.",
  "Resource cap: $6,000. Local training available: at most 2 hours.",
  "Repairs must use stocked local parts and finish within 24 hours.",
  "These project targets describe this case, not personal water needs.",
]);
const warningFlow: Asset = {
  id: "forge-hs-warning-flow", kind: "inline_svg",
  src: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 161"><rect width="640" height="161" fill="#fff"/><g fill="#e7f0f5" stroke="#284c62"><rect x="12" y="45" width="176" height="74" rx="8"/><rect x="232" y="45" width="176" height="74" rx="8"/><rect x="452" y="45" width="176" height="74" rx="8"/></g><path d="M190 82h37m-8-6l8 6-8 6m191-6h37m-8-6l8 6-8 6" fill="none" stroke="#284c62" stroke-width="3"/><g fill="#183346" font-family="sans-serif" text-anchor="middle"><text x="320" y="27" font-size="18" font-weight="bold">Model warning-system handoffs</text><text x="100" y="73" font-size="15">Measure level</text><text x="100" y="99" font-size="13">Timestamp + value</text><text x="320" y="73" font-size="15">Transmit packet</text><text x="320" y="99" font-size="13">Received packet</text><text x="540" y="73" font-size="15">Deliver message</text><text x="540" y="99" font-size="13">Reach + receipt</text><text x="320" y="145" font-size="13">Trace the data between subsystems.</text></g></svg>`,
  alt: "Three model subsystems in order: measurement outputs a timestamp and value; transmission outputs a received packet; delivery outputs a message reaching its audience with a receipt.",
};
const taskWorkspace = card("forge-hs-task-workspace", "Blank subsystem workspace", [
  "Subproblem 1: input ______ output ______",
  "Subproblem 2: input ______ output ______",
  "Subproblem 3: input ______ output ______",
  "Add dependency arrows and a separate audience receipt check.",
]);
const transportCard = card("forge-hs-transport", "Rural transport proposal records", [
  "A: $80k; safety 4/5; on-time 96%; appearance 3/5.",
  "A: 18 model kg emissions/day; route enters heritage plaza.",
  "B: $88k; safety 5/5; on-time 98%; appearance 4/5.",
  "B: 12 model kg emissions/day; route avoids heritage plaza.",
  "C: $70k; safety 3/5; on-time 99%; appearance 5/5.",
  "C: 10 model kg emissions/day; route avoids heritage plaza.",
  "All figures come from this illustrative project packet.",
]);

interface RunResult {
  capacity: number;
  excess: number;
  closed: boolean;
  distanceKm: number;
  travelMin: number;
  addedCost: number;
}

// An illustrative one-event model. Runoff controls road availability,
// which selects the traffic route. It is evaluated here, without claiming
// that selecting a response executes a learner-controlled simulation.
function runRunoffTraffic(capacity: number, rain = 80): RunResult {
  const excess = Math.max(0, rain - capacity);
  const closed = excess > 40;
  const distanceKm = closed ? 9 : 4;
  return {
    capacity, excess, closed, distanceKm,
    travelMin: distanceKm / 30 * 60,
    addedCost: Math.max(0, capacity - 20) * 400,
  };
}

const baseline = runRunoffTraffic(20);
const upgrade = runRunoffTraffic(40);
const largeUpgrade = runRunoffTraffic(50);
const storm = runRunoffTraffic(40, 100);
const runoffCard = card("forge-hs-runoff", "Computed model runs at rain = 80 mm", [
  `Capacity ${baseline.capacity} mm: excess ${baseline.excess} mm; road closed.`,
  `Route ${baseline.distanceKm} km; travel ${baseline.travelMin} min; added cost $${baseline.addedCost}.`,
  `Capacity ${upgrade.capacity} mm: excess ${upgrade.excess} mm; road open.`,
  `Route ${upgrade.distanceKm} km; travel ${upgrade.travelMin} min; added cost $${upgrade.addedCost}.`,
  `Capacity ${largeUpgrade.capacity} mm: excess ${largeUpgrade.excess} mm; road open.`,
  `Route ${largeUpgrade.distanceKm} km; travel ${largeUpgrade.travelMin} min; added cost $${largeUpgrade.addedCost}.`,
  "Only drainage capacity differs across these three runs.",
]);
const runoffRules = card("forge-hs-model-rules", "Illustrative runoff and traffic rules", [
  "Excess runoff = max(0, rain − drainage capacity), in mm.",
  "Excess above 40 mm closes the short road.",
  "Open: 4 km. Closed: 9 km detour. Both use 30 km/h.",
  "Travel minutes = route km ÷ 30 × 60.",
  "Added cost = $400 per mm of capacity above 20 mm.",
  "Targets: travel at most 12 min; added cost at most $10,000.",
]);

const waterFacts = "The packet’s existing supply already meets the required water-quality standard. The distribution project serves 120 households, with an agreed service target of 20 L per household per day. It has a $6,000 resource cap. Local training may take at most 2 hours. Repairs must use locally stocked parts and finish within 24 hours. These are project service requirements, not personal water-use advice.";
const floodFacts = "A simulated distributed flood-warning problem has three tasks. Measurement turns a sensor signal into a timestamped water-level reading. Transmission sends that packet from the measurement site to the center and records whether it arrives. Delivery turns the received reading and the model’s decision rule into an accessible warning message, with receipt confirmation. The project is a classroom model, not an operational emergency system.";
const transportFacts = "The rural transport packet sets mandatory gates: cost at most $90k and safety at least 4/5. Among proposals that pass, rank on-time reliability first, documented community and environmental priorities second, cost third and appearance fourth. Community records prioritize keeping vehicles out of a heritage plaza and lowering model emissions. Appearance scores come from the same local panel. A: $80k, safety 4, on-time 96%, appearance 3, emissions 18 model kg/day, route enters plaza. B: $88k, safety 5, on-time 98%, appearance 4, emissions 12, route avoids plaza. C: $70k, safety 3, on-time 99%, appearance 5, emissions 10, route avoids plaza.";
const runoffFacts = "The illustrative model computes excess runoff = max(0, rain − capacity) in mm. Excess above 40 mm closes a road, switching travel from a 4 km route to a 9 km detour. Both routes use a fixed 30 km/h, so travel time = distance ÷ 30 × 60 minutes. Added cost is $400 per mm of capacity above the existing 20 mm. Targets are travel at most 12 minutes and added cost at most $10,000. At fixed rain 80 mm, capacities 20, 40 and 50 mm are compared. The rules omit variable speeds and many drainage conditions.";

type Cues = readonly [supported: string, lowVerbal: string, nonVerbal: string, facilitator: string];
type Criterion = readonly [id: string, description: string, emerging: string, developing: string, secure: string];
function rubric(...criteria: [Criterion, Criterion]): Rubric {
  return {
    criteria: criteria.map(([id, description, emerging, developing, secure]) => ({
      id, description,
      levels: [
        { score: 0, label: "Emerging", descriptor: emerging },
        { score: 1, label: "Developing", descriptor: developing },
        { score: 2, label: "Secure", descriptor: secure },
      ],
    })),
  };
}
function access(facts: string, cues: Cues): NonNullable<Activity["adaptations"]> {
  const prompt = (cue: string) => `${MODEL}\n\n${facts}\n\n${cue}`;
  const [supported, low, nonverbal, facilitator] = cues;
  return {
    functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
    variants: {
      SUPPORTED: { prompt: prompt(supported), responseMode: "selection", supports: ["Keep the complete packet available.", "Check one condition at a time."] },
      LOW_VERBAL: { prompt: prompt(low), responseMode: "selection", supports: ["Use concise task cues.", "Accept a selected answer without speech."] },
      NON_VERBAL: { prompt: prompt(nonverbal), responseMode: "selection", supports: ["Fixed option positions.", "Use the learner’s agreed access signal."] },
      PRE_SYMBOLIC: { prompt: prompt(`Facilitator: ${facilitator}`), responseMode: "selection", supports: ["Large fixed boards without loose small parts.", "Read every full option in displayed order, wait equally and confirm the response."] },
    },
  };
}
function teach(
  id: string, skillId: string, title: string, phase: "instruction" | "guided_practice" | "reteach",
  facts: string, text: string, assets: Asset[], cues: Cues,
): Activity {
  return {
    id, skillId, title, phase, type: "narration", difficulty: "intro",
    prompt: `${MODEL}\n\n${facts}\n\n${text}`, assetRefs: assets.map(asset => asset.id),
    adaptations: access(`${facts}\n\n${text}`, cues),
    evidenceClaim: { demand: "unscored_expression", note: "This worked example models the process and supports unscored rehearsal." },
  };
}
interface Item {
  id: string; skillId: string; title: string;
  phase: "guided_practice" | "independent_practice" | "formative_check" | "transfer" | "summative";
  facts: string; task: string; labels: readonly [string, string, string]; key: 0 | 1 | 2;
  assets?: Asset[]; rubric?: Rubric; context?: string;
}
function select(item: Item, cues: Cues): Activity {
  return {
    id: item.id, skillId: item.skillId, title: item.title, phase: item.phase,
    type: item.phase === "guided_practice" ? "match" : item.phase === "formative_check" ? "tap" : "multiple_choice",
    difficulty: item.phase === "transfer" ? "stretch" : "core",
    prompt: `${MODEL}\n\n${item.facts}\n\n${item.task}`,
    choices: item.labels.map((label, index) => ({ id: `choice-${index + 1}`, label, correct: index === item.key })),
    ...(item.assets ? { assetRefs: item.assets.map(asset => asset.id) } : {}),
    ...(item.rubric ? { rubric: item.rubric } : {}),
    ...(item.context ? { tags: [`context:${item.context}`] } : {}),
    adaptations: access(item.facts, cues),
    evidenceClaim: { demand: "recognition", note: "The selected response identifies a requirement, dependency, tradeoff or supplied model result." },
  };
}
function construct(
  id: string, skillId: string, title: string, facts: string, task: string,
  supported: string, assets: Asset[], scoring: Rubric,
): Activity {
  return {
    id, skillId, title, phase: "independent_practice", type: "draw", difficulty: "stretch",
    prompt: `${MODEL}\n\n${facts}\n\n${task}`, assetRefs: assets.map(asset => asset.id), rubric: scoring,
    evidenceClaim: { demand: "independent_generation", note: "Score the learner’s own annotated model or design record. It does not establish a field-tested design." },
    adaptations: {
      functioningLevels: ["STANDARD", "SUPPORTED"],
      variants: { SUPPORTED: {
        prompt: `${MODEL}\n\n${facts}\n\n${supported}`, responseMode: "drawing",
        supports: ["Provide a blank organizer without completed requirements or outputs.", "Keep all evidence and units available."],
      } },
    },
  };
}

const draft: Omit<ContentPack, "review"> = {
  id: "stem-engineering-9-12-fall-2026",
  title: "STEM Engineering · Grades 9–12 · Fall 2026",
  version: "1.0.0", schemaVersion: 1, subject: "stem_engineering", gradeBand: "9",
  skillGraphRefs: ["ngss-engineering-design-6-12"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0", publishedAt: DATE,
  defaultAdaptations: { extraThinkingTimeMs: 8000, forceSubtitles: true, reducedMotion: true },
  levelAdaptations: {
    STANDARD: { description: "Translate a packet into requirements, map subsystem handoffs and evaluate tradeoffs and computational outputs.", supports: ["dated or labeled project records", "blank criteria and model diagrams"], responseModes: ["selection", "drawing"] },
    SUPPORTED: { description: "Keep all data while checking one requirement, handoff or output at a time.", supports: ["one comparison per step", "blank records with units"], responseModes: ["selection", "drawing"] },
    LOW_VERBAL: { description: "Use compact cues and choose a result with the full packet available.", supports: ["short cues", "nonspoken responses"], responseModes: ["selection"] },
    NON_VERBAL: { description: "Use stable record layouts and an established signal to select a requirement or model comparison.", supports: ["fixed choice positions", "neutral partner scan"], responseModes: ["selection", "pointing", "eye_gaze"] },
    PRE_SYMBOLIC: { description: "Use large fixed system boards and a facilitator who reads all inputs, requirements and candidate outputs before recording the learner’s signal.", supports: ["one-piece boards without small loose parts", "equal wait time and confirmed response"], responseModes: ["selection", "gesture"] },
  },
  assets: [waterBrief, warningFlow, taskWorkspace, transportCard, runoffCard, runoffRules],
  activities: [
    teach(
      "forge-hs-define-teach", DEFINE, "Turn a documented need into a testable requirement", "instruction",
      `${waterFacts} The delivery target is 120 × 20 = 2,400 L per day. Local parts and repair within 24 hours express maintainability. The resource and training limits are constraints.`,
      "Annotate each requirement with the packet statement that supports it. These distribution requirements do not replace the supply’s separate water-quality standard.",
      [waterBrief], [
        "Follow the household count and service amount into the capacity target. Then match maintainability, cost and training to their evidence.",
        "2,400 L/day. Local repair within 24 hours. Cap $6,000 and 2 training hours.",
        "Track each documented need to its requirement field. Signal to replay either the calculation or a constraint.",
        "Use a wide packet-to-requirement board. Model the household calculation, then read each need beside its resulting requirement.",
      ],
    ),
    teach(
      "forge-hs-define-worked", DEFINE, "Work a second water-access brief", "guided_practice",
      "A separate practice packet serves 40 households at an agreed 25 L per household per day from an approved supply. Resources are capped at $2,000, training at 1 hour, and local-parts repairs must finish within 12 hours.",
      "Calculate minimum capacity as 40 × 25 = 1,000 L/day. Keep locally stocked parts and repair within 12 hours as maintainability requirements. Record $2,000 and 1 training hour as caps. Each field comes from a different documented need, so a large capacity cannot compensate for exceeding the training limit.",
      [], [
        "Follow each second-packet input into the worked brief. Check the multiplication, then the three noncapacity fields.",
        "40 times 25 gives 1,000 L/day. Add local repair, $2,000 cap and 1 training hour.",
        "Track every second-packet fact to its completed requirement. Signal to replay one field.",
        "Read the separate practice packet on a large fixed board. Model the household multiplication and the three remaining fields, keeping this case separate from the reference packet.",
      ],
    ),
    select({
      id: "forge-hs-define-guide", skillId: DEFINE, title: "Match the capacity target to the service need",
      phase: "guided_practice", facts: waterFacts, assets: [waterBrief],
      task: "What is the minimum daily system capacity required by the agreed household service target?",
      labels: ["240 L/day", "2,400 L/day", "24,000 L/day"], key: 1,
    }, [
      "Use the household count and daily amount per household to calculate the minimum required target.",
      "Households times amount. Pick the minimum target.",
      "Inspect the two capacity inputs and select the minimum required daily capacity with litres-per-day units.",
      "Provide two large input fields for households and litres per household. Ask for the minimum required daily capacity, then read all values and scan the three candidates without multiplying aloud.",
    ]),
    select({
      id: "forge-hs-define-practice", skillId: DEFINE, title: "Check a requirement set against every packet condition",
      phase: "independent_practice",
      facts: waterFacts + " Spec A sets 2,400 L/day, local repairs within 24 hours, $6,500 and 2 training hours. Spec B sets 2,400 L/day, local repairs within 24 hours, $5,900 and 2 training hours. Spec C sets 2,400 L/day, repairs using specialist-only imported parts, $5,800 and 1 training hour.",
      task: "Which specification meets every documented requirement?",
      labels: ["Spec A", "Spec B", "Spec C"], key: 1,
    }, [
      "Check capacity, maintainability, resources and training for each specification before choosing.",
      "Check all four conditions. Pick a full match.",
      "Compare each specification with the complete packet and select one consistent set.",
      "Use one large card per full specification. Read every field neutrally and scan the three cards in displayed order.",
    ]),
    construct(
      "forge-hs-define-record", DEFINE, "Write a traceable design brief",
      waterFacts, "Create a four-field brief with a measurable capacity target, maintainability requirement, resource cap and training limit. Annotate each field with the community need that supports it.",
      "Fill capacity, maintainability, cost and training fields. For each, include a measurable limit and name the packet evidence it comes from.",
      [waterBrief], rubric(
        ["measurable-specification", "State all four testable requirements.", "Gives no measurable requirement.", "States two or three requirements or omits a relevant limit.", "States at least 2,400 L/day, local repairs within 24 hours, cost at most $6,000 and training at most 2 hours."],
        ["need-trace", "Connect each requirement to a documented need.", "Gives unsupported personal preferences.", "Connects some requirements to the packet without tracing all four.", "Connects capacity to household service, repairs to local access, resources to the cap and training to available time."]),
    ),
    select({
      id: "forge-hs-define-check", skillId: DEFINE, title: "Distinguish a documented constraint from a preference",
      phase: "formative_check", facts: waterFacts, assets: [waterBrief],
      task: "Which condition is a documented limit on specialized training?",
      labels: ["At most 2 hours", "Any training time", "Color chosen later"], key: 0,
    }, [
      "Find what the packet says is available for training. Choose the matching limit.",
      "Read training availability. Pick its limit.",
      "Inspect the packet’s training statement and select the constraint it supports.",
      "Read the complete packet, then scan all three proposed training conditions without emphasizing one.",
    ]),
    teach(
      "forge-hs-define-reteach", DEFINE, "Separate the service target from the resource cap", "reteach",
      `${waterFacts} Capacity describes what the distribution system must deliver. The $6,000 cap limits what the design may use. A low-cost design still fails if it cannot meet capacity or repair needs.`,
      "A requirement set needs both useful performance measures and constraints. Meeting one field does not substitute for checking the others.",
      [waterBrief], [
        "Follow the capacity and resource fields separately, then check repair and training limits.",
        "Delivery target and spending cap are different. Keep both.",
        "Compare performance and resource fields on the same board. Signal to replay a field.",
        "Use two large fixed field types, performance and constraints. Model matching all four packet needs without dropping a field.",
      ],
    ),
    select({
      id: "forge-hs-define-transfer", skillId: DEFINE, title: "Recalculate a brief for a second site",
      phase: "transfer", context: "second-distribution-site",
      facts: "A second illustrative distribution site uses an approved supply. Its agreed project service is 24 L/day for each of 80 households. Resources are capped at $4,000, training at 1 hour, and locally stocked repairs must take no more than a day.",
      task: "Which minimum daily capacity target is supported by this site’s service record?",
      labels: ["1,920 L/day", "2,400 L/day", "3,200 L/day"], key: 0,
    }, [
      "Use this site’s count and service amount to find the minimum required daily capacity. Keep its distinct limits in the brief.",
      "New site. Find the minimum target: 80 times 24.",
      "Inspect the new inputs and select the minimum daily capacity target with the same units.",
      "Use a wide second-site board with the changed count and service amount. Ask for the minimum daily capacity and scan the three target values without reusing the first site’s calculation.",
    ]),
    select({
      id: "forge-hs-define-assess", skillId: DEFINE, title: "Select a traceable maintainability requirement",
      phase: "summative", facts: waterFacts + " Requirement A allows any spare part if it looks durable. B requires local parts but sets no repair time. C requires locally stocked parts and repair within 24 hours.",
      task: "Which requirement links maintainability to the documented local need?",
      labels: ["A: any durable", "B: local, no time", "C: local, 24 h"], key: 2,
      rubric: rubric(
        ["local-parts", "Retain the local-parts requirement.", "Allows unspecified durable parts with no local availability condition.", "Identifies the local supply need without selecting a specification.", "Selects locally stocked parts."],
        ["repair-time", "Retain a measurable repair-time limit.", "Accepts an unbounded repair interval.", "Retains local parts but omits repair time.", "Selects repair within 24 hours."]),
    }, [
      "Check whether each requirement includes both the kind of spare part and a repair limit.",
      "Local parts and repair time. Pick a full requirement.",
      "Compare both maintainability conditions before selecting the whole specification.",
      "Read the three full requirements, with the source’s local-parts and repair-time fields visible. Scan the labeled choices without completing the match.",
    ]),
    teach(
      "forge-hs-decompose-teach", DECOMPOSE, "Separate functions and preserve handoffs", "instruction",
      `${floodFacts} Each task solves a different subproblem. A timestamped reading leaves measurement, becomes the transmission input, and reaches delivery as a received packet. Delivery still has to turn that packet into a message the intended audience can access.`,
      "A working sensor alone does not show that a warning reached anyone. Check the input and output of every subproblem.",
      [warningFlow], [
        "Trace the same reading through all three tasks. Name what each task receives and produces.",
        "Measure, transmit, deliver. Follow the data between them.",
        "Inspect the three handoffs in order. Signal to replay one input-output link.",
        "Use a wide three-part board with fixed arrows. Model the raw signal entering measurement, the packet crossing transmission, and the accessible message leaving delivery.",
      ],
    ),
    teach(
      "forge-hs-decompose-worked", DECOMPOSE, "Work through one warning-data handoff", "guided_practice",
      "A second classroom flood-warning model has a sensor that produces a raw signal. The measurement module converts it to a reading of 50 cm at 14:05. A link carries that timestamped packet to a hub. The model rule calls for a notice, and the hub prepares text and an agreed visual cue for the audience.",
      "Measurement takes the raw signal and outputs the dated 50 cm reading. Transmission takes that packet and outputs confirmed hub arrival. Delivery takes the received reading and model rule, outputs the accessible notice, and checks audience receipt. Hub arrival alone confirms only the middle handoff.",
      [warningFlow], [
        "Follow the worked raw-signal conversion, packet arrival and notice receipt as three separate tasks.",
        "Raw signal to dated reading. Packet to hub. Notice to audience. Three checks.",
        "Inspect each worked input-output pair and signal to replay the boundary between two tasks.",
        "Use three large function fields. Model the 14:05 reading leaving measurement, arriving at the hub and then becoming a notice with a separate receipt check.",
      ],
    ),
    select({
      id: "forge-hs-decompose-guide", skillId: DECOMPOSE, title: "Match an input to the transmission task",
      phase: "guided_practice", facts: floodFacts, assets: [warningFlow],
      task: "What is the input to transmission in this model?",
      labels: ["Raw sensor signal", "Timestamped packet", "Audience receipt"], key: 1,
    }, [
      "Follow what leaves measurement. Match it to the next task’s input.",
      "What enters transmission?",
      "Trace the measurement-to-transmission handoff and select its data product.",
      "Read all three task descriptions on a large fixed board. Scan the candidate inputs in displayed order without moving a data marker first.",
    ]),
    select({
      id: "forge-hs-decompose-practice", skillId: DECOMPOSE, title: "Locate a failure after data arrives",
      phase: "independent_practice",
      facts: floodFacts + " In a trial, the center receives a valid timestamped level packet. The model’s decision rule produces a warning, but the only output is an audio message. The intended audience includes people who need a text format.",
      task: "Which subproblem needs revision for this documented gap?",
      labels: ["Measurement only", "Transmission only", "Message delivery"], key: 2,
    }, [
      "Check which handoffs succeeded and where the audience requirement is not met.",
      "Packet arrived. Text needed. Pick the subproblem.",
      "Inspect the trial record against each task’s output. Select the task containing the documented gap.",
      "Present the received-packet record and audience-format need as separate fixed cards. Read every task option neutrally before the learner chooses.",
    ]),
    construct(
      "forge-hs-decompose-map", DECOMPOSE, "Draw a task map with inputs and outputs",
      "A classroom island-settlement model begins with raw signals from two distant water-level sensors. A center must receive dated readings to apply its model decision rule. Two neighborhoods need the resulting notice in text and an agreed visual form. The project must separately check whether data reached the center and whether the audience received the notice. No operational warning is being issued.",
      "Decompose this goal into three subproblems. For each, state the required input and output. Connect each output to the next input and mark one check that distinguishes transmission success from delivery success.",
      "Use the blank workspace to create three functional tasks. Fill an input and output for each, connect the handoffs, and add a check for audience receipt that is separate from data arrival at the center.",
      [taskWorkspace], rubric(
        ["subproblems-and-io", "Identify all three functions and their distinct inputs and outputs.", "Combines the tasks without identifiable data flow.", "Separates the three tasks but omits or confuses an input-output pair.", "Maps signal to timestamped reading, packet to received packet, and received data plus rule to accessible message and receipt."],
        ["handoff-check", "Trace dependencies and distinguish reception at the center from delivery to the audience.", "Treats a working sensor as proof the audience received a warning.", "Shows dependencies without a distinct audience-delivery check.", "Connects the tasks in order and checks audience receipt separately from center reception."]),
    ),
    select({
      id: "forge-hs-decompose-check", skillId: DECOMPOSE, title: "Interpret an absent receipt carefully",
      phase: "formative_check", facts: floodFacts + " The center logs a received packet and a warning message sent in both formats. No audience receipt is recorded.",
      task: "What does this record establish about delivery?",
      labels: ["Everyone got it", "No one got it", "Receipt not logged"], key: 2,
    }, [
      "Separate a sent message from confirmed reception. Select what the record supports.",
      "Sent is logged. Receipt is missing. Pick the supported status.",
      "Inspect the last handoff and select a conclusion without assuming how the audience responded.",
      "Use fixed sent and receipt fields, leaving receipt blank. Read all three conclusions without supplying a fictional response.",
    ]),
    teach(
      "forge-hs-decompose-reteach", DECOMPOSE, "Avoid replacing a system with a list of devices", "reteach",
      `${floodFacts} A sensor, radio and display name devices. A task map must also state what each does and which data the next part requires. Replacing a radio leaves the measurement and delivery functions necessary.`,
      "Keep functions separate from possible hardware choices so different solutions can preserve the same required handoffs.",
      [warningFlow], [
        "Follow function labels first and device examples second. Keep each input-output requirement unchanged.",
        "Devices can change. Measurement, transmission and delivery remain.",
        "Inspect the functional map and signal to revisit a dependency rather than a device name.",
        "Use three fixed function fields with separate large device cards. Model changing the transmission device while keeping its required packet input and received-packet output.",
      ],
    ),
    select({
      id: "forge-hs-decompose-transfer", skillId: DECOMPOSE, title: "Transfer the task map to another monitoring model",
      phase: "transfer", context: "greenhouse-temperature-model",
      facts: "A classroom greenhouse model measures temperature, transmits a timestamped reading to a hub, then displays a ventilation notice in text and an agreed sound. The hub receives the data. Its screen stays blank and no sound is produced.",
      task: "Which task’s output is missing in this trial?",
      labels: ["Temperature data", "Data transmission", "Notice delivery"], key: 2,
    }, [
      "Trace which handoffs the record confirms. Find the required output that has not appeared.",
      "Data reached hub. No notice. Pick the task.",
      "Compare the trial record with all three task outputs and select the missing one.",
      "Use a wide three-task board with a received-data marker and an empty notice field. Read all options before recording the learner’s signal.",
    ]),
    select({
      id: "forge-hs-decompose-assess", skillId: DECOMPOSE, title: "Select a complete subsystem specification",
      phase: "summative",
      facts: floodFacts + " Record A gives transmission a raw sensor signal and says audience receipt proves it worked. Record B gives it a timestamped packet and requires a confirmed packet arrival at the center. Record C gives it a timestamped packet but defines no output.",
      task: "Which record specifies the transmission subproblem with the correct input and output?",
      labels: ["Record A", "Record B", "Record C"], key: 1,
      rubric: rubric(
        ["transmission-input", "Identify the data product required by transmission.", "Selects the raw signal as the transmission input.", "Recognizes a packet without choosing a full specification.", "Selects a timestamped packet."],
        ["transmission-output", "Specify the required output at the correct handoff.", "Confuses audience receipt with transmission to the center.", "Selects an input without any output.", "Selects confirmed packet arrival at the center, leaving audience receipt to delivery."]),
    }, [
      "Check both ends of each proposed transmission task. Select one complete input-output pair.",
      "Transmission input and output. Pick the full record.",
      "Inspect each pair and compare it with the functional map before selecting.",
      "Read each full specification on a large fixed card. Keep the three task labels visible and avoid tracing an answer before the choice.",
    ]),
    teach(
      "forge-hs-evaluate-teach", EVALUATE, "Apply gates before ranking tradeoffs", "instruction",
      `${transportFacts} C fails the minimum safety gate despite its price and reliability. A and B pass both gates. The stated ranking favors B’s 98% reliability over A’s 96%. B also avoids the plaza, has lower modeled emissions and a higher panel appearance score, while A costs $8k less.`,
      "State the criterion that controls the recommendation and preserve the cost tradeoff. The packet’s priorities determine this comparison.",
      [transportCard], [
        "Check the two gates first, then trace the ranked criteria. Keep A’s lower cost in the final tradeoff field.",
        "C fails safety. A and B pass. B ranks higher; A costs less.",
        "Inspect the qualified proposals and the worked ranking. Signal to replay a gate or a tradeoff.",
        "Use large gate fields and fixed criterion cards. Model removing C for its safety score, then comparing A and B in the packet’s rank order.",
      ],
    ),
    teach(
      "forge-hs-evaluate-worked", EVALUATE, "Work a ranked transport comparison", "guided_practice",
      "A second transport case requires cost at most $75k and safety at least 4. Among eligible options, reliability ranks before community and environmental fit, then cost, then appearance. P costs $65k, safety 4, on-time 94%, avoids a heritage plaza, emits 14 model kg/day and has panel appearance 3. Q costs $72k, safety 5, on-time 97%, avoids the plaza, emits 12 and has appearance 2.",
      "Both pass cost and safety. Q ranks first because 97% on-time exceeds 94% on the highest-ranked preference. Both preserve the plaza, and Q has lower modeled emissions. The tradeoff is $7k more cost and a lower appearance score, which must stay visible even though those preferences rank lower.",
      [], [
        "Check both gates, then follow the criteria in order. Finish with Q’s higher cost and lower appearance score.",
        "Both pass. Q has 97% on-time. Keep its $7k cost and appearance tradeoff.",
        "Inspect the worked gate results, ordered comparison and remaining disadvantages.",
        "Use separate P and Q cards with all figures. Model the two gates, the reliability comparison, the community and environmental fields, then both disadvantages.",
      ],
    ),
    select({
      id: "forge-hs-evaluate-guide", skillId: EVALUATE, title: "Match a proposal to its disqualifying constraint",
      phase: "guided_practice", facts: transportFacts, assets: [transportCard],
      task: "Which proposal fails a mandatory gate?",
      labels: ["A fails appearance", "C fails safety", "B fails cost"], key: 1,
    }, [
      "Separate gates from ranked preferences. Compare each proposal’s cost and safety with the two limits.",
      "Check cost and safety gates. Pick the failure.",
      "Inspect the two mandatory columns before selecting a proposal-and-reason pair.",
      "Read all proposal records on a large board. Mark the gate headings without marking which proposal fails them. Scan the three pairs.",
    ]),
    select({
      id: "forge-hs-evaluate-practice", skillId: EVALUATE, title: "Rank proposals using the documented order",
      phase: "independent_practice", facts: transportFacts, assets: [transportCard],
      task: "Which recommendation follows the gates and ranked criteria?",
      labels: ["C: lowest cost", "A: lower cost", "B: higher on-time"], key: 2,
    }, [
      "Identify eligible proposals, then use the highest-ranked preference before considering lower-ranked differences.",
      "Check gates. Use the stated rank order.",
      "Compare the full records and select a recommendation that follows the packet’s rule.",
      "Read the gate limits and ranking before each proposal card. Keep every metric visible while scanning the recommendations.",
    ]),
    construct(
      "forge-hs-evaluate-grid", EVALUATE, "Build an annotated tradeoff grid",
      transportFacts,
      "Create a grid covering cost, safety, reliability, appearance, and the documented cultural and environmental priorities. Apply both gates, rank the remaining options and annotate which tradeoff most affects your recommendation.",
      "Use a blank grid with all six comparison fields. Mark gate results first. Compare remaining options in the packet’s rank order and explain the controlling tradeoff with figures.",
      [transportCard], rubric(
        ["criteria-and-rank", "Evaluate the full record using gates and the given rank order.", "Selects an unsafe proposal or ignores the stated gates.", "Applies the gates but omits relevant lower-ranked criteria or reverses the ranking.", "Excludes C, compares all fields for A and B and ranks B first under the stated reliability priority."],
        ["documented-tradeoff", "Support the recommendation while preserving its main cost.", "States a preference with no packet evidence.", "Mentions a benefit without its competing cost or documented community relevance.", "Links B’s 98% reliability, plaza route and lower emissions to the priorities while acknowledging its $8k extra cost."]),
    ),
    select({
      id: "forge-hs-evaluate-check", skillId: EVALUATE, title: "Check whether appearance can override a gate",
      phase: "formative_check", facts: transportFacts, assets: [transportCard],
      task: "A reviewer prefers C’s appearance score. Why does that not make C eligible under this packet?",
      labels: ["Safety gate fails", "Appearance is 0", "Cost is over cap"], key: 0,
    }, [
      "Find the reviewer’s preference, then check whether it can replace a mandatory safety requirement.",
      "Can appearance replace the safety gate? Pick the reason.",
      "Compare the stated gate with C’s actual score before selecting the explanation.",
      "Read the reviewer’s preference and the packet’s gate as separate cards. Scan all reasons without changing C’s recorded values.",
    ]),
    teach(
      "forge-hs-evaluate-reteach", EVALUATE, "Keep stakeholder priorities separate from a personal preference", "reteach",
      `${transportFacts} The packet’s plaza priority comes from community records, and appearance from the same local panel. Cost remains relevant even when reliability ranks above it. Changing the cost cap or agreed ranks can change the justified result.`,
      "A recommendation should name the documented priority behind it and explain which alternative benefit it gives up.",
      [transportCard], [
        "Trace each judgment back to a packet field. Compare the reliability advantage with the extra cost.",
        "Use documented priorities. Keep both benefit and cost.",
        "Inspect the ranked fields and the source of each rating. Signal to revisit a comparison.",
        "Use fixed community-priority and panel-rating cards beside the proposal grid. Model distinguishing the two and retaining the cost difference in the tradeoff field.",
      ],
    ),
    select({
      id: "forge-hs-evaluate-transfer", skillId: EVALUATE, title: "Reevaluate after a constraint changes",
      phase: "transfer", context: "revised-rural-transport-budget",
      facts: transportFacts + " The project now has a revised cap of $85k. All other scores, safety limits and ranked priorities stay the same.",
      task: "Which proposal remains eligible under both mandatory gates?",
      labels: ["B", "A", "C"], key: 1,
    }, [
      "Recheck the gates using the revised cap before reusing the previous recommendation.",
      "New cap $85k. Keep the safety gate. Pick the eligible proposal.",
      "Inspect the changed cap and all original safety scores. Select the remaining eligible proposal.",
      "Replace only the cap card on a large fixed grid. Read the updated limit and scan B, A and C without premarking their eligibility.",
    ]),
    select({
      id: "forge-hs-evaluate-assess", skillId: EVALUATE, title: "Use the ranked rubric despite a mixed tradeoff",
      phase: "summative",
      facts: "A second rural transport packet has the same gates: cost at most $90k, safety at least 4. Among eligible options, reliability ranks before community/environment, cost and appearance. Both D and E avoid the heritage plaza. D costs $78k, safety 4, on-time 95%, emissions 12 model kg/day, appearance 3. E costs $82k, safety 4, on-time 97%, emissions 15, appearance 2. Review D chooses D because cost outranks reliability. Review E chooses E for its reliability, while noting higher cost and emissions and lower appearance. Review F rejects both because neither has safety 5.",
      task: "Which record follows the supplied gates and ranks while retaining the tradeoff?",
      labels: ["Review D", "Review E", "Review F"], key: 1,
      rubric: rubric(
        ["gate-and-rank", "Apply the actual thresholds and ranking.", "Requires an invented safety threshold of 5.", "Passes the proposals but elevates cost above reliability.", "Passes both proposals and gives reliability its stated priority."],
        ["mixed-tradeoff", "Retain the disadvantages of the higher-ranked option.", "Rejects both without using the comparison record.", "Chooses by one advantage without accounting for the mixed record.", "Selects E while retaining its higher cost and emissions and lower appearance score."]),
    }, [
      "Check eligibility, then rank and tradeoff. Select the record that preserves all three.",
      "Use the given gates and ranks. Keep the disadvantages too.",
      "Compare each complete record with all metrics and the ordered rubric before choosing.",
      "Use two large complete proposal records and a separate rank strip. Read all three evaluations neutrally before recording the choice.",
    ]),
    teach(
      "forge-hs-simulate-teach", SIMULATE, "Trace a drainage change into a travel outcome", "instruction",
      `${runoffFacts} The program evaluates baseline capacity 20 mm as excess ${baseline.excess} mm, a closed short road and ${baseline.travelMin} minutes on the detour. Capacity 40 gives excess ${upgrade.excess} mm, an open road and ${upgrade.travelMin} minutes at added cost $${upgrade.addedCost}. It meets both targets in this run.`,
      "The model links two systems through road availability. These illustrative results depend on the fixed closure rule, route distances and speed.",
      [runoffCard, runoffRules], [
        "Follow capacity to excess, closure, selected route and travel time. Then check travel and added cost against both limits.",
        "20 to 40 mm capacity changes runoff, road and travel. Check the $8,000 cost.",
        "Track each link from the drainage input to traffic output. Signal to replay a link or a target check.",
        "Use a wide fixed chain with drainage, runoff, closure, route and travel fields. Model both runs in order and then compare the two final targets.",
      ],
    ),
    teach(
      "forge-hs-simulate-worked", SIMULATE, "Work a separate rain-event comparison", "guided_practice",
      "For a separate model event, rain is 70 mm. Excess = max(0, rain − capacity). Above 40 mm closes the road, producing a 9 km route at 30 km/h; otherwise the route is 4 km. Added cost is $400 per mm above capacity 20. Targets remain travel at most 12 minutes and added cost at most $10,000.",
      "At capacity 20, excess is 50 mm, so the road closes and travel is 9 ÷ 30 × 60 = 18 minutes. At capacity 30, excess is 40 mm, so the road stays open and travel is 4 ÷ 30 × 60 = 8 minutes. Added cost is (30 − 20) × $400 = $4,000. The second run meets both targets under this event and model.",
      [runoffRules], [
        "Follow both input-to-route chains, then compare the 8-minute result and $4,000 cost with the two targets.",
        "Rain 70. Capacity 20 gives 18 minutes; capacity 30 gives 8. Cost $4,000.",
        "Inspect the two worked runoff results, route selections and target checks.",
        "Use two wide chains for this 70 mm event. Model each excess, closure and route result, then read the time and cost comparisons without mixing in the 80 mm reference runs.",
      ],
    ),
    select({
      id: "forge-hs-simulate-guide", skillId: SIMULATE, title: "Match the baseline drainage state to traffic",
      phase: "guided_practice", facts: runoffFacts, assets: [runoffCard, runoffRules],
      task: "At capacity 20 mm and rain 80 mm, which road status and travel time does this model give?",
      labels: ["Open, 8 min", "Closed, 8 min", "Closed, 18 min"], key: 2,
    }, [
      "Find excess runoff first. Apply the closure rule, then select the associated route and time.",
      "Baseline runoff, then road, then time. Pick both outputs.",
      "Inspect the baseline inputs and model chain before selecting the paired traffic result.",
      "Read the full baseline row and rules on a large fixed board. Scan each complete status-and-time pair neutrally.",
    ]),
    select({
      id: "forge-hs-simulate-practice", skillId: SIMULATE, title: "Check an upgrade against both limits",
      phase: "independent_practice", facts: runoffFacts,
      task: "Which capacity meets both the travel-time and added-cost limits at rain 80 mm?",
      labels: ["20 mm capacity", "40 mm capacity", "50 mm capacity"], key: 1,
    }, [
      "Calculate road status, travel time and cost for each capacity. Compare both limits before selecting.",
      "Check travel and cost. Pick a capacity that meets both.",
      "Inspect each candidate through the runoff and traffic rules and select a configuration passing both targets.",
      "Offer three full-size capacity cards beside the common rule board. Read both target limits and scan the cards without calculating outputs first.",
    ]),
    {
      ...construct(
        "forge-hs-simulate-trace", SIMULATE, "Annotate the coupled model runs",
        `${runoffFacts} The supplied program’s baseline uses capacity 20 and the comparison run uses 40 at the same rain of 80. Its outputs are: baseline excess 60, road closed, route 9 km, travel 18 min, added cost $0; comparison excess 40, road open, route 4 km, travel 8 min, added cost $8,000.`,
        "Draw a before-and-after chain showing the drainage change, runoff output, closure decision, route and travel time. Check both limits for each run. State one model assumption that could change the conclusion if it were changed. Use the supplied program outputs and distinguish them from a field test.",
        "Use two blank chains, one for each run. Fill capacity, excess, road status, route and travel time using the supplied outputs. Compare each run with both limits and name one assumption that matters.",
        [runoffRules], rubric(
          ["coupled-trace", "Trace the one changed input through both systems.", "Lists outputs without a runoff-to-traffic connection.", "Connects drainage and travel but omits an intermediate closure or route decision.", "Traces 20 to 40 capacity, 60 to 40 excess, closure to open road, 9 to 4 km and 18 to 8 minutes."],
          ["limits-and-assumption", "Evaluate cost and travel while preserving model scope.", "Treats the illustrative result as proof of field performance.", "Checks only one target or names an assumption without explaining its relevance.", "Checks both targets, retains the $8,000 upgrade cost and identifies a relevant assumption such as fixed speed or closure threshold."]),
      ),
      evidenceClaim: {
        demand: "reconstruction",
        note: "The learner annotates supplied computed runs and checks their constraints and assumptions. This does not document a learner-triggered simulation.",
      },
    },
    select({
      id: "forge-hs-simulate-check", skillId: SIMULATE, title: "Choose a controlled comparison of drainage capacity",
      phase: "formative_check",
      facts: runoffFacts + " Comparison A runs capacity 20 then 40 at rain 80 in both. Comparison B changes capacity 20 to 40 while rain changes 80 to 100. Comparison C holds capacity 20 and changes rain 80 to 100.",
      task: "Which comparison changes only the drainage feature?",
      labels: ["Comparison A", "Comparison B", "Comparison C"], key: 0,
    }, [
      "Check which variable changes in each comparison. Select one that holds rain constant while changing capacity.",
      "Change capacity only. Pick a comparison.",
      "Compare the paired inputs for every proposal and select the controlled drainage test.",
      "Read each complete pair of inputs on a fixed card. Keep rainfall and capacity columns separate while scanning the three comparison labels.",
    ]),
    teach(
      "forge-hs-simulate-reteach", SIMULATE, "Check the threshold before choosing a route", "reteach",
      `${runoffFacts} The rule closes the road only when excess is above 40 mm. At rain 80 and capacity 40, excess is exactly 40, so the model keeps the short route open. At capacity 35, excess is 45 and the model switches to the detour.`,
      "A small input change can cross a modeled threshold and produce a larger jump in traffic output. That threshold is an assumption requiring real-world validation before deployment.",
      [runoffCard, runoffRules], [
        "Compare exact excess values with the threshold. Follow how the road status selects a different route.",
        "Exactly 40 stays open. Above 40 closes. Follow the route change.",
        "Inspect the two excess values and the strict greater-than rule. Signal to replay the route selection.",
        "Use a large fixed threshold strip with marks at 40 and 45. Model how each mark maps to a different road status and route.",
      ],
    ),
    select({
      id: "forge-hs-simulate-transfer", skillId: SIMULATE, title: "Recheck a design under a different model event",
      phase: "transfer", context: "larger-rain-event",
      facts: `${runoffFacts} A new run holds capacity at 40 mm but uses rain 100 mm. The program returns excess ${storm.excess} mm, a closed road and ${storm.travelMin} minutes. Its added cost remains $${storm.addedCost}. In the choices, Cost and Time mean whether each project limit is met.`,
      task: "Which verdict applies to both limits in this new run?",
      labels: ["Cost yes, time yes", "Cost no, time yes", "Cost yes, time no"], key: 2,
    }, [
      "Use the new event’s travel output and the unchanged cost. Check them against the original two limits.",
      "New rain. Check cost and time separately.",
      "Inspect the new model results and select a paired pass-or-fail verdict in cost-then-time order.",
      "Use a large fixed new-event card and separate cost and time limit cards. Scan all paired verdicts in displayed order without reusing the previous run’s verdict.",
    ]),
    select({
      id: "forge-hs-simulate-assess", skillId: SIMULATE, title: "Select a configuration using the whole model",
      phase: "summative", facts: runoffFacts + " The new candidate capacities are 35, 45 and 50 mm at the same rain 80 mm.",
      task: "Which candidate passes both the travel-time and added-cost limits?",
      labels: ["35 mm capacity", "45 mm capacity", "50 mm capacity"], key: 1,
      rubric: rubric(
        ["traffic-chain", "Use runoff and closure to assess travel performance.", "Selects 35 mm, leaving excess 45 and the 18-minute detour.", "Recognizes an open-road option without choosing a fully qualified configuration.", "Selects an option with excess at most 40 and the 8-minute route."],
        ["resource-limit", "Apply the added-cost limit alongside travel.", "Selects the $12,000 option over the cap.", "Identifies the cap without pairing it with a passing travel result.", "Selects 45 mm, costing $10,000 and meeting the travel target."]),
    }, [
      "For every candidate, follow the drainage-to-traffic chain and calculate added cost. Select one passing both limits.",
      "Check runoff, route, time and cost. Pick a full match.",
      "Compare each complete candidate against both target limits before signaling a choice.",
      "Read the common model and three capacity candidates on a wide fixed board. Keep both targets visible and scan all candidates without filling their outcomes first.",
    ]),
  ],
};

// This candidate seal binds the exact pack. Curriculum-owner approval
// is recorded on the pull request before merge.
export const stemEngineering912Fall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Queue",
  reviewedAt: DATE,
  standards: [DEFINE, DECOMPOSE, EVALUATE, SIMULATE],
  releaseNotes: "AI-authored candidate for curriculum-owner review. Four Grades 9–12 sequences cover water-access requirements, warning-system decomposition, ranked rural-transport tradeoffs and an illustrative runoff–traffic model.",
});
