import type { ChronoWorkedExample } from "./chrono-examples.js";
import type { ChronoSourceExample } from "./chrono-source-inquiry.js";
import type { ChronoCauseExample } from "./chrono-cause-consequence.js";
import { chronoCauseExample, CHRONO_CAUSE_PATHS, CHRONO_CAUSE_CONTRASTS } from "./chrono-cause-examples.js";
import { chronoSourceExample } from "./chrono-source-examples.js";
import { CHRONO_HISTORY_SOURCE_CASES, CHRONO_HISTORY_TIMELINES } from "./chrono-history-examples.js";

type HistoryFamily = "CHR-01" | "CHR-02" | "CHR-03" | "CHR-04" | "CHR-05" | "CHR-06" | "CHR-07" | "CHR-08" | "CHR-11";
export type ChronoHistoryTopic = { familyId: HistoryFamily } & (
  | { kind: "chrono-source-inquiry"; example: ChronoSourceExample }
  | { kind: "chrono-cause-consequence"; example: ChronoCauseExample }
  | { kind: "chrono-timeline"; example: ChronoWorkedExample }
);

type SourceRow = readonly [string, HistoryFamily, keyof typeof CHRONO_HISTORY_SOURCE_CASES, string, string];
const sourceRows: readonly SourceRow[] = [
  ["aivo.social-studies.k.celebration-match", "CHR-11", "celebrations", "What did this class do on its special day?", "Match the activity to this particular class note. People can celebrate differently or not celebrate; no one needs to share private family traditions."],
  ["aivo.social-studies.k.long-ago-today-objects", "CHR-03", "early", "Which writing tools appear in the older and newer notes?", "A slate belongs to the dated older account and a tablet to the newer one. People can still use old tools today, so use the source date rather than a rule that an object exists in only one time."],
  ["aivo.social-studies.1.school-then-now", "CHR-03", "early", "What changed between two school accounts?", "Compare writing tools and the way breaks are announced. A changed tool is evidence of one difference, not proof that every school changed in the same way."],
  ["aivo.social-studies.2.local-landmark-story", "CHR-03", "landmark", "Who or what does this fictional landmark honour?", "Use the plaque's wording to identify volunteer flood helpers. A commemoration tells us whom a community chose to remember, not every fact about the event."],
  ["aivo.social-studies.2.task-across-time", "CHR-03", "chores", "How does the washing task change with its tools?", "Compare carrying water and washing by hand with loading a machine. Some work changes while sorting and caring for clothes continue."],
  ["aivo.social-studies.3.indigenous-nation-change", "CHR-03", "indigenous", "How can we describe Haudenosaunee change and continuity respectfully?", "Use a named nation or confederacy rather than a single generic Indigenous story. Nationhood continues through colonial and present-day eras; a regional course still needs the relevant nation's public sources."],
  ["aivo.social-studies.4.state-eras-timeline", "CHR-03", "indigenous", "Why must an Indigenous-history strand continue across later eras?", "A statehood timeline is not a replacement for Indigenous history. Keep a continuous strand across settlement, statehood and today, and leave the learner's local jurisdiction unassigned until known."],
  ["aivo.social-studies.4.two-accounts-compare", "CHR-03", "local", "How might two accounts of a town change differ?", "A town record lists services, while residents may ask about costs and lost land. Explain differences in what was recorded without inventing the missing residents' words."],
  ["aivo.social-studies.5.three-perspectives-1770s", "CHR-06", "revolutionViews", "Which concerns are missing from a two-sided imperial story?", "Compare colonial representation, British imperial authority and Indigenous land and security. None of those positions stands for every person in the group; these summaries are not quotations by historical actors."],
  ["aivo.social-studies.6.law-codes-fairness", "CHR-04", "laws", "How do status-based penalties and respect for different groups frame fair treatment?", "Compare a particular prescribed rule with a stated ideal, then ask about practice. A modern summary cannot replace an attributed translation when quoting a law or edict."],
  ["aivo.social-studies.7.expansion-compare-1400s", "CHR-05", "expansion", "How did Ming, Ottoman and Portuguese outward actions differ?", "Compare diplomacy and exchange on Ming voyages, Ottoman territorial conquest and Portuguese maritime trade and coercion. Different methods pursued multiple goals; avoid one motive for an entire society."],
  ["aivo.social-studies.7.spread-trace-map", "CHR-05", "tradeSpread", "Who or what could carry goods and ideas between regions?", "Merchants, scholars and pilgrims are different carriers. A route and a date help frame a claim, but a particular spread claim still needs evidence of what actually travelled."],
  ["aivo.social-studies.8.constitution-from-articles", "CHR-08", "constitution", "How did the proposed Constitution respond to problems under the Articles?", "Match revenue weakness to taxation power and interstate coordination to commerce power. A design response is not proof of immediate success or unanimous agreement."],
  ["aivo.social-studies.8.reconstruction-gains-rollbacks", "CHR-08", "reconstruction", "How can a Reconstruction account include gains and rollbacks?", "Distinguish constitutional freedom and political participation from later violence and exclusion. Explain effects while preserving the continuing agency and organising of Black communities."],
  ["aivo.social-studies.9.imperialism-two-views", "CHR-07", "imperialism", "How does a source's position shape its account of imperial change?", "An official infrastructure account may omit dispossession. Compare source positions without treating either officials or residents as uniform, and never pass a made-up practice account off as testimony."],
  ["aivo.social-studies.9.industrial-workers-compare", "CHR-07", "workers", "What can two worker accounts show and not show?", "Compare a shared demand and a difference in work organisation. An individual experience is not a national average; these invented practice letters do not replace authenticated worker accounts."],
  ["aivo.social-studies.12.contested-question-argument", "CHR-01", "interpretations", "Did a fictional mill town's growth improve wellbeing?", "Output, household work and pollution can support different bounded interpretations. State a counterargument fairly and name which missing measure limits the conclusion."],
  ["aivo.social-studies.12.current-event-roots", "CHR-07", "presentRoots", "How do older planning decisions matter to a fictional current flood proposal?", "Trace dated paving and road decisions to a present inquiry, but test runoff and rainfall links. A current proposal's citation of old plans does not make every causal link established."],
  ["aivo.social-studies.12.historiography-shift", "CHR-01", "interpretations", "Why do these fictional historians change the town's story?", "The later historian adds household diaries and asks about unpaid work. A changed question and new evidence can alter interpretation without making the newest account automatically correct."],
  ["c3.k2.d2.his.10", "CHR-01", "early", "What can the old school note tell us?", "Point to a tool named in the source before guessing what a whole day felt like. The note can answer a tool question, not every question about children."],
  ["c3.k2.d2.his.11", "CHR-01", "early", "Who made this practice account, and what time does it describe?", "The author is a modern practice editor; the account describes an older school. Keep the date of an event separate from the date a later account was written."],
  ["c3.k2.d2.his.12", "CHR-01", "early", "Which question could the school-tool clue help answer?", "Ask what the children wrote on. The note names that tool; it does not tell us each child's favourite subject."],
  ["c3.k2.d2.his.3", "CHR-03", "landmark", "What could we ask about people remembered at the hall?", "Ask what the helpers did and why people remembered them. A plaque names a commemoration, but a further account is needed for the whole story."],
  ["c3.k2.d2.his.4", "CHR-03", "chores", "How might people in different times view the same chore?", "Tools change what a task requires, but the source does not tell us every person's feelings. Use a stated account before attributing excitement or dislike."],
  ["c3.k2.d2.his.6", "CHR-01", "local", "What can different tellings of a town change leave out?", "One account may name new buildings while another asks who used them. Compare a shared detail first, then name the difference without inventing a missing voice."],
  ["c3.k2.d2.his.9", "CHR-01", "early", "What kinds of clues can teach us about the past?", "Photos, objects and writings can be clues. A later practice summary is a different kind of source from an original object or a note written at the event."],
  ["c3.depth.2.his.2", "CHR-03", "early", "What changed and what continued in school life?", "Writing tools and announcements can change. Children still learn and share materials; do not treat a new tool as proof that every part of life changed."],
  ["c3.3.d2.his.1", "CHR-02", "local", "What changed and what continued at the fictional town centre?", "The station becomes a library while the weekly market continues. Compare the same place across dated accounts to identify both change and continuity."],
  ["c3.3.d2.his.10", "CHR-01", "local", "Which parts of the town story do the records tell?", "Lists of services can show what was recorded. Missing residents' experiences are a limit, not permission to invent a complete community story."],
  ["c3.3.d2.his.11", "CHR-01", "local", "How do maker and audience affect a town record?", "A service list made for administration can emphasise buildings and omit feelings or land disputes. A modern practice editor is not an eyewitness to the dated events."],
  ["c3.3.d2.his.12", "CHR-01", "local", "What new question does the shared well raise?", "Ask who could use the well and who managed it. A listed building gives a starting clue, not every answer about access."],
  ["c3.3.d2.his.13", "CHR-01", "local", "For which town question is a building list useful?", "It helps identify recorded services and changes. It is weak evidence for whether every resident welcomed those changes."],
  ["c3.3.d2.his.16", "CHR-01", "local", "What claim about the town can the dated records support?", "A claim about changing services can use the station, bridge and library. A claim about universal benefit needs additional residents' evidence."],
  ["c3.3.d2.his.17", "CHR-01", "local", "What is the main point of a change-and-continuity account?", "A main point connects details into a claim: uses changed while some activities continued. A list of dates alone is not that argument."],
  ["c3.3.d2.his.2", "CHR-03", "chores", "How did a daily task differ across periods?", "Compare the same washing task, not unrelated objects. Machinery changes the process while access and unpaid work still need investigation."],
  ["c3.3.d2.his.3", "CHR-03", "landmark", "Why might a community remember volunteer helpers?", "A commemorative plaque can show a public choice to honour service. Ask whose contributions were selected and whose may be missing."],
  ["c3.3.d2.his.5", "CHR-03", "chores", "How could available tools shape a person's view of a chore?", "Carrying water and using a powered machine create different conditions. Context supports a question about views, not a claim that everyone in an era felt the same."],
  ["c3.3.d2.his.6", "CHR-01", "local", "What can a record-maker's selection emphasise?", "A town list selects services, while another account might select costs. An omission can limit a claim even when the recorded facts are accurate."],
  ["c3.3.d2.his.9", "CHR-01", "local", "Which source type could answer a resident-experience question?", "An original resident's account might help answer an experience question; an administrative list helps with services. Match the source to the question rather than calling one type always best."],
  ["c3.4.d2.his.2", "CHR-01", "local", "Why might residents and administrators tell different town stories?", "Their roles can shape what they notice and record. Compare evidence of the actual difference before inferring a motive."],
  ["c3.6.d2.his.1", "CHR-04", "ancient", "How does a grain-store clue fit a larger settlement story?", "Connect the find to storage and administration questions without treating a single object as proof of an entire social system."],
  ["c3.6.d2.his.10", "CHR-01", "ancient", "Whose experience is missing from the storage record?", "Tokens and storage remains may not preserve the voices of growers or labourers. Name that absence and the claim it prevents us from making."],
  ["c3.6.d2.his.11", "CHR-01", "ancient", "How confidently could we reconstruct a missing label?", "A token's location gives a clue to use, not an owner's name. Keep maker, date range and audience tentative until companion evidence supports them."],
  ["c3.6.d2.his.12", "CHR-01", "ancient", "Which next source could test a storage interpretation?", "Seek dated store records, comparable finds or evidence of distribution. Another drawing of the same token is not necessarily independent corroboration."],
  ["c3.6.d2.his.13", "CHR-01", "ancient", "Is a token useful for a question about grain ownership?", "It may support an accounting interpretation but has no readable owner name here. Rejecting it for ownership does not make it useless for every question."],
  ["c3.6.d2.his.16", "CHR-01", "ancient", "How should an argument handle ambiguous storage evidence?", "Group evidence under storage, accounting and access claims. The missing owner information qualifies an argument about who controlled grain."],
  ["c3.6.d2.his.17", "CHR-01", "ancient", "How could two historians differ over the same token find?", "One may stress accounting and another social control. Compare the actual evidence each uses, and keep an interpretation distinct from the excavated object."],
  ["c3.6.d2.his.2.continuity", "CHR-02", "ancient", "What could continue beneath a change in record keeping?", "A new accounting tool can change a practice while food storage continues. Classify a development by the same measure rather than calling everything wholly new."],
  ["c3.6.d2.his.3", "CHR-04", "ancient", "Why might record keepers matter to an ancient settlement story?", "Ask whose needs accounting served and whose work the records omit. Significance depends on effects and perspective, not simply whether a name survived."],
  ["c3.6.d2.his.4", "CHR-04", "ancient", "What conditions could shape a store administrator's outlook?", "Occupation, access to grain and political obligations could interact. These are hypotheses to test, not personal motives proven by a token."],
  ["c3.6.d2.his.5", "CHR-07", "industrial", "How might views of factory work shift across contexts?", "Compare records from different dates and positions. A new safety rule changes the context, but does not prove every worker's view changed."],
  ["c3.6.d2.his.6", "CHR-01", "industrial", "How does a ledger-maker's position shape an account?", "A ledger records wages and hours but not workers' comments. Link an inclusion and an omission to the record's function without pretending to know its maker's private intent."],
  ["c3.6.d2.his.9", "CHR-01", "industrial", "What kinds of sources could a history of mill work use?", "An original ledger, worker letter and later historian's summary are different kinds of evidence. All documents here are composed practice texts, not authenticated originals."],
  ["c3.8.d2.his.5", "CHR-08", "constitution", "How should a founding-document claim be checked?", "Compare the proposed power with the original clause and its historical context. The modern summaries here prepare the question; they are not substitute quotations from the founding documents."],
  ["c3.9-12.d2.his.10", "CHR-01", "industrial", "Where do original records and later interpretations each have limits?", "The ledger omits worker comments; a later claim based on it inherits that limit. A second interpretation may ask a better question while still lacking injury or household data."],
  ["c3.9-12.d2.his.11", "CHR-01", "industrial", "Which source most directly helps answer a question about recorded shifts?", "A shift ledger is directly relevant to recorded hours. A worker letter helps with experience but cannot establish a full schedule for every employee."],
  ["c3.9-12.d2.his.12", "CHR-01", "industrial", "Which third source would address a tension between ledger and letter?", "Seek independently attributable inspection, payroll or household evidence matched to the same place and dates. The composed companion note is not independent corroboration."],
  ["c3.9-12.d2.his.13", "CHR-01", "industrial", "Are a historian's chosen sources fitted to a wellbeing claim?", "Output and payroll can support production and pay claims. Wellbeing also needs evidence about hours, safety, household work and whose experience is represented."],
  ["c3.9-12.d2.his.16", "CHR-01", "interpretations", "How should an argument compare competing mill-town interpretations?", "State the strongest bounded conclusion, address the output-centred counterinterpretation fairly and show how household and pollution evidence changes its reach."],
  ["c3.9-12.d2.his.17", "CHR-01", "interpretations", "How can two histories in different media be checked?", "A written account and an exhibit can make the same central claim. Trace a consequential detail to its source rather than treating a polished presentation as verification."],
  ["c3.9-12.d2.his.2", "CHR-02", "industrial", "How can we separate change from continuity by the same measure?", "Use comparable hours, work rules or safety records across dates. The presence of a new guard does not show a changed injury rate without matched outcome evidence."],
  ["c3.9-12.d2.his.3", "CHR-01", "interpretations", "Why might the significance of an action change across histories?", "Adding household work changes which contributions the historian notices. Different later significance is not evidence that the historical action itself changed."],
  ["c3.9-12.d2.his.4", "CHR-01", "industrial", "How could occupation and recent change interact in a perspective?", "A worker, employer and inspector have different roles, while new rules alter their context. Test both influences against dated accounts instead of reducing a view to one identity."],
  ["c3.9-12.d2.his.5", "CHR-01", "workers", "How can context shape an account's perspective and purpose?", "Link a particular work condition to what the account emphasises, and the audience to why it was written. Context supports a reasoned inference, not an invented quotation."],
  ["c3.9-12.d2.his.5.contexts", "CHR-01", "industrial", "How do changing work rules alter the context of an account?", "Compare a long-shift ledger with a later safety report. Separate historical actors' recorded conditions from a modern reader's judgment about those conditions."],
  ["c3.9-12.d2.his.6", "CHR-01", "interpretations", "How does a historian's question shape emphasis?", "An output question selects different evidence from a household-work question. Establish that selection in the account before explaining a difference in interpretation."],
  ["c3.9-12.d2.his.7", "CHR-01", "interpretations", "How can current concerns change a reading of industrial growth?", "Concern about unpaid work or pollution can open new questions. The newer reading still needs to be tested against historical evidence and comparable dates."],
  ["c3.9-12.d2.his.8", "CHR-01", "industrial", "Whose voice is absent from a ledger-centred history?", "Workers' own comments and unrecorded household labour are missing. Identify the affected claim and seek appropriate records; do not invent testimony to fill the gap."],
  ["c3.9-12.d2.his.9", "CHR-01", "industrial", "Which claim is direct support and which is an inference?", "A stated shift length is directly recorded. A claim about everyone's wellbeing goes beyond it and needs further evidence, even if it sounds plausible."],
];

