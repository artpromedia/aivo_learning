import { sealAuthoredPack } from "../digest.js";
import type { Activity, Asset, ContentPack, Rubric } from "../types.js";

const QUESTIONS = "c3.9-12.D1.Q1";
const SOURCES = "c3.9-12.D3.Src.2";
const EVIDENCE = "c3.9-12.D3.Evi.3";
const POLICY = "c3.9-12.D2.Civ.13";
const DATE = "2026-11-07T00:00:00Z";
const FICTION = "All places, people, documents and figures in this case are original fictional practice material.";

function documentCard(id: string, title: string, lines: readonly string[]): Asset {
  const height = 72 + lines.length * 27;
  return {
    id, kind: "inline_svg",
    src: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 620 ${height}"><rect x="8" y="8" width="604" height="${height - 16}" rx="8" fill="#f7f5ee" stroke="#35495b"/><g font-family="sans-serif" fill="#203447"><text x="24" y="36" font-weight="bold" font-size="18">${title}</text>${lines.map((line, i) => `<text x="24" y="${66 + 27 * i}" font-size="15">${line}</text>`).join("")}</g></svg>`,
    alt: `${title}. ${lines.join(" ")}`,
  };
}

const inquiryCard = documentCard("chrono-hs-inquiry", "Fictional Grayhaven archive", [
  "1908: ferry service ends at 18:00.",
  "1912: last ferry shifts to 21:00.",
  "1913: an east-bank club reports more evening visitors.",
  "1913: west-bank workers request a later connecting tram.",
  "No fare or household travel records are supplied.",
]);
const timetableCard = documentCard("chrono-hs-schedule", "Fictional Source A: ferry office schedule", [
  "Dated 6 May 1936; created by Grayhaven Ferry Office.",
  "Purpose: tell passengers the departures planned for May.",
  "Posted at ferry terminals.",
  "Harbor departures listed: 07:00, 12:00 and 18:00.",
  "This is a planned schedule, not a completed-trip log.",
]);
const advertisementCard = documentCard("chrono-hs-advert", "Fictional Source B: visitor bureau flyer", [
  "Dated 9 May 1936; created by Grayhaven Visitor Bureau.",
  "Purpose: attract visitors to the harbor district.",
  "Distributed at travel fairs outside town.",
  "Calls the ferry frequent and convenient for everyone.",
  "The flyer contains no departure counts or rider survey.",
]);
const serviceCard = documentCard("chrono-hs-service", "Fictional Source A: reading-room service log", [
  "Millward Archive, 1975: hours change from 16:00 to 19:00.",
  "Staff log covers the same four-week period in each year.",
  "1974 recorded visits: 120. 1975 recorded visits: 180.",
  "The log records visits, not distinct visitors.",
  "It does not record visitors' jobs or reasons for coming.",
]);
const interviewCard = documentCard("chrono-hs-interviews", "Fictional Source B: reading-room interviews", [
  "Millward Archive, 1975: six evening visitors interviewed.",
  "Four report that the later hours fit their work shifts.",
  "Two report coming for a new local-history display.",
  "Interviewees were volunteers already using the room.",
  "No nonusers were interviewed.",
]);
const outcomeCard = documentCard("chrono-hs-policy", "Fictional municipal service-desk trial", [
  "Aim: bring median waiting time below 10 minutes.",
  "Rule: appointments required during the four-week trial.",
  "Earlier period: served users' median 18 min; 100 served.",
  "Trial: served users' median 8 min; 84 served.",
  "16 walk-ins were turned away because they had no booking.",
  "No survey of their booking access is supplied.",
]);

const workedCard = documentCard("chrono-hs-worked-process", "Worked reasoning record", [
  "State the question or target.",
  "Identify each record's purpose and measure.",
  "Show how evidence supports the conclusion.",
  "Keep unsupported explanations open.",
]);

const ferryInquiry = "A fictional Grayhaven archive says the last ferry shifted from 18:00 in 1908 to 21:00 in 1912. In 1913 an east-bank club reported more evening visitors, while west-bank workers requested a later connecting tram. No fares or household travel records are provided.";
const ferrySources = "Fictional Source A is the Ferry Office’s schedule dated 6 May 1936, posted at terminals to tell passengers planned May departures: 07:00, 12:00 and 18:00. It is not a completed-trip log. Source B is the Visitor Bureau’s flyer dated 9 May, distributed at travel fairs to attract visitors. It calls the ferry frequent and convenient for everyone but provides no departure counts or rider survey.";
const readingSources = "Fictional Source A, a staff log, compares the same four-week periods at Millward Archive: 120 visits in 1974 and 180 in 1975, after the closing time changed from 16:00 to 19:00. It counts visits, not unique users, jobs or reasons. Fictional Source B interviews six volunteer evening visitors in 1975: four say the later hours fit their work shifts and two mention a new local-history display. Nonusers were not interviewed.";
const policyRecord = "A fictional municipal service desk requires appointments for a four-week trial. Its aim is median waiting below 10 minutes. In a comparable earlier period, median waiting among served requests was 18 minutes and 100 requests were served. During the trial, that median was 8 minutes and 84 requests were served. A staff record says 16 walk-ins were turned away for lacking appointments. Their access to booking was not surveyed.";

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
  const prompt = (cue: string) => `${FICTION}\n\n${facts}\n\n${cue}`;
  const [supported, low, nonverbal, facilitator] = cues;
  return {
    functioningLevels: ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"],
    variants: {
      SUPPORTED: { prompt: prompt(supported), responseMode: "selection", supports: ["Keep both records in view.", "Read one detail at a time."] },
      LOW_VERBAL: { prompt: prompt(low), responseMode: "selection", supports: ["Use concise action cues.", "Accept selection without spoken explanation."] },
      NON_VERBAL: { prompt: prompt(nonverbal), responseMode: "selection", supports: ["Stable option positions.", "Use the learner’s agreed signal."] },
      PRE_SYMBOLIC: { prompt: prompt(`Facilitator: ${facilitator}`), responseMode: "selection", supports: ["Large fixed cards or tactile boards.", "Read every full option in displayed order, wait equally and confirm the learner’s signal."] },
    },
  };
}

