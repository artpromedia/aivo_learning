import type { ChronoWorkedExample } from "./chrono-examples.js";
import type { ChronoTimelineState } from "./chrono-timeline.js";
import type { ChronoSourceCase } from "./chrono-source-examples.js";

type TimelineEvent = readonly [string, number];
function timeline(title: string, context: string, events: readonly TimelineEvent[]): ChronoTimelineState {
  return { title, context, unit: "year", view: "cards", events: events.map(([label, time], index) => ({ id: `event-${index + 1}`, label, time, status: "happened", lane: title })) };
}
function timelines(
  title: string, context: string,
  demo: readonly TimelineEvent[], guided: readonly TimelineEvent[], fresh: readonly TimelineEvent[],
): ChronoWorkedExample {
  return {
    demo: timeline(title, context, demo),
    guided: timeline("Another dated account", "Use this different set of event cards. Its dates, not the first demonstration's answer, tell the order.", guided),
    fresh: timeline("A fresh dated account", "Work with these new events. This is another account, not a scored task.", fresh),
  };
}
export const CHRONO_HISTORY_TIMELINES = {
  biography: timelines("Three moments in Marie Curie's life", "Marie Curie was a scientist. She was born in 1867, shared the Nobel Prize in Physics in 1903, and won the Nobel Prize in Chemistry in 1911. Read the years aloud if helpful.",
    [["Curie shares the Physics Nobel Prize", 1903], ["Curie is born", 1867], ["Curie wins the Chemistry Nobel Prize", 1911]],
    [["Katherine Johnson checks orbital-flight calculations", 1962], ["Johnson retires from NASA", 1986], ["Johnson is born", 1918]],
    [["Wangari Maathai receives the Nobel Peace Prize", 2004], ["Maathai is born", 1940], ["Maathai starts the Green Belt Movement", 1977]]),
  generations: timelines("Three fictional community generations", "These made-up community records show different generations, not anyone's private family. A 1935 radio drawing, a 1975 film-camera drawing and a 2020 tablet drawing belong to three dated stories.",
    [["Community story with a film camera", 1975], ["Community story with a radio", 1935], ["Community story with a tablet", 2020]],
    [["A made-up club shares a digital photo", 2021], ["A made-up club prints a newsletter", 1980], ["A made-up club writes a notice by hand", 1940]],
    [["A fictional village records a video message", 2022], ["A fictional village posts a handwritten letter", 1945], ["A fictional village records an audio cassette", 1985]]),
  community: timelines("A fictional town's changing services", "This is a made-up community chronology, not a local archive. A well, road, clinic and school show different changes; the record does not prove that each change caused the next.",
    [["A road reaches the town", 1980], ["A shared well opens", 1960], ["A clinic opens", 2000], ["A new school opens", 2025]],
    [["A fictional town gets a health centre", 2010], ["A fictional town opens a market", 1950], ["A fictional town opens a station", 1970], ["A fictional town opens a library", 1990]],
    [["A fictional port adds a bridge", 1975], ["A fictional port builds a landing", 1925], ["A fictional port opens a school", 1955], ["A fictional port restores a wetland", 2015]]),
  earlyAmerica: timelines("Selected early North American developments", "Indigenous societies existed long before European colonies and continue today. These selected dates are not a complete history or a claim that colonisation was inevitable.",
    [["Jamestown is established", 1607], ["Cahokia flourishes around this period", 1100], ["The Declaration of Independence is adopted", 1776]],
    [["The US Constitution is signed", 1787], ["The Mayflower reaches New England", 1620], ["The Stamp Act is passed", 1765]],
    [["The Bill of Rights is ratified", 1791], ["The Pueblo Revolt begins", 1680], ["The Treaty of Paris ends the American Revolutionary War", 1783]]),
  riverValleys: timelines("Selected early river-valley milestones", "These are approximate conventional teaching dates, not exact beginnings. Mesopotamia developed beside the Tigris and Euphrates, Egypt beside the Nile, the Indus civilisation beside the Indus system, and early Chinese states beside the Yellow River.",
    [["Early dynastic Egypt is conventionally dated around this year", -3100], ["Uruk urban growth is conventionally placed around this period", -3500], ["The Mature Harappan period begins around this year", -2600], ["The Shang dynasty begins around this year", -1600]],
    [["The Great Pyramid is built around this period", -2500], ["Early Mesopotamian writing develops around this period", -3200], ["Shang oracle-bone writing is attested around this period", -1250]],
    [["The Zhou dynasty begins around this year", -1046], ["Hammurabi's reign ends around this year", -1750], ["The Neo-Assyrian capital Nineveh falls", -612]]),
  persecution: timelines("Policies, persecution and genocide", "The Holocaust was the Nazi-led persecution and murder of European Jews; other groups were also targeted. These selected events show decisions and actions, not an inevitable path. No graphic detail is needed to study the evidence.",
    [["The Nuremberg Laws impose antisemitic discrimination", 1935], ["Hitler becomes German chancellor", 1933], ["Mass murder expands after the invasion of the Soviet Union", 1941], ["The Wannsee Conference coordinates aspects of the genocide already underway", 1942]],
    [["Germany invades Poland", 1939], ["The November pogroms target Jewish people and institutions", 1938], ["Nazi rule ends in Europe and survivors face rebuilding", 1945]],
    [["Deportations of German Jews to the east expand", 1941], ["The Nazi regime organises an anti-Jewish boycott", 1933], ["Jewish resistance includes the Warsaw Ghetto Uprising", 1943]]),
} satisfies Record<string, ChronoWorkedExample>;