type CauseRow = readonly [string, HistoryFamily, keyof typeof CHRONO_CAUSE_PATHS, string, string];
const causeRows: readonly CauseRow[] = [
  ["c3.k2.d2.his.14", "CHR-02", "early", "Reasons for a familiar change", "These are made-up school stories. A reason must explain the change, not just name something that happened earlier."],
  ["c3.k2.d2.his.16", "CHR-02", "early", "Choosing a reason supported by clues", "These are made-up school stories. Match a reason to the actual road, pipe or roof clue rather than an unrelated earlier class activity."],
  ["aivo.social-studies.3.cause-effect-chain", "CHR-03", "community", "A community cause-and-effect chain", "These are fictional towns. Explain the middle link between a transport change and new work, rather than jumping straight from a date to growth."],
  ["aivo.social-studies.4.push-pull-migration", "CHR-07", "migration", "Push pressures and pull opportunities", "These are fictional migration cases. Distinguish pressures to leave from opportunities to arrive, and distinguish forced displacement from freely chosen travel."],
  ["aivo.social-studies.5.columbian-exchange-effects", "CHR-06", "exchange", "Different consequences of Atlantic crossings", "Crops, animals and diseases moved across the Atlantic with profound unequal effects. Trace a mechanism without treating colonisation or harm as justified."],
  ["aivo.social-studies.5.revolution-causes", "CHR-06", "revolution", "Policies and colonial responses", "Compare policy-response pairs and their dates. Protest, coercion and coordination contribute to a crisis without making war or independence inevitable."],
  ["aivo.social-studies.6.surplus-to-cities", "CHR-04", "ancient", "Food surplus, specialised work and records", "This is a composed explanation of possible mechanisms in early societies, not a universal ladder that every society had to follow."],
  ["aivo.social-studies.7.black-death-effects", "CHR-05", "plague", "Spread, labour and varied consequences", "Study disease and social change without graphic detail. Regional wage claims require dated data; these composed mechanisms are not a population or wage dataset."],
  ["aivo.social-studies.8.civil-war-causes", "CHR-08", "civilWar", "Slavery, expansion and secession", "Slavery and disputes over its expansion are central to the crisis. This composed explanation prepares source questions; it does not replace the required primary-source excerpts."],
  ["aivo.social-studies.9.ww1-causes-ranked", "CHR-07", "worldWarOne", "Underlying pressures and decisions in 1914", "A ranking needs an explicit criterion and distinct evidence for each factor. Separate underlying conditions from the assassination and subsequent decisions."],
  ["aivo.social-studies.10.ww2-causes-links", "CHR-07", "worldWarTwo", "Conditions and decisions before war in 1939", "The treaty settlement, Depression and expansionism are different links. Conditions create pressures; leaders remain responsible for decisions and aggression."],
  ["aivo.social-studies.10.decolonization-paths", "CHR-07", "decolonization", "Different strategies toward independence", "Compare India, Algeria and Ghana through their different constraints and strategies. An independence date is not the beginning of a campaign or proof that all problems ended."],
  ["aivo.social-studies.11.civil-rights-strategies", "CHR-08", "rights", "Litigation, boycott and public mobilisation", "Match named strategies to demands and outcomes. Multiple actors and events contribute; a legal ruling and its implementation are not the same event."],
  ["aivo.social-studies.11.cold-war-flashpoints", "CHR-07", "coldWar", "Escalation, choices and de-escalation", "Compare the Berlin blockade and Cuban missile crisis without assuming direct war was inevitable. Identify decisions that raise risk and choices that preserve a path away from war."],
  ["aivo.social-studies.11.depression-new-deal", "CHR-08", "depression", "A downturn mechanism and two programme responses", "Compare the aims and observable outputs of the CCC and Social Security. A programme output is not by itself a measure of its effect on the entire Depression."],
  ["c3.3.d2.his.14", "CHR-02", "community", "Likely causes and likely effects", "These fictional towns show how a route can alter access and work. Treat the explanation as a supported contribution, not proof of one sufficient cause."],
  ["c3.6.d2.his.15", "CHR-02", "ancient", "Weighing causes by a stated criterion", "One criterion is how directly a factor changes food access and work. A ranking is an argument using evidence, not a fact read from the earliest date."],
  ["c3.6.d2.his.2", "CHR-04", "ancient", "Interacting changes in early settlements", "Farming, exchange and administration can interact. A single chain is a model to test, not a claim that geography or surplus determines every institution."],
  ["c3.7.d2.his.4", "CHR-02", "revolution", "Political, economic and social causes", "Taxation, authority, commercial pressure and organising interact. Classifying causes by category should help explain connections rather than replace the explanation."],
  ["c3.9-12.d2.his.1", "CHR-07", "worldWarOne", "Local decisions within wider conditions", "Place the July Crisis within rival alliances and military planning. A dated local decision and a broader condition play different explanatory roles."],
  ["c3.9-12.d2.his.14", "CHR-07", "worldWarOne", "Multiple causes of a historical development", "Explain how political commitments and military decisions interact. Neither listing four factors nor selecting the oldest one weighs their contribution."],
  ["c3.9-12.d2.his.14.effects", "CHR-07", "worldWarTwo", "Interacting conditions and downstream effects", "Separate an immediate decision from longer-term consequences. Each consequence needs its own evidence, not just an arrow borrowed from an earlier link."],
  ["c3.9-12.d2.his.15", "CHR-07", "worldWarOne", "A trigger is not the whole explanation", "The assassination triggers a crisis within prior rivalries and commitments. Explaining a trigger alone does not explain why that crisis widened into war."],
];