function model(
  id: string, skillId: string, title: string, phase: "instruction" | "guided_practice" | "reteach",
  facts: string, text: string, assets: Asset[], cues: Cues,
): Activity {
  return {
    id, skillId, title, phase, type: "narration", difficulty: "intro",
    prompt: `${FICTION}\n\n${facts}\n\n${text}`, assetRefs: assets.map(asset => asset.id),
    adaptations: access(`${facts}\n\n${text}`, cues),
    evidenceClaim: { demand: "unscored_expression", note: "This worked model supports observation and rehearsal without scored evidence." },
  };
}

interface ChoiceItem {
  id: string;
  skillId: string;
  title: string;
  phase: "guided_practice" | "independent_practice" | "formative_check" | "transfer" | "summative";
  facts: string;
  task: string;
  options: readonly [string, string, string];
  key: 0 | 1 | 2;
  assets?: Asset[];
  rubric?: Rubric;
  context?: string;
}

function choose(item: ChoiceItem, cues: Cues): Activity {
  return {
    id: item.id, skillId: item.skillId, title: item.title, phase: item.phase,
    type: item.phase === "guided_practice" ? "match" : item.phase === "formative_check" ? "tap" : "multiple_choice",
    difficulty: item.phase === "transfer" ? "stretch" : "core",
    prompt: `${FICTION}\n\n${item.facts}\n\n${item.task}`,
    choices: item.options.map((label, index) => ({ id: `choice-${index + 1}`, label, correct: index === item.key })),
    ...(item.assets ? { assetRefs: item.assets.map(asset => asset.id) } : {}),
    ...(item.rubric ? { rubric: item.rubric } : {}),
    ...(item.context ? { tags: [`context:${item.context}`] } : {}),
    adaptations: access(item.facts, cues),
    evidenceClaim: { demand: "recognition", note: "The selection supports recognition of an evidence-based question, source judgment or bounded conclusion." },
  };
}

function construct(
  id: string, skillId: string, title: string, facts: string, task: string,
  supported: string, assets: Asset[], scoring: Rubric,
): Activity {
  return {
    id, skillId, title, phase: "independent_practice", type: "draw", difficulty: "stretch",
    prompt: `${FICTION}\n\n${facts}\n\n${task}`,
    assetRefs: assets.map(asset => asset.id), rubric: scoring,
    evidenceClaim: { demand: "independent_generation", note: "Score the learner’s own generated record against the supplied evidence." },
    adaptations: {
      functioningLevels: ["STANDARD", "SUPPORTED"],
      variants: { SUPPORTED: {
        prompt: `${FICTION}\n\n${facts}\n\n${supported}`, responseMode: "drawing",
        supports: ["Offer a blank organizer without completed answers.", "Keep the full evidence set available."],
      } },
    },
  };
}