type SourceSet = readonly [ChronoSourceCase, ChronoSourceCase, ChronoSourceCase];
type Summary = readonly [string, string, string];
function summaries(title: string, entries: readonly [Summary, Summary, Summary]): SourceSet {
  return entries.map(([original, interpretation, unknown], index) => ({
    title: `${title}: ${index === 0 ? "first" : index === 1 ? "second" : "third"} practice account`,
    author: "CHRONO practice history editor", date: "Composed teaching edition, 2026", audience: "Learners examining historical reasoning",
    original, companion: `This is a composed companion note, not independent historical evidence. ${unknown}`,
    quote: original.split(". ")[0]! + (original.includes(". ") ? "." : ""), interpretation, unknown,
  })) as unknown as SourceSet;
}

export const CHRONO_HISTORY_SOURCE_CASES = {
  early: summaries("Made-up school records", [
    ["In a made-up 1935 school note, children write on slates. Their teacher rings a hand bell.", "School tools in that account differ from many tools used today.", "We do not know whether every child in that town attended school."],
    ["In a made-up 2025 school note, children write on tablets. A speaker announces the break.", "A tablet changes the writing tool, but children still communicate ideas.", "We do not know whether every classroom used tablets that day."],
    ["In a made-up 1975 school note, children write in paper notebooks. They share books from a shelf.", "Sharing reading materials continues even when other tools change.", "We do not know which books the children chose to read."],
  ]),
  local: summaries("Made-up community archive", [
    ["A made-up 1880 town record lists a station and two shops. It also lists a shared well.", "The station may have helped traders reach the town.", "We do not know how residents who were not listed experienced the change."],
    ["A made-up 1920 town record lists a bridge and six market stalls. Boats still use the river.", "The bridge adds a crossing without ending every older way of travelling.", "We do not know the bridge's cost or whose land was affected."],
    ["A made-up 2020 town record lists a library in the former station. A weekly market still meets nearby.", "A building's use can change while a community activity continues.", "We do not know whose stories the library's local display leaves out."],
  ]),
  ancient: summaries("Composed ancient-evidence investigation", [
    ["In a made-up excavation record, clay tokens lie beside grain-storage remains. The tokens have no readable owner names.", "The tokens may have helped people keep track of stored goods.", "We do not know who controlled the grain from these finds alone."],
    ["In a made-up excavation record, a canal leads toward field remains. Its first construction date is uncertain.", "The canal may have supported farming near the settlement.", "We do not know whether every household could use its water."],
    ["In a made-up excavation record, imported stone appears in a workshop. The route by which it arrived is not recorded.", "Exchange may have linked craft workers with distant suppliers.", "We do not know whether the stone arrived through trade, a gift or another process."],
  ]),
  industrial: summaries("Made-up industrial archive", [
    ["A made-up 1880 mill ledger lists ten-hour shifts. It records wages but not workers' own comments.", "The ledger can describe recorded hours without representing workers' views of those hours.", "We do not know how different workers experienced the shifts."],
    ["A made-up 1890 worker's letter describes fatigue after a factory shift. It describes one person's experience, not a survey of all workers.", "The account raises a question about working conditions but cannot stand for every worker.", "We do not know whether workers in other mills had the same conditions."],
    ["A made-up 1900 inspector's report lists a new safety guard. It does not record every accident or how consistently the guard was used.", "A documented safety rule does not prove that practice changed equally everywhere.", "We do not know the guard's effect on injuries without comparable records."],
  ]),
  landmark: summaries("Fictional community landmarks", [
    ["A made-up plaque says the River Hall honours volunteer flood helpers. The plaque was installed in 1980.", "The community chose to remember one kind of public service.", "We do not know every helper's name from the plaque."],
    ["A made-up museum card says the Old Bridge display honours the builders. The card names the opening year, 1920.", "The display highlights construction rather than every use of the bridge.", "We do not know whose land the bridge crossed from this card."],
    ["A made-up park sign says the garden honours local nurses. The garden opened in 2005.", "The sign links a place with work the community values.", "We do not know every resident's view of the commemoration."],
  ]),
  chores: summaries("Tools for a daily task", [
    ["A composed teaching description shows clothes washed by hand in a tub. Water is carried to the washing place.", "Washing by hand can require carrying and repeated physical work.", "We do not know how every household divided that work."],
    ["A composed teaching description shows a powered washing machine connected to water. Someone still sorts and loads the clothes.", "A machine changes parts of the task without removing every kind of work.", "We do not know whether every household can access the machine."],
    ["A composed teaching description shows people using a shared laundry. Several households use machines in one place.", "A shared facility changes where a task happens as well as its tools.", "We do not know the cost or travel time for each household."],
  ]),
  indigenous: summaries("Haudenosaunee history and continuity", [
    ["This composed summary describes Haudenosaunee communities growing corn, beans and squash. Longhouses were important in many communities.", "Food growing and shared buildings can inform questions about community organisation.", "We cannot infer every nation's practices or restricted knowledge from this short summary."],
    ["This composed summary describes Haudenosaunee diplomacy and trade during European colonisation. Colonial pressure did not end Haudenosaunee political life.", "Contact brought change alongside continuing nationhood and diplomatic agency.", "We need nation-specific public sources to explain a particular treaty or local experience."],
    ["This composed summary states that Haudenosaunee nations and communities continue today. Their histories do not stop when a colonial timeline begins.", "A continuity strand belongs across later historical eras, not just in a distant-past box.", "This summary does not establish which nation belongs in a learner's regional curriculum."],
  ]),
  revolutionViews: summaries("Perspectives on the imperial crisis", [
    ["A composed summary states that many colonial protesters challenged taxation without their own parliamentary representatives. Colonial positions were not uniform.", "Representation was an important concern for some protesters.", "We cannot treat every colonist as having the same goals or rights."],
    ["A composed summary states that British officials sought revenue and imperial authority after costly wars. Officials also disagreed over policy.", "An imperial perspective could stress revenue and authority rather than colonial consent.", "We need a particular official's dated words before attributing a personal motive."],
    ["A composed summary states that Indigenous leaders pursued their nations' security and land interests amid imperial and colonial expansion. Different nations chose different strategies.", "The crisis involved more than a two-sided dispute between Britain and colonists.", "We cannot invent one uniform Native viewpoint or speak for a named leader without a source."],
  ]),
  laws: summaries("Ancient approaches to fair treatment", [
    ["A composed summary explains that laws associated with Hammurabi set different penalties according to social status. This is a modern summary, not a translated law excerpt.", "Equal treatment in a modern sense cannot be assumed from the existence of a written code.", "An exact comparison needs attributed translations of the particular laws."],
    ["A composed summary explains that Ashoka's edicts urged respect for different religious communities. This is a modern summary, not an inscription quotation.", "A ruler's stated ideal can be compared with a code's status distinctions without assuming either ideal describes all practice.", "We do not know from an edict alone how consistently people followed its guidance."],
    ["A composed comparison distinguishes a law's prescribed rule from evidence of how people were treated. Rules and lived outcomes are different kinds of evidence.", "A fairness argument needs the rule, its context and evidence about those affected.", "A short comparison cannot rank entire societies as fair or unfair."],
  ]),
  expansion: summaries("Outward expansion in the fifteenth century", [
    ["A composed summary dates Zheng He's Ming voyages to 1405–1433. They carried diplomacy, exchange and displays of imperial power across maritime networks.", "Voyages could pursue several political and economic aims at once.", "We cannot assume every Ming official supported the same maritime policy."],
    ["A composed summary dates the Ottoman capture of Constantinople to 1453. Control of a major city altered regional political and commercial relationships.", "Territorial conquest differs from a diplomatic voyage even when both project power.", "This short summary cannot represent every resident's experience of conquest."],
    ["A composed summary describes Portuguese voyages along Africa's Atlantic coast during the 1400s. Trade, state power and coercion were intertwined, including the trafficking of enslaved people.", "Maritime exchange must not be presented only as a story of mutual benefit.", "A particular route or claim needs dated evidence from those affected as well as rulers."],
  ]),
  tradeSpread: summaries("Carriers of exchange across regions", [
    ["A composed summary describes merchants carrying goods along trans-Saharan routes. Caravans depended on knowledge of water and travel conditions.", "Environmental knowledge helped make some long-distance exchanges possible.", "A route line alone does not identify every participant or cargo."],
    ["A composed summary describes scholars and pilgrims travelling between connected centres of learning. Travel could carry ideas alongside goods.", "People and institutions can help an idea spread; a map cannot by itself prove what each traveller believed.", "We need dated accounts to trace a particular idea's path."],
    ["A composed summary describes Indian Ocean ports linking merchants from different regions. Winds and navigation knowledge shaped sailing seasons.", "Exchange networks depended on both environmental conditions and learned practices.", "We do not know every port's local experience from a network overview."],
  ]),
  constitution: summaries("From the Articles to the Constitution", [
    ["A composed summary states that Congress under the Articles of Confederation relied on states for revenue rather than directly imposing federal taxes. Revenue disputes constrained national action.", "A revenue weakness helps explain why some leaders sought a stronger national framework.", "This summary does not show that every person supported replacing the Articles."],
    ["A composed summary states that the US Constitution gives Congress taxation and interstate-commerce powers. Ratification remained contested.", "The proposed powers respond to coordination problems without proving all objections were resolved.", "We need the original clauses and debate records for a precise constitutional argument."],
    ["A composed summary distinguishes a constitutional power from a successful policy outcome. New powers still depend on laws, institutions and political choices.", "A design response can be evaluated without claiming it instantly solved every crisis.", "The text alone cannot measure how a later policy affected every group."],
  ]),
  reconstruction: summaries("Reconstruction gains and rollbacks", [
    ["A composed summary states that the Thirteenth Amendment abolished slavery in 1865, with its stated punishment exception. Freedom also required struggles over work, safety and political rights.", "A constitutional gain matters without proving equal freedom in every part of life.", "The amendment text alone does not describe every freed person's lived experience."],
    ["A composed summary states that Black men gained political opportunities during Reconstruction, including voting and office-holding. Violence and discriminatory restrictions later undermined those gains.", "A history of gains must also trace organised resistance and exclusion.", "A national summary cannot measure each state's timing or every community's experience."],
    ["A composed summary explains that Jim Crow laws and disenfranchisement restricted rights after Reconstruction. Black communities continued organising and resisting those restrictions.", "Rollback is not the same as an absence of agency or an end to the struggle for rights.", "Specific local effects need dated legal and community records."],
  ]),
  imperialism: summaries("Imperial rule and different positions", [
    ["A composed summary states that the British Crown took direct rule in India in 1858 after the rebellion of 1857. A change in governing authority did not give all residents equal political power.", "An official account of administrative change can omit experiences of people subject to it.", "An attributed Indian account and an attributed governing account are needed for an actual source comparison."],
    ["A made-up nineteenth-century railway official's practice note praises faster transport. This fictional account is not an authentic colonial document.", "An official's emphasis on infrastructure may leave labour, land and political power out of view.", "We cannot infer that all residents benefited equally from a transport project."],
    ["A made-up resident's practice account describes losing access to land beside a new railway. This fictional account is not testimony from a historical person.", "A different position can reveal a cost omitted by an official account.", "One account cannot represent all residents or establish every project's effects."],
  ]),
  workers: summaries("Composed worker accounts in two contexts", [
    ["A made-up British mill worker's practice letter describes long shifts and tiredness. The letter is invented, not an authentic nineteenth-century source.", "A personal account can illuminate one experience while leaving other workers' conditions unknown.", "We need authenticated dated accounts to compare actual workers across countries."],
    ["A made-up French workshop worker's practice letter describes skilled work and uncertain orders. The letter is invented, not an authentic historical source.", "Work organisation and income uncertainty can differ even when both workers face demanding conditions.", "These practice accounts cannot establish national averages."],
    ["A made-up inspector's practice report lists a safety rule but omits workers' comments. The report is invented and its omissions are part of the exercise.", "An official record and a personal account can answer different questions about the same workplace.", "A rule on paper does not show how every shift was managed."],
  ]),
  interpretations: summaries("Made-up historians debating a mill town", [
    ["A made-up historian writing in 1950 uses factory output records to describe a fictional mill town's growth. The account does not include household records.", "An output-centred interpretation may miss changes in household work and wellbeing.", "We do not know household outcomes from factory output alone."],
    ["A made-up historian writing in 2000 adds newly catalogued household diaries from the same fictional town. Some diaries describe unpaid work omitted from the factory records.", "New source access can change the questions and emphasis of an interpretation.", "The surviving diaries may still exclude households whose records were not preserved."],
    ["A made-up historian writing in 2025 compares output, diaries and local pollution records. The historian notes that the records cover different years.", "Combining sources can broaden an interpretation while creating new comparability limits.", "The evidence does not yet isolate how much each change affected wellbeing."],
  ]),
  presentRoots: summaries("Historical roots of a fictional current decision", [
    ["A made-up 1970 planning record describes paving fields beside a river. It does not estimate downstream runoff.", "An earlier land-use choice may matter to a later flood-risk inquiry.", "We need runoff evidence before measuring that choice's effect."],
    ["A made-up 2000 road record describes extra surfaces draining toward the same river. It does not compare rainfall across decades.", "Several dated infrastructure choices may contribute to a present problem.", "A sequence of paving decisions alone cannot isolate them from rainfall change."],
    ["A made-up 2026 council brief proposes new retention basins after a flood. It cites the older plans but has no matched-storm comparison.", "A current proposal can draw on historical links while leaving alternative explanations open.", "We do not know how a similar storm would behave with the proposed basins."],
  ]),
  celebrations: summaries("Different class celebrations", [
    ["A made-up class note says children hang paper lanterns for a chosen school celebration. Not every child celebrates the same special days at home.", "An activity can belong to this class's event without describing every family.", "We do not know anyone's home traditions from this class note."],
    ["A made-up class note says children share drawings at a reading celebration. Children may join without sharing private family information.", "People can mark an occasion in different ways.", "We do not know whether every child likes the same activity."],
    ["A made-up class note says children plant a tree for a school anniversary. The note tells what this group did on that day.", "An anniversary can be remembered through a shared action.", "We cannot assume other communities mark anniversaries the same way."],
  ]),
} as const satisfies Record<string, SourceSet>;