const timelineRows = [
  ["aivo.social-studies.1.biography-story-strip", "CHR-02", "biography"],
  ["aivo.social-studies.2.three-generation-timeline", "CHR-03", "generations"],
  ["aivo.social-studies.3.community-change-timeline", "CHR-03", "community"],
  ["aivo.social-studies.6.river-valley-map-timeline", "CHR-04", "riverValleys"],
  ["aivo.social-studies.10.holocaust-steps-evidence", "CHR-07", "persecution"],
  ["c3.5.d2.his.3", "CHR-08", "earlyAmerica"],
] as const;

function parallelTimeline(): ChronoWorkedExample {
  const parallel = structuredClone(CHRONO_HISTORY_TIMELINES.community);
  parallel.demo.title = "Two fictional towns, the same years";
  parallel.demo.context = "Two made-up town records share one time scale. A shared year means events overlap in time; it does not show that one town caused changes in the other.";
  parallel.demo.events = [
    { id: "a2", label: "Town A opens a clinic", time: 2000, lane: "Town A", status: "happened" },
    { id: "a1", label: "Town A opens a station", time: 1980, lane: "Town A", status: "happened" },
    { id: "b1", label: "Town B opens a bridge", time: 1980, lane: "Town B", status: "happened" },
    { id: "b2", label: "Town B opens a library", time: 2000, lane: "Town B", status: "happened" },
  ];
  parallel.guided.events = parallel.guided.events.map((event, index) => ({ ...event, lane: index % 2 ? "Town C" : "Town D" }));
  parallel.fresh.events = parallel.fresh.events.map((event, index) => ({ ...event, lane: index % 2 ? "Town E" : "Town F" }));
  return parallel;
}