const draft: Omit<ContentPack, "review"> = {
  id: "social-studies-9-12-fall-2026",
  title: "Social Studies · Grades 9–12 · Fall 2026",
  version: "1.0.0", schemaVersion: 1, subject: "social_studies", gradeBand: "9",
  skillGraphRefs: ["c3-social-studies-9-12"],
  publisher: { name: "AIVO Curriculum Team", email: "curriculum@aivolearning.com" },
  license: "CC-BY-4.0", publishedAt: DATE,
  defaultAdaptations: { extraThinkingTimeMs: 8000, forceSubtitles: true, reducedMotion: true },
  levelAdaptations: {
    STANDARD: { description: "Compare source origins, frame inquiry and evaluate bounded conclusions from fictional records.", supports: ["source cards with dates and purpose", "blank inquiry and evidence records"], responseModes: ["selection", "drawing"] },
    SUPPORTED: { description: "Keep each complete source available and make one comparison at a time before deciding.", supports: ["reread a source on request", "blank organizers"], responseModes: ["selection", "drawing"] },
    LOW_VERBAL: { description: "Keep the same evidence and use brief task cues with a selected response.", supports: ["concise cues", "no spoken defense required"], responseModes: ["selection"] },
    NON_VERBAL: { description: "Use fixed answer positions and an agreed signal to compare records without speaking.", supports: ["stable display", "neutral partner-assisted scanning"], responseModes: ["selection", "pointing", "eye_gaze"] },
    PRE_SYMBOLIC: { description: "Explore source sequence and comparison boards with large fixed markers. A facilitator reads every source and full option before recording the learner’s deliberate response.", supports: ["one-piece boards without loose small parts", "equal wait time and confirmed access signal"], responseModes: ["selection", "gesture"] },
  },
  assets: [inquiryCard, timetableCard, advertisementCard, serviceCard, interviewCard, outcomeCard, workedCard],
  activities: [
    model(
      "chrono-hs-question-teach", QUESTIONS, "Separate a broad inquiry from a supporting question", "instruction",
      `${ferryInquiry} A broad inquiry asks how the later ferry changed access to evening activities. A supporting question asks whether the west-bank tram ran late enough to connect with it.`,
      "The broad question calls for an explanation. The supporting question identifies evidence that can help test it.",
      [inquiryCard], [
        "Track the broad access question and the narrower tram question. Explain or indicate how the second could inform the first.",
        "Broad question: access. Supporting question: tram connection. Follow the link.",
        "Follow the line from the inquiry to the specific missing record. Signal to replay either question.",
        "Use a wide two-level question board. Read the broad question, then the tram question. Model a fixed arrow showing how the narrower evidence could inform the explanation.",
      ],
    ),
    model(
      "chrono-hs-question-worked", QUESTIONS, "Work from a broad inquiry to evidence needs", "guided_practice",
      "A separate fictional archive records a lending-library deposit introduced in 1928. Some borrowers report that books are easier to find because more are returned. Other residents say they cannot afford the deposit. No household budgets or borrowing records by income are supplied.",
      "I begin with 'How did the deposit change access to the library?' because it leaves room for gains and costs. A supporting question is 'How large was the deposit relative to residents' available money?' Household budgets and the deposit rule could help answer it. A second is 'Did the number of books available to borrow change?' Catalog and return logs would help. Each narrower question seeks evidence for one part of the explanation rather than assuming that everyone benefited.",
      [workedCard], [
        "Follow the open inquiry, then each narrower question and the different record it needs. Check how each could change the explanation.",
        "Broad inquiry first. Then connect the money question and book-availability question to their records.",
        "Track the two supporting questions to their source needs on a fixed question board, keeping both possible effects in view.",
        "Read the complete worked case and explanation. Use a large two-level board. Model linking the broad inquiry to the budget and book-availability questions, then attach a distinct record type to each.",
      ],
    ),
    choose({
      id: "chrono-hs-question-guide", skillId: QUESTIONS, title: "Match a supporting question to an inquiry",
      phase: "guided_practice", facts: ferryInquiry, assets: [inquiryCard],
      task: "The inquiry asks how the ferry change affected evening access. Which question would provide relevant supporting evidence?",
      options: ["Tram ran how late?", "Town export total?", "Harbor tax income?"], key: 0,
    }, [
      "Compare each question with the access inquiry. Pick the question about a condition that could affect the journey.",
      "Which question helps explain evening access?",
      "Inspect the three questions and select one linked to the travel opportunity.",
      "Show the ferry and connecting-tram markers on a fixed board. Read all candidate questions without drawing a completed causal link.",
    ]),
    choose({
      id: "chrono-hs-question-practice", skillId: QUESTIONS, title: "Select a question pair that keeps an inquiry open",
      phase: "independent_practice",
      facts: "A fictional town archive records a bridge opening in 1924. Shopkeepers later report more customers. Several households report that the new toll is difficult to afford. Pair A asks why every household gained from the bridge, supported only by the customer count at one shop. Pair B asks how the bridge changed access, supported by a question about the toll relative to household travel budgets. Pair C asks for the number of bridge crossings in its first year and which daily count sheets survive.",
      task: "Which pair frames an explanatory inquiry with a relevant supporting question?",
      options: ["Pair A", "Pair B", "Pair C"], key: 1,
    }, [
      "Check whether the main question allows an explanation and the supporting question seeks evidence relevant to it.",
      "Pick a broad access question with a useful supporting question.",
      "Compare each main question with its proposed evidence question. Select the linked pair.",
      "Read each pair as a whole on large fixed cards. Keep the archive details available and scan the pairs in displayed order.",
    ]),
    construct(
      "chrono-hs-question-create", QUESTIONS, "Write an inquiry and two supporting questions",
      ferryInquiry, "Use short words, labels or a question map to create a compelling question about the ferry change and two supporting questions. Show what different record each supporting question would need.",
      "Write or map one broad question about change and access. Add two supporting questions. For each, name a record that could help answer it.",
      [inquiryCard], rubric(
        ["compelling-question", "Frame an open explanatory question about the archive case.", "Offers no question or an unrelated one.", "Asks only for a fact already listed.", "Frames an open question about how or why the ferry change affected access."],
        ["supporting-evidence", "Connect two narrower questions to distinct useful records.", "Provides no relevant supporting question.", "Gives one useful question and record, or two questions without record needs.", "Links two relevant supporting questions to distinct records such as tram timetables and fares or travel budgets."]),
    ),
    choose({
      id: "chrono-hs-question-check", skillId: QUESTIONS, title: "Identify a question the records cannot yet answer",
      phase: "formative_check", facts: ferryInquiry, assets: [inquiryCard],
      task: "Which supporting question would require a new type of record rather than rereading a fact already supplied?",
      options: ["1912 last ferry?", "Which bank's club?", "Household fares?"], key: 2,
    }, [
      "Compare each question with the archive’s listed information. Select one whose answer is still missing.",
      "Which question needs a new record?",
      "Review the supplied facts before scanning the three evidence needs.",
      "Read the archive card and each question neutrally. Let the learner compare the supplied dates, places and missing records before selecting.",
    ]),
    model(
      "chrono-hs-question-reteach", QUESTIONS, "Use evidence needs to narrow a question", "reteach",
      `${ferryInquiry} Asking why access became better for everyone presumes a result. Asking how access changed for the two banks leaves room for different experiences. The tram request suggests checking connections, while the missing fare records suggest checking costs.`,
      "Supporting questions should help examine the broad inquiry, including evidence that might qualify an initial expectation.",
      [inquiryCard], [
        "Compare a question that assumes a result with one that permits different results. Follow two distinct evidence needs.",
        "Ask how access changed. Check connections and costs.",
        "Track the open inquiry to the two missing record types. Signal to repeat the contrast.",
        "Use one broad question card with two attached evidence fields. Model connections and costs in separate fields and read how each could change the explanation.",
      ],
    ),
    choose({
      id: "chrono-hs-question-transfer", skillId: QUESTIONS, title: "Frame a new inquiry about a market rule",
      phase: "transfer", context: "fictional-market-archive",
      facts: "An invented city moved its market to covered stalls in 1952. Some sellers reported less weather damage. Some reported higher rent. Pair A asks how the move changed sellers’ opportunities and how rent changed relative to earnings. Pair B asks why every seller benefited, supported only by reports of less weather damage. Pair C asks the market’s first opening date and which building permit records that date.",
      task: "Which pair connects an open inquiry to relevant supporting evidence?",
      options: ["Pair C", "Pair B", "Pair A"], key: 2,
    }, [
      "Compare each broad question with both reported experiences. Then check whether its supporting question could help explain them.",
      "Pick an open question plus evidence about the sellers.",
      "Scan the full pairs and select the one that can examine both gains and costs.",
      "Use separate weather-damage and rent cards, then read all question pairs without matching either report to a preferred answer.",
    ]),
    choose({
      id: "chrono-hs-question-assess", skillId: QUESTIONS, title: "Evaluate an inquiry plan",
      phase: "summative",
      facts: "A fictional canal archive reports shorter shipment times after a lock upgrade, while some operators report higher fees. Plan A asks why every operator gained, supported only by total shipment counts. Plan B asks how the upgrade changed shipping opportunities and compares travel-time and fee records. Plan C asks the date of the upgrade and compares dated construction contracts.",
      task: "Which plan combines an explanatory question with useful supporting evidence?",
      options: ["Plan A", "Plan B", "Plan C"], key: 1,
      rubric: rubric(
        ["open-inquiry", "Recognize an inquiry that permits mixed consequences.", "Selects a factual date inquiry without an explanatory question.", "Selects a question presuming that everyone gained.", "Selects how the upgrade changed shipping opportunities."],
        ["evidence-fit", "Recognize record needs relevant to the explanatory question.", "Selects construction dates without evidence of shipping effects.", "Recognizes one topic without selecting an evidence-linked plan.", "Selects travel-time and fee records that can examine different effects."]),
    }, [
      "Check the scope of each inquiry and the evidence it proposes. Select one full plan.",
      "Open inquiry and useful records. Pick the plan.",
      "Compare every inquiry with its evidence needs before selecting a complete plan.",
      "Read all three plans using large paired cards. Do not identify a plan’s strengths until after the learner’s response.",
    ]),
    model(
      "chrono-hs-source-teach", SOURCES, "Judge a source for a specific question", "instruction",
      `${ferrySources} For planned departure times, Source A supplies a dated schedule produced by the operator. Source B helps show how the town promoted the ferry, but does not provide the same timing evidence.`,
      "Credibility depends on the question. A schedule can support what was planned without proving what actually ran. The flyer remains evidence about promotional purpose.",
      [timetableCard, advertisementCard], [
        "Compare creator, audience and content for each source. Follow why the question about planned departures fits A.",
        "A lists planned times. B promotes visits. Match source to question.",
        "Track each source’s creator and audience before following the worked relevance judgment.",
        "Present two large source panels with fixed creator, audience and content fields. Read both. Model the link from planned-departure question to the schedule without calling the other source useless.",
      ],
    ),
    model(
      "chrono-hs-source-worked", SOURCES, "Work a source judgment for one precise question", "guided_practice",
      "A separate fictional 1902 station archive contains Source P, a public poster advertising three planned departures on Monday, and Source Q, the crew's dated operating log recording two departures completed that Monday. The log records no passenger totals. The question asks how many departures the crew recorded as completed.",
      "I identify the creator and purpose before matching content to the question. P tells prospective passengers the plan, while Q records the crew's completed operations. Q directly supports the answer that the crew recorded two completed departures. P's three advertised times do not contradict that narrower statement about what was recorded as completed. Neither record establishes how many people traveled, because no passenger count is supplied. A useful source judgment names both its evidentiary job and its limit.",
      [workedCard], [
        "Follow creator and purpose, then compare planned and recorded activity. Track the answer and the separate passenger-count limit.",
        "Plan and operating record answer different questions. Follow why Q supports the recorded-departure count.",
        "Keep the two source cards distinct. Follow their content to the question each can support and the passenger question they leave open.",
        "Read the complete case and worked explanation. Use large P and Q source mats with creator, purpose and content fields. Model the match to completed departures and leave the passenger-total field empty.",
      ],
    ),
    choose({
      id: "chrono-hs-source-guide", skillId: SOURCES, title: "Match a research question to direct evidence",
      phase: "guided_practice", facts: ferrySources, assets: [timetableCard, advertisementCard],
      task: "Which record directly supports a claim about the departures planned for May?",
      options: ["Source B flyer", "Both direct", "Source A schedule"], key: 2,
    }, [
      "Find which creator published departure information for passengers. Compare what each record actually lists.",
      "Planned departures. Pick direct evidence.",
      "Inspect both documents and select the record with the requested planned times.",
      "Read both source panels with the creator and audience fields. Scan the three answers at equal pace without pointing to the listed times.",
    ]),
    choose({
      id: "chrono-hs-source-practice", skillId: SOURCES, title: "Use an advertisement without stretching its authority",
      phase: "independent_practice", facts: ferrySources, assets: [timetableCard, advertisementCard],
      task: "Which claim is most directly supported by the flyer’s origin and audience?",
      options: ["Every rider agreed", "B sought visitors", "All trips ran"], key: 1,
    }, [
      "Separate what the bureau wanted readers to do from what a rider survey or trip log could establish.",
      "Who made B, and for whom? Pick the supported claim.",
      "Inspect B’s creator, distribution and content. Select a claim about its documented purpose.",
      "Present the bureau and travel-fair labels on a fixed source board. Read all claims neutrally before recording the learner’s choice.",
    ]),
    choose({
      id: "chrono-hs-source-check", skillId: SOURCES, title: "Check what neither source establishes",
      phase: "formative_check", facts: ferrySources + " A report says these records prove the ferry was convenient for every resident.", assets: [timetableCard, advertisementCard],
      task: "What is the main evidence gap?",
      options: ["No resident data", "No listed times", "No named creators"], key: 0,
    }, [
      "Check what both records supply and what an all-resident claim would need.",
      "Every resident? Compare the sources with that claim.",
      "Inspect both record descriptions. Select a missing evidence type needed for the claim.",
      "Read the two records before reading the all-resident claim. Scan the three proposed gaps without adding an example survey response.",
    ]),
    model(
      "chrono-hs-source-reteach", SOURCES, "Separate purpose from a verdict of truth or falsehood", "reteach",
      `${ferrySources} The flyer’s visitor-seeking purpose makes it useful for studying promotion. It does not, by itself, show that its creators lied. The schedule’s operator origin makes it useful for planned times, while actual operation still needs a trip log.`,
      "State what the source can support, what it cannot establish, and what additional record could answer the narrower question.",
      [timetableCard, advertisementCard], [
        "Follow a source-to-question match for promotion, then for planned and completed service.",
        "Purpose helps us use the source. Actual trips need a log.",
        "Track each document to the claim it directly supports. Signal to revisit either limitation.",
        "Use two source panels and separate question cards for promotion, planned times and actual trips. Model the first two matches and leave actual trips awaiting a log.",
      ],
    ),
    choose({
      id: "chrono-hs-source-transfer", skillId: SOURCES, title: "Evaluate sources for a new local-history question",
      phase: "transfer", context: "fictional-factory-records",
      facts: "For an invented 1940 factory, Source C is a manager’s recruitment brochure calling all jobs well paid. Source D is a payroll ledger listing 30 workers’ wages for one week. The researcher asks about the spread of wages among those 30 workers in that week.",
      task: "Which source and limit fit the question?",
      options: ["C: all years", "D: sampled week", "D: all factories"], key: 1,
    }, [
      "Compare direct wage entries with a general recruitment message. Keep the conclusion inside the recorded workers and week.",
      "Thirty workers, one week. Pick the source and limit.",
      "Inspect the purpose and coverage of both sources and select a bounded match.",
      "Provide large source cards with brochure and ledger textures. Read what each includes and scan all source-and-scope answers as complete pairs.",
    ]),
    choose({
      id: "chrono-hs-source-assess", skillId: SOURCES, title: "Choose a source judgment that preserves scope",
      phase: "summative",
      facts: "In a fictional archive, Source E is a 1962 museum annual report listing 48 school visits that year. Source F is a sponsor’s 1962 newspaper advertisement saying the museum inspired the entire region. The inquiry asks how many school visits the museum recorded in 1962.",
      task: "Which source judgment is supported?",
      options: ["F proves learning", "E proves all trips", "E records 48"], key: 2,
      rubric: rubric(
        ["source-fit", "Match the inquiry to the record containing its direct evidence.", "Selects the sponsor’s general praise for a visit count.", "Recognizes the annual report but overstates its coverage.", "Selects the annual report’s recorded school-visit count."],
        ["bounded-authority", "Keep the claim within what the source records.", "Claims a promotional statement proves learning.", "Treats a school-visit total as proof of every trip.", "States that the report records 48 school visits in 1962."]),
    }, [
      "Compare the inquiry with the contents and scope of each record. Select a complete judgment.",
      "Recorded school visits in 1962. Pick the supported claim.",
      "Inspect each source’s origin and contents, then choose a judgment with the right scope.",
      "Read the two source cards and all three judgments in order. Keep creator and date labels fixed without completing a match for the learner.",
    ]),

    model(
      "chrono-hs-evidence-teach", EVIDENCE, "Connect a count with accounts of experience", "instruction",
      `${readingSources} A supports the claim that recorded visits rose in the sampled periods. B supports a narrower claim that later hours helped some interviewed workers. B also supplies another possible attraction, the new display. Together they do not prove that the hours change caused the whole rise.`,
      "A revised claim can describe the measured increase and a possible contribution from hours. A counterclaim that nothing improved must also account for the rise and the four reported work-shift benefits.",
      [serviceCard, interviewCard], [
        "Follow one finding from each source into a bounded claim. Then trace how both findings qualify the counterclaim.",
        "A: visits rose. B: four cite hours, two cite display. Use both.",
        "Inspect the two source panels and the worked claim and counterclaim. Signal to revisit either link.",
        "Use large fixed cards for counted visits and interview reports. Model each source supporting a different part of the claim, then show the display card as an alternative explanation.",
      ],
    ),
    model(
      "chrono-hs-evidence-worked", EVIDENCE, "Work a bounded claim and a competing interpretation", "guided_practice",
      "A separate fictional footbridge record compares the same season before and after a new bridge opened. Source G counts 200 crossings before and 260 afterward, not unique travelers or reasons. Source H interviews ten volunteer users: six mention a shorter route and four mention a nearby new factory. No nonusers are interviewed.",
      "G supports a measured rise of 60 crossings. H gives possible contributors reported by a small group, not a count of why all 60 additional crossings happened. I revise 'The bridge alone caused the rise' to 'Crossings rose, and some users reported the shorter route as a benefit, while the new factory may also matter.' The counterclaim 'The bridge helped nobody' also needs revision because six interviewees reported a shorter route. I retain both sources while leaving the size of each cause unresolved.",
      [workedCard], [
        "Follow the count into the trend claim and the interviews into reported explanations. Then follow how the two absolute statements are narrowed.",
        "G counts crossings. H gives reports. Follow the revised claim and counterclaim without assigning every crossing a cause.",
        "Track each source's different contribution and its limit before following the two revised statements.",
        "Read the full case and worked reasoning. Use two fixed source mats and separate claim and counterclaim fields. Model connecting the count and reports to both revisions, with an unknown field for causal size.",
      ],
    ),
    choose({
      id: "chrono-hs-evidence-guide", skillId: EVIDENCE, title: "Match the distinct contribution of each source",
      phase: "guided_practice", facts: readingSources, assets: [serviceCard, interviewCard],
      task: "Which record correctly describes what A and B contribute? ",
      options: ["A reasons; B count", "A count; B reasons", "Both prove cause"], key: 1,
    }, [
      "Check the staff log for a count and the interviews for what people report. Choose the pair that preserves both roles.",
      "Use A and B. Match count and reported reasons.",
      "Compare the kind of evidence in each source and select a paired description.",
      "Keep the two full source panels visible. Read the paired descriptions in order and let the learner match both without a leading gesture.",
    ]),
    choose({
      id: "chrono-hs-evidence-practice", skillId: EVIDENCE, title: "Revise a claim using both records",
      phase: "independent_practice", facts: readingSources + " Draft claim: Later hours caused every extra visit. Revision A says visits rose and some interviewed workers linked access to hours, while the display offers another possible explanation. Revision B says there was no rise in visits. Revision C says every new visit came for the display.", assets: [serviceCard, interviewCard],
      task: "Which revision fits both sources?",
      options: ["Revision C", "Revision A", "Revision B"], key: 1,
    }, [
      "Check the trend against A and the mix of reported reasons against B. Select the claim that keeps both.",
      "Use both sources. Pick a claim that fits the count and reasons.",
      "Compare every proposed revision with both panels before choosing.",
      "Read the staff-log counts and the complete interview summary, then scan the three revisions in their displayed order. Keep the source panels separate.",
    ]),
    construct(
      "chrono-hs-evidence-revise", EVIDENCE, "Revise a claim and counterclaim",
      readingSources,
      "Use a two-part evidence map or short written record to revise both statements: Claim: Later hours caused the whole increase. Counterclaim: Later hours helped nobody. Use at least one finding from each source, and state one unresolved gap.",
      "Make one field for each revised statement. For both, check the count in A and the reported reasons in B. Add one missing record or sampling limit that keeps the conclusion bounded.",
      [serviceCard, interviewCard], rubric(
        ["claim-and-counterclaim", "Revise both statements to fit findings from both sources.", "Repeats either universal claim without addressing the evidence.", "Revises one statement or uses only one source.", "Uses the visit increase and interview findings to qualify sole causation and reject the unsupported nobody claim."],
        ["evidence-limit", "Name a specific gap relevant to the causal conclusion.", "Treats the sources as a complete causal test.", "Acknowledges missing evidence without naming it.", "Names a relevant limit such as volunteer selection, missing nonusers or no separation of hours from the new display."]),
    ),
    choose({
      id: "chrono-hs-evidence-check", skillId: EVIDENCE, title: "Find a gap that affects both interpretations",
      phase: "formative_check", facts: readingSources + " A critic argues that the two sources establish the share of all residents who benefited from later hours.", assets: [serviceCard, interviewCard],
      task: "Which missing evidence directly limits that conclusion?",
      options: ["Nonuser evidence", "Book-title counts", "Building floorplan"], key: 0,
    }, [
      "Check who appears in the count and who was eligible for the interviews. Choose the gap relevant to all residents.",
      "All residents? Check who is missing.",
      "Compare A’s visit measure with B’s participant selection. Select the missing population evidence.",
      "Use one fixed card for visits and another for volunteers already present. Read the proposed evidence gaps without adding nonuser responses.",
    ]),
    model(
      "chrono-hs-evidence-reteach", EVIDENCE, "Avoid making both sources answer the same question", "reteach",
      `${readingSources} A counts visits but cannot identify why they happened. B gives some reported reasons but cannot estimate all residents’ experiences. Keep both roles: a measured rise and a limited set of explanations.`,
      "A defensible synthesis connects the sources while retaining their different coverage. A contradiction with an absolute claim can narrow that claim without erasing other evidence.",
      [serviceCard, interviewCard], [
        "Match each source to its actual measure. Follow the combined statement and its two scope limits.",
        "A counts visits. B reports some reasons. Keep both limits.",
        "Track each source to its contribution and the question it leaves open.",
        "Use two wide source fields and a shared conclusion space. Model the count moving to one part of the conclusion and interview reasons to another, with a separate unknown field.",
      ],
    ),
    choose({
      id: "chrono-hs-evidence-transfer", skillId: EVIDENCE, title: "Synthesize a different pair of archive records",
      phase: "transfer", context: "fictional-railway-archive",
      facts: "In an invented rail archive, a freight ledger shows 200 shipments before a platform upgrade and 260 in the same months the next year. A trade-association survey of eight participating firms finds three crediting the platform and five crediting a new buyer. Statement A says all growth came from the platform. Statement B says no shipment increase occurred. Statement C says shipments rose, with reports naming more than one possible contributor.",
      task: "Which statement uses both sources and avoids overstating what they establish?",
      options: ["Statement A", "Statement C", "Statement B"], key: 1,
    }, [
      "Compare the ledger trend with the survey’s split explanations. Select a statement that preserves both.",
      "Counts rose. Reasons differ. Use both sources.",
      "Inspect each statement against the shipment record and the firm survey before selecting.",
      "Present two large source panels, one for shipments and one for surveyed reports. Scan all three full statements without combining the panels for the learner.",
    ]),
    choose({
      id: "chrono-hs-evidence-assess", skillId: EVIDENCE, title: "Choose a revised argument and its scope",
      phase: "summative",
      facts: "A fictional civic-hall log records 40 evening bookings before a fee cut and 58 in the same season afterward. A voluntary survey of ten organizers finds four crediting the lower fee and six crediting a new bus route. Argument A says the fee cut caused every new booking. Argument B says there was no growth. Argument C says bookings rose and the survey suggests both price and transport may have contributed; the voluntary sample cannot establish all organizers’ reasons.",
      task: "Which argument fits both records and addresses the competing explanations?",
      options: ["Argument B", "Argument A", "Argument C"], key: 2,
      rubric: rubric(
        ["two-source-fit", "Recognize an argument consistent with the count and the mixed reported reasons.", "Denies the measured increase.", "Accepts the increase but assigns every additional booking to one cause.", "Selects the increase together with the survey’s two reported contributors."],
        ["scope-and-counterclaim", "Address the sole-cause claim while preserving the source limit.", "Uses a statement contradicted by the count.", "Claims the fee cut alone caused all growth despite the survey.", "Selects an argument qualifying sole causation and the voluntary survey’s coverage."]),
    }, [
      "Check each argument against the log and the survey. Keep both the competing explanations and the survey limit.",
      "Use both records. Pick the bounded argument.",
      "Compare each whole argument with both source panels before selecting.",
      "Read both records and each full argument, keeping dates and sample labels attached. Record the learner’s response before explaining the interpretation.",
    ]),
    model(
      "chrono-hs-policy-teach", POLICY, "Evaluate an intended result alongside an unintended outcome",
      "instruction",
      `${policyRecord} The median fell below the trial’s 10-minute target. The staff record also documents refusals under the appointment rule. An evaluation should report both outcomes, while leaving the walk-ins’ booking access unknown.`,
      "A policy can meet its stated target while creating another problem. Keep the intended metric distinct from the number served and from the reasons not yet documented.",
      [outcomeCard], [
        "Follow the target and waiting metric first. Then compare requests served and the documented refusals.",
        "Wait target met. Walk-ins refused. Report both.",
        "Track the target, result and unintended outcome in separate fields. Signal to replay either comparison.",
        "Use a wide fixed before-and-trial board. Model the median comparison, then place the documented refusals in a different outcome field. Keep the booking-access field unknown.",
      ],
    ),
    model(
      "chrono-hs-policy-worked", POLICY, "Work an evaluation with two distinct outcome measures", "guided_practice",
      "A separate fictional archive tries an express pickup form. The stated goal is median processing below 12 minutes. Comparable periods show median processing falling from 18 to 9 minutes. The rate of missing labels rises from 1 to 5 per 100 requests. The record does not isolate why labels went missing.",
      "First I compare the intended metric with its target: 9 is below 12, so the recorded median meets the goal. Then I compare label rates using the same denominator: 5 per 100 is higher than 1 per 100, so that outcome worsened. My evaluation reports both instead of letting the successful time metric erase the label problem. I ask what caused the missing labels before attributing them to the form, because the record shows a change but does not isolate a cause.",
      [workedCard], [
        "Follow target versus result first, then compare the separate error rates. End with the causal question the record leaves unanswered.",
        "Time target met. Label errors rose. Follow the two comparisons and the unresolved cause.",
        "Track the time and label measures in separate fields, then follow the bounded judgment and its next question.",
        "Read the complete worked case and explanation. Use two large outcome fields, keeping minutes and errors per 100 distinct. Model each comparison, then leave a separate cause field unresolved.",
      ],
    ),
    choose({
      id: "chrono-hs-policy-guide", skillId: POLICY, title: "Match an observed result to the policy’s aim",
      phase: "guided_practice", facts: policyRecord, assets: [outcomeCard],
      task: "Which recorded result directly addresses the stated waiting-time aim?",
      options: ["84 requests served", "16 refused", "Median 8 minutes"], key: 2,
    }, [
      "Identify the measure named in the aim and match it to the trial result.",
      "Waiting-time aim. Match its result.",
      "Compare each recorded metric with the stated aim and select the direct measure.",
      "Read the target card and the three outcome cards. Scan them in displayed order without placing an outcome next to the target first.",
    ]),
    choose({
      id: "chrono-hs-policy-practice", skillId: POLICY, title: "Choose an evaluation that retains both outcomes",
      phase: "independent_practice", facts: policyRecord + " Evaluation A says the trial met its waiting aim but documented an access cost for walk-ins. Evaluation B says waiting did not improve. Evaluation C says meeting the waiting aim proves everyone could get service.", assets: [outcomeCard],
      task: "Which evaluation fits the record?",
      options: ["Evaluation A", "Evaluation B", "Evaluation C"], key: 0,
    }, [
      "Check waiting against the target, then check the refusals before choosing one evaluation.",
      "Use waiting and refused visits. Pick the evaluation.",
      "Inspect the intended metric and the documented unintended outcome before selecting a complete evaluation.",
      "Keep the two types of outcome on separate fixed panels. Read the three full evaluations without arranging them beside a preferred panel.",
    ]),
    construct(
      "chrono-hs-policy-evaluate", POLICY, "Write an outcome-based policy evaluation",
      policyRecord,
      "Create an evaluation with an intended-outcome field and an unintended-outcome field. Use a figure in each. End with one bounded judgment and one unanswered question that matters to interpreting the tradeoff.",
      "Record the waiting-time result and the refusal result separately, with numbers. Then write or map an evaluation that retains both and a question the available records cannot answer.",
      [outcomeCard], rubric(
        ["two-outcomes", "Evaluate the intended result and a documented unintended outcome with figures.", "Omits both relevant outcomes or contradicts the record.", "Uses a figure for only one outcome.", "Uses the 8-minute median against the below-10 target and the 16 refused walk-ins in the evaluation."],
        ["bounded-judgment", "Keep the evaluation within the records and identify an explanatory gap.", "Claims the trial benefited or harmed every person.", "Acknowledges a tradeoff without naming a relevant unanswered question.", "Reports the waiting gain and access cost while asking a specific unresolved question such as whether walk-ins could use the booking system."]),
    ),
    choose({
      id: "chrono-hs-policy-check", skillId: POLICY, title: "Distinguish an outcome from an untested explanation",
      phase: "formative_check", facts: policyRecord + " A commentator says every refused walk-in could easily have booked an appointment.", assets: [outcomeCard],
      task: "Which evidence would be needed to assess that explanation?",
      options: ["Daily staff hours", "Walk-ins' access", "Request categories"], key: 1,
    }, [
      "Separate the documented refusal from the claim about how easy booking was. Select the missing evidence.",
      "Easy to book? Pick what needs checking.",
      "Inspect the recorded outcome and the proposed explanation. Select the evidence needed for that explanation.",
      "Read the refusal record and the commentator’s claim. Offer the three evidence-need cards without adding any account of a walk-in’s situation.",
    ]),
    model(
      "chrono-hs-policy-reteach", POLICY, "Keep separate measures in the evaluation",
      "reteach",
      `${policyRecord} A median describes the middle waiting time among the measured service requests. It does not include the experience of a walk-in who never received service. The 8-minute median and the refusals can therefore both be true.`,
      "Report improvement on the intended measure together with the outcome outside that measure. The record does not establish whether every walk-in faced the same booking circumstances.",
      [outcomeCard], [
        "Check whose waiting enters the measured median, then trace the refused requests in a separate field.",
        "Shorter measured wait. Some requests refused. Keep both.",
        "Inspect the two measures without replacing one with the other. Signal to repeat either field.",
        "Use two fixed groups on a large board, served and refused. Model where the waiting metric applies and leave the refused group’s waiting experience unmeasured.",
      ],
    ),
    choose({
      id: "chrono-hs-policy-transfer", skillId: POLICY, title: "Evaluate a different administrative trial",
      phase: "transfer", context: "fictional-museum-entry",
      facts: "An invented municipal museum tries timed entry to bring median queues below 12 minutes. The median falls from 22 to 9 minutes in comparable sample periods. A staff record documents 14 visitors without timed tickets being refused entry. Their reasons for lacking tickets were not recorded. Report A says the waiting target was met, with a documented entry cost. Report B says the waiting target failed. Report C says no visitor lost access.",
      task: "Which report evaluates the intended result and unintended outcome within the supplied evidence?",
      options: ["Report C", "Report A", "Report B"], key: 1,
    }, [
      "Compare the new target and measured queue. Then include the separate refusal record.",
      "Use queue target and refused entries. Pick a report.",
      "Check each report against both outcomes and the limit on reasons.",
      "Offer separate large queue and refusal panels. Read all three full reports in option order before the learner chooses.",
    ]),
    choose({
      id: "chrono-hs-policy-assess", skillId: POLICY, title: "Evaluate a policy with a different unintended outcome",
      phase: "summative",
      facts: "A fictional public archive introduces advance-request forms to bring median document waiting below 10 minutes. Comparable periods show waiting falls from 20 to 9 minutes. Staff audits find incorrect document deliveries rise from 2 per 100 requests to 9 per 100. The audit records missing request details as a problem but does not measure every source of error. Judgment A says the waiting target was met and recorded error rates rose. Judgment B says both waiting and errors improved. Judgment C says the waiting target was not met.",
      task: "Which judgment accurately evaluates both recorded outcomes?",
      options: ["Judgment B", "Judgment C", "Judgment A"], key: 2,
      rubric: rubric(
        ["intended-outcome", "Evaluate the recorded waiting result against the stated goal.", "Selects that the below-10 target was not met.", "Recognizes a waiting change without choosing its relation to the target.", "Selects that the 9-minute median meets the below-10 goal."],
        ["unintended-outcome", "Retain the separate error-rate outcome.", "Selects that errors improved despite the higher rate.", "Notes the existence of errors without evaluating their change.", "Selects that incorrect-delivery rates rose from 2 to 9 per 100."]),
    }, [
      "Check the waiting result against the target, then compare error rates on their common denominator.",
      "Waiting goal and error rate. Pick the judgment using both.",
      "Inspect both measures before selecting one complete judgment.",
      "Use separate large records for waiting and errors. Read the same denominator for both error counts. Scan all three whole judgments without teaching the comparison first.",
    ]),
  ],
};

// The seal binds this candidate’s content. The curriculum owner’s approval
// is recorded on the pull request before merge.
export const socialStudies912Fall2026: ContentPack = sealAuthoredPack(draft, {
  reviewerId: "curriculum-review@aivolearning.com",
  reviewerName: "AIVO Curriculum Review Queue",
  reviewedAt: DATE,
  standards: [QUESTIONS, SOURCES, EVIDENCE, POLICY],
  releaseNotes: "AI-authored candidate for curriculum-owner review. Four Grades 9–12 arcs use original fictional archive records to develop inquiries, evaluate sources, refine competing claims and evaluate policy outcomes.",
});
