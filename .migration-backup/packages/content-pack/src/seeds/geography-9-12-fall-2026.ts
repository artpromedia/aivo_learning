/**
 * Atlas high-school geography. All locations, networks and planning records
 * are fictional practice data. Curriculum-owner review is recorded in the PR.
 */
import { sealAuthoredPack } from "../digest.js";
import type { Activity, Asset, ContentPack, Rubric } from "../types.js";

const overlay = "aivo.geography.9.overlay-gis-layers";
const network = "aivo.geography.10.analyze-trade-chokepoints";
const weights = "aivo.geography.11.weight-site-criteria";
const quality = "aivo.geography.12.assess-data-quality";
const date = "2026-11-07T00:00:00Z";

type Layer = [title: string, values: readonly boolean[]];
function layerMap(id: string, title: string, layers: [Layer, Layer, Layer]): Asset {
  const panels = layers.map(([heading, values], panel) => {
    const x = 10 + panel * 142;
    const cells = values.map((yes, index) => {
      const left = x + (index % 3) * 42;
      const top = 71 + Math.floor(index / 3) * 44;
      const code = `${index < 3 ? "A" : "B"}${index % 3 + 1}`;
      return `<rect x="${left}" y="${top}" width="39" height="40" fill="${yes ? "#d9e9e1" : "#fff"}" stroke="#35524a"/>
        <text x="${left + 19.5}" y="${top + 15}" font-size="10">${code}</text>
        <text x="${left + 19.5}" y="${top + 32}" font-size="13" font-weight="bold">${yes ? "Y" : "N"}</text>`;
    }).join("");
    return `<text x="${x + 61}" y="55" font-size="12" font-weight="bold">${heading}</text>${cells}`;
  }).join("");
  return {
    id, kind: "inline_svg",
    src: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 440 197">
      <rect width="440" height="197" fill="#fff"/>
      <g fill="#15392e" font-family="sans-serif" text-anchor="middle">
        <text x="220" y="23" font-size="17" font-weight="bold">${title}</text>
        ${panels}
        <text x="220" y="176" font-size="12">Same grid in each panel. Y = meets layer. N = does not.</text>
        <text x="220" y="191" font-size="11">North is up. Cell identifiers are locations, not distances.</text>
      </g>
    </svg>`,
    alt: `${title}. Same two-row, three-column local grid in each layer, with north up. ${layers.map(([name, values]) => `${name}: ${values.map((value, i) => `${i < 3 ? "A" : "B"}${i % 3 + 1} ${value ? "yes" : "no"}`).join(", ")}.`).join(" ")}`,
  };
}

function routeMap(id: string, title: string, unit: string, days: [number, number, number, number, number, number, number]): Asset {
  const [sh, hx, xt, hy, yt, sr, rt] = days;
  return {
    id, kind: "inline_svg",
    src: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 460 310">
      <defs><marker id="${id}-arrow" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto"><path d="M0 0L7 3.5L0 7z" fill="#35524a"/></marker></defs>
      <rect width="460" height="310" fill="#fff"/>
      <g fill="none" stroke="#35524a" stroke-width="2" marker-end="url(#${id}-arrow)">
        <path d="M44 121H137"/><path d="M162 109L248 62"/><path d="M274 62L402 110"/>
        <path d="M162 132L248 188"/><path d="M274 188L402 132"/>
        <path d="M34 139Q40 265 276 268"/><path d="M303 262Q435 245 418 140"/>
      </g>
      <g fill="#eef5f1" stroke="#35524a" stroke-width="2">
        <circle cx="30" cy="121" r="15"/><circle cx="151" cy="121" r="15"/><circle cx="261" cy="55" r="15"/>
        <circle cx="417" cy="121" r="15"/><circle cx="261" cy="195" r="15"/><circle cx="291" cy="269" r="15"/>
      </g>
      <g fill="#15392e" font-family="sans-serif" text-anchor="middle" font-size="13">
        <text x="230" y="23" font-size="17" font-weight="bold">${title}</text>
        <text x="30" y="126">S</text><text x="151" y="126">H</text><text x="261" y="60">X</text>
        <text x="417" y="126">T</text><text x="261" y="200">Y</text><text x="291" y="274">R</text>
        <text x="90" y="111">${sh}</text><text x="197" y="78">${hx}</text><text x="343" y="72">${xt}</text>
        <text x="194" y="170">${hy}</text><text x="347" y="173">${yt}</text><text x="109" y="243">${sr}</text><text x="408" y="227">${rt}</text>
        <text x="151" y="153" font-size="11">Transfer hub</text><text x="290" y="43" font-size="11">Narrow crossing</text>
        <text x="230" y="301" font-size="11">One-way arrows. Numbers = ${unit}. Schematic, not to distance scale.</text>
      </g>
    </svg>`,
    alt: `${title}. Directed segments: S to H ${sh}, H to X ${hx}, X to T ${xt}, H to Y ${hy}, Y to T ${yt}, S to R ${sr}, R to T ${rt} ${unit}. H transfers freight. X is a narrow crossing. Lines are not to distance scale.`,
  };
}

