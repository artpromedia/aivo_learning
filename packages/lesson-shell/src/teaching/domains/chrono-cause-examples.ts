import type { ChronoCauseExample, ChronoCauseState } from "./chrono-cause-consequence.js";

type Path = readonly [string, string, string, string, string, string, string, string];
type Paths = readonly [Path, Path, Path];

export function chronoCauseExample(construct: string, context: string, paths: Paths, contrasts: readonly [readonly [string, string], readonly [string, string], readonly [string, string]]): ChronoCauseExample {
  const make = (path: Path, index: number): ChronoCauseState => {
    const [condition, outcome, consequence, firstDate, secondDate, thirdDate, mechanism, nextMechanism] = path;
    return {
      title: construct, context: `Composed teaching summary, not an original historical document. ${context}`,
      view: "events",
      events: [
        { id: "condition", label: condition, date: firstDate, role: "condition" },
        { id: "outcome", label: outcome, date: secondDate, role: "outcome" },
        { id: "consequence", label: consequence, date: thirdDate, role: "consequence" },
        { id: "comparison", label: contrasts[index]![0], date: contrasts[index]![1], role: "comparison" },
      ],
      links: [
        { from: "condition", to: "outcome", relation: "contributes", mechanism, evidence: `CHRONO composed explanation: ${mechanism}`, horizon: "immediate" },
        { from: "outcome", to: "consequence", relation: "contributes", mechanism: nextMechanism, evidence: `CHRONO composed explanation: ${nextMechanism}`, horizon: "longer-term" },
        { from: "comparison", to: "outcome", relation: "sequence-only", evidence: `“${contrasts[index]![0]}” is dated ${contrasts[index]![1]}; “${outcome}” is dated ${secondDate}. These are the two dated entries in the comparison record.`, horizon: "immediate" },
      ],
    };
  };
  const demo = make(paths[0], 0);
  if (paths === CHRONO_CAUSE_PATHS.worldWarOne) {
    demo.events[0]!.label = "European powers form rival alliances";
    demo.events.push(
      { id: "rivalry", label: "Imperial competition deepens mistrust", date: "Before 1914", role: "condition" },
      { id: "planning", label: "Military plans favour rapid mobilisation", date: "Before 1914", role: "condition" },
      { id: "nationalism", label: "Nationalist conflicts intensify in the Balkans", date: "Before 1914", role: "condition" },
      { id: "trigger", label: "Archduke Franz Ferdinand is assassinated at Sarajevo", date: "1914, June 28", role: "trigger" },
    );
    const factors = [
      ["rivalry", "Competition over empires contributes to mistrust, shaping how some governments interpret other powers' actions."],
      ["planning", "Mobilisation plans and perceived deadlines constrain the diplomatic time leaders believe they have."],
      ["nationalism", "Nationalist disputes over territory and authority increase pressures in the region where the crisis begins."],
      ["trigger", "The assassination prompts Austria-Hungary's response and the subsequent July Crisis; prior pressures help explain why that crisis widens."],
    ] as const;
    for (const [from, mechanism] of factors) demo.links.push({ from, to: "outcome", relation: "contributes", mechanism, evidence: `CHRONO composed explanation: ${mechanism}`, horizon: "immediate" });
  }
  if (paths === CHRONO_CAUSE_PATHS.worldWarTwo) {
    demo.events.push(
      { id: "insecurity", label: "The Depression increases economic insecurity", date: "After 1929", role: "condition" },
      { id: "occupation", label: "People in Poland face occupation and persecution", date: "From 1939", role: "outcome" },
      { id: "displacement", label: "War displaces communities across Europe", date: "1939–1945", role: "consequence" },
    );
    demo.links.push(
      { from: "insecurity", to: "outcome", relation: "contributes", mechanism: "Economic insecurity gives extremist movements opportunities alongside propaganda, violence and political decisions.", evidence: "CHRONO composed explanation: economic insecurity is a contributing condition, not an excuse for leaders' decisions.", horizon: "immediate" },
      { from: "consequence", to: "occupation", relation: "contributes", mechanism: "Invasion brings territory and residents under occupying forces and their coercive policies.", evidence: "CHRONO composed summary: German occupation follows the invasion of Poland in 1939.", horizon: "immediate" },
      { from: "consequence", to: "displacement", relation: "contributes", mechanism: "Warfare, occupation and persecution force people from homes over the war years.", evidence: "CHRONO composed summary: communities are displaced during the war, with different experiences across regions and groups.", horizon: "longer-term" },
    );
  }
  return { construct, demo, guided: make(paths[1], 1), fresh: make(paths[2], 2), guidedLink: 0, freshLink: 2 };
}