export const CHRONO_HISTORY_TOPICS: Readonly<Record<string, ChronoHistoryTopic>> = Object.fromEntries([
  ...sourceRows.map(([id, familyId, key, question, point]) => [id, { familyId, kind: "chrono-source-inquiry", example: chronoSourceExample("Historical evidence and interpretation", question, point, CHRONO_HISTORY_SOURCE_CASES[key]) }]),
  ...causeRows.map(([id, familyId, key, title, context]) => {
    const example = chronoCauseExample(title, context, CHRONO_CAUSE_PATHS[key], CHRONO_CAUSE_CONTRASTS[key]);
    example.guidedAction = "choose-cause";
    example.freshAction = "trace-effect";
    example.freshLink = 1;
    if (key === "worldWarOne") {
      example.guidedAction = "choose-condition";
      example.freshAction = "choose-condition";
      example.guided.events.push({ id: "prior-plans", label: "Military plans favour rapid mobilisation", date: "Before 1914", role: "condition" });
      example.fresh.events.push({ id: "prior-interests", label: "Britain has strategic interests in the European balance of power", date: "Before 1914", role: "condition" });
      example.guided.links.push({ from: "prior-plans", to: "outcome", relation: "contributes", mechanism: "Mobilisation plans create pressure for quick decisions, narrowing the time leaders believe remains for diplomacy.", evidence: "Composed explanation: military planning is an earlier condition shaping choices during the July Crisis.", horizon: "immediate" });
      example.fresh.links.push({ from: "prior-interests", to: "outcome", relation: "contributes", mechanism: "Strategic concerns shape how British leaders interpret Germany's invasion of Belgium alongside neutrality commitments.", evidence: "Composed explanation: Britain's wider strategic interests predate the invasion and influence the decision context.", horizon: "immediate" });
      example.guided.events[0]!.role = "trigger";
      example.fresh.events[0]!.role = "trigger";
    }
    return [id, { familyId, kind: "chrono-cause-consequence", example }];
  }),
  ...timelineRows.map(([id, familyId, key]) => [id, { familyId, kind: "chrono-timeline", example: structuredClone(CHRONO_HISTORY_TIMELINES[key]) }]),
  ["c3.3.d2.his.1.parallel-timelines", { familyId: "CHR-02", kind: "chrono-timeline", example: parallelTimeline() }],
]);