function dataTable(id: string, title: string, headings: readonly string[], rows: ReadonlyArray<readonly string[]>): Asset {
  const widths = 440 / headings.length;
  const height = 75 + rows.length * 34;
  const entries = rows.map((row, i) => row.map((value, j) =>
    `<text x="${10 + j * widths + widths / 2}" y="${90 + i * 34}" text-anchor="middle">${value}</text>`).join("")).join("");
  return {
    id, kind: "inline_svg",
    src: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 460 ${height}">
      <rect width="460" height="${height}" fill="#fff"/>
      <rect x="10" y="40" width="440" height="${height - 47}" rx="5" fill="#eef5f1" stroke="#35524a" stroke-width="2"/>
      <g fill="#15392e" font-family="sans-serif" font-size="12">
        <text x="230" y="25" text-anchor="middle" font-size="17" font-weight="bold">${title}</text>
        ${headings.map((heading, i) => `<text x="${10 + i * widths + widths / 2}" y="61" text-anchor="middle" font-weight="bold">${heading}</text>`).join("")}
        ${entries}
      </g>
    </svg>`,
    alt: `${title}. Columns: ${headings.join(", ")}. ${rows.map((row) => row.join(", ")).join("; ")}.`,
  };
}

const siteLayers = layerMap("site-layers", "Three candidate-site layers", [
  ["Public land", [true, true, false, true, true, true]],
  ["Outside buffer", [true, false, true, true, true, true]],
  ["Path within 400 m", [true, true, true, false, true, false]],
]);
const transferLayers = layerMap("transfer-layers", "Mobile library stop layers", [
  ["Permitted lot", [true, false, true, true, true, true]],
  ["Outside closure", [true, true, true, false, true, true]],
  ["Route within 300 m", [false, true, true, true, true, false]],
]);
const freightMap = routeMap("freight-map", "Fictional freight network", "travel days", [2, 1, 1, 2, 3, 3, 5]);
const railMap = routeMap("rail-map", "Fictional rail transfer network", "travel hours", [1, 1, 1, 2, 3, 2, 3]);
const siteScores = dataTable("site-scores", "Candidate site observations", ["Site", "Walk minutes", "Shade %", "Public land"], [
  ["West", "10", "20", "Yes"], ["East", "20", "80", "Yes"], ["Field", "15", "100", "No"],
]);
const transferScores = dataTable("transfer-scores", "Greenway access observations", ["Site", "Distance km", "Tree cover %"], [
  ["Quay", "3", "20"], ["Vale", "7", "80"],
]);
const metadataCard = dataTable("metadata-card", "Location-data inspection", ["Date", "Resolution", "Coverage", "Privacy"], [
  ["When observed?", "Unit size?", "Where missing?", "Who identifiable?"],
]);
const blankGrid = dataTable("reasoning-card", "Keep the decision traceable", ["Evidence", "Operation", "Conclusion"], [
  ["Which location?", "Which rule?", "What follows?"],
]);
const workedLayers = layerMap("worked-layers", "Separate worked overlay", [
  ["Public land", [true, true, false, true, false, true]],
  ["Outside buffer", [false, true, true, true, true, true]],
  ["Path within 400 m", [true, true, true, false, true, true]],
]);
const workedFreight = routeMap("worked-freight", "Separate worked freight network", "travel days", [2, 2, 1, 2, 3, 4, 5]);
const workedScores = dataTable("worked-scores", "Separate worked site comparison", ["Site", "Walk minutes", "Shade %"], [
  ["Harbor", "12", "40"], ["Ridge", "18", "60"],
]);

const contexts: Record<string, string> = {
  [overlay]: "candidate-grid-overlay", [network]: "freight-network",
  [weights]: "local-site-weighting", [quality]: "street-network-metadata",
};
type Cues = [supported: string, low: string, nonVerbal: string, preSymbolic: string];
type Criterion = [id: string, description: string, emerging: string, developing: string, secure: string];

function promptWith(source: string, task: string): string { return `${source}\n\n${task}`; }
function access(activity: Activity, source: string, [supported, low, nonVerbal, preSymbolic]: Cues): Activity {
  const teachingSource = activity.type === "narration" ? promptWith(source, activity.prompt) : source;
  return {
    ...activity, prompt: promptWith(source, activity.prompt),
    tags: activity.tags ?? [`context:${contexts[activity.skillId]}`],
    adaptations: {
      functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
      variants: {
        SUPPORTED: { prompt: promptWith(teachingSource, supported), responseMode: "selection", supports: ["keep every data source visible", "review one constraint at a time"] },
        LOW_VERBAL: { prompt: promptWith(teachingSource, low), responseMode: "selection", supports: ["brief action cues", "selection without spoken explanation"] },
        NON_VERBAL: { prompt: promptWith(teachingSource, nonVerbal), responseMode: "selection", supports: ["fixed source and option positions", "honor the agreed point, gaze, or switch signal"] },
        PRE_SYMBOLIC: { prompt: promptWith(teachingSource, `Facilitator: ${preSymbolic}`), responseMode: "selection", supports: ["read all data and choices in short portions", "use large, stable map pieces and the established selection signal"] },
      },
    },
  };
}
function choices(labels: [string, string, string], correct: 0 | 1 | 2): Activity["choices"] {
  return labels.map((label, i) => ({ id: `choice-${i + 1}`, label, correct: i === correct }));
}
function rubric(...rows: Criterion[]): Rubric {
  return { criteria: rows.map(([id, description, emerging, developing, secure]) => ({
    id, description, levels: [
      { score: 0, label: "Emerging", descriptor: emerging },
      { score: 1, label: "Developing", descriptor: developing },
      { score: 2, label: "Secure", descriptor: secure },
    ],
  })) };
}
function annotation(
  item: Omit<Activity, "type" | "phase" | "adaptations" | "evidenceClaim">,
  source: string, supported: string, evidenceNote: string,
): Activity {
  return {
    ...item, type: "draw", phase: "independent_practice", tags: [`context:${contexts[item.skillId]}`],
    prompt: promptWith(source, item.prompt),
    evidenceClaim: { demand: "independent_generation", note: evidenceNote },
    adaptations: { functioningLevels: ["STANDARD", "SUPPORTED"], variants: {
      SUPPORTED: { prompt: promptWith(source, supported), responseMode: "drawing", supports: ["keep all data and the blank decision board visible", "work through one evidence link at a time"] },
    } },
  };
}

const overlaySource = `Fictional survey. A candidate cell must be public land, outside the mapped river buffer, and connected by a walking path no longer than 400 m. A Y means the cell meets that layer; an N means it does not. All three layers use the same cell locations. The map gives membership, not measured distances between cells.\n\n${siteLayers.alt}`;
const networkSource = `Fictional network. All segments are one-way and all labels use travel days. There is no waiting unless a scenario adds it. H transfers freight between services. X is a narrow crossing.\n\n${freightMap.alt}`;
const weightSource = `Fictional site comparison. Public land is mandatory. Both West and East also pass the required river-buffer check; Field is private and is excluded before scoring. Normalize walking time using (30 − minutes) ÷ 2, so 10 minutes scores 10 and 30 minutes scores 0. Normalize shade with percent ÷ 10. In both normalized measures higher is better. Weighted score = walking weight × walking score + shade weight × shade score.\n\n${siteScores.alt}`;
const metadataSource = "Fictional planning task, dated November 2026. The city wants to compare current walking links by ward and investigate which 5 m street-frontage gaps need a new survey. Dataset A was observed in 2019, uses 100 m cells and covers all wards without personal identifiers. Dataset B was observed in 2026, maps 5 m street segments, covers every ward except West, and has no personal identifiers. Dataset C was observed in 2026, has exact household-visit points across all wards, and includes participants' names and visit times. A public display should not identify participants.";

const draft: Omit<ContentPack, "review"> = {
  id: "geography-9-12-fall-2026", title: "Geography · Grades 9–12 · Fall 2026",
  version: "1.0.0", schemaVersion: 1, subject: "geography", gradeBand: "9",
  skillGraphRefs: ["k12w2-geography-9-12"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0", publishedAt: date,
  defaultAdaptations: { maxOnScreenChoices: 3, forceSubtitles: true, reducedMotion: true, extraThinkingTimeMs: 6000 },
  levelAdaptations: {
    STANDARD: { description: "Analyze fictional map layers, directed networks, site scores and dataset metadata. Select a defensible conclusion or annotate a reproducible analysis.", supports: ["complete data and units remain visible", "blank spaces for intermediate values and source links"], responseModes: ["selection", "drawing"] },
    SUPPORTED: { description: "Check each layer, route leg or calculation separately while preserving the full problem. Use the map and decision board to retain intermediate values.", supports: ["review one rule at a time", "keep the full data table and formula available"], responseModes: ["selection", "drawing"] },
    LOW_VERBAL: { description: "Use concise action cues with the unchanged maps and quantities. Select a complete analysis without giving a spoken explanation.", supports: ["short action cues", "unchanged alternatives and data records"], responseModes: ["selection"] },
    NON_VERBAL: { description: "Use stable source positions and an established selection signal to compare the same geographic evidence and calculations.", supports: ["fixed option positions", "partner-assisted scanning and untimed review"], responseModes: ["selection", "pointing", "eye_gaze"] },
    PRE_SYMBOLIC: { description: "Hear the whole fictional record in short portions. Use large raised-grid, node or source markers and a deliberate selection signal to identify a supported geographic analysis.", supports: ["large stable age-respectful map markers", "neutral read-aloud of every data row and option"], responseModes: ["selection", "pointing", "eye_gaze"] },
  },
  assets: [siteLayers, transferLayers, freightMap, railMap, siteScores, transferScores, metadataCard, blankGrid, workedLayers, workedFreight, workedScores],
  activities: [
    // Grade 9 · Apply three constraints to a common grid.
    access({
      id: "geo-912-overlay-instruction", title: "Intersect three layers",
      skillId: overlay, type: "narration", phase: "instruction", difficulty: "intro", assetRefs: [siteLayers.id],
      prompt: "I inspect each cell at the same location across all three panels. A1 is Y in every panel, so it stays. A2 is public and near a path but lies inside the mapped buffer, so it goes. Continuing through all six cells leaves A1 and B2. A majority of two Ys is not enough when the rule requires all three.",
    }, overlaySource, [
      "Follow A1 through all three panels, then compare A2. Track the model's full intersection, A1 and B2.",
      "Three Ys are needed. Follow the all-layer check on A1 and B2.",
      "Track the same cell in each panel. Follow the model's kept and rejected cells.",
      "Use three large identical raised grids with fixed cell codes. Read each layer and model aligning the grids. Demonstrate checking A1 and A2, then show the full retained set.",
    ]),
    access({
      id: "geo-912-overlay-worked", title: "Work a complete three-layer intersection",
      skillId: overlay, type: "narration", phase: "guided_practice", difficulty: "intro", assetRefs: [workedLayers.id],
      prompt: "I check the same cell in each panel and retain it only if all three values are Y. A1 fails the buffer check. A2 has three Ys and stays. A3 fails public land, B1 fails path access, and B2 fails public land. B3 has three Ys and stays. The intersection is A2 and B3. Recording a failed layer for each rejection makes the result reproducible rather than a visual guess.",
    }, `Separate fictional worked case. A location must meet all three named layers. The panels use the same six cell locations, and Y means the cell meets that layer.\n\n${workedLayers.alt}`, [
      "Follow one cell through all three panels before moving to the next. Track both retained cells and the specific failed layers for the others.",
      "Same cell, three checks. Follow why A2 and B3 stay.",
      "Track the complete worked cell-by-cell record in fixed locations, including one named failure for every rejected cell.",
      "Read the full model. Use three fixed raised grids and a broad marker for each cell. Demonstrate checking identical locations across panels, then assemble the two-cell intersection and review each rejection.",
    ]),
    access({
      id: "geo-912-overlay-guided", title: "Name the rule a rejected cell fails",
      skillId: overlay, type: "multiple_choice", phase: "guided_practice", difficulty: "intro", assetRefs: [siteLayers.id],
      prompt: "Which note correctly rejects a cell and names the layer it fails?",
      choices: choices(["A2 / buffer", "A2 / public", "B2 / path"], 0),
    }, overlaySource, [
      "Check each named cell at the same location in all panels. Find an N and compare it with the layer named in the note.",
      "Find the N for each proposed rejection. Match it to the named rule.",
      "Keep all panels fixed. Scan each cell-and-rule note before choosing.",
      "Read every layer for the named cells without moving markers. Scan the three cell-and-rule cards in order and record a deliberate choice.",
    ]),
    access({
      id: "geo-912-overlay-independent", title: "Find the complete qualifying set",
      skillId: overlay, type: "multiple_choice", phase: "independent_practice", difficulty: "core", assetRefs: [siteLayers.id],
      prompt: "Which set contains every cell meeting all three criteria and no cell that fails one?",
      choices: choices(["A1 only", "A1, A2, B2", "A1 and B2"], 2),
      evidenceClaim: { demand: "recognition", note: "Selects the complete intersection of the three named layers." },
    }, overlaySource, [
      "Check all six cells across all three panels, then compare the proposed sets.",
      "Keep cells with three Ys. Select the full set.",
      "Scan the panels in the same cell order. Choose the set containing every qualifying cell and no failing cell.",
      "Use large grids with fixed codes. Read each cell's three values, leaving all cells unmarked. Read the three proposed sets neutrally and wait for the established response.",
    ]),
    annotation({
      id: "geo-912-overlay-draw", title: "Show the intersection and one rejection",
      skillId: overlay, difficulty: "core", assetRefs: [siteLayers.id, blankGrid.id],
      prompt: "Mark every qualifying cell on a copy of the grid. Choose one rejected cell and link it to a specific failed layer. Show your three-layer check with symbols, arrows or short labels.",
      rubric: rubric(
        ["intersection", "Mark the exact set that passes all three layers.", "Marks cells without applying the common criteria.", "Marks A1 or B2 but misses one qualifying cell or includes a failing cell.", "Marks A1 and B2 and no other cell."],
        ["rejection-trace", "Link a rejected cell to a failed criterion.", "Names no rejected cell or gives a criterion it passes.", "Marks a rejected cell but leaves its failed layer unclear.", "Links A2 to buffer, A3 to public land, or B1 or B3 to path access."]),
    }, overlaySource, "Copy the six cell codes. Mark the ones that pass every layer. For one rejected cell, add the layer name beside its N.",
    "Generates the three-layer intersection and a traceable rejection."),
    access({
      id: "geo-912-overlay-formative", title: "Check a cell rather than a nearby cell",
      skillId: overlay, type: "tap", phase: "formative_check", difficulty: "core", assetRefs: [siteLayers.id],
      prompt: "Which layer prevents A3 from qualifying?",
      choices: choices(["Path access", "Public land", "River buffer"], 1),
    }, overlaySource, [
      "Track A3 across all three panels. Choose the layer with its N.",
      "A3 only. Check its three layer values.",
      "Keep A3's position fixed in each panel and scan the layer names.",
      "Read the values for A3 in the panel order. Scan the three layer cards in their listed order without pointing to a preferred one.",
    ]),
    access({
      id: "geo-912-overlay-reteach", title: "Keep the same location across layers",
      skillId: overlay, type: "narration", phase: "reteach", difficulty: "intro", assetRefs: [siteLayers.id],
      prompt: "B1 is public and outside the buffer, but its path layer is N. The Y in B2 cannot fill B1's missing criterion because it belongs to another cell. I keep B1's three values together and reject it for path access.",
    }, overlaySource, [
      "Follow B1 across the three panels. Compare its path value with B2's value without moving the cell position.",
      "B1 has two Ys and one N. Follow why B2's Y cannot replace it.",
      "Track the fixed B1 marker through all layers as the model checks each value.",
      "Place a large fixed B1 marker on each raised grid. Read its three values, then model leaving the marker in place while comparing B2. Show that values cannot be borrowed from a neighboring cell.",
    ]),
    access({
      id: "geo-912-overlay-transfer", title: "Apply an overlay to mobile library stops",
      skillId: overlay, type: "multiple_choice", phase: "transfer", difficulty: "stretch",
      tags: ["context:mobile-library-stop-overlay"], assetRefs: [transferLayers.id],
      prompt: "Which set passes every layer for the mobile library stop?",
      choices: choices(["A3 and B2", "A1, A3, B2", "A3 and B1"], 0),
    }, `Fictional mobile library survey. A stop needs a permitted lot, must lie outside a road-closure zone, and must have a route link within 300 m. All layers share the same cell locations.\n\n${transferLayers.alt}`, [
      "Check each location against the new three-layer rule. Compare all cells in every proposed set.",
      "Three rules. Find all cells passing all three.",
      "Track identical cell locations through the new panels and then scan the sets.",
      "Read every panel and its legend on identical large grids. Read the proposed sets in order without marking a candidate. Record the learner's selection.",
    ]),
    access({
      id: "geo-912-overlay-summative", title: "Defend a complete overlay result",
      skillId: overlay, type: "multiple_choice", phase: "summative", difficulty: "core", assetRefs: [siteLayers.id],
      prompt: "Which analysis gives the exact qualifying set and a correct reason to reject B1?",
      choices: choices(["Set / public", "Set / path", "Larger set / path"], 1),
      rubric: rubric(
        ["exact-set", "Recognize every and only qualifying cell.", "Selects a set including A2, which fails a layer.", "In a separate trace, marks only one of the qualifying cells.", "Selects the exact A1 and B2 set."],
        ["failed-layer", "Recognize the rule B1 fails.", "Selects public land as B1's failed rule.", "In a separate trace, identifies that B1 fails but does not name a layer.", "Selects path access as B1's failed rule."]),
    }, overlaySource + "\n\nSet / public: A1 and B2 qualify; B1 fails public land.\nSet / path: A1 and B2 qualify; B1 fails path access.\nLarger set / path: A1, A2 and B2 qualify; B1 fails path access.", [
      "Check the complete set and the reason for rejecting B1 separately. Select the analysis that gets both right.",
      "Check all qualifying cells. Then check B1's failed layer.",
      "Track the complete sets and each stated rejection. Scan the three analyses neutrally.",
      "Read the data and all complete analyses without arranging a result. Ask for the analysis with the right set and rejection, then scan all three labels.",
    ]),

    // Grade 10 · Model hub delays and crossing closures on a directed network.
    access({
      id: "geo-912-network-instruction", title: "Separate a transfer hub from a narrow crossing",
      skillId: network, type: "narration", phase: "instruction", difficulty: "intro", assetRefs: [freightMap.id],
      prompt: "H is a transfer hub because freight changes services there. X is a narrow crossing on one route. The normal S–H–X–T route takes 2 + 1 + 1 = 4 days. If X closes, S–H–Y–T still works and takes 2 + 2 + 3 = 7 days, adding 3. A delay at H also affects the Y route because both pass through H.",
    }, networkSource, [
      "Track H's transfer role and X's crossing role. Follow each directed path and add the travel times rather than measuring line length.",
      "H transfers. X is a crossing. Follow the 4-day route and the 7-day detour.",
      "Track arrows from S to T on each route. Follow the model's travel-time sums and its hub-versus-crossing distinction.",
      "Use large fixed node markers and raised arrow paths. Read each segment time and model tracing the normal and detour routes, placing broad number cards beside the traveled segments.",
    ]),
    access({
      id: "geo-912-network-worked", title: "Work separate crossing and hub scenarios",
      skillId: network, type: "narration", phase: "guided_practice", difficulty: "intro", assetRefs: [workedFreight.id],
      prompt: "The undisturbed S–H–X–T route takes 2 + 2 + 1 = 5 days. If X closes and H has no wait, S–H–Y–T takes 2 + 2 + 3 = 7 days, so the crossing detour adds 2. In a separate case with X open and a 3-day wait at H, the normal route takes 8 days. The S–R–T bypass takes 4 + 5 = 9 days, so waiting is faster in that case. A crossing closure removes a segment, while a hub delay adds time to every route passing through that hub.",
    }, `Separate fictional worked network. All segments are directed and no waiting time applies unless a case adds it. Compare a closure at X with a separate three-day delay at H.\n\n${workedFreight.alt}`, [
      "Follow the undisturbed route, then solve the closure and delay cases separately. Compare each new total with the appropriate baseline or bypass.",
      "Baseline 5. Closed crossing: detour 7. Separate hub delay: 8 versus bypass 9. Follow each sum.",
      "Track the route segments used in each case. Keep the closure marker and waiting-time card on separate case mats.",
      "Read all segment times and the full worked explanation. Use large fixed node mats. Trace and sum the baseline, then the closure route, then compare hub waiting with the R bypass. Clear each case marker before starting the next case.",
    ]),
    access({
      id: "geo-912-network-guided", title: "Calculate a detour around a closed crossing",
      skillId: network, type: "multiple_choice", phase: "guided_practice", difficulty: "intro", assetRefs: [freightMap.id],
      prompt: "With X closed and no waiting at H, which note gives a feasible detour and its added time over the normal route?",
      choices: choices(["Via Y / +1 day", "Via X / +0 days", "Via Y / +3 days"], 2),
    }, networkSource + "\n\nScenario: X is closed. H has no waiting time.", [
      "Trace the normal route for comparison and the route through Y for the closure. Compare their totals.",
      "X closed. Sum the route through Y. Compare with the normal total.",
      "Keep the closure marker on X. Scan each route-and-added-time note after checking its directed segments.",
      "Read all segment times and the closure condition. Keep X visibly closed with a large marker, but do not trace an answer route. Read each note and accept a selection.",
    ]),
    access({
      id: "geo-912-network-independent", title: "Compare a detour with a hub bypass",
      skillId: network, type: "multiple_choice", phase: "independent_practice", difficulty: "core", assetRefs: [freightMap.id],
      prompt: "Which route is fastest under these two disruptions, and how long does it take?",
      choices: choices(["Via Y / 7 days", "Via R / 8 days", "Via X / 6 days"], 1),
      evidenceClaim: { demand: "recognition", note: "Selects a directed route avoiding the closed crossing and compares the hub wait with the bypass travel time." },
    }, networkSource + "\n\nScenario: X is closed. Every shipment that passes through H also waits 2 days there.", [
      "Reject routes through X. Add the hub wait to any route through H, then compare with the route through R.",
      "X closed. H adds two days. Check both possible bypass totals.",
      "Track both disruption conditions and every route's nodes. Choose the fastest feasible route and its total time from the route-time options.",
      "Keep a large closure marker at X and a two-day wait card beside H. Ask for the fastest feasible route and its total under both disruptions. Read the routes and their candidate totals without tracing one for the learner. Record the response.",
    ]),
    access({
      id: "geo-912-network-formative", title: "Check whether waiting beats the longer bypass",
      skillId: network, type: "tap", phase: "formative_check", difficulty: "core", assetRefs: [freightMap.id],
      prompt: "Which note correctly compares the fastest route with the R bypass?",
      choices: choices(["Via H / 5 days", "Via R / 4 days", "Via Y / 5 days"], 0),
    }, networkSource + "\n\nScenario: X is open. H adds 1 waiting day. The R bypass has no wait.", [
      "Add the same hub wait to routes through H. Compare the shortest H route with the R bypass.",
      "X open. H adds one day. Compare the route totals.",
      "Track the open crossing and the one-day wait before scanning the route-time notes.",
      "Read the scenario and all travel times. Place the wait card next to H without moving route markers. Scan the three notes neutrally.",
    ]),
    access({
      id: "geo-912-network-reteach", title: "Compare shared and changed route segments",
      skillId: network, type: "narration", phase: "reteach", difficulty: "intro", assetRefs: [freightMap.id],
      prompt: "The normal and Y routes share S–H, so both include its 2 days. Beyond H, the X route takes 2 days and the Y route takes 5. The closure adds 3 days. I do not add the shared leg a second time, and I do not assume a longer line on this schematic means a longer journey.",
    }, networkSource + "\n\nScenario: X is closed and there is no hub waiting time.", [
      "Separate the shared segment from the changed segments. Follow the two complete totals and their difference.",
      "Same first leg. Compare the parts after H. Follow the three-day difference.",
      "Track the common leg once in each path, then follow the changed-leg comparison.",
      "Use large route strips and one fixed marker for S–H. Model including it once in each route, then compare the different onward segments. Read the schematic's scale warning.",
    ]),
    access({
      id: "geo-912-network-transfer", title: "Compare a rail hub delay with a direct bypass",
      skillId: network, type: "multiple_choice", phase: "transfer", difficulty: "stretch",
      tags: ["context:rail-transfer-delay"], assetRefs: [railMap.id],
      prompt: "Which route reaches T fastest, and what is its added time over the no-delay rail route?",
      choices: choices(["Via X / +0 hours", "Via Y / +3 hours", "Via R / +2 hours"], 2),
    }, `Fictional rail scenario. All crossing segments remain open, but H has a 3-hour transfer delay. The R bypass has no transfer delay. Compare with the fastest route before the delay.\n\n${railMap.alt}`, [
      "Use the rail map's hours, not the freight map's days. Find the baseline and compare both delayed and bypass routes.",
      "Rail hours. H adds three. Compare the new fastest route with the old fastest.",
      "Track the rail times and added hub delay. Choose the fastest route now and its increase over the no-delay baseline. Scan each complete route-and-increase note.",
      "Read all rail segment hours and the delay. Ask for the fastest route now and its added time over the no-delay baseline. Use wide fixed node mats and a separate three-hour card at H. Read the answer notes without tracing a preferred route.",
    ]),
    access({
      id: "geo-912-network-summative", title: "Distinguish two kinds of network disruption",
      skillId: network, type: "multiple_choice", phase: "summative", difficulty: "core", assetRefs: [freightMap.id, blankGrid.id],
      prompt: "Which account correctly handles both scenarios in the freight network?",
      choices: choices(["Crossing account", "Delay account", "Combined account"], 2),
      rubric: rubric(
        ["crossing-detour", "Recognize a feasible crossing detour and its added travel time.", "Selects an account still using the closed crossing.",
          "In a separate route trace, avoids X but leaves the added time uncalculated.", "Selects the Y detour of 7 days, 3 more than the normal route."],
        ["hub-comparison", "Recognize when waiting at a hub is faster than the bypass.", "Selects the 8-day R bypass as faster than the 6-day hub route.",
          "In a separate trace, includes the hub wait without comparing it with the bypass.", "Selects the 6-day normal route with the two-day hub wait as faster than the 8-day bypass."]),
    }, networkSource + "\n\nCase 1: X is closed, with no waiting at H. Case 2: X is open, but H adds 2 waiting days.\n\nCrossing account: In Case 1 use X in 4 days. In Case 2 use X via H in 6 days.\nDelay account: In Case 1 use Y in 7 days, adding 3. In Case 2 the 8-day R bypass is faster than waiting.\nCombined account: In Case 1 use Y in 7 days, adding 3. In Case 2 the 6-day X route via H is faster than the R bypass.", [
      "Check the crossing case and the hub case separately, then compare the two claims in each account.",
      "Case 1: closed crossing. Case 2: waiting hub. Pick the account with both calculations right.",
      "Keep both case conditions available and scan each full account in order.",
      "Read the two cases on separate large mats, then every full account. Keep map markers fixed until the learner selects or passes.",
    ]),

    // Grade 11 · Normalize site criteria and test sensitivity to weights.
    access({
      id: "geo-912-weights-instruction", title: "Normalize before combining site criteria",
      skillId: weights, type: "narration", phase: "instruction", difficulty: "intro", assetRefs: [siteScores.id, blankGrid.id],
      prompt: "Field is excluded because public land is mandatory. West's walking score is (30 − 10) ÷ 2 = 10 and its shade score is 20 ÷ 10 = 2. East scores 5 for walking and 8 for shade. Giving walking 0.6 and shade 0.4 produces West 6.8 and East 6.2. With equal 0.5 weights, West scores 6 and East 6.5, so the ranking changes.",
    }, weightSource, [
      "Follow the mandatory filter first, then each normalization and weighted sum. Compare the ranking at the two stated weights.",
      "Filter Field. Normalize both measures. Follow the scores at 0.6 and at 0.5 walking weight.",
      "Track raw values into normalized values, then into the two weighted calculations.",
      "Read the source and use large fixed site mats. Model excluding Field, computing each normalized value and comparing both weighting cases. Keep units beside the raw values.",
    ]),
    access({
      id: "geo-912-weights-worked", title: "Work normalization, weighting and a sensitivity test",
      skillId: weights, type: "narration", phase: "guided_practice", difficulty: "intro", assetRefs: [workedScores.id, blankGrid.id],
      prompt: "Both sites pass the mandatory checks, so I normalize their criteria. Harbor's walk score is (30 − 12) ÷ 2 = 9 and shade score is 4. Ridge's scores are 6 and 6. At walking weight 0.7, Harbor scores 0.7 × 9 + 0.3 × 4 = 7.5 and Ridge scores 6. At walking weight 0.3, Harbor scores 5.5 and Ridge still scores 6. I can recommend Harbor when short walks carry more weight, but the reversal shows why the agreed priorities must accompany the recommendation.",
    }, `Separate fictional site study. Harbor and Ridge pass public-land and buffer requirements. Normalize walking with (30 − minutes) ÷ 2 and shade with percent ÷ 10. Higher is better for both scores. Walking weights from 0.3 to 0.7 are under discussion, with shade receiving the remainder.\n\n${workedScores.alt}`, [
      "Follow the eligibility check and both normalizations. Then follow each weighted sum at the two endpoints before interpreting the reversal.",
      "Normalize first. Track Harbor 9 and 4, Ridge 6 and 6, then compare both weighting cases.",
      "Keep raw units, normalized values and final scores in separate fixed spaces. Follow the two endpoint rankings and the qualification they require.",
      "Read the complete model with broad site and weight mats. Demonstrate each normalization and weighted sum using a calculator if useful. Keep the two endpoint cases separate and show the change in the preferred site without choosing a priority for the learner.",
    ]),
    access({
      id: "geo-912-weights-guided", title: "Put unlike measures on a common scale",
      skillId: weights, type: "multiple_choice", phase: "guided_practice", difficulty: "intro", assetRefs: [siteScores.id],
      prompt: "Which note gives the correct normalized walking and shade scores for East?",
      choices: choices(["East / 20 and 80", "East / 5 and 8", "East / 10 and 2"], 1),
    }, weightSource, [
      "Use each supplied formula for East's raw values. Keep normalized scores separate from minutes and percentages.",
      "East only. Apply walking and shade formulas. Choose the two scores.",
      "Track East's row and each formula before scanning the score pairs.",
      "Read East's values and both formulas, keeping their number cards fixed. Read the three proposed normalized pairs neutrally.",
    ]),
    access({
      id: "geo-912-weights-independent", title: "Check whether a reasonable weight change reverses the ranking",
      skillId: weights, type: "multiple_choice", phase: "independent_practice", difficulty: "core", assetRefs: [siteScores.id, blankGrid.id],
      prompt: "Which note names the higher-scoring eligible site first at walking weight 0.6 and then at walking weight 0.5?",
      choices: choices(["West then West", "Field then East", "West then East"], 2),
      evidenceClaim: { demand: "recognition", note: "Selects the ranking under two weights after mandatory filtering and normalization." },
    }, weightSource + "\n\nCompare walking weight 0.6 with 0.5. Shade has the remaining weight, 0.4 or 0.5. A higher total is preferred.", [
      "Calculate or trace both weighted sums in each case. Compare the preferred eligible site across the two cases.",
      "Two weight cases. Compare West and East in each.",
      "Keep both weighting cases and the normalized values available. Scan the two-site result notes.",
      "Use separate large mats for the 0.6 and 0.5 walking weights. Read all formulas and proposed site pairs without placing a winner marker.",
    ]),
    annotation({
      id: "geo-912-weights-draw", title: "Make a weighting decision someone else can check",
      skillId: weights, difficulty: "core", assetRefs: [siteScores.id, blankGrid.id],
      prompt: "Recommend an eligible site. Show its normalized criteria and the competing site's scores. Explain your choice of walking weight within 0.5–0.6, with shade receiving the remainder. Test the two endpoints and state whether the ranking is stable.",
      rubric: rubric(
        ["normalization-and-filter", "Use only eligible sites and show correct comparable scores.", "Includes Field or adds raw minutes to raw shade percentages.",
          "Uses eligible sites but makes a normalization error or omits a criterion.", "Uses West scores 10 and 2 and East scores 5 and 8 after excluding Field."],
        ["weight-and-sensitivity", "Connect the chosen weight to a reason and test a reasonable change.", "Names a winner without weights or a sensitivity test.",
          "Shows one weighted result or explains a priority without checking the other endpoint.", "Justifies a walking weight in the stated range and shows West leads at 0.6 while East leads at 0.5, qualifying the recommendation."]),
    }, weightSource + "\n\nThe planning group considers walking weights from 0.5 to 0.6 reasonable. Shade receives the remainder. You may prioritize either shorter walks or more shade within that range.",
    "Filter and normalize first. Choose a weight in the stated range and mark why. Show the results at 0.5 and 0.6, then connect them to your recommendation.",
    "Generates a traceable weighted recommendation and sensitivity test."),
    access({
      id: "geo-912-weights-formative", title: "Keep a mandatory constraint outside the tradeoff",
      skillId: weights, type: "tap", phase: "formative_check", difficulty: "core", assetRefs: [siteScores.id],
      prompt: "What should happen to Field before weighted scores are ranked?",
      choices: choices(["Exclude for tenure", "Include for shade", "Treat as unknown"], 0),
    }, weightSource, [
      "Separate mandatory eligibility from criteria that can trade off. Check Field's public-land value.",
      "Check the mandatory rule before scoring Field.",
      "Track the public-land column, then scan the three proposed treatments of Field.",
      "Read the mandatory rule and all site rows. Scan the three treatments without covering or moving any site in advance.",
    ]),
    access({
      id: "geo-912-weights-reteach", title: "Do not let a small raw number reverse the meaning",
      skillId: weights, type: "narration", phase: "reteach", difficulty: "intro", assetRefs: [siteScores.id, blankGrid.id],
      prompt: "A shorter walk is better, so walking minutes must be reversed by the supplied formula before combining them with shade. West's 10-minute walk becomes score 10, not score 1. East's 80% shade becomes score 8. After normalization both criteria point the same way: higher is better.",
    }, weightSource, [
      "Follow why the walking transformation reverses the raw direction while the shade transformation rescales it.",
      "Minutes: lower is better. Scores: higher is better. Follow both formulas.",
      "Track units beside raw values and scores beside normalized values. Follow the direction of preference through the model.",
      "Read the formulas and use separate mats for minutes, percentages and normalized scores. Model West's walking transformation and East's shade transformation without dropping the units.",
    ]),
    access({
      id: "geo-912-weights-transfer", title: "Test a greenway ranking under two priorities",
      skillId: weights, type: "multiple_choice", phase: "transfer", difficulty: "stretch",
      tags: ["context:greenway-weighting"], assetRefs: [transferScores.id],
      prompt: "Which note gives the winner at distance weight 0.75 and then at distance weight 0.5?",
      choices: choices(["Vale then Vale", "Quay then Vale", "Quay then Quay"], 1),
    }, `Fictional greenway study. Both sites pass all mandatory constraints. Normalize distance with 10 − distance in km and tree cover with percent ÷ 10. Higher normalized values are better. Tree cover gets the remainder of the weight. Compare distance weights 0.75 and 0.5.\n\n${transferScores.alt}`, [
      "Normalize both measures, calculate each weighting case, and compare the winners.",
      "Two sites, two weights. Check the formulas before choosing the pair.",
      "Track both site rows and weighting cases. Scan the three result pairs neutrally.",
      "Read the data and formulas with fixed site mats. Use separate mats for the two weights without placing any winner. Scan the three pairs in order.",
    ]),
    access({
      id: "geo-912-weights-summative", title: "Recognize a qualified site recommendation",
      skillId: weights, type: "multiple_choice", phase: "summative", difficulty: "core", assetRefs: [siteScores.id, blankGrid.id],
      prompt: "Which analysis gives correct normalized scores and acknowledges the ranking's sensitivity?",
      choices: choices(["Raw comparison", "Stable West", "Qualified West"], 2),
      rubric: rubric(
        ["comparable-scores", "Recognize correctly normalized criteria after the mandatory filter.",
          "Selects a comparison using raw minutes and percentages together.",
          "In a separate trace, normalizes only one measure or one eligible site.",
          "Selects West 10 and 2 and East 5 and 8 as the compared scores."],
        ["sensitivity-limit", "Recognize the effect of the stated weight change.",
          "Selects a claim that West wins at both endpoint weights.",
          "In a separate trace, identifies a possible change without calculating both endpoints.",
          "Selects a recommendation of West at walking weight 0.6 that acknowledges East wins at 0.5."]),
    }, weightSource + "\n\nCompare walking weights 0.6 and 0.5, with shade receiving the remainder.\nRaw comparison: Add raw walking minutes to shade percentages and select the larger total.\nStable West: West scores 10 and 2, East 5 and 8. West wins at walking weight 0.6 and still wins at 0.5.\nQualified West: West scores 10 and 2, East 5 and 8. West leads at 0.6, but East leads at 0.5, so the recommendation depends on the agreed priority.", [
      "Check normalization first, then both endpoint rankings. Select the analysis that handles both.",
      "Check the common-scale scores and the change in weights.",
      "Track the raw and normalized values, then scan each full analysis.",
      "Read the formulas, data and three complete analyses with equal pauses. Accept a deliberate choice before teaching feedback.",
    ]),

    // Grade 12 · Judge whether metadata supports a proposed spatial use.
    access({
      id: "geo-912-quality-instruction", title: "Read metadata before making a location claim",
      skillId: quality, type: "narration", phase: "instruction", difficulty: "intro", assetRefs: [metadataCard.id],
      prompt: "A is older and its 100 m cells cannot locate a 5 m frontage gap. B is current and detailed enough for its covered wards, but a blank in West is missing coverage, not proof of no links. C creates an identification risk if its named visit points are displayed. I can use B for covered places while requesting a current, nonidentifying West survey.",
    }, metadataSource, [
      "Follow date, resolution, coverage and privacy in turn. Connect each record to a claim it can or cannot support.",
      "Check four fields. Follow why B supports covered wards and West still needs data.",
      "Track the four metadata fields on separate spaces while the model considers each dataset.",
      "Read all metadata with large fixed A, B and C cards. Model placing each record beside date, unit size, missing area and identifier risk, then demonstrate the limited claim B supports.",
    ]),
    access({
      id: "geo-912-quality-worked", title: "Work a supported use and a needed follow-up",
      skillId: quality, type: "narration", phase: "guided_practice", difficulty: "intro", assetRefs: [metadataCard.id, blankGrid.id],
      prompt: "D cannot locate current 10 m path gaps because its date is older and its cells are 200 m. E matches the current date and needed detail for the areas it surveyed, but the missing northern ward stays unknown. F's named home observations would expose participants if published raw. I use E only for its surveyed wards, mark the northern gap as not surveyed, and request current nonidentifying observations there. Enlarging D on screen would not create finer evidence.",
    }, "Separate fictional path study, November 2026. The question concerns current 10 m gaps in walking paths. Dataset D is a 2018 survey in 200 m cells with full ward coverage. E is a 2026 path survey at 10 m detail that omits the northern ward and contains no names. F is a 2026 set of named home-visit points with full coverage. The output is a public map and needs no participant identities.", [
      "Follow date and resolution first, then coverage and identification risk. Link each proposed use to the metadata that permits or limits it.",
      "Old and coarse D. Current but incomplete E. Identifying F. Follow the limited map and follow-up request.",
      "Track each dataset through all four metadata fields, then follow the supported use and the unresolved-area label.",
      "Read the full metadata case and worked explanation. Use large D, E and F source mats and four fixed metadata fields. Model the claim supported by E and leave its missing ward unfilled, then demonstrate the safer follow-up request.",
    ]),
    access({
      id: "geo-912-quality-guided", title: "Match resolution to the proposed claim",
      skillId: quality, type: "multiple_choice", phase: "guided_practice", difficulty: "intro", assetRefs: [metadataCard.id],
      prompt: "Which claim is supported by the metadata without treating missing coverage as an observed absence?",
      choices: choices(["A locates each gap", "B maps covered wards", "B shows West empty"], 1),
    }, metadataSource + "\n\nA locates each gap: The 100 m cells identify every current 5 m frontage gap.\nB maps covered wards: The 2026 street-segment data can be used for walking links in its surveyed wards.\nB shows West empty: West has no walking links because B contains none there.", [
      "Check the unit size and the coverage statement for each claim. Distinguish no record from an observed zero.",
      "Check scale and missing area. Select a supported claim.",
      "Track each claim back to the metadata row that would have to support it. Scan all three.",
      "Read the metadata and each full claim neutrally. Use separate large mats for covered and missing areas without assigning a claim before the learner responds.",
    ]),
    access({
      id: "geo-912-quality-independent", title: "Choose a defensible public map workflow",
      skillId: quality, type: "multiple_choice", phase: "independent_practice", difficulty: "core", assetRefs: [metadataCard.id, blankGrid.id],
      prompt: "Which workflow supports a public comparison now while addressing the known data limits?",
      choices: choices(["Use A as current", "Publish C raw", "Use B with limits"], 2),
      evidenceClaim: { demand: "recognition", note: "Selects a workflow that respects date, resolution, coverage and identifier risk." },
    }, metadataSource + "\n\nUse A as current: Label the 2019 cells as current 5 m frontage conditions across the city.\nPublish C raw: Publish the named household visits and their exact times so every ward appears.\nUse B with limits: Map the covered wards, mark West as not surveyed, and request current nonidentifying data for West rather than exposing C's participants.", [
      "Check what each workflow would claim and what it would expose. Match the choice to all four metadata concerns.",
      "Check current detail, West coverage and participant privacy. Pick a workable workflow.",
      "Keep the four metadata fields in view. Scan every complete workflow before selecting.",
      "Use large fixed source mats. Read the metadata and each complete workflow at the same pace. Record the learner's chosen workflow without arranging the sources in advance.",
    ]),
    annotation({
      id: "geo-912-quality-draw", title: "Annotate a map's supported use and its limit",
      skillId: quality, difficulty: "core", assetRefs: [metadataCard.id, blankGrid.id],
      prompt: "Draft a short annotated map note for the planning group. Give one claim B supports, one claim it cannot support, and the safer or finer source needed next. Mark how you would avoid identifying participants.",
      rubric: rubric(
        ["supported-and-limited", "Tie a supported claim and a limit to the metadata.",
          "Makes a citywide or West-specific absence claim from incomplete coverage.",
          "States a supported use or a limit but leaves the connection to metadata unclear.",
          "Links current walking-link analysis in covered wards to B's 2026 5 m record and explains why it cannot establish West conditions."],
        ["next-source-and-privacy", "Name a usable follow-up source and a practical identification safeguard.",
          "Calls for publication of names with exact visit points or gives no follow-up.",
          "Requests more data or names a privacy safeguard without connecting both to the task.",
          "Requests a current, sufficiently detailed West survey and excludes or aggregates identifying household visits before public display."]),
    }, metadataSource,
    "Use the four metadata fields to mark a claim B can support and one it cannot. Add the next data request and a practical way to keep participants unidentifiable.",
    "Generates a supported-use note, data limitation and safer follow-up request."),
    access({
      id: "geo-912-quality-formative", title: "Avoid a claim finer than the data",
      skillId: quality, type: "tap", phase: "formative_check", difficulty: "core", assetRefs: [metadataCard.id],
      prompt: "What does Dataset A need before it can support a claim about an individual 5 m frontage in November 2026?",
      choices: choices(["Finer current survey", "Larger map print", "More decimal places"], 0),
    }, metadataSource, [
      "Compare the age and spatial unit of A with the proposed frontage claim. Choose a change that adds needed evidence.",
      "A is old and coarse. What adds evidence for a current 5 m claim?",
      "Track date and resolution, then scan the three proposed changes.",
      "Read A's date and resolution together with the target date and frontage size. Scan the three changes without enlarging or highlighting an option.",
    ]),
    access({
      id: "geo-912-quality-reteach", title: "Keep a missing value distinct from zero",
      skillId: quality, type: "narration", phase: "reteach", difficulty: "intro", assetRefs: [metadataCard.id],
      prompt: "B has no West survey. Writing zero would turn missing coverage into a claim that observers found no walking links. I mark West as not surveyed, keep it out of comparisons that require complete coverage, and request a source that actually observes that area.",
    }, metadataSource, [
      "Compare the meaning of an observed zero with no survey. Follow the model's missing-area label and its data request.",
      "Not surveyed is not zero. Follow how West stays unknown.",
      "Track the missing-area field and the model's label without replacing it with a count.",
      "Use separate broad cards for Observed zero and Not surveyed. Read B's coverage note and model putting West under Not surveyed, then add a request card for a current West survey.",
    ]),
    access({
      id: "geo-912-quality-transfer", title: "Assess a land-cover image for a fine-scale question",
      skillId: quality, type: "multiple_choice", phase: "transfer", difficulty: "stretch",
      tags: ["context:land-cover-image-metadata"], assetRefs: [metadataCard.id],
      prompt: "Which use is supported, and which follow-up is appropriate?",
      choices: choices(["Count every hedge", "Broad pattern + check", "Clouds mean bare land"], 1),
    }, "Fictional imagery packet. A 2026 land-cover product uses 30 m pixels. It distinguishes broad built, tree-covered and open land. Clouds leave part of the southern district unobserved. It contains no individual identifiers. The group wants both a broad land-cover comparison and the exact gaps in a 2 m hedge along a footpath.\n\nCount every hedge: Count individual 2 m hedge gaps from the product and report exact positions.\nBroad pattern + check: Compare broad land-cover patterns where observed, mark the cloudy area as missing, and request a finer path survey for hedge gaps.\nClouds mean bare land: Treat the unobserved southern area as open land and infer its hedge gaps.",
    [
      "Compare the product's declared classes and pixel size with each proposed use. Check the unobserved area before choosing a follow-up.",
      "Broad cover, 30 m pixels, cloudy gap. Pick a supported use and follow-up.",
      "Track resolution, coverage and the two analysis goals. Scan the full proposals in order.",
      "Read the image metadata and each complete use note. Use fixed large source and question mats without making a classification before the learner selects.",
    ]),
    access({
      id: "geo-912-quality-summative", title: "Recommend a dataset use with a specific boundary",
      skillId: quality, type: "multiple_choice", phase: "summative", difficulty: "core", assetRefs: [metadataCard.id, blankGrid.id],
      prompt: "Which briefing makes a supported current claim and handles both the missing area and participant identification risk?",
      choices: choices(["Full-coverage claim", "Named-point display", "Qualified comparison"], 2),
      rubric: rubric(
        ["fitness-of-claim", "Recognize a claim matched to the record's date, detail and coverage.",
          "Selects a current citywide fine-scale claim from the 2019 100 m data.",
          "In a separate trace, matches date or detail but leaves coverage unexamined.",
          "Selects a comparison of surveyed wards using B and marks West as not surveyed."],
        ["follow-up-safeguard", "Recognize a follow-up that fills the gap without exposing individuals.",
          "Selects a display of named household points and exact visit times.",
          "In a separate trace, requests West data without specifying a safer source or output.",
          "Selects a current nonidentifying West survey and withholding the raw identifiable visit layer."]),
    }, metadataSource + "\n\nFull-coverage claim: Use A to rank every frontage in 2026 because it covers all wards, and publish it as a current 5 m map.\nNamed-point display: Fill West with C's raw named visits and exact times so residents can see every household.\nQualified comparison: Use B to compare its surveyed wards, label West not surveyed, and request current nonidentifying West data while keeping C's raw identified visits out of the public map.",
    [
      "Check the proposed claim's age, unit and coverage. Then check how the briefing fills a gap and protects people.",
      "Check all four metadata fields. Select the briefing that handles the limits.",
      "Keep source and briefing positions fixed. Scan each whole briefing before recording a choice.",
      "Read all metadata and full briefings at equal pace. Use large fixed data cards and do not combine them for the learner before the response.",
    ]),
  ],
};

export const geography912Fall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Queue",
  reviewedAt: date,
  standards: [overlay, network, weights, quality],
  releaseNotes: "AI-authored candidate for curriculum-owner review. Fictional high-school datasets teach GIS intersections, network disruption, normalized site weighting with sensitivity, and metadata fitness and privacy.",
});