export const CHRONO_CAUSE_PATHS = {
  early: [
    ["Snow covers the school road", "The school bus cannot use that road", "The class meets in a safe nearby room", "School day 10", "School day 11", "School day 12", "In this made-up story, deep snow blocks the road the bus needs.", "Adults arrange a safe nearby room because the usual journey is not available."],
    ["A pipe breaks by the class sink", "Adults close the sink for repair", "Children use another safe water point", "School day 20", "School day 21", "School day 22", "In this made-up story, the broken pipe makes the sink unsafe to use.", "Adults provide another water point while the pipe is repaired."],
    ["Wind damages a library roof", "The library room closes for repairs", "A book trolley visits the class", "School day 30", "School day 31", "School day 32", "In this made-up story, roof damage makes the room unsafe until repaired.", "The librarian brings books on a trolley because the room is closed."],
  ],
  community: [
    ["A railway reaches the fictional town", "More traders can bring goods to its station", "Shops open beside the station", "1880", "1881", "1885", "The railway lowers the difficulty of bringing goods into this made-up town.", "More arriving traders create demand for nearby shops; other conditions still matter."],
    ["A bridge opens in another fictional town", "Farmers reach the market in fewer hours", "Market stalls expand", "1900", "1901", "1905", "The bridge replaces a long detour and makes market trips shorter.", "Easier trips allow more sellers to reach the market, helping stalls expand."],
    ["A harbour channel is cleared in a third fictional town", "Larger supply boats can enter", "Warehouse work expands", "1920", "1921", "1925", "The deeper channel allows boats that could not previously enter safely.", "More cargo needs storage and handling, contributing to warehouse work."],
  ],
  ancient: [
    ["Some farms near Uruk produce a surplus", "Stored food supports growing cities and specialised work", "Administrators need records of stores and exchanges", "Fourth millennium BCE", "Fourth millennium BCE, later", "Late fourth millennium BCE", "Food beyond immediate household needs can support people doing other work, alongside institutions controlling distribution.", "Managing stores and exchanges increases demand for record keeping; writing also develops through social and political choices."],
    ["Canals extend irrigated fields in an ancient river region", "Harvests can support a larger settlement", "Coordinating water creates new administrative demands", "Early farming period", "Later settlement period", "Later administrative period", "Managed water can support crops beyond the river edge, though floods and maintenance remain constraints.", "More users sharing canals need coordination, not a claim that one form of government is inevitable."],
    ["Ancient traders bring materials from distant regions", "Craft workers gain access to new inputs", "Exchange networks support specialised production", "Early exchange period", "Later craft period", "Later network period", "Transported materials make some crafts possible where those materials are not locally available.", "Reliable exchange can support specialised work, while conflict or failed harvests can interrupt it."],
  ],
  exchange: [
    ["Potatoes are carried from the Americas to Europe", "Some European farmers adopt potato cultivation", "Food supplies change in adopting regions", "After 1492", "Following centuries", "Following centuries, later", "Moving a crop makes cultivation possible in new places, where climate, knowledge and choices affect adoption.", "Adoption can change food supply, but a new crop alone does not explain population change."],
    ["Horses are brought to the Americas", "Some Indigenous nations adopt horse use", "Travel and hunting practices change in adopting communities", "After 1492", "Following generations", "Following generations, later", "Access to horses creates a new option that different nations adopt in different ways.", "Horse use changes mobility for some communities; it does not make all Indigenous histories identical."],
    ["New diseases reach Indigenous communities through contact", "Communities suffer severe illness and loss", "Survivors rebuild amid continuing colonial pressure", "After sustained contact", "Following outbreaks", "Following decades", "People lacking prior exposure to some diseases face devastating outbreaks; disease is not a justification for colonisation.", "Loss disrupts families and institutions while survivors retain agency, resist and rebuild."],
  ],
  revolution: [
    ["Parliament passes the Stamp Act", "Colonists organise protests and boycotts", "Parliament repeals the Stamp Act", "1765", "1765, later", "1766", "The tax on printed materials provokes disputes over taxation and representation.", "Colonial resistance and British commercial pressure contribute to repeal; the wider constitutional dispute continues."],
    ["Parliament passes the Tea Act", "Protesters destroy tea in Boston", "Parliament closes Boston's port", "1773", "1773, December", "1774", "The act intensifies disputes over taxation and commercial power, contributing to the Boston protest.", "British authorities respond with coercive measures including the port closure, worsening the conflict."],
    ["Parliament imposes the Coercive Acts", "Colonial delegates meet in the First Continental Congress", "Colonies coordinate resistance", "1774", "1774, September", "1774, later", "The measures encourage several colonies to organise a joint response rather than remain isolated.", "The congress provides a forum for coordination; independence and war are not yet inevitable outcomes."],
  ],
  migration: [
    ["A fictional farming district loses harvests", "Some families seek work elsewhere", "A nearby town gains new residents", "Practice year 1", "Practice year 2", "Practice year 3", "Lost harvest income creates a push pressure; people still face different resources and choices.", "Available work and existing family contacts pull some movers toward the town."],
    ["A fictional factory town advertises jobs", "Some workers move toward the factories", "Demand for housing rises", "Practice year 4", "Practice year 5", "Practice year 6", "Expected work is a pull factor, not proof that every mover has the same reason.", "More arrivals can increase housing demand, depending on existing homes and local policy."],
    ["Conflict threatens a fictional community's safety", "Some residents are forced to leave", "Receiving communities arrange shelter", "Practice year 7", "Practice year 8", "Practice year 9", "Threats to safety can force displacement; this is not a freely chosen sightseeing journey.", "People arriving need safe shelter, while their own plans and rights remain important."],
  ],
  plague: [
    ["Trade and travel connect medieval ports", "Plague spreads along some connected routes", "Communities suffer large population losses", "Before 1347", "1347–1351", "During and after the outbreaks", "Movement can carry infection between connected places; routes are not the only transmission condition.", "Severe disease causes loss of life and disrupts households without making every regional experience identical."],
    ["Population losses reduce labour supply in some regions", "Some surviving workers gain bargaining leverage", "Some employers and authorities try to limit wages", "After the outbreaks", "Following years", "Following policy responses", "Where workers are scarcer, some can demand higher compensation, though legal status and region matter.", "Authorities and employers respond to labour pressures; a wage rule does not prove it was fully enforced."],
    ["Outbreaks disrupt a medieval town's markets", "Some households lose income and support", "Local institutions change relief arrangements", "Outbreak period", "Following months", "Following years", "Illness and deaths interrupt production and exchange, affecting households differently.", "Greater need pressures relief systems, but responses depend on local institutions and choices."],
  ],
  civilWar: [
    ["The Kansas-Nebraska Act reopens conflict over slavery's expansion", "Political conflict over slavery intensifies", "Secessionists seek to preserve slavery", "1854", "1850s", "1860–1861", "Allowing a new struggle over slavery in territories increases conflict; slavery's expansion is central, not a minor tax disagreement.", "Secessionist leaders defend a system of slavery amid the political crisis. Their choices are not excused by explaining their motives."],
    ["Lincoln wins the presidential election", "South Carolina secedes", "Other slaveholding states follow before the war", "1860, November", "1860, December", "1861, early months", "Secessionists view the election of an opponent of slavery's expansion as a threat to slavery's future.", "Secession decisions deepen the crisis; they are political choices rather than an automatic response to an election."],
    ["Confederate forces attack Fort Sumter", "Lincoln calls for troops", "Further states join the Confederacy", "1861, April", "1861, April, later", "1861, following weeks", "The attack turns the crisis into open war and prompts a call for troops.", "The troop call contributes to further secession decisions, within the larger conflict rooted in slavery."],
  ],
  worldWarOne: [
    ["European powers build rival alliances and armies", "The July Crisis escalates after the assassination at Sarajevo", "Governments choose mobilisation and war", "Before 1914", "1914, June–July", "1914, July–August", "Rival commitments and military planning shape how leaders respond to the assassination; they do not remove leaders' choices.", "Decisions to mobilise and declare war turn the crisis into wider war; no single alliance mechanically causes every decision."],
    ["Austria-Hungary issues an ultimatum to Serbia", "Diplomatic options narrow during the July Crisis", "Austria-Hungary declares war on Serbia", "1914, July 23", "1914, late July", "1914, July 28", "The ultimatum imposes demands under a short deadline, raising pressure on diplomatic choices.", "Leaders choose war amid the crisis, rather than the calendar itself producing war."],
    ["Germany invades Belgium", "Britain faces a decision involving Belgian neutrality and wider strategic interests", "Britain declares war on Germany", "1914, August 4", "1914, August 4, later", "1914, August 4, evening", "The invasion changes the immediate diplomatic and strategic situation for Britain.", "British leaders decide to enter war; neutrality commitments and strategic interests both matter to the explanation."],
  ],
  worldWarTwo: [
    ["The Treaty of Versailles creates a contested postwar settlement", "Nazi leaders exploit grievances and pursue expansion", "Germany invades Poland", "1919", "1930s", "1939, September 1", "Grievances become material for propaganda; the treaty does not predetermine Nazi choices or excuse aggression.", "Nazi leaders choose expansion and invasion, turning aims into state action."],
    ["The Depression produces severe economic insecurity", "Extremist movements exploit economic and political crisis", "Democratic institutions come under intensified pressure", "After 1929", "Early 1930s", "Early 1930s, later", "Insecurity can strengthen appeals to radical solutions alongside propaganda, violence and political decisions.", "Movements and elites make decisions that weaken institutions; economic crisis alone does not inevitably produce dictatorship."],
    ["Germany invades Poland despite diplomatic warnings", "Britain and France demand withdrawal", "Britain and France declare war on Germany", "1939, September 1", "1939, early September", "1939, September 3", "The invasion changes the immediate situation and activates diplomatic commitments.", "The refusal to withdraw is followed by decisions to declare war; earlier conditions remain part of the wider explanation."],
  ],
  rights: [
    ["Legal challenges contest segregated public schools", "The Supreme Court rules in Brown v. Board of Education", "Communities press for implementation", "Before 1954", "1954", "After 1954", "Lawyers, families and organisations challenge state-enforced school segregation through the courts.", "The ruling creates a legal basis for change, but resistance and further organising shape implementation."],
    ["Rosa Parks is arrested under bus segregation rules", "Organisers sustain the Montgomery bus boycott", "A federal court ruling against bus segregation takes effect", "1955, December", "1955–1956", "1956, December", "Local organisers and residents use collective refusal to support a campaign against bus segregation.", "The boycott and litigation work through different channels; court action and sustained organising both contribute."],
    ["Organisers bring demands to the March on Washington", "Public pressure for civil rights legislation grows", "Congress passes the Civil Rights Act", "1963", "1963–1964", "1964", "The march makes demands for jobs and freedom visible alongside years of organising.", "Movement pressure, political negotiation and other events contribute to legislation; one march alone is not a complete explanation."],
  ],
  depression: [
    ["Banks fail and credit contracts", "Households and firms reduce spending", "Unemployment and production losses deepen", "Early 1930s", "Early 1930s, later", "Depression years", "Lost savings and restricted credit reduce the ability to spend and invest.", "Falling spending can lead businesses to cut production and jobs, reinforcing the downturn."],
    ["The Civilian Conservation Corps is created", "Participants receive paid conservation work", "Projects improve some public lands", "1933", "1930s", "1930s, later", "Federal funding provides work and income through conservation projects, under unequal access conditions.", "Paid labour builds project outputs, but those outputs do not by themselves measure the programme's effect on the whole economy."],
    ["The Social Security Act is passed", "A federal old-age insurance system is established", "Eligible workers later receive retirement benefits", "1935", "Following implementation", "Following benefit payments", "The law creates a framework for old-age insurance and other support, initially excluding many workers.", "The system provides benefits to eligible people; coverage and distribution depend on the programme's rules."],
  ],
  coldWar: [
    ["The Soviet Union blocks land access to West Berlin", "Western powers organise an airlift", "The blockade ends while division remains", "1948", "1948–1949", "1949", "The blockade threatens supplies, and an airlift offers a response without a direct land confrontation.", "Sustained supply and diplomatic choices contribute to ending the blockade, not to resolving every Cold War dispute."],
    ["Soviet missiles are discovered in Cuba", "The United States imposes a naval quarantine", "Negotiations produce missile-withdrawal arrangements", "1962, October", "1962, October, later", "1962, late October", "Discovery raises perceived security risks; the quarantine increases pressure and risk while leaving diplomatic channels open.", "Leaders negotiate arrangements, including separate commitments, that avert direct war in this crisis."],
    ["Cold War leaders confront the risk of nuclear escalation", "They agree to improve direct crisis communication", "A Washington-Moscow hotline is established", "After the 1962 crisis", "1963", "1963, later", "The crisis reveals how communication delays can increase danger.", "A direct communication link can reduce some risks without ending geopolitical rivalry."],
  ],
  decolonization: [
    ["Indian independence campaigns combine mass mobilisation and negotiation", "British rule ends amid partition", "India and Pakistan face independence and displacement", "Before 1947", "1947", "1947 and after", "Long organising, wartime change and negotiation weaken colonial rule; the story is not one leader acting alone.", "Partition and new borders reshape governance and force many people to move, without making violence inevitable."],
    ["Algerian independence organisers challenge French colonial rule", "A prolonged war and negotiations alter the political situation", "Algeria becomes independent", "1954", "1954–1962", "1962", "Settler colonial institutions and French state resistance shape a different strategic context from British India.", "Negotiations and political decisions conclude the war with independence; explaining this does not endorse harm."],
    ["Ghanaian organisers mobilise for self-government", "Elections and negotiations advance constitutional change", "Ghana becomes independent", "Before 1957", "1950s", "1957", "Organising and political participation build pressure for ending colonial rule in the Gold Coast.", "Negotiated constitutional change leads to independence under circumstances different from Algeria's war."],
  ],
} as const satisfies Record<string, Paths>;

export const CHRONO_CAUSE_CONTRASTS = {
  early: [["The class chooses a story", "School day 9"], ["The class draws a bird", "School day 19"], ["The class counts pencils", "School day 29"]],
  community: [["The fictional town paints its hall", "1879"], ["The fictional town plants a garden", "1899"], ["The fictional town replaces a clock", "1919"]],
  ancient: [["A separate practice settlement decorates a vessel", "Before the store record"], ["A separate practice village builds a courtyard", "Before the canal record"], ["A separate practice community changes a festival date", "Before the craft record"]],
  exchange: [["Printing with movable type expands in Europe", "Mid-fifteenth century"], ["The Ottoman Empire captures Constantinople", "1453"], ["Gutenberg's Bible is printed", "Mid-fifteenth century"]],
  revolution: [["Observers record a transit of Venus", "1761"], ["James Watt receives a steam-engine patent", "1769"], ["James Cook's first Pacific voyage ends", "1771"]],
  migration: [["A fictional village opens a playground", "Before practice year 1"], ["A fictional town changes its clock face", "Before practice year 4"], ["A fictional school buys books", "Before practice year 7"]],
  plague: [["Magna Carta is issued in England", "1215"], ["Dante dies", "1321"], ["Giotto dies", "1337"]],
  civilWar: [["The Great Exhibition opens in London", "1851"], ["The Pony Express begins service", "1860, April"], ["The Royal Astronomical Society is founded", "1820"]],
  worldWarOne: [["Amundsen's expedition reaches the South Pole", "1911"], ["The stolen Mona Lisa is recovered", "1913"], ["Rutherford proposes a nuclear model of the atom", "1911"]],
  worldWarTwo: [["London hosts the Olympic Games", "1908"], ["Fleming observes penicillin's antibacterial effect", "1928"], ["The New York World's Fair opens", "1939, April"]],
  rights: [["An expedition reaches Mount Everest's summit", "1953"], ["Roger Bannister runs a mile in under four minutes", "1954"], ["Mariner 2 passes Venus", "1962"]],
  depression: [["Lindbergh flies solo across the Atlantic", "1927"], ["Los Angeles hosts the Olympic Games", "1932"], ["The first modern Olympic Games take place in Athens", "1896"]],
  coldWar: [["India becomes independent", "1947"], ["Yuri Gagarin orbits Earth", "1961"], ["An expedition reaches Mount Everest's summit", "1953"]],
  decolonization: [["Fleming observes penicillin's antibacterial effect", "1928"], ["The United Nations is founded", "1945"], ["The Universal Declaration of Human Rights is adopted", "1948"]],
} as const;
